import { randomBytes, randomUUID } from 'node:crypto';
import { inject } from 'vitest';
import type { BatchResponse, CommandResult } from '@gearlivo/contracts';
import { commandRegistry } from '@gearlivo/contracts';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { can, payloadHash } from '@gearlivo/domain';
import type { Clock, Role } from '@gearlivo/domain';
import { createApp } from '../../src/app.ts';
import { createLogger } from '../../src/logger.ts';
import { createCustomerCommands } from '../../src/modules/customers/index.ts';
import { loadOrgSettings } from '../../src/modules/workspace/org-settings.ts';
import { createCommandBook } from '../../src/pipeline/command-book.ts';
import type { AuthenticatedActor } from '../../src/pipeline/authenticator.ts';
import type { RateLimiter } from '../../src/pipeline/rate-limit.ts';
import { allowAllLimiter, captureLogs, fakeAuthenticator, fixedNow, orgA, orgB, userA } from './harness.ts';
import type { LogCapture } from './harness.ts';

export { fixedNow, orgA, orgB, userA };

export const userOps = '00000000-0000-4000-8000-0000000000e1';
export const userWarehouse = '00000000-0000-4000-8000-0000000000e2';
export const userTech = '00000000-0000-4000-8000-0000000000e3';
export const userOpsB = '00000000-0000-4000-8000-0000000000e4';

export type Outcome =
  | { status: 'synced'; result: Record<string, unknown> }
  | { status: 'rejected'; code: string; detail: string; httpStatus: number };

export interface SendOptions {
  token?: string;
  commandId?: string;
}

export interface CustomersHarness {
  db: TestDatabase;
  app: ReturnType<typeof createApp>;
  logs: LogCapture;
  clockRef: { now: Date };
  limiter: { allow: boolean };
  send(type: string, payload: unknown, options?: SendOptions): Promise<Outcome>;
  post(commands: unknown[], token?: string): Promise<Response>;
  close(): Promise<void>;
}

const tokens: Record<string, AuthenticatedActor> = {
  'owner-a': { userId: userA, orgId: orgA, role: 'owner' },
  'ops-a': { userId: userOps, orgId: orgA, role: 'operations' },
  'wh-a': { userId: userWarehouse, orgId: orgA, role: 'warehouse' },
  'tech-a': { userId: userTech, orgId: orgA, role: 'technician' },
  'owner-b': { userId: userA, orgId: orgB, role: 'owner' },
  'ops-b': { userId: userOpsB, orgId: orgB, role: 'operations' },
};

export const roleTokens: Record<Role, string> = { owner: 'owner-a', operations: 'ops-a', warehouse: 'wh-a', technician: 'tech-a' };

export function envelopeFor(type: string, payload: unknown, token: string, commandId: string = randomUUID()): Record<string, unknown> {
  const actor = tokens[token];
  if (!actor) throw new Error(`unknown token ${token}`);
  return {
    command_id: commandId,
    org_id: actor.orgId,
    actor_id: actor.userId,
    device_id: 'device-1',
    type,
    schema_version: 1,
    payload,
    payload_hash: payloadHash(payload),
    client_created_at: fixedNow.toISOString(),
  };
}

export async function createCustomersHarness(options: { appPoolSize?: number } = {}): Promise<CustomersHarness> {
  const db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: options.appPoolSize ?? 16 });
  const clockRef = { now: fixedNow };
  const clock: Clock = { now: () => clockRef.now };
  const logs = captureLogs();
  const limiter = { allow: true };
  const rateLimiter: RateLimiter = {
    hit: (key, limit, windowSeconds) => (limiter.allow ? allowAllLimiter.hit(key, limit, windowSeconds) : Promise.resolve({ allowed: false, retryAfterSeconds: 7 })),
  };
  const app = createApp({
    logger: createLogger({ level: 'debug', destination: logs.destination }),
    pipeline: {
      pool: db.app,
      authenticator: fakeAuthenticator(tokens),
      book: createCommandBook(commandRegistry, createCustomerCommands({ pool: db.app, random: { bytes: (length) => randomBytes(length) } })),
      can,
      orgSettings: (_orgId, tx) => loadOrgSettings(tx),
      payloadHash,
      clock,
      rateLimiter,
    },
  });

  function post(commands: unknown[], token = 'owner-a'): Promise<Response> {
    return Promise.resolve(
      app.request('/v1/commands/batch', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ commands }),
      }),
    );
  }

  async function send(type: string, payload: unknown, options: SendOptions = {}): Promise<Outcome> {
    const res = await post([envelopeFor(type, payload, options.token ?? 'ops-a', options.commandId)], options.token ?? 'ops-a');
    const body = (await res.json()) as Partial<BatchResponse>;
    const first: CommandResult | undefined = body.results?.[0];
    if (!first) throw new Error(`no result (http ${String(res.status)}): ${JSON.stringify(body)}`);
    if (first.status === 'synced') return { status: 'synced', result: first.result };
    return { status: 'rejected', code: first.problem.code, detail: first.problem.detail, httpStatus: first.problem.status };
  }

  return { db, app, logs, clockRef, limiter, send, post, close: () => db.close() };
}
