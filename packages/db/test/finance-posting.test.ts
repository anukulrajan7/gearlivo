import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';
import { actor, buildWorld } from './slice2-support.ts';
import type { World } from './slice2-support.ts';

const { orgA, orgB } = seedTwoOrgs();

let db: TestDatabase;
let world: World;
let worldB: World;

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: 6 });
  world = await buildWorld(db.admin, orgA);
  worldB = await buildWorld(db.admin, orgB);
  await db.admin.query(
    `INSERT INTO identity.organization (org_id, name, timezone, business_contact_email, lifecycle_state, created_by) VALUES ($1, 'A', 'Asia/Kolkata', 'a@x.test', 'trial', $2)`,
    [orgA, actor],
  );
});

afterAll(async () => {
  await db.close();
});

async function insertCharge(extra: Record<string, unknown> = {}): Promise<string> {
  const row = { kind: 'service', amount_paise: 1000, state: 'proposed', proposed_by: actor, effective_from: '2029-01-01', ...extra };
  const columns = ['org_id', 'rental_id', 'customer_id', 'command_id', ...Object.keys(row)];
  const values = [orgA, world.rental, world.customer, crypto.randomUUID(), ...Object.values(row)];
  const marks = columns.map((_, i) => `$${String(i + 1)}`);
  const { rows } = await db.withOrg(orgA, (q) => q.query<{ id: string }>(`INSERT INTO finance.charge (${columns.join(', ')}) VALUES (${marks.join(', ')}) RETURNING id`, values));
  const id = rows[0]?.id;
  if (id === undefined) throw new Error('no charge id');
  return id;
}

async function postEntry(columns: Record<string, unknown>): Promise<string> {
  const row = { type: 'charge_posted', amount_paise: 1000, customer_id: world.customer, rental_id: world.rental, effective_from: '2029-01-01', actor_type: 'system', command_id: crypto.randomUUID(), ...columns };
  const names = ['org_id', ...Object.keys(row)];
  const values = [orgA, ...Object.values(row)];
  const { rows } = await db.withOrg(orgA, (q) =>
    q.query<{ id: string }>(`INSERT INTO finance.ledger_entry (${names.join(', ')}) VALUES (${names.map((_, i) => `$${String(i + 1)}`).join(', ')}) RETURNING id`, values),
  );
  const id = rows[0]?.id;
  if (id === undefined) throw new Error('no entry id');
  return id;
}

describe('RF-010: amount bounds', () => {
  it('RF-010: a charge and a ledger entry may hold 9007199254740991 paise and no more', async () => {
    await expect(insertCharge({ amount_paise: '9007199254740992' })).rejects.toThrow(/charge_amount_paise_max/);
    await expect(postEntry({ type: 'payment_recorded', payment_method: 'cash', amount_paise: '9007199254740992' })).rejects.toThrow(/ledger_entry_amount_paise_max/);
    await insertCharge({ amount_paise: '9007199254740991' });
    await postEntry({ type: 'payment_recorded', payment_method: 'cash', amount_paise: '9007199254740991' });
  });
});

