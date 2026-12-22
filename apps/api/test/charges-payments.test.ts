import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import type { ChargeDetail, CustomerBalance, CustomerStatement, PendingCharges, Receivables, ReceivablesSummary, RentalMoney } from '@gearlivo/contracts';
import { commandRegistry } from '@gearlivo/contracts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { postRentCharges, reverseCharge } from '../src/modules/finance/index.ts';
import { withOrgTx } from '../src/pipeline/db.ts';
import { codeOf, createRentalsHarness, fixedNow, orgA, orgB, str, synced, userA, userOps, userOwner2, userWarehouse } from './support/rentals-harness.ts';
import type { Outcome, RentalsHarness } from './support/rentals-harness.ts';

// One database per test: receivables, approver counts and references are organization-wide facts.
let h: RentalsHarness;
beforeEach(async () => {
  h = await createRentalsHarness();
  await h.addMember(userOps, 'operations');
  await h.addMember(userWarehouse, 'warehouse');
});
afterEach(async () => {
  await h.close();
});

const DAY = 86_400_000;
const orgDate = (offset = 0): string => new Date(fixedNow.getTime() + 5.5 * 3_600_000 + offset * DAY).toISOString().slice(0, 10);
const addOwner2 = (): Promise<void> => h.addMember(userOwner2, 'owner');

interface World {
  customer: string;
  recipient: string;
  rental: string;
  line: string;
  asset: string;
}

interface RentalOptions {
  customer?: { customer: string; recipient: string };
  org?: string;
  status?: string;
  lineStatus?: string;
  rate?: number;
  start?: string;
  end?: string;
}

// Rows are written directly so that a test starts with a known balance of zero; rent posting has its own tests (finance-ledger.test.ts).
async function newRental(options: RentalOptions = {}): Promise<World> {
  const org = options.org ?? orgA;
  const who = options.customer ?? (await h.newCustomer(org));
  const asset = await h.newUnit(await h.newModel(org), org);
  const [start, end] = [options.start ?? orgDate(-5), options.end ?? orgDate(5)];
  const rental = await h.one(`INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, created_by) VALUES ($1, $2, $3, 'daily', $4, $5, $6) RETURNING id`, [org, who.customer, options.status ?? 'active', start, end, userA]);
  const line = await h.one(
    `INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, status, start_on, end_on, rate_basis, rate_paise, billable_periods, late_fee_bp)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'daily', $8, 1, 10000) RETURNING id`,
    [org, rental, asset, who.recipient, options.lineStatus ?? 'out', start, end, options.rate ?? 100_000],
  );
  return { ...who, rental, line, asset };
}

const setPoint = (enabled: boolean, thresholdPaise: number | null): Promise<unknown> =>
  h.sql(`INSERT INTO identity.approval_policy (org_id, version, points, created_by) SELECT $1, coalesce(max(version), 0) + 1, $2::jsonb, $3 FROM identity.approval_policy WHERE org_id = $1`, [
    orgA,
    JSON.stringify({ chargeFee: { enabled, thresholdPaise } }),
    userA,
  ]);

const propose = (w: World, amount: number, extra: Record<string, unknown> = {}, token = 'ops-a'): Promise<Outcome> => h.send('charge.propose', { rental_id: w.rental, kind: 'service', amount_paise: amount, ...extra }, { token });

/** A billed charge of any size: the approval point is off while it is made. */
async function bill(w: World, amount: number): Promise<string> {
  await setPoint(false, null);
  const id = str(synced(await propose(w, amount))['charge_id']);
  await setPoint(true, 200_000);
  return id;
}

const pay = (target: Record<string, unknown>, amount: number, extra: Record<string, unknown> = {}, options: { token?: string; commandId?: string } = {}): Promise<Outcome> =>
  h.send('payment.record', { ...target, amount_paise: amount, method: 'cash', received_on: orgDate(), ...extra }, options);

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- the caller names the contract type it expects
async function get<T>(path: string, token = 'owner-a'): Promise<{ status: number; body: T }> {
  const res = await h.app.request(path, { headers: { authorization: `Bearer ${token}` } });
  return { status: res.status, body: (await res.json()) as T };
}

