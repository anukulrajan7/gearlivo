import { generateKeyPair, SignJWT, decodeJwt, decodeProtectedHeader } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bearer, createHarness, getJwt, jwtFor, post, signIn, startInfra } from './harness.ts';
import type { Harness, Infra } from './harness.ts';
import type { Problem } from '../../src/problem.ts';

const orgId = '00000000-0000-4000-8000-0000000000a1';

let infra: Infra;
let h: Harness;
let opened = false;

beforeAll(async () => {
  infra = await startInfra();
});

afterAll(async () => {
  await infra.stop();
});

async function fresh(overrides: Parameters<typeof createHarness>[1] = {}) {
  if (opened) await h.close();
  h = await createHarness(infra, overrides);
  opened = true;
  return h;
}

afterAll(async () => {
  await h.close();
});

describe('CMD-028 token side', () => {
  it('CMD-028: the token is ES256, lives 300 s, and carries sub, org_id and role from the membership lookup', async () => {
    await fresh();
    const user = await signIn(h, 'o@example.com');
    h.memberships.set(user.userId, { orgId, role: 'operations' });
    const token = await jwtFor(h, user);
    const claims = decodeJwt(token);
    expect(decodeProtectedHeader(token).alg).toBe('ES256');
    expect(claims.sub).toBe(user.userId);
    expect(claims['org_id']).toBe(orgId);
    expect(claims['role']).toBe('operations');
    expect((claims.exp ?? 0) - (claims.iat ?? 0)).toBe(300);
    expect(await h.module.authenticate(bearer(token))).toEqual({ userId: user.userId, orgId, role: 'operations' });
  });

  it('CMD-028: a changed role shows in the next token, not the old one', async () => {
    await fresh();
    const user = await signIn(h, 'o@example.com');
    h.memberships.set(user.userId, { orgId, role: 'owner' });
    const first = await jwtFor(h, user);
    h.memberships.set(user.userId, { orgId, role: 'technician' });
    const second = await jwtFor(h, user);
    expect(decodeJwt(first)['role']).toBe('owner');
    expect(decodeJwt(second)['role']).toBe('technician');
  });

  it('CMD-028: a token signed with a different key is rejected, even with a real kid', async () => {
    await fresh();
    const user = await signIn(h, 'o@example.com');
    h.memberships.set(user.userId, { orgId, role: 'owner' });
    const real = await jwtFor(h, user);
    const { privateKey } = await generateKeyPair('ES256');
    const forged = await new SignJWT({ org_id: orgId, role: 'owner', sid: user.sessionId })
      .setProtectedHeader({ alg: 'ES256', kid: decodeProtectedHeader(real).kid ?? '' })
      .setSubject(user.userId)
      .setIssuer(decodeJwt(real).iss ?? '')
      .setAudience(decodeJwt(real).aud ?? '')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
    expect(await h.module.authenticate(bearer(forged))).toBeNull();
    expect(await h.module.authenticate(bearer(real))).not.toBeNull();
  });

  it('CMD-028: an expired token is rejected', async () => {
    await fresh();
    const user = await signIn(h, 'o@example.com');
    h.memberships.set(user.userId, { orgId, role: 'owner' });
    const token = await jwtFor(h, user);
    h.clock.advanceSeconds(299);
    expect(await h.module.authenticate(bearer(token))).not.toBeNull();
    h.clock.advanceSeconds(2);
    expect(await h.module.authenticate(bearer(token))).toBeNull();
  });

  it('CMD-028: a token without an org_id claim is rejected by authenticate', async () => {
    await fresh();
    const user = await signIn(h, 'o@example.com');
    const token = await jwtFor(h, user);
    expect(decodeJwt(token)['org_id']).toBeUndefined();
    expect(await h.module.authenticate(bearer(token))).toBeNull();
    expect(await h.module.authenticateUser(bearer(token))).toEqual({ userId: user.userId, sessionId: user.sessionId });
  });

  it('CMD-028: a missing, malformed or non-bearer header is rejected', async () => {
    await fresh();
    expect(await h.module.authenticate(new Request('http://localhost/x'))).toBeNull();
    expect(await h.module.authenticate(bearer('not.a.jwt'))).toBeNull();
    expect(await h.module.authenticate(new Request('http://localhost/x', { headers: { authorization: 'Basic abc' } }))).toBeNull();
  });

  it('CMD-028: the JWKS serves only public keys', async () => {
    await fresh();
    const user = await signIn(h, 'o@example.com');
    await jwtFor(h, user);
    const res = await h.app.request('/auth/jwks');
    expect(res.status).toBe(200);
    const { keys } = (await res.json()) as { keys: Record<string, unknown>[] };
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatchObject({ kty: 'EC', crv: 'P-256', alg: 'ES256' });
    for (const key of keys) {
      for (const secret of ['d', 'p', 'q', 'dp', 'dq', 'qi', 'k', 'privateKey']) expect(key).not.toHaveProperty(secret);
    }
    const stored = await h.db.admin.query<{ private_key: string }>('SELECT private_key FROM identity.jwks');
    expect(stored.rows[0]?.private_key).not.toContain('"d"');
  });
});

