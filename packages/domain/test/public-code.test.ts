import { describe, expect, it } from 'vitest';
import { CROCKFORD_ALPHABET, formatBusinessId, generatePublicCode, isPublicCode, parseBusinessId } from '../src/index.ts';
import type { RandomSource } from '../src/index.ts';

function seededSource(seed: number): { source: RandomSource; calls: number[] } {
  let state = seed >>> 0 || 1;
  const calls: number[] = [];
  const source: RandomSource = {
    bytes(length) {
      calls.push(length);
      const out = new Uint8Array(length);
      for (let index = 0; index < length; index += 1) {
        state ^= state << 13;
        state >>>= 0;
        state ^= state >>> 17;
        state ^= state << 5;
        state >>>= 0;
        out[index] = state & 255;
      }
      return out;
    },
  };
  return { source, calls };
}

describe('public_code', () => {
  it('CTT-011: 10,000 codes are 10 Crockford characters, unique, and drawn from the injected source', () => {
    expect(CROCKFORD_ALPHABET).toBe('0123456789ABCDEFGHJKMNPQRSTVWXYZ');
    const { source, calls } = seededSource(20261208);
    const serial = '7XK2M91';
    const businessId = 'GL-000123';
    const seen = new Set<string>();
    for (let index = 0; index < 10_000; index += 1) {
      const result = generatePublicCode(source);
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      expect(result.value).toMatch(/^[0-9A-HJKMNP-TV-Z]{10}$/);
      expect(result.value).not.toContain(serial);
      expect(result.value).not.toContain(businessId);
      seen.add(result.value);
    }
    expect(seen.size).toBe(10_000);
    expect(calls.length).toBeGreaterThanOrEqual(10_000);
  });

  it('CTT-011: the code is a pure function of the random bytes, with no bias towards any character', () => {
    const fixed: RandomSource = { bytes: (length) => Uint8Array.from({ length }, (_, index) => index * 3) };
    expect(generatePublicCode(fixed)).toEqual({ ok: true, value: '0369CFJNRV' });
    const counts = new Map<string, number>();
    for (let byte = 0; byte < 256; byte += 1) {
      const result = generatePublicCode({ bytes: (length) => new Uint8Array(length).fill(byte) });
      const first = result.ok ? result.value.charAt(0) : '?';
      counts.set(first, (counts.get(first) ?? 0) + 1);
    }
    expect(new Set(counts.values())).toEqual(new Set([8]));
  });

  it('CTT-011: a source that returns too few bytes yields an error, not a weak code', () => {
    const short: RandomSource = { bytes: () => new Uint8Array(3) };
    expect(generatePublicCode(short)).toEqual({ ok: false, error: { code: 'RANDOM_SOURCE_SHORT' } });
  });

  it('CAT-010: isPublicCode accepts only 10 characters of the alphabet', () => {
    expect(isPublicCode('7K3M9QX2PD')).toBe(true);
    expect(isPublicCode('7K3M9QX2P')).toBe(false);
    expect(isPublicCode('7K3M9QX2PI')).toBe(false);
    expect(isPublicCode('7k3m9qx2pd')).toBe(false);
  });
});

describe('business ID', () => {
  it('CAT-008: GL- plus the sequence zero-padded to at least 6 digits', () => {
    expect(formatBusinessId(123)).toEqual({ ok: true, value: 'GL-000123' });
    expect(formatBusinessId(1)).toEqual({ ok: true, value: 'GL-000001' });
    expect(formatBusinessId(1_234_567)).toEqual({ ok: true, value: 'GL-1234567' });
  });

  it('CAT-008: a sequence that is not a positive safe integer is rejected', () => {
    for (const bad of [0, -1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(formatBusinessId(bad).ok, String(bad)).toBe(false);
    }
  });

  it('CAT-028: lookup input in any case and with or without the dash parses to the same ID', () => {
    for (const input of ['GL-000123', 'gl-000123', 'GL000123', ' gl000123 ']) {
      expect(parseBusinessId(input), input).toEqual({ ok: true, value: 'GL-000123' });
    }
    expect(parseBusinessId('GL-12').ok).toBe(false);
    expect(parseBusinessId('XX-000123').ok).toBe(false);
  });
});
