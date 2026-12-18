import type { HandoverAcknowledgeLink } from '@gearlivo/contracts';

// LNK-011, LNK-028: the recipient client. It speaks only to /link/*, sends the link token in the Authorization header (never in a URL), has no session,
// no queue and no sync, and never logs or returns the token.

export interface HandoverAckView {
  readonly rentalLineId: string;
  readonly model: string;
  readonly serialLast4: string;
  readonly dueOn: string;
  readonly accessories: readonly { readonly name: string; readonly quantity: number }[];
  readonly termsVersion: string | null;
  readonly timeZone: string | null;
}

export type LinkResolveResult =
  | { readonly kind: 'valid'; readonly orgName: string; readonly expiresAt: string; readonly view: HandoverAckView }
  | { readonly kind: 'otp-required'; readonly orgName: string; readonly maskedContact: string | null }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'rate-limited'; readonly retryAfterSeconds: number }
  | { readonly kind: 'offline' }
  | { readonly kind: 'failed' };

export type LinkOtpRequestResult =
  | { readonly kind: 'sent'; readonly maskedContact: string; readonly resendInSeconds: number }
  | { readonly kind: 'contact-unavailable' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'rate-limited'; readonly retryAfterSeconds: number }
  | { readonly kind: 'offline' }
  | { readonly kind: 'failed' };

export type LinkOtpVerifyResult =
  | { readonly kind: 'granted'; readonly grant: string }
  | { readonly kind: 'wrong-code' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'rate-limited'; readonly retryAfterSeconds: number }
  | { readonly kind: 'offline' }
  | { readonly kind: 'failed' };

export type LinkAcknowledgeResult =
  | { readonly kind: 'done' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'code-required' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'already-acknowledged' }
  | { readonly kind: 'validation-failed' }
  | { readonly kind: 'rate-limited'; readonly retryAfterSeconds: number }
  | { readonly kind: 'offline' }
  | { readonly kind: 'failed' };

export interface LinkAcknowledgeInput {
  readonly commandId: string;
  readonly rentalLineId: string;
  readonly signerName: string;
  readonly acceptTerms: boolean;
  readonly grant?: string | undefined;
}

export interface LinkClient {
  resolve(token: string, grant?: string): Promise<LinkResolveResult>;
  requestOtp(token: string): Promise<LinkOtpRequestResult>;
  verifyOtp(token: string, code: string): Promise<LinkOtpVerifyResult>;
  acknowledge(token: string, input: LinkAcknowledgeInput): Promise<LinkAcknowledgeResult>;
}

export interface LinkClientOptions {
  readonly baseUrl: string;
  readonly fetchFn?: typeof fetch;
}

interface Reply {
  readonly status: number;
  readonly body: unknown;
  readonly retryAfterSeconds: number;
}

type Raw = Reply | 'offline';

const defaultRetryAfterSeconds = 60;

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function problemCode(body: unknown): string | undefined {
  return text(asRecord(body)?.['code']);
}

function parseView(value: unknown): HandoverAckView | undefined {
  const view = asRecord(value);
  const device = asRecord(view?.['device']);
  const line = text(view?.['rental_line_id']);
  const model = text(device?.['model']);
  const serial = text(device?.['serial_last4']);
  const dueOn = text(view?.['due_on']);
  const accessories = view?.['accessories'];
  if (line === undefined || model === undefined || serial === undefined || dueOn === undefined || !Array.isArray(accessories)) return undefined;
  const items: { name: string; quantity: number }[] = [];
  for (const entry of accessories as unknown[]) {
    const item = asRecord(entry);
    const name = text(item?.['name']);
    const quantity = item?.['quantity'];
    if (name === undefined || typeof quantity !== 'number') return undefined;
    items.push({ name, quantity });
  }
  const terms = view?.['terms_version'];
  return { rentalLineId: line, model, serialLast4: serial, dueOn, accessories: items, termsVersion: typeof terms === 'string' ? terms : null, timeZone: text(view?.['time_zone']) ?? null };
}

