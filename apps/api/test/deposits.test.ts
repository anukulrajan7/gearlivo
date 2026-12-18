import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { reverseLedgerEntry } from '../src/modules/finance/index.ts';
import { withOrgTx } from '../src/pipeline/db.ts';
import type { RateLimiter } from '../src/pipeline/rate-limit.ts';
import { codeOf, createRentalsHarness, orgA, orgB, roleTokens, str, synced, userA, userOps, userOwner2, userTech, userWarehouse } from './support/rentals-harness.ts';
import type { Outcome, RentalsHarness } from './support/rentals-harness.ts';

let h: RentalsHarness;
let day = 0;

beforeAll(async () => {
  h = await createRentalsHarness();
  await h.addMember(userOps, 'operations');
  await h.addMember(userWarehouse, 'warehouse');
  await h.addMember(userTech, 'technician');
});

afterAll(async () => {
  await h.close();
});

const EXPECTED = 500_000;

let owner2Added = false;
async function ensureOwner2(): Promise<void> {
  if (owner2Added) return;
  owner2Added = true;
  await h.addMember(userOwner2, 'owner');
}

interface World {
  rental: string;
  lines: string[];
}

// A reserved rental with `count` lines; the default model policy gives each line an expected deposit of 500,000 paise.
async function reserved(count = 1, org: 'a' | 'b' = 'a'): Promise<World> {
  day += 1;
  const orgId = org === 'a' ? orgA : orgB;
  const token = org === 'a' ? 'owner-a' : 'owner-b';
  const { customer, recipient } = await h.newCustomer(orgId);
  const model = await h.newModel(orgId);
  const lines = [];
  for (let i = 0; i < count; i += 1) lines.push({ asset_id: await h.newUnit(model, orgId), recipient_id: recipient });
  const start = `2029-${String(1 + Math.floor(day / 25)).padStart(2, '0')}-${String(1 + (day % 25)).padStart(2, '0')}`;
  const created = synced(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: start, end_on: start, lines }, { token }));
  const rental = str(created['rental_id']);
  synced(await h.send('rental.reserve', { rental_id: rental, preview_hash: (created['preview'] as { preview_hash: string }).preview_hash }, { token }));
  const rows = await h.sql('SELECT id FROM rental.rental_line WHERE rental_id = $1 ORDER BY line_no', [rental]);
  return { rental, lines: rows.map((row) => str(row['id'])) };
}

async function collect(world: World, amount = EXPECTED, token = 'owner-a', line = 0): Promise<Outcome> {
  return h.send('deposit.record', { rental_id: world.rental, method: 'upi', reference: `UPI-${randomUUID()}`, allocations: [{ rental_line_id: world.lines[line], amount_paise: amount }] }, { token });
}

async function markReturned(lineId: string): Promise<void> {
  await h.sql(`UPDATE rental.rental_line SET status = 'returned' WHERE id = $1`, [lineId]);
}

async function entries(lineId: string, type: string): Promise<Record<string, unknown>[]> {
  return h.sql('SELECT id, amount_paise::text AS amount_paise, payment_method FROM finance.ledger_entry WHERE rental_line_id = $1 AND type = $2 ORDER BY seq', [lineId, type]);
}

async function newDiscrepancy(harness: RentalsHarness, lineId: string): Promise<string> {
  const [row] = await harness.sql(
    `INSERT INTO rental.discrepancy (org_id, kind, rental_id, rental_line_id, asset_id, item_name, source_command_type, actor_id, command_id)
     SELECT org_id, 'accessory_missing', rental_id, id, asset_id, $2, 'return.recordAccessories', $3, gen_random_uuid() FROM rental.rental_line WHERE id = $1 RETURNING id`,
    [lineId, `charger-${randomUUID().slice(0, 8)}`, userOps],
  );
  return str(row?.['id']);
}

async function resolveDiscrepancy(discrepancyId: string): Promise<void> {
  await h.sql(`INSERT INTO rental.discrepancy_resolution (org_id, discrepancy_id, resolution, resolved_by, command_id) SELECT org_id, id, 'charged_via_deposit', $2, gen_random_uuid() FROM rental.discrepancy WHERE id = $1`, [discrepancyId, userOps]);
}

async function resolvedDiscrepancy(lineId: string): Promise<string> {
  const id = await newDiscrepancy(h, lineId);
  await resolveDiscrepancy(id);
  return id;
}

async function propose(line: string, amount: number, token = 'ops-a', extra: Record<string, unknown> = {}): Promise<Outcome> {
  const discrepancy_id = 'finding_id' in extra || 'discrepancy_id' in extra ? undefined : await newDiscrepancy(h, line);
  return h.send('deposit.adjust.propose', { rental_line_id: line, amount_paise: amount, reason: 'Charger missing', ...(discrepancy_id === undefined ? {} : { discrepancy_id }), ...extra }, { token });
}

