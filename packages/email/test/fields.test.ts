import { customerCreateSchema, handoverAcknowledgeLinkSchema, modelCreateSchema, orgNoticeTypes, recipientCreateSchema } from '@gearlivo/contracts';
import { describe, expect, it } from 'vitest';
import { fieldKinds, fieldSchemaOf, noticeFields, noticeSenderSchema, secretFieldsOf } from '../src/fields.ts';
import { noticeTemplates } from '../src/templates.ts';
import { sampleFields, sender } from './helpers.ts';

const placeholders = (text: string): string[] => [...text.matchAll(/\{(\w+)[,}]/g)].map((match) => match[1] ?? '');

describe('NTF-004 / NTT-004: typed fields', () => {
  it.each(orgNoticeTypes)('every placeholder of %s is a typed field or a sender value, and no field is unused', (type) => {
    const { subject, body } = noticeTemplates[type]['en-IN'];
    const used = new Set(placeholders(`${subject} ${body ?? ''}`).filter((name) => name !== 'org' && name !== 'replyTo'));
    // member_invite has no body copy and every other template uses all its fields.
    expect([...used].sort()).toEqual(Object.keys(noticeFields[type]).sort());
  });

  it('NTF-004: has no free-text kind', () => {
    expect(Object.keys(fieldKinds).sort()).toEqual(
      ['code', 'count', 'date', 'instant', 'link', 'memberName', 'minutes', 'model', 'name', 'purposeCode', 'reference', 'serial4', 'statusLabelCode'].sort(),
    );
  });

  it.each(orgNoticeTypes)('NTF-004: %s refuses a payload carrying an observation note', (type) => {
    expect(fieldSchemaOf(type).safeParse(sampleFields[type]).success).toBe(true);
    expect(fieldSchemaOf(type).safeParse({ ...sampleFields[type], observationNote: 'screen cracked' }).success).toBe(false);
  });

  it.each(['a\nb', 'a\r\nBcc: x@evil.example', 'a\u2028b', 'a\u202eb', 'a\u0000b', '   ', ''])('NTF-004: names and models refuse %j', (value) => {
    expect(fieldKinds.name.safeParse(value).success).toBe(false);
    expect(fieldKinds.model.safeParse(value).success).toBe(false);
  });

  it('NTF-014: serial4 accepts at most four characters', () => {
    expect(fieldKinds.serial4.safeParse('7F3K').success).toBe(true);
    expect(fieldKinds.serial4.safeParse('SN7F3K').success).toBe(false);
    expect(fieldKinds.serial4.safeParse('7 3').success).toBe(false);
  });

  it('NTF-020: allows an https link', () => {
    expect(fieldKinds.link.safeParse('https://app.example/l/x').success).toBe(true);
  });

  it('NTF-020: allows http://localhost only when the caller says it is not production', () => {
    const fields = { ...sampleFields.link_issued, link: 'http://localhost:5173/l/x' };
    expect(fieldKinds.link.safeParse(fields.link).success).toBe(false);
    expect(fieldSchemaOf('link_issued').safeParse(fields).success).toBe(false);
    expect(fieldSchemaOf('link_issued', { allowLocalhostLinks: true }).safeParse(fields).success).toBe(true);
    expect(fieldSchemaOf('link_issued', { allowLocalhostLinks: true }).safeParse({ ...fields, link: 'http://app.example/l/x' }).success).toBe(false);
  });

  it.each(['http://app.example/l/x', 'javascript:alert(1)', 'data:text/html,x', 'https:app.example', 'https://user:pw@app.example/', 'https://app.example/a b', 'http://localhost.evil.example/', '/l/x'])(
    'NTF-020: refuses the link %s',
    (link) => {
      expect(fieldKinds.link.safeParse(link).success).toBe(false);
      expect(fieldSchemaOf('link_issued', { allowLocalhostLinks: true }).safeParse({ ...sampleFields.link_issued, link }).success).toBe(false);
    },
  );

  it('NTF-020: marks codes and link URLs as secret, and nothing else', () => {
    expect(Object.fromEntries(orgNoticeTypes.map((type) => [type, secretFieldsOf(type)]).filter(([, names]) => names?.length))).toEqual({
      otp: ['code'],
      link_issued: ['link'],
    });
  });
});

const limitOf = (schema: { readonly maxLength: number | null }): number => {
  if (schema.maxLength === null) throw new Error('the contract has no limit');
  return schema.maxLength;
};

// One character to the database (char_length), two UTF-16 units to JavaScript.
const ASTRAL = '\u{20BB7}';

