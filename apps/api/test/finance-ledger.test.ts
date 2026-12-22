import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { LedgerActor, NewLedgerEntry, Result } from '@gearlivo/domain';
import { ledgerNet } from '@gearlivo/domain';
import { postLedgerEntry, postRentCharges, reverseCharge, reverseLedgerEntry, reverseRentCharges } from '../src/modules/finance/index.ts';
import type { PostingContext } from '../src/modules/finance/index.ts';
import { withOrgTx } from '../src/pipeline/db.ts';
import type { Tx } from '../src/pipeline/db.ts';
import type { DomainError } from '../src/pipeline/define-command.ts';
import { createFinanceHarness, orgA, orgB, userA } from './support/finance-harness.ts';
import type { FinanceHarness } from './support/finance-harness.ts';

let h: FinanceHarness;
let counter = 0;
const now = new Date('2026-12-10T12:00:00.000Z');
const system: LedgerActor = { type: 'system' };
const owner: LedgerActor = { type: 'user', id: userA };

beforeAll(async () => {
  h = await createFinanceHarness();
});

afterAll(async () => {
  await h.close();
});

interface Rental {
  customer: string;
  rental: string;
  recipient: string;
  model: string;
}

async function one(sql: string, values: unknown[]): Promise<string> {
  const { rows } = await h.db.admin.query<{ id: string }>(sql, values);
  const id = rows[0]?.id;
  if (id === undefined) throw new Error(`no row for ${sql}`);
  return id;
}

async function newRental(org = orgA, status = 'reserved'): Promise<Rental> {
  counter += 1;
  const n = counter;
  const customer = await one(`INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, $2, $3, $4) RETURNING id`, [org, `Ledger Co ${String(n)}`, `ledger co ${String(n)}`, userA]);
  const recipient = await one(`INSERT INTO customers.recipient (org_id, customer_id, created_by) VALUES ($1, $2, $3) RETURNING id`, [org, customer, userA]);
  const model = await one(`INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', $2, $3) RETURNING id`, [org, `Ledger ${String(n)}`, `dell|ledger ${String(n)}`]);
  const rental = await one(`INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, created_by) VALUES ($1, $2, $3, 'daily', '2026-12-01', '2026-12-05', $4) RETURNING id`, [org, customer, status, userA]);
  return { customer, rental, recipient, model };
}

interface LineOptions {
  start?: string;
  status?: string;
  rate?: number | null;
  periods?: number | null;
  basis?: string | null;
}

async function newLine(r: Rental, org = orgA, options: LineOptions = {}): Promise<string> {
  counter += 1;
  const n = counter;
  const asset = await one(
    `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
     VALUES ($1, $2, $3, $4, $5, $6, 'available', 'A', 'catalog') RETURNING id`,
    [org, r.model, `GL-${String(800000 + n)}`, String(6000000000 + n), `LSER-${String(n)}`, `LSER${String(n)}`],
  );
  const rate = options.rate === undefined ? 100_000 : options.rate;
  const periods = options.periods === undefined ? 3 : options.periods;
  const basis = options.basis === undefined ? 'daily' : options.basis;
  return one(
    `INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, status, start_on, end_on, rate_basis, rate_paise, billable_periods)
     VALUES ($1, $2, $3, $4, $5, $6, '2026-12-31', $7, $8, $9) RETURNING id`,
    [org, r.rental, asset, r.recipient, options.status ?? 'reserved', options.start ?? '2026-12-01', basis, rate, periods],
  );
}

function context(overrides: Partial<PostingContext> = {}): PostingContext {
  return { orgId: orgA, actor: owner, commandId: randomUUID(), now, ...overrides };
}

function inTx<T>(fn: (tx: Tx) => Promise<T>, org = orgA): Promise<T> {
  return withOrgTx(h.db.app, { orgId: org, userId: userA }, fn);
}

function good<T>(result: Result<T, DomainError>): T {
  if (!result.ok) throw new Error(`expected ok, got ${result.error.code}: ${result.error.detail ?? ''}`);
  return result.value;
}

async function entries(rentalId: string): Promise<Record<string, unknown>[]> {
  const { rows } = await h.db.admin.query<Record<string, unknown>>(
    `SELECT id, type, charge_kind, amount_paise::text, effective_from::text, posted_on::text, reverses_entry_id, reason_code, charge_id, actor_type, source FROM finance.ledger_entry WHERE rental_id = $1 ORDER BY seq`,
    [rentalId],
  );
  return rows;
}

