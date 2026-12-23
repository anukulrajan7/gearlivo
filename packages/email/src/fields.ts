// NTF-004: every value a notice can hold has a kind with a narrow schema. There is no free-text kind.
import type { OrgNoticeType } from '@gearlivo/contracts';
import { LINK_PURPOSES, isIsoDate } from '@gearlivo/domain';
import { z } from 'zod';

// Control characters and line separators would break a header; bidi controls can make a name read as something else;
// a lone surrogate is not text. ZWJ and ZWNJ are not refused: Indic scripts need them.
const UNSAFE = /[\p{Cc}\p{Zl}\p{Zp}\p{Cs}\p{Bidi_Control}]/u;
// At least one character that draws something. U+2800 is a blank Braille cell.
const VISIBLE = /(?!\p{Default_Ignorable_Code_Point}|\u2800)[\p{L}\p{N}\p{P}\p{S}]/u;

// Lengths count code points, as char_length does in the database, not UTF-16 units.
const oneLine = (max: number) => z.string().refine((value) => Array.from(value).length <= max && VISIBLE.test(value) && !UNSAFE.test(value));

// NTF-020. http://localhost is for development only, so the caller has to ask for it.
export function isAllowedLink(value: string, { allowLocalhost = false } = {}): boolean {
  if (!/^https?:\/\//.test(value) || /\s/.test(value) || UNSAFE.test(value) || !URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.username !== '' || url.password !== '') return false;
  return url.protocol === 'https:' || (allowLocalhost && url.hostname === 'localhost');
}

const linkSchema = (allowLocalhost: boolean) =>
  z
    .string()
    .max(2048)
    .refine((value) => isAllowedLink(value, { allowLocalhost }));

export const fieldKinds = {
  reference: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,31}$/),
  date: z.string().refine(isIsoDate),
  instant: z.iso.datetime({ offset: true }),
  // make (60), a space and the model name (80).
  model: oneLine(141),
  serial4: z.string().regex(/^[^\s\p{C}]{1,4}$/u),
  count: z.number().int().min(1),
  minutes: z.number().int().min(1).max(1440),
  // customers.customer.legal_name and customers.contact_version.name.
  name: oneLine(200),
  // identity.member.display_name has no limit in the database.
  memberName: oneLine(Number.POSITIVE_INFINITY),
  code: z.string().regex(/^\d{4,10}$/),
  link: linkSchema(false),
  purposeCode: z.enum(LINK_PURPOSES),
  statusLabelCode: z.string().regex(/^[A-Za-z][A-Za-z0-9_.]{0,63}$/),
};
export type FieldKind = keyof typeof fieldKinds;

// Only the placeholders of the spec copy. {org} and {replyTo} come from the sender, so they cannot disagree with the footer.
export const noticeFields = {
  rental_reserved: { ref: 'reference', count: 'count', startDate: 'date', endDate: 'date' },
  handover_acknowledged: { ref: 'reference', recipientName: 'name', model: 'model', serial4: 'serial4', date: 'date' },
  line_returned: { ref: 'reference', model: 'model', serial4: 'serial4', date: 'date' },
  return_due_soon: { model: 'model', serial4: 'serial4', endDate: 'date' },
  return_overdue: { model: 'model', serial4: 'serial4', endDate: 'date' },
  // The spec does not say what subjectLine is. A reference is the narrowest reading.
  action_status_changed: { subjectLine: 'reference', statusLabel: 'statusLabelCode' },
  otp: { code: 'code', minutes: 'minutes' },
  contact_changed: { customerName: 'name', date: 'date' },
  member_invite: { inviter: 'memberName' },
  link_issued: { purposeTitle: 'purposeCode', expiry: 'instant', link: 'link' },
} as const satisfies Readonly<Record<OrgNoticeType, Readonly<Record<string, FieldKind>>>>;

export type NoticeFields<Type extends OrgNoticeType> = {
  readonly [Name in keyof (typeof noticeFields)[Type]]: z.input<(typeof fieldKinds)[(typeof noticeFields)[Type][Name] & FieldKind]>;
};

// NTF-020: these are sealed in the outbox and never logged.
const SECRET_KINDS: ReadonlySet<FieldKind> = new Set<FieldKind>(['code', 'link']);

export function secretFieldsOf(type: OrgNoticeType): readonly string[] {
  return Object.entries<FieldKind>(noticeFields[type])
    .filter(([, kind]) => SECRET_KINDS.has(kind))
    .map(([name]) => name);
}

export function fieldSchemaOf(type: OrgNoticeType, { allowLocalhostLinks = false } = {}) {
  const schemaOf = (kind: FieldKind) => (kind === 'link' ? linkSchema(allowLocalhostLinks) : fieldKinds[kind]);
  return z.strictObject(Object.fromEntries(Object.entries<FieldKind>(noticeFields[type]).map(([name, kind]) => [name, schemaOf(kind)])));
}

// Schemes that run or open without `//`. A list, so that address labels such as "Ph:040 2345" and "Tel:040 2345" stay allowed.
const SCHEME = /:\/\/|(?<![\p{L}\p{N}])(?:(?:https?|ftp|mailto|data|javascript|file|geo|callto|facetime|skype|whatsapp|intent|magnet|xmpp|urn):(?=\S)|(?:tel|sms):\+)/iu;
// A domain followed by a path. Indian addresses hold "H.No/12" and "Opp.SBI/ATM Road", so the last label is a common ending in
// any case, or lower case and not an address word. The footer HTML also unlinks what looks like a domain.
const DOMAIN_WITH_PATH =
  /[\p{L}\p{N}-]\.(?:[cC][oO][mM]|[oO][rR][gG]|[nN][eE][tT]|(?!(?:nos?|rd|st|fl|flr|floor|road|street|lane|plot|block|bldg|opp|near)[:/])[a-z]{2,}|[xX][nN]--[a-zA-Z0-9-]+)(?::\d+)?\//u;
const hasLink = (value: string): boolean => SCHEME.test(value) || /www\./i.test(value) || DOMAIN_WITH_PATH.test(value);

// NTF-039. The lengths match comms.org_sender.
export const noticeSenderSchema = z.strictObject({
  displayName: oneLine(60),
  replyTo: z.email(),
  footerAddress: oneLine(160)
    .refine((value) => !hasLink(value))
    .optional(),
  supportPhone: oneLine(40)
    .regex(/^(?=.*\d)[\d +().\/-]+$/)
    .optional(),
});
export type NoticeSender = z.input<typeof noticeSenderSchema>;
