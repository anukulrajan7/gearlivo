import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import pg from 'pg';
import { mintToken, openDevice } from '../src/device.ts';
import type { Device } from '../src/device.ts';
import { insertInvite, inviteEmailFor, inviteHashFor, markers, orgA, orgB, roles, scratchOrgs, seedOrg, userIdFor } from '../src/fixtures.ts';
import type { Role } from '../src/fixtures.ts';
import { findStrings, foreignOrgRows, inviteNonPending, inviteSecrets, orgBStrings } from '../src/scan.ts';

const devices: Device[] = [];
let admin: pg.Pool;

async function deviceFor(role: Role, org: string, connectionParams?: Record<string, string>): Promise<Device> {
  const device = await openDevice({
    powersyncUrl: inject('powersyncUrl'),
    token: () => mintToken(inject('privateJwk'), { userId: userIdFor(org, role), orgId: org, role }),
    ...(connectionParams ? { connectionParams } : {}),
  });
  devices.push(device);
  return device;
}

async function syncedBasics(device: Device): Promise<void> {
  await device.waitFor(async () => (await device.rows('org_basics')).length === 1 && (await device.rows('me')).length === 1);
  await device.db.waitForFirstSync();
}

async function oplogKeys(device: Device, table: string): Promise<string[]> {
  const rows = await device.db.getAll<{ data: string }>('SELECT data FROM ps_oplog WHERE row_type = ?', [table]);
  const keys = new Set<string>();
  for (const row of rows) for (const key of Object.keys(JSON.parse(row.data) as Record<string, unknown>)) keys.add(key);
  return [...keys].sort();
}

async function settleOnSentinel(device: Device, org: string, role: Role): Promise<void> {
  const sentinel = 'hi-IN';
  await admin.query(`UPDATE identity.member SET preferred_locale = $3 WHERE org_id = $1 AND user_id = $2`, [org, userIdFor(org, role), sentinel]);
  try {
    await device.waitFor(async () => (await device.rows('me'))[0]?.['preferred_locale'] === sentinel);
  } finally {
    await admin.query(`UPDATE identity.member SET preferred_locale = 'en-IN' WHERE org_id = $1 AND user_id = $2`, [org, userIdFor(org, role)]);
  }
}

beforeAll(() => {
  admin = new pg.Pool({ connectionString: inject('adminUrl'), max: 2 });
});

afterAll(async () => {
  for (const device of devices) await device.close();
  await admin.end();
});

describe.each(roles)('role %s: org_basics and me', (role) => {
  for (const org of [orgA, orgB]) {
    const label = org === orgA ? 'org A' : 'org B';
    const name = org === orgA ? 'orga' : 'orgb';
    const other = org === orgA ? markers.orgB : markers.orgA;
    const otherOrg = org === orgA ? orgB : orgA;

    it(`SHL-042: a ${role} of ${label} receives its own org name, timezone and lifecycle state and nothing else of the org`, async () => {
      const device = await deviceFor(role, org);
      await syncedBasics(device);

      const basics = await device.rows('org_basics');
      expect(basics).toHaveLength(1);
      expect(basics[0]).toMatchObject({ id: org, org_id: org, name, timezone: 'Asia/Kolkata', lifecycle_state: 'trial' });
      expect(await oplogKeys(device, 'org_basics')).toEqual(['id', 'lifecycle_state', 'name', 'org_id', 'timezone']);
      expect(await foreignOrgRows(device, org)).toEqual([]);

      const raw = device.rawBytes();
      expect(findStrings(raw, [`contact-${name}@private.test`, `PHONE-${name}`])).toEqual([]);
      expect(findStrings(raw, [otherOrg, other.email, other.serial])).toEqual([]);
    });

    it(`CMD-027: a ${role} of ${label} receives only its own member row, with name, locale and role and no email`, async () => {
      const device = await deviceFor(role, org);
      await syncedBasics(device);

      const mine = await device.rows('me');
      expect(mine).toHaveLength(1);
      expect(mine[0]).toMatchObject({ org_id: org, user_id: userIdFor(org, role), display_name: `${role} of ${name}`, preferred_locale: 'en-IN', role });
      expect(await oplogKeys(device, 'me')).toEqual(['display_name', 'id', 'org_id', 'preferred_locale', 'role', 'user_id']);

      const ownEmail = role === 'owner' ? (org === orgA ? markers.orgA.email : markers.orgB.email) : `${role}-${name}@marker.test`;
      if (role !== 'owner') expect(findStrings(device.rawBytes(), [ownEmail])).toEqual([]);
    });
  }
});

