import { orgNoticeCatalogue, orgNoticeTypes } from '@gearlivo/contracts';
import type { NoticeType, OrgNoticeType } from '@gearlivo/contracts';
import { err, ok } from '@gearlivo/domain';
import type { Result } from '@gearlivo/domain';
import { formatOrgDate, formatPlainDate } from '@gearlivo/i18n';
import { IntlMessageFormat } from 'intl-messageformat';
import { fieldSchemaOf, isAllowedLink, noticeFields, noticeSenderSchema } from './fields.ts';
import type { FieldKind, NoticeSender } from './fields.ts';
import { LINK_MARK, renderHtml, renderText } from './layout.ts';
import type { LayoutInput } from './layout.ts';
import { layoutCopy, noticeTemplates } from './templates.ts';
import type { LayoutCopy, NoticeLocale, NoticeTemplate, TemplateStore } from './templates.ts';

export interface RenderNoticeInput {
  readonly type: NoticeType;
  /** Chosen by resolveNoticeLocale in packages/domain (NTF-011). This function never picks another. */
  readonly locale: NoticeLocale;
  /** See NoticeFields; checked here because it arrives as stored JSON. */
  readonly fields: unknown;
  readonly sender: NoticeSender;
  readonly timeZone: string;
  readonly optOutUrl?: string | undefined;
  /** Pass true only outside production: it lets link URLs point at http://localhost. */
  readonly allowLocalhostLinks?: boolean | undefined;
}

export interface RenderedNotice {
  readonly type: OrgNoticeType;
  readonly locale: NoticeLocale;
  readonly version: number;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly optOutUrl?: string;
}

/** Names fields only, never values: some of them are secrets (NTF-020). */
export type RenderError =
  | { readonly code: 'TEMPLATE_MISSING'; readonly type: NoticeType; readonly locale: NoticeLocale }
  | { readonly code: 'TEMPLATE_NOT_APPROVED'; readonly type: NoticeType; readonly locale: NoticeLocale; readonly version: number }
  | { readonly code: 'INVALID_FIELDS' | 'INVALID_SENDER'; readonly fields: readonly string[] }
  | { readonly code: 'INVALID_TIME_ZONE' | 'OPT_OUT_URL_REQUIRED' | 'OPT_OUT_URL_NOT_ALLOWED' | 'OPT_OUT_URL_INVALID' };

interface Issue {
  readonly path: readonly PropertyKey[];
  readonly keys?: readonly string[];
}

const namesIn = (issues: readonly Issue[]): readonly string[] => issues.flatMap((issue) => issue.keys ?? [issue.path.map(String).join('.')]);

const isOrgType = (type: NoticeType): type is OrgNoticeType => (orgNoticeTypes as readonly string[]).includes(type);

function isTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-IN', { timeZone });
    return true;
  } catch {
    return false;
  }
}

const format = (message: string, locale: NoticeLocale, values: Readonly<Record<string, string | number>>): string =>
  // Latin digits and en-IN grouping in every locale (NTF-014).
  String(new IntlMessageFormat(message, `${locale}-u-nu-latn`, undefined, { ignoreTag: true }).format(values));

function placeholderValues(
  type: OrgNoticeType,
  template: NoticeTemplate,
  fields: Readonly<Record<string, unknown>>,
  locale: NoticeLocale,
  timeZone: string,
): Result<{ values: Record<string, string | number>; link?: string }, RenderError> {
  const values: Record<string, string | number> = {};
  let link: string | undefined;
  for (const [name, kind] of Object.entries<FieldKind>(noticeFields[type])) {
    const raw = fields[name] as string | number;
    if (kind === 'date') values[name] = formatPlainDate(String(raw), locale);
    else if (kind === 'instant') values[name] = formatOrgDate(String(raw), timeZone, 'dateTime', locale);
    else if (kind === 'link') {
      link = String(raw);
      values[name] = LINK_MARK;
    } else if (kind === 'purposeCode' || kind === 'statusLabelCode') {
      const labels = template.labels?.[name];
      const label = labels !== undefined && Object.hasOwn(labels, String(raw)) ? labels[String(raw)] : undefined;
      if (label === undefined) return err({ code: 'INVALID_FIELDS', fields: [name] });
      values[name] = label;
    } else values[name] = raw;
  }
  return ok({ values, ...(link === undefined ? {} : { link }) });
}

export function renderFrom(store: TemplateStore, input: RenderNoticeInput, layouts: LayoutCopy = layoutCopy): Result<RenderedNotice, RenderError> {
  const { type, locale, timeZone, optOutUrl, allowLocalhostLinks = false } = input;
  const template = store[type]?.[locale];
  const copy = layouts[locale];
  if (!isOrgType(type) || template?.body === undefined || copy === undefined) {
    return template?.status === 'draft' ? err({ code: 'TEMPLATE_NOT_APPROVED', type, locale, version: template.version }) : err({ code: 'TEMPLATE_MISSING', type, locale });
  }
  if (template.status !== 'approved') return err({ code: 'TEMPLATE_NOT_APPROVED', type, locale, version: template.version });

  // NTF-035: an optional notice cannot leave without its stop link, and an essential one never offers it (NTF-033).
  if (orgNoticeCatalogue[type].optOut) {
    if (optOutUrl === undefined) return err({ code: 'OPT_OUT_URL_REQUIRED' });
    if (!isAllowedLink(optOutUrl, { allowLocalhost: allowLocalhostLinks })) return err({ code: 'OPT_OUT_URL_INVALID' });
  } else if (optOutUrl !== undefined) return err({ code: 'OPT_OUT_URL_NOT_ALLOWED' });

  const fields = fieldSchemaOf(type, { allowLocalhostLinks }).safeParse(input.fields);
  if (!fields.success) return err({ code: 'INVALID_FIELDS', fields: namesIn(fields.error.issues) });
  const sender = noticeSenderSchema.safeParse(input.sender);
  if (!sender.success) return err({ code: 'INVALID_SENDER', fields: namesIn(sender.error.issues) });
  if (!isTimeZone(timeZone)) return err({ code: 'INVALID_TIME_ZONE' });

  const filled = placeholderValues(type, template, fields.data, locale, timeZone);
  if (!filled.ok) return filled;
  const { displayName, replyTo, footerAddress, supportPhone } = sender.data;
  const values = { ...filled.value.values, org: displayName, replyTo };
  const subject = format(template.subject, locale, values);
  const layout: LayoutInput = {
    locale,
    subject,
    orgName: displayName,
    body: format(template.body, locale, values),
    ...(filled.value.link === undefined ? {} : { link: filled.value.link }),
    footer: format(copy.footer, locale, values),
    footerAddress,
    supportPhone,
    optOut: optOutUrl === undefined ? undefined : { label: copy.stop, url: optOutUrl },
  };
  return ok({
    type,
    locale,
    version: template.version,
    subject,
    html: renderHtml(layout),
    text: renderText(layout),
    ...(optOutUrl === undefined ? {} : { optOutUrl }),
  });
}

export function renderNotice(input: RenderNoticeInput): Result<RenderedNotice, RenderError> {
  return renderFrom(noticeTemplates, input);
}
