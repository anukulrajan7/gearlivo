import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { exportJWK, generateKeyPair } from 'jose';
import type { JWK } from 'jose';
import pg from 'pg';
import { mintToken, openDevice } from '../src/device.ts';
import type { Device } from '../src/device.ts';
import { insertAsset, markers, orgA, orgB, scratchOrgs, seedOrg, userIdFor } from '../src/fixtures.ts';
import { findStrings, foreignOrgRows, orgBStrings } from '../src/scan.ts';
import { keyId } from '../src/stack.ts';

const devices: Device[] = [];
let admin: pg.Pool;

const noRows = { organization: 0, member: 0, model: 0, asset_unit: 0, asset_event: 0, movement: 0, asset_financial: 0, org_basics: 0, me: 0, invite: 0, org_settings: 0, approval_policy: 0 };

function track(device: Device): Device {
  devices.push(device);
  return device;
}

beforeAll(() => {
  admin = new pg.Pool({ connectionString: inject('adminUrl'), max: 2 });
});

afterAll(async () => {
  for (const device of devices) await device.close();
  await admin.end();
});

describe('tokens that must connect to nothing', () => {
  async function wrongKey(): Promise<JWK> {
    const { privateKey } = await generateKeyPair('ES256', { extractable: true });
    return { ...(await exportJWK(privateKey)), kid: keyId, alg: 'ES256' };
  }

  const cases: [string, () => Promise<string>, boolean][] = [
    ['signed with a key the service does not trust', async () => mintToken(inject('privateJwk'), { userId: userIdFor(orgA, 'owner'), orgId: orgA, role: 'owner', signingKey: await wrongKey() }), false],
    ['expired', () => mintToken(inject('privateJwk'), { userId: userIdFor(orgA, 'owner'), orgId: orgA, role: 'owner', expiresInSeconds: -3600 }), false],
    ['valid but without an org_id claim', () => mintToken(inject('privateJwk'), { userId: userIdFor(orgA, 'owner'), role: 'owner' }), true],
    ['valid but without a role claim', () => mintToken(inject('privateJwk'), { userId: userIdFor(orgA, 'owner'), orgId: orgA }), true],
    ['valid with an unknown role', () => mintToken(inject('privateJwk'), { userId: userIdFor(orgA, 'owner'), orgId: orgA, role: 'superuser' }), true],
  ];

  it.each(cases)('CMT-027: a token %s leaves the local database empty', async (_name, token, mayConnect) => {
    const device = track(await openDevice({ powersyncUrl: inject('powersyncUrl'), token }));
    await new Promise((resolve) => setTimeout(resolve, 6000));
    if (!mayConnect) expect(device.db.connected).toBe(false);
    expect(await device.counts()).toEqual(noRows);
    expect(findStrings(device.rawBytes(), [markers.orgA.serial, markers.orgA.model, markers.orgA.email, ...orgBStrings])).toEqual([]);
  });

  it('CMT-027: positive control, a valid token for the same user does receive the org A rows', async () => {
    const device = track(
      await openDevice({
        powersyncUrl: inject('powersyncUrl'),
        token: () => mintToken(inject('privateJwk'), { userId: userIdFor(orgA, 'owner'), orgId: orgA, role: 'owner' }),
      }),
    );
    await device.waitFor(async () => (await device.counts()).asset_unit === 2);
    expect(device.db.connected).toBe(true);
  });
});

describe('widening attempts', () => {
  it('CMT-027: connection and subscription parameters cannot widen the scope of a warehouse token', async () => {
    const device = track(
      await openDevice({
        powersyncUrl: inject('powersyncUrl'),
        token: () => mintToken(inject('privateJwk'), { userId: userIdFor(orgA, 'warehouse'), orgId: orgA, role: 'warehouse' }),
        connectionParams: { org_id: orgB, role: 'owner' },
      }),
    );
    for (const stream of ['catalog', 'asset_cost', 'team', 'org_state', 'org_basics', 'me', 'invites_owner', 'org_settings_owner', 'approval_policy_owner']) {
      await device.db.syncStream(stream, { org_id: orgB, role: 'owner' }).subscribe();
    }
    await device.waitFor(async () => (await device.counts()).asset_unit === 2);
    await new Promise((resolve) => setTimeout(resolve, 3000));
    expect(await device.counts()).toEqual({ organization: 1, member: 0, model: 1, asset_unit: 2, asset_event: 2, movement: 2, asset_financial: 0, org_basics: 1, me: 1, invite: 0, org_settings: 0, approval_policy: 0 });
    expect(await foreignOrgRows(device, orgA)).toEqual([]);
    expect(findStrings(device.rawBytes(), [...orgBStrings.filter((needle) => needle !== orgB), String(markers.orgA.costPaise)])).toEqual([]);
  });
});

