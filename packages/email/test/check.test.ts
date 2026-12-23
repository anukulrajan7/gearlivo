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
  it('NTT-014: lists exactly the known gaps', () => {
    expect(checkTemplates().map((gap) => `${gap.type} ${gap.locale} ${gap.problem}`)).toEqual(known);
  });

  it('NTT-014: passes only when every (type, locale) is approved, has a body, layout lines and labels', () => {
    const template = { version: 1, status: 'approved', subject: 's', body: 'b' } as const;
    const coded = { ...template, labels: { purposeTitle: { handover_ack: 'l' }, statusLabel: { sample: 'l' } } };
    const complete = Object.fromEntries([...orgNoticeTypes, ...platformNoticeTypes].map((type) => [type, { 'en-IN': coded, 'hi-IN': coded }])) as TemplateStore;
    const layout = { 'en-IN': { footer: 'f', stop: 's' }, 'hi-IN': { footer: 'f', stop: 's' } };
    const gapsWith = (over: TemplateStore) => checkTemplates({ ...complete, ...over }, layout);
    expect(gapsWith({})).toEqual([]);
    expect(gapsWith({ otp: { 'en-IN': { ...template, status: 'draft' }, 'hi-IN': template } })).toEqual([{ type: 'otp', locale: 'en-IN', problem: 'not_approved' }]);
    expect(gapsWith({ otp: { 'en-IN': { version: 1, status: 'approved', subject: 's' }, 'hi-IN': template } })).toEqual([{ type: 'otp', locale: 'en-IN', problem: 'not_approved' }]);
  });

  it.each([
    ['link_issued', undefined],
    ['link_issued', { purposeTitle: {} }],
    ['action_status_changed', undefined],
  ] as const)('NTF-012: names a code field of %s without labels', (type, labels) => {
    const template = { version: 1, status: 'approved', subject: 's', body: 'b', ...(labels === undefined ? {} : { labels }) } as const;
    expect(checkTemplates({ ...noticeTemplates, [type]: { 'en-IN': template } })).toContainEqual({ type, locale: 'en-IN', problem: 'missing_labels' });
  });

  it('NTF-012: names a locale that has approved templates and no layout lines', () => {
    const template = { version: 1, status: 'approved', subject: 'XX', body: 'XX' } as const;
    const store: TemplateStore = { ...noticeTemplates, otp: { ...noticeTemplates.otp, 'hi-IN': template } };
    expect(checkTemplates(store).filter((gap) => gap.type === 'otp')).toEqual([{ type: 'otp', locale: 'hi-IN', problem: 'missing_layout' }]);
  });
});

describe('NTF-003: build check', () => {
  it('passes for the store and names an org type with no en-IN template', () => {
    expect(typesWithoutBaseTemplate()).toEqual([]);
    expect(typesWithoutBaseTemplate({ ...noticeTemplates, otp: {} })).toEqual(['otp']);
  });
});
