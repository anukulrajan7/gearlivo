import { parse } from '@formatjs/icu-messageformat-parser';
import { IntlMessageFormat } from 'intl-messageformat';
import { describe, expect, it } from 'vitest';
import { placeholdersOf } from '../src/catalogue-check.ts';
import { readCatalogue } from '../src/catalogue-files.ts';
import { PREFIXES } from '../src/locales.ts';
import { pseudoLocalise } from '../src/pseudo.ts';

function visibleLength(text: string): number {
  return text.replaceAll('\u200b', '').length;
}

const english = Object.assign({}, ...PREFIXES.map((prefix) => readCatalogue('en-IN', prefix))) as Record<string, string>;

describe('pseudoLocalise', () => {
  it('DST-052: every en-XA message is at least 40% longer than the English one', () => {
    const tooShort = Object.entries(english).filter(([, text]) => visibleLength(pseudoLocalise(text)) < text.length * 1.4);
    expect(tooShort).toEqual([]);
  });

  it('DST-052: the whole catalogue grows by at least 40%', () => {
    const before = Object.values(english).reduce((sum, text) => sum + text.length, 0);
    const after = Object.values(english).reduce((sum, text) => sum + visibleLength(pseudoLocalise(text)), 0);
    expect(after / before).toBeGreaterThanOrEqual(1.4);
  });

  it('DST-052: output is wrapped in [ ] and uses accented letters', () => {
    const out = pseudoLocalise('Save');
    expect(out.startsWith('[')).toBe(true);
    expect(out.endsWith(']')).toBe(true);
    expect(out).not.toContain('Save');
    expect(out).toMatch(/[ŝàéîõü]/i);
  });

  it('DST-052: placeholders and plural structure survive, and every output still parses and formats', () => {
    for (const [key, text] of Object.entries(english)) {
      const out = pseudoLocalise(text);
      expect(() => parse(out), key).not.toThrow();
      expect(placeholdersOf(out), key).toEqual(placeholdersOf(text));
    }
    const out = pseudoLocalise('{count, plural, one {# change waiting} other {# changes waiting}}');
    const formatted = new IntlMessageFormat(out, 'en').format({ count: 3 });
    expect(String(formatted)).toContain('3');
  });

  it('DST-052: a message that is only a placeholder still grows 40%', () => {
    const out = pseudoLocalise('{name}');
    expect(visibleLength(out)).toBeGreaterThanOrEqual(6 * 1.4);
    expect(out).toContain('{name}');
  });

  it('DST-052: apostrophes in English text do not break ICU parsing', () => {
    expect(() => parse(pseudoLocalise("That code isn't right."))).not.toThrow();
  });

  it('DST-053: the padding can wrap, so a long message breaks across lines like real text', () => {
    const longestRun = Object.values(english)
      .flatMap((text) => pseudoLocalise(text).match(/~+/g) ?? [])
      .reduce((max, run) => Math.max(max, run.length), 0);
    expect(longestRun).toBeLessThanOrEqual(12);
  });
});
