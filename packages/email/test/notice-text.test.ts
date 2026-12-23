import { cleanNoticeText } from '@gearlivo/domain';
import { describe, expect, it } from 'vitest';
import { fieldKinds } from '../src/fields.ts';

describe('NTF-004: cleaned names are accepted by the templates', () => {
  it('NTF-004: whatever one code point a name holds, the cleaned name passes the name field or there is none', () => {
    const refused: string[] = [];
    for (let point = 0; point <= 0x10ffff; point += 1) {
      for (const value of [String.fromCodePoint(point), `a${String.fromCodePoint(point).repeat(2)}`]) {
        const cleaned = cleanNoticeText(value, 200);
        if (cleaned !== undefined && !fieldKinds.name.safeParse(cleaned).success) refused.push(point.toString(16));
      }
    }
    expect(refused.slice(0, 10)).toEqual([]);
  });
});
