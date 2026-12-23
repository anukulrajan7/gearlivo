import { orgNoticeCatalogue, orgNoticeTypes } from '@gearlivo/contracts';
import { describe, expect, it } from 'vitest';
import { composeNoticeEmail } from '../src/message.ts';
import type { NoticeEmailInput } from '../src/message.ts';
import type { OutgoingEmail } from '../src/port.ts';
import { createResendSender } from '../src/resend.ts';
import { addresses, optOutUrl, rendered, sender } from './helpers.ts';

const NOTICE_ID = '0198c0de-0000-7000-8000-000000000001';
const KEY = 're_test_key_do_not_leak';

const inputFor = (type: (typeof orgNoticeTypes)[number], over: Partial<NoticeEmailInput> = {}): NoticeEmailInput => ({
  noticeId: NOTICE_ID,
  attemptNo: 2,
  to: 'buyer@customer.example',
  sender,
  addresses,
  notice: rendered(type),
  ...over,
});

function emailFor(type: (typeof orgNoticeTypes)[number], over: Partial<NoticeEmailInput> = {}): OutgoingEmail {
  const result = composeNoticeEmail(inputFor(type, over));
  if (!result.ok) throw new Error(result.error.field);
  return result.value;
}

function fakeFetch(answer: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  return {
    calls,
    fetch: async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return answer();
    },
  };
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) => () => new Response(JSON.stringify(body), { status, headers });

const sendWith = (answer: () => Response | Promise<Response>, email = emailFor('rental_reserved')) =>
  createResendSender({ apiKey: KEY, fetch: fakeFetch(answer).fetch }).send(email);