const ref = (out: Outcome): string => str(synced(out)['adjustment_id']);

describe('GP-029: deposit.record', () => {
  it('GP-029: records one deposit_held entry per line with the method and reference, integer paise', async () => {
    const w = await reserved(2);
    const out = synced(
      await h.send('deposit.record', {
        rental_id: w.rental,
        method: 'cash',
        reference: 'RCPT-1',
        allocations: [
          { rental_line_id: w.lines[0], amount_paise: 300_000 },
          { rental_line_id: w.lines[1], amount_paise: EXPECTED },
        ],
      }),
    );
    expect((out['entries'] as unknown[]).length).toBe(2);
    expect(await entries(w.lines[0] ?? '', 'deposit_held')).toMatchObject([{ amount_paise: '300000', payment_method: 'cash' }]);
    expect(await entries(w.lines[1] ?? '', 'deposit_held')).toMatchObject([{ amount_paise: String(EXPECTED) }]);
    expect(await h.sql(`SELECT payment_reference FROM finance.ledger_entry WHERE rental_line_id = $1 AND type = 'deposit_held'`, [w.lines[0]])).toEqual([{ payment_reference: 'RCPT-1' }]);
  });

  it('GP-029: a total exactly equal to the expected deposit is allowed and one paise more is refused', async () => {
    const w = await reserved();
    synced(await collect(w, EXPECTED - 1));
    expect(codeOf(await collect(w, 2))).toBe('VALIDATION_FAILED');
    synced(await collect(w, 1));
    expect(codeOf(await collect(w, 1))).toBe('VALIDATION_FAILED');
    expect(await entries(w.lines[0] ?? '', 'deposit_held')).toHaveLength(2);
  });

  it('GP-029: a double submit with a new command_id cannot collect the deposit twice', async () => {
    const w = await reserved();
    const results = await Promise.all([collect(w), collect(w)]);
    expect(results.map(codeOf).sort()).toEqual(['VALIDATION_FAILED', 'synced']);
    expect(await entries(w.lines[0] ?? '', 'deposit_held')).toHaveLength(1);
  });

  it('GP-029: a draft, a foreign line and a bad amount are refused and write nothing', async () => {
    const { customer, recipient } = await h.newCustomer();
    const unit = await h.newUnit(await h.newModel());
    const draft = synced(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2030-05-01', end_on: '2030-05-01', lines: [{ asset_id: unit, recipient_id: recipient }] }));
    const [draftLine] = await h.sql('SELECT id FROM rental.rental_line WHERE rental_id = $1', [draft['rental_id']]);
    expect(codeOf(await h.send('deposit.record', { rental_id: draft['rental_id'], method: 'upi', allocations: [{ rental_line_id: draftLine?.['id'], amount_paise: 100 }] }))).toBe('INVALID_TRANSITION');
    const w = await reserved();
    const other = await reserved();
    expect(codeOf(await h.send('deposit.record', { rental_id: w.rental, method: 'upi', allocations: [{ rental_line_id: other.lines[0], amount_paise: 100 }] }))).toBe('VALIDATION_FAILED');
    for (const amount of [0, -5, 1.5, Number.MAX_SAFE_INTEGER + 2]) {
      expect(codeOf(await h.send('deposit.record', { rental_id: w.rental, method: 'upi', allocations: [{ rental_line_id: w.lines[0], amount_paise: amount }] })), String(amount)).toBe('VALIDATION_FAILED');
    }
    expect(codeOf(await h.send('deposit.record', { rental_id: w.rental, method: 'card', allocations: [{ rental_line_id: w.lines[0], amount_paise: 100 }] }))).toBe('VALIDATION_FAILED');
    expect(await entries(w.lines[0] ?? '', 'deposit_held')).toHaveLength(0);
  });

  it('CMD-010: the same command_id replays the stored result and posts once; CMD-011: a different payload under it is IDEMPOTENCY_KEY_REUSED', async () => {
    const w = await reserved();
    const commandId = randomUUID();
    const body = { rental_id: w.rental, method: 'upi', reference: 'R-1', allocations: [{ rental_line_id: w.lines[0], amount_paise: 100_000 }] };
    const first = synced(await h.send('deposit.record', body, { commandId }));
    const again = synced(await h.send('deposit.record', body, { commandId }));
    expect(again).toEqual(first);
    expect(codeOf(await h.send('deposit.record', { ...body, allocations: [{ rental_line_id: w.lines[0], amount_paise: 100_001 }] }, { commandId }))).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await entries(w.lines[0] ?? '', 'deposit_held')).toHaveLength(1);
  });

  it('CMD-012: two parallel sends of one command_id commit once', async () => {
    const w = await reserved();
    const commandId = randomUUID();
    const body = { rental_id: w.rental, method: 'upi', allocations: [{ rental_line_id: w.lines[0], amount_paise: 100_000 }] };
    const results = await Promise.all([h.send('deposit.record', body, { commandId }), h.send('deposit.record', body, { commandId })]);
    expect(results.map(codeOf)).toEqual(['synced', 'synced']);
    expect(await entries(w.lines[0] ?? '', 'deposit_held')).toHaveLength(1);
  });
});

