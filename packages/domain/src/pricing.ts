import { canonicalJson } from './canonical-json.ts';
import { addDays, addMonths, daysBetween, isIsoDate } from './org-date.ts';
import { err, ok } from './result.ts';
import type { Result } from './result.ts';
import { sha256Hex } from './sha256.ts';

// Rental pricing (RF-001..011, RF-015, RF-016). Pure: integer paise in bigint, org calendar dates as ISO strings, no clock, no database.

export const RATE_BASES = ['daily', 'weekly', 'monthly'] as const;
export type RateBasis = (typeof RATE_BASES)[number];

/** Bases `pricing.preview` can price today. Monthly waits for recurring-billing-and-swaps (RF-008 schedule[]). */
export const PREVIEW_BASES = ['daily', 'weekly'] as const;
export type PreviewBasis = (typeof PREVIEW_BASES)[number];

export const MAX_BILLABLE_PERIODS = 3660;
export const MAX_RATE_PAISE = 10_000_000_000n;
export const MAX_LATE_FEE_BP = 30_000;
export const DEFAULT_LATE_FEE_BP = 10_000;
export const MAX_PREVIEW_LINES = 100;

const MAX_SAFE_PAISE = BigInt(Number.MAX_SAFE_INTEGER);

export type PeriodError = { code: 'invalid_dates' } | { code: 'too_many_periods' };

function dayCount(startOn: string, endOn: string): Result<number, PeriodError> {
  if (!isIsoDate(startOn) || !isIsoDate(endOn)) return err({ code: 'invalid_dates' });
  const days = daysBetween(startOn, endOn) + 1;
  if (days < 1) return err({ code: 'invalid_dates' });
  return ok(days);
}

/** RF-009: whole periods only. daily = end - start + 1; weekly = ceil(days / 7); monthly = smallest k whose k-th month boundary covers end. Minimum 1. */
export function billablePeriods(basis: RateBasis, startOn: string, endOn: string): Result<number, PeriodError> {
  const days = dayCount(startOn, endOn);
  if (!days.ok) return days;
  let periods: number;
  switch (basis) {
    case 'daily':
      periods = days.value;
      break;
    case 'weekly':
      periods = Math.ceil(days.value / 7);
      break;
    case 'monthly': {
      periods = 1;
      while (periods <= MAX_BILLABLE_PERIODS && daysBetween(addDays(addMonths(startOn, periods), -1), endOn) > 0) periods += 1;
      break;
    }
  }
  if (periods > MAX_BILLABLE_PERIODS) return err({ code: 'too_many_periods' });
  return ok(periods);
}

export type RupeesError = { code: 'invalid_amount' } | { code: 'too_many_decimals' };