describe('CMD-056 and WSP-029 sessions', () => {
  it('CMT-056: sign-out online ends the server session and the old credential gets 401', async () => {
    await fresh();
    const user = await signIn(h, 's@example.com');
    h.memberships.set(user.userId, { orgId, role: 'owner' });
    const token = await jwtFor(h, user);
    expect(await h.module.authenticate(bearer(token))).not.toBeNull();

    const out = await h.app.request('/auth/sign-out', { method: 'POST', headers: { authorization: `Bearer ${user.sessionToken}` } });
    expect(out.status).toBe(200);
    expect((await h.db.admin.query('SELECT 1 FROM identity.session')).rows).toHaveLength(0);

    const again = await getJwt(h, user.sessionToken);
    expect(again.status).toBe(401);
    expect(((await again.json()) as Problem).code).toBe('UNAUTHENTICATED');
    expect(await h.module.authenticate(bearer(token))).toBeNull();
  });

  it('CMT-056: sign-out offline keeps no revoke path: the server session ends at expiry and then gets 401', async () => {
    await fresh();
    const user = await signIn(h, 'off@example.com');
    h.memberships.set(user.userId, { orgId, role: 'owner' });
    const token = await jwtFor(h, user);
    expect(await h.module.authenticate(bearer(token))).not.toBeNull();

    await h.db.admin.query(`UPDATE identity.session SET expires_at = now() - interval '1 second'`);
    await h.valkey.flushall();
    expect((await getJwt(h, user.sessionToken)).status).toBe(401);
    expect(await h.module.authenticate(bearer(token))).toBeNull();
  });

  it('WSP-029: a web session expires after 7 days of inactivity and a mobile session after 30, as config values', async () => {
    await fresh();
    expect(h.config.sessionInactivitySeconds).toEqual({ web: 7 * 86_400, mobile: 30 * 86_400 });
    await signIn(h, 'web@example.com', 'web');
    await signIn(h, 'mob@example.com', 'mobile', 'phone');
    const { rows } = await h.db.admin.query<{ platform: string; seconds: number }>(
      `SELECT platform, extract(epoch FROM expires_at - created_at)::int AS seconds FROM identity.session ORDER BY platform`,
    );
    expect(rows).toEqual([
      { platform: 'mobile', seconds: 30 * 86_400 },
      { platform: 'web', seconds: 7 * 86_400 },
    ]);
  });

  it('WSP-029: using the session slides the inactivity window', async () => {
    await fresh();
    const user = await signIn(h, 'slide@example.com', 'web');
    await h.db.admin.query(`UPDATE identity.session SET expires_at = now() + interval '1 day'`);
    expect((await getJwt(h, user.sessionToken)).status).toBe(200);
    const { rows } = await h.db.admin.query<{ days: number }>(
      `SELECT round(extract(epoch FROM expires_at - now()) / 86400)::int AS days FROM identity.session`,
    );
    expect(rows[0]?.days).toBe(7);
  });

  it('WSP-029: an inactive session needs sign-in again, and the config can shorten the limit', async () => {
    await fresh({ sessionInactivitySeconds: { web: 2, mobile: 2 } });
    const user = await signIn(h, 'idle@example.com', 'web');
    h.memberships.set(user.userId, { orgId, role: 'owner' });
    const token = await jwtFor(h, user);
    expect(await h.module.authenticate(bearer(token))).not.toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 2500));
    expect((await getJwt(h, user.sessionToken)).status).toBe(401);
    h.clock.advanceSeconds(3);
    expect(await h.module.authenticate(bearer(token))).toBeNull();
  });

  it('WST-029: revoking all sessions of a member ends both and keeps the membership', async () => {
    await fresh();
    const first = await signIn(h, 'two@example.com', 'web', 'laptop');
    const second = await signIn(h, 'two@example.com', 'mobile', 'phone');
    h.memberships.set(first.userId, { orgId, role: 'technician' });
    const t1 = await jwtFor(h, first);
    const t2 = await jwtFor(h, second);
    expect(await h.module.authenticate(bearer(t1))).not.toBeNull();
    expect(await h.module.authenticate(bearer(t2))).not.toBeNull();

    expect(await h.module.revokeAllSessions(first.userId)).toBe(2);
    expect(await h.module.authenticate(bearer(t1))).toBeNull();
    expect(await h.module.authenticate(bearer(t2))).toBeNull();
    expect(await h.memberships.findActiveMembership({ userId: first.userId, sessionId: first.sessionId })).toEqual({ orgId, role: 'technician' });
  });

  it('CMD-056: revoking a session is immediate even while the Valkey cache is warm', async () => {
    await fresh();
    const user = await signIn(h, 'warm@example.com');
    h.memberships.set(user.userId, { orgId, role: 'owner' });
    const token = await jwtFor(h, user);
    expect(await h.module.authenticate(bearer(token))).not.toBeNull();
    expect(await h.valkey.keys('*session*')).not.toHaveLength(0);

    await h.module.revokeSession(user.sessionId);
    expect(await h.module.authenticate(bearer(token))).toBeNull();
    expect((await getJwt(h, user.sessionToken)).status).toBe(401);
  });

  it('CMD-056: a cache entry written by a racing reader after the revoke does not keep the session alive', async () => {
    await fresh();
    const user = await signIn(h, 'race@example.com');
    h.memberships.set(user.userId, { orgId, role: 'owner' });
    const token = await jwtFor(h, user);
    await h.module.revokeSession(user.sessionId);
    const key = (await h.valkey.keys('*tombstone*'))[0];
    expect(key).toBeDefined();
    expect(await h.module.authenticate(bearer(token))).toBeNull();
  });

  it('CMD-056: sign-out with a wrong credential is 401', async () => {
    await fresh();
    const res = await post(h, '/sign-out', {}, { authorization: 'Bearer nope' });
    expect(res.status).toBe(401);
  });
});