describe('GP-030, GP-032: deposit.release and the repeated refund', () => {
  it('GP-030: a line that is not returned cannot be released', async () => {
    const w = await reserved();
    synced(await collect(w));
    expect(codeOf(await h.send('deposit.release', { rental_line_id: w.lines[0], method: 'upi' }))).toBe('INVALID_TRANSITION');
    expect(await entries(w.lines[0] ?? '', 'deposit_released')).toHaveLength(0);
  });

  it('GP-030: a returned line with an open discrepancy cannot be released; once a resolution row exists the release goes through', async () => {
    const w = await reserved(2);
    synced(await collect(w));
    synced(await collect(w, EXPECTED, 'owner-a', 1));
    const [first, second] = [w.lines[0] ?? '', w.lines[1] ?? ''];
    await markReturned(first);
    await markReturned(second);
    const discrepancy = await newDiscrepancy(h, first);
    const refused = await h.send('deposit.release', { rental_line_id: first, method: 'upi' });
    expect(codeOf(refused)).toBe('INVALID_TRANSITION');
    expect(refused.status === 'rejected' ? refused.detail : '').toContain('open discrepancy');
    expect(await entries(first, 'deposit_released')).toHaveLength(0);
    expect(codeOf(await h.send('deposit.release', { rental_line_id: second, method: 'upi' }))).toBe('synced');
    await resolveDiscrepancy(discrepancy);
    expect(codeOf(await h.send('deposit.release', { rental_line_id: first, method: 'upi' }))).toBe('synced');
  });

  it('GP-033, GP-029: a deposit held on a reserved rental is refunded after the rental is cancelled; an active unreturned line is still refused', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    synced(await h.send('rental.cancel', { rental_id: w.rental }));
    const out = synced(await h.send('deposit.release', { rental_line_id: line, method: 'upi', reference: 'CANCEL-REFUND' }));
    expect(out).toMatchObject({ released_paise: EXPECTED, remaining_paise: 0 });
    expect(await entries(line, 'deposit_released')).toHaveLength(1);
    expect(codeOf(await h.send('deposit.release', { rental_line_id: line, method: 'upi' }))).toBe('DEPOSIT_ALREADY_RELEASED');

    const active = await reserved();
    synced(await collect(active));
    await h.sql(`UPDATE rental.rental SET status = 'active' WHERE id = $1`, [active.rental]);
    await h.sql(`UPDATE rental.rental_line SET status = 'out' WHERE id = $1`, [active.lines[0]]);
    expect(codeOf(await h.send('deposit.release', { rental_line_id: active.lines[0], method: 'upi' }))).toBe('INVALID_TRANSITION');
  });

  it('GP-030: without an amount the whole remaining balance is released, net of approved adjustments', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    synced(await h.send('deposit.adjust.approve', { adjustment_id: ref(await propose(line, 120_000, 'ops-a', { discrepancy_id: await resolvedDiscrepancy(line) })) }));
    await markReturned(line);
    const out = synced(await h.send('deposit.release', { rental_line_id: line, method: 'neft', reference: 'N-77' }));
    expect(out).toMatchObject({ released_paise: EXPECTED - 120_000, remaining_paise: 0 });
  });

  it('GP-030: a partial release leaves the rest; asking for more than is left is VALIDATION_FAILED', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    await markReturned(line);
    expect(synced(await h.send('deposit.release', { rental_line_id: line, amount_paise: 200_000, method: 'upi' }))).toMatchObject({ released_paise: 200_000, remaining_paise: 300_000 });
    expect(codeOf(await h.send('deposit.release', { rental_line_id: line, amount_paise: 300_001, method: 'upi' }))).toBe('VALIDATION_FAILED');
    expect(synced(await h.send('deposit.release', { rental_line_id: line, amount_paise: 300_000, method: 'upi' }))).toMatchObject({ remaining_paise: 0 });
  });

  it('GP-032 / PRD 5.2 #10: a repeated refund with a new command_id for the same balance is DEPOSIT_ALREADY_RELEASED and posts no second entry', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    await markReturned(line);
    synced(await h.send('deposit.release', { rental_line_id: line, method: 'upi' }));
    for (let i = 0; i < 3; i += 1) expect(codeOf(await h.send('deposit.release', { rental_line_id: line, method: 'upi' }))).toBe('DEPOSIT_ALREADY_RELEASED');
    expect(codeOf(await h.send('deposit.release', { rental_line_id: line, amount_paise: 1, method: 'upi' }))).toBe('DEPOSIT_ALREADY_RELEASED');
    expect(await entries(line, 'deposit_released')).toHaveLength(1);
  });

  it('GP-032 / PRD 5.2 #10: two parallel refunds with different command_ids produce exactly one deposit_released entry', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    await markReturned(line);
    const results = await Promise.all(Array.from({ length: 4 }, () => h.send('deposit.release', { rental_line_id: line, method: 'upi' }, { token: 'ops-a' })));
    expect(results.map(codeOf).sort()).toEqual(['DEPOSIT_ALREADY_RELEASED', 'DEPOSIT_ALREADY_RELEASED', 'DEPOSIT_ALREADY_RELEASED', 'synced']);
    expect(await entries(line, 'deposit_released')).toHaveLength(1);
    const logged = await h.sql(`SELECT count(*)::int AS n FROM platform.command_log WHERE type = 'deposit.release' AND org_id = $1`, [orgA]);
    expect(Number(logged[0]?.['n'])).toBeGreaterThanOrEqual(4);
  });

  it('GP-032: parallel release and approval of a deduction never pay out more than was held', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    await markReturned(line);
    const adjustment = ref(await propose(line, 100_000, 'ops-a', { discrepancy_id: await resolvedDiscrepancy(line) }));
    await ensureOwner2();
    const [release, approve] = await Promise.all([
      h.send('deposit.release', { rental_line_id: line, method: 'upi' }),
      h.send('deposit.adjust.approve', { adjustment_id: adjustment }, { token: 'owner2-a' }),
    ]);
    expect(codeOf(release)).toBe('synced');
    expect(release.status === 'synced' ? release.result['released_paise'] : 0).toBe(EXPECTED - 100_000);
    expect(codeOf(approve)).toBe('synced');
    const total = await h.sql(`SELECT sum(amount_paise)::text AS total FROM finance.ledger_entry WHERE rental_line_id = $1 AND type IN ('deposit_released', 'deposit_adjusted')`, [line]);
    expect(total[0]?.['total']).toBe(String(EXPECTED));
  });
});