describe('NTF-016 / NTT-018: the Resend request', () => {
  it('carries the key, From, Reply-To and both parts, and nothing about tracking', async () => {
    const fake = fakeFetch(json(200, { id: 'msg-1' }));
    const email = emailFor('rental_reserved');
    await createResendSender({ apiKey: KEY, fetch: fake.fetch }).send(email);
    const [call] = fake.calls;
    expect(call?.url).toBe('https://api.resend.com/emails');
    expect(call?.init.method).toBe('POST');
    expect(call?.init.headers).toMatchObject({ authorization: `Bearer ${KEY}`, 'idempotency-key': `${NOTICE_ID}:2`, 'content-type': 'application/json' });
    expect((call?.init.headers as Record<string, string>)['user-agent']).toBeTruthy();
    expect(JSON.parse(call?.init.body as string)).toEqual({
      from: '"Acme Rentals via Gearlivo" <no-reply@notice-mail.example>',
      to: ['buyer@customer.example'],
      reply_to: 'accounts@acme.example',
      subject: email.subject,
      html: email.html,
      text: email.text,
      headers: { 'List-Unsubscribe': `<${optOutUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    });
  });

  it.each(orgNoticeTypes)('%s goes from the right subdomain and carries unsubscribe headers only if optional', (type) => {
    const email = emailFor(type);
    const signIn = type === 'otp' || type === 'member_invite';
    expect(email.from.endsWith(`<${signIn ? addresses.signIn : addresses.notice}>`)).toBe(true);
    expect(Object.keys(email.headers)).toEqual(orgNoticeCatalogue[type].optOut ? ['List-Unsubscribe', 'List-Unsubscribe-Post'] : []);
  });

  it('NTF-016: quotes a hostile display name so it cannot add an address or a header', () => {
    const { from } = emailFor('otp', { sender: { ...sender, displayName: 'A" <x@evil.example>, \\B' } });
    expect(from).toBe('"A\\" x@evil.example, \\\\B via Gearlivo" <no-reply@login-mail.example>');
  });

  it.each([
    ['to', { to: 'a@customer.example\r\nBcc: x@evil.example' }],
    ['replyTo', { sender: { ...sender, replyTo: 'a@acme.example\n' } }],
    ['from', { addresses: { ...addresses, notice: 'not-an-address' } }],
    ['displayName', { sender: { ...sender, displayName: 'A\r\nBcc: y@evil.example' } }],
    ['displayName', { sender: { ...sender, displayName: 'Acme\u202e' } }],
    ['footerAddress', { sender: { ...sender, footerAddress: 'www.evil.example' } }],
    ['supportPhone', { sender: { ...sender, supportPhone: 'evil.example/pay' } }],
    ['noticeId', { noticeId: 'a\r\nb' }],
    ['attemptNo', { attemptNo: 0 }],
  ] as const)('NTF-016: refuses a bad %s without repeating it', (field, over) => {
    expect(composeNoticeEmail(inputFor('rental_reserved', over))).toEqual({ ok: false, error: { code: 'INVALID_EMAIL_INPUT', field } });
  });

  it.each(['subject', 'from', 'to', 'replyTo', 'idempotencyKey'] as const)('NTF-016: sends nothing when %s has a line break', async (field) => {
    const fake = fakeFetch(json(200, { id: 'msg-1' }));
    const result = await createResendSender({ apiKey: KEY, fetch: fake.fetch }).send({ ...emailFor('otp'), [field]: 'a\r\nBcc: x@evil.example' });
    expect(result).toEqual({ kind: 'permanent', reason: 'invalid_message' });
    expect(fake.calls).toEqual([]);
  });

  it('NTF-016: takes an idempotency key of 256 characters and sends nothing for 257 or none', async () => {
    const fake = fakeFetch(json(200, { id: 'msg-1' }));
    const resend = createResendSender({ apiKey: KEY, fetch: fake.fetch });
    await expect(resend.send({ ...emailFor('otp'), idempotencyKey: 'k'.repeat(256) })).resolves.toMatchObject({ kind: 'accepted' });
    for (const idempotencyKey of ['k'.repeat(257), '']) await expect(resend.send({ ...emailFor('otp'), idempotencyKey })).resolves.toEqual({ kind: 'permanent', reason: 'invalid_message' });
    expect(fake.calls).toHaveLength(1);
  });

  it('NTF-020: never follows a redirect, which would carry the key and the body elsewhere', async () => {
    const fake = fakeFetch(json(200, { id: 'msg-1' }));
    await createResendSender({ apiKey: KEY, fetch: fake.fetch }).send(emailFor('otp'));
    expect(fake.calls[0]?.init.redirect).toBe('error');
  });

  it('NTF-016: sends nothing when a custom header has a line break', async () => {
    const fake = fakeFetch(json(200, { id: 'msg-1' }));
    await createResendSender({ apiKey: KEY, fetch: fake.fetch }).send({ ...emailFor('otp'), headers: { 'X-A': 'b\nc' } });
    expect(fake.calls).toEqual([]);
  });
});

describe('NTF-017: typed results', () => {
  it('NTF-017: accepted, with the provider message id', async () => {
    await expect(sendWith(json(200, { id: 'msg-1' }))).resolves.toEqual({ kind: 'accepted', providerMessageId: 'msg-1' });
  });

  it.each([
    ['429 with its wait', json(429, { name: 'rate_limit_exceeded' }, { 'retry-after': '2' }), { kind: 'retryable', reason: 'rate_limited', status: 429, code: 'rate_limit_exceeded', retryAfterMs: 2000 }],
    ['429 with only the reset header', json(429, {}, { 'ratelimit-reset': '1' }), { kind: 'retryable', reason: 'rate_limited', status: 429, retryAfterMs: 1000 }],
    ['429 daily quota, whose one-second hint is dropped', json(429, { name: 'daily_quota_exceeded' }, { 'retry-after': '1' }), { kind: 'retryable', reason: 'quota_exceeded', status: 429, code: 'daily_quota_exceeded' }],
    ['429 monthly quota', json(429, { name: 'monthly_quota_exceeded' }, { 'ratelimit-reset': '1' }), { kind: 'retryable', reason: 'quota_exceeded', status: 429, code: 'monthly_quota_exceeded' }],
    ['429 with an empty retry-after', json(429, {}, { 'retry-after': '' }), { kind: 'retryable', reason: 'rate_limited', status: 429 }],
    ['429 with a date as retry-after', json(429, {}, { 'retry-after': 'Wed, 23 Dec 2026 10:00:00 GMT' }), { kind: 'retryable', reason: 'rate_limited', status: 429 }],
    ['429 with a negative retry-after', json(429, {}, { 'retry-after': '-1' }), { kind: 'retryable', reason: 'rate_limited', status: 429 }],
    ['429 with a zero retry-after', json(429, {}, { 'retry-after': '0' }), { kind: 'retryable', reason: 'rate_limited', status: 429, retryAfterMs: 0 }],
    ['408', () => new Response('', { status: 408 }), { kind: 'retryable', reason: 'timeout', status: 408 }],
    ['500', json(500, { name: 'application_error' }), { kind: 'retryable', reason: 'provider_error', status: 500, code: 'application_error' }],
    ['503 with no JSON', () => new Response('<html>', { status: 503 }), { kind: 'retryable', reason: 'provider_error', status: 503 }],
    ['409 in progress', json(409, { name: 'concurrent_idempotent_requests' }), { kind: 'retryable', reason: 'provider_error', status: 409, code: 'concurrent_idempotent_requests' }],
    ['409 changed payload', json(409, { name: 'invalid_idempotent_request' }), { kind: 'permanent', reason: 'rejected', status: 409, code: 'invalid_idempotent_request' }],
    ['401', json(401, { name: 'missing_api_key' }), { kind: 'permanent', reason: 'rejected', status: 401, code: 'missing_api_key' }],
    ['422', json(422, { name: 'missing_required_field' }), { kind: 'permanent', reason: 'rejected', status: 422, code: 'missing_required_field' }],
    ['200 with no id', json(200, {}), { kind: 'retryable', reason: 'provider_error', status: 200 }],
  ])('NTF-017: %s', async (_label, answer, expected) => {
    await expect(sendWith(answer)).resolves.toEqual(expected);
  });

  it('NTF-017: network error', async () => {
    await expect(sendWith(() => Promise.reject(new TypeError('fetch failed')))).resolves.toEqual({ kind: 'retryable', reason: 'network' });
  });

  it('NTF-017: timeout, through the abort signal', async () => {
    const hang = (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        const keepAlive = setTimeout(() => undefined, 1000);
        init.signal?.addEventListener('abort', () => {
          clearTimeout(keepAlive);
          reject(init.signal?.reason as Error);
        });
      });
    await expect(createResendSender({ apiKey: KEY, fetch: hang, timeoutMs: 5 }).send(emailFor('otp'))).resolves.toEqual({ kind: 'retryable', reason: 'timeout' });
  });

  it('NTF-020: no result carries an address, subject, body, code or key, even when the provider repeats them', async () => {
    const email = emailFor('otp');
    const leak = `${email.to} ${email.subject} ${email.text} ${KEY}`;
    const results = [
      await sendWith(json(422, { name: leak, message: leak }), email),
      await sendWith(json(500, { name: 'application_error', message: leak }), email),
      await sendWith(() => Promise.reject(new Error(leak)), email),
    ];
    for (const secret of [email.to, '482913', KEY, 'Gearlivo code']) expect(JSON.stringify(results)).not.toContain(secret);
  });
});
