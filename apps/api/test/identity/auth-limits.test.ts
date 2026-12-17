import { afterEach, describe, expect, it, vi } from 'vitest';
import { webOrigin } from '../support/session-cookie.ts';
import { createHarness, post as postJson, sharedInfra } from './harness.ts';
import type { Harness } from './harness.ts';
import type { Problem } from '../../src/problem.ts';

let h: Harness | undefined;

const post = (harness: Harness, path: string, body: unknown, headers: Record<string, string> = {}) => postJson(harness, path, body, { origin: webOrigin, ...headers });

afterEach(async () => {
  vi.restoreAllMocks();
  await h?.close();
  h = undefined;
});

const platform = { platform: 'web', deviceId: 'device-1' } as const;

async function open(options: { trustProxyHops?: number } = {}): Promise<Harness> {
  h = await createHarness(sharedInfra(), {}, options);
  return h;
}

async function expectClosed(res: Response): Promise<void> {
  expect(res.status).toBe(429);
  expect(res.headers.get('content-type')).toBe('application/problem+json');
  expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
  expect(((await res.json()) as Problem).code).toBe('RATE_LIMITED');
}

describe('STD-API-25 auth endpoints fail closed when Valkey is down', () => {
  it('STD-API-25: code request answers 429 RATE_LIMITED with Retry-After, never 500, and sends no email', async () => {
    const harness = await open();
    vi.spyOn(harness.valkey, 'incr').mockRejectedValue(new Error('valkey down'));
    await expectClosed(await post(harness, '/code/request', { email: 'a@example.com' }));
    expect(harness.email.sent).toHaveLength(0);
  });

  it('STD-API-25: code verify and magic-link verify answer 429 RATE_LIMITED with Retry-After, never 500', async () => {
    const harness = await open();
    vi.spyOn(harness.valkey, 'incr').mockRejectedValue(new Error('valkey down'));
    await expectClosed(await post(harness, '/code/verify', { email: 'a@example.com', code: '123456', ...platform }));
    await expectClosed(await post(harness, '/magic-link/verify', { token: 'x'.repeat(32), ...platform }));
  });
});

describe('RB-04 verify limit per client address', () => {
  it('RB-04: the 31st verify attempt from one address in an hour is 429, and another address is not affected', async () => {
    const harness = await open({ trustProxyHops: 1 });
    const attempt = (ip: string) => post(harness, '/code/verify', { email: 'a@example.com', code: '000000', ...platform }, { 'x-forwarded-for': ip });
    for (let i = 0; i < 30; i += 1) expect((await attempt('198.51.100.7')).status).not.toBe(429);
    await expectClosed(await attempt('198.51.100.7'));
    expect((await attempt('198.51.100.8')).status).not.toBe(429);
  });
});

describe('client address for the session row (TEL-011, STD-API-25)', () => {
  async function storedIp(harness: Harness, headers: Record<string, string>, env?: unknown): Promise<string | null> {
    await post(harness, '/code/request', { email: 'a@example.com' });
    const { code } = harness.email.lastTo('a@example.com');
    const res = await harness.app.request(
      '/auth/code/verify',
      { method: 'POST', headers: { 'content-type': 'application/json', origin: webOrigin, ...headers }, body: JSON.stringify({ email: 'a@example.com', code, ...platform }) },
      env,
    );
    expect(res.status).toBe(200);
    const { rows } = await harness.db.admin.query<{ ip_address: string | null }>('SELECT ip_address FROM identity.session');
    return rows[0]?.ip_address ?? null;
  }

  it('x-forwarded-for from the client is ignored when TRUST_PROXY is off', async () => {
    const harness = await open();
    expect(await storedIp(harness, { 'x-forwarded-for': '6.6.6.6' })).toBeNull();
  });

  it('with TRUST_PROXY off the socket address is used when there is one', async () => {
    const harness = await open();
    expect(await storedIp(harness, { 'x-forwarded-for': '6.6.6.6' }, { incoming: { socket: { remoteAddress: '203.0.113.9' } } })).toBe('203.0.113.9');
  });

  it('with one trusted proxy the right-most hop is used, so a spoofed left-most entry does nothing', async () => {
    const harness = await open({ trustProxyHops: 1 });
    expect(await storedIp(harness, { 'x-forwarded-for': '6.6.6.6, 198.51.100.7' })).toBe('198.51.100.7');
  });

  it('with two trusted proxies the hop before the last one is the client', async () => {
    const harness = await open({ trustProxyHops: 2 });
    expect(await storedIp(harness, { 'x-forwarded-for': '6.6.6.6, 198.51.100.7, 10.0.0.5' })).toBe('198.51.100.7');
  });

  it('a chain shorter than the hop count, or a value that is not an address, stores nothing', async () => {
    const harness = await open({ trustProxyHops: 2 });
    expect(await storedIp(harness, { 'x-forwarded-for': '198.51.100.7' })).toBeNull();
    await harness.db.admin.query('DELETE FROM identity.session');
    expect(await storedIp(harness, { 'x-forwarded-for': 'not-an-ip, 10.0.0.5' })).toBeNull();
  });
});