function payment(customer: string, amount: bigint, overrides: Partial<NewLedgerEntry> = {}): NewLedgerEntry {
  return { type: 'payment_recorded', amountPaise: amount, customerId: customer, paymentMethod: 'upi', actor: owner, commandId: randomUUID(), ...overrides };
}

describe('RF-017: the ledger is append-only and positive', () => {
  it('RF-017: UPDATE and DELETE are refused to the app role and, by trigger, to every role', async () => {
    const r = await newRental();
    good(await inTx((tx) => postLedgerEntry(tx, context(), payment(r.customer, 500n, { rentalId: r.rental }), { source: 'manual' })));
    await expect(h.db.withOrg(orgA, (q) => q.query('UPDATE finance.ledger_entry SET amount_paise = 1 WHERE rental_id = $1', [r.rental]))).rejects.toThrow(/permission denied/);
    await expect(h.db.withOrg(orgA, (q) => q.query('DELETE FROM finance.ledger_entry WHERE rental_id = $1', [r.rental]))).rejects.toThrow(/permission denied/);
    await expect(h.db.admin.query('UPDATE finance.ledger_entry SET amount_paise = 1 WHERE rental_id = $1', [r.rental])).rejects.toThrow(/append-only/);
    await expect(h.db.admin.query('DELETE FROM finance.ledger_entry WHERE rental_id = $1', [r.rental])).rejects.toThrow(/append-only/);
  });

  it('RF-017: a zero, negative or oversized amount is refused before the insert, and by the database check if sent raw', async () => {
    const r = await newRental();
    for (const amount of [0n, -5n, BigInt(Number.MAX_SAFE_INTEGER) + 1n]) {
      const result = await inTx((tx) => postLedgerEntry(tx, context(), payment(r.customer, amount), { source: 'manual' }));
      expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
    }
    await expect(
      h.db.withOrg(orgA, (q) => q.query(`INSERT INTO finance.ledger_entry (org_id, type, amount_paise, customer_id, payment_method, actor_id, command_id) VALUES ($1, 'payment_recorded', -1, $2, 'upi', $3, gen_random_uuid())`, [orgA, r.customer, userA])),
    ).rejects.toThrow(/check constraint/);
    expect(await entries(r.rental)).toEqual([]);
  });

  it('RF-017: amounts are exact bigint paise through the helper, including values beyond 32 bits', async () => {
    const r = await newRental();
    const id = good(await inTx((tx) => postLedgerEntry(tx, context(), payment(r.customer, 9_876_543_210_123n), { source: 'manual' }))).id;
    const { rows } = await h.db.admin.query<{ amount_paise: string }>('SELECT amount_paise::text FROM finance.ledger_entry WHERE id = $1', [id]);
    expect(rows[0]?.amount_paise).toBe('9876543210123');
  });
});

describe('RF-033: idempotent posting', () => {
  it('RF-033: the same source and key returns the first entry and writes nothing; a new key posts again', async () => {
    const r = await newRental();
    const key = `cmd:${randomUUID()}`;
    const first = good(await inTx((tx) => postLedgerEntry(tx, context(), payment(r.customer, 1000n), { source: 'manual', idempotencyKey: key })));
    const again = good(await inTx((tx) => postLedgerEntry(tx, context(), payment(r.customer, 1000n), { source: 'manual', idempotencyKey: key })));
    expect(again).toEqual({ id: first.id, replayed: true });
    expect(first.replayed).toBe(false);
    const other = good(await inTx((tx) => postLedgerEntry(tx, context(), payment(r.customer, 1000n), { source: 'manual', idempotencyKey: `${key}-2` })));
    expect(other.id).not.toBe(first.id);
  });

  it('RFT-039: RF-033: one gateway callback delivered five times at once, then five times in a row, posts once', async () => {
    const r = await newRental();
    const deliver = async () => good(await inTx((tx) => postLedgerEntry(tx, context(), payment(r.customer, 1000n), { source: 'gateway', idempotencyKey: `evt-${r.customer}` })));
    const results = await Promise.all(Array.from({ length: 5 }, deliver));
    for (let i = 0; i < 5; i += 1) results.push(await deliver());
    expect(new Set(results.map((result) => result.id)).size).toBe(1);
    expect(results.filter((result) => !result.replayed)).toHaveLength(1);
  });

  it('RF-033: the key is per organization', async () => {
    const a = await newRental();
    const b = await newRental(orgB);
    const key = `cmd:${randomUUID()}`;
    const first = good(await inTx((tx) => postLedgerEntry(tx, context(), payment(a.customer, 5n), { source: 'manual', idempotencyKey: key })));
    const second = good(await inTx((tx) => postLedgerEntry(tx, context({ orgId: orgB }), payment(b.customer, 5n), { source: 'manual', idempotencyKey: key }), orgB));
    expect(second.replayed).toBe(false);
    expect(second.id).not.toBe(first.id);
  });
});

