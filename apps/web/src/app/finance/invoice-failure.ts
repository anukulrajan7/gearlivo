import type { Failure } from '../errors.ts';

const draftKeys: Readonly<Record<string, string>> = {
  'rf.money.noAnswer': 'rf.invoice.noAnswer',
  'rf.money.earlierAttempt': 'rf.invoice.earlierAttempt',
};

// The money copy speaks of recording an entry; a draft and its file get their own words.
export function invoiceFailureKey(failure: Failure): string {
  return draftKeys[failure.copyKey] ?? failure.copyKey;
}
