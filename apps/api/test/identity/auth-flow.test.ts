import { sessionTokenFrom, webOrigin } from '../support/session-cookie.ts';
import { getAuthTables } from 'better-auth/db';
import { afterAll, describe, expect, it } from 'vitest';
import { createAuth } from '../../src/modules/identity/auth/create-auth.ts';
import { createHarness, post as postJson, signIn, sharedInfra } from './harness.ts';
import type { Harness } from './harness.ts';
import type { Problem } from '../../src/problem.ts';

let h: Harness;

const post = (harness: Harness, path: string, body: unknown, headers: Record<string, string> = {}) => postJson(harness, path, body, { origin: webOrigin, ...headers });
let opened = false;

async function fresh(overrides: Parameters<typeof createHarness>[1] = {}) {
  if (opened) await h.close();
  h = await createHarness(sharedInfra(), overrides);
  opened = true;
  return h;
}

afterAll(async () => {
  await h.close();
});

const platform = { platform: 'web', deviceId: 'device-1' } as const;

describe('WSP-001 sign-in request', () => {
  it('WST-001: a well-formed email gets one system email with a 6-digit code and a magic link, both valid 10 minutes', async () => {
    await fresh();
    const res = await post(h, '/code/request', { email: 'Asha@Example.com' });
    expect(res.status).toBe(200);
    expect(h.email.sent).toHaveLength(1);
    const sent = h.email.lastTo('asha@example.com');
    expect(sent.code).toMatch(/^\d{6}$/);
    expect(sent.link).toMatch(/^https:\/\/app\.example\.test\/auth\/link\?token=[\w-]+$/);
    expect(sent.expiresAt.getTime() - Date.now()).toBeGreaterThan(9 * 60_000);
    expect(sent.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(10 * 60_000);

    const { rows } = await h.db.admin.query<{ lifetime: string }>(
      `SELECT extract(epoch FROM expires_at - created_at)::int::text AS lifetime FROM identity.verification`,
    );
    expect(rows.map((r) => Number(r.lifetime))).toEqual([600, 600]);
  });

  it('WST-001: using the code twice fails the second time', async () => {
    await fresh();
    await post(h, '/code/request', { email: 'a@example.com' });
    const { code } = h.email.lastTo('a@example.com');
    expect((await post(h, '/code/verify', { email: 'a@example.com', code, ...platform })).status).toBe(200);
    const second = await post(h, '/code/verify', { email: 'a@example.com', code, ...platform });
    expect(second.status).toBe(422);
    expect(((await second.json()) as Problem).code).toBe('OTP_INVALID');
  });

  it('WST-001: using the link twice fails the second time', async () => {
    await fresh();
    await post(h, '/code/request', { email: 'a@example.com' });
    const token = new URL(h.email.lastTo('a@example.com').link).searchParams.get('token');
    expect((await post(h, '/magic-link/verify', { token, ...platform })).status).toBe(200);
    const second = await post(h, '/magic-link/verify', { token, ...platform });
    expect(second.status).toBe(422);
    expect(((await second.json()) as Problem).code).toBe('OTP_INVALID');
  });

  it('WST-001: a malformed email is a 400 and sends nothing', async () => {
    await fresh();
    expect((await post(h, '/code/request', { email: 'not-an-email' })).status).toBe(400);
    expect(h.email.sent).toHaveLength(0);
  });
});

describe('WSP-002 identical response', () => {
  it('WST-002: an existing and an unknown email get the same status, body and timing class', async () => {
    await fresh();
    await signIn(h, 'known@example.com');

    async function timed(email: string) {
      const started = performance.now();
      const res = await post(h, '/code/request', { email });
      return { res, ms: performance.now() - started };
    }
    const known = await timed('known@example.com');
    const unknown = await timed('nobody@example.com');
    expect(known.res.status).toBe(unknown.res.status);
    expect(await known.res.text()).toBe(await unknown.res.text());

    const knownMs: number[] = [];
    const unknownMs: number[] = [];
    for (let i = 0; i < 3; i++) {
      knownMs.push((await timed('known@example.com')).ms);
      unknownMs.push((await timed(`nobody${String(i)}@example.com`)).ms);
    }
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[1] ?? 0;
    expect(Math.abs(median(knownMs) - median(unknownMs))).toBeLessThan(150);
  });
});

describe('WSP-003 rate limits', () => {
  it('WST-003: the 6th code request in an hour is 429 with Retry-After', async () => {
    await fresh();
    for (let i = 0; i < 5; i++) expect((await post(h, '/code/request', { email: 'r@example.com' })).status).toBe(200);
    const sixth = await post(h, '/code/request', { email: 'R@example.com' });
    expect(sixth.status).toBe(429);
    expect(Number(sixth.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(((await sixth.json()) as Problem).code).toBe('RATE_LIMITED');
    expect(h.email.sent).toHaveLength(5);
    expect((await post(h, '/code/request', { email: 'other@example.com' })).status).toBe(200);
  });

  it('WST-003: after 5 wrong codes the right code no longer works', async () => {
    await fresh();
    await post(h, '/code/request', { email: 'w@example.com' });
    const { code } = h.email.lastTo('w@example.com');
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      expect((await post(h, '/code/verify', { email: 'w@example.com', code: wrong, ...platform })).status).toBe(422);
    }
    const right = await post(h, '/code/verify', { email: 'w@example.com', code, ...platform });
    expect(right.status).toBe(429);
    expect(right.headers.get('retry-after')).not.toBeNull();
    const { rows } = await h.db.admin.query('SELECT 1 FROM identity.session');
    expect(rows).toHaveLength(0);
  });
});

describe('WSP-004 session creation', () => {
  it('WST-004: a valid code for a first-time email creates a user with no membership and one session tagged with device and platform', async () => {
    await fresh();
    const signedIn = await signIn(h, 'new@example.com', 'mobile', 'pixel-7');
    const users = await h.db.admin.query<{ id: string; email: string }>('SELECT id, email FROM identity."user"');
    expect(users.rows).toEqual([{ id: signedIn.userId, email: 'new@example.com' }]);
    expect(await h.memberships.findActiveMembership({ userId: signedIn.userId, sessionId: signedIn.sessionId })).toBeUndefined();
    const sessions = await h.db.admin.query<{ platform: string; device_id: string; user_id: string }>(
      'SELECT platform, device_id, user_id FROM identity.session',
    );
    expect(sessions.rows).toEqual([{ platform: 'mobile', device_id: 'pixel-7', user_id: signedIn.userId }]);
  });

  it('WST-004: a verify call without platform and device is a 400 and creates no session', async () => {
    await fresh();
    await post(h, '/code/request', { email: 'p@example.com' });
    const { code } = h.email.lastTo('p@example.com');
    expect((await post(h, '/code/verify', { email: 'p@example.com', code })).status).toBe(400);
    expect((await h.db.admin.query('SELECT 1 FROM identity.session')).rows).toHaveLength(0);
  });

  it('WST-004: the magic link also creates the session', async () => {
    await fresh();
    await post(h, '/code/request', { email: 'link@example.com' });
    const token = new URL(h.email.lastTo('link@example.com').link).searchParams.get('token');
    const res = await post(h, '/magic-link/verify', { token, platform: 'web', deviceId: 'laptop' });
    expect(res.status).toBe(200);
    expect(await sessionTokenFrom(res)).toBeTruthy();
    expect((await h.db.admin.query('SELECT 1 FROM identity.session')).rows).toHaveLength(1);
  });
});

describe('WSP-005 invalid codes', () => {
  it('WST-005: an expired code, a used code and a wrong code each return OTP_INVALID with the same message', async () => {
    await fresh();
    await post(h, '/code/request', { email: 'e@example.com' });
    const expired = h.email.lastTo('e@example.com');
    await h.db.admin.query(`UPDATE identity.verification SET expires_at = now() - interval '1 minute'`);

    await post(h, '/code/request', { email: 'u@example.com' });
    const used = h.email.lastTo('u@example.com');
    await post(h, '/code/verify', { email: 'u@example.com', code: used.code, ...platform });

    await post(h, '/code/request', { email: 'x@example.com' });
    const wrongCode = h.email.lastTo('x@example.com').code === '123456' ? '654321' : '123456';

    const responses = await Promise.all([
      post(h, '/code/verify', { email: 'e@example.com', code: expired.code, ...platform }),
      post(h, '/code/verify', { email: 'u@example.com', code: used.code, ...platform }),
      post(h, '/code/verify', { email: 'x@example.com', code: wrongCode, ...platform }),
    ]);
    const bodies = await Promise.all(responses.map((r) => r.json() as Promise<Problem>));
    expect(responses.map((r) => r.status)).toEqual([422, 422, 422]);
    expect(bodies.map((b) => b.code)).toEqual(['OTP_INVALID', 'OTP_INVALID', 'OTP_INVALID']);
    expect(new Set(bodies.map((b) => `${b.title}|${b.detail}`)).size).toBe(1);
  });
});

describe('WSP-004 schema', () => {
  it('STD-DB-02: the tables and columns Better Auth 1.7.29 expects exist in the identity schema, and no organization tables are added', async () => {
    await fresh();
    const layer = createAuth({
      databaseUrl: 'postgres://nobody:nobody@127.0.0.1:1/none',
      config: h.config,
      clock: { now: () => new Date() },
      memberships: h.memberships,
    });
    const expected = Object.values(getAuthTables(layer.auth.options)).map((t) => ({
      table: t.modelName,
      columns: Object.entries(t.fields).map(([key, f]) => f.fieldName ?? key).concat('id'),
    }));
    await layer.pool.end();
    const { rows } = await h.db.admin.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'identity'`,
    );
    expect(expected.map((t) => t.table).sort()).toEqual(['account', 'jwks', 'session', 'user', 'verification']);
    for (const { table, columns } of expected) {
      const actual = rows.filter((r) => r.table_name === table).map((r) => r.column_name);
      for (const column of columns) expect(actual, `${table}.${column}`).toContain(column);
    }
  });
});