describe('RF-028: reversals are new rows', () => {
  it('RF-028: a reversal links the original, repeats the amount, carries reason and actor, and the pair nets to zero', async () => {
    const r = await newRental();
    const line = await newLine(r);
    const original = good(await inTx((tx) => postLedgerEntry(tx, context(), payment(r.customer, 123_456n, { rentalId: r.rental, rentalLineId: line }), { source: 'manual' }))).id;
    const reversal = good(await inTx((tx) => reverseLedgerEntry(tx, context(), original, 'wrong_amount'))).id;
    const rows = await entries(r.rental);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ id: reversal, type: 'reversal', amount_paise: '123456', reverses_entry_id: original, reason_code: 'wrong_amount', actor_type: 'user', charge_kind: null });
    expect(rows[0]).toMatchObject({ id: original, type: 'payment_recorded', amount_paise: '123456' });
    const net = ledgerNet(rows.map((row) => ({ id: String(row['id']), type: row['type'] as 'payment_recorded' | 'reversal', amountPaise: BigInt(String(row['amount_paise'])), customerId: r.customer, reversesEntryId: (row['reverses_entry_id'] as string | null) ?? undefined })));
    expect(net).toBe(0n);
  });

  it('RF-028: a second reversal is ALREADY_REVERSED and writes nothing; so is a reversal of a reversal', async () => {
    const r = await newRental();
    const original = good(await inTx((tx) => postLedgerEntry(tx, context(), payment(r.customer, 10n, { rentalId: r.rental }), { source: 'manual' }))).id;
    const reversal = good(await inTx((tx) => reverseLedgerEntry(tx, context(), original, 'duplicate'))).id;
    expect(await inTx((tx) => reverseLedgerEntry(tx, context(), original, 'duplicate'))).toMatchObject({ ok: false, error: { code: 'ALREADY_REVERSED' } });
    expect(await inTx((tx) => reverseLedgerEntry(tx, context(), reversal, 'duplicate'))).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
    expect(await entries(r.rental)).toHaveLength(2);
  });

  it('RF-028: a reversal needs a reason', async () => {
    const r = await newRental();
    const original = good(await inTx((tx) => postLedgerEntry(tx, context(), payment(r.customer, 10n, { rentalId: r.rental }), { source: 'manual' }))).id;
    expect(await inTx((tx) => reverseLedgerEntry(tx, context(), original, ' '))).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
  });

  it('RF-028: four concurrent reversals of one entry commit exactly one', async () => {
    const r = await newRental();
    const original = good(await inTx((tx) => postLedgerEntry(tx, context(), payment(r.customer, 10n, { rentalId: r.rental }), { source: 'manual' }))).id;
    const results = await Promise.all(Array.from({ length: 4 }, () => inTx((tx) => reverseLedgerEntry(tx, context(), original, 'duplicate'))));
    expect(results.filter((x) => x.ok)).toHaveLength(1);
    expect(results.filter((x) => !x.ok && x.error.code === 'ALREADY_REVERSED')).toHaveLength(3);
    expect(await entries(r.rental)).toHaveLength(2);
  });

  it('RF-028: an unknown entry, and an entry of another organization, are NOT_FOUND', async () => {
    const b = await newRental(orgB);
    const foreign = good(await inTx((tx) => postLedgerEntry(tx, context({ orgId: orgB }), payment(b.customer, 10n), { source: 'manual' }), orgB)).id;
    expect(await inTx((tx) => reverseLedgerEntry(tx, context(), foreign, 'duplicate'))).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    expect(await inTx((tx) => reverseLedgerEntry(tx, context(), randomUUID(), 'duplicate'))).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  });
});

