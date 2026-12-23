import { orgNoticeTypes } from '@gearlivo/contracts';
import { describe, expect, it } from 'vitest';
import { fieldKinds, fieldSchemaOf, noticeFields, secretFieldsOf } from '../src/fields.ts';
import { noticeTemplates } from '../src/templates.ts';
import { sampleFields } from './helpers.ts';

const placeholders = (text: string): string[] => [...text.matchAll(/\{(\w+)[,}]/g)].map((match) => match[1] ?? '');

describe('NTF-004 / NTT-004: typed fields', () => {
  it.each(orgNoticeTypes)('every placeholder of %s is a typed field or a sender value, and no field is unused', (type) => {
    const { subject, body } = noticeTemplates[type]['en-IN'];
    const used = new Set(placeholders(`${subject} ${body ?? ''}`).filter((name) => name !== 'org' && name !== 'replyTo'));
    // member_invite has no body copy and every other template uses all its fields.
    expect([...used].sort()).toEqual(Object.keys(noticeFields[type]).sort());
  });

  it('has no free-text kind', () => {
    expect(Object.keys(fieldKinds).sort()).toEqual(
      ['code', 'count', 'date', 'instant', 'link', 'minutes', 'model', 'name', 'purposeCode', 'reference', 'serial4', 'statusLabelCode'].sort(),
    );
  });

  it.each(orgNoticeTypes)('%s refuses a payload carrying an observation note', (type) => {
    expect(fieldSchemaOf(type).safeParse(sampleFields[type]).success).toBe(true);
    expect(fieldSchemaOf(type).safeParse({ ...sampleFields[type], observationNote: 'screen cracked' }).success).toBe(false);
  });

  it.each(['a\nb', 'a\r\nBcc: x@evil.example', 'a\u2028b', 'a\u202eb', 'a\u0000b', '   ', ''])('names and models refuse %j', (value) => {
    expect(fieldKinds.name.safeParse(value).success).toBe(false);
    expect(fieldKinds.model.safeParse(value).success).toBe(false);
  });

  it('NTF-014: serial4 accepts at most four characters', () => {
    expect(fieldKinds.serial4.safeParse('7F3K').success).toBe(true);
    expect(fieldKinds.serial4.safeParse('SN7F3K').success).toBe(false);
    expect(fieldKinds.serial4.safeParse('7 3').success).toBe(false);
  });

  it.each(['https://app.example/l/x', 'http://localhost:5173/l/x'])('NTF-020: allows the link %s', (link) => {
    expect(fieldKinds.link.safeParse(link).success).toBe(true);
  });

  it.each(['http://app.example/l/x', 'javascript:alert(1)', 'data:text/html,x', 'https:app.example', 'https://user:pw@app.example/', 'https://app.example/a b', 'http://localhost.evil.example/', '/l/x'])(
    'NTF-020: refuses the link %s',
    (link) => {
      expect(fieldKinds.link.safeParse(link).success).toBe(false);
    },
  );

  it('NTF-020: marks codes and link URLs as secret, and nothing else', () => {
    expect(Object.fromEntries(orgNoticeTypes.map((type) => [type, secretFieldsOf(type)]).filter(([, names]) => names?.length))).toEqual({
      otp: ['code'],
      link_issued: ['link'],
    });
  });
});
