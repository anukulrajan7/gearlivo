import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays, addMonths, billablePeriods, buildRentalPreview, daysBetween, lateFeeEstimate, orgDateOf, policyEffectiveOn, previewHash, rentAmountPaise, rupeesToPaise } from '../src/index.ts';
import type { PricePolicy, PriceSnapshot } from '../src/index.ts';

const modelA = '00000000-0000-4000-8000-0000000000a1';
const modelB = '00000000-0000-4000-8000-0000000000a2';

function policy(overrides: Partial<PricePolicy> = {}): PricePolicy {
  return {
    id: '00000000-0000-4000-8000-000000000101',
    modelId: modelA,
    rateBasis: 'daily',
    ratePaise: 250_000n,
    expectedDepositPaise: 1_000_000n,
    lateFeeBp: 10_000,
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    version: 1,
    ...overrides,
  };
}

function periods(basis: 'daily' | 'weekly' | 'monthly', start: string, end: string): number | string {
  const result = billablePeriods(basis, start, end);
  return result.ok ? result.value : result.error.code;
}

describe('RF-009: billable periods', () => {
  it('RF-009: Appendix C table rows match', () => {
    expect(periods('daily', '2026-11-01', '2026-11-01')).toBe(1);
    expect(periods('daily', '2026-11-01', '2026-11-03')).toBe(3);
    expect(periods('weekly', '2026-11-01', '2026-11-07')).toBe(1);
    expect(periods('weekly', '2026-11-01', '2026-11-08')).toBe(2);
    expect(periods('monthly', '2026-11-01', '2026-11-30')).toBe(1);
    expect(periods('monthly', '2026-11-01', '2026-12-01')).toBe(2);
    expect(periods('monthly', '2027-01-31', '2027-02-27')).toBe(1);
    expect(periods('monthly', '2027-01-31', '2027-02-28')).toBe(2);
  });

  it('RF-009: the end date is inclusive and the minimum is one period (GP-OQ-04, RF-OQ-01)', () => {
    expect(periods('daily', '2026-11-05', '2026-11-05')).toBe(1);
    expect(periods('weekly', '2026-11-05', '2026-11-05')).toBe(1);
    expect(periods('monthly', '2026-11-05', '2026-11-05')).toBe(1);
  });

  it('RF-009: an end before the start, or a date that does not exist, is refused', () => {
    expect(periods('daily', '2026-11-05', '2026-11-04')).toBe('invalid_dates');
    expect(periods('daily', '2026-02-30', '2026-03-01')).toBe('invalid_dates');
    expect(periods('daily', 'tomorrow', '2026-03-01')).toBe('invalid_dates');
  });

  it('RF-009: more than 3660 periods is refused', () => {
    expect(periods('daily', '2026-01-01', '2036-12-31')).toBe('too_many_periods');
    expect(periods('daily', '2026-01-01', '2035-12-31')).toBe(3652);
  });

  it('RF-009: weekly is ceil(days / 7) for every span, daily equals days', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 400 }), (extra) => {
        const end = addDays('2026-03-01', extra);
        const days = daysBetween('2026-03-01', end) + 1;
        expect(billablePeriods('daily', '2026-03-01', end)).toEqual({ ok: true, value: days });
        expect(billablePeriods('weekly', '2026-03-01', end)).toEqual({ ok: true, value: Math.ceil(days / 7) });
      }),
    );
  });

  it('RF-009: a longer rental never bills fewer periods', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 300 }), fc.integer({ min: 0, max: 300 }), fc.constantFrom('daily', 'weekly', 'monthly'), (a, b, basis) => {
        const [short, long] = a <= b ? [a, b] : [b, a];
        const s = billablePeriods(basis, '2026-01-31', addDays('2026-01-31', short));
        const l = billablePeriods(basis, '2026-01-31', addDays('2026-01-31', long));
        expect(s.ok && l.ok && s.value <= l.value).toBe(true);
      }),
    );
  });

  it('RF-009: month arithmetic clamps to the last day of the month', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
  });

  it('RF-040: an instant becomes an org date before any period is decided', () => {
    const instant = new Date('2026-10-31T19:00:00Z');
    expect(orgDateOf(instant, 'Asia/Kolkata')).toBe('2026-11-01');
    expect(orgDateOf(instant, 'America/New_York')).toBe('2026-10-31');
  });
});

