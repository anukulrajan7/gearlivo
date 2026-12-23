// NTF-016: how one attempt of a rendered notice is addressed. Pure: the caller's configuration supplies the sending addresses.
import type { OrgNoticeType } from '@gearlivo/contracts';
import { err, ok } from '@gearlivo/domain';
import type { Result } from '@gearlivo/domain';
import { z } from 'zod';
import { noticeSenderSchema } from './fields.ts';
import type { NoticeSender } from './fields.ts';
import type { OutgoingEmail } from './port.ts';
import type { RenderedNotice } from './render.ts';

/** One address on each verified sending subdomain (OPS-036). */
export interface SendingAddresses {
  readonly signIn: string;
  readonly notice: string;
}

// The subdomain follows the type, in code. No organization setting reaches this.
const SIGN_IN_TYPES: ReadonlySet<OrgNoticeType> = new Set<OrgNoticeType>(['otp', 'member_invite']);

export interface NoticeEmailInput {
  readonly noticeId: string;
  readonly attemptNo: number;
  readonly to: string;
  readonly sender: NoticeSender;
  readonly addresses: SendingAddresses;
  readonly notice: RenderedNotice;
}

export interface InvalidNoticeEmail {
  readonly code: 'INVALID_EMAIL_INPUT';
  readonly field: 'noticeId' | 'attemptNo' | 'to' | 'from' | keyof NoticeSender;
}

const isAddress = (value: string): boolean => z.email().safeParse(value).success;

// Angle brackets are dropped, not only quoted, so a provider that splits `Name <address>` loosely cannot be steered.
const quoted = (name: string): string => `"${name.replace(/[<>]/g, '').replace(/[\\"]/g, '\\$&')}"`;

export function composeNoticeEmail({ noticeId, attemptNo, to, sender, addresses, notice }: NoticeEmailInput): Result<OutgoingEmail, InvalidNoticeEmail> {
  const address = SIGN_IN_TYPES.has(notice.type) ? addresses.signIn : addresses.notice;
  const invalid = (field: InvalidNoticeEmail['field']) => err<InvalidNoticeEmail>({ code: 'INVALID_EMAIL_INPUT', field });
  if (!/^[A-Za-z0-9-]{1,64}$/.test(noticeId)) return invalid('noticeId');
  if (!Number.isInteger(attemptNo) || attemptNo < 1) return invalid('attemptNo');
  if (!isAddress(to)) return invalid('to');
  const checked = noticeSenderSchema.safeParse(sender);
  if (!checked.success) return invalid(checked.error.issues[0]?.path[0] as keyof NoticeSender);
  if (!isAddress(address)) return invalid('from');
  return ok({
    idempotencyKey: `${noticeId}:${String(attemptNo)}`,
    from: `${quoted(`${sender.displayName} via Gearlivo`)} <${address}>`,
    replyTo: sender.replyTo,
    to,
    subject: notice.subject,
    html: notice.html,
    text: notice.text,
    headers:
      notice.optOutUrl === undefined
        ? {}
        : { 'List-Unsubscribe': `<${new URL(notice.optOutUrl).href}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  });
}
