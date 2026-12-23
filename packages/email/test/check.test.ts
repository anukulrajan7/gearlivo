import { orgNoticeTypes, platformNoticeTypes } from '@gearlivo/contracts';
import { describe, expect, it } from 'vitest';
import { checkTemplates, typesWithoutBaseTemplate } from '../src/check.ts';
import { noticeTemplates } from '../src/templates.ts';
import type { TemplateStore } from '../src/templates.ts';

const known = [
  ...orgNoticeTypes.flatMap((type) => [
    ...(['return_due_soon', 'action_status_changed', 'member_invite', 'link_issued'].includes(type) ? [`${type} en-IN not_approved`] : []),
    `${type} hi-IN missing`,
  ]),
  ...platformNoticeTypes.map((type) => `${type} en-IN missing`),
];

describe('NTF-012 / NTT-014: release check', () => {
  it('lists exactly the known gaps', () => {
    expect(checkTemplates().map((gap) => `${gap.type} ${gap.locale} ${gap.problem}`)).toEqual(known);
  });

  it('passes only when every (type, locale) is approved', () => {
    const template = { version: 1, status: 'approved', subject: 's', body: 'b' } as const;
    const complete = Object.fromEntries([...orgNoticeTypes, ...platformNoticeTypes].map((type) => [type, { 'en-IN': template, 'hi-IN': template }])) as TemplateStore;
    expect(checkTemplates(complete)).toEqual([]);
    expect(checkTemplates({ ...complete, otp: { 'en-IN': { ...template, status: 'draft' }, 'hi-IN': template } })).toEqual([{ type: 'otp', locale: 'en-IN', problem: 'not_approved' }]);
  });
});

describe('NTF-003: build check', () => {
  it('passes for the store and names an org type with no en-IN template', () => {
    expect(typesWithoutBaseTemplate()).toEqual([]);
    expect(typesWithoutBaseTemplate({ ...noticeTemplates, otp: {} })).toEqual(['otp']);
  });
});
