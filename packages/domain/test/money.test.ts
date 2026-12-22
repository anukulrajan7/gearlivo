import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { balanceOf, evaluateApprovalPoint, extensionDelta, lateEstimate, ledgerNet, normalizePaymentReference, overpaymentExcess } from '../src/index.ts';
import type { PostedEntry } from '../src/index.ts';

describe('RFT-045: balance', () => {
  const entry = (id: string, type: PostedEntry['type'], amountPaise: bigint, reversesEntryId?: string): PostedEntry => ({ id, type, amountPaise, customerId: 'c', reversesEntryId });

  it('RF-038: reversed charge and payment cancel out, and a deposit never counts', () => {
    const net = ledgerNet([
      entry('c1', 'charge_posted', 10_000n),
      entry('c2', 'charge_posted', 5_000n),
      entry('r1', 'reversal', 5_000n, 'c2'),
      entry('p1', 'payment_recorded', 4_000n),
      entry('p2', 'payment_recorded', 3_000n),
      entry('r2', 'reversal', 3_000n, 'p2'),
      entry('d1', 'deposit_held', 99_000n),
    ]);
    expect(balanceOf(net)).toEqual({ netPaise: 6_000n, duePaise: 6_000n, creditPaise: 0n });
  });

  it('RF-038: due and credit are never both above zero, and due - credit is the net', () => {
    fc.assert(
      fc.property(fc.bigInt({ min: -(10n ** 14n), max: 10n ** 14n }), (net) => {
        const { duePaise, creditPaise } = balanceOf(net);
        expect(duePaise - creditPaise).toBe(net);
        expect(duePaise === 0n || creditPaise === 0n).toBe(true);
      }),
    );
  });

  it('RF-035: the excess counts from the amount due; a customer already in credit owes nothing', () => {
    expect(overpaymentExcess(12_000n, 12_000n)).toBe(0n);
    expect(overpaymentExcess(15_000n, 12_000n)).toBe(3_000n);
    expect(overpaymentExcess(100n, -500n)).toBe(100n);
  });
});

describe('RFT-035: payment references', () => {
  it('RF-031: trims, upper-cases and removes inner spaces', () => {
    expect(normalizePaymentReference('neft', ' utr 4471 2345 6789 ')).toEqual({ ok: true, value: { reference: 'UTR447123456789', unusual: true } });
    expect(normalizePaymentReference('upi', '447112345678')).toEqual({ ok: true, value: { reference: '447112345678', unusual: false } });
  });

  it('RF-031: UPI, NEFT and cheque need a reference; cash does not', () => {
    for (const method of ['upi', 'neft', 'cheque'] as const) expect(normalizePaymentReference(method, '  ')).toMatchObject({ ok: false, error: { code: 'reference_required' } });
    expect(normalizePaymentReference('cash', undefined)).toEqual({ ok: true, value: { reference: undefined, unusual: false } });
  });

  it('RF-031: an unusual shape only warns; a wrong character or 36 characters is refused', () => {
    expect(normalizePaymentReference('upi', '4471123456')).toMatchObject({ ok: true, value: { unusual: true } });
    expect(normalizePaymentReference('upi', 'ABC#1')).toMatchObject({ ok: false, error: { code: 'reference_characters' } });
    expect(normalizePaymentReference('cash', 'A'.repeat(35)).ok).toBe(true);
    expect(normalizePaymentReference('cash', 'A'.repeat(36))).toMatchObject({ ok: false, error: { code: 'reference_too_long' } });
  });
});

describe('RFT-016: late estimate', () => {
  const weekly = { status: 'out', rateBasis: 'weekly', ratePaise: 70_000n, lateFeeBp: 10_000, endOn: '2026-11-01' } as const;

  it('RF-013: 8 days late on a weekly line is 2 periods', () => {
    expect(lateEstimate({ ...weekly, returnedOn: undefined }, '2026-11-09')).toEqual({ periods: 2, amountPaise: 140_000n, rounded: false, until: '2026-11-09' });
  });

  it('RF-013: a unit that never went out is not late', () => {
    for (const status of ['reserved', 'released'] as const) expect(lateEstimate({ ...weekly, status, returnedOn: undefined }, '2026-11-09')).toMatchObject({ periods: 0, amountPaise: 0n });
  });

  it('RF-013: a return on the end date is not late, whatever today is', () => {
    expect(lateEstimate({ ...weekly, returnedOn: '2026-11-01' }, '2026-12-01')).toMatchObject({ periods: 0, amountPaise: 0n });
  });
});

describe('RF-023: approval point', () => {
  const point = { enabled: true, thresholdPaise: 200_000n, version: 3 };

  it('RF-023: below the threshold posts, at and above it needs a person', () => {
    expect(evaluateApprovalPoint(point, 199_999n)).toEqual({ required: false, reason: 'below_threshold' });
    expect(evaluateApprovalPoint(point, 200_000n)).toEqual({ required: true, reason: 'threshold_met' });
  });

  it('RF-023: a point that is off never asks; one without a threshold always asks', () => {
    expect(evaluateApprovalPoint({ ...point, enabled: false }, 9_999_999n)).toEqual({ required: false, reason: 'point_off' });
    expect(evaluateApprovalPoint({ ...point, thresholdPaise: null }, 1n)).toEqual({ required: true, reason: 'always' });
  });
});

describe('RF-012: extension delta', () => {
  const line = { rateBasis: 'daily', ratePaise: 1_000n, startOn: '2026-11-01', endOn: '2026-11-03' } as const;

  it('RF-012: longer is positive, shorter is negative', () => {
    expect(extensionDelta(line, '2026-11-05')).toEqual({ ok: true, value: { oldPeriods: 3, newPeriods: 5, deltaPaise: 2_000n } });
    expect(extensionDelta(line, '2026-11-01')).toEqual({ ok: true, value: { oldPeriods: 3, newPeriods: 1, deltaPaise: -2_000n } });
  });

  it('RF-012: an end before the start and a monthly line are refused', () => {
    expect(extensionDelta(line, '2026-10-31')).toMatchObject({ ok: false, error: { code: 'invalid_dates' } });
    expect(extensionDelta({ ...line, rateBasis: 'monthly' }, '2026-12-31')).toMatchObject({ ok: false, error: { code: 'unsupported_basis' } });
  });
});