describe('RF-018: rent from the start date', () => {
  const rentOptions = (rentalId: string, today: string) => ({ today, rentalId, reason: 'rent_at_reserve' as const });

  it('RF-018: a future start date posts nothing; the start date posts rate x periods with effective_from = start', async () => {
    const r = await newRental();
    const line = await newLine(r, orgA, { start: '2026-12-15' });
    expect(good(await inTx((tx) => postRentCharges(tx, context(), rentOptions(r.rental, '2026-12-14'))))).toEqual([]);
    expect(await entries(r.rental)).toEqual([]);

    const posted = good(await inTx((tx) => postRentCharges(tx, context(), rentOptions(r.rental, '2026-12-15'))));
    expect(posted).toHaveLength(1);
    expect(posted[0]).toMatchObject({ lineId: line, amountPaise: 300_000n });
    const rows = await entries(r.rental);
    expect(rows).toEqual([expect.objectContaining({ type: 'charge_posted', charge_kind: 'rent', amount_paise: '300000', effective_from: '2026-12-15', actor_type: 'user', source: 'rent', charge_id: posted[0]?.chargeId })]);
    const charge = await h.db.admin.query(`SELECT state, kind, approver_type, decision_reason, effective_from::text AS effective_from, rental_line_id FROM finance.charge WHERE id = $1`, [posted[0]?.chargeId]);
    expect(charge.rows[0]).toMatchObject({ state: 'posted', kind: 'rent', approver_type: 'system', decision_reason: 'rent_at_reserve', effective_from: '2026-12-15', rental_line_id: line });
  });

  it('RF-018: a later run after the start date still bills from the start date, and a second run posts nothing', async () => {
    const r = await newRental();
    await newLine(r, orgA, { start: '2026-12-01' });
    const first = good(await inTx((tx) => postRentCharges(tx, context({ actor: system }), { today: '2026-12-09', reason: 'scheduled_period' })));
    expect(first.filter((p) => p.rentalId === r.rental)).toHaveLength(1);
    expect((await entries(r.rental))[0]).toMatchObject({ effective_from: '2026-12-01', actor_type: 'system' });
    const again = good(await inTx((tx) => postRentCharges(tx, context({ actor: system }), { today: '2026-12-10', reason: 'scheduled_period' })));
    expect(again.filter((p) => p.rentalId === r.rental)).toEqual([]);
    expect(await entries(r.rental)).toHaveLength(1);
  });

  it('RF-056: two runs at the same moment post one rent entry per line (unique natural key)', async () => {
    const r = await newRental();
    await newLine(r);
    await newLine(r);
    const runs = await Promise.all([1, 2, 3].map(() => inTx((tx) => postRentCharges(tx, context({ actor: system }), rentOptions(r.rental, '2026-12-10')))));
    expect(runs.flatMap((run) => good(run))).toHaveLength(2);
    expect(await entries(r.rental)).toHaveLength(2);
    const charges = await h.db.admin.query(`SELECT count(*)::int AS n FROM finance.charge WHERE rental_id = $1`, [r.rental]);
    expect(charges.rows[0]).toEqual({ n: 2 });
  });

  it('RF-056: draft and cancelled rentals, released lines, monthly lines and lines with no snapshot post nothing', async () => {
    const draft = await newRental(orgA, 'draft');
    await newLine(draft);
    const cancelled = await newRental(orgA, 'cancelled');
    await newLine(cancelled);
    const mixed = await newRental();
    await newLine(mixed, orgA, { status: 'released' });
    await newLine(mixed, orgA, { basis: 'monthly' });
    await newLine(mixed, orgA, { rate: null, periods: null, basis: null });
    for (const rental of [draft, cancelled, mixed]) {
      expect(good(await inTx((tx) => postRentCharges(tx, context(), rentOptions(rental.rental, '2026-12-10'))))).toEqual([]);
      expect(await entries(rental.rental)).toEqual([]);
    }
  });

  it('RF-010: rent above the safe amount is refused before any charge row is written', async () => {
    const r = await newRental();
    await newLine(r, orgA, { rate: 5_000_000_000_000_000, periods: 4 });
    const result = await inTx((tx) => postRentCharges(tx, context(), rentOptions(r.rental, '2026-12-10')));
    expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
    const charges = await h.db.admin.query(`SELECT count(*)::int AS n FROM finance.charge WHERE rental_id = $1`, [r.rental]);
    expect(charges.rows[0]).toEqual({ n: 0 });
  });

  it('RF-016: rent comes from the line snapshot, so a later policy change never alters it', async () => {
    const r = await newRental();
    await newLine(r, orgA, { rate: 100_000, periods: 4 });
    await h.db.admin.query(`INSERT INTO finance.price_policy (org_id, model_id, rate_basis, rate_paise, effective_from, created_by) VALUES ($1, $2, 'daily', 999999, '2026-01-01', $3)`, [orgA, r.model, userA]);
    const posted = good(await inTx((tx) => postRentCharges(tx, context(), rentOptions(r.rental, '2026-12-10'))));
    expect(posted[0]?.amountPaise).toBe(400_000n);
  });

  it('RF-040: posted_on is the organization date of the posting instant', async () => {
    const r = await newRental();
    await newLine(r);
    good(await inTx((tx) => postRentCharges(tx, context({ now: new Date('2026-10-31T19:00:00Z') }), rentOptions(r.rental, '2026-12-10'))));
    expect((await entries(r.rental))[0]).toMatchObject({ posted_on: '2026-11-01' });
  });

  it('RF-050: another organization cannot be posted into: its rental and lines are invisible', async () => {
    const b = await newRental(orgB);
    await newLine(b, orgB);
    expect(good(await inTx((tx) => postRentCharges(tx, context(), rentOptions(b.rental, '2026-12-10'))))).toEqual([]);
    expect(await entries(b.rental)).toEqual([]);
  });
});

