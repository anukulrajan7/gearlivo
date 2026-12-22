import { daysBetween } from './org-date.ts';
import { err, ok } from './result.ts';
import type { Result } from './result.ts';

// Ledger posting rules (RF-017, RF-018, RF-028, Appendix B). Pure: the api module inserts what these functions approve.

export const LEDGER_ENTRY_TYPES = ['deposit_held', 'deposit_released', 'deposit_adjusted', 'charge_posted', 'payment_recorded', 'reversal'] as const;
export type LedgerEntryType = (typeof LEDGER_ENTRY_TYPES)[number];

export const CHARGE_KINDS = ['rent', 'extension', 'late_fee', 'damage', 'missing_accessory', 'service', 'tax'] as const;
export type ChargeKind = (typeof CHARGE_KINDS)[number];

export const PAYMENT_METHODS = ['upi', 'neft', 'cash', 'cheque'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const MAX_LEDGER_AMOUNT_PAISE = BigInt(Number.MAX_SAFE_INTEGER);

export type LedgerActor = { type: 'user'; id: string } | { type: 'system' };

export interface NewLedgerEntry {
  type: LedgerEntryType;
  amountPaise: bigint;
  customerId: string;
  rentalId?: string;
  rentalLineId?: string;
  chargeId?: string;
  chargeKind?: ChargeKind;
  effectiveFrom?: string;
  paymentMethod?: PaymentMethod;
  paymentReference?: string;
  reversesEntryId?: string;
  reasonCode?: string;
  /** RF-030: the org date the money was received. Payments only. */
  receivedOn?: string;
  note?: string;
  /** RF-032: the earlier entry with the same reference that the caller acknowledged. Payments only. */
  duplicateOfEntryId?: string;
  actor: LedgerActor;
  commandId: string;
}

export type LedgerViolation =
  | 'amount_not_positive'
  | 'amount_too_large'
  | 'reversal_needs_target'
  | 'reversal_needs_reason'
  | 'only_reversal_has_target'
  | 'charge_needs_kind'
  | 'charge_needs_rental'
  | 'charge_needs_effective_from'
  | 'charge_needs_charge_id'
  | 'only_charge_has_kind'
  | 'payment_needs_method'
  | 'deposit_needs_line'
  | 'user_needs_actor_id';

/** RF-017: amount is greater than zero and the entry type decides the sign; a correction is a reversal that names the entry it reverses. */
export function validateLedgerEntry(entry: NewLedgerEntry): Result<NewLedgerEntry, LedgerViolation[]> {
  const violations: LedgerViolation[] = [];
  if (entry.amountPaise <= 0n) violations.push('amount_not_positive');
  if (entry.amountPaise > MAX_LEDGER_AMOUNT_PAISE) violations.push('amount_too_large');
  const isReversal = entry.type === 'reversal';
  if (isReversal && entry.reversesEntryId === undefined) violations.push('reversal_needs_target');
  if (isReversal && (entry.reasonCode === undefined || entry.reasonCode.trim() === '')) violations.push('reversal_needs_reason');
  if (!isReversal && entry.reversesEntryId !== undefined) violations.push('only_reversal_has_target');
  const isCharge = entry.type === 'charge_posted';
  if (isCharge && entry.chargeKind === undefined) violations.push('charge_needs_kind');
  if (!isCharge && entry.chargeKind !== undefined) violations.push('only_charge_has_kind');
  if (isCharge && entry.rentalId === undefined) violations.push('charge_needs_rental');
  if (isCharge && entry.effectiveFrom === undefined) violations.push('charge_needs_effective_from');
  if (isCharge && entry.chargeId === undefined) violations.push('charge_needs_charge_id');
  if (entry.type === 'payment_recorded' && entry.paymentMethod === undefined) violations.push('payment_needs_method');
  const isDeposit = entry.type === 'deposit_held' || entry.type === 'deposit_released' || entry.type === 'deposit_adjusted';
  if (isDeposit && (entry.rentalId === undefined || entry.rentalLineId === undefined)) violations.push('deposit_needs_line');
  if (entry.actor.type === 'user' && entry.actor.id === '') violations.push('user_needs_actor_id');
  return violations.length === 0 ? ok(entry) : err(violations);
}

export interface PostedEntry {
  id: string;
  type: LedgerEntryType;
  amountPaise: bigint;
  customerId: string;
  rentalId?: string | undefined;
  rentalLineId?: string | undefined;
  chargeId?: string | undefined;
  reversesEntryId?: string | undefined;
}

export type ReversalRefusal = { code: 'cannot_reverse_a_reversal' } | { code: 'already_reversed'; reversedBy: string };

/** RF-028: one full reversal, linked to the original, same customer and rental. The caller passes the reversal that already exists for the entry, if any. */
export function planReversal(
  original: PostedEntry,
  existingReversalId: string | undefined,
  reasonCode: string,
  actor: LedgerActor,
  commandId: string,
): Result<NewLedgerEntry, ReversalRefusal> {
  if (original.type === 'reversal') return err({ code: 'cannot_reverse_a_reversal' });
  if (existingReversalId !== undefined) return err({ code: 'already_reversed', reversedBy: existingReversalId });
  return ok({
    type: 'reversal',
    amountPaise: original.amountPaise,
    customerId: original.customerId,
    ...(original.rentalId === undefined ? {} : { rentalId: original.rentalId }),
    ...(original.rentalLineId === undefined ? {} : { rentalLineId: original.rentalLineId }),
    ...(original.chargeId === undefined ? {} : { chargeId: original.chargeId }),
    reversesEntryId: original.id,
    reasonCode,
    actor,
    commandId,
  });
}

/** Appendix B: net = charges - payments - charge reversals + payment reversals. Deposit entries never count. */
export function ledgerNet(entries: readonly PostedEntry[]): bigint {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  let net = 0n;
  for (const entry of entries) {
    if (entry.type === 'charge_posted') net += entry.amountPaise;
    else if (entry.type === 'payment_recorded') net -= entry.amountPaise;
    else if (entry.type === 'reversal') {
      const target = entry.reversesEntryId === undefined ? undefined : byId.get(entry.reversesEntryId);
      if (target?.type === 'charge_posted') net -= entry.amountPaise;
      else if (target?.type === 'payment_recorded') net += entry.amountPaise;
    }
  }
  return net;
}

export interface RentLine {
  lineId: string;
  rentalId: string;
  customerId: string;
  status: 'reserved' | 'out' | 'returned' | 'released';
  startOn: string;
  ratePaise: bigint | null;
  billablePeriods: number | null;
  rateBasis: 'daily' | 'weekly' | 'monthly' | null;
}

export interface RentDue {
  lineId: string;
  rentalId: string;
  customerId: string;
  amountPaise: bigint;
  effectiveFrom: string;
}

/**
 * RF-018, RF-056: rent is owed from the line's start date. A line is due once its start date is today or earlier (org date), it has a price snapshot,
 * is not released, has no rent charge yet, and is not monthly (monthly periods wait for recurring-billing-and-swaps).
 */
export function rentDueOn(lines: readonly RentLine[], today: string, alreadyBilledLineIds: ReadonlySet<string>): RentDue[] {
  const due: RentDue[] = [];
  for (const line of lines) {
    if (line.status === 'released' || alreadyBilledLineIds.has(line.lineId)) continue;
    if (line.rateBasis === null || line.rateBasis === 'monthly' || line.ratePaise === null || line.billablePeriods === null) continue;
    if (daysBetween(line.startOn, today) < 0) continue;
    due.push({ lineId: line.lineId, rentalId: line.rentalId, customerId: line.customerId, amountPaise: line.ratePaise * BigInt(line.billablePeriods), effectiveFrom: line.startOn });
  }
  return due;
}
