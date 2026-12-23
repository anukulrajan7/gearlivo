// Resend over fetch, without its SDK. https://resend.com/docs/api-reference/emails/send-email
// Open and click tracking are settings of each sending domain (off by default), so no request can turn them on or off.
import { z } from 'zod';
import type { EmailSender, OutgoingEmail, SendResult } from './port.ts';

export interface ResendOptions {
  readonly apiKey: string;
  readonly fetch: (url: string, init: RequestInit) => Promise<Response>;
  readonly timeoutMs?: number;
}

const SEND_URL = 'https://api.resend.com/emails';
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_IDEMPOTENCY_KEY = 256;
// These are 429 too, with a retry-after that does not say when the quota comes back.
const QUOTA_ERRORS: ReadonlySet<string> = new Set(['daily_quota_exceeded', 'monthly_quota_exceeded']);

const acceptedSchema = z.object({ id: z.string().min(1).max(128) });
// Only the error type is read. The message can repeat an address.
const errorSchema = z.object({ name: z.string().regex(/^[a-z_]{1,64}$/) });

const hasLineBreak = (value: string): boolean => /[\r\n]/.test(value);

function isSendable(email: OutgoingEmail): boolean {
  const headerValues = [email.idempotencyKey, email.from, email.replyTo, email.to, email.subject, ...Object.entries(email.headers).flat()];
  return email.idempotencyKey !== '' && email.idempotencyKey.length <= MAX_IDEMPOTENCY_KEY && !headerValues.some(hasLineBreak);
}

function retryAfterMs(headers: Headers): number | undefined {
  // Whole or decimal seconds only. Empty, negative and date forms are no hint, never 0.
  const seconds = [headers.get('retry-after'), headers.get('ratelimit-reset')].find((value) => value !== null && /^\d+(\.\d+)?$/.test(value));
  return typeof seconds === 'string' ? Number(seconds) * 1000 : undefined;
}

async function resultOf(response: Response): Promise<SendResult> {
  const { status } = response;
  const body: unknown = await response.json().catch(() => undefined);
  if (response.ok) {
    const accepted = acceptedSchema.safeParse(body);
    // Sending again under the same key is safe and returns the original answer.
    return accepted.success ? { kind: 'accepted', providerMessageId: accepted.data.id } : { kind: 'retryable', reason: 'provider_error', status };
  }
  const parsed = errorSchema.safeParse(body);
  const detail = { status, ...(parsed.success ? { code: parsed.data.name } : {}) };
  if (status === 429) {
    if (detail.code !== undefined && QUOTA_ERRORS.has(detail.code)) return { kind: 'retryable', reason: 'quota_exceeded', status, code: detail.code };
    const wait = retryAfterMs(response.headers);
    return { kind: 'retryable', reason: 'rate_limited', ...detail, ...(wait === undefined ? {} : { retryAfterMs: wait }) };
  }
  if (status === 408) return { kind: 'retryable', reason: 'timeout', ...detail };
  if (status >= 500 || detail.code === 'concurrent_idempotent_requests') return { kind: 'retryable', reason: 'provider_error', ...detail };
  return { kind: 'permanent', reason: 'rejected', ...detail };
}

export function createResendSender({ apiKey, fetch, timeoutMs = DEFAULT_TIMEOUT_MS }: ResendOptions): EmailSender {
  return {
    async send(email) {
      if (!isSendable(email)) return { kind: 'permanent', reason: 'invalid_message' };
      try {
        const response = await fetch(SEND_URL, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(timeoutMs),
          headers: {
            authorization: `Bearer ${apiKey}`,
            'content-type': 'application/json',
            'idempotency-key': email.idempotencyKey,
            // Resend refuses a request with no User-Agent.
            'user-agent': 'notice-sender/1.0',
          },
          body: JSON.stringify({
            from: email.from,
            to: [email.to],
            reply_to: email.replyTo,
            subject: email.subject,
            html: email.html,
            text: email.text,
            headers: email.headers,
          }),
        });
        return await resultOf(response);
      } catch (error) {
        // The thrown value is dropped on purpose: it can carry the request.
        return { kind: 'retryable', reason: error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'network' };
      }
    },
  };
}