describe('org_basics follows the lifecycle state for a technician', () => {
  it('WSP-043: a lifecycle change reaches a technician device and the contact details stay on the server', async () => {
    const device = await deviceFor('technician', orgA);
    await syncedBasics(device);
    await admin.query(`UPDATE identity.organization SET lifecycle_state = 'past_due' WHERE org_id = $1`, [orgA]);
    try {
      await device.waitFor(async () => (await device.rows('org_basics'))[0]?.['lifecycle_state'] === 'past_due');
    } finally {
      await admin.query(`UPDATE identity.organization SET lifecycle_state = 'trial' WHERE org_id = $1`, [orgA]);
    }
    await device.waitFor(async () => (await device.rows('org_basics'))[0]?.['lifecycle_state'] === 'trial');
    expect(findStrings(device.rawBytes(), ['contact-orga@private.test', 'PHONE-orga'])).toEqual([]);
  });
});

describe('invites_owner', () => {
  it('WST-014: only the owner receives pending invites, with no token hash, and never an accepted or revoked one', async () => {
    const device = await deviceFor('owner', orgA);
    await device.waitFor(async () => (await device.rows('invite')).length === 2);
    await device.db.waitForFirstSync();

    const invites = await device.rows('invite');
    expect(invites.map((row) => row['email']).sort()).toEqual([inviteEmailFor('orga'), inviteEmailFor('orga', 'expired')].sort());
    const invite = invites.find((row) => row['email'] === inviteEmailFor('orga'));
    expect(invite).toMatchObject({ org_id: orgA, email: inviteEmailFor('orga'), role: 'warehouse', invited_by: userIdFor(orgA, 'owner') });
    expect(await oplogKeys(device, 'invite')).toEqual(['created_at', 'email', 'expires_at', 'id', 'invited_by', 'org_id', 'resend_count', 'role']);

    const raw = device.rawBytes();
    expect(findStrings(raw, [inviteEmailFor('orga')])).toEqual([inviteEmailFor('orga')]);
    expect(findStrings(raw, [...inviteSecrets('orga'), ...inviteNonPending('orga')])).toEqual([]);
    expect(findStrings(raw, [...orgBStrings, inviteEmailFor('orgb', 'revoked'), inviteEmailFor('orgb', 'accepted')])).toEqual([]);
  });

  it('WST-014: an expired but still pending invite syncs to the owner, so the client filters expires_at for display and resend', async () => {
    const device = await deviceFor('owner', orgA);
    await device.waitFor(async () => (await device.rows('invite')).length === 2);
    const expired = (await device.rows('invite')).find((row) => row['email'] === inviteEmailFor('orga', 'expired'));
    expect(expired).toBeDefined();
    expect(new Date(String(expired?.['expires_at'])).getTime()).toBeLessThan(Date.now());
  });

  it('WST-014: the owner of org B receives only the invites of org B', async () => {
    const device = await deviceFor('owner', orgB);
    await device.waitFor(async () => (await device.rows('invite')).length === 2);
    await device.db.waitForFirstSync();
    expect(await foreignOrgRows(device, orgB)).toEqual([]);
    expect((await device.rows('invite')).map((row) => row['org_id'])).toEqual([orgB, orgB]);
    expect(findStrings(device.rawBytes(), [inviteEmailFor('orga'), inviteEmailFor('orga', 'expired'), inviteHashFor('orga'), inviteHashFor('orgb')])).toEqual([]);
  });

  it.each(['operations', 'warehouse', 'technician'] as const)('WST-014: a %s receives no invite row and no invited email', async (role) => {
    const device = await deviceFor(role, orgA);
    await syncedBasics(device);
    await settleOnSentinel(device, orgA, role);
    expect(await device.rows('invite')).toEqual([]);
    expect(findStrings(device.rawBytes(), [inviteEmailFor('orga'), inviteEmailFor('orga', 'expired'), ...inviteNonPending('orga'), ...inviteSecrets('orga')])).toEqual([]);
  });

  it('WSP-013: a new invite appears, and a revoked or accepted one leaves the device and its bytes', async () => {
    const org = scratchOrgs.inviteLifecycle;
    await seedOrg(admin, org, 'orgf', { serial: 'SERIAL-ORGF-1AA', model: 'Model-orgf-Marker', email: 'user-orgf@marker.test', costPaise: 4410001 }, 'F');
    const device = await deviceFor('owner', org);
    await device.waitFor(async () => (await device.rows('invite')).length === 2);

    await insertInvite(
      admin,
      org,
      userIdFor(org, 'owner'),
      { email: 'second-orgf@marker.test', role: 'operations', hash: `a${inviteHashFor('orgf', 'revoked').slice(1)}`, expiresAt: '3 days', revoked: false, accepted: false },
    );
    await device.waitFor(async () => (await device.rows('invite')).length === 3);

    await admin.query(`UPDATE identity.invite SET revoked_at = now() WHERE org_id = $1 AND email = $2`, [org, inviteEmailFor('orgf')]);
    await admin.query(`UPDATE identity.invite SET accepted_at = now(), accepted_by = $3 WHERE org_id = $1 AND email = $2`, [org, 'second-orgf@marker.test', userIdFor(org, 'operations')]);
    await device.waitFor(async () => (await device.rows('invite')).length === 1);
    expect((await device.rows('invite'))[0]?.['email']).toBe(inviteEmailFor('orgf', 'expired'));
    await device.db.execute('PRAGMA wal_checkpoint(TRUNCATE)');
    expect(findStrings(device.rawBytes(), [inviteEmailFor('orgf'), 'second-orgf@marker.test'])).toEqual([]);
  });

  it('CMD-028: an owner made technician loses every invite row and invited email from the device bytes', async () => {
    const org = scratchOrgs.inviteDowngrade;
    await seedOrg(admin, org, 'orgg', { serial: 'SERIAL-ORGG-1AB', model: 'Model-orgg-Marker', email: 'user-orgg@marker.test', costPaise: 4410101 }, 'G');
    let role: 'owner' | 'technician' = 'owner';
    const device = await openDevice({
      powersyncUrl: inject('powersyncUrl'),
      token: () => mintToken(inject('privateJwk'), { userId: userIdFor(org, 'owner'), orgId: org, role }),
    });
    devices.push(device);
    await device.waitFor(async () => (await device.rows('invite')).length === 2 && (await device.counts()).member === 4);
    await device.db.execute('PRAGMA wal_checkpoint(TRUNCATE)');
    expect(findStrings(device.rawBytes(), [inviteEmailFor('orgg'), inviteEmailFor('orgg', 'expired'), 'user-orgg@marker.test'])).toHaveLength(3);

    await admin.query(`UPDATE identity.member SET role = 'technician' WHERE org_id = $1 AND user_id = $2`, [org, userIdFor(org, 'owner')]);
    role = 'technician';
    await device.reconnect();
    await device.waitFor(async () => (await device.rows('invite')).length === 0 && (await device.counts()).member === 0);
    await device.waitFor(async () => (await device.rows('me'))[0]?.['role'] === 'technician');
    expect((await device.rows('org_basics')).length).toBe(1);
    await device.db.execute('PRAGMA wal_checkpoint(TRUNCATE)');
    expect(findStrings(device.rawBytes(), [inviteEmailFor('orgg'), inviteEmailFor('orgg', 'expired'), 'user-orgg@marker.test', ...inviteSecrets('orgg')])).toEqual([]);
  });
});

describe('widening attempts on the new streams', () => {
  it('CMD-027: parameters naming org B and the owner role leave a technician token with its own org_basics and me only', async () => {
    const device = await deviceFor('technician', orgA, { org_id: orgB, role: 'owner' });
    for (const stream of ['org_basics', 'me', 'invites_owner']) {
      await device.db.syncStream(stream, { org_id: orgB, role: 'owner' }).subscribe();
    }
    await syncedBasics(device);
    await settleOnSentinel(device, orgA, 'technician');
    expect(await device.rows('invite')).toEqual([]);
    expect((await device.rows('org_basics')).map((row) => row['org_id'])).toEqual([orgA]);
    expect((await device.rows('me')).map((row) => row['user_id'])).toEqual([userIdFor(orgA, 'technician')]);
    expect(findStrings(device.rawBytes(), [markers.orgB.email, ...orgBStrings.slice(0, 3)])).toEqual([]);
  });
});
