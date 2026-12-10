import { createHash, randomUUID } from 'node:crypto';
import { Writable } from 'node:stream';
import { inject } from 'vitest';
import type { CommandEnvelope } from '@gearlivo/contracts';
import { classifyCommands } from '@gearlivo/contracts';
import { createTestDatabase, seedTwoOrgs } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { can, payloadHash } from '@gearlivo/domain';
import type { Clock, Role } from '@gearlivo/domain';
import { createApp } from '../../src/app.ts';
import { loadOrgSettings } from '../../src/modules/workspace/org-settings.ts';
import { createLogger } from '../../src/logger.ts';
import { createCommandBook } from '../../src/pipeline/command-book.ts';
import type { PipelineDeps } from '../../src/pipeline/deps.ts';
import type { PipelineStep } from '../../src/pipeline/context.ts';
import type { AuthenticatedActor, Authenticator } from '../../src/pipeline/authenticator.ts';
import type { RateLimiter } from '../../src/pipeline/rate-limit.ts';
import { fixtureCommands, fixtureTypes } from './fixture-commands.ts';

export const { orgA, orgB } = seedTwoOrgs();
export const userA = '00000000-0000-4000-8000-0000000000c3';
export const userB = '00000000-0000-4000-8000-0000000000c4';
export const fixedNow = new Date('2026-12-10T12:00:00.000Z');

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

// Test double for the domain hash (task T2 builds the real pure-JS one). Same contract: SHA-256 of canonical JSON.
export function testPayloadHash(payload: unknown): string {
  return createHash('sha256').update(canonical(payload)).digest('hex');
}

// Test double for domain can(): the technician role has no permissions, the others have all.
export function testCan(role: Role, _permission: string): boolean {
  return role !== 'technician';
}

export function fakeAuthenticator(tokens: Record<string, AuthenticatedActor>): Authenticator {
  return {
    authenticate: (request) => {
      const header = request.headers.get('authorization') ?? '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      return Promise.resolve(tokens[token] ?? null);
    },
  };
}

export const allowAllLimiter: RateLimiter = {
  hit: () => Promise.resolve({ allowed: true, retryAfterSeconds: 0 }),
};

export interface LogCapture {
  lines: Record<string, unknown>[];
  destination: Writable;
}

export function captureLogs(): LogCapture {
  const lines: Record<string, unknown>[] = [];
  const destination = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      for (const line of chunk.toString().split('\n')) {
        if (line.trim() !== '') lines.push(JSON.parse(line) as Record<string, unknown>);
      }
      callback();
    },
  });
  return { lines, destination };
}

export const fixtureRegistry = classifyCommands(fixtureTypes, {
  'test.effect.add': 'online-only',
  'test.effect.offline': 'offline-capable',
  'test.effect.read': 'online-only',
  'test.rates.manage': 'online-only',
});

export interface Harness {
  db: TestDatabase;
  app: ReturnType<typeof createApp>;
  logs: LogCapture;
  steps: PipelineStep[];
  tokens: Record<string, AuthenticatedActor>;
  clockRef: { now: Date };
  post(commands: unknown[], token?: string): Promise<Response>;
  close(): Promise<void>;
}

export interface HarnessOptions {
  rateLimiter?: RateLimiter;
  rateLimits?: PipelineDeps['rateLimits'];
  rateLimitFailMode?: PipelineDeps['rateLimitFailMode'];
  poolSize?: number;
  realDomain?: boolean;
}

export async function createEffectTable(db: TestDatabase): Promise<void> {
  await db.admin.query(`
    CREATE TABLE platform.test_effect (
      org_id uuid NOT NULL,
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      seq bigint GENERATED ALWAYS AS IDENTITY,
      label text NOT NULL,
      PRIMARY KEY (org_id, id)
    );
    ALTER TABLE platform.test_effect ENABLE ROW LEVEL SECURITY;
    ALTER TABLE platform.test_effect FORCE ROW LEVEL SECURITY;
    CREATE POLICY tenant_isolation ON platform.test_effect FOR ALL TO app_user
      USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
      WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);
    GRANT SELECT, INSERT ON platform.test_effect TO app_user;
  `);
}

export async function createHarness(options: HarnessOptions = {}): Promise<Harness> {
  const db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: options.poolSize ?? 12 });
  await createEffectTable(db);

  const logs = captureLogs();
  const steps: PipelineStep[] = [];
  const clockRef = { now: fixedNow };
  const clock: Clock = { now: () => clockRef.now };
  const tokens: Record<string, AuthenticatedActor> = {
    'owner-a': { userId: userA, orgId: orgA, role: 'owner' },
    'tech-a': { userId: userB, orgId: orgA, role: 'technician' },
    'ops-a': { userId: userB, orgId: orgA, role: 'operations' },
    'owner-b': { userId: userA, orgId: orgB, role: 'owner' },
  };

  const app = createApp({
    logger: createLogger({ level: 'debug', destination: logs.destination }),
    pipeline: {
      pool: db.app,
      authenticator: fakeAuthenticator(tokens),
      book: createCommandBook(fixtureRegistry, fixtureCommands),
      can: options.realDomain ? can : testCan,
      orgSettings: (_orgId, tx) => loadOrgSettings(tx),
      payloadHash: options.realDomain ? payloadHash : testPayloadHash,
      clock,
      rateLimiter: options.rateLimiter ?? allowAllLimiter,
      rateLimits: options.rateLimits,
      rateLimitFailMode: options.rateLimitFailMode,
      trace: (step) => {
        steps.push(step);
      },
    },
  });

  return {
    db,
    app,
    logs,
    steps,
    tokens,
    clockRef,
    post: (commands, token = 'owner-a') =>
      Promise.resolve(
        app.request('/v1/commands/batch', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
          body: JSON.stringify({ commands }),
        }),
      ),
    close: () => db.close(),
  };
}

export function envelope(overrides: Partial<CommandEnvelope> & { payload?: unknown } = {}): CommandEnvelope {
  const payload = overrides.payload ?? { label: 'one' };
  return {
    command_id: randomUUID(),
    org_id: orgA,
    actor_id: userA,
    device_id: 'device-1',
    type: 'test.effect.add',
    schema_version: 3,
    payload,
    payload_hash: testPayloadHash(payload),
    client_created_at: fixedNow.toISOString(),
    ...overrides,
  };
}

export async function count(db: TestDatabase, table: string, where = 'true'): Promise<number> {
  const { rows } = await db.admin.query<{ n: string }>(`SELECT count(*)::text AS n FROM ${table} WHERE ${where}`);
  return Number(rows[0]?.n);
}
