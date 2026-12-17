import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { BatchResponse, CommandResult } from '@gearlivo/contracts';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { payloadHash } from '@gearlivo/domain';
import { buildServerApp } from '../src/compose.ts';
import type { ServerApp } from '../src/compose.ts';
import { createAuthConfig, createCaptureEmail, createInMemoryMemberships } from '../src/modules/identity/auth/index.ts';
import type { CaptureEmail, InMemoryMemberships } from '../src/modules/identity/auth/index.ts';
import { createCommandBook } from '../src/pipeline/command-book.ts';
import { createEffectTable, fixtureRegistry, orgA } from './support/harness.ts';
import { sessionTokenFrom, webOrigin } from './support/session-cookie.ts';
import { fixtureCommands } from './support/fixture-commands.ts';
import { connectTestValkey } from './support/valkey.ts';
import type { Valkey } from 'iovalkey';

let db: TestDatabase;
let valkey: Valkey;
let server: ServerApp;
let email: CaptureEmail;
let memberships: InMemoryMemberships;

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  await createEffectTable(db);
  const appUrl = new URL(db.adminUrl);
  appUrl.username = 'app_user';
  appUrl.password = inject('appPassword');
  valkey = connectTestValkey();
  await valkey.flushdb();
  email = createCaptureEmail();
  memberships = createInMemoryMemberships();
  server = buildServerApp({
    pool: db.app,
    valkey,
    databaseUrl: appUrl.toString(),
    authConfig: createAuthConfig({ secret: randomBytes(32).toString('hex'), baseUrl: 'http://localhost:3000', linkBaseUrl: 'https://app.example.test/auth/link' }),
    email,
    corsOrigins: [webOrigin],
    memberships,
    book: createCommandBook(fixtureRegistry, fixtureCommands),
  });
});

afterAll(async () => {
  await server.close();
  valkey.disconnect();
  await db.close();
});

const json = { 'content-type': 'application/json' };

async function signInAndMintJwt(address: string): Promise<{ userId: string; sessionToken: string }> {
  const requested = await server.app.request('/auth/code/request', { method: 'POST', headers: json, body: JSON.stringify({ email: address }) });
  expect(requested.status).toBe(200);
  const verified = await server.app.request('/auth/code/verify', {
    method: 'POST',
    headers: { ...json, origin: webOrigin },
    body: JSON.stringify({ email: address, code: email.lastTo(address).code, platform: 'web', deviceId: 'device-1' }),
  });
  expect(verified.status).toBe(200);
  const session = (await verified.clone().json()) as { user: { id: string } };
  return { userId: session.user.id, sessionToken: await sessionTokenFrom(verified) };
}

async function mintJwt(sessionToken: string): Promise<string> {
  const res = await server.app.request('/auth/token', { method: 'POST', headers: { authorization: `Bearer ${sessionToken}` } });
  expect(res.status).toBe(200);
  return ((await res.json()) as { token: string }).token;
}

function batch(userId: string, label: string, token?: string): Promise<Response> {
  const payload = { label };
  const command = {
    command_id: randomUUID(),
    org_id: orgA,
    actor_id: userId,
    device_id: 'device-1',
    type: 'test.effect.add',
    schema_version: 3,
    payload,
    payload_hash: payloadHash(payload),
    client_created_at: new Date().toISOString(),
  };
  return Promise.resolve(
    server.app.request('/v1/commands/batch', {
      method: 'POST',
      headers: { ...json, ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ commands: [command] }),
    }),
  );
}

async function resultsOf(res: Response): Promise<CommandResult[]> {
  return ((await res.json()) as BatchResponse).results;
}

describe('server composition: auth -> pipeline', () => {
  it('a signed-in owner with a membership reaches the handler through the real can() and payloadHash()', async () => {
    const { userId, sessionToken } = await signInAndMintJwt('owner@example.test');
    memberships.set(userId, { orgId: orgA, role: 'owner' });
    const token = await mintJwt(sessionToken);
    const res = await batch(userId, 'smoke-owner', token);
    expect(res.status).toBe(200);
    expect((await resultsOf(res))[0]?.status).toBe('synced');
    const { rows } = await db.admin.query<{ n: string }>(`SELECT count(*)::text AS n FROM platform.test_effect WHERE label = 'smoke-owner'`);
    expect(rows[0]?.n).toBe('1');
  });

  it('a technician token is FORBIDDEN by the real can() and audited', async () => {
    const { userId, sessionToken } = await signInAndMintJwt('tech@example.test');
    memberships.set(userId, { orgId: orgA, role: 'technician' });
    const token = await mintJwt(sessionToken);
    const res = await batch(userId, 'smoke-tech', token);
    const [result] = await resultsOf(res);
    expect(result?.status === 'rejected' ? result.problem.code : undefined).toBe('FORBIDDEN');
    const { rows } = await db.admin.query<{ n: string }>(`SELECT count(*)::text AS n FROM platform.audit_log WHERE actor_id = $1 AND action = 'command.denied'`, [userId]);
    expect(rows[0]?.n).toBe('1');
  });

  it('a user with no membership gets a token the pipeline refuses with 401', async () => {
    const { userId, sessionToken } = await signInAndMintJwt('nomember@example.test');
    const token = await mintJwt(sessionToken);
    expect((await batch(userId, 'smoke-none', token)).status).toBe(401);
  });

  it('no token is 401', async () => {
    const res = await batch(randomUUID(), 'smoke-anon');
    expect(res.status).toBe(401);
  });
});