describe('RF-006: rupees to paise', () => {
  it('RF-006: 1250.5, ₹1,250 and 1250.505', () => {
    expect(rupeesToPaise('1250.5')).toEqual({ ok: true, value: 125_050n });
    expect(rupeesToPaise('₹1,250')).toEqual({ ok: true, value: 125_000n });
    expect(rupeesToPaise('1250.505')).toEqual({ ok: false, error: { code: 'too_many_decimals' } });
    expect(rupeesToPaise('abc')).toEqual({ ok: false, error: { code: 'invalid_amount' } });
    expect(rupeesToPaise('-5')).toEqual({ ok: false, error: { code: 'invalid_amount' } });
  });

  it('RF-006: any two-decimal amount converts exactly', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1_000_000_000 }), (paise) => {
        const text = `${String(Math.trunc(paise / 100))}.${String(paise % 100).padStart(2, '0')}`;
        expect(rupeesToPaise(text)).toEqual({ ok: true, value: BigInt(paise) });
      }),
    );
  });
});

describe('RF-010: integer arithmetic and the one rounding', () => {
  it('RF-010: rent is the exact bigint product', () => {
    fc.assert(
      fc.property(fc.bigInt({ min: 1n, max: 10_000_000_000n }), fc.integer({ min: 1, max: 3660 }), (rate, count) => {
        expect(rentAmountPaise(rate, count)).toBe(rate * BigInt(count));
      }),
    );
  });

  it('RF-010: rate 12,345 at 150%: 1 period is 18,518 rounded, 2 periods is 37,035 exact', () => {
    expect(lateFeeEstimate(1, 12_345n, 15_000)).toEqual({ amountPaise: 18_518n, rounded: true });
    expect(lateFeeEstimate(2, 12_345n, 15_000)).toEqual({ amountPaise: 37_035n, rounded: false });
  });

  it('RF-010: the estimate is within half a paisa of the exact fraction and is stable', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 400 }), fc.bigInt({ min: 1n, max: 10_000_000_000n }), fc.integer({ min: 0, max: 30_000 }), (count, rate, bp) => {
        const first = lateFeeEstimate(count, rate, bp);
        expect(lateFeeEstimate(count, rate, bp)).toEqual(first);
        const exactTimes10000 = BigInt(count) * rate * BigInt(bp);
        const diff = first.amountPaise * 10_000n - exactTimes10000;
        expect(diff >= -5_000n && diff <= 5_000n).toBe(true);
        expect(first.rounded).toBe(exactTimes10000 % 10_000n !== 0n);
      }),
    );
  });
});

