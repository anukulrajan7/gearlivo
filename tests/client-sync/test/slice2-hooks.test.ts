import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  actionEventsQuery,
  actionEvidenceQuery,
  actionLinesQuery,
  actionNotesQuery,
  actionQuery,
  assetStateQuery,
  assignedActionsQuery,
  createReadApi,
  dueLinesQuery,
  evidenceForLineQuery,
  inspectionActionsQuery,
  proposedActionsQuery,
  rentalDetailQuery,
  rentalLineQuery,
  rentalLinesQuery,
  rentalListQuery,
  selectActionDetail,
  selectActionList,
  selectDueList,
  selectHandoverLine,
  selectInspection,
  selectReturnLine,
  selectProposals,
  selectRentalDetail,
  selectRentalList,
} from '@gearlivo/sdk';
import type { Client } from '../src/client.ts';
import { watchOnce } from '../src/query.ts';
import { createAsset, createModel, createOrg, joinOrg, openAdmin, signedInClient } from '../src/world.ts';

const stack = inject('stack');

interface Seed {
  rentalId: string;
  dueLineId: string;
  dueAssetId: string;
  futureLineId: string;
  deliverActionId: string;
  ownerActionId: string;
  proposedActionId: string;
  recipientName: string;
  customerName: string;
  ratePaise: number;
}

async function one(admin: pg.Pool, sql: string, values: unknown[]): Promise<string> {
  const { rows } = await admin.query<{ id: string }>(sql, values);
  return rows[0]?.id ?? '';
}

