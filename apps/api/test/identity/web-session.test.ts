import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cookieValue, sessionCookieName, setCookieLine, webOrigin } from '../support/session-cookie.ts';
import { createHarness, getJwt, post, sharedInfra } from './harness.ts';
import type { Harness } from './harness.ts';
import type { Problem } from '../../src/problem.ts';

let h: Harness;

beforeAll(async () => {
  h = await createHarness(sharedInfra());
});

afterAll(async () => {
  await h.close();
});

async function webSignIn(email: string, via: 'code' | 'link' = 'code') {
  await post(h, '/code/request', { email });
  const sent = h.email.lastTo(email);
  const device = { platform: 'web', deviceId: 'laptop' };
  const headers = { origin: webOrigin };
  if (via === 'link') return post(h, '/magic-link/verify', { token: new URL(sent.link).searchParams.get('token'), ...device }, headers);
  return post(h, '/code/verify', { email, code: sent.code, ...device }, headers);
}

const withCookie = (res: Response, headers: Record<string, string> = {}) => ({ cookie: `${sessionCookieName}=${cookieValue(res) ?? ''}`, ...headers });
const call = (path: string, headers: Record<string, string>) => Promise.resolve(h.app.request(`/auth${path}`, { method: 'POST', headers }));

describe('CMT-055 web session cookie', () => {
  it('CMT-055: code verify with platform=web sets an HttpOnly, Secure, SameSite=Strict cookie with Path and Max-Age, and the body has no credential', async () => {
    const res = await webSignIn('web@example.com');
    expect(res.status).toBe(200);
    const line = setCookieLine(res) ?? '';
    expect(line).toMatch(/HttpOnly/i);
    expect(line).toMatch(/Secure/i);
    expect(line).toMatch(/SameSite=Strict/i);
    expect(line).toMatch(/Path=\/auth(;|$)/);
    expect(line).toMatch(/Max-Age=604800/);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).not.toHaveProperty('sessionToken');
    expect(JSON.stringify(body)).not.toContain(decodeURIComponent(cookieValue(res) ?? 'x'));
    expect(body).toHaveProperty('user');
  });

  it('CMT-055: link verify with platform=web sets the same cookie', async () => {
    const res = await webSignIn('link@example.com', 'link');
    expect(res.status).toBe(200);
    expect(setCookieLine(res)).toMatch(/HttpOnly/i);
    expect(await res.json()).not.toHaveProperty('sessionToken');
  });

  it('CMT-055: the Secure flag can be turned off for local development only through the option', async () => {
    const local = await createHarness(sharedInfra(), {}, { cookieSecure: false });
    try {
      const requested = await post(local, '/code/request', { email: 'dev@example.com' });
      expect(requested.status).toBe(200);
      const res = await post(local, '/code/verify', { email: 'dev@example.com', code: local.email.lastTo('dev@example.com').code, platform: 'web', deviceId: 'd' }, { origin: webOrigin });
      expect(setCookieLine(res)).not.toMatch(/Secure/i);
    } finally {
      await local.close();
    }
  });

  it('CMT-055: mobile still gets the credential in the body and no cookie', async () => {
    await post(h, '/code/request', { email: 'phone@example.com' });
    const res = await post(h, '/code/verify', { email: 'phone@example.com', code: h.email.lastTo('phone@example.com').code, platform: 'mobile', deviceId: 'pixel' });
    expect(((await res.json()) as { sessionToken: string }).sessionToken).toBeTruthy();
    expect(setCookieLine(res)).toBeUndefined();
  });

  it('CMT-055: /auth/token accepts the cookie from an allowed origin and returns a JWT', async () => {
    const signed = await webSignIn('tok@example.com');
    const res = await call('/token', withCookie(signed, { origin: webOrigin }));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { token: string }).token).toBeTruthy();
  });

  it('CMT-055: web sign-in with no Origin, a foreign Origin or Origin null is 403 with no Set-Cookie, on both verify routes', async () => {
    await post(h, '/code/request', { email: 'login-csrf@example.com' });
    const sent = h.email.lastTo('login-csrf@example.com');
    const token = new URL(sent.link).searchParams.get('token');
    const device = { platform: 'web', deviceId: 'laptop' };
    for (const headers of [{}, { origin: 'https://evil.example' }, { origin: 'null' }]) {
      const code = await post(h, '/code/verify', { email: 'login-csrf@example.com', code: sent.code, ...device }, headers);
      expect(code.status).toBe(403);
      expect(setCookieLine(code)).toBeUndefined();
      const link = await post(h, '/magic-link/verify', { token, ...device }, headers);
      expect(link.status).toBe(403);
      expect(setCookieLine(link)).toBeUndefined();
    }
    const ok = await post(h, '/code/verify', { email: 'login-csrf@example.com', code: sent.code, ...device }, { origin: webOrigin });
    expect(ok.status).toBe(200);
    expect(setCookieLine(ok)).toMatch(/HttpOnly/i);
  });

  it('CMT-055: a verify body that is not application/json is 415 and sets no cookie', async () => {
    await post(h, '/code/request', { email: 'plain@example.com' });
    const body = JSON.stringify({ email: 'plain@example.com', code: h.email.lastTo('plain@example.com').code, platform: 'web', deviceId: 'laptop' });
    for (const path of ['/code/verify', '/magic-link/verify']) {
      const res = await Promise.resolve(h.app.request(`/auth${path}`, { method: 'POST', headers: { 'content-type': 'text/plain', origin: webOrigin }, body }));
      expect(res.status).toBe(415);
      expect(setCookieLine(res)).toBeUndefined();
    }
  });

  it('WSP-029: an active web user past 7 days since sign-in still gets a token and a cookie with a fresh Max-Age; an idle one gets 401', async () => {
    const signed = await webSignIn('sliding@example.com');
    const week = 7 * 86_400;
    h.clock.advanceSeconds(4 * 86_400);
    const first = await call('/token', withCookie(signed, { origin: webOrigin }));
    expect(first.status).toBe(200);
    expect(setCookieLine(first)).toMatch(/Max-Age=604800/);
    expect(setCookieLine(first)).toMatch(/HttpOnly/i);
    h.clock.advanceSeconds(4 * 86_400);
    const second = await call('/token', withCookie(signed, { origin: webOrigin }));
    expect(second.status).toBe(200);
    expect(setCookieLine(second)).toMatch(new RegExp(`Max-Age=${String(week)}`));
    h.clock.advanceSeconds(week + 60);
    await h.db.admin.query(`UPDATE identity.session SET expires_at = now() - interval '1 second'`);
    await h.valkey.flushdb();
    const idle = await call('/token', withCookie(signed, { origin: webOrigin }));
    expect(idle.status).toBe(401);
    expect(setCookieLine(idle)).toBeUndefined();
  });

  it('CMT-055: a cookie request with no Origin, a wrong Origin or Origin null is 403 and mints nothing', async () => {
    const signed = await webSignIn('csrf@example.com');
    for (const headers of [{}, { origin: 'https://evil.example' }, { origin: 'null' }]) {
      const res = await call('/token', withCookie(signed, headers));
      expect(res.status).toBe(403);
      expect(res.headers.get('content-type')).toBe('application/problem+json');
      expect(((await res.json()) as Problem).code).toBe('FORBIDDEN');
    }
    expect((await call('/sign-out', withCookie(signed, { origin: 'https://evil.example' }))).status).toBe(403);
    expect((await call('/token', withCookie(signed, { origin: webOrigin }))).status).toBe(200);
  });

  it('STD-TEST-26: with no credential at all /auth/token and /auth/sign-out are 401', async () => {
    expect((await call('/token', { origin: webOrigin })).status).toBe(401);
    expect((await call('/sign-out', { origin: webOrigin })).status).toBe(401);
    expect((await call('/token', { origin: webOrigin, cookie: `${sessionCookieName}=garbage` })).status).toBe(401);
  });

  it('CMT-056: sign-out with the cookie ends the server session, clears the cookie, and the old credential gets 401', async () => {
    const signed = await webSignIn('out@example.com');
    const out = await call('/sign-out', withCookie(signed, { origin: webOrigin }));
    expect(out.status).toBe(200);
    expect(setCookieLine(out)).toMatch(/Max-Age=0/);
    expect((await call('/token', withCookie(signed, { origin: webOrigin }))).status).toBe(401);
    expect((await getJwt(h, decodeURIComponent(cookieValue(signed) ?? ''))).status).toBe(401);
  });

  it('CMT-056: a bearer request needs no Origin (mobile is not browser-driven)', async () => {
    await post(h, '/code/request', { email: 'bearer@example.com' });
    const res = await post(h, '/code/verify', { email: 'bearer@example.com', code: h.email.lastTo('bearer@example.com').code, platform: 'mobile', deviceId: 'pixel' });
    const { sessionToken } = (await res.json()) as { sessionToken: string };
    expect((await getJwt(h, sessionToken)).status).toBe(200);
  });
});