describe('RF-008: rental preview', () => {
  it('RF-008: policy effective on the start date is used for every line (RFT-010 shape)', () => {
    const v1 = policy({ id: '00000000-0000-4000-8000-0000000000b1', rateBasis: 'weekly', ratePaise: 250_000n, effectiveTo: '2026-11-30', version: 1 });
    const v2 = policy({ id: '00000000-0000-4000-8000-0000000000b2', rateBasis: 'weekly', ratePaise: 280_000n, effectiveFrom: '2026-12-01', version: 2 });
    const result = buildRentalPreview({ startOn: '2026-11-15', endOn: '2026-12-05', rateBasis: 'weekly', lines: [{ modelId: modelA }, { modelId: modelA }, { modelId: modelA }] }, [v1, v2]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.lines.map((l) => [l.policy_id, l.rate_paise, l.billable_periods, l.subtotal_paise])).toEqual([
      [v1.id, 250_000, 3, 750_000],
      [v1.id, 250_000, 3, 750_000],
      [v1.id, 250_000, 3, 750_000],
    ]);
    expect(result.value.total_paise).toBe(2_250_000);
    expect(result.value.expected_deposit_total_paise).toBe(3_000_000);
    expect(result.value.policies).toEqual([{ policy_id: v1.id, version: 1 }]);
  });

  it('RF-008: a weekly rental and a daily rental choose the policy of the requested basis only', () => {
    const daily = policy({ id: '00000000-0000-4000-8000-0000000000c1', rateBasis: 'daily', ratePaise: 100_000n });
    const weekly = policy({ id: '00000000-0000-4000-8000-0000000000c2', rateBasis: 'weekly', ratePaise: 500_000n });
    const input = { startOn: '2026-11-01', endOn: '2026-11-08', lines: [{ modelId: modelA }] };
    const asDaily = buildRentalPreview({ ...input, rateBasis: 'daily' }, [daily, weekly]);
    const asWeekly = buildRentalPreview({ ...input, rateBasis: 'weekly' }, [daily, weekly]);
    expect(asDaily.ok && asDaily.value.total_paise).toBe(800_000);
    expect(asWeekly.ok && asWeekly.value.total_paise).toBe(1_000_000);
  });

  it('RF-008: a monthly rental is not priced yet', () => {
    const result = buildRentalPreview({ startOn: '2026-11-01', endOn: '2026-11-30', rateBasis: 'monthly', lines: [{ modelId: modelA }] }, [policy({ rateBasis: 'monthly' })]);
    expect(result).toEqual({ ok: false, error: { code: 'unsupported_basis' } });
  });

  it('RF-011: a line with no policy fails the preview, names the line and returns no partial total', () => {
    const result = buildRentalPreview({ startOn: '2026-11-01', endOn: '2026-11-03', rateBasis: 'daily', lines: [{ modelId: modelA }, { modelId: modelB }, { modelId: modelA }] }, [policy()]);
    expect(result).toEqual({ ok: false, error: { code: 'no_price_policy', lineIndexes: [1] } });
    const before = buildRentalPreview({ startOn: '2025-12-31', endOn: '2026-01-02', rateBasis: 'daily', lines: [{ modelId: modelA }] }, [policy()]);
    expect(before).toEqual({ ok: false, error: { code: 'no_price_policy', lineIndexes: [0] } });
  });

  it('RF-008: no lines and too many lines are refused', () => {
    expect(buildRentalPreview({ startOn: '2026-11-01', endOn: '2026-11-03', rateBasis: 'daily', lines: [] }, [policy()])).toEqual({ ok: false, error: { code: 'no_lines' } });
    const many = Array.from({ length: 101 }, () => ({ modelId: modelA }));
    expect(buildRentalPreview({ startOn: '2026-11-01', endOn: '2026-11-03', rateBasis: 'daily', lines: many }, [policy()])).toEqual({ ok: false, error: { code: 'too_many_lines' } });
  });

  it('RF-010: the sum of line totals equals the snapshot total, nothing is negative, and the preview is deterministic', () => {
    const lineArb = fc.record({ rate: fc.integer({ min: 1, max: 5_000_000 }), deposit: fc.option(fc.integer({ min: 0, max: 5_000_000 }), { nil: null }), bp: fc.integer({ min: 0, max: 30_000 }) });
    fc.assert(
      fc.property(fc.array(lineArb, { minLength: 1, maxLength: 12 }), fc.integer({ min: 0, max: 200 }), fc.constantFrom('daily', 'weekly'), (specs, extra, basis) => {
        const models = specs.map((_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`);
        const policies = specs.map((spec, i) =>
          policy({ id: `00000000-0000-4000-8001-${String(i).padStart(12, '0')}`, modelId: models[i] ?? modelA, rateBasis: basis, ratePaise: BigInt(spec.rate), expectedDepositPaise: spec.deposit === null ? null : BigInt(spec.deposit), lateFeeBp: spec.bp }),
        );
        const input = { startOn: '2026-05-01', endOn: addDays('2026-05-01', extra), rateBasis: basis, lines: models.map((modelId) => ({ modelId })) };
        const first = buildRentalPreview(input, policies);
        const second = buildRentalPreview(input, [...policies].reverse());
        expect(first.ok).toBe(true);
        if (!first.ok || !second.ok) return;
        expect(second.value).toEqual(first.value);
        expect(first.value.lines.reduce((sum, l) => sum + l.subtotal_paise, 0)).toBe(first.value.total_paise);
        expect(first.value.lines.reduce((sum, l) => sum + (l.expected_deposit_paise ?? 0), 0)).toBe(first.value.expected_deposit_total_paise);
        expect(first.value.total_paise).toBeGreaterThan(0);
        for (const line of first.value.lines) {
          expect(line.subtotal_paise).toBe(line.rate_paise * line.billable_periods);
          expect(line.billable_periods).toBeGreaterThanOrEqual(1);
        }
      }),
    );
  });

  it('RF-015: the hash changes with the dates, the rate, the policy and the lines, and not with line order of policies', () => {
    const base = policy();
    const input = { startOn: '2026-11-01', endOn: '2026-11-03', rateBasis: 'daily' as const, lines: [{ modelId: modelA }] };
    const hashOf = (p: PricePolicy[], i = input): string => {
      const r = buildRentalPreview(i, p);
      return r.ok ? r.value.preview_hash : 'error';
    };
    const reference = hashOf([base]);
    expect(reference).toMatch(/^[0-9a-f]{64}$/);
    expect(hashOf([base])).toBe(reference);
    expect(hashOf([policy({ ratePaise: 250_001n })])).not.toBe(reference);
    expect(hashOf([policy({ id: '00000000-0000-4000-8000-0000000000d9' })])).not.toBe(reference);
    expect(hashOf([base], { ...input, endOn: '2026-11-04' })).not.toBe(reference);
    expect(hashOf([base], { ...input, lines: [{ modelId: modelA }, { modelId: modelA }] })).not.toBe(reference);
  });

  it('RF-015: the stored hash matches previewHash over the snapshot body', () => {
    const result = buildRentalPreview({ startOn: '2026-11-01', endOn: '2026-11-03', rateBasis: 'daily', lines: [{ modelId: modelA }] }, [policy()]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { preview_hash: hash, ...body } = result.value satisfies PriceSnapshot;
    expect(previewHash(body)).toBe(hash);
  });

  it('RF-016: a later policy never changes a snapshot already produced', () => {
    const v1 = policy({ id: '00000000-0000-4000-8000-0000000000e1', effectiveTo: '2026-11-30' });
    const v2 = policy({ id: '00000000-0000-4000-8000-0000000000e2', effectiveFrom: '2026-12-01', ratePaise: 999_999n, version: 2 });
    const before = buildRentalPreview({ startOn: '2026-11-15', endOn: '2026-11-16', rateBasis: 'daily', lines: [{ modelId: modelA }] }, [v1]);
    const after = buildRentalPreview({ startOn: '2026-11-15', endOn: '2026-11-16', rateBasis: 'daily', lines: [{ modelId: modelA }] }, [v1, v2]);
    expect(after).toEqual(before);
  });

  it('RF-003: windows are inclusive on both ends when finding the effective policy', () => {
    const ended = policy({ effectiveFrom: '2026-01-01', effectiveTo: '2026-11-30' });
    expect(policyEffectiveOn([ended], modelA, 'daily', '2026-11-30')).toBe(ended);
    expect(policyEffectiveOn([ended], modelA, 'daily', '2026-12-01')).toBeUndefined();
    expect(policyEffectiveOn([ended], modelA, 'daily', '2025-12-31')).toBeUndefined();
    expect(policyEffectiveOn([ended], modelA, 'weekly', '2026-06-01')).toBeUndefined();
  });
});
