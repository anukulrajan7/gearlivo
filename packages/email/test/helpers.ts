import { orgNoticeCatalogue } from '@gearlivo/contracts';
import type { OrgNoticeType } from '@gearlivo/contracts';
import { noticeTemplates } from '../src/templates.ts';
import type { TemplateStore } from '../src/templates.ts';
import type { RenderNoticeInput, RenderedNotice } from '../src/render.ts';
import { renderFrom } from '../src/render.ts';

export const sender = {
  displayName: 'Acme Rentals',
  replyTo: 'accounts@acme.example',
  footerAddress: '12 Test Road, Hyderabad 500001',
  supportPhone: '+91 40 0000 0000',
};

export const addresses = { signIn: 'no-reply@login-mail.example', notice: 'no-reply@notice-mail.example' };

export const optOutUrl = 'https://app.example/l/stop-token';

export const sampleFields: Readonly<Record<OrgNoticeType, Readonly<Record<string, unknown>>>> = {
  rental_reserved: { ref: 'R-1042', count: 2, startDate: '2026-11-03', endDate: '2026-11-10' },
  handover_acknowledged: { ref: 'R-1042', recipientName: 'Asha Rao', model: 'ThinkPad T14', serial4: '7F3K', date: '2026-11-03' },
  line_returned: { ref: 'R-1042', model: 'ThinkPad T14', serial4: '7F3K', date: '2026-11-10' },
  return_due_soon: { model: 'ThinkPad T14', serial4: '7F3K', endDate: '2026-11-10' },
  return_overdue: { model: 'ThinkPad T14', serial4: '7F3K', endDate: '2026-11-10' },
  action_status_changed: { subjectLine: 'A-7', statusLabel: 'sample' },
  otp: { code: '482913', minutes: 10 },
  contact_changed: { customerName: 'Northwind', date: '2026-11-03' },
  member_invite: { inviter: 'Ravi Kumar' },
  link_issued: { purposeTitle: 'handover_ack', expiry: '2026-11-05T12:30:00Z', link: 'https://app.example/l/secret-token?a=1&b=2' },
};

/** Every template made renderable, so drafts are checked too. The words filled in here exist only in tests. */
export const everyTemplate: TemplateStore = Object.fromEntries(
  Object.entries(noticeTemplates).map(([type, locales]) => [
    type,
    {
      'en-IN': {
        ...locales['en-IN'],
        status: 'approved',
        body: locales['en-IN'].body ?? '{inviter} {org}',
        labels: { ...locales['en-IN'].labels, ...(type === 'action_status_changed' ? { statusLabel: { sample: 'Sample label' } } : {}) },
      },
    },
  ]),
);

export function inputFor(type: OrgNoticeType, over: Partial<RenderNoticeInput> = {}): RenderNoticeInput {
  return {
    type,
    locale: 'en-IN',
    fields: sampleFields[type],
    sender,
    timeZone: 'Asia/Kolkata',
    ...(orgNoticeCatalogue[type].optOut ? { optOutUrl } : {}),
    ...over,
  };
}

export function rendered(type: OrgNoticeType, over: Partial<RenderNoticeInput> = {}): RenderedNotice {
  const result = renderFrom(everyTemplate, inputFor(type, over));
  if (!result.ok) throw new Error(`${type}: ${result.error.code}`);
  return result.value;
}
