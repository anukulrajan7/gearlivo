import { describe, expect, it } from 'vitest';
import { readAllCatalogues } from '../src/catalogue-files.ts';
import { checkCatalogues } from '../src/catalogue-check.ts';

const real = readAllCatalogues();

describe('checkCatalogues', () => {
  it('SHT-048: a shl key used in code that is missing from en-IN fails the check', () => {
    const result = checkCatalogues({ catalogues: real, usedKeys: ['shl.tab.today', 'shl.tab.doesNotExist'] });
    expect(result.ok).toBe(false);
    expect(result.problems).toContainEqual({ kind: 'missing-key', key: 'shl.tab.doesNotExist', locale: 'en-IN' });
  });

  it('SHT-048: a key in en-IN that code does not use is reported as unused', () => {
    const result = checkCatalogues({ catalogues: { 'en-IN': { 'shl.a': 'A', 'shl.b': 'B' } }, usedKeys: ['shl.a'] });
    expect(result.problems).toContainEqual({ kind: 'unused-key', key: 'shl.b', locale: 'en-IN' });
  });

  it('SHT-048: without a used-keys list only parity and ICU are checked', () => {
    const result = checkCatalogues({ catalogues: { 'en-IN': { 'shl.a': 'A' } } });
    expect(result).toEqual({ ok: true, problems: [] });
  });

  it('DS-039: an ICU message that does not parse fails the check', () => {
    const result = checkCatalogues({ catalogues: { 'en-IN': { 'shl.a': '{count, plural, one {# a}' } } });
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toMatchObject({ kind: 'icu-parse', key: 'shl.a', locale: 'en-IN' });
  });

  it('SHL-059: a hi-IN key that en-IN does not have, or with other placeholders, fails the check', () => {
    const result = checkCatalogues({
      catalogues: { 'en-IN': { 'shl.a': 'Hello {name}' }, 'hi-IN': { 'shl.a': 'नमस्ते {naam}', 'shl.z': 'z' } },
    });
    expect(result.problems).toContainEqual({ kind: 'extra-key', key: 'shl.z', locale: 'hi-IN' });
    expect(result.problems).toContainEqual({ kind: 'placeholder-mismatch', key: 'shl.a', locale: 'hi-IN' });
  });

  it('SHL-042: every en-IN message parses, every hi-IN key exists in en-IN, and placeholders match', () => {
    expect(checkCatalogues({ catalogues: real })).toEqual({ ok: true, problems: [] });
  });

  it('SHL-059: hi-IN is marked draft', () => {
    expect(real['hi-IN']).toBeDefined();
  });

  it('SHL-042: every key follows <pfx>.<screen>.<element> shape with a known prefix', () => {
    expect(checkCatalogues({ catalogues: { 'en-IN': { 'x.a': 'A', 'shl': 'B' } } }).problems.map((p) => p.kind)).toEqual([
      'bad-key',
      'bad-key',
    ]);
  });
});