describe('RF-022: the charge table', () => {
  it('RF-022: a charge needs a rental, a known kind and a positive amount, and takes its customer from its rental', async () => {
    await expect(insertCharge({ kind: 'bonus' })).rejects.toThrow(/check constraint/);
    await expect(insertCharge({ amount_paise: 0 })).rejects.toThrow(/check constraint/);
    await expect(
      db.withOrg(orgA, (q) =>
        q.query(`INSERT INTO finance.charge (org_id, rental_id, customer_id, kind, amount_paise, effective_from, state, proposed_by, command_id) VALUES ($1, NULL, $2, 'service', 1, '2029-01-01', 'proposed', $3, gen_random_uuid())`, [orgA, world.customer, actor]),
      ),
    ).rejects.toThrow(/not-null/);
    const second = await db.admin.query<{ id: string }>(`INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, 'Other Co', 'other co', $2) RETURNING id`, [orgA, actor]);
    await expect(insertCharge({ customer_id: second.rows[0]?.id })).rejects.toThrow();
  });

  it('RF-022: late_fee needs a rental line; damage needs a discrepancy or finding; tax needs an invoice and the system approver', async () => {
    await expect(insertCharge({ kind: 'late_fee' })).rejects.toThrow(/check constraint/);
    await insertCharge({ kind: 'late_fee', rental_line_id: world.line });
    await expect(insertCharge({ kind: 'damage' })).rejects.toThrow(/check constraint/);
    await insertCharge({ kind: 'damage', discrepancy_id: crypto.randomUUID() });
    await expect(insertCharge({ kind: 'tax' })).rejects.toThrow(/check constraint/);
    await expect(insertCharge({ kind: 'service', tax_invoice_id: crypto.randomUUID() })).rejects.toThrow(/check constraint/);
    await expect(insertCharge({ kind: 'tax', tax_invoice_id: crypto.randomUUID() })).rejects.toThrow(/check constraint/);
  });

  it('RF-025: a second live charge for one discrepancy is refused; a reversed one frees the item', async () => {
    const discrepancy = crypto.randomUUID();
    const first = await insertCharge({ kind: 'damage', discrepancy_id: discrepancy });
    await expect(insertCharge({ kind: 'damage', discrepancy_id: discrepancy })).rejects.toMatchObject({ code: '23505' });
    await db.withOrg(orgA, (q) => q.query(`UPDATE finance.charge SET state = 'rejected', decided_at = now(), decided_by = $2, decision_reason = 'not_chargeable' WHERE id = $1`, [first, actor]));
    await insertCharge({ kind: 'damage', discrepancy_id: discrepancy });
  });

  it('RF-018: one rent charge per rental line', async () => {
    const line = world.line;
    await insertCharge({ kind: 'rent', rental_line_id: line, state: 'posted', approver_type: 'system', proposed_by: null, decided_at: new Date().toISOString() });
    await expect(insertCharge({ kind: 'rent', rental_line_id: line, state: 'posted', approver_type: 'system', proposed_by: null, decided_at: new Date().toISOString() })).rejects.toMatchObject({ code: '23505' });
  });

  it('RF-026: state moves only proposed to posted or rejected and posted to reversed; no DELETE; fixed columns have no UPDATE grant', async () => {
    const id = await insertCharge();
    const decide = (state: string) => db.withOrg(orgA, (q) => q.query(`UPDATE finance.charge SET state = $2, decided_at = now(), decided_by = $3, approver_type = 'user' WHERE id = $1`, [id, state, actor]));
    await expect(decide('reversed')).rejects.toThrow(/cannot go from/);
    await decide('posted');
    await expect(decide('rejected')).rejects.toThrow(/cannot go from/);
    await db.withOrg(orgA, (q) => q.query(`UPDATE finance.charge SET state = 'reversed' WHERE id = $1`, [id]));
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE finance.charge SET state = 'posted' WHERE id = $1`, [id]))).rejects.toThrow(/cannot go from/);
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE finance.charge SET amount_paise = 1 WHERE id = $1`, [id]))).rejects.toThrow(/permission denied/);
    await expect(db.withOrg(orgA, (q) => q.query(`DELETE FROM finance.charge WHERE id = $1`, [id]))).rejects.toThrow(/permission denied/);
  });

  it('RF-050: another organization cannot see or touch a charge', async () => {
    const id = await insertCharge();
    const seen = await db.withOrg(orgB, (q) => q.query(`SELECT 1 FROM finance.charge WHERE id = $1`, [id]));
    expect(seen.rowCount).toBe(0);
    expect(worldB.rental).not.toBe(world.rental);
  });
});

