import { describe, expect, it } from 'vitest';
import { createMemoryCredentialPort } from '../../src/core/auth/credential-port.ts';
import { createSession, decodeAccessClaims } from '../../src/core/auth/session.ts';
import { createUuidV7Generator } from '../../src/core/uuid7.ts';
import { fixedClock, orgId, respond, scriptedHttp, userA } from '../support/harness.ts';

function jwt(claims: Record<string, unknown>): string {
  const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${encode({ alg: 'EdDSA' })}.${encode(claims)}.sig`;
}

describe('session', () => {
  it('CMD-019: a failed refresh leaves the session unsigned-in for the uploader, the credential stays', async () => {
    const credentials = createMemoryCredentialPort('session-token');
    const http = scriptedHttp([respond(200, { token: jwt({ sub: userA, org_id: orgId, role: 'owner' }), expiresIn: 300 }), respond(401)]);
    const session = createSession({ http, credentials, clock: fixedClock(), deviceId: 'd', platform: 'mobile' });
    await session.restore();
    expect(session.store.getSnapshot()).toEqual({ state: 'signed-in', userId: userA, orgId, role: 'owner' });
    expect(await session.refresh()).toBe(false);
    session.markReauthRequired();
    expect(session.store.getSnapshot().state).toBe('reauth-required');
    expect(await session.getAccessToken()).toBeUndefined();
    expect(await credentials.read()).toBe('session-token');
    expect(http.requests[0]?.bearer).toBe('session-token');
  });

  it('CMD-001: command ids are UUIDv7 and sort by time', () => {
    const clock = fixedClock('2026-12-12T10:00:00.000Z');
    const ids = createUuidV7Generator(clock, { bytes: (length) => new Uint8Array(length).fill(0xab) });
    const first = ids.next();
    clock.advance(5);
    const second = ids.next();
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(second > first).toBe(true);
    expect(decodeAccessClaims('not-a-jwt').sub).toBeUndefined();
  });
});
