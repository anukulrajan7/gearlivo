import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ledgerNet, planReversal, rentDueOn, validateLedgerEntry } from '../src/index.ts';
import type { NewLedgerEntry, PostedEntry, RentLine } from '../src/index.ts';

const customer = '00000000-0000-4000-8000-0000000000c1';
const rental = '00000000-0000-4000-8000-0000000000d1';
const line = '00000000-0000-4000-8000-0000000000e1';
const cmd = '00000000-0000-4000-8000-0000000000f1';
const user = { type: 'user', id: '00000000-0000-4000-8000-0000000000a1' } as const;

function charge(overrides: Partial<NewLedgerEntry> = {}, omit?: keyof NewLedgerEntry): NewLedgerEntry {
  const entry: NewLedgerEntry = { type: 'charge_posted', amountPaise: 500_000n, customerId: customer, rentalId: rental, rentalLineId: line, chargeId: 'c1', chargeKind: 'rent', effectiveFrom: '2026-11-01', actor: { type: 'system' }, commandId: cmd, ...overrides };
  return Object.fromEntries(Object.entries(entry).filter(([key]) => key !== omit)) as unknown as NewLedgerEntry;
}

function violations(entry: NewLedgerEntry): string[] {
  const result = validateLedgerEntry(entry);
  return result.ok ? [] : result.error;
}

describe('RF-017: ledger entries', () => {
  it('RF-017: a valid rent charge passes', () => {
    expect(validateLedgerEntry(charge()).ok).toBe(true);
  });

  it('RF-017: zero, negative and oversized amounts are refused', () => {
    expect(violations(charge({ amountPaise: 0n }))).toContain('amount_not_positive');
    expect(violations(charge({ amountPaise: -1n }))).toContain('amount_not_positive');
    expect(violations(charge({ amountPaise: BigInt(Number.MAX_SAFE_INTEGER) + 1n }))).toContain('amount_too_large');
  });

  it('RF-017: a reversal needs its target and a reason; only a reversal has a target', () => {
    const base: NewLedgerEntry = { type: 'reversal', amountPaise: 1n, customerId: customer, actor: user, commandId: cmd };
    expect(violations(base)).toEqual(expect.arrayContaining(['reversal_needs_target', 'reversal_needs_reason']));
    expect(violations({ ...base, reversesEntryId: 'x', reasonCode: ' ' })).toContain('reversal_needs_reason');
    expect(violations({ ...base, reversesEntryId: 'x', reasonCode: 'wrong_amount' })).toEqual([]);
    expect(violations(charge({ reversesEntryId: 'x' }))).toContain('only_reversal_has_target');
  });

  it('RF-017: a charge needs kind, rental, effective date and charge id; others carry no kind', () => {
    expect(violations(charge({}, 'chargeKind'))).toContain('charge_needs_kind');
    expect(violations(charge({}, 'rentalId'))).toContain('charge_needs_rental');
    expect(violations(charge({}, 'effectiveFrom'))).toContain('charge_needs_effective_from');
    expect(violations(charge({}, 'chargeId'))).toContain('charge_needs_charge_id');
    expect(violations({ type: 'payment_recorded', amountPaise: 1n, customerId: customer, paymentMethod: 'cash', chargeKind: 'rent', actor: user, commandId: cmd })).toContain('only_charge_has_kind');
    expect(violations({ type: 'payment_recorded', amountPaise: 1n, customerId: customer, actor: user, commandId: cmd })).toContain('payment_needs_method');
  });
});

function posted(overrides: Partial<PostedEntry> & Pick<PostedEntry, 'id' | 'type'>): PostedEntry {
  return { amountPaise: 100n, customerId: customer, rentalId: rental, ...overrides };
}

describe('RF-028: reversals', () => {
  it('RF-028: a reversal copies the amount in full, links the original and keeps customer, rental and charge', () => {
    const original = posted({ id: 'e1', type: 'charge_posted', amountPaise: 123_456n, chargeId: 'c1', rentalLineId: line });
    const plan = planReversal(original, undefined, 'charged_in_error', user, cmd);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.value).toMatchObject({ type: 'reversal', amountPaise: 123_456n, reversesEntryId: 'e1', reasonCode: 'charged_in_error', chargeId: 'c1', customerId: customer, rentalId: rental, rentalLineId: line });
    expect(plan.value.chargeKind).toBeUndefined();
    expect(validateLedgerEntry(plan.value).ok).toBe(true);
  });

  it('RF-028: a second reversal of the same entry and a reversal of a reversal are refused', () => {
    expect(planReversal(posted({ id: 'e1', type: 'charge_posted' }), 'r1', 'other', user, cmd)).toEqual({ ok: false, error: { code: 'already_reversed', reversedBy: 'r1' } });
    expect(planReversal(posted({ id: 'r1', type: 'reversal', reversesEntryId: 'e1' }), undefined, 'other', user, cmd)).toEqual({ ok: false, error: { code: 'cannot_reverse_a_reversal' } });
  });

  it('RF-028: an entry plus its reversal nets to zero, for a charge and for a payment', () => {
    fc.assert(
      fc.property(fc.bigInt({ min: 1n, max: 1_000_000_000_000n }), fc.constantFrom('charge_posted', 'payment_recorded'), (amount, type) => {
        const original = posted({ id: 'e1', type, amountPaise: amount });
        const plan = planReversal(original, undefined, 'other', user, cmd);
        expect(plan.ok).toBe(true);
        if (!plan.ok) return;
        const reversal = posted({ id: 'r1', type: 'reversal', amountPaise: plan.value.amountPaise, reversesEntryId: 'e1' });
        expect(ledgerNet([original, reversal])).toBe(0n);
        expect(ledgerNet([original])).toBe(type === 'charge_posted' ? amount : -amount);
      }),
    );
  });

  it('RF-038: deposit entries never enter the net', () => {
    expect(ledgerNet([posted({ id: 'd1', type: 'deposit_held', amountPaise: 999n }), posted({ id: 'c1', type: 'charge_posted', amountPaise: 50n })])).toBe(50n);
  });
});

function rentLine(overrides: Partial<RentLine> = {}): RentLine {
  return { lineId: line, rentalId: rental, customerId: customer, status: 'reserved', startOn: '2026-11-01', ratePaise: 100_000n, billablePeriods: 3, rateBasis: 'daily', ...overrides };
}

describe('RF-018 / RF-056: rent is due from the start date', () => {
  it('RF-018: a future start date posts nothing; the start date itself posts rate x periods with effective_from = start', () => {
    expect(rentDueOn([rentLine()], '2026-10-28', new Set())).toEqual([]);
    expect(rentDueOn([rentLine()], '2026-11-01', new Set())).toEqual([{ lineId: line, rentalId: rental, customerId: customer, amountPaise: 300_000n, effectiveFrom: '2026-11-01' }]);
    expect(rentDueOn([rentLine()], '2026-12-15', new Set())[0]?.effectiveFrom).toBe('2026-11-01');
  });

  it('RF-056: a billed line, a released line, a monthly line and a line with no snapshot are skipped', () => {
    expect(rentDueOn([rentLine()], '2026-11-02', new Set([line]))).toEqual([]);
    expect(rentDueOn([rentLine({ status: 'released' })], '2026-11-02', new Set())).toEqual([]);
    expect(rentDueOn([rentLine({ rateBasis: 'monthly' })], '2026-11-02', new Set())).toEqual([]);
    expect(rentDueOn([rentLine({ ratePaise: null, billablePeriods: null, rateBasis: null })], '2026-11-02', new Set())).toEqual([]);
  });
});