describe('RF-033 / RF-040 / RF-028: ledger posting rules', () => {
  it('RF-033: the same source and idempotency key posts once per organization; another key or source posts again', async () => {
    const key = `payment:${crypto.randomUUID()}`;
    await postEntry({ type: 'payment_recorded', charge_kind: null, effective_from: null, payment_method: 'upi', actor_type: 'user', actor_id: actor, source: 'manual', idempotency_key: key });
    await expect(postEntry({ type: 'payment_recorded', charge_kind: null, effective_from: null, payment_method: 'upi', actor_type: 'user', actor_id: actor, source: 'manual', idempotency_key: key })).rejects.toMatchObject({ code: '23505' });
    await postEntry({ type: 'payment_recorded', charge_kind: null, effective_from: null, payment_method: 'upi', actor_type: 'user', actor_id: actor, source: 'provider', idempotency_key: key });
  });

  it('RF-026: a charge is billed by exactly one charge_posted entry', async () => {
    const charge = await insertCharge({ kind: 'rent', rental_line_id: null, state: 'posted', approver_type: 'system', proposed_by: null, decided_at: new Date().toISOString() });
    await postEntry({ charge_kind: 'rent', charge_id: charge });
    await expect(postEntry({ charge_kind: 'rent', charge_id: charge })).rejects.toMatchObject({ code: '23505' });
    await expect(postEntry({ charge_kind: 'rent', charge_id: crypto.randomUUID() })).rejects.toMatchObject({ code: '23503' });
  });

  it('RF-040: posted_on is the organization-timezone date: 2026-10-31T19:00Z is 1 Nov in Asia/Kolkata', async () => {
    const id = await postEntry({ type: 'payment_recorded', charge_kind: null, effective_from: null, payment_method: 'cash', actor_type: 'user', actor_id: actor, occurred_at: '2026-10-31T19:00:00Z' });
    const { rows } = await db.admin.query<{ posted_on: string }>(`SELECT posted_on::text FROM finance.ledger_entry WHERE id = $1`, [id]);
    expect(rows[0]?.posted_on).toBe('2026-11-01');
  });

  it('RF-040: an organization with no timezone row falls back to UTC', async () => {
    const { rows } = await db.withOrg(orgB, async (q) => {
      await q.query(
        `INSERT INTO finance.ledger_entry (org_id, type, amount_paise, customer_id, payment_method, actor_id, command_id, occurred_at) VALUES ($1, 'payment_recorded', 5, $2, 'cash', $3, gen_random_uuid(), '2026-10-31T19:00:00Z')`,
        [orgB, worldB.customer, actor],
      );
      return q.query<{ posted_on: string }>(`SELECT posted_on::text FROM finance.ledger_entry WHERE amount_paise = 5`);
    });
    expect(rows[0]?.posted_on).toBe('2026-10-31');
  });

  it('RF-028: a reversal cannot exceed, cross customers, or target another reversal; and it nets the original to zero', async () => {
    const original = await postEntry({ type: 'payment_recorded', charge_kind: null, effective_from: null, payment_method: 'cash', actor_type: 'user', actor_id: actor, amount_paise: 700 });
    const reverse = (target: string, extra: Record<string, unknown> = {}) =>
      postEntry({ type: 'reversal', charge_kind: null, effective_from: null, actor_type: 'user', actor_id: actor, amount_paise: 700, reverses_entry_id: target, reason_code: 'duplicate', ...extra });
    await expect(reverse(original, { amount_paise: 701 })).rejects.toThrow(/cannot exceed/);
    const other = await db.admin.query<{ id: string }>(`INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, 'Third Co', 'third co', $2) RETURNING id`, [orgA, actor]);
    await expect(reverse(original, { customer_id: other.rows[0]?.id })).rejects.toThrow(/customer of the entry/);
    const reversal = await reverse(original);
    await expect(reverse(reversal)).rejects.toThrow(/cannot be reversed/);
    const { rows } = await db.admin.query<{ net: string }>(
      `SELECT sum(CASE type WHEN 'payment_recorded' THEN -amount_paise WHEN 'reversal' THEN amount_paise END)::text AS net FROM finance.ledger_entry WHERE id = ANY ($1::uuid[])`,
      [[original, reversal]],
    );
    expect(rows[0]?.net).toBe('0');
  });
});
