import { randomBytes, randomUUID } from 'node:crypto';
import { inject } from 'vitest';
import type { BatchResponse, CommandResult } from '@gearlivo/contracts';
import { commandRegistry } from '@gearlivo/contracts';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { can, payloadHash } from '@gearlivo/domain';
import type { Clock, Role } from '@gearlivo/domain';
import { loadOrgSettings } from '../../src/modules/workspace/org-settings.ts';
import { createApp } from '../../src/app.ts';
import { createLogger } from '../../src/logger.ts';
import { createCatalogCommands } from '../../src/modules/catalog/index.ts';
import { createCommandBook } from '../../src/pipeline/command-book.ts';
import type { AuthenticatedActor } from '../../src/pipeline/authenticator.ts';
import { allowAllLimiter, captureLogs, fakeAuthenticator, fixedNow, orgA, orgB, userA } from './harness.ts';

export { fixedNow, orgA, orgB, userA };

export const userOps = '00000000-0000-4000-8000-0000000000e1';
export const userWarehouse = '00000000-0000-4000-8000-0000000000e2';
export const userTech = '00000000-0000-4000-8000-0000000000e3';

export type Outcome =
  | { status: 'synced'; result: Record<string, unknown> }
  | { status: 'rejected'; code: string; detail: string; problem: Extract<CommandResult, { status: 'rejected' }>['problem'] };

export interface CatalogHarness {
  db: TestDatabase;
  app: ReturnType<typeof createApp>;
  clockRef: { now: Date };
  send(type: string, payload: unknown, options?: SendOptions): Promise<Outcome>;
  close(): Promise<void>;
}

export interface SendOptions {
  token?: string;
  commandId?: string;
}

const tokens: Record<string, AuthenticatedActor> = {
  'owner-a': { userId: userA, orgId: orgA, role: 'owner' },
  'ops-a': { userId: userOps, orgId: orgA, role: 'operations' },
  'wh-a': { userId: userWarehouse, orgId: orgA, role: 'warehouse' },
  'tech-a': { userId: userTech, orgId: orgA, role: 'technician' },
  'owner-b': { userId: userA, orgId: orgB, role: 'owner' },
};

export const roleTokens: Record<Role, string> = { owner: 'owner-a', operations: 'ops-a', warehouse: 'wh-a', technician: 'tech-a' };

export async function createCatalogHarness(): Promise<CatalogHarness> {
  const db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: 12 });
  const clockRef = { now: fixedNow };
  const clock: Clock = { now: () => clockRef.now };
  const logs = captureLogs();
  const app = createApp({
    logger: createLogger({ level: 'error', destination: logs.destination }),
    pipeline: {
      pool: db.app,
      authenticator: fakeAuthenticator(tokens),
      book: createCommandBook(commandRegistry, createCatalogCommands({ random: { bytes: (length) => randomBytes(length) } })),
      can,
      orgSettings: (_orgId, tx) => loadOrgSettings(tx),
      payloadHash,
      clock,
      rateLimiter: allowAllLimiter,
    },
  });

  async function send(type: string, payload: unknown, options: SendOptions = {}): Promise<Outcome> {
    const token = options.token ?? 'owner-a';
    const actor = tokens[token];
    if (!actor) throw new Error(`unknown token ${token}`);
    const command = {
      command_id: options.commandId ?? randomUUID(),
      org_id: actor.orgId,
      actor_id: actor.userId,
      device_id: 'device-1',
      type,
      schema_version: 1,
      payload,
      payload_hash: payloadHash(payload),
      client_created_at: fixedNow.toISOString(),
    };
    const res = await app.request('/v1/commands/batch', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ commands: [command] }),
    });
    const body = (await res.json()) as Partial<BatchResponse>;
    const first = body.results?.[0];
    if (!first) throw new Error(`no result: ${JSON.stringify(body)}`);
    if (first.status === 'synced') return { status: 'synced', result: first.result };
    return { status: 'rejected', code: first.problem.code, detail: first.problem.detail, problem: first.problem };
  }

  return { db, app, clockRef, send, close: () => db.close() };
}
