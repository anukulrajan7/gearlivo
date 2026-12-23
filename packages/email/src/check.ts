import { enabledNoticeLocales, orgNoticeTypes, platformNoticeTypes } from '@gearlivo/contracts';
import type { NoticeType, OrgNoticeType } from '@gearlivo/contracts';
import { noticeFields } from './fields.ts';
import type { FieldKind } from './fields.ts';
import { layoutCopy, noticeTemplates } from './templates.ts';
import type { LayoutCopy, NoticeLocale, NoticeTemplate, TemplateStore } from './templates.ts';

export interface TemplateGap {
  readonly type: NoticeType;
  readonly locale: NoticeLocale;
  readonly problem: 'missing' | 'not_approved' | 'missing_layout' | 'missing_labels';
}

const isOrgType = (type: NoticeType): type is OrgNoticeType => (orgNoticeTypes as readonly string[]).includes(type);

function lacksLabels(type: NoticeType, template: NoticeTemplate): boolean {
  if (!isOrgType(type)) return false;
  return Object.entries<FieldKind>(noticeFields[type]).some(
    ([name, kind]) => (kind === 'purposeCode' || kind === 'statusLabelCode') && Object.keys(template.labels?.[name] ?? {}).length === 0,
  );
}

function gapsFor(store: TemplateStore, layout: LayoutCopy, types: readonly NoticeType[], locales: readonly NoticeLocale[]): TemplateGap[] {
  return types.flatMap((type) =>
    locales.flatMap((locale): TemplateGap[] => {
      const template = store[type]?.[locale];
      if (template === undefined) return [{ type, locale, problem: 'missing' }];
      if (template.status !== 'approved' || template.body === undefined) return [{ type, locale, problem: 'not_approved' }];
      return [
        ...(layout[locale] === undefined ? [{ type, locale, problem: 'missing_layout' as const }] : []),
        ...(lacksLabels(type, template) ? [{ type, locale, problem: 'missing_labels' as const }] : []),
      ];
    }),
  );
}

/** The release gate of NTF-012: org types in every enabled locale, platform types in en-IN only (NTF-056). */
export function checkTemplates(store: TemplateStore = noticeTemplates, layout: LayoutCopy = layoutCopy): readonly TemplateGap[] {
  return [...gapsFor(store, layout, orgNoticeTypes, enabledNoticeLocales), ...gapsFor(store, layout, platformNoticeTypes, ['en-IN'])];
}

/** The build gate of NTF-003: an org type with no en-IN template at all, approved or not. */
export function typesWithoutBaseTemplate(store: TemplateStore = noticeTemplates): readonly OrgNoticeType[] {
  return orgNoticeTypes.filter((type) => store[type]?.['en-IN'] === undefined);
}
