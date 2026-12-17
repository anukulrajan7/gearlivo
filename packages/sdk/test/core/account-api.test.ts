import { describe, expect, it } from 'vitest';
import { createAccountApi } from '../../src/core/account/account-api.ts';
import { createMemoryCredentialPort } from '../../src/core/auth/credential-port.ts';
import { createSession } from '../../src/core/auth/session.ts';
import { fixedClock, respond, scriptedHttp, networkError } from '../support/harness.ts';

const meBody = {
  user: { id: '00000000-0000-4000-8000-00000000000a', email: 'a@acme.in', name: 'A', emailVerified: true },
  memberships: [],
  pendingInvites: [],
};

function api(script: Parameters<typeof scriptedHttp>[0]) {
  const http = scriptedHttp(script);
  const clock = fixedClock();
  const session = createSession({ http, credentials: createMemoryCredentialPort('cookie'), clock, deviceId: 'd', platform: 'web' });
  return { http, session, api: createAccountApi({ http, session }) };
}

function jwt(sub: string): string {
  const encode = (value: object): string => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${encode({ alg: 'none' })}.${encode({ sub })}.sig`;
}

describe('account api', () => {
  it('WSP-035: me reads /account/me with the access token', async () => {
    const t = api([respond(200, { token: jwt('u1'), expiresIn: 300 }), respond(200, meBody)]);
    await t.session.restore();
    const result = await t.api.me();
    expect(result.kind).toBe('ok');
    expect(t.http.requests[1]).toMatchObject({ method: 'GET', path: '/account/me', bearer: expect.any(String) as string });
  });

  it('WSP-035: me is unauthenticated without a session', async () => {
    const t = api([]);
    expect(await t.api.me()).toEqual({ kind: 'unauthenticated' });
    expect(t.http.requests).toHaveLength(0);
  });

  it('WSP-035: a body that does not match the contract is unavailable', async () => {
    const t = api([respond(200, { token: jwt('u1'), expiresIn: 300 }), respond(200, { nope: true })]);
    await t.session.restore();
    expect(await t.api.me()).toEqual({ kind: 'unavailable' });
  });

  it('WSP-012: the invite preview sends no credential and answers the neutral invalid body', async () => {
    const t = api([respond(200, { valid: false })]);
    expect(await t.api.invitePreview('tok/en')).toEqual({ kind: 'ok', preview: { valid: false } });
    expect(t.http.requests[0]).toMatchObject({ method: 'GET', path: '/account/invites/tok%2Fen' });
    expect(t.http.requests[0]?.bearer).toBeUndefined();
  });

  it('SHL-029: client config is read and a network failure is unavailable', async () => {
    const config = { min_app_version: { android: '0.0.0', ios: '0.0.0', web: '1.2.0' } };
    expect(await api([respond(200, config)]).api.clientConfig()).toEqual({ kind: 'ok', config });
    expect(await api([networkError]).api.clientConfig()).toEqual({ kind: 'unavailable' });
  });
});
