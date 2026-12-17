import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { Client } from '../src/client.ts';
import { findStrings } from '../src/scan.ts';
import { createAsset, createModel, createOrg, joinOrg, memberIdOf, openAdmin, signedInClient } from '../src/world.ts';
import type { Role } from '../src/world.ts';

const stack = inject('stack');

const syncedTables = ['organization', 'member', 'model', 'asset_unit', 'asset_event', 'movement', 'asset_financial', 'org_basics', 'me', 'invite'] as const;

interface Marker {
  readonly model: string;
  readonly serial: string;
  readonly costPaise: number;
}

const expectedCounts: Record<Role, Record<string, number>> = {
  owner: { organization: 1, member: 4, model: 1, asset_unit: 1, asset_financial: 1, org_basics: 1, me: 1 },
  operations: { organization: 1, member: 4, model: 1, asset_unit: 1, asset_financial: 0, org_basics: 1, me: 1 },
  warehouse: { organization: 1, member: 0, model: 1, asset_unit: 1, asset_financial: 0, org_basics: 1, me: 1 },
  technician: { organization: 0, member: 0, model: 0, asset_unit: 0, asset_financial: 0, org_basics: 1, me: 1 },
};

function marker(label: string, costPaise: number): Marker {
  const tag = randomUUID().slice(0, 8).toUpperCase();
  return { model: `Model-${label}-${tag}`, serial: `SERIAL-${label}-${tag}`, costPaise };
}