describe('GP-031, GP-OQ-22: adjustments', () => {
  it('GP-031: propose stores a pending proposal and touches no ledger entry', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    const out = synced(await propose(line, 120_000));
    expect(out['discrepancy_ref_unverified']).toBeUndefined();
    expect(await h.sql('SELECT amount_paise::text AS a, proposed_by, discrepancy_id IS NOT NULL AS linked FROM finance.deposit_adjustment WHERE id = $1', [out['adjustment_id']])).toEqual([{ a: '120000', proposed_by: userOps, linked: true }]);
    expect(await entries(line, 'deposit_adjusted')).toHaveLength(0);
  });

  it('GP-031: a deduction equal to the held balance is allowed; one paise more, or a second claim on the same balance, is refused', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    expect(codeOf(await propose(line, EXPECTED + 1))).toBe('VALIDATION_FAILED');
    synced(await propose(line, EXPECTED - 10));
    expect(codeOf(await propose(line, 11))).toBe('VALIDATION_FAILED');
    synced(await propose(line, 10));
  });

  it('GP-031: a proposal needs a discrepancy or finding; one item has at most one live deduction (RF-025)', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    expect(codeOf(await h.send('deposit.adjust.propose', { rental_line_id: line, amount_paise: 10, reason: 'No link' }, { token: 'ops-a' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await propose(line, 10, 'ops-a', { discrepancy_id: randomUUID() }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await propose(line, 10, 'ops-a', { finding_id: randomUUID() }))).toBe('VALIDATION_FAILED');
    expect(await h.sql('SELECT 1 FROM finance.deposit_adjustment WHERE rental_line_id = $1', [line])).toHaveLength(0);
    const discrepancy = await newDiscrepancy(h, line);
    const first = ref(await propose(line, 10, 'ops-a', { discrepancy_id: discrepancy }));
    expect(codeOf(await propose(line, 10, 'ops-a', { discrepancy_id: discrepancy }))).toBe('VALIDATION_FAILED');
    synced(await h.send('deposit.adjust.reject', { adjustment_id: first, reason_code: 'withdrawn' }, { token: 'ops-a' }));
    synced(await propose(line, 10, 'ops-a', { discrepancy_id: discrepancy }));
  });

  it('GP-031: operations cannot approve (403 with an audit row); the owner approval posts exactly one deposit_adjusted entry', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    const adjustment = ref(await propose(line, 120_000));
    expect(codeOf(await h.send('deposit.adjust.approve', { adjustment_id: adjustment }, { token: 'ops-a' }))).toBe('FORBIDDEN');
    expect(await h.sql(`SELECT reason FROM platform.audit_log WHERE command_type = 'deposit.adjust.approve' AND actor_id = $1 ORDER BY occurred_at DESC LIMIT 1`, [userOps])).toEqual([{ reason: 'can_denied' }]);
    const approved = synced(await h.send('deposit.adjust.approve', { adjustment_id: adjustment }));
    expect(approved).toMatchObject({ self_approved: false, remaining_paise: EXPECTED - 120_000 });
    expect(await entries(line, 'deposit_adjusted')).toMatchObject([{ amount_paise: '120000' }]);
    expect(codeOf(await h.send('deposit.adjust.approve', { adjustment_id: adjustment }))).toBe('STALE_STATE');
    expect(await entries(line, 'deposit_adjusted')).toHaveLength(1);
  });

  it('GP-OQ-22: the proposer withdraws, an owner rejects, a non-approver cannot reject; the ledger is untouched', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    const mine = ref(await propose(line, 10_000, 'ops-a'));
    const theirs = ref(await propose(line, 10_000, 'owner-a'));
    expect(codeOf(await h.send('deposit.adjust.reject', { adjustment_id: theirs, reason_code: 'wrong_amount' }, { token: 'ops-a' }))).toBe('FORBIDDEN');
    expect(await h.sql(`SELECT reason FROM platform.audit_log WHERE command_type = 'deposit.adjust.reject' AND actor_id = $1 ORDER BY occurred_at DESC LIMIT 1`, [userOps])).toEqual([{ reason: 'scope_denied' }]);
    expect(synced(await h.send('deposit.adjust.reject', { adjustment_id: mine, reason_code: 'withdrawn' }, { token: 'ops-a' }))).toMatchObject({ withdrawn: true });
    expect(synced(await h.send('deposit.adjust.reject', { adjustment_id: theirs, reason_code: 'not_justified' }))).toMatchObject({ withdrawn: true });
    const other = ref(await propose(line, 10_000, 'ops-a'));
    expect(synced(await h.send('deposit.adjust.reject', { adjustment_id: other, reason_code: 'duplicate' }))).toMatchObject({ withdrawn: false });
    expect(await h.sql(`SELECT decision, reason_code, ledger_entry_id FROM finance.deposit_adjustment_decision WHERE adjustment_id = $1`, [other])).toEqual([{ decision: 'rejected', reason_code: 'duplicate', ledger_entry_id: null }]);
    expect(await entries(line, 'deposit_adjusted')).toHaveLength(0);
    expect(codeOf(await h.send('deposit.adjust.reject', { adjustment_id: other, reason_code: 'duplicate' }))).toBe('STALE_STATE');
    expect(codeOf(await h.send('deposit.adjust.approve', { adjustment_id: other }))).toBe('STALE_STATE');
    expect(codeOf(await h.send('deposit.adjust.reject', { adjustment_id: other, reason_code: 'bogus' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('deposit.adjust.reject', { adjustment_id: other, reason_code: 'duplicate' }, { token: 'wh-a' }))).toBe('FORBIDDEN');
  });

  it('GP-032: a parallel approve and reject of one proposal leave exactly one decision', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    for (let i = 0; i < 3; i += 1) {
      const adjustment = ref(await propose(line, 1_000));
      const results = await Promise.all([h.send('deposit.adjust.approve', { adjustment_id: adjustment }), h.send('deposit.adjust.reject', { adjustment_id: adjustment, reason_code: 'wrong_amount' })]);
      expect(results.map(codeOf).sort()).toEqual(['STALE_STATE', 'synced']);
      const decisions = await h.sql('SELECT decision, ledger_entry_id IS NOT NULL AS has_entry FROM finance.deposit_adjustment_decision WHERE adjustment_id = $1', [adjustment]);
      expect(decisions).toHaveLength(1);
      expect(await h.sql(`SELECT 1 FROM finance.ledger_entry WHERE idempotency_key = $1`, [`deposit_adjusted:${adjustment}`])).toHaveLength(decisions[0]?.['decision'] === 'approved' ? 1 : 0);
    }
  });

  it('GP-032: parallel approvals of one proposal by two owners post one entry', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    const adjustment = ref(await propose(line, 1_000));
    const results = await Promise.all([h.send('deposit.adjust.approve', { adjustment_id: adjustment }), h.send('deposit.adjust.approve', { adjustment_id: adjustment }, { token: 'owner2-a' })]);
    expect(results.map(codeOf).sort()).toEqual(['STALE_STATE', 'synced']);
    expect(await entries(line, 'deposit_adjusted')).toHaveLength(1);
  });
});