describe.skipIf(stack === null)('slice-2 read hooks over the real PowerSync stack (GP-020, GP-051, SA-050, CUR-029)', () => {
  let admin: pg.Pool;
  const clients: Client[] = [];
  let owner: Client;
  let warehouse: Client;
  let seed: Seed;

  beforeAll(async () => {
    if (stack === null) return;
    admin = openAdmin(stack);
    owner = await signedInClient({ stack, label: 'owner-hooks' });
    clients.push(owner);
    const org = await createOrg(owner, 'Hooks Rentals');
    warehouse = await signedInClient({ stack, label: 'warehouse-hooks' });
    clients.push(warehouse);
    await joinOrg(admin, owner, warehouse, 'warehouse');

    const ownerId = owner.userId();
    const model = await createModel(owner, 'Dell', `HooksModel-${randomUUID().slice(0, 6)}`);
    const asset1 = await createAsset(owner, model, `HK-${randomUUID().slice(0, 8)}`);
    const asset2 = await createAsset(owner, model, `HK-${randomUUID().slice(0, 8)}`);
    const customerName = `Hooks-Customer-${randomUUID().slice(0, 6)}`;
    const recipientName = `Hooks-Recipient-${randomUUID().slice(0, 6)}`;
    const ratePaise = 4_200_123;
    const customer = await one(admin, `INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, $2, $3, $4) RETURNING id`, [org, customerName, customerName.toLowerCase(), ownerId]);
    const address = await one(admin, `INSERT INTO customers.customer_address (org_id, customer_id, label, lines, city, state, pin) VALUES ($1, $2, 'Site', 'Hooks street', 'Pune', 'Maharashtra', '411001') RETURNING id`, [org, customer]);
    const recipient = await one(admin, `INSERT INTO customers.recipient (org_id, customer_id, delivery_address_id, display_name, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id`, [org, customer, address, recipientName, ownerId]);
    await admin.query(`INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, phone, verification_method, proposed_by, command_id) VALUES ($1, 'recipient', $2, $3, 'hooks@example.test', '+91-90000-00000', 'code', $4, gen_random_uuid())`, [org, recipient, recipientName, ownerId]);
    const rentalId = await one(
      admin,
      `INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, preview_hash, created_by) VALUES ($1, $2, 'reserved', 'daily', '2020-01-01', '2020-01-05', 'hooks-preview', $3) RETURNING id`,
      [org, customer, ownerId],
    );
    async function line(asset: string, status: 'reserved' | 'out', endOn: string): Promise<string> {
      const id = await one(
        admin,
        `INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, status, start_on, end_on, policy_id, rate_basis, rate_paise, billable_periods, late_fee_bp, expected_deposit_paise, dispatched_at)
         VALUES ($1, $2, $3, $4, $5, '2020-01-01', $6, gen_random_uuid(), 'daily', $7, 5, 1500, 100000, CASE WHEN $5 = 'out' THEN now() END) RETURNING id`,
        [org, rentalId, asset, recipient, status, endOn, ratePaise],
      );
      await admin.query(`INSERT INTO rental.reservation (org_id, rental_id, rental_line_id, asset_id, start_on, end_on, created_by) VALUES ($1, $2, $3, $4, '2020-01-01', $5, $6)`, [org, rentalId, id, asset, endOn, ownerId]);
      return id;
    }
    const dueLineId = await line(asset1.assetId, 'out', '2020-01-05');
    const futureLineId = await line(asset2.assetId, 'reserved', '2099-01-05');

    async function action(type: string, state: string, assignee: string | null, lineId: string | null): Promise<string> {
      const client = await admin.connect();
      try {
        await client.query('BEGIN');
        const id = (await client.query<{ id: string }>(`INSERT INTO actions.smart_action (org_id, type, state, origin, rental_id, assignee_id, proposed_by) VALUES ($1, $2, $3, 'operator', $4, $5, $6) RETURNING id`, [org, type, state === 'assigned' ? 'approved' : state, rentalId, assignee, ownerId])).rows[0]?.id ?? '';
        if (lineId) await client.query(`INSERT INTO actions.smart_action_line (org_id, action_id, rental_id, rental_line_id) VALUES ($1, $2, $3, $4)`, [org, id, rentalId, lineId]);
        await client.query('COMMIT');
        if (state === 'assigned') await client.query(`UPDATE actions.smart_action SET state = 'assigned', due_at = now() + interval '1 day' WHERE org_id = $1 AND id = $2`, [org, id]);
        const event = (await client.query<{ id: string }>(`INSERT INTO actions.action_event (org_id, action_id, kind, actor_type, actor_id, to_state, command_id) VALUES ($1, $2, 'assigned', 'user', $3, $4, gen_random_uuid()) RETURNING id`, [org, id, ownerId, state])).rows[0]?.id ?? '';
        await client.query(`INSERT INTO actions.action_note (org_id, event_id, author_id, body) VALUES ($1, $2, $3, 'hooks note')`, [org, event, ownerId]);
        return id;
      } finally {
        client.release();
      }
    }
    const deliverActionId = await action('DELIVER', 'assigned', warehouse.userId(), futureLineId);
    const ownerActionId = await action('DELIVER', 'assigned', ownerId, dueLineId);
    const proposedActionId = await action('COLLECT', 'proposed', null, dueLineId);
    seed = { rentalId, dueLineId, dueAssetId: asset1.assetId, futureLineId, deliverActionId, ownerActionId, proposedActionId, recipientName, customerName, ratePaise };

    for (const client of clients) {
      await client.connect();
      await client.waitForFirstSync();
    }
    await owner.waitFor(async () => (await owner.count('smart_action')) === 3 && (await owner.count('rental_line')) === 2 && (await owner.count('smart_action_line')) === 3 && (await owner.count('contact_version')) === 1);
    await warehouse.waitFor(async () => (await warehouse.count('smart_action')) === 1 && (await warehouse.count('rental_line')) === 2 && (await warehouse.count('recipient')) === 1);
  });

  afterAll(async () => {
    if (stack === null) return;
    for (const client of clients) await client.close();
    await admin.end();
  });

  async function read(client: Client, query: { sql: string; params: readonly (string | number | null)[] }) {
    return (await watchOnce(client.adapter, query)).rows;
  }

  it('GP-008, CUR-029: useRentals and useRental give the owner the customer and money, and the warehouse neither', async () => {
    const ownerList = selectRentalList(await read(owner, rentalListQuery({ status: 'reserved' })));
    expect(ownerList).toHaveLength(1);
    expect(ownerList[0]).toMatchObject({ id: seed.rentalId, customerName: seed.customerName, lineCount: 2, statusLabelKey: 'gp.rental.status.reserved' });
    const ownerDetail = selectRentalDetail(await read(owner, rentalDetailQuery(seed.rentalId)), await read(owner, rentalLinesQuery(seed.rentalId)));
    expect(ownerDetail?.lines.map((l) => l.ratePaise)).toEqual([seed.ratePaise, seed.ratePaise]);
    expect(ownerDetail?.lines.every((l) => l.serial !== null && l.reservationStatus !== null && l.recipientName === seed.recipientName)).toBe(true);

    const warehouseList = selectRentalList(await read(warehouse, rentalListQuery()));
    expect(warehouseList[0]?.customerName).toBeNull();
    const warehouseDetail = selectRentalDetail(await read(warehouse, rentalDetailQuery(seed.rentalId)), await read(warehouse, rentalLinesQuery(seed.rentalId)));
    expect(warehouseDetail?.lines.map((l) => [l.ratePaise, l.expectedDepositPaise])).toEqual([[null, null], [null, null]]);
    expect(warehouseDetail?.lines.every((l) => l.recipientName === seed.recipientName)).toBe(true);
    expect(selectRentalList(await read(owner, rentalListQuery({ status: 'cancelled' })))).toEqual([]);
  });

  it.each([['owner'], ['warehouse']] as const)('GP-020, GP-051: useRentalDue for the %s lists the overdue line out and not the reserved one', async (who) => {
    const client = who === 'owner' ? owner : warehouse;
    const due = selectDueList(await read(client, dueLinesQuery()), '2026-12-18');
    expect(due.overdue.map((l) => l.id)).toEqual([seed.dueLineId]);
    expect(due.dueSoon).toEqual([]);
  });

  it('SA-050: useAssignedActions gives each device only its own open actions of the kind', async () => {
    const mine = selectActionList(await read(owner, assignedActionsQuery('DELIVER', owner.userId())));
    expect(mine.map((a) => a.id)).toEqual([seed.ownerActionId]);
    const theirs = selectActionList(await read(warehouse, assignedActionsQuery('DELIVER', warehouse.userId())));
    expect(theirs.map((a) => a.id)).toEqual([seed.deliverActionId]);
    expect(selectActionList(await read(warehouse, assignedActionsQuery('DELIVER', owner.userId())))).toEqual([]);
    expect(selectActionList(await read(warehouse, assignedActionsQuery('INSPECT', warehouse.userId())))).toEqual([]);
  });

  it('SA-051: useAction returns lines, events, notes and the recipient name, and the warehouse sees no effect amount', async () => {
    for (const [client, actionId] of [[owner, seed.ownerActionId], [warehouse, seed.deliverActionId]] as const) {
      const detail = selectActionDetail(
        await read(client, actionQuery(actionId)),
        await read(client, actionLinesQuery(actionId)),
        await read(client, actionEventsQuery(actionId)),
        await read(client, actionNotesQuery(actionId)),
        await read(client, actionEvidenceQuery(actionId)),
      );
      expect(detail?.type).toBe('DELIVER');
      expect(detail?.lines).toHaveLength(1);
      expect(detail?.lines[0]?.recipientName).toBe(seed.recipientName);
      expect(detail?.events.map((e) => e.kind)).toEqual(['assigned']);
      expect(detail?.events[0]?.effect).toBeNull();
      expect(detail?.notes.map((n) => n.body)).toEqual(['hooks note']);
    }
    expect(selectActionDetail(await read(warehouse, actionQuery(seed.ownerActionId)), [], [], [], [])).toBeUndefined();
  });

  it('GP-014: useHandoverLine reads the synced line and shows a queued scan as waiting, never as handed over', async () => {
    const lineRows = await read(warehouse, rentalLineQuery(seed.futureLineId));
    const evidence = await read(warehouse, evidenceForLineQuery(seed.futureLineId));
    const view = selectHandoverLine(lineRows, evidence, await warehouse.adapter.queue.list(), seed.futureLineId);
    expect(view?.scanState).toBe('not-scanned');
    expect(view?.line.recipientName).toBe(seed.recipientName);
    const outLine = selectHandoverLine(await read(owner, rentalLineQuery(seed.dueLineId)), [], [], seed.dueLineId);
    expect(outLine?.scanState).toBe('handed-over');
  });

  it('GP-022, GP-026: useReturnLine and useInspection read the synced line and unit, with nothing queued', async () => {
    const returnView = selectReturnLine(await read(owner, rentalLineQuery(seed.dueLineId)), await owner.adapter.queue.list(), seed.dueLineId);
    expect(returnView).toMatchObject({ scanState: 'not-scanned', scanRejected: false, queuedCommandCount: 0 });
    expect(returnView?.line.recipientName).toBe(seed.recipientName);
    for (const client of [owner, warehouse]) {
      const inspection = selectInspection(await read(client, assetStateQuery(seed.dueAssetId)), await read(client, inspectionActionsQuery(seed.dueAssetId)), await client.adapter.queue.list(), seed.dueAssetId);
      expect(inspection).toMatchObject({ assetId: seed.dueAssetId, assetState: 'available', actionId: undefined, recordQueued: false, available: true });
    }
  });

  it('GP-077, GP-079: useProposals lists the proposed action for the owner, and the pending-adjustments read is online-only and role-gated', async () => {
    const proposed = selectActionList(await read(owner, proposedActionsQuery()));
    expect(selectProposals(undefined, proposed)).toMatchObject([{ kind: 'action', id: seed.proposedActionId, actionType: 'COLLECT' }]);
    expect(selectActionList(await read(warehouse, proposedActionsQuery()))).toEqual([]);

    const ownerRead = await createReadApi({ http: owner.http, session: owner.session }).pendingDepositAdjustments();
    expect(ownerRead).toEqual({ kind: 'ok', data: { items: [] } });
    const warehouseRead = await createReadApi({ http: warehouse.http, session: warehouse.session }).pendingDepositAdjustments();
    expect(warehouseRead.kind).toBe('forbidden');
  });
});