async function post(path: string, payload: unknown, token = 'owner-a'): Promise<{ status: number; body: unknown }> {
  const res = await h.app.request(path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
  return { status: res.status, body: await res.json() };
}

const balance = async (customer: string): Promise<CustomerBalance> => (await get<CustomerBalance>(`/v1/finance/customers/${customer}/balance`)).body;
const count = async (where: string, values: unknown[] = []): Promise<number> => Number((await h.sql(`SELECT count(*)::int AS n FROM finance.ledger_entry WHERE ${where}`, values))[0]?.['n']);
const extensionsOf = (out: Outcome): Record<string, unknown> => (out.status === 'rejected' ? (out.problem.extensions ?? {}) : {});

const newDiscrepancy = (w: World): Promise<string> =>
  h.one(
    `INSERT INTO rental.discrepancy (org_id, kind, rental_id, rental_line_id, asset_id, item_name, source_command_type, actor_id, command_id)
     SELECT org_id, 'accessory_missing', rental_id, id, asset_id, $2, 'return.recordAccessories', $3, gen_random_uuid() FROM rental.rental_line WHERE id = $1 RETURNING id`,
    [w.line, `charger-${randomUUID().slice(0, 8)}`, userOps],
  );

/** An asset-only inspection, as made after a return, with one finding. */
async function newFinding(asset: string): Promise<string> {
  const action = await h.one(`INSERT INTO actions.smart_action (org_id, type, state, origin, asset_id, proposed_by) VALUES ($1, 'INSPECT', 'requested', 'system', $2, $3) RETURNING id`, [orgA, asset, userOps]);
  const inspection = await h.one(`INSERT INTO rental.inspection (org_id, action_id, asset_id, grade, outcome, actor_id, command_id) VALUES ($1, $2, $3, 'C', 'needs_repair', $4, gen_random_uuid()) RETURNING id`, [orgA, action, asset, userOps]);
  await h.sql(`INSERT INTO rental.inspection_check (org_id, inspection_id, check_key, result) VALUES ($1, $2, 'display', 'fail')`, [orgA, inspection]);
  return h.one(`INSERT INTO rental.inspection_finding (org_id, inspection_id, check_key, finding_type) VALUES ($1, $2, 'display', 'screen_damage') RETURNING id`, [orgA, inspection]);
}

const markReturned = (w: World, daysAgo: number): Promise<unknown> => h.sql(`UPDATE rental.rental_line SET status = 'returned', returned_at = clock_timestamp() - make_interval(days => $2) WHERE id = $1`, [w.line, daysAgo]);

describe('charge.propose', () => {
  it('RFT-025: RF-021: draft and cancelled rentals are refused; the four live states succeed', async () => {
    for (const status of ['draft', 'cancelled']) expect(codeOf(await propose(await newRental({ status }), 1_000)), status).toBe('INVALID_TRANSITION');
    for (const status of ['reserved', 'active', 'partially_returned', 'completed']) expect(codeOf(await propose(await newRental({ status }), 1_000)), status).toBe('synced');
  });

  it('RFT-026: RF-022: a person cannot propose rent, extension or tax, and a late fee names its line', async () => {
    const w = await newRental();
    for (const kind of ['rent', 'extension', 'tax', 'late_fee']) expect(codeOf(await propose(w, 1_000, { kind })), kind).toBe('VALIDATION_FAILED');
  });

  it('RFT-027: RF-023: ₹3,000 waits for approval with the policy stored; ₹1,000 bills at once by the system', async () => {
    await setPoint(true, 200_000);
    const w = await newRental();
    const big = synced(await propose(w, 300_000));
    expect(big).toMatchObject({ state: 'proposed', ledger_entry_id: null, approval: { required: true, reason: 'threshold_met', threshold_paise: 200_000, policy_version: 1 } });
    expect(await count('charge_id = $1', [big['charge_id']])).toBe(0);
    expect(await h.sql('SELECT approval_policy_version, approval_evaluation FROM finance.charge WHERE id = $1', [big['charge_id']])).toMatchObject([{ approval_policy_version: 1, approval_evaluation: { required: true } }]);

    const small = synced(await propose(w, 100_000));
    expect(small['state']).toBe('posted');
    expect(await h.sql('SELECT approver_type, decided_by, decision_reason FROM finance.charge WHERE id = $1', [small['charge_id']])).toEqual([{ approver_type: 'system', decided_by: null, decision_reason: 'below_threshold' }]);
    expect(await count(`charge_id = $1 AND type = 'charge_posted' AND amount_paise = 100000`, [small['charge_id']])).toBe(1);

    await setPoint(false, null);
    expect(synced(await propose(w, 9_000_000))).toMatchObject({ state: 'posted', approval: { reason: 'point_off', policy_version: 2 } });
  });

  it('RFT-027: RF-OQ-04: with no saved policy the point is on at ₹2,000', async () => {
    const w = await newRental();
    expect(synced(await propose(w, 200_000))['state']).toBe('proposed');
    expect(synced(await propose(w, 199_999))['state']).toBe('posted');
  });

  it('RFT-027: RF-023: the server derives the late fee; a different amount needs a reason', async () => {
    const w = await newRental({ start: orgDate(-10), end: orgDate(-3) });
    const late = { kind: 'late_fee', rental_line_id: w.line };
    const refused = await propose(w, 250_000, late);
    expect(codeOf(refused)).toBe('VALIDATION_FAILED');
    expect(extensionsOf(refused)).toEqual({ estimate_paise: 300_000 });
    const id = synced(await propose(w, 250_000, { ...late, amount_reason: 'grace_given', note: 'Courier was late' }))['charge_id'];
    expect((await get<ChargeDetail>(`/v1/finance/charges/${str(id)}`)).body).toMatchObject({ estimate_paise: 300_000, amount_paise: 250_000, amount_reason: 'grace_given', note: 'Courier was late', state: 'proposed' });
    const other = await newRental({ start: orgDate(-10), end: orgDate(-3) });
    synced(await propose(other, 300_000, { kind: 'late_fee', rental_line_id: other.line }));
  });

  it('RFT-027: RF-023: a late fee on a line that is not late needs a reason', async () => {
    const w = await newRental();
    const late = { kind: 'late_fee', rental_line_id: w.line };
    expect(codeOf(await propose(w, 1_000, late))).toBe('VALIDATION_FAILED');
    synced(await propose(w, 1_000, { ...late, amount_reason: 'other' }));
  });

  it('RFT-027: RF-013, RF-023: a unit that never went out has no late fee, in the form or in the charge', async () => {
    for (const lineStatus of ['reserved', 'released']) {
      const w = await newRental({ status: 'reserved', lineStatus, start: orgDate(-10), end: orgDate(-3) });
      expect((await post('/v1/pricing/preview/late', { rental_line_id: w.line })).body, lineStatus).toMatchObject({ late_periods: 0, amount_paise: 0 });
      const refused = await propose(w, 300_000, { kind: 'late_fee', rental_line_id: w.line });
      expect(codeOf(refused), lineStatus).toBe('VALIDATION_FAILED');
      expect(extensionsOf(refused)).toEqual({ estimate_paise: 0 });
    }
  });

  it('RF-019: the same lateness is not billed twice by accident, even by two people at once', async () => {
    await setPoint(false, null);
    const w = await newRental({ start: orgDate(-10), end: orgDate(-3) });
    const late = { kind: 'late_fee', rental_line_id: w.line };
    const both = await Promise.all([propose(w, 300_000, late), propose(w, 300_000, late, 'owner-a')]);
    expect(both.map(codeOf).sort()).toEqual(['VALIDATION_FAILED', 'synced']);
    expect(await count(`rental_id = $1 AND type = 'charge_posted'`, [w.rental])).toBe(1);
    synced(await propose(w, 100_000, { ...late, amount_reason: 'other' }));
  });

  it('RFT-028: RF-024: damage needs an item of this rental', async () => {
    const [w, other] = [await newRental(), await newRental()];
    expect(codeOf(await propose(w, 1_000, { kind: 'damage' }))).toBe('CHARGE_LINK_REQUIRED');
    expect(codeOf(await propose(w, 1_000, { kind: 'damage', discrepancy_id: await newDiscrepancy(other) }))).toBe('CHARGE_LINK_REQUIRED');
    expect(codeOf(await propose(w, 1_000, { kind: 'damage', finding_id: randomUUID() }))).toBe('CHARGE_LINK_REQUIRED');
    expect(codeOf(await propose(w, 1_000, { action_id: randomUUID() }))).toBe('CHARGE_LINK_REQUIRED');
    synced(await propose(w, 1_000, { kind: 'missing_accessory', discrepancy_id: await newDiscrepancy(w) }));
  });

  it("RFT-028: RF-024: a finding is charged to the rental that last returned the unit, never to the unit's next customer", async () => {
    const [first, next] = [await newRental(), await newRental()];
    await h.sql('UPDATE rental.rental_line SET asset_id = $2 WHERE id = $1', [next.line, first.asset]);
    await markReturned(first, 2);
    const finding = await newFinding(first.asset);
    expect(codeOf(await propose(next, 1_000, { kind: 'damage', finding_id: finding }))).toBe('CHARGE_LINK_REQUIRED');
    synced(await propose(first, 1_000, { kind: 'damage', finding_id: finding }));
  });

  it('RFT-029: RF-025: one live charge per item; a reversal or a rejection frees it', async () => {
    const w = await newRental();
    const item = { kind: 'damage', discrepancy_id: await newDiscrepancy(w) };
    const first = str(synced(await propose(w, 1_000, item))['charge_id']);
    const second = await propose(w, 1_000, item);
    expect(codeOf(second)).toBe('CHARGE_DUPLICATE_LINK');
    expect(extensionsOf(second)).toEqual({ charge_id: first });
    synced(await h.send('charge.reverse', { charge_id: first, reason_code: 'charged_in_error' }));
    const third = str(synced(await propose(w, 300_000, item))['charge_id']);
    synced(await h.send('charge.reject', { charge_id: third, reason_code: 'wrong_amount' }));
    synced(await propose(w, 1_000, item));
  });

  it('RFT-029: RF-025: money for one item is never asked for twice, as a charge and as a deduction', async () => {
    const w = await newRental();
    await h.sql('UPDATE rental.rental_line SET expected_deposit_paise = 500000 WHERE id = $1', [w.line]);
    synced(await h.send('deposit.record', { rental_id: w.rental, method: 'cash', allocations: [{ rental_line_id: w.line, amount_paise: 500_000 }] }));
    const deduct = (discrepancy: string): Promise<Outcome> => h.send('deposit.adjust.propose', { rental_line_id: w.line, amount_paise: 1_000, reason: 'Charger missing', discrepancy_id: discrepancy });
    const charge = (discrepancy: string): Promise<Outcome> => propose(w, 1_000, { kind: 'damage', discrepancy_id: discrepancy });

    const deducted = await newDiscrepancy(w);
    synced(await deduct(deducted));
    expect(codeOf(await charge(deducted))).toBe('CHARGE_DUPLICATE_LINK');
    const charged = await newDiscrepancy(w);
    synced(await charge(charged));
    expect(codeOf(await deduct(charged))).toBe('VALIDATION_FAILED');

    for (let i = 0; i < 4; i += 1) {
      const raced = await newDiscrepancy(w);
      const outcomes = await Promise.all([deduct(raced), charge(raced)]);
      expect(outcomes.filter((out) => out.status === 'synced')).toHaveLength(1);
    }
  });
});

describe('charge decisions', () => {
  const proposed = async (w: World, token = 'ops-a'): Promise<string> => str(synced(await propose(w, 300_000, {}, token))['charge_id']);

  it('RFT-030: RF-026: the proposer cannot approve; another owner can; two parallel approvals bill once', async () => {
    await addOwner2();
    const charge = await proposed(await newRental(), 'owner-a');
    const own = await h.send('charge.approve', { charge_id: charge });
    expect(codeOf(own)).toBe('FORBIDDEN');
    expect(extensionsOf(own)).toEqual({ reason: 'separation_of_duties' });
    expect(codeOf(await h.send('charge.approve', { charge_id: charge }, { token: 'ops-a' }))).toBe('FORBIDDEN');
    const both = await Promise.all([1, 2].map(() => h.send('charge.approve', { charge_id: charge }, { token: 'owner2-a' })));
    expect(both.map(codeOf).sort()).toEqual(['INVALID_TRANSITION', 'synced']);
    expect(await count(`charge_id = $1 AND type = 'charge_posted'`, [charge])).toBe(1);
  });

  it('RFT-073: RF-026: a solo owner approves their own charge only with a reason, and it is flagged and audited', async () => {
    const charge = await proposed(await newRental(), 'owner-a');
    const bare = await h.send('charge.approve', { charge_id: charge });
    expect(codeOf(bare)).toBe('FORBIDDEN');
    expect(extensionsOf(bare)).toEqual({ reason: 'separation_of_duties', solo_eligible: true });
    expect(codeOf(await h.send('charge.approve', { charge_id: charge, soloApproval: { reason: 'too short', confirmed: true } }))).toBe('VALIDATION_FAILED');
    expect(synced(await h.send('charge.approve', { charge_id: charge, soloApproval: { reason: 'Only owner in the shop', confirmed: true } }))['self_approved']).toBe(true);
    expect(await h.sql('SELECT self_approved, solo_reason FROM finance.charge WHERE id = $1', [charge])).toEqual([{ self_approved: true, solo_reason: 'Only owner in the shop' }]);
    expect(await h.sql(`SELECT detail->>'eligible_approvers' AS n FROM platform.audit_log WHERE action = 'charge.self_approved'`)).toEqual([{ n: '1' }]);
  });

  it('RFT-031: RF-027: an owner rejects, a proposer withdraws, and nothing reaches the ledger', async () => {
    await addOwner2();
    const w = await newRental();
    const [byOwner, byOps, byOther] = [await proposed(w), await proposed(w), await proposed(w, 'owner-a')];
    synced(await h.send('charge.reject', { charge_id: byOwner, reason_code: 'not_chargeable' }));
    expect(synced(await h.send('charge.reject', { charge_id: byOps, reason_code: 'withdrawn' }, { token: 'ops-a' }))['withdrawn']).toBe(true);
    expect(codeOf(await h.send('charge.reject', { charge_id: byOther, reason_code: 'waived' }, { token: 'ops-a' }))).toBe('FORBIDDEN');
    expect(synced(await h.send('charge.reject', { charge_id: byOther, reason_code: 'withdrawn' }))['withdrawn']).toBe(true);
    expect(codeOf(await h.send('charge.reject', { charge_id: byOwner, reason_code: 'waived' }))).toBe('INVALID_TRANSITION');
    expect(codeOf(await h.send('charge.approve', { charge_id: byOwner }, { token: 'owner2-a' }))).toBe('INVALID_TRANSITION');
    expect(await count('rental_id = $1', [w.rental])).toBe(0);
  });

  it('RF-021: a proposal cannot be billed once its rental is cancelled, and it leaves the estimate; it can still be rejected', async () => {
    const w = await newRental({ status: 'reserved', lineStatus: 'reserved' });
    const charge = await proposed(w);
    expect((await balance(w.customer)).estimated_paise).toBe(300_000);
    synced(await h.send('rental.cancel', { rental_id: w.rental }));
    expect((await balance(w.customer)).estimated_paise).toBe(0);
    expect((await get<PendingCharges>('/v1/finance/charges/pending-approval')).body.items).toEqual([]);
    expect((await get<RentalMoney>(`/v1/rentals/${w.rental}/money`)).body.charges).toMatchObject([{ charge_id: charge, state: 'proposed' }]);
    expect(codeOf(await h.send('charge.approve', { charge_id: charge }))).toBe('INVALID_TRANSITION');
    synced(await h.send('charge.reject', { charge_id: charge, reason_code: 'waived' }));
  });

  it('RF-028: reversing rent while the rental is being cancelled never deadlocks and reverses once', async () => {
    for (let i = 0; i < 6; i += 1) {
      const w = await newRental({ status: 'reserved', lineStatus: 'reserved' });
      const context = { orgId: orgA, actor: { type: 'user' as const, id: userA }, commandId: randomUUID(), now: fixedNow };
      const rent = await withOrgTx(h.db.app, { orgId: orgA, userId: userA }, (tx) => postRentCharges(tx, context, { today: orgDate(), rentalId: w.rental, reason: 'rent_at_reserve' }));
      const charge = rent.ok ? rent.value[0]?.chargeId : undefined;
      const [cancel, reverse] = await Promise.all([h.send('rental.cancel', { rental_id: w.rental }), h.send('charge.reverse', { charge_id: charge, reason_code: 'other' })]);
      expect(codeOf(cancel)).toBe('synced');
      expect(['synced', 'ALREADY_REVERSED']).toContain(codeOf(reverse));
      expect(await count(`rental_id = $1 AND type = 'reversal'`, [w.rental])).toBe(1);
    }
  });

  it('RFT-032: RF-028: one full reversal, then ALREADY_REVERSED; operations is refused and a proposal cannot be reversed', async () => {
    const w = await newRental();
    const charge = await bill(w, 500_000);
    const reverse = (id: string, token = 'owner-a'): Promise<Outcome> => h.send('charge.reverse', { charge_id: id, reason_code: 'wrong_amount', note: 'Typed twice' }, { token });
    expect(codeOf(await reverse(charge, 'ops-a'))).toBe('FORBIDDEN');
    expect(synced(await reverse(charge))).toMatchObject({ before: { due_paise: 500_000 }, after: { due_paise: 0 } });
    expect(codeOf(await reverse(charge))).toBe('ALREADY_REVERSED');
    expect(await h.sql(`SELECT reason_code, note, amount_paise::text AS amount FROM finance.ledger_entry WHERE type = 'reversal'`)).toEqual([{ reason_code: 'wrong_amount', note: 'Typed twice', amount: '500000' }]);
    expect(codeOf(await reverse(await proposed(w)))).toBe('INVALID_TRANSITION');
  });
});

describe('payment.record', () => {
  it('RFT-034: RF-030: records one entry and returns the balance; bad input is refused', async () => {
    const w = await newRental();
    await bill(w, 500_000);
    const out = synced(await pay({ customer_id: w.customer }, 100_000, { method: 'upi', reference: ' 4471 1234 5678 ', note: 'By phone' }));
    expect(out).toMatchObject({ warnings: [], duplicate_of: null, customer_balance: { due_paise: 400_000, credit_paise: 0 } });
    expect(await h.sql(`SELECT payment_reference, note, received_on::text AS received_on, source FROM finance.ledger_entry WHERE id = $1`, [out['payment_id']])).toEqual([
      { payment_reference: '447112345678', note: 'By phone', received_on: orgDate(), source: 'manual' },
    ]);
    const target = { customer_id: w.customer };
    expect(codeOf(await pay(target, 100, { received_on: orgDate(1) }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await pay(target, 100, { received_on: '2026-02-31' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await pay(target, 100, { note: 'x'.repeat(201) }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await pay(target, 0))).toBe('VALIDATION_FAILED');
    expect(codeOf(await pay(target, 100, { method: 'neft' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await pay({}, 100))).toBe('VALIDATION_FAILED');
    expect(codeOf(await pay({ customer_id: randomUUID() }, 100))).toBe('NOT_FOUND');
    expect(codeOf(await pay({ customer_id: (await h.newCustomer()).customer, rental_id: w.rental }, 100))).toBe('VALIDATION_FAILED');
    expect(await count(`type = 'payment_recorded'`)).toBe(1);
  });

  it('RFT-035: RF-031: an odd reference and an old date only warn', async () => {
    const w = await newRental();
    await bill(w, 500_000);
    expect(synced(await pay({ rental_id: w.rental }, 100, { method: 'upi', reference: '12345', received_on: orgDate(-91) }))['warnings']).toEqual(['reference_format', 'received_long_ago']);
    expect(synced(await pay({ rental_id: w.rental }, 100, { received_on: orgDate(-90) }))['warnings']).toEqual([]);
  });

  it('RFT-034: RFT-042: RF-030, RF-051: operations must name a rental and never sees a customer figure', async () => {
    const who = await h.newCustomer();
    const [w, other] = [await newRental({ customer: who }), await newRental({ customer: who })];
    await bill(w, 2_000_000);
    await bill(other, 7_000_000);
    expect(codeOf(await pay({ customer_id: w.customer }, 100, {}, { token: 'ops-a' }))).toBe('FORBIDDEN');
    expect(codeOf(await pay({ rental_id: w.rental }, 100, {}, { token: 'wh-a' }))).toBe('FORBIDDEN');
    const over = await pay({ rental_id: w.rental }, 2_500_000, {}, { token: 'ops-a' });
    expect(codeOf(over)).toBe('OVERPAYMENT_NEEDS_CONFIRMATION');
    expect(extensionsOf(over)).toEqual({ excess_paise: 500_000, due_paise: 2_000_000 });
    const out = synced(await pay({ rental_id: w.rental }, 2_000_000, {}, { token: 'ops-a' }));
    expect(out['rental_balance']).toEqual({ due_paise: 0, credit_paise: 0 });
    expect(out).not.toHaveProperty('customer_balance');
  });

  it('RFT-036: RF-032: a repeated reference names the earlier entry until it is acknowledged or reversed', async () => {
    const w = await newRental();
    await bill(w, 900_000);
    const upi = { method: 'upi', reference: '447112345678' };
    const first = str(synced(await pay({ customer_id: w.customer }, 100_000, upi))['payment_id']);
    const again = await pay({ customer_id: w.customer }, 50_000, { ...upi, reference: '4471 1234 5678' });
    expect(codeOf(again)).toBe('DUPLICATE_PAYMENT_REFERENCE');
    expect(extensionsOf(again)['earlier']).toMatchObject({ entry_id: first, type: 'payment_recorded', amount_paise: 100_000, customer_id: w.customer });
    synced(await pay({ customer_id: w.customer }, 50_000, { ...upi, method: 'cheque' }));
    const second = str(synced(await pay({ customer_id: w.customer }, 50_000, { ...upi, acknowledge_duplicate: true }))['payment_id']);
    expect(await h.sql('SELECT duplicate_of_entry_id FROM finance.ledger_entry WHERE id = $1', [second])).toEqual([{ duplicate_of_entry_id: first }]);
    for (const id of [first, second]) synced(await h.send('payment.reverse', { payment_id: id, reason_code: 'duplicate' }));
    synced(await pay({ customer_id: w.customer }, 50_000, upi));
  });

  it('RFT-036: RF-032, RF-051: a deposit reference counts, and operations learns nothing about another rental', async () => {
    const [w, other] = [await newRental(), await newRental()];
    await bill(w, 900_000);
    await h.sql('UPDATE rental.rental_line SET expected_deposit_paise = 500000 WHERE id = $1', [other.line]);
    synced(await h.send('deposit.record', { rental_id: other.rental, method: 'neft', reference: 'utr 99', allocations: [{ rental_line_id: other.line, amount_paise: 500_000 }] }));
    const taken = await pay({ rental_id: w.rental }, 100, { method: 'neft', reference: 'UTR99' }, { token: 'ops-a' });
    expect(codeOf(taken)).toBe('DUPLICATE_PAYMENT_REFERENCE');
    expect(Object.keys(extensionsOf(taken)['earlier'] as object).sort()).toEqual(['entry_id', 'posted_on', 'type']);
  });

  it('RFT-037: RF-033: one command sent twice and then ten times at once records one payment', async () => {
    const w = await newRental();
    await bill(w, 500_000);
    const commandId = randomUUID();
    const once = (): Promise<Outcome> => pay({ customer_id: w.customer }, 100_000, { method: 'upi', reference: '447112345678' }, { commandId });
    const first = synced(await once());
    expect(synced(await once())).toEqual(first);
    for (const out of await Promise.all(Array.from({ length: 10 }, once))) expect(synced(out)).toEqual(first);
    expect(await count(`type = 'payment_recorded'`)).toBe(1);
  });

  it('RFT-038: RF-032: a deposit waits for a payment that is using the same reference, whatever its case or spacing', async () => {
    const w = await newRental();
    await h.sql('UPDATE rental.rental_line SET expected_deposit_paise = 500000 WHERE id = $1', [w.line]);
    const payment = await h.db.admin.connect();
    try {
      await payment.query('BEGIN');
      await payment.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`payment_reference:${orgA}:neft:UTR123456`]);
      let done = false;
      const deposit = h.send('deposit.record', { rental_id: w.rental, method: 'neft', reference: 'utr 123456', allocations: [{ rental_line_id: w.line, amount_paise: 1_000 }] }).finally(() => {
        done = true;
      });
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(done).toBe(false);
      await payment.query('COMMIT');
      expect(codeOf(await deposit)).toBe('synced');
    } finally {
      payment.release();
    }
  });

  it('RFT-038: RFT-067: RF-032: two people typing one reference at once record one payment, and both attempts are audited', async () => {
    const [w, other] = [await newRental(), await newRental()];
    await bill(w, 500_000);
    await bill(other, 500_000);
    const upi = { method: 'upi', reference: '447112345678' };
    const outcomes = await Promise.all([pay({ rental_id: w.rental }, 1_000, upi), pay({ rental_id: other.rental }, 1_000, upi, { token: 'ops-a' })]);
    expect(outcomes.map(codeOf).sort()).toEqual(['DUPLICATE_PAYMENT_REFERENCE', 'synced']);
    expect(await count(`type = 'payment_recorded'`)).toBe(1);
    expect(await h.sql(`SELECT status, error_code FROM platform.command_log WHERE type = 'payment.record' ORDER BY status`)).toEqual([
      { status: 'rejected', error_code: 'DUPLICATE_PAYMENT_REFERENCE' },
      { status: 'synced', error_code: null },
    ]);
  });

  it('RFT-040: RFT-041: RF-034, RF-035: part payments reduce the due exactly; extra money needs a yes and stays as credit', async () => {
    const w = await newRental();
    await bill(w, 12_000_000);
    expect(synced(await pay({ customer_id: w.customer }, 6_000_000))['customer_balance']).toEqual({ due_paise: 6_000_000, credit_paise: 0 });
    const over = await pay({ customer_id: w.customer }, 9_000_000);
    expect(extensionsOf(over)).toEqual({ excess_paise: 3_000_000, due_paise: 6_000_000 });
    expect(await count(`type = 'payment_recorded'`)).toBe(1);
    synced(await pay({ customer_id: w.customer }, 9_000_000, { acknowledge_overpayment: true }));
    expect(await balance(w.customer)).toMatchObject({ due_paise: 0, credit_paise: 3_000_000, net_paise: -3_000_000 });
    expect(Object.keys(commandRegistry).filter((type) => type.includes('refund'))).toEqual([]);
  });

  it('RF-035: a payment that meets a running cancellation waits for it and then sees the new due', async () => {
    const w = await newRental({ status: 'reserved', lineStatus: 'reserved' });
    const charge = await bill(w, 500_000);
    const client = await h.db.app.connect();
    let paying: Promise<Outcome>;
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.org_id', $1, true)`, [orgA]);
      await client.query('SELECT 1 FROM rental.rental WHERE id = $1 FOR UPDATE', [w.rental]);
      paying = pay({ rental_id: w.rental }, 500_000);
      await expect.poll(async () => (await h.sql(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`))[0]?.['n']).toBe(1);
      const context = { orgId: orgA, actor: { type: 'user' as const, id: userA }, commandId: randomUUID(), now: fixedNow };
      expect((await reverseCharge(client, context, charge, 'other')).ok).toBe(true);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    expect(extensionsOf(await paying)).toEqual({ excess_paise: 500_000, due_paise: 0 });
  });

  it('RF-035: two payments of the full due at the same moment cannot both pass as exact', async () => {
    const w = await newRental();
    await bill(w, 500_000);
    const outcomes = await Promise.all([pay({ rental_id: w.rental }, 500_000), pay({ rental_id: w.rental }, 500_000, {}, { token: 'ops-a' })]);
    expect(outcomes.map(codeOf).sort()).toEqual(['OVERPAYMENT_NEEDS_CONFIRMATION', 'synced']);
  });
});

describe('every money command', () => {
  it('RFT-022: RFT-023: RF-019: a repeat with the same command_id returns the stored result; with a new one it gets a typed error', async () => {
    const w = await newRental();
    await bill(w, 500_000);
    const payment = str(synced(await pay({ customer_id: w.customer }, 1_000))['payment_id']);
    const [toApprove, toReject] = [str(synced(await propose(w, 300_000))['charge_id']), str(synced(await propose(w, 300_000))['charge_id'])];
    const rows = async (): Promise<unknown> => (await h.sql('SELECT (SELECT count(*) FROM finance.ledger_entry)::int AS entries, (SELECT count(*) FROM finance.charge)::int AS charges'))[0];
    const steps: [string, Record<string, unknown>, string][] = [
      ['charge.propose', { rental_id: w.rental, kind: 'service', amount_paise: 1_000 }, 'synced'],
      ['charge.approve', { charge_id: toApprove }, 'INVALID_TRANSITION'],
      ['charge.reject', { charge_id: toReject, reason_code: 'waived' }, 'INVALID_TRANSITION'],
      ['charge.reverse', { charge_id: toApprove, reason_code: 'other' }, 'ALREADY_REVERSED'],
      ['payment.reverse', { payment_id: payment, reason_code: 'other' }, 'ALREADY_REVERSED'],
    ];
    for (const [type, payload, repeated] of steps) {
      const commandId = randomUUID();
      const first = synced(await h.send(type, payload, { commandId }));
      const after = await rows();
      expect(synced(await h.send(type, payload, { commandId })), type).toEqual(first);
      expect(await rows(), type).toEqual(after);
      expect(codeOf(await h.send(type, payload)), type).toBe(repeated);
    }
  });

  it('RFT-033: RF-029: only a signed-in person reaches charge and payment commands, and no other module imports their handlers', async () => {
    const res = await h.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ commands: [] }) });
    expect(res.status).toBe(401);
    const roots = [new URL('../src/', import.meta.url), new URL('../../worker/src/', import.meta.url)];
    const importers = roots.flatMap((root) =>
      readdirSync(root, { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.ts'))
        .filter((file) => /from '[^']*\/commands\/(charge|payment)\.ts'|\b(chargePropose|chargeApprove|paymentRecord)\b/.test(readFileSync(new URL(file, root), 'utf8'))),
    );
    expect(importers.sort()).toEqual(['modules/finance/commands/charge.ts', 'modules/finance/commands/payment.ts', 'modules/finance/index.ts']);
  });

  it('RFT-058: RF-050: a refused attempt is audited', async () => {
    const w = await newRental();
    const charge = await bill(w, 1_000);
    expect(codeOf(await h.send('charge.reverse', { charge_id: charge, reason_code: 'other' }, { token: 'ops-a' }))).toBe('FORBIDDEN');
    expect(await h.sql(`SELECT actor_id, command_type FROM platform.audit_log WHERE action = 'command.denied'`)).toEqual([{ actor_id: userOps, command_type: 'charge.reverse' }]);
  });
});

describe('payment.reverse', () => {
  it('RFT-043: RFT-044: RF-036, RF-037: reverses in full, takes the credit first and shows before and after', async () => {
    const w = await newRental();
    await bill(w, 700_000);
    const payment = str(synced(await pay({ customer_id: w.customer }, 1_000_000, { acknowledge_overpayment: true }))['payment_id']);
    await bill(w, 200_000);
    const reverse = (token = 'owner-a'): Promise<Outcome> => h.send('payment.reverse', { payment_id: payment, reason_code: 'bounced_cheque' }, { token });
    expect(codeOf(await reverse('ops-a'))).toBe('FORBIDDEN');
    expect(synced(await reverse())).toMatchObject({ before: { due_paise: 0, credit_paise: 100_000 }, after: { due_paise: 900_000, credit_paise: 0 }, credit_removed_paise: 100_000 });
    expect(codeOf(await reverse())).toBe('ALREADY_REVERSED');
    expect(await count('id = $1 AND amount_paise = 1000000', [payment])).toBe(1);
  });

  it('RF-036: a deposit entry or a charge entry is not a payment', async () => {
    const w = await newRental();
    const charge = await bill(w, 1_000);
    const [entry] = await h.sql('SELECT id FROM finance.ledger_entry WHERE charge_id = $1', [charge]);
    expect(codeOf(await h.send('payment.reverse', { payment_id: entry?.['id'], reason_code: 'other' }))).toBe('NOT_FOUND');
  });
});

describe('money reads', () => {
  it('RFT-024: RF-020: a late estimate stays apart from the due and disappears once the fee is proposed', async () => {
    const w = await newRental({ start: orgDate(-10), end: orgDate(-3) });
    await bill(w, 50_000);
    expect(await balance(w.customer)).toMatchObject({ due_paise: 50_000, estimated_paise: 300_000 });
    const money = (await get<RentalMoney>(`/v1/rentals/${w.rental}/money`)).body;
    expect(money).toMatchObject({ due_paise: 50_000, estimated: [{ source: 'late_estimate', late_periods: 3, amount_paise: 300_000 }] });
    expect((await get<Receivables>('/v1/finance/receivables')).body.items).toMatchObject([{ due_paise: 50_000, estimated_paise: 300_000 }]);
    expect(await count('customer_id = $1', [w.customer])).toBe(1);

    const charge = synced(await propose(w, 300_000, { kind: 'late_fee', rental_line_id: w.line }))['charge_id'];
    expect((await get<RentalMoney>(`/v1/rentals/${w.rental}/money`)).body.estimated).toEqual([{ source: 'proposed_charge', rental_id: w.rental, charge_id: charge, kind: 'late_fee', amount_paise: 300_000 }]);
    expect((await balance(w.customer)).due_paise).toBe(50_000);
  });

  it('RFT-046: RFT-047: RF-039, RF-040: the org date decides the month, newest first, with opening and running net', async () => {
    const w = await newRental();
    h.clockRef.now = new Date('2026-10-10T06:00:00Z');
    await bill(w, 500_000);
    h.clockRef.now = new Date('2026-10-31T19:00:00Z');
    const payment = str(synced(await pay({ customer_id: w.customer }, 200_000, { received_on: '2026-10-31' }))['payment_id']);
    h.clockRef.now = new Date('2026-11-05T06:00:00Z');
    synced(await h.send('payment.reverse', { payment_id: payment, reason_code: 'wrong_amount' }));

    const statement = async (from: string, to: string): Promise<CustomerStatement> => (await get<CustomerStatement>(`/v1/finance/customers/${w.customer}/statement?from=${from}&to=${to}`)).body;
    const october = await statement('2026-10-01', '2026-10-31');
    expect(october).toMatchObject({ opening_net_paise: 0, closing_net_paise: 500_000 });
    expect(october.entries.map((entry) => entry.type)).toEqual(['charge_posted']);
    const november = await statement('2026-11-01', '2026-11-30');
    expect(november).toMatchObject({ opening_net_paise: 500_000, closing_net_paise: 500_000 });
    expect(november.entries.map((e) => [e.type, e.qualifier, e.posted_on, e.effect_paise, e.running_net_paise, e.reversed])).toEqual([
      ['reversal', 'collected', '2026-11-05', 200_000, 500_000, false],
      ['payment_recorded', 'collected', '2026-11-01', -200_000, 300_000, true],
    ]);
    expect((await get(`/v1/finance/customers/${w.customer}/statement?from=2026-11-02&to=2026-11-01`)).status).toBe(422);
  });

  it('RFT-048: RFT-069: RF-041, RF-057: only customers who owe, largest first, searchable, and the summary agrees', async () => {
    const [small, large, credit] = [await newRental(), await newRental(), await newRental()];
    await newRental();
    await bill(small, 100_000);
    await bill(large, 900_000);
    synced(await pay({ customer_id: large.customer }, 100_000, { received_on: orgDate(-4) }));
    synced(await pay({ customer_id: credit.customer }, 5_000, { acknowledge_overpayment: true }));
    synced(await propose(small, 400_000));
    const all = (await get<Receivables>('/v1/finance/receivables')).body;
    expect(all.items.map((item) => [item.customer_id, item.due_paise, item.estimated_paise, item.last_payment_on, item.open_rentals])).toEqual([
      [large.customer, 800_000, 0, orgDate(-4), 1],
      [small.customer, 100_000, 400_000, null, 1],
    ]);
    expect(all.summary).toEqual({ customer_count: 2, total_due_paise: 900_000, includes_tax: false });
    expect((await get<ReceivablesSummary>('/v1/finance/receivables/summary')).body).toEqual(all.summary);
    const page = (await get<Receivables>('/v1/finance/receivables?limit=1&offset=1')).body;
    expect(page.items.map((item) => item.customer_id)).toEqual([small.customer]);
    expect(page.summary.customer_count).toBe(2);
    const name = all.items[1]?.customer_name ?? '';
    expect((await get<Receivables>(`/v1/finance/receivables?q=${encodeURIComponent(name.toUpperCase())}`)).body.items.map((item) => item.customer_id)).toEqual([small.customer]);
    expect((await get<Receivables>('/v1/finance/receivables?q=%25')).body.items).toEqual([]);
  });

  it('RFT-059: RF-051: operations sees one rental and nothing of the customer; warehouse sees no money', async () => {
    const w = await newRental();
    const charge = await bill(w, 100_000);
    const customerLevel = [`/v1/finance/customers/${w.customer}/balance`, `/v1/finance/customers/${w.customer}/statement?from=2026-01-01&to=2026-12-31`, '/v1/finance/receivables', '/v1/finance/receivables/summary'];
    const rentalLevel = [`/v1/rentals/${w.rental}/money`, `/v1/finance/charges/${charge}`];
    for (const path of customerLevel) for (const token of ['ops-a', 'wh-a', 'tech-a']) expect((await get(path, token)).status, `${token} ${path}`).toBe(403);
    for (const path of rentalLevel) {
      expect((await get(path, 'ops-a')).status, path).toBe(200);
      for (const token of ['wh-a', 'tech-a']) expect((await get(path, token)).status, `${token} ${path}`).toBe(403);
    }
    for (const token of ['wh-a', 'tech-a']) expect((await get('/v1/finance/charges/pending-approval', token)).status).toBe(403);
  });

  it('RFT-058: RF-050: every id of another organization answers NOT_FOUND', async () => {
    const w = await newRental();
    const charge = await bill(w, 100_000);
    const payment = synced(await pay({ customer_id: w.customer }, 1_000))['payment_id'];
    const b = { token: 'owner-b' };
    expect(codeOf(await h.send('charge.propose', { rental_id: w.rental, kind: 'service', amount_paise: 1 }, b))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('charge.approve', { charge_id: charge }, b))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('charge.reject', { charge_id: charge, reason_code: 'waived' }, b))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('charge.reverse', { charge_id: charge, reason_code: 'other' }, b))).toBe('NOT_FOUND');
    expect(codeOf(await pay({ customer_id: w.customer }, 1, {}, b))).toBe('NOT_FOUND');
    expect(codeOf(await pay({ rental_id: w.rental }, 1, {}, b))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('payment.reverse', { payment_id: payment, reason_code: 'other' }, b))).toBe('NOT_FOUND');
    for (const path of [`/v1/finance/customers/${w.customer}/balance`, `/v1/finance/customers/${w.customer}/statement?from=2026-01-01&to=2026-12-31`, `/v1/rentals/${w.rental}/money`, `/v1/finance/charges/${charge}`]) {
      expect((await get(path, 'owner-b')).status, path).toBe(404);
    }
    expect((await get<Receivables>('/v1/finance/receivables', 'owner-b')).body).toEqual({ summary: { customer_count: 0, total_due_paise: 0, includes_tax: false }, items: [] });
    const foreign = await newRental({ org: orgB });
    expect(codeOf(await propose(foreign, 1_000))).toBe('NOT_FOUND');
  });

  it('RFT-080: RFT-069: RF-057: the pending list hides own charges unless the viewer is the only possible approver', async () => {
    const w = await newRental();
    const own = str(synced(await propose(w, 300_000, {}, 'owner-a'))['charge_id']);
    const byOps = str(synced(await propose(w, 400_000))['charge_id']);
    const pending = async (token: string): Promise<[string, boolean][]> => (await get<PendingCharges>('/v1/finance/charges/pending-approval', token)).body.items.map((item) => [item.charge_id, item.solo_eligible]);
    expect(await pending('owner-a')).toEqual([[own, true], [byOps, false]]);
    expect(await pending('ops-a')).toEqual([]);
    expect(await pending('owner-b')).toEqual([]);
    await addOwner2();
    expect(await pending('owner-a')).toEqual([[byOps, false]]);
    expect(await pending('owner2-a')).toEqual([[own, false], [byOps, false]]);
    const stale = await h.send('charge.approve', { charge_id: own, soloApproval: { reason: 'I was alone before', confirmed: true } });
    expect(codeOf(stale)).toBe('FORBIDDEN');
    expect(extensionsOf(stale)).not.toHaveProperty('solo_eligible');
    expect(await count('charge_id = $1', [own])).toBe(0);
  });
});

describe('previews', () => {
  it('RFT-016: RFT-017: RF-012, RF-013, RF-014: late, service and extension previews write nothing', async () => {
    await setPoint(true, 200_000);
    const w = await newRental({ start: orgDate(-10), end: orgDate(-3) });
    expect((await post('/v1/pricing/preview/late', { rental_line_id: w.line })).body).toMatchObject({ qualifier: 'estimated', late_periods: 3, amount_paise: 300_000, until: orgDate() });
    expect((await post('/v1/pricing/preview/service', { amount_paise: 150_000 })).body).toMatchObject({ qualifier: 'estimated', amount_paise: 150_000, approval: { required: false, reason: 'below_threshold', policy_version: 1 } });
    expect((await post('/v1/pricing/preview/service', { amount_paise: 250_000 }, 'ops-a')).body).toMatchObject({ approval: { required: true, reason: 'threshold_met', policy_version: 1 } });
    expect((await post('/v1/pricing/preview/extension', { rental_line_id: w.line, new_end_on: orgDate(-1) })).body).toMatchObject({ old_periods: 8, new_periods: 10, delta_paise: 200_000 });
    expect((await post('/v1/pricing/preview/extension', { rental_line_id: w.line, new_end_on: orgDate(-11) })).status).toBe(422);
    for (const form of ['late', 'extension']) {
      const body = { rental_line_id: w.line, ...(form === 'extension' ? { new_end_on: orgDate() } : {}) };
      expect((await post(`/v1/pricing/preview/${form}`, body, 'owner-b')).status, form).toBe(404);
      expect((await post(`/v1/pricing/preview/${form}`, body, 'wh-a')).status, form).toBe(403);
    }
    expect(await count('true')).toBe(0);
  });
});