describe('scope change within the token lifetime', () => {
  const orgC = scratchOrgs.tokens;
  const marker = { serial: 'SERIAL-ORGC-9WM', model: 'ModelOrgC-Marker', email: 'user-orgc@marker.test', costPaise: 5550001 };
  let modelC: string;
  let role: string | undefined = 'warehouse';
  let withOrg = true;
  let device: Device;
  let nextAsset = 3;

  async function addAsset(): Promise<void> {
    const n = nextAsset++;
    await insertAsset(admin, {
      org: orgC,
      modelId: modelC,
      serial: `SERIAL-ORGC-X${String(n)}`,
      businessId: `GL-${String(n).padStart(6, '0')}`,
      publicCode: `C${String(n).padStart(9, '0')}`,
      costPaise: 5550100 + n,
    });
  }

  beforeAll(async () => {
    modelC = await seedOrg(admin, orgC, 'orgc', marker, 'C');
    device = track(
      await openDevice({
        powersyncUrl: inject('powersyncUrl'),
        token: () =>
          mintToken(inject('privateJwk'), {
            userId: userIdFor(orgC, 'warehouse'),
            ...(withOrg ? { orgId: orgC } : {}),
            ...(role === undefined ? {} : { role }),
          }),
      }),
    );
  });

  it('WST-014: a warehouse member made technician loses the catalog from the device at the next token', async () => {
    await device.waitFor(async () => (await device.counts()).asset_unit === 2);
    await addAsset();
    await device.waitFor(async () => (await device.counts()).asset_unit === 3);

    role = 'technician';
    await device.reconnect();
    const technicianRows = { ...noRows, org_basics: 1, me: 1 };
    await device.waitFor(async () => JSON.stringify(await device.counts()) === JSON.stringify(technicianRows));

    await addAsset();
    await new Promise((resolve) => setTimeout(resolve, 3000));
    expect(await device.counts()).toEqual(technicianRows);
  });

  it('CMT-028: after the membership is removed the token has no org_id, sync stops and the rows are gone', async () => {
    role = 'owner';
    await device.reconnect();
    await device.waitFor(async () => (await device.counts()).asset_financial === 4);
    expect(await device.counts()).toMatchObject({ member: 4, asset_unit: 4, asset_financial: 4 });

    role = undefined;
    withOrg = false;
    await device.reconnect();
    await device.waitFor(async () => Object.values(await device.counts()).every((n) => n === 0));

    await addAsset();
    await new Promise((resolve) => setTimeout(resolve, 3000));
    expect(await device.counts()).toEqual(noRows);
  });
});

describe('owner downgraded to operations', () => {
  async function downgradeOwner(org: string, name: string, codePrefix: string, secureDelete: boolean): Promise<{ emails: string[]; after: string[] }> {
    const marker = { serial: `SERIAL-${name}-4TV`, model: `Model-${name}-Marker`, email: `user-${name}@marker.test`, costPaise: 6620001 };
    const emails = [marker.email, `operations-${name}@marker.test`, `warehouse-${name}@marker.test`, `technician-${name}@marker.test`];
    let role: 'owner' | 'operations' = 'owner';
    await seedOrg(admin, org, name, marker, codePrefix);
    const device = track(
      await openDevice({
        powersyncUrl: inject('powersyncUrl'),
        token: () => mintToken(inject('privateJwk'), { userId: userIdFor(org, 'owner'), orgId: org, role }),
        secureDelete,
      }),
    );
    await device.waitFor(async () => (await device.counts()).member === 4);
    await device.waitFor(async () => (await device.rows('member')).every((m) => m['email'] !== null && m['email'] !== undefined));
    expect((await device.rows('member')).map((m) => m['email']).sort()).toEqual([...emails].sort());
    expect((await device.db.get<{ secure_delete: number }>('PRAGMA secure_delete')).secure_delete).toBe(secureDelete ? 1 : 0);
    await device.db.execute('PRAGMA wal_checkpoint(TRUNCATE)');
    expect(findStrings(device.rawBytes(), emails)).toEqual(emails);

    await admin.query(`UPDATE identity.member SET role = 'operations' WHERE org_id = $1 AND user_id = $2`, [org, userIdFor(org, 'owner')]);
    role = 'operations';
    await device.reconnect();
    await device.waitFor(async () => (await device.rows('member')).length === 4 && (await device.rows('member')).every((m) => m['email'] == null));
    await device.waitFor(async () => (await device.rows('member')).every((m) => typeof m['display_name'] === 'string' && m['display_name'] !== ''));
    await new Promise((resolve) => setTimeout(resolve, 3000));

    const members = await device.rows('member');
    expect(members).toHaveLength(4);
    for (const column of ['email', 'preferred_locale', 'joined_at', 'removed_at']) {
      expect(members.map((m) => m[column] ?? null)).toEqual([null, null, null, null]);
    }
    expect(members.map((m) => m['role']).sort()).toEqual(['operations', 'operations', 'technician', 'warehouse']);

    await device.db.execute('PRAGMA wal_checkpoint(TRUNCATE)');
    return { emails, after: findStrings(device.rawBytes(), emails) };
  }

  it('WSP-036: an owner downgraded to operations loses every member email from the table and the raw SQLite/WAL bytes', async () => {
    const { after } = await downgradeOwner(scratchOrgs.ownerDowngrade, 'orgd', 'D', true);
    expect(after).toEqual([]);
  });

  it('WSP-036: without secure_delete the downgraded emails stay in freed pages (why the SDK must set it)', async () => {
    const { after } = await downgradeOwner(scratchOrgs.ownerStays, 'orge', 'E', false);
    expect(after.length).toBeGreaterThan(0);
  });
});

describe('the raw file scan itself', () => {
  it('CMT-027: positive control, the scan finds a marker planted in the local database', async () => {
    const planted = `PLANTED-${randomUUID()}`;
    const device = track(
      await openDevice({
        powersyncUrl: inject('powersyncUrl'),
        token: () => mintToken(inject('privateJwk'), { userId: userIdFor(orgA, 'technician'), orgId: orgA, role: 'technician' }),
      }),
    );
    await device.db.execute('INSERT INTO scratch (id, note) VALUES (uuid(), ?)', [planted]);
    expect(findStrings(device.rawBytes(), [planted])).toEqual([planted]);
    expect(findStrings(device.rawBytes(), [`NOT-${planted}`])).toEqual([]);
  });
});
