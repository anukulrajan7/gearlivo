import { latePeriods } from './return-rules.ts';
import { billablePeriods, lateFeeEstimate } from './pricing.ts';
import type { RateBasis } from './pricing.ts';
import type { PaymentMethod } from './ledger.ts';
import { err, ok } from './result.ts';
import type { Result } from './result.ts';

// Charges, payments and balances (RF-012..014, RF-023, RF-031, RF-035, RF-038). Pure: integer paise in bigint, org calendar dates as ISO strings.

export interface Balance {
  netPaise: bigint;
  duePaise: bigint;
  creditPaise: bigint;
}

/** RF-038: amount due = max(net, 0) and credit = max(-net, 0). */
export function balanceOf(netPaise: bigint): Balance {
  return { netPaise, duePaise: netPaise > 0n ? netPaise : 0n, creditPaise: netPaise < 0n ? -netPaise : 0n };
}

/** RF-035: what a payment brings in above the amount due in its scope. 0 means no confirmation is needed. */
export function overpaymentExcess(amountPaise: bigint, netPaise: bigint): bigint {
  const excess = amountPaise - balanceOf(netPaise).duePaise;
  return excess > 0n ? excess : 0n;
}

export const MAX_PAYMENT_REFERENCE_LENGTH = 35;

export type PaymentReferenceInvalid = { code: 'reference_required' } | { code: 'reference_characters' } | { code: 'reference_too_long' };

export interface NormalizedPaymentReference {
  reference: string | undefined;
  /** The usual shape is 12 digits for UPI, 16 characters for a NEFT UTR and 6 digits for a cheque. Another shape only warns (RF-031). */
  unusual: boolean;
}

const usualShape: Record<PaymentMethod, RegExp | undefined> = { upi: /^\d{12}$/, neft: /^[A-Z0-9]{16}$/, cheque: /^\d{6}$/, cash: undefined };

/** RF-031: upper-case, no spaces, A-Z 0-9 - / only. Cash may have no reference. */
export function normalizePaymentReference(method: PaymentMethod, raw: string | undefined): Result<NormalizedPaymentReference, PaymentReferenceInvalid> {
  const reference = (raw ?? '').replaceAll(/\s/g, '').toUpperCase();
  if (reference === '') return method === 'cash' ? ok({ reference: undefined, unusual: false }) : err({ code: 'reference_required' });
  if (reference.length > MAX_PAYMENT_REFERENCE_LENGTH) return err({ code: 'reference_too_long' });
  if (!/^[A-Z0-9/-]+$/.test(reference)) return err({ code: 'reference_characters' });
  const shape = usualShape[method];
  return ok({ reference, unusual: shape !== undefined && !shape.test(reference) });
}

export interface ApprovalPoint {
  enabled: boolean;
  thresholdPaise: bigint | null;
  version: number | null;
}

export interface ApprovalEvaluation {
  required: boolean;
  reason: 'always' | 'threshold_met' | 'point_off' | 'below_threshold';
}

/** SA-022, SA-023, SA-032: does this amount need a person? A point without a threshold always does; at the threshold it does. */
export function evaluateApprovalPoint(point: ApprovalPoint, amountPaise: bigint): ApprovalEvaluation {
  if (!point.enabled) return { required: false, reason: 'point_off' };
  if (point.thresholdPaise === null) return { required: true, reason: 'always' };
  return amountPaise >= point.thresholdPaise ? { required: true, reason: 'threshold_met' } : { required: false, reason: 'below_threshold' };
}

export interface LateLine {
  /** Only a unit the customer has or had can be late: a reserved or released line never is. */
  status: 'reserved' | 'out' | 'returned' | 'released';
  rateBasis: RateBasis;
  ratePaise: bigint;
  lateFeeBp: number;
  endOn: string;
  /** The return date, or undefined while the unit is still out: then `today` counts. */
  returnedOn: string | undefined;
}

export interface LateEstimate {
  periods: number;
  amountPaise: bigint;
  rounded: boolean;
  until: string;
}

/** RF-013: whole late periods x rate x late_fee_bp / 10000, rounded half-up once. An estimate, never a ledger row. */
export function lateEstimate(line: LateLine, today: string): LateEstimate {
  const until = line.returnedOn ?? today;
  const periods = line.status === 'out' || line.status === 'returned' ? latePeriods(line.rateBasis, line.endOn, until) : 0;
  return { periods, ...lateFeeEstimate(periods, line.ratePaise, line.lateFeeBp), until };
}

export type ExtensionPreviewInvalid = { code: 'unsupported_basis' } | { code: 'invalid_dates' } | { code: 'too_many_periods' };

export interface ExtensionDelta {
  oldPeriods: number;
  newPeriods: number;
  deltaPaise: bigint;
}

/** RF-012: (new - old periods) x the rate stored on the line. Negative for a shorter rental. Monthly lines wait for recurring billing. */
export function extensionDelta(line: { rateBasis: RateBasis; ratePaise: bigint; startOn: string; endOn: string }, newEndOn: string): Result<ExtensionDelta, ExtensionPreviewInvalid> {
  if (line.rateBasis === 'monthly') return err({ code: 'unsupported_basis' });
  const before = billablePeriods(line.rateBasis, line.startOn, line.endOn);
  if (!before.ok) return before;
  const after = billablePeriods(line.rateBasis, line.startOn, newEndOn);
  if (!after.ok) return after;
  return ok({ oldPeriods: before.value, newPeriods: after.value, deltaPaise: BigInt(after.value - before.value) * line.ratePaise });
}
