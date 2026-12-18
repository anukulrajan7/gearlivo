import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';
import type { RandomSource } from './ports.ts';
import { sha256Hex } from './sha256.ts';

export const OTP_TTL_MS = 10 * 60_000;
export const PROPOSAL_TTL_MS = 24 * 3_600_000;
export const OTP_MAX_WRONG = 5;
export const OTP_MAX_RESENDS = 3;

// CUR-003: case, spacing and punctuation ignored.
export function legalNameKey(name: string): string {
  return name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

const GSTIN_PATTERN = /^[0-9A-Z]{15}$/;

// CUR-002: stored uppercased after a 15-character format check. No lookup, no tax.
export function normalizeGstin(input: string): Ok<string> | Err<'cur.field.gstinInvalid'> {
  const value = input.trim().toUpperCase();
  return GSTIN_PATTERN.test(value) ? ok(value) : err('cur.field.gstinInvalid');
}

export function gstinStateCode(gstin: string): string {
  return gstin.slice(0, 2);
}

const PHONE_PATTERN = /^\+?[0-9]{7,15}$/;

export function normalizePhone(input: string): Ok<string> | Err<'VALIDATION_FAILED'> {
  const value = input.replace(/[\s()-]/g, '');
  return PHONE_PATTERN.test(value) ? ok(value) : err('VALIDATION_FAILED');
}

export function isPin(value: string): boolean {
  return /^[0-9]{6}$/.test(value);
}

// CUR-048: the GST state and union-territory codes. The reference table is owned by payments-and-tax-invoices (PTI-OQ-22); this list is the stand-in until it ships.
export const GST_STATES: readonly { readonly code: string; readonly name: string }[] = [
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' },
  { code: '97', name: 'Other Territory' },
  { code: '99', name: 'Centre Jurisdiction' },
];

// Accepts a table code or a table name; anything else is not a state. Returns the table code.
export function resolveGstState(input: string): string | undefined {
  const value = input.trim();
  const byCode = GST_STATES.find((state) => state.code === value);
  if (byCode) return byCode.code;
  const lower = value.toLowerCase();
  return GST_STATES.find((state) => state.name.toLowerCase() === lower)?.code;
}

export type ContactVersionStatus = 'pending_verification' | 'active' | 'superseded' | 'cancelled' | 'expired' | 'erased';

// CUR-013: a version's status is derived from its appended events.
export function contactVersionStatus(kinds: readonly string[], proposedAt: Date, now: Date): ContactVersionStatus {
  const has = (kind: string): boolean => kinds.includes(kind);
  if (has('erased')) return 'erased';
  if (has('superseded')) return 'superseded';
  if (has('cancelled')) return 'cancelled';
  if (has('expired')) return 'expired';
  if (has('verified')) return 'active';
  return now.getTime() - proposedAt.getTime() >= PROPOSAL_TTL_MS ? 'expired' : 'pending_verification';
}

// CUR-016: a 6-digit code from a uniformly random source (rejection sampling, no modulo bias).
export function generateOtp(random: RandomSource): string {
  const limit = 4_294_000_000 - (4_294_000_000 % 1_000_000);
  for (;;) {
    const bytes = random.bytes(4);
    const value = ((bytes[0] ?? 0) * 16_777_216 + (bytes[1] ?? 0) * 65_536 + (bytes[2] ?? 0) * 256 + (bytes[3] ?? 0)) >>> 0;
    if (value < limit) return String(value % 1_000_000).padStart(6, '0');
  }
}

export function otpSalt(random: RandomSource): string {
  return Array.from(random.bytes(16), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// CUR-016: only the salted hash of a code is stored.
export function hashOtp(salt: string, code: string): string {
  return sha256Hex(`${salt}:${code}`);
}

export function otpMatches(salt: string, code: string, expectedHash: string): boolean {
  const actual = hashOtp(salt, code);
  if (actual.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i += 1) diff |= actual.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  return diff === 0;
}