describe('WSP-053..055: solo-owner approval of a deposit adjustment', () => {
  it('WSP-053: a sole owner approves their own proposal only with a confirmed reason of 10 to 200 characters, and the audit says self_approved', async () => {
    const solo = await createRentalsHarness();
    try {
      await solo.addMember(userOps, 'operations');
      const { customer, recipient } = await solo.newCustomer();
      const unit = await solo.newUnit(await solo.newModel());
      const created = synced(await solo.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2031-01-01', end_on: '2031-01-01', lines: [{ asset_id: unit, recipient_id: recipient }] }));
      synced(await solo.send('rental.reserve', { rental_id: created['rental_id'], preview_hash: (created['preview'] as { preview_hash: string }).preview_hash }));
      const [row] = await solo.sql('SELECT id FROM rental.rental_line WHERE rental_id = $1', [created['rental_id']]);
      const line = str(row?.['id']);
      synced(await solo.send('deposit.record', { rental_id: created['rental_id'], method: 'upi', allocations: [{ rental_line_id: line, amount_paise: EXPECTED }] }));
      const adjustment = str(synced(await solo.send('deposit.adjust.propose', { rental_line_id: line, amount_paise: 50_000, reason: 'Screen scratch', discrepancy_id: await newDiscrepancy(solo, line) }))['adjustment_id']);

      const refused = await solo.send('deposit.adjust.approve', { adjustment_id: adjustment });
      expect(codeOf(refused)).toBe('FORBIDDEN');
      expect(refused.status === 'rejected' ? refused.detail : '').toContain('solo_eligible: true');
      expect(codeOf(await solo.send('deposit.adjust.approve', { adjustment_id: adjustment, soloApproval: { reason: 'too short', confirmed: true } }))).toBe('VALIDATION_FAILED');
      expect(codeOf(await solo.send('deposit.adjust.approve', { adjustment_id: adjustment, soloApproval: { reason: 'long enough reason', confirmed: false } }))).toBe('VALIDATION_FAILED');
      expect(await solo.sql(`SELECT 1 FROM finance.ledger_entry WHERE type = 'deposit_adjusted'`)).toHaveLength(0);

      const done = synced(await solo.send('deposit.adjust.approve', { adjustment_id: adjustment, soloApproval: { reason: 'Only owner, damage confirmed', confirmed: true } }));
      expect(done).toMatchObject({ self_approved: true });
      expect(await solo.sql('SELECT solo_approval, solo_reason FROM finance.deposit_adjustment_decision WHERE adjustment_id = $1', [adjustment])).toEqual([{ solo_approval: true, solo_reason: 'Only owner, damage confirmed' }]);
      const audit = await solo.sql(`SELECT detail FROM platform.audit_log WHERE action = 'deposit.adjust.self_approved'`);
      expect(audit[0]?.['detail']).toMatchObject({ self_approved: true, eligible_approvers: 1, adjustment_id: adjustment });
    } finally {
      await solo.close();
    }
  });

  it('WSP-055: once a second owner exists the first owner cannot approve their own proposal, solo or not', async () => {
    await ensureOwner2();
    const w = await reserved();
    synced(await collect(w));
    const adjustment = ref(await propose(w.lines[0] ?? '', 1_000, 'owner-a'));
    const out = await h.send('deposit.adjust.approve', { adjustment_id: adjustment, soloApproval: { reason: 'I really want to', confirmed: true } });
    expect(codeOf(out)).toBe('FORBIDDEN');
    expect(out.status === 'rejected' ? out.detail : '').toContain('solo_eligible: false');
    synced(await h.send('deposit.adjust.approve', { adjustment_id: adjustment }, { token: 'owner2-a' }));
  });
});

describe('GP-079: GET /v1/deposits/pending-adjustments', () => {
  async function read(token: string): Promise<{ status: number; body: { items: { adjustment_id: string; solo_eligible: boolean; amount_paise?: number }[] } }> {
    const res = await h.app.request('/v1/deposits/pending-adjustments', { headers: { authorization: `Bearer ${token}` } });
    return { status: res.status, body: (await res.json()) as never };
  }

  it('GP-079: an owner sees what operations proposed with the amount; their own proposal is hidden while a second owner can approve it', async () => {
    await ensureOwner2();
    const w = await reserved();
    synced(await collect(w));
    const fromOps = ref(await propose(w.lines[0] ?? '', 7_000, 'ops-a'));
    const own = ref(await propose(w.lines[0] ?? '', 3_000, 'owner-a'));
    const owner = await read('owner-a');
    expect(owner.status).toBe(200);
    expect(owner.body.items.find((item) => item.adjustment_id === fromOps)).toMatchObject({ solo_eligible: false, amount_paise: 7_000 });
    expect(owner.body.items.find((item) => item.adjustment_id === own)).toBeUndefined();
    expect((await read('owner2-a')).body.items.find((item) => item.adjustment_id === own)).toMatchObject({ solo_eligible: false });
    synced(await h.send('deposit.adjust.reject', { adjustment_id: fromOps, reason_code: 'wrong_amount' }));
    expect((await read('owner-a')).body.items.find((item) => item.adjustment_id === fromOps)).toBeUndefined();
  });

  it('GP-079: operations gets an empty list (nothing it may approve), warehouse and technician get 403, and org B sees nothing of org A', async () => {
    expect(await read('ops-a')).toEqual({ status: 200, body: { items: [] } });
    expect((await read('wh-a')).status).toBe(403);
    expect((await read('tech-a')).status).toBe(403);
    expect((await read('owner-b')).body.items).toEqual([]);
    const none = await h.app.request('/v1/deposits/pending-adjustments');
    expect(none.status).toBe(401);
  });

  it('WSP-053: a sole owner sees their own pending proposal flagged solo_eligible', async () => {
    const solo = await createRentalsHarness();
    try {
      const { customer, recipient } = await solo.newCustomer();
      const unit = await solo.newUnit(await solo.newModel());
      const created = synced(await solo.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2031-02-01', end_on: '2031-02-01', lines: [{ asset_id: unit, recipient_id: recipient }] }));
      synced(await solo.send('rental.reserve', { rental_id: created['rental_id'], preview_hash: (created['preview'] as { preview_hash: string }).preview_hash }));
      const [row] = await solo.sql('SELECT id FROM rental.rental_line WHERE rental_id = $1', [created['rental_id']]);
      synced(await solo.send('deposit.record', { rental_id: created['rental_id'], method: 'upi', allocations: [{ rental_line_id: row?.['id'], amount_paise: EXPECTED }] }));
      const adjustment = str(synced(await solo.send('deposit.adjust.propose', { rental_line_id: row?.['id'], amount_paise: 100, reason: 'Scratch', discrepancy_id: await newDiscrepancy(solo, str(row?.['id'])) }))['adjustment_id']);
      const res = await solo.app.request('/v1/deposits/pending-adjustments', { headers: { authorization: 'Bearer owner-a' } });
      expect(((await res.json()) as { items: unknown[] }).items).toMatchObject([{ adjustment_id: adjustment, solo_eligible: true }]);
    } finally {
      await solo.close();
    }
  });
});

describe('STD-TEST-26 / GP-033: roles, 429, isolation and append-only', () => {
  it('GP-029..031: warehouse and technician are FORBIDDEN on every deposit command, with an audit row each', async () => {
    const w = await reserved();
    const line = w.lines[0] ?? '';
    const calls: [string, Record<string, unknown>][] = [
      ['deposit.record', { rental_id: w.rental, method: 'upi', allocations: [{ rental_line_id: line, amount_paise: 100 }] }],
      ['deposit.release', { rental_line_id: line, method: 'upi' }],
      ['deposit.adjust.propose', { rental_line_id: line, amount_paise: 100, reason: 'Nope', discrepancy_id: randomUUID() }],
      ['deposit.adjust.approve', { adjustment_id: randomUUID() }],
      ['deposit.adjust.reject', { adjustment_id: randomUUID(), reason_code: 'duplicate' }],
    ];
    for (const role of ['warehouse', 'technician'] as const) {
      for (const [type, payload] of calls) {
        const before = Number((await h.sql('SELECT count(*)::int AS n FROM platform.audit_log'))[0]?.['n']);
        expect(codeOf(await h.send(type, payload, { token: roleTokens[role] })), `${role} ${type}`).toBe('FORBIDDEN');
        expect(Number((await h.sql('SELECT count(*)::int AS n FROM platform.audit_log'))[0]?.['n'])).toBe(before + 1);
      }
    }
  });

  it('GP-029..031: a request with no session is 401', async () => {
    const res = await h.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ commands: [{}] }) });
    expect(res.status).toBe(401);
  });

  it('GP-029..031: org B cannot see or move org A deposits: every command answers NOT_FOUND and nothing changes', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    await markReturned(line);
    const adjustment = ref(await propose(line, 100));
    expect(codeOf(await h.send('deposit.record', { rental_id: w.rental, method: 'upi', allocations: [{ rental_line_id: line, amount_paise: 1 }] }, { token: 'owner-b' }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('deposit.release', { rental_line_id: line, method: 'upi' }, { token: 'owner-b' }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('deposit.adjust.propose', { rental_line_id: line, amount_paise: 1, reason: 'Cross org', discrepancy_id: randomUUID() }, { token: 'owner-b' }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('deposit.adjust.approve', { adjustment_id: adjustment }, { token: 'owner-b' }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('deposit.adjust.reject', { adjustment_id: adjustment, reason_code: 'duplicate' }, { token: 'owner-b' }))).toBe('NOT_FOUND');
    expect(await entries(line, 'deposit_held')).toHaveLength(1);
    expect(await entries(line, 'deposit_released')).toHaveLength(0);
    expect(await h.sql('SELECT 1 FROM finance.deposit_adjustment_decision WHERE adjustment_id = $1', [adjustment])).toHaveLength(0);
  });

  it('GP-029: the command route is rate limited per actor (429 with Retry-After)', async () => {
    const hits = new Map<string, number>();
    const limiter: RateLimiter = {
      hit: (key, limit) => {
        const count = (hits.get(key) ?? 0) + 1;
        hits.set(key, count);
        return Promise.resolve({ allowed: count <= limit, retryAfterSeconds: 9 });
      },
    };
    const limited = await createRentalsHarness({ rateLimiter: limiter, rateLimits: { actorPerMinute: 2 } });
    try {
      const post = () => limited.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer owner-a' }, body: JSON.stringify({ commands: [] }) });
      await post();
      await post();
      const third = await post();
      expect(third.status).toBe(429);
      expect(third.headers.get('retry-after')).toBe('9');
      const read = () => limited.app.request('/v1/deposits/pending-adjustments', { headers: { authorization: 'Bearer owner-a' } });
      expect((await read()).status).toBe(429);
    } finally {
      await limited.close();
    }
  });

  it('GP-033: app_user can neither update nor delete a ledger entry or a deposit adjustment decision', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    const adjustment = ref(await propose(line, 100));
    synced(await h.send('deposit.adjust.reject', { adjustment_id: adjustment, reason_code: 'duplicate' }));
    const scope = { orgId: orgA, userId: userA };
    for (const sql of [
      `UPDATE finance.ledger_entry SET amount_paise = 1 WHERE rental_line_id = '${line}'`,
      `DELETE FROM finance.ledger_entry WHERE rental_line_id = '${line}'`,
      `UPDATE finance.deposit_adjustment_decision SET decision = 'approved' WHERE adjustment_id = '${adjustment}'`,
      `DELETE FROM finance.deposit_adjustment WHERE id = '${adjustment}'`,
    ]) {
      await expect(withOrgTx(h.db.app, scope, (tx) => tx.query(sql)), sql).rejects.toThrow(/permission denied|append-only/);
    }
    expect(await entries(line, 'deposit_held')).toHaveLength(1);
  });

  it('GP-033: balances come from the ledger: a reversed release gives the amount back to the line', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    await markReturned(line);
    synced(await h.send('deposit.release', { rental_line_id: line, method: 'upi' }));
    const [released] = await entries(line, 'deposit_released');
    const [rentalRow] = await h.sql('SELECT customer_id FROM rental.rental WHERE id = $1', [w.rental]);
    await h.sql(
      `INSERT INTO finance.ledger_entry (org_id, type, amount_paise, customer_id, rental_id, rental_line_id, reverses_entry_id, reason_code, actor_id, command_id)
       VALUES ($1, 'reversal', $2, $3, $4, $5, $6, 'refund_bounced', $7, gen_random_uuid())`,
      [orgA, EXPECTED, rentalRow?.['customer_id'], w.rental, line, released?.['id'], userA],
    );
    expect(synced(await h.send('deposit.release', { rental_line_id: line, method: 'upi' }))).toMatchObject({ released_paise: EXPECTED });
  });
  it('RF-028, GP-033: reversing a hold after the full release is refused and the balance stays', async () => {
    const w = await reserved();
    synced(await collect(w));
    const line = w.lines[0] ?? '';
    await markReturned(line);
    synced(await h.send('deposit.release', { rental_line_id: line, method: 'upi' }));
    const [hold] = await entries(line, 'deposit_held');
    const result = await withOrgTx(h.db.app, { orgId: orgA, userId: userA }, (tx) => reverseLedgerEntry(tx, { orgId: orgA, actor: { type: 'user', id: userA }, commandId: randomUUID(), now: new Date() }, str(hold?.['id']), 'wrong_amount'));
    expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED', detail: 'hold already released or adjusted' } });
    expect(await h.sql(`SELECT 1 FROM finance.ledger_entry WHERE reverses_entry_id = $1`, [hold?.['id']])).toHaveLength(0);
  });

  it('RF-028, GP-032: a reversal of the hold racing a release is serialised: one wins and the balance is never negative', async () => {
    for (let round = 0; round < 4; round += 1) {
      const w = await reserved();
      synced(await collect(w));
      const line = w.lines[0] ?? '';
      await markReturned(line);
      const [hold] = await entries(line, 'deposit_held');
      const [reversal, release] = await Promise.all([
        withOrgTx(h.db.app, { orgId: orgA, userId: userA }, (tx) => reverseLedgerEntry(tx, { orgId: orgA, actor: { type: 'user', id: userA }, commandId: randomUUID(), now: new Date() }, str(hold?.['id']), 'wrong_amount')),
        h.send('deposit.release', { rental_line_id: line, method: 'upi' }),
      ]);
      const reversed = await h.sql(`SELECT 1 FROM finance.ledger_entry WHERE reverses_entry_id = $1`, [hold?.['id']]);
      const released = await entries(line, 'deposit_released');
      if (reversal.ok) {
        expect(reversed).toHaveLength(1);
        expect(released).toHaveLength(0);
        expect(codeOf(release)).toBe('VALIDATION_FAILED');
      } else {
        expect(reversed).toHaveLength(0);
        expect(released).toHaveLength(1);
      }
    }
  });
});
