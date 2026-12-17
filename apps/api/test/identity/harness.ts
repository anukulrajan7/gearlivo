import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import type { Valkey } from 'iovalkey';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { inject, vi } from 'vitest';
import { connectTestValkey } from '../support/valkey.ts';
import { createAuthConfig } from '../../src/modules/identity/auth/config.ts';
import type { AuthConfig } from '../../src/modules/identity/auth/config.ts';
import { createCaptureEmail } from '../../src/modules/identity/auth/adapters/capture-email.ts';
import type { CaptureEmail } from '../../src/modules/identity/auth/adapters/capture-email.ts';
import { createInMemoryMemberships } from '../../src/modules/identity/auth/adapters/in-memory-memberships.ts';
import type { InMemoryMemberships } from '../../src/modules/identity/auth/adapters/in-memory-memberships.ts';
import { createAuthModule } from '../../src/modules/identity/auth/index.ts';
import { sessionTokenFrom, webOrigin } from '../support/session-cookie.ts';
import type { AuthModule } from '../../src/modules/identity/auth/index.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 240_000 });

export interface Infra {
  postgres: { adminUrl: string; appPassword: string };
}

export function sharedInfra(): Infra {
  return { postgres: { adminUrl: inject('adminUrl'), appPassword: inject('appPassword') } };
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

export async function createHarness(infra: Infra, overrides: Partial<AuthConfig> = {}, options: { trustProxyHops?: number; webOrigins?: readonly string[]; cookieSecure?: boolean } = {}): Promise<Harness> {
  const db = await createTestDatabase(infra.postgres.adminUrl, { appPassword: infra.postgres.appPassword });
  const appUrl = new URL(db.adminUrl);
  appUrl.username = 'app_user';
  appUrl.password = infra.postgres.appPassword;

  const valkey = connectTestValkey();
  await valkey.flushdb();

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
  const module = createAuthModule({ databaseUrl: appUrl.toString(), valkey, email, memberships, config, clock, trustProxyHops: options.trustProxyHops ?? 0, web: { origins: options.webOrigins ?? [webOrigin], cookieSecure: options.cookieSecure ?? true } });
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
  const verified = await post(h, '/code/verify', { email, code: sent.code, platform, deviceId }, platform === 'web' ? { origin: webOrigin } : {});
  if (verified.status !== 200) throw new Error(`code verify failed: ${String(verified.status)}`);
  const body = (await verified.clone().json()) as { user: { id: string }; session: { id: string } };
  return { sessionToken: await sessionTokenFrom(verified), userId: body.user.id, sessionId: body.session.id };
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
