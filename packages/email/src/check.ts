import { enabledNoticeLocales, orgNoticeTypes, platformNoticeTypes } from '@gearlivo/contracts';
import type { NoticeType, OrgNoticeType } from '@gearlivo/contracts';
import { noticeTemplates } from './templates.ts';
import type { NoticeLocale, TemplateStore } from './templates.ts';

export interface TemplateGap {
  readonly type: NoticeType;
  readonly locale: NoticeLocale;
  readonly problem: 'missing' | 'not_approved';
}

function gapsFor(store: TemplateStore, types: readonly NoticeType[], locales: readonly NoticeLocale[]): TemplateGap[] {
  return types.flatMap((type) =>
    locales.flatMap((locale): TemplateGap[] => {
      const template = store[type]?.[locale];
      if (template === undefined) return [{ type, locale, problem: 'missing' }];
      return template.status === 'approved' && template.body !== undefined ? [] : [{ type, locale, problem: 'not_approved' }];
    }),
  );
}

/** The release gate of NTF-012: org types in every enabled locale, platform types in en-IN only (NTF-056). */
export function checkTemplates(store: TemplateStore = noticeTemplates): readonly TemplateGap[] {
  return [...gapsFor(store, orgNoticeTypes, enabledNoticeLocales), ...gapsFor(store, platformNoticeTypes, ['en-IN'])];
}

/** The build gate of NTF-003: an org type with no en-IN template at all, approved or not. */
export function typesWithoutBaseTemplate(store: TemplateStore = noticeTemplates): readonly OrgNoticeType[] {
  return orgNoticeTypes.filter((type) => store[type]?.['en-IN'] === undefined);
}