/** RF-006: at most two decimals, converted exactly, never rounded. "1250.5" is 125050, "₹1,250" is 125000, "1250.505" is refused. */
export function rupeesToPaise(text: string): Result<bigint, RupeesError> {
  const cleaned = text.replaceAll(/[\s₹,]/g, '');
  const match = /^(\d+)(?:\.(\d*))?$/.exec(cleaned);
  if (!match) return err({ code: 'invalid_amount' });
  const whole = match[1] ?? '';
  const fraction = match[2] ?? '';
  if (fraction.length > 2) return err({ code: 'too_many_decimals' });
  return ok(BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0')));
}

function divHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

export interface LateFeeEstimate {
  amountPaise: bigint;
  rounded: boolean;
}

/** RF-010, RF-013: multiply first, divide once, round half-up; `rounded` marks a result that was not exact. */
export function lateFeeEstimate(periods: number, ratePaise: bigint, lateFeeBp: number): LateFeeEstimate {
  const numerator = BigInt(periods) * ratePaise * BigInt(lateFeeBp);
  return { amountPaise: divHalfUp(numerator, 10_000n), rounded: numerator % 10_000n !== 0n };
}

/** RF-010: rent and extension amounts are exact products and are never rounded. */
export function rentAmountPaise(ratePaise: bigint, periods: number): bigint {
  return ratePaise * BigInt(periods);
}

export interface PricePolicy {
  id: string;
  modelId: string;
  rateBasis: RateBasis;
  ratePaise: bigint;
  expectedDepositPaise: bigint | null;
  lateFeeBp: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  version: number;
}

export function policyCoversDate(policy: Pick<PricePolicy, 'effectiveFrom' | 'effectiveTo'>, date: string): boolean {
  if (daysBetween(policy.effectiveFrom, date) < 0) return false;
  return policy.effectiveTo === null || daysBetween(date, policy.effectiveTo) >= 0;
}

export function policyEffectiveOn(policies: readonly PricePolicy[], modelId: string, basis: RateBasis, date: string): PricePolicy | undefined {
  return policies.find((policy) => policy.modelId === modelId && policy.rateBasis === basis && policyCoversDate(policy, date));
}

export interface RentalPreviewInput {
  startOn: string;
  endOn: string;
  rateBasis: RateBasis;
  lines: readonly { modelId: string }[];
}

export interface PriceSnapshotLine {
  line_index: number;
  model_id: string;
  policy_id: string;
  policy_version: number;
  rate_basis: PreviewBasis;
  rate_paise: number;
  billable_periods: number;
  subtotal_paise: number;
  late_fee_bp: number;
  expected_deposit_paise: number | null;
}

/** The shape `rental.reserve` stores per line (RF-016) and the preview returns (RF-008). Paise are JSON integers, always within the safe range. */
export interface PriceSnapshot {
  snapshot_version: 1;
  rate_basis: PreviewBasis;
  start_on: string;
  end_on: string;
  lines: PriceSnapshotLine[];
  total_paise: number;
  expected_deposit_total_paise: number;
  policies: { policy_id: string; version: number }[];
  preview_hash: string;
}

export type PreviewError =
  | PeriodError
  | { code: 'no_lines' }
  | { code: 'too_many_lines' }
  | { code: 'unsupported_basis' }
  | { code: 'amount_too_large' }
  | { code: 'no_price_policy'; lineIndexes: number[] };

function isPreviewBasis(basis: RateBasis): basis is PreviewBasis {
  return basis === 'daily' || basis === 'weekly';
}

function safeNumber(value: bigint): number | undefined {
  return value <= MAX_SAFE_PAISE ? Number(value) : undefined;
}

/** RF-015: the hash covers the inputs and the resolved policy ids and rates, so any policy change between draft and reserve changes it. */
export function previewHash(snapshot: Omit<PriceSnapshot, 'preview_hash'>): string {
  const material = {
    rate_basis: snapshot.rate_basis,
    start_on: snapshot.start_on,
    end_on: snapshot.end_on,
    lines: snapshot.lines.map((line) => ({
      model_id: line.model_id,
      policy_id: line.policy_id,
      policy_version: line.policy_version,
      rate_paise: line.rate_paise,
      late_fee_bp: line.late_fee_bp,
      expected_deposit_paise: line.expected_deposit_paise,
    })),
  };
  return sha256Hex(canonicalJson(material));
}

/**
 * RF-007..011: policy effective on the rental's start date (RF-008), periods from RF-009, exact bigint products (RF-010).
 * If any line has no policy, no partial total is returned (RF-011).
 */
export function buildRentalPreview(input: RentalPreviewInput, policies: readonly PricePolicy[]): Result<PriceSnapshot, PreviewError> {
  if (input.lines.length === 0) return err({ code: 'no_lines' });
  if (input.lines.length > MAX_PREVIEW_LINES) return err({ code: 'too_many_lines' });
  const basis = input.rateBasis;
  if (!isPreviewBasis(basis)) return err({ code: 'unsupported_basis' });
  const periods = billablePeriods(basis, input.startOn, input.endOn);
  if (!periods.ok) return periods;

  const missing: number[] = [];
  const resolved: { modelId: string; policy: PricePolicy }[] = [];
  input.lines.forEach((line, index) => {
    const policy = policyEffectiveOn(policies, line.modelId, basis, input.startOn);
    if (policy) resolved.push({ modelId: line.modelId, policy });
    else missing.push(index);
  });
  if (missing.length > 0) return err({ code: 'no_price_policy', lineIndexes: missing });

  let total = 0n;
  let depositTotal = 0n;
  const lines: PriceSnapshotLine[] = [];
  for (const [index, { modelId, policy }] of resolved.entries()) {
    const subtotal = rentAmountPaise(policy.ratePaise, periods.value);
    const rate = safeNumber(policy.ratePaise);
    const subtotalNumber = safeNumber(subtotal);
    const deposit = policy.expectedDepositPaise === null ? null : safeNumber(policy.expectedDepositPaise);
    if (rate === undefined || subtotalNumber === undefined || deposit === undefined) return err({ code: 'amount_too_large' });
    total += subtotal;
    depositTotal += policy.expectedDepositPaise ?? 0n;
    lines.push({
      line_index: index,
      model_id: modelId,
      policy_id: policy.id,
      policy_version: policy.version,
      rate_basis: basis,
      rate_paise: rate,
      billable_periods: periods.value,
      subtotal_paise: subtotalNumber,
      late_fee_bp: policy.lateFeeBp,
      expected_deposit_paise: deposit,
    });
  }
  const totalNumber = safeNumber(total);
  const depositTotalNumber = safeNumber(depositTotal);
  if (totalNumber === undefined || depositTotalNumber === undefined) return err({ code: 'amount_too_large' });

  const used = new Map<string, number>();
  for (const { policy } of resolved) used.set(policy.id, policy.version);
  const policiesUsed = [...used.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([policy_id, version]) => ({ policy_id, version }));

  const body = {
    snapshot_version: 1 as const,
    rate_basis: basis,
    start_on: input.startOn,
    end_on: input.endOn,
    lines,
    total_paise: totalNumber,
    expected_deposit_total_paise: depositTotalNumber,
    policies: policiesUsed,
  };
  return ok({ ...body, preview_hash: previewHash(body) });
}
