import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { commandRegistry } from '@gearlivo/contracts';
import { assetDetailQuery, assetListQuery, assetScanQuery, selectAssetByScanInput, selectAssetDetail, selectAssetList } from '@gearlivo/sdk';
import type { Client } from '../src/client.ts';
import { watchOnce } from '../src/query.ts';
import { createAsset, createModel, createOrg, joinOrg, openAdmin, signedInClient, syncedResult } from '../src/world.ts';

const stack = inject('stack');

describe.skipIf(stack === null)('unit lookup, custody and history on a small fleet (CTT-030, CTT-036, CTT-037, SHT-008)', () => {
  let admin: pg.Pool;
  const clients: Client[] = [];
  let owner: Client;
  let warehouse: Client;
  let technician: Client;
  let orgName: string;
  let modelId: string;
  let availableId: string;
  let recipientId: string;
  let lostId: string;
  let ownCode = '';
  let otherOrgCode = '';

  async function sync(client: Client): Promise<Client> {
    clients.push(client);
    await client.connect();
    await client.waitForFirstSync();
    return client;
  }

  async function publicCodeOf(assetId: string): Promise<string> {
    const { rows } = await admin.query<{ public_code: string }>('SELECT public_code FROM catalog.asset_unit WHERE id = $1', [assetId]);
    return rows[0]?.public_code ?? '';
  }

  beforeAll(async () => {
    if (stack === null) return;
    admin = openAdmin(stack);
    orgName = `Small Rentals ${randomUUID().slice(0, 6)}`;
    owner = await signedInClient({ stack, label: 'owner-small' });
    clients.push(owner);
    const orgId = await createOrg(owner, orgName);
    modelId = await createModel(owner, 'Dell', `Latitude ${randomUUID().slice(0, 6)}`);
    const available = await createAsset(owner, modelId, `AVAIL-${randomUUID().slice(0, 8).toUpperCase()}`);
    const recipient = await createAsset(owner, modelId, `RECIP-${randomUUID().slice(0, 8).toUpperCase()}`);
    const lost = await createAsset(owner, modelId, `LOST-${randomUUID().slice(0, 8).toUpperCase()}`);
    availableId = available.assetId;
    recipientId = recipient.assetId;
    lostId = lost.assetId;
    await admin.query(`UPDATE catalog.asset_unit SET state = 'out' WHERE id = $1`, [recipientId]);
    await admin.query(
      `INSERT INTO catalog.movement (org_id, asset_id, from_custody_type, to_custody_type, to_custody_ref, method, actor_id, command_id)
       VALUES ($1, $2, 'stock_location', 'recipient', gen_random_uuid(), 'handover', $3, gen_random_uuid())`,
      [orgId, recipientId, owner.userId()],
    );
    syncedResult(await owner.send('asset.markLost', { asset_id: lostId, row_version: lost.rowVersion }), 'asset.markLost');
    ownCode = await publicCodeOf(availableId);

    const other = await signedInClient({ stack, label: 'owner-other' });
    clients.push(other);
    await createOrg(other, 'Other Rentals');
    const otherModel = await createModel(other, 'HP', `ProBook ${randomUUID().slice(0, 6)}`);
    otherOrgCode = await publicCodeOf((await createAsset(other, otherModel, `OTHER-${randomUUID().slice(0, 8).toUpperCase()}`)).assetId);

    warehouse = await signedInClient({ stack, label: 'warehouse-small' });
    await joinOrg(admin, owner, warehouse, 'warehouse');
    technician = await signedInClient({ stack, label: 'technician-small' });
    await joinOrg(admin, owner, technician, 'technician');
    await sync(owner);
    await sync(warehouse);
    await sync(technician);
    await owner.waitFor(async () => (await owner.count('asset_unit')) === 3 && (await owner.count('movement')) >= 4);
    await warehouse.waitFor(async () => (await warehouse.count('asset_unit')) === 3 && (await warehouse.count('movement')) >= 4);
    await technician.waitFor(async () => (await technician.count('org_basics')) === 1);
  });

  afterAll(async () => {
    for (const client of clients) await client.close();
    if (stack === null) return;
    await admin.end();
  });

  async function resolve(client: Client, input: string): Promise<ReturnType<typeof selectAssetByScanInput>> {
    const { rows } = await watchOnce(client.adapter, assetScanQuery(input));
    return selectAssetByScanInput(rows, input);
  }

  it('CTT-030: a code of another organization, a code that never existed and a unit outside a technician scope give one identical result', async () => {
    expect(await resolve(owner, ownCode)).toMatchObject({ kind: 'found' });
    const technicianOwnOrgCode = await resolve(technician, ownCode);
    const foreign = await resolve(technician, `https://app.example.test/q/${otherOrgCode}`);
    const unknown = await resolve(technician, 'ZZZZZZZZZZ');
    expect(foreign).toEqual({ kind: 'not-found' });
    expect(unknown).toEqual({ kind: 'not-found' });
    expect(technicianOwnOrgCode).toEqual({ kind: 'not-found' });
    expect(JSON.stringify(foreign)).toBe(JSON.stringify(unknown));
    expect(JSON.stringify(technicianOwnOrgCode)).toBe(JSON.stringify(unknown));
    expect(Object.keys(foreign)).toEqual(['kind']);
    const orgRows = await technician.adapter.getAll('SELECT name FROM org_basics');
    expect(orgRows.map((row) => row['name'])).toEqual([orgName]);
  });

  it('SHT-008: a code absent from the replica and a code present only in another organization show the same not-found result', async () => {
    const absent = await resolve(warehouse, 'ZZZZZZZZZZ');
    const foreign = await resolve(warehouse, otherOrgCode);
    const foreignAsTag = await resolve(warehouse, `https://other.example.test/q/${otherOrgCode.toLowerCase()}`);
    expect(absent).toEqual({ kind: 'not-found' });
    expect(foreign).toEqual(absent);
    expect(foreignAsTag).toEqual(absent);
    expect(JSON.stringify(foreign)).toBe(JSON.stringify(absent));
    const orgRows = await warehouse.adapter.getAll('SELECT name FROM org_basics');
    expect(orgRows.map((row) => row['name'])).toEqual([orgName]);
  });

  async function detail(client: Client, assetId: string) {
    const { rows } = await watchOnce(client.adapter, assetDetailQuery(assetId));
    return selectAssetDetail(rows);
  }

  it('CTT-036: the owner and the warehouse replicas both carry custody type recipient, and no recipient name reaches either', async () => {
    for (const client of [owner, warehouse]) {
      const unit = await detail(client, recipientId);
      expect(unit?.custodian.type).toBe('recipient');
      expect(unit?.state).toBe('out');
      const columns = await client.adapter.getAll('PRAGMA table_info(movement)');
      expect(columns.map((column) => String(column['name'])).filter((name) => /name|email|phone/i.test(name))).toEqual([]);
    }
  });

  it('CTT-036: a lost unit reads state lost for both roles (the screen labels it "Last known")', async () => {
    for (const client of [owner, warehouse]) {
      const unit = await detail(client, lostId);
      expect(unit?.state).toBe('lost');
      const { rows } = await watchOnce(client.adapter, assetListQuery({ states: ['lost'] }));
      expect(selectAssetList(rows).map((item) => item.id)).toEqual([lostId]);
    }
  });

  it('CTT-037: history lists the typed events newest first, and no command accepts a new entry', async () => {
    const created = await createAsset(owner, modelId, `HIST-${randomUUID().slice(0, 8).toUpperCase()}`);
    syncedResult(await owner.send('asset.update', { asset_id: created.assetId, row_version: created.rowVersion, condition_grade: 'B' }), 'asset.update');
    await admin.query(
      `INSERT INTO catalog.movement (org_id, asset_id, from_custody_type, to_custody_type, method, actor_id, command_id)
       SELECT org_id, id, 'stock_location', 'staff', 'handover', $2, gen_random_uuid() FROM catalog.asset_unit WHERE id = $1`,
      [created.assetId, owner.userId()],
    );
    await admin.query(
      `INSERT INTO catalog.movement (org_id, asset_id, from_custody_type, to_custody_type, method, actor_id, command_id)
       SELECT org_id, id, 'staff', 'stock_location', 'return', $2, gen_random_uuid() FROM catalog.asset_unit WHERE id = $1`,
      [created.assetId, owner.userId()],
    );
    syncedResult(await owner.send('label.generate', { asset_ids: [created.assetId], layout: 'single_50x25' }), 'label.generate');

    for (const client of [owner, warehouse]) {
      await client.waitFor(async () => (await client.adapter.getAll('SELECT id FROM asset_event WHERE subject_id = ?', [created.assetId])).length === 3);
      await client.waitFor(async () => (await client.adapter.getAll('SELECT id FROM movement WHERE asset_id = ?', [created.assetId])).length === 3);
      const events = await client.adapter.getAll('SELECT kind, seq FROM asset_event WHERE subject_id = ? ORDER BY seq DESC', [created.assetId]);
      const kinds = events.map((event) => String(event['kind']));
      expect(kinds).toHaveLength(3);
      expect(kinds.at(-1)).toBe('asset_created');
      expect(kinds[0]).toMatch(/label/);
      const seqs = events.map((event) => Number(event['seq']));
      expect(seqs).toEqual([...seqs].sort((a, b) => b - a));
      const movements = await client.adapter.getAll('SELECT to_custody_type, seq FROM movement WHERE asset_id = ? ORDER BY seq DESC', [created.assetId]);
      expect(movements.map((movement) => String(movement['to_custody_type']))).toEqual(['stock_location', 'staff', 'stock_location']);
    }
    const writers = Object.keys(commandRegistry).filter((type) => /event|history|note|comment|log|movement/i.test(type));
    expect(writers).toEqual([]);
    expect(owner.commands.canSubmit('history.add')).toEqual({ ok: false, reason: 'unknown-type' });
  });
});