describe('NTF-004: every name and model the database holds is accepted', () => {
  it.each([
    ['name', 'customer legal_name', limitOf(customerCreateSchema.shape.legal_name)],
    ['name', 'recipient name', limitOf(recipientCreateSchema.shape.name)],
    // make, a space, then the model name.
    ['model', 'make plus model name', limitOf(modelCreateSchema.shape.make) + 1 + limitOf(modelCreateSchema.shape.name)],
  ] as const)('NTF-004: %s takes a %s of %d characters and no more', (kind, _source, max) => {
    for (const character of ['a', ASTRAL]) {
      expect(fieldKinds[kind].safeParse(character.repeat(max)).success).toBe(true);
      expect(fieldKinds[kind].safeParse(character.repeat(max + 1)).success).toBe(false);
    }
  });

  it('NTF-004: a signer name fits', () => {
    expect(fieldKinds.name.safeParse('a'.repeat(limitOf(handoverAcknowledgeLinkSchema.shape.signer_name))).success).toBe(true);
  });

  it('NTF-004: a member name has no database limit, so none here', () => {
    expect(fieldSchemaOf('member_invite').safeParse({ inviter: 'a'.repeat(5000) }).success).toBe(true);
    expect(fieldSchemaOf('member_invite').safeParse({ inviter: 'a\nb' }).success).toBe(false);
  });
});

const BIDI_CONTROLS = [0x061c, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069];

const textOf = (value: string) => ({
  name: fieldKinds.name.safeParse(value).success,
  memberName: fieldKinds.memberName.safeParse(value).success,
  model: fieldKinds.model.safeParse(value).success,
  displayName: noticeSenderSchema.safeParse({ ...sender, displayName: value }).success,
});
const refused = { name: false, memberName: false, model: false, displayName: false };
const accepted = { name: true, memberName: true, model: true, displayName: true };

describe('NTF-004 / NTF-039: text safety of names, models and the sender display name', () => {
  it.each(BIDI_CONTROLS.map((point) => [`U+${point.toString(16).padStart(4, '0')}`, point] as const))('NTF-004: refuses the bidirectional control %s', (_name, point) => {
    expect(textOf(`Asha${String.fromCodePoint(point)}Rao`)).toEqual(refused);
  });

  it.each(['a\ud800', '\udc00a', 'a\udc00\ud800b'])('NTF-004: refuses a lone surrogate %j', (value) => {
    expect(textOf(value)).toEqual(refused);
  });

  it.each(['\u200b', '\u200c\u200d', '\u3164', '\u0301', '\ufeff \u00ad', '\u2800'])('NTF-004: refuses %j, which shows nothing', (value) => {
    expect(textOf(value)).toEqual(refused);
  });

  it.each(['\u0915\u094d\u200d\u0937\u092e\u093e', '\u0936\u094d\u0930\u0940\u092e\u093e\u0928\u094d\u200c', '\u{20BB7}', '7', '\u{1F4BB}'])('NTF-004: keeps %j, ZWJ and ZWNJ included', (value) => {
    expect(textOf(value)).toEqual(accepted);
  });
});

const senderAccepts = (over: Partial<typeof sender>): boolean => noticeSenderSchema.safeParse({ ...sender, ...over }).success;

describe('NTF-039: links in the sender settings', () => {
  it.each(['+91 40 0000 0000', '(040) 2345-6789', '040.2345.6789 / 90', '1800 123 4567'])('NTF-039: support phone accepts %s', (supportPhone) => {
    expect(senderAccepts({ supportPhone })).toBe(true);
  });

  it.each(['www.evil.example', 'evil.example/pay', 'https://evil.example', 'call 040', 'tel:+914000000000', '+-() ', '040\n2345', '1'.repeat(41)])(
    'NTF-039: support phone refuses %j',
    (supportPhone) => {
      expect(senderAccepts({ supportPhone })).toBe(false);
    },
  );

  it.each([
    'https://evil.example',
    'ftp://evil.example',
    'myapp://open',
    'mailto:x@evil.example',
    'Pay at HTTPS:evil.example',
    'tel:+914000000000',
    'javascript:alert(1)',
    'data:text/html,x',
    'www.evil.example',
    'Visit WWW.evil.example',
    'evil.example/pay',
    'Pay at bit.ly/x1',
    'shop.evil.co.in:8080/a',
    'xn--e1afmkfd.xn--p1ai/x',
  ])('NTF-039: footer address refuses %s', (footerAddress) => {
    expect(senderAccepts({ footerAddress })).toBe(false);
  });

  it.each([
    '12/3 M.G. Road, St. Mary\'s Rd, No.5',
    'Plot No.5/2, H.No.8-2/A, Road No.12, Hyderabad 500034',
    'Address: 5 Test Road, Ph:040 2345 6789',
    'Acme.in House, 2nd Floor/Block B',
    'H.No/12-3, Sy.No/45',
    'h.no/12-3, sy.no/45, 4th rd.no/3',
    'D.No/5, S.No/4/2, Bldg.No/12',
    'Gr.Flr/Unit 4, M.G.Road/Church St.',
    'Opp.SBI/ATM Road',
    'म.नं/12, गांधी रोड',
    'Tel:040 2345 6789',
    'Near Market:Gate 2',
    'Gr. Fl./Unit 4, S.No. 41/2',
  ])('NTF-039: footer address accepts %s', (footerAddress) => {
    expect(senderAccepts({ footerAddress })).toBe(true);
  });
});
