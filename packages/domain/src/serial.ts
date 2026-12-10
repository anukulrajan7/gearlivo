import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';

export interface NormalizedSerial {
  readonly entered: string;
  readonly key: string;
}

export interface SerialInvalid {
  readonly code: 'VALIDATION_FAILED';
  readonly field: 'serial';
}

const SPACE_OR_DASH = /[\s\p{Pd}−]/gu;

// CAT-009: NFKC, uppercase, whitespace and dashes removed, 3 to 64 characters.
export function normalizeSerial(input: string): Ok<NormalizedSerial> | Err<SerialInvalid> {
  const entered = input.trim();
  const key = entered.normalize('NFKC').toUpperCase().replace(SPACE_OR_DASH, '');
  const length = Array.from(key).length;
  if (length < 3 || length > 64) return err({ code: 'VALIDATION_FAILED', field: 'serial' });
  return ok({ entered, key });
}
