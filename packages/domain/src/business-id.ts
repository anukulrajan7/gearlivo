import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';

export interface BusinessIdInvalid {
  readonly code: 'VALIDATION_FAILED';
  readonly field: 'business_id';
}

const BUSINESS_ID_PATTERN = /^GL-?(\d{6,})$/;

// CAT-008: GL- plus the per-organization sequence, zero-padded to at least 6 digits.
export function formatBusinessId(sequence: number): Ok<string> | Err<BusinessIdInvalid> {
  if (!Number.isSafeInteger(sequence) || sequence < 1) return err({ code: 'VALIDATION_FAILED', field: 'business_id' });
  return ok(`GL-${String(sequence).padStart(6, '0')}`);
}

// CAT-028: scan and search input may be lowercase and may omit the dash.
export function parseBusinessId(input: string): Ok<string> | Err<BusinessIdInvalid> {
  const match = BUSINESS_ID_PATTERN.exec(input.trim().toUpperCase());
  const digits = match?.[1];
  if (digits === undefined) return err({ code: 'VALIDATION_FAILED', field: 'business_id' });
  return ok(`GL-${digits}`);
}
