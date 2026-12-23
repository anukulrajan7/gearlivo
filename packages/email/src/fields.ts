// NTF-004: every value a notice can hold has a kind with a narrow schema. There is no free-text kind.
import type { OrgNoticeType } from '@gearlivo/contracts';
import { LINK_PURPOSES, isIsoDate } from '@gearlivo/domain';
import { z } from 'zod';

// Control characters and line separators would break a header; bidi controls can make a name read as something else.
const UNSAFE = /[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u;

const oneLine = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => value.trim() !== '' && !UNSAFE.test(value));

// NTF-020, plus http://localhost for development.
export function isAllowedLink(value: string): boolean {
  if (!/^https?:\/\//.test(value) || /\s/.test(value) || UNSAFE.test(value) || !URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.username !== '' || url.password !== '') return false;
  return url.protocol === 'https:' || url.hostname === 'localhost';
}

export const fieldKinds = {
  reference: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,31}$/),
  date: z.string().refine(isIsoDate),
  instant: z.iso.datetime({ offset: true }),
  model: oneLine(120),
  serial4: z.string().regex(/^[^\s\p{C}]{1,4}$/u),
  count: z.number().int().min(1),
  minutes: z.number().int().min(1).max(1440),
  name: oneLine(120),
  code: z.string().regex(/^\d{4,10}$/),
  link: z.string().max(2048).refine(isAllowedLink),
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
  member_invite: { inviter: 'name' },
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

export function fieldSchemaOf(type: OrgNoticeType) {
  return z.strictObject(Object.fromEntries(Object.entries<FieldKind>(noticeFields[type]).map(([name, kind]) => [name, fieldKinds[kind]])));
}

// NTF-039. The lengths match comms.org_sender.
export const noticeSenderSchema = z.strictObject({
  displayName: oneLine(60),
  replyTo: z.email(),
  footerAddress: oneLine(160)
    .refine((value) => !/:\/\/|www\./i.test(value))
    .optional(),
  supportPhone: oneLine(40).optional(),
});
export type NoticeSender = z.input<typeof noticeSenderSchema>;
