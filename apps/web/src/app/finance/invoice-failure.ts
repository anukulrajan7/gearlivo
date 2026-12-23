import type { Failure } from '../errors.ts';
import { lateReasonKey } from './late-answer.ts';

const draftKeys: Readonly<Record<string, string>> = {
  'rf.money.noAnswer': 'rf.invoice.noAnswer',
  'rf.money.earlierAttempt': 'rf.invoice.earlierAttempt',
};

// The money copy speaks of recording an entry; a draft and its file get their own words.
export function invoiceFailureKey(failure: Failure): string {
  return draftKeys[failure.copyKey] ?? failure.copyKey;
}

// With the dialog closed there is nothing to close.
export function lateInvoiceReasonKey(failure: Failure): string {
  if (failure.copyKey === 'rf.money.earlierAttempt') return 'rf.invoice.late.earlierAttempt';
  return lateReasonKey({ ...failure, copyKey: invoiceFailureKey(failure) });
}
