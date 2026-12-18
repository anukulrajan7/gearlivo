import { describe, expect, it } from 'vitest';
import {
  GST_STATES,
  OTP_MAX_WRONG,
  PROPOSAL_TTL_MS,
  contactVersionStatus,
  generateOtp,
  hashOtp,
  legalNameKey,
  normalizeGstin,
  normalizePhone,
  otpMatches,
  resolveGstState,
} from '../src/index.ts';

describe('CUR-002 GSTIN', () => {
  it('CUR-002: a lowercase 15-character value is stored uppercased; 14 characters or a symbol fail', () => {
    const good = normalizeGstin(' 29abcde1234f1z5 ');
    expect(good.ok && good.value).toBe('29ABCDE1234F1Z5');
    expect(normalizeGstin('29ABCDE1234F1Z').ok).toBe(false);
    expect(normalizeGstin('29ABCDE1234F1Z-').ok).toBe(false);
  });
});

describe('CUR-003 legal name key', () => {
  it('CUR-003: case, spacing and punctuation are ignored', () => {
    expect(legalNameKey('Acme Infra Pvt Ltd')).toBe(legalNameKey('ACME infra pvt. ltd.'));
    expect(legalNameKey('Acme Infra Pvt Ltd')).not.toBe(legalNameKey('Acme Infra Pvt Ltd 2'));
  });
});

describe('CUR-048 state table', () => {
  it('CUR-048: a table code or name resolves to the code; free text does not', () => {
    expect(resolveGstState('36')).toBe('36');
    expect(resolveGstState(' telangana ')).toBe('36');
    expect(resolveGstState('Hyderabad')).toBeUndefined();
    expect(resolveGstState('')).toBeUndefined();
  });

  it('CUR-048: the table holds 38 entries; this count is a placeholder until the payments-and-tax-invoices reference table (PTI-OQ-22) replaces it', () => {
    expect(GST_STATES).toHaveLength(38);
    expect(new Set(GST_STATES.map((state) => state.code)).size).toBe(GST_STATES.length);
  });
});

describe('phone', () => {
  it('CUR-001: spaces and dashes are removed; letters and short numbers fail', () => {
    const good = normalizePhone('+91 98765-43210');
    expect(good.ok && good.value).toBe('+919876543210');
    expect(normalizePhone('98x').ok).toBe(false);
    expect(normalizePhone('12345').ok).toBe(false);
  });
});

describe('CUR-016 / CUR-017 code', () => {
  it('CUR-017: a code has 6 digits, only its salted hash is compared, and a wrong code does not match', () => {
    const code = generateOtp({ bytes: (n) => Uint8Array.from({ length: n }, () => 7) });
    expect(code).toMatch(/^\d{6}$/);
    const hash = hashOtp('salt', code);
    expect(hash).not.toContain(code);
    expect(otpMatches('salt', code, hash)).toBe(true);
    expect(otpMatches('salt', '000000' === code ? '000001' : '000000', hash)).toBe(false);
    expect(otpMatches('other', code, hash)).toBe(false);
    expect(OTP_MAX_WRONG).toBe(5);
  });

  it('CUR-017: a version with no verified event is pending, then expired after 24 hours', () => {
    const t0 = new Date('2026-12-10T12:00:00Z');
    expect(contactVersionStatus(['proposed'], t0, new Date(t0.getTime() + 1000))).toBe('pending_verification');
    expect(contactVersionStatus(['proposed'], t0, new Date(t0.getTime() + PROPOSAL_TTL_MS))).toBe('expired');
    expect(contactVersionStatus(['proposed', 'verified'], t0, new Date(t0.getTime() + PROPOSAL_TTL_MS * 5))).toBe('active');
    expect(contactVersionStatus(['proposed', 'verified', 'superseded'], t0, t0)).toBe('superseded');
    expect(contactVersionStatus(['proposed', 'cancelled'], t0, t0)).toBe('cancelled');
  });
});
