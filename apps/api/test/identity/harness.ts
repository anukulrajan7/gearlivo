import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { Valkey } from 'iovalkey';
import { GenericContainer, Wait } from 'testcontainers';
import type { StartedTestContainer } from 'testcontainers';
import { createTestDatabase, startPostgres } from '@gearlivo/db/testing';
import type { PostgresHandle, TestDatabase } from '@gearlivo/db/testing';
import { vi } from 'vitest';
import { createAuthConfig } from '../../src/modules/identity/auth/config.ts';
import type { AuthConfig } from '../../src/modules/identity/auth/config.ts';
import { createCaptureEmail } from '../../src/modules/identity/auth/adapters/capture-email.ts';
import type { CaptureEmail } from '../../src/modules/identity/auth/adapters/capture-email.ts';
import { createInMemoryMemberships } from '../../src/modules/identity/auth/adapters/in-memory-memberships.ts';
import type { InMemoryMemberships } from '../../src/modules/identity/auth/adapters/in-memory-memberships.ts';
import { createAuthModule } from '../../src/modules/identity/auth/index.ts';
import type { AuthModule } from '../../src/modules/identity/auth/index.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 240_000 });

export interface Infra {
  postgres: PostgresHandle;
  valkeyContainer: StartedTestContainer;
  valkeyUrl: string;
  stop(): Promise<void>;
}

export async function startInfra(): Promise<Infra> {
  const [postgres, valkeyContainer] = await Promise.all([
    startPostgres(),
    new GenericContainer('valkey/valkey:8')
      .withExposedPorts(6379)
      .withWaitStrategy(Wait.forLogMessage(/Ready to accept connections/))
      .start(),
  ]);
  return {
    postgres,
    valkeyContainer,
    valkeyUrl: `redis://${valkeyContainer.getHost()}:${String(valkeyContainer.getMappedPort(6379))}`,
    stop: async () => {
      await Promise.all([postgres.stop(), valkeyContainer.stop()]);
    },
  };
}

export interface MutableClock {
  now(): Date;
  advanceSeconds(seconds: number): void;
}

export interface Harness {
  app: Hono;
  module: AuthModule;
  email: CaptureEmail;
  memberships: InMemoryMemberships;
  db: TestDatabase;
  valkey: Valkey;
  clock: MutableClock;
  config: AuthConfig;
  close(): Promise<void>;
}

export async function createHarness(infra: Infra, overrides: Partial<AuthConfig> = {}): Promise<Harness> {
  const db = await createTestDatabase(infra.postgres.adminUrl, { appPassword: infra.postgres.appPassword });
  const appUrl = new URL(db.adminUrl);
  appUrl.username = 'app_user';
  appUrl.password = infra.postgres.appPassword;

  const valkey = new Valkey(infra.valkeyUrl);
  await valkey.flushall();

  let offsetMs = 0;
  const clock: MutableClock = {
    now: () => new Date(Date.now() + offsetMs),
    advanceSeconds: (seconds) => {
      offsetMs += seconds * 1000;
    },
  };
  const config = createAuthConfig({
    secret: randomBytes(32).toString('hex'),
    baseUrl: 'http://localhost:3000',
    linkBaseUrl: 'https://app.example.test/auth/link',
    ...overrides,
  });
  const email = createCaptureEmail();
  const memberships = createInMemoryMemberships();
  const module = createAuthModule({ databaseUrl: appUrl.toString(), valkey, email, memberships, config, clock });
  const app = new Hono();
  app.onError((error) => {
    process.stderr.write(`${JSON.stringify(Object.entries(error))} ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
    return new Response('error', { status: 500 });
  });
  app.route('/auth', module.routes);

  return {
    app,
    module,
    email,
    memberships,
    db,
    valkey,
    clock,
    config,
    close: async () => {
      await module.close();
      valkey.disconnect();
      await db.close();
    },
  };
}

const json = { 'content-type': 'application/json' };

export function post(h: Harness, path: string, body: unknown, headers: Record<string, string> = {}): Promise<Response> {
  return Promise.resolve(h.app.request(`/auth${path}`, { method: 'POST', headers: { ...json, ...headers }, body: JSON.stringify(body) }));
}

export interface SignedIn {
  sessionToken: string;
  userId: string;
  sessionId: string;
}

export async function signIn(h: Harness, email: string, platform: 'web' | 'mobile' = 'web', deviceId = 'device-1'): Promise<SignedIn> {
  const requested = await post(h, '/code/request', { email });
  if (requested.status !== 200) throw new Error(`code request failed: ${String(requested.status)}`);
  const sent = h.email.lastTo(email);
  const verified = await post(h, '/code/verify', { email, code: sent.code, platform, deviceId });
  if (verified.status !== 200) throw new Error(`code verify failed: ${String(verified.status)}`);
  const body = (await verified.json()) as { sessionToken: string; user: { id: string }; session: { id: string } };
  return { sessionToken: body.sessionToken, userId: body.user.id, sessionId: body.session.id };
}

export async function getJwt(h: Harness, sessionToken: string): Promise<Response> {
  return Promise.resolve(h.app.request('/auth/token', { method: 'POST', headers: { authorization: `Bearer ${sessionToken}` } }));
}

export async function jwtFor(h: Harness, signedIn: SignedIn): Promise<string> {
  const res = await getJwt(h, signedIn.sessionToken);
  if (res.status !== 200) throw new Error(`token failed: ${String(res.status)}`);
  return ((await res.json()) as { token: string }).token;
}

export function bearer(token: string): Request {
  return new Request('http://localhost:3000/v1/anything', { headers: { authorization: `Bearer ${token}` } });
}