export function createLinkClient(options: LinkClientOptions): LinkClient {
  const base = options.baseUrl.replace(/\/+$/, '');
  const doFetch: typeof fetch = options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  async function send(method: 'GET' | 'POST', path: string, token: string, extra: { grant?: string | undefined; body?: unknown }): Promise<Raw> {
    const headers: Record<string, string> = { accept: 'application/json, application/problem+json', authorization: `Link ${token}` };
    if (extra.grant !== undefined) headers['x-link-grant'] = extra.grant;
    if (extra.body !== undefined) headers['content-type'] = 'application/json';
    try {
      const response = await doFetch(`${base}${path}`, {
        method,
        headers,
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        credentials: 'omit',
        ...(extra.body === undefined ? {} : { body: JSON.stringify(extra.body) }),
      });
      const raw = await response.text();
      let body: unknown;
      try {
        body = raw === '' ? undefined : JSON.parse(raw);
      } catch {
        body = undefined;
      }
      const retry = Number(response.headers.get('retry-after'));
      return { status: response.status, body, retryAfterSeconds: Number.isFinite(retry) && retry > 0 ? Math.ceil(retry) : defaultRetryAfterSeconds };
    } catch {
      return 'offline';
    }
  }

  return {
    async resolve(token, grant) {
      const raw = await send('GET', '/link/resolve', token, { grant });
      if (raw === 'offline') return { kind: 'offline' };
      if (raw.status === 404) return { kind: 'invalid' };
      if (raw.status === 429) return { kind: 'rate-limited', retryAfterSeconds: raw.retryAfterSeconds };
      const body = asRecord(raw.body);
      const org = text(asRecord(body?.['org'])?.['name']);
      if (raw.status !== 200 || body === undefined || org === undefined) return { kind: 'failed' };
      if (text(body['purpose']) !== 'handover_ack') return { kind: 'invalid' };
      if (body['status'] === 'otp_required') return { kind: 'otp-required', orgName: org, maskedContact: text(body['masked_contact']) ?? null };
      const view = parseView(body['view']);
      const expiresAt = text(body['expires_at']);
      if (body['status'] !== 'valid' || view === undefined || expiresAt === undefined) return { kind: 'failed' };
      return { kind: 'valid', orgName: org, expiresAt, view };
    },

    async requestOtp(token) {
      const raw = await send('POST', '/link/otp/request', token, { body: {} });
      if (raw === 'offline') return { kind: 'offline' };
      if (raw.status === 404) return { kind: 'invalid' };
      if (raw.status === 429) return { kind: 'rate-limited', retryAfterSeconds: raw.retryAfterSeconds };
      if (raw.status === 409 && problemCode(raw.body) === 'LINK_CONTACT_UNAVAILABLE') return { kind: 'contact-unavailable' };
      const body = asRecord(raw.body);
      const masked = text(body?.['masked_contact']);
      const resend = body?.['resend_in_seconds'];
      if (raw.status !== 200 || masked === undefined) return { kind: 'failed' };
      return { kind: 'sent', maskedContact: masked, resendInSeconds: typeof resend === 'number' ? resend : 30 };
    },

    async verifyOtp(token, code) {
      const raw = await send('POST', '/link/otp/verify', token, { body: { code } });
      if (raw === 'offline') return { kind: 'offline' };
      if (raw.status === 404) return { kind: 'invalid' };
      if (raw.status === 429) return { kind: 'rate-limited', retryAfterSeconds: raw.retryAfterSeconds };
      if (problemCode(raw.body) === 'OTP_INVALID' || problemCode(raw.body) === 'VALIDATION_FAILED') return { kind: 'wrong-code' };
      const grant = text(asRecord(raw.body)?.['grant']);
      if (raw.status !== 200 || grant === undefined) return { kind: 'failed' };
      return { kind: 'granted', grant };
    },

    async acknowledge(token, input) {
      const payload: HandoverAcknowledgeLink = { rental_line_id: input.rentalLineId, signer_name: input.signerName, ...(input.acceptTerms ? { accept_terms: true as const } : {}) };
      const raw = await send('POST', '/link/actions/handover.acknowledge', token, { grant: input.grant, body: { command_id: input.commandId, payload } });
      if (raw === 'offline') return { kind: 'offline' };
      if (raw.status === 429) return { kind: 'rate-limited', retryAfterSeconds: raw.retryAfterSeconds };
      if (raw.status === 200) return { kind: 'done' };
      const code = problemCode(raw.body);
      if (raw.status === 404 || code === 'LINK_INVALID') return { kind: 'invalid' };
      if (code === 'LINK_OTP_REQUIRED') return { kind: 'code-required' };
      if (code === 'FORBIDDEN') return { kind: 'forbidden' };
      if (code === 'INVALID_TRANSITION') return { kind: 'already-acknowledged' };
      if (code === 'VALIDATION_FAILED') return { kind: 'validation-failed' };
      return { kind: 'failed' };
    },
  };
}
