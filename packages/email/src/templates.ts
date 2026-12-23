// Notice copy, exactly as notifications spec §6.5 has it. It lives here and not in packages/i18n so that a version always means one text:
// any change to a string below needs a higher `version` and a new pin in test/templates.test.ts. No machine translation, ever (NTF-012).
import type { NoticeType, OrgNoticeType, enabledNoticeLocales } from '@gearlivo/contracts';

export type NoticeLocale = (typeof enabledNoticeLocales)[number];

export interface NoticeTemplate {
  readonly version: number;
  readonly status: 'approved' | 'draft';
  readonly subject: string;
  /** Absent where the spec has no body copy. */
  readonly body?: string;
  /** The words a code field stands for: field name, then code. */
  readonly labels?: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

export type TemplateStore = Readonly<Partial<Record<NoticeType, Readonly<Partial<Record<NoticeLocale, NoticeTemplate>>>>>>;

export type LayoutCopy = Readonly<Partial<Record<NoticeLocale, { readonly footer: string; readonly stop: string }>>>;

/** NTF-015 and NTF-035: the lines the fixed layout adds. They are part of every template's pinned text. */
export const layoutCopy: LayoutCopy = {
  'en-IN': {
    footer: 'Sent for {org}. Replies go to {replyTo}. Gearlivo does not read replies.',
    stop: 'Stop this kind of notice',
  },
};

const approved = (subject: string, body: string): NoticeTemplate => ({ version: 1, status: 'approved', subject, body });

// Every org type must have en-IN here (NTF-003), and the type below makes a missing one a compile error.
export const noticeTemplates: Readonly<Record<OrgNoticeType, Readonly<Record<'en-IN', NoticeTemplate> & Partial<Record<NoticeLocale, NoticeTemplate>>>>> = {
  rental_reserved: {
    'en-IN': approved(
      'Your rental {ref} with {org} is reserved',
      '{org} has reserved {count, plural, one {# device} other {# devices}} for you, from {startDate} to {endDate}. Nothing has been handed over yet.',
    ),
  },
  handover_acknowledged: {
    'en-IN': approved('Handover recorded for rental {ref}', '{recipientName} confirmed receiving {model} (ends in {serial4}) on {date}.'),
  },
  line_returned: {
    'en-IN': approved(
      'Return recorded for rental {ref}',
      '{org} recorded the return of {model} (ends in {serial4}) on {date}. Inspection comes next. This is not a final check of condition or deposit.',
    ),
  },
  // Draft: the text sends the customer to a link that v1 does not have, and the founder has not decided yet.
  return_due_soon: {
    'en-IN': {
      version: 1,
      status: 'draft',
      subject: '{model} is due back on {endDate}',
      body: '{org} expects {model} (ends in {serial4}) back on {endDate}. To ask for more time, use the link on your device page.',
    },
  },
  return_overdue: {
    'en-IN': approved(
      '{model} was due back on {endDate}',
      '{model} (ends in {serial4}) has not been recorded as returned. It was due on {endDate}. Please contact {org} at {replyTo}.',
    ),
  },
  // Draft: subjectLine is not defined and the status labels are not reconciled (NTF-OQ-05). Not sent in v1 (NTF-057).
  action_status_changed: {
    'en-IN': { version: 1, status: 'draft', subject: 'Update on {subjectLine}', body: '{org}: {statusLabel}.' },
  },
  otp: {
    'en-IN': approved('Your Gearlivo code: {code}', "Your code is {code}. It works for {minutes} minutes. If you didn't ask for it, ignore this email."),
  },
  contact_changed: {
    'en-IN': approved(
      'The contact for {customerName} was changed',
      "On {date}, the contact email for {customerName} at {org} was changed. Notices no longer come to this address. If you didn't expect this, contact {org}.",
    ),
  },
  // Draft: the spec has a subject and no body, so there is nothing to carry the invite link.
  member_invite: {
    'en-IN': { version: 1, status: 'draft', subject: '{inviter} invited you to {org} on Gearlivo' },
  },
  // Draft: no spec gives the titles. This one is what the link page already shows (lnk.purpose.handover_ack); NTF-057 sends only this purpose.
  link_issued: {
    'en-IN': {
      version: 1,
      status: 'draft',
      subject: '{org}: {purposeTitle}',
      body: 'Open this link before {expiry}: {link}',
      labels: { purposeTitle: { handover_ack: 'Receipt of your device' } },
    },
  },
};
