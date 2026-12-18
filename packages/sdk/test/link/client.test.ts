import { describe, expect, it, vi } from 'vitest';
import { createLinkClient } from '../../src/link/index.ts';

const token = 'tok_secret_value_0123456789abcdefghijklmnopqr';
const line = '66666666-6666-4666-8666-666666666666';

const urlOf = (input: RequestInfo | URL | undefined): string => (typeof input === 'string' ? input : input instanceof URL ? input.href : (input?.url ?? ''));
const bodyOf = (init: RequestInit | undefined): string => (typeof init?.body === 'string' ? init.body : '');

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}

function clientWith(respond: () => Response | Promise<Response>) {
  const fetchFn = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(respond()));
  return { fetchFn, client: createLinkClient({ baseUrl: 'http://api.test/', fetchFn }) };
}

const validBody = {
  status: 'valid',
  org: { name: 'Acme Rentals' },
  purpose: 'handover_ack',
  expires_at: '2026-12-25T18:29:00.000Z',
  view: { rental_line_id: line, device: { model: 'Dell Latitude 5440', serial_last4: '4821' }, due_on: '2026-12-30', accessories: [{ name: 'Charger', quantity: 1 }], terms_version: 'v3', time_zone: 'Asia/Kolkata' },
};

describe('LNK-011, LNK-028: the link client', () => {
  it('sends the token in the Authorization header only, with no cookies, and never in the URL', async () => {
    const { client, fetchFn } = clientWith(() => json(200, validBody));
    await client.resolve(token, 'grant-1');
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(urlOf(url)).toBe('http://api.test/link/resolve');
    expect(urlOf(url)).not.toContain(token);
    expect(init?.method).toBe('GET');
    expect(init?.credentials).toBe('omit');
    expect(init?.headers).toMatchObject({ authorization: `Link ${token}`, 'x-link-grant': 'grant-1' });
    expect(init?.body).toBeUndefined();
  });

  it('parses the handover_ack view', async () => {
    const { client } = clientWith(() => json(200, validBody));
    expect(await client.resolve(token)).toEqual({
      kind: 'valid',
      orgName: 'Acme Rentals',
      expiresAt: '2026-12-25T18:29:00.000Z',
      view: { rentalLineId: line, model: 'Dell Latitude 5440', serialLast4: '4821', dueOn: '2026-12-30', accessories: [{ name: 'Charger', quantity: 1 }], termsVersion: 'v3', timeZone: 'Asia/Kolkata' },
    });
  });

  it('reads the code gate, the neutral answer, the limit and a lost connection', async () => {
    expect(await clientWith(() => json(200, { status: 'otp_required', org: { name: 'Acme' }, purpose: 'handover_ack', masked_contact: 'a•••@•••.in' })).client.resolve(token)).toEqual({
      kind: 'otp-required',
      orgName: 'Acme',
      maskedContact: 'a•••@•••.in',
    });
    expect(await clientWith(() => json(404, { code: 'LINK_INVALID' })).client.resolve(token)).toEqual({ kind: 'invalid' });
    expect(await clientWith(() => json(429, { code: 'RATE_LIMITED' }, { 'retry-after': '90' })).client.resolve(token)).toEqual({ kind: 'rate-limited', retryAfterSeconds: 90 });
    expect(await clientWith(() => json(500, { code: 'INTERNAL' })).client.resolve(token)).toEqual({ kind: 'failed' });
    const down = createLinkClient({ baseUrl: 'http://api.test', fetchFn: () => Promise.reject(new TypeError('network')) });
    expect(await down.resolve(token)).toEqual({ kind: 'offline' });
  });

  it('treats another purpose or a malformed view as invalid or failed, never as data', async () => {
    expect(await clientWith(() => json(200, { ...validBody, purpose: 'vendor_upload' })).client.resolve(token)).toEqual({ kind: 'invalid' });
    expect(await clientWith(() => json(200, { ...validBody, view: { device: {} } })).client.resolve(token)).toEqual({ kind: 'failed' });
  });

  it('requests a code and reads the cooldown, the missing contact and the limit', async () => {
    const sent = clientWith(() => json(200, { masked_contact: 'a•••@•••.in', expires_in_seconds: 600, resend_in_seconds: 30 }));
    expect(await sent.client.requestOtp(token)).toEqual({ kind: 'sent', maskedContact: 'a•••@•••.in', resendInSeconds: 30 });
    expect(sent.fetchFn.mock.calls[0]?.[1]?.method).toBe('POST');
    expect(await clientWith(() => json(409, { code: 'LINK_CONTACT_UNAVAILABLE' })).client.requestOtp(token)).toEqual({ kind: 'contact-unavailable' });
    expect(await clientWith(() => json(429, { code: 'RATE_LIMITED' }, { 'retry-after': '30' })).client.requestOtp(token)).toEqual({ kind: 'rate-limited', retryAfterSeconds: 30 });
    expect(await clientWith(() => json(404, { code: 'LINK_INVALID' })).client.requestOtp(token)).toEqual({ kind: 'invalid' });
  });

  it('verifies a code: the body is only the code, a wrong code is wrong-code, the grant is returned', async () => {
    const ok = clientWith(() => json(200, { grant: 'grant-1', expires_at: '2026-12-18T12:00:00.000Z' }));
    expect(await ok.client.verifyOtp(token, '123456')).toEqual({ kind: 'granted', grant: 'grant-1' });
    expect(ok.fetchFn.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ code: '123456' }));
    expect(await clientWith(() => json(422, { code: 'OTP_INVALID' })).client.verifyOtp(token, '000000')).toEqual({ kind: 'wrong-code' });
    expect(await clientWith(() => json(429, { code: 'RATE_LIMITED' }, { 'retry-after': '3600' })).client.verifyOtp(token, '000000')).toEqual({ kind: 'rate-limited', retryAfterSeconds: 3600 });
  });

  it('acknowledges with the envelope and the grant, and maps every typed answer', async () => {
    const done = clientWith(() => json(200, { status: 'done', result: {} }));
    expect(await done.client.acknowledge(token, { commandId: 'c1', rentalLineId: line, signerName: 'Ravi', acceptTerms: true, grant: 'g' })).toEqual({ kind: 'done' });
    const [url, init] = done.fetchFn.mock.calls[0] ?? [];
    expect(urlOf(url)).toBe('http://api.test/link/actions/handover.acknowledge');
    expect(init?.headers).toMatchObject({ authorization: `Link ${token}`, 'x-link-grant': 'g' });
    expect(JSON.parse(bodyOf(init))).toEqual({ command_id: 'c1', payload: { rental_line_id: line, signer_name: 'Ravi', accept_terms: true } });

    const input = { commandId: 'c1', rentalLineId: line, signerName: 'Ravi', acceptTerms: false };
    const cases: [number, string, string][] = [
      [403, 'FORBIDDEN', 'forbidden'],
      [409, 'INVALID_TRANSITION', 'already-acknowledged'],
      [404, 'LINK_INVALID', 'invalid'],
      [401, 'LINK_OTP_REQUIRED', 'code-required'],
      [422, 'VALIDATION_FAILED', 'validation-failed'],
      [500, 'INTERNAL', 'failed'],
    ];
    for (const [status, code, kind] of cases) {
      const result = await clientWith(() => json(status, { code })).client.acknowledge(token, input);
      expect(result.kind).toBe(kind);
    }
    const noTerms = clientWith(() => json(200, {}));
    await noTerms.client.acknowledge(token, input);
    expect((JSON.parse(bodyOf(noTerms.fetchFn.mock.calls[0]?.[1])) as { payload: unknown }).payload).toEqual({ rental_line_id: line, signer_name: 'Ravi' });
  });
});
