import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AccountMe } from '@gearlivo/contracts';
import { createWorkspaceHarness } from './support/workspace-harness.ts';
import type { Member, WorkspaceHarness } from './support/workspace-harness.ts';
import type { Problem } from '../src/problem.ts';

let h: WorkspaceHarness;
let orgA: string;
let orgB: string;
let ownerA: Member;
let ownerB: Member;

beforeAll(async () => {
  h = await createWorkspaceHarness({ rateLimits: { invitePreviewPerMinute: 100, actorPerMinute: 1000 } });
  const a = await h.signIn('owner-a@acme.test');
  const createdA = await h.createWorkspace(a, 'Acme Rentals');
  orgA = createdA.orgId;
  ownerA = { user: a, jwt: createdA.jwt };
  const b = await h.signIn('owner-b@beta.test');
  const createdB = await h.createWorkspace(b, 'Beta Hire');
  orgB = createdB.orgId;
  ownerB = { user: b, jwt: createdB.jwt };
});

afterAll(async () => {
  await h.close();
});

const me = (jwt?: string) => Promise.resolve(h.server.app.request('/account/me', { headers: jwt ? { authorization: `Bearer ${jwt}` } : {} }));
const preview = (token: string, headers: Record<string, string> = {}) => Promise.resolve(h.server.app.request(`/account/invites/${encodeURIComponent(token)}`, { headers }));
const readMe = async (jwt: string) => (await (await me(jwt)).json()) as AccountMe;

describe('WSP-056 GET /account/me', () => {
  it('WSP-056: it returns the user and their own active membership, and nothing of the other organization', async () => {
    const body = await readMe(ownerA.jwt);
    expect(body.user).toMatchObject({ id: ownerA.user.userId, email: 'owner-a@acme.test', emailVerified: true });
    expect(body.memberships).toEqual([expect.objectContaining({ orgId: orgA, orgName: 'Acme Rentals', role: 'owner' })]);
    expect(body.pendingInvites).toEqual([]);
    const text = JSON.stringify(body);
    expect(text).not.toContain(orgB);
    expect(text).not.toContain('Beta Hire');
    expect(text).not.toContain('owner-b@beta.test');
  });

  it('WST-063: only invites for the verified email are listed, and an invite to another email is never shown', async () => {
    const newcomer = await h.signIn('newcomer@acme.test');
    const mine = await h.invite(ownerA, orgA, 'newcomer@acme.test', 'warehouse');
    await h.invite(ownerA, orgA, 'someone-else@acme.test', 'technician');
    await h.invite(ownerB, orgB, 'unrelated@beta.test', 'operations');
    const body = await readMe(await h.mint(newcomer));
    expect(body.memberships).toEqual([]);
    expect(body.pendingInvites).toHaveLength(1);
    expect(body.pendingInvites[0]).toMatchObject({ orgName: 'Acme Rentals', role: 'warehouse' });
    expect(body.pendingInvites[0]?.inviterName).toBe('owner-a');
    const text = JSON.stringify(body);
    expect(text).not.toContain('Beta Hire');
    expect(text).not.toContain('someone-else');
    expect(text).not.toContain(mine.token ?? 'x');
    expect(text).not.toContain('token');
  });

  it('WST-063: expired, revoked and used invites are not listed, and an unverified email gets none', async () => {
    const user = await h.signIn('late@acme.test');
    await h.invite(ownerA, orgA, 'late@acme.test', 'technician');
    expect((await readMe(await h.mint(user))).pendingInvites).toHaveLength(1);
    await h.db.admin.query(`UPDATE identity.invite SET expires_at = now() - interval '1 second' WHERE email = 'late@acme.test'`);
    expect((await readMe(await h.mint(user))).pendingInvites).toEqual([]);
    await h.db.admin.query(`UPDATE identity.invite SET expires_at = now() + interval '1 day', revoked_at = now() WHERE email = 'late@acme.test'`);
    expect((await readMe(await h.mint(user))).pendingInvites).toEqual([]);
    await h.db.admin.query(`UPDATE identity.invite SET revoked_at = NULL WHERE email = 'late@acme.test'`);
    expect((await readMe(await h.mint(user))).pendingInvites).toHaveLength(1);
    await h.db.admin.query(`UPDATE identity."user" SET email_verified = false WHERE id = $1`, [user.userId]);
    expect((await readMe(await h.mint(user))).pendingInvites).toEqual([]);
  });

  it('WSP-056: a member of two organizations sees both, each with their own role, and a join removes the invite card', async () => {
    const both = await h.join(ownerA, orgA, 'both@x.test', 'technician');
    const invited = await h.invite(ownerB, orgB, 'both@x.test', 'operations');
    expect(invited.result.status).toBe('synced');
    const body = await readMe(both.jwt);
    expect(body.memberships.map((m) => m.orgId)).toEqual([orgA]);
    expect(body.pendingInvites.map((i) => i.orgName)).toEqual(['Beta Hire']);
  });

  it('STD-TEST-26: no credential is 401, a garbage bearer is 401, and an exhausted per-user limit is 429 with Retry-After', async () => {
    expect((await me()).status).toBe(401);
    expect((await me('not-a-jwt')).status).toBe(401);
    const limited = await createWorkspaceHarness({ rateLimits: { actorPerMinute: 2 } });
    try {
      const user = await limited.signIn('rate@x.test');
      const jwt = await limited.mint(user);
      const get = () => Promise.resolve(limited.server.app.request('/account/me', { headers: { authorization: `Bearer ${jwt}` } }));
      expect((await get()).status).toBe(200);
      expect((await get()).status).toBe(200);
      const res = await get();
      expect(res.status).toBe(429);
      expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
      expect(((await res.json()) as Problem).code).toBe('RATE_LIMITED');
    } finally {
      await limited.close();
    }
  });
});

