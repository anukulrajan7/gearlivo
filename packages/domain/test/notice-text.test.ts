import { describe, expect, it } from 'vitest';
import { cleanNoticeText } from '../src/index.ts';

describe('NTF-004: a stored name is made safe for a notice', () => {
  it('NTF-004: keeps an ordinary name, in Latin or Indic script', () => {
    expect(cleanNoticeText('Acme Infra Pvt. Ltd', 200)).toBe('Acme Infra Pvt. Ltd');
    expect(cleanNoticeText('मीरा एंटरप्राइजेज', 200)).toBe('मीरा एंटरप्राइजेज');
  });

  it('NTF-004: keeps ZWJ and ZWNJ, which Indic names need', () => {
    const name = 'क्\u200dष क्\u200cष';
    expect(cleanNoticeText(name, 200)).toBe(name);
  });

  it.each([
    ['line breaks and tabs', 'Ac\r\nm\te'],
    ['NUL and C1 controls', 'Ac\u0000m\u0085e'],
    ['line and paragraph separators', 'Ac\u2028m\u2029e'],
    ['bidi controls', '\u202eAc\u2066m\u200fe\u061c'],
    ['lone surrogates', 'Ac\ud800m\udc00e'],
  ])('NTF-004: removes %s', (_what, value) => {
    expect(cleanNoticeText(value, 200)).toBe('Acme');
  });

  it('NTF-004: two lone surrogates do not join into a new character once what is between them is removed', () => {
    expect(cleanNoticeText('A\ud83d\u0000\ude00B', 200)).toBe('AB');
  });

  it('NTF-004: shortens by code points, so a pair is never cut in half', () => {
    expect(cleanNoticeText('ab😀cd', 3)).toBe('ab😀');
    expect(cleanNoticeText('😀'.repeat(201), 200)).toBe('😀'.repeat(200));
  });

  it('NTF-004: trims the ends, also where the cut leaves a space', () => {
    expect(cleanNoticeText('  Acme Infra  ', 5)).toBe('Acme');
  });

  it.each(['', '   ', '\u0000\u202e\r\n', '\u200d\u200c', '\u2800\u2800', '\u00ad\u200b'])('NTF-004: nothing visible left gives undefined, not an invented value (%j)', (value) => {
    expect(cleanNoticeText(value, 200)).toBeUndefined();
  });

  it('NTF-004: is undefined when only invisible characters survive the cut', () => {
    expect(cleanNoticeText('\u200b\u200bAcme', 2)).toBeUndefined();
  });
});
