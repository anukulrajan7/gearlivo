import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import pg from 'pg';
import { mintToken, openDevice } from '../src/device.ts';
import type { Device } from '../src/device.ts';
import { expectedCounts, hoursMarkerFor, inviteHashFor, markers, orgA, orgB, roles, thresholdMarkerFor, userIdFor } from '../src/fixtures.ts';
import type { Role } from '../src/fixtures.ts';
import { findStrings, foreignOrgRows, orgACostStrings, orgBStrings } from '../src/scan.ts';

const inviteTokenHash = inviteHashFor('orga');

let admin: pg.Pool;
const devices: Device[] = [];

async function deviceFor(role: Role, org: string): Promise<Device> {
  const device = await openDevice({
    powersyncUrl: inject('powersyncUrl'),
    token: () => mintToken(inject('privateJwk'), { userId: userIdFor(org, role), orgId: org, role }),
  });
  devices.push(device);
  return device;
}

async function settled(device: Device, role: Role): Promise<void> {
  const want = expectedCounts[role];
  await device.waitFor(async () => {
    const counts = await device.counts();
    return Object.entries(want).every(([table, n]) => counts[table as keyof typeof want] === n);
  });
  await device.db.waitForFirstSync();
}

beforeAll(() => {
  admin = new pg.Pool({ connectionString: inject('adminUrl'), max: 2 });
});

afterAll(async () => {
  for (const device of devices) await device.close();
  await admin.end();
});

describe.each(roles)('role %s', (role) => {
  for (const org of [orgA, orgB]) {
    const label = org === orgA ? 'org A' : 'org B';
    const own = org === orgA ? markers.orgA : markers.orgB;
    const other = org === orgA ? markers.orgB : markers.orgA;

    it(`CMT-027: a ${role} of ${label} receives exactly the scope of the role and no row of the other org`, async () => {
      const device = await deviceFor(role, org);
      await settled(device, role);

      expect(await device.counts()).toEqual(expectedCounts[role]);
      expect(await foreignOrgRows(device, org)).toEqual([]);

      const raw = device.rawBytes();
      expect(findStrings(raw, [other.serial, other.model, other.email, org === orgA ? orgB : orgA])).toEqual([]);
      expect(findStrings(raw, [inviteTokenHash, 'token_hash'])).toEqual([]);
      expect(findStrings(raw, ['invitee-orga@marker.test']).length > 0).toBe(role === 'owner' && org === orgA);
      expect(findStrings(raw, ['expired-orga@marker.test']).length > 0).toBe(role === 'owner' && org === orgA);

      const hasCatalog = role !== 'technician';
      expect(findStrings(raw, [own.serial]).length > 0).toBe(hasCatalog);
    });

    it(`WSP-020, WSP-023: working hours and the approval policy of ${label} reach ${role === 'owner' ? 'the owner replica' : 'no replica of a ' + role}, and never those of the other org`, async () => {
      const device = await deviceFor(role, org);
      await settled(device, role);

      const raw = device.rawBytes();
      const ownMarkers = [hoursMarkerFor(org), String(thresholdMarkerFor(org))];
      const otherOrg = org === orgA ? orgB : orgA;
      if (role === 'owner') {
        expect((await device.rows('org_settings')).map((row) => row['org_id'])).toEqual([org]);
        expect((await device.rows('approval_policy')).map((row) => Number(row['version'])).sort()).toEqual([1, 2]);
        expect(findStrings(raw, ownMarkers)).toEqual(ownMarkers);
      } else {
        expect(await device.rows('org_settings')).toEqual([]);
        expect(await device.rows('approval_policy')).toEqual([]);
        expect(findStrings(raw, ownMarkers)).toEqual([]);
      }
      expect(findStrings(raw, [hoursMarkerFor(otherOrg), String(thresholdMarkerFor(otherOrg))])).toEqual([]);
    });

    it(`CTT-038: purchase cost of ${label} reaches ${role === 'owner' ? 'the owner replica' : 'no replica of a ' + role}`, async () => {
      const device = await deviceFor(role, org);
      await settled(device, role);

      const costs = (await device.rows('asset_financial')).map((row) => Number(row['purchase_cost_paise']));
      const raw = device.rawBytes();
      const ownCosts = [String(own.costPaise), String(own.costPaise + 1)];
      if (role === 'owner') {
        expect(costs.sort()).toEqual([own.costPaise, own.costPaise + 1]);
        expect(findStrings(raw, ownCosts)).toEqual(ownCosts);
      } else {
        expect(costs).toEqual([]);
        expect(findStrings(raw, ownCosts)).toEqual([]);
      }
      expect(findStrings(raw, org === orgA ? orgBStrings.slice(4) : orgACostStrings)).toEqual([]);
    });
  }
});

