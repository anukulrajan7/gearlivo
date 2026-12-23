import type { Failure } from '../errors.ts';
import { failureOfMoney } from '../use-money-action.ts';
import type { MoneyOutcome } from '../use-money-action.ts';

export type EntryType = 'payment' | 'charge' | 'reversal';

export type Notice = string | { readonly key: string; readonly values?: Readonly<Record<string, string>>; readonly reasonKey?: string };

/** One message per payment, charge and reversed entry, so the answer about one does not replace the answer about another. */
export type NoticeSlot = Exclude<EntryType, 'reversal'> | `reversal:${string}`;

export type Notices = Partial<Record<NoticeSlot, readonly Notice[]>>;

// Copy written for an open form names things the page does not have.
const lateKeys: Readonly<Record<string, string>> = {
  'rf.error.overpayment': 'rf.money.late.overpayment',
  'rf.error.chargeLinkRequired': 'rf.money.late.linkRequired',
  'cmd.error.validationFailed': 'rf.money.late.invalid',
  'common.form.error.invalid': 'rf.money.late.invalid',
  'cmd.disabled.needsConnection': 'rf.money.late.offline',
};

export function lateReasonKey(failure: Failure): string {
  return lateKeys[failure.copyKey] ?? failure.copyKey;
}

/** The server refused a changed entry because an earlier send under the same id was carried out, so nothing may say "not recorded" (CMD-010). */
export function mayBeRecorded(failure: Failure): boolean {
  return failure.copyKey === 'rf.money.earlierAttempt';
}

/** `elsewhere` names the rental or account the entry was for, when it is not the one on the page. */
export function refusedEntry(type: EntryType, amount: string, failure: Failure, elsewhere?: string): Notice {
  if (mayBeRecorded(failure)) return { key: 'rf.money.late.mayBeRecorded', values: { type } };
  const reasonKey = lateReasonKey(failure);
  if (elsewhere !== undefined) return { key: 'rf.money.late.notRecordedOn', values: { type, amount, rental: elsewhere }, reasonKey };
  return { key: 'rf.money.late.notRecorded', values: { type, amount }, reasonKey };
}

/** What the page says when a reversal's form was closed before the answer came. Each line names its amount, because several can stand together. */
export function lateReversal(amount: string, outcome: MoneyOutcome): Notice {
  const line = (key: string): Notice => ({ key, values: { amount } });
  if (outcome.kind === 'committed') return line('rf.money.late.reversed');
  const refusal = outcome.kind === 'rejected' ? failureOfMoney(outcome) : undefined;
  // Anything but a refusal leaves it open whether an earlier send was carried out.
  if (refusal === undefined) return line('rf.money.late.reversalNoAnswer');
  return mayBeRecorded(refusal) ? line('rf.money.late.reversalMayBeRecorded') : refusedEntry('reversal', amount, refusal);
}
