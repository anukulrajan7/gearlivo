import { describe, expect, it } from 'vitest';
import { normalizeSerial } from '../src/index.ts';

describe('serial normalisation', () => {
  it('CTT-009: spaces, case, full width and en dash all give AB1234; "AB" fails the 3-character rule', () => {
    for (const input of ['ab-12 34', ' AB1234 ', 'ａｂ１２３４', 'AB–1234']) {
      const result = normalizeSerial(input);
      expect(result.ok && result.value.key, input).toBe('AB1234');
    }
    expect(normalizeSerial('AB')).toEqual({ ok: false, error: { code: 'VALIDATION_FAILED', field: 'serial' } });
  });

  it('CAT-009: the serial is stored as entered (trimmed) next to the normalised key', () => {
    const result = normalizeSerial('  7xk 2m91 ');
    expect(result).toEqual({ ok: true, value: { entered: '7xk 2m91', key: '7XK2M91' } });
  });

  it('CTT-010: the spec examples collapse to one key', () => {
    const keys = ['7XK-2M91', '7xk 2m91', '7XK2M91', ' 7xk2m91 '].map((input) => {
      const result = normalizeSerial(input);
      return result.ok ? result.value.key : 'invalid';
    });
    expect(new Set(keys)).toEqual(new Set(['7XK2M91']));
  });

  it('CAT-009: the key is 3 to 64 characters after normalisation', () => {
    expect(normalizeSerial('a b').ok).toBe(false);
    expect(normalizeSerial('abc').ok).toBe(true);
    expect(normalizeSerial('a'.repeat(64)).ok).toBe(true);
    expect(normalizeSerial('a'.repeat(65)).ok).toBe(false);
    expect(normalizeSerial('- - -').ok).toBe(false);
  });
});