describe('RF-018 / RF-028: cancelling after the start date reverses the rent', () => {
  it('RF-018: reverseRentCharges posts one full reversal per live rent charge, links each, marks the charges reversed, and nets to zero', async () => {
    const r = await newRental();
    await newLine(r, orgA, { rate: 50_000, periods: 2 });
    await newLine(r, orgA, { rate: 70_000, periods: 1 });
    good(await inTx((tx) => postRentCharges(tx, context(), { today: '2026-12-10', rentalId: r.rental, reason: 'rent_at_reserve' })));

    const reversals = good(await inTx((tx) => reverseRentCharges(tx, context(), r.rental, 'cancelled_before_dispatch')));
    expect(reversals).toHaveLength(2);
    const rows = await entries(r.rental);
    const charges = rows.filter((row) => row['type'] === 'charge_posted');
    const reversed = rows.filter((row) => row['type'] === 'reversal');
    expect(reversed.map((row) => row['reverses_entry_id']).sort()).toEqual(charges.map((row) => row['id']).sort());
    expect(reversed.map((row) => row['amount_paise']).sort()).toEqual(charges.map((row) => row['amount_paise']).sort());
    expect(reversed.every((row) => row['reason_code'] === 'cancelled_before_dispatch' && row['charge_kind'] === null)).toBe(true);
    const states = await h.db.admin.query<{ state: string }>('SELECT state FROM finance.charge WHERE rental_id = $1', [r.rental]);
    expect(states.rows.map((row) => row.state)).toEqual(['reversed', 'reversed']);
    const net = ledgerNet(rows.map((row) => ({ id: String(row['id']), type: row['type'] as 'charge_posted' | 'reversal', amountPaise: BigInt(String(row['amount_paise'])), customerId: r.customer, reversesEntryId: (row['reverses_entry_id'] as string | null) ?? undefined })));
    expect(net).toBe(0n);
    expect(good(await inTx((tx) => reverseRentCharges(tx, context(), r.rental, 'cancelled_before_dispatch')))).toEqual([]);
  });

  it('RF-026: reverseLedgerEntry refuses a charge_posted entry; reverseCharge is the way', async () => {
    const r = await newRental();
    await newLine(r);
    const [posted] = good(await inTx((tx) => postRentCharges(tx, context(), { today: '2026-12-10', rentalId: r.rental, reason: 'rent_at_reserve' })));
    const refused = await inTx((tx) => reverseLedgerEntry(tx, context(), posted?.entryId ?? '', 'charged_in_error'));
    expect(refused.ok).toBe(false);
    expect(refused.ok ? undefined : refused.error).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(refused.ok ? '' : refused.error.detail).toContain('reverseCharge');
  });

  it('RF-028: reverseCharge answers ALREADY_REVERSED the second time and INVALID_TRANSITION for a proposed charge', async () => {
    const r = await newRental();
    await newLine(r);
    const [posted] = good(await inTx((tx) => postRentCharges(tx, context(), { today: '2026-12-10', rentalId: r.rental, reason: 'rent_at_reserve' })));
    const chargeId = posted?.chargeId ?? '';
    good(await inTx((tx) => reverseCharge(tx, context(), chargeId, 'charged_in_error')));
    expect(await inTx((tx) => reverseCharge(tx, context(), chargeId, 'charged_in_error'))).toMatchObject({ ok: false, error: { code: 'ALREADY_REVERSED' } });
    const proposed = await one(
      `INSERT INTO finance.charge (org_id, rental_id, customer_id, kind, amount_paise, effective_from, state, proposed_by, command_id) VALUES ($1, $2, $3, 'service', 100, '2026-12-10', 'proposed', $4, gen_random_uuid()) RETURNING id`,
      [orgA, r.rental, r.customer, userA],
    );
    expect(await inTx((tx) => reverseCharge(tx, context(), proposed, 'charged_in_error'))).toMatchObject({ ok: false, error: { code: 'INVALID_TRANSITION' } });
    expect(await inTx((tx) => reverseCharge(tx, context(), randomUUID(), 'charged_in_error'))).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  });
});
