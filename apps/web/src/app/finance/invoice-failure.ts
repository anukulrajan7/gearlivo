import type { Failure } from '../errors.ts';
import { lateReasonKey } from './late-answer.ts';

const draftKeys: Readonly<Record<string, string>> = {
  'rf.money.noAnswer': 'rf.invoice.noAnswer',
  'rf.money.earlierAttempt': 'rf.invoice.earlierAttempt',
  'rf.money.refusedRepeat': 'rf.invoice.refusedRepeat',
};

const pdfKeys: Readonly<Record<string, string>> = {
  'rf.money.noAnswer': 'rf.invoice.pdfNoAnswer',
  'rf.money.earlierAttempt': 'rf.invoice.pdfEarlierAttempt',
  'rf.money.refusedRepeat': 'rf.invoice.pdfRefusedRepeat',
};

export function pdfFailureKey(failure: Failure): string {
  return pdfKeys[failure.copyKey] ?? failure.copyKey;
}

// The money copy speaks of recording an entry; a draft and its file get their own words.
export function invoiceFailureKey(failure: Failure): string {
  return draftKeys[failure.copyKey] ?? failure.copyKey;
}

// With the dialog closed there is nothing to close or pick.
export function lateInvoiceReasonKey(failure: Failure): string {
  if (failure.copyKey === 'rf.error.invoiceEmpty') return 'rf.invoice.late.empty';
  return lateReasonKey({ ...failure, copyKey: invoiceFailureKey(failure) });
}
