import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';
import type { RandomSource } from './ports.ts';

export const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const PUBLIC_CODE_LENGTH = 10;

const PUBLIC_CODE_PATTERN = /^[0-9A-HJKMNP-TV-Z]{10}$/;

export interface RandomSourceShort {
  readonly code: 'RANDOM_SOURCE_SHORT';
}

// CAT-010. 256 is a multiple of 32, so taking the low 5 bits of each byte has no modulo bias.
export function generatePublicCode(random: RandomSource): Ok<string> | Err<RandomSourceShort> {
  const bytes = random.bytes(PUBLIC_CODE_LENGTH);
  if (bytes.length < PUBLIC_CODE_LENGTH) return err({ code: 'RANDOM_SOURCE_SHORT' });
  let code = '';
  for (let index = 0; index < PUBLIC_CODE_LENGTH; index += 1) {
    code += CROCKFORD_ALPHABET.charAt((bytes[index] ?? 0) & 31);
  }
  return ok(code);
}

export function isPublicCode(value: string): boolean {
  return PUBLIC_CODE_PATTERN.test(value);
}