describe('team list and org state', () => {
  it('WST-014: the team list reaches owner and operations with safe columns only, and never the invite token', async () => {
    for (const role of ['owner', 'operations'] as const) {
      const device = await deviceFor(role, orgA);
      await settled(device, role);
      const members = await device.rows('member');
      expect(members.map((m) => m['role']).sort()).toEqual(['operations', 'owner', 'technician', 'warehouse']);
      expect(findStrings(device.rawBytes(), [inviteTokenHash, 'token_hash'])).toEqual([]);
    }
  });

  it('WSP-036: operations receives names, roles and status of its own org team but never a member email', async () => {
    const device = await deviceFor('operations', orgA);
    await settled(device, 'operations');
    const members = await device.rows('member');
    expect(members.map((m) => m['role']).sort()).toEqual(['operations', 'owner', 'technician', 'warehouse']);
    expect(members.map((m) => m['display_name']).sort()).toEqual(['operations of orga', 'owner of orga', 'technician of orga', 'warehouse of orga']);
    expect(members.every((m) => m['status'] === 'active')).toBe(true);
    expect(members.map((m) => m['email'] ?? null)).toEqual([null, null, null, null]);
    expect(members.map((m) => m['preferred_locale'] ?? null)).toEqual([null, null, null, null]);

    const emails = [markers.orgA.email, 'operations-orga@marker.test', 'warehouse-orga@marker.test', 'technician-orga@marker.test'];
    const raw = device.rawBytes();
    expect(findStrings(raw, emails)).toEqual([]);
    expect(findStrings(raw, ['of orga'])).toEqual(['of orga']);
  });

  it('WSP-036: the owner still receives every member email, so the email scan above is a real positive control', async () => {
    const device = await deviceFor('owner', orgA);
    await settled(device, 'owner');
    const members = await device.rows('member');
    const emails = [markers.orgA.email, 'operations-orga@marker.test', 'warehouse-orga@marker.test', 'technician-orga@marker.test'];
    expect(members.map((m) => m['email']).sort()).toEqual([...emails].sort());
    expect(findStrings(device.rawBytes(), emails)).toEqual(emails);
  });

  it('WST-014: the team list does not reach warehouse or technician', async () => {
    for (const role of ['warehouse', 'technician'] as const) {
      const device = await deviceFor(role, orgA);
      await settled(device, role);
      expect((await device.rows('member')).length).toBe(0);
      expect(findStrings(device.rawBytes(), [markers.orgA.email])).toEqual([]);
    }
  });

  it('WST-046: one read-only org row with the lifecycle state syncs, follows a change, and carries no contact details', async () => {
    const device = await deviceFor('owner', orgA);
    await settled(device, 'owner');
    const [row, ...rest] = await device.rows('organization');
    expect(rest).toEqual([]);
    expect(row?.['lifecycle_state']).toBe('trial');
    expect(row?.['business_contact_email']).toBeNull();
    expect(row?.['business_phone']).toBeNull();

    await admin.query(`UPDATE identity.organization SET lifecycle_state = 'past_due' WHERE org_id = $1`, [orgA]);
    await device.waitFor(async () => (await device.rows('organization'))[0]?.['lifecycle_state'] === 'past_due');
    await admin.query(`UPDATE identity.organization SET lifecycle_state = 'trial' WHERE org_id = $1`, [orgA]);
    await device.waitFor(async () => (await device.rows('organization'))[0]?.['lifecycle_state'] === 'trial');
    expect(findStrings(device.rawBytes(), ['contact-orga@private.test', 'PHONE-orga'])).toEqual([]);
  });

  it('WSP-064, RF-065: operations receives operations_can_set_rates with the org row and sees it change; a technician has no org row at all', async () => {
    const ops = await deviceFor('operations', orgA);
    await settled(ops, 'operations');
    expect(String((await ops.rows('organization'))[0]?.['operations_can_set_rates'])).toBe('0');
    await admin.query('UPDATE identity.organization SET operations_can_set_rates = true WHERE org_id = $1', [orgA]);
    await ops.waitFor(async () => String((await ops.rows('organization'))[0]?.['operations_can_set_rates']) === '1');
    await admin.query('UPDATE identity.organization SET operations_can_set_rates = false WHERE org_id = $1', [orgA]);
    await ops.waitFor(async () => String((await ops.rows('organization'))[0]?.['operations_can_set_rates']) === '0');
    const tech = await deviceFor('technician', orgA);
    await settled(tech, 'technician');
    expect(await tech.rows('organization')).toEqual([]);
  });
});
