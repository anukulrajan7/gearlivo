import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Problem } from '../src/problem.ts';
import { createWorkspaceHarness, envelopeFor } from './support/workspace-harness.ts';
import type { TestUser, WorkspaceHarness } from './support/workspace-harness.ts';

let h: WorkspaceHarness;
let user: TestUser;
let jwt: string;

beforeAll(async () => {
  h = await createWorkspaceHarness({ rateLimits: { credentialPerMinute: 100, actorPerMinute: 2, orgPerMinute: 100 } });
  user = await h.signIn('limits@acme.test');
  jwt = await h.mint(user);
});

afterAll(async () => {
  await h.close();
});

const send = (token: string, commands: unknown[] = []) =>
  Promise.resolve(h.server.app.request('/account/commands', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ commands }) }));

const profile = () => [envelopeFor(user.userId, undefined, 'member.acceptInvite', { token: 'x'.repeat(43), termsAccepted: true })];

describe('STD-API-25 limits on POST /account/commands', () => {
  it('RB-17: the per-user limit answers 429 RATE_LIMITED with Retry-After one over the limit', async () => {
    expect((await send(jwt, profile())).status).toBe(200);
    expect((await send(jwt, profile())).status).toBe(200);
    const limited = await send(jwt, profile());
    expect(limited.status).toBe(429);
    expect(limited.headers.get('content-type')).toBe('application/problem+json');
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(((await limited.json()) as Problem).code).toBe('RATE_LIMITED');
  });

  it('STD-API-24: the credential limit runs before authentication, so a bad token is limited without a session lookup', async () => {
    const tight = await createWorkspaceHarness({ rateLimits: { credentialPerMinute: 2, actorPerMinute: 100, orgPerMinute: 100 } });
    try {
      const attempt = () => Promise.resolve(tight.server.app.request('/account/commands', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer not-a-real-token' }, body: JSON.stringify({ commands: profile() }) }));
      expect((await attempt()).status).toBe(401);
      expect((await attempt()).status).toBe(401);
      expect((await attempt()).status).toBe(429);
    } finally {
      await tight.close();
    }
  });

  it('STD-API-25: with Valkey down the route fails closed with 429, not 200 and not 500', async () => {
    const fresh = await h.mint(user);
    const spy = vi.spyOn(h.valkey, 'eval').mockRejectedValue(new Error('valkey down'));
    try {
      const res = await send(fresh, profile());
      expect(res.status).toBe(429);
      expect(res.headers.get('retry-after')).not.toBeNull();
    } finally {
      spy.mockRestore();
    }
  });
});