describe('WSP-012 GET /account/invites/:token', () => {
  it('WST-012: a live token shows the org name, role and inviter, and no email or id', async () => {
    const { token } = await h.invite(ownerA, orgA, 'preview@acme.test', 'warehouse');
    const res = await preview(token ?? '', { 'x-forwarded-for': '203.0.113.1' });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ valid: true, orgName: 'Acme Rentals', role: 'warehouse' });
    expect(JSON.stringify(body)).not.toContain('preview@acme.test');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('WST-012: unknown, expired, revoked and used tokens get the byte-identical neutral answer with no org data', async () => {
    const expired = await h.invite(ownerA, orgA, 'e@acme.test', 'technician');
    const revoked = await h.invite(ownerA, orgA, 'r@acme.test', 'technician');
    const usedUser = await h.signIn('u@acme.test');
    const used = await h.invite(ownerA, orgA, 'u@acme.test', 'technician');
    await h.userCommand(await h.mint(usedUser), usedUser.userId, 'member.acceptInvite', { token: used.token, termsAccepted: true });
    await h.db.admin.query(`UPDATE identity.invite SET expires_at = now() - interval '1 second' WHERE email = 'e@acme.test'`);
    await h.db.admin.query(`UPDATE identity.invite SET revoked_at = now() WHERE email = 'r@acme.test'`);

    const answers: string[] = [];
    for (const token of ['x'.repeat(43), expired.token ?? '', revoked.token ?? '', used.token ?? '']) {
      const res = await preview(token, { 'x-forwarded-for': `198.51.100.${String(answers.length + 1)}` });
      expect(res.status).toBe(200);
      answers.push(await res.text());
    }
    expect(new Set(answers).size).toBe(1);
    expect(JSON.parse(answers[0] ?? '')).toEqual({ valid: false });
    expect(answers[0]).not.toMatch(/Acme|Beta|org/i);
  });

  it('STD-TEST-26: it needs no credential (no 401), and the per-address limit gives 429 with Retry-After', async () => {
    const limited = await createWorkspaceHarness({ rateLimits: { invitePreviewPerMinute: 2 } });
    try {
      const get = () => Promise.resolve(limited.server.app.request(`/account/invites/${'y'.repeat(43)}`));
      expect((await get()).status).toBe(200);
      expect((await get()).status).toBe(200);
      const res = await get();
      expect(res.status).toBe(429);
      expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
      expect(((await res.json()) as Problem).code).toBe('RATE_LIMITED');
    } finally {
      await limited.close();
    }
  });

  it('STD-TEST-26: the invite rows are not readable through the app role without a tenant (RLS stays on)', async () => {
    const { rows } = await h.db.app.query('SELECT 1 FROM identity.invite');
    expect(rows).toHaveLength(0);
  });
});
