import type { Failure } from '../errors.ts';

export type EntryType = 'payment' | 'charge' | 'reversal';

export type Notice = string | { readonly key: string; readonly values?: Readonly<Record<string, string>>; readonly reasonKey?: string };

/** One message per entry type, so the answer about one entry does not replace the answer about another. */
export type Notices = Partial<Record<EntryType, readonly Notice[]>>;

// Copy written for an open form names things the page does not have.
const lateKeys: Readonly<Record<string, string>> = {
  'rf.error.overpayment': 'rf.money.late.overpayment',
  'rf.error.chargeLinkRequired': 'rf.money.late.linkRequired',
  'rf.money.earlierAttempt': 'rf.money.late.earlierAttempt',
  'cmd.error.validationFailed': 'rf.money.late.invalid',
  'common.form.error.invalid': 'rf.money.late.invalid',
  'cmd.disabled.needsConnection': 'rf.money.late.offline',
};

export function lateReasonKey(failure: Failure): string {
  return lateKeys[failure.copyKey] ?? failure.copyKey;
}

export function refusedEntry(type: 'payment' | 'charge', amount: string, failure: Failure): Notice {
  return { key: 'rf.money.late.notRecorded', values: { type, amount }, reasonKey: lateReasonKey(failure) };
}