describe.skipIf(stack === null)('device scope and role downgrade (CMT-027, CMT-028, CMT-055)', () => {
  let admin: pg.Pool;
  const clients: Client[] = [];
  const markerA = marker('ORGA', 7311237);
  const markerB = marker('ORGB', 9187654);
  let ownerA: Client;
  let orgA: string;
  let orgB: string;
  const devices = {} as Record<Role, Client>;

  function track(client: Client): Client {
    clients.push(client);
    return client;
  }

  async function sync(client: Client): Promise<Client> {
    await client.connect();
    await client.waitForFirstSync();
    return client;
  }

  async function memberWithAssets(role: Role, options: { secureDelete?: boolean } = {}): Promise<Client> {
    if (stack === null) throw new Error('no stack');
    const member = track(await signedInClient({ stack, label: role, ...(options.secureDelete === undefined ? {} : { secureDelete: options.secureDelete }) }));
    await joinOrg(admin, ownerA, member, role);
    return sync(member);
  }

  beforeAll(async () => {
    if (stack === null) return;
    admin = openAdmin(stack);
    ownerA = track(await signedInClient({ stack, label: 'owner-a' }));
    orgA = await createOrg(ownerA, 'Org A');
    const modelA = await createModel(ownerA, 'Dell', markerA.model);
    await createAsset(ownerA, modelA, markerA.serial, { purchase_cost_paise: markerA.costPaise });

    const ownerB = track(await signedInClient({ stack, label: 'owner-b' }));
    orgB = await createOrg(ownerB, 'Org B');
    const modelB = await createModel(ownerB, 'HP', markerB.model);
    await createAsset(ownerB, modelB, markerB.serial, { purchase_cost_paise: markerB.costPaise });

    devices.owner = await sync(ownerA);
    for (const role of ['operations', 'warehouse', 'technician'] as const) devices[role] = await memberWithAssets(role);
  });

  afterAll(async () => {
    for (const client of clients) await client.close();
    if (stack === null) return;
    await admin.end();
  });

  async function counts(client: Client): Promise<Record<string, number>> {
    const result: Record<string, number> = {};
    for (const table of syncedTables) result[table] = await client.count(table);
    return result;
  }

  it.each(['owner', 'operations', 'warehouse', 'technician'] as const)('CMT-027: the %s device holds only its own scope and zero org-B rows', async (role) => {
    const device = devices[role];
    await device.waitFor(async () => {
      const now = await counts(device);
      return Object.entries(expectedCounts[role]).every(([table, n]) => now[table] === n);
    });
    const now = await counts(device);
    for (const [table, n] of Object.entries(expectedCounts[role])) expect(now[table], `${role} ${table}`).toBe(n);
    for (const table of syncedTables) {
      const rows = await device.adapter.getAll(`SELECT org_id FROM ${table}`);
      for (const row of rows) expect(row['org_id'], `${role} ${table}`).toBe(orgA);
    }
    expect(orgB).not.toBe(orgA);
    const bytes = device.adapter.rawBytes();
    expect(findStrings(bytes, [markerB.serial, markerB.model, String(markerB.costPaise), orgB])).toEqual([]);
    if (role !== 'owner') expect(findStrings(bytes, [String(markerA.costPaise)])).toEqual([]);
  });

  it('CMT-027: positive control, the raw scan finds org-A data on the owner and the purchase cost only there', async () => {
    await devices.owner.adapter.checkpoint();
    expect(findStrings(devices.owner.adapter.rawBytes(), [markerA.serial, markerA.model, String(markerA.costPaise)])).toEqual([markerA.serial, markerA.model, String(markerA.costPaise)]);
    await devices.warehouse.adapter.checkpoint();
    expect(findStrings(devices.warehouse.adapter.rawBytes(), [markerA.serial, markerA.model])).toEqual([markerA.serial, markerA.model]);
  });

  async function downgradeToTechnician(member: Client): Promise<void> {
    const memberId = await memberIdOf(admin, orgA, member.userId());
    const changed = await ownerA.send('member.changeRole', { memberId, role: 'technician' });
    expect(changed.status).toBe('synced');
    expect(await member.session.refresh()).toBe(true);
    expect(member.session.store.getSnapshot().role).toBe('technician');
    await member.adapter.disconnect();
    await member.connect();
    await member.waitFor(async () => (await member.count('asset_unit')) === 0 && (await member.count('model')) === 0);
    await new Promise((resolve) => setTimeout(resolve, 2000));
    await member.adapter.checkpoint();
  }

  it('CMT-028: a role downgrade empties the rows the new role may not see, and secure_delete leaves no marker in the file or the WAL', async () => {
    const member = devices.warehouse;
    await member.adapter.checkpoint();
    expect(findStrings(member.adapter.rawBytes(), [markerA.serial, markerA.model])).toEqual([markerA.serial, markerA.model]);
    await downgradeToTechnician(member);
    for (const table of ['asset_unit', 'model', 'asset_event', 'movement', 'organization']) expect(await member.count(table), table).toBe(0);
    expect(await member.count('me')).toBe(1);
    expect(await member.count('org_basics')).toBe(1);
    expect(findStrings(member.adapter.rawBytes(), [markerA.serial, markerA.model])).toEqual([]);
    const pragma = await member.adapter.getAll('PRAGMA secure_delete');
    expect(Object.values(pragma[0] ?? {})[0]).toBe(1);
  });

  it('CMT-028: without secure_delete the same downgrade leaves the marker in freed pages (the scan can see it)', async () => {
    const member = await memberWithAssets('warehouse', { secureDelete: false });
    await member.waitFor(async () => (await member.count('asset_unit')) === 1);
    await member.adapter.checkpoint();
    expect(findStrings(member.adapter.rawBytes(), [markerA.serial])).toEqual([markerA.serial]);
    await downgradeToTechnician(member);
    expect(await member.count('asset_unit')).toBe(0);
    expect(findStrings(member.adapter.rawBytes(), [markerA.serial, markerA.model]).length).toBeGreaterThan(0);
  });

  it('CMT-028: a removed member gets no new credential and the device stops receiving rows', async () => {
    const member = await memberWithAssets('warehouse');
    const before = await member.count('asset_unit');
    expect(before).toBe(1);
    const memberId = await memberIdOf(admin, orgA, member.userId());
    expect((await ownerA.send('member.remove', { memberId })).status).toBe('synced');
    expect(await member.session.refresh()).toBe(false);
    await member.adapter.disconnect();
    await member.connect();
    const modelId = await createModel(ownerA, 'Lenovo', `After-removal-${randomUUID().slice(0, 6)}`);
    await createAsset(ownerA, modelId, `AFTER-${randomUUID().slice(0, 8).toUpperCase()}`);
    await new Promise((resolve) => setTimeout(resolve, 3000));
    expect(member.adapter.status().getSnapshot().connected).toBe(false);
    expect(await member.count('asset_unit')).toBe(before);
  });

  it('CMT-055: the session credential and the access token are not in the database or its WAL; a planted marker is (positive control)', async () => {
    const device = devices.owner;
    const sessionCredential = await device.credentials.read();
    const accessToken = await device.session.getAccessToken();
    expect(sessionCredential).toBeTruthy();
    expect(accessToken).toBeTruthy();
    const planted = `PLANTED-${randomUUID()}`;
    await device.adapter.enqueueCommand({
      commandId: randomUUID(),
      orgId: orgA,
      actorId: device.userId(),
      deviceId: device.deviceId,
      type: 'test.effect.offline',
      schemaVersion: 1,
      payload: { label: planted },
      payloadHash: 'a'.repeat(64),
      clientCreatedAt: new Date().toISOString(),
      createdOffsetMs: null,
    });
    const bytes = device.adapter.rawBytes();
    expect(findStrings(bytes, [planted])).toEqual([planted]);
    expect(findStrings(bytes, [`NOT-${planted}`])).toEqual([]);
    expect(findStrings(bytes, [sessionCredential ?? '', accessToken ?? ''])).toEqual([]);
    await device.adapter.checkpoint();
    expect(findStrings(device.adapter.rawBytes(), [sessionCredential ?? '', accessToken ?? ''])).toEqual([]);
    for (const role of ['operations', 'warehouse', 'technician'] as const) {
      const other = devices[role];
      expect(findStrings(other.adapter.rawBytes(), [(await other.credentials.read()) ?? '', (await other.session.getAccessToken()) ?? ''])).toEqual([]);
    }
  });
});
