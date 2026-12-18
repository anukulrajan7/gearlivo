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
import { createCatalogCommands } from '../../src/modules/catalog/index.ts';
import { createFinanceCommands, registerFinanceReadRoutes } from '../../src/modules/finance/index.ts';
import { loadOrgSettings } from '../../src/modules/workspace/org-settings.ts';
import { createCommandBook } from '../../src/pipeline/command-book.ts';
import type { AuthenticatedActor } from '../../src/pipeline/authenticator.ts';
import type { PipelineDeps } from '../../src/pipeline/deps.ts';
import type { RateLimiter } from '../../src/pipeline/rate-limit.ts';
import { allowAllLimiter, captureLogs, fakeAuthenticator, fixedNow, orgA, orgB, userA } from './harness.ts';

export { fixedNow, orgA, orgB, userA };

export const userOps = '00000000-0000-4000-8000-0000000000e1';
export const userWarehouse = '00000000-0000-4000-8000-0000000000e2';
export const userTech = '00000000-0000-4000-8000-0000000000e3';

export type Outcome =
  | { status: 'synced'; result: Record<string, unknown> }
  | { status: 'rejected'; code: string; detail: string; problem: Extract<CommandResult, { status: 'rejected' }>['problem'] };

export interface SendOptions {
  token?: string;
  commandId?: string;
}

export interface FinanceHarness {
  db: TestDatabase;
  app: ReturnType<typeof createApp>;
  pipeline: PipelineDeps;
  clockRef: { now: Date };
  send(type: string, payload: unknown, options?: SendOptions): Promise<Outcome>;
  preview(payload: unknown, token?: string): Promise<Response>;
  close(): Promise<void>;
}

export const tokens: Record<string, AuthenticatedActor> = {
  'owner-a': { userId: userA, orgId: orgA, role: 'owner' },
  'ops-a': { userId: userOps, orgId: orgA, role: 'operations' },
  'wh-a': { userId: userWarehouse, orgId: orgA, role: 'warehouse' },
  'tech-a': { userId: userTech, orgId: orgA, role: 'technician' },
  'owner-b': { userId: userA, orgId: orgB, role: 'owner' },
};

export const roleTokens: Record<Role, string> = { owner: 'owner-a', operations: 'ops-a', warehouse: 'wh-a', technician: 'tech-a' };

export interface FinanceHarnessOptions {
  rateLimiter?: RateLimiter;
  rateLimits?: PipelineDeps['rateLimits'];
}

export async function createFinanceHarness(options: FinanceHarnessOptions = {}): Promise<FinanceHarness> {
  const db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: 12 });
  for (const org of [orgA, orgB]) {
    await db.admin.query(
      `INSERT INTO identity.organization (org_id, name, timezone, business_contact_email, lifecycle_state, created_by) VALUES ($1, 'Org', 'Asia/Kolkata', 'o@x.test', 'trial', $2)`,
      [org, userA],
    );
  }
  const clockRef = { now: fixedNow };
  const clock: Clock = { now: () => clockRef.now };
  const logs = captureLogs();
  const pipeline: PipelineDeps = {
    pool: db.app,
    authenticator: fakeAuthenticator(tokens),
    book: createCommandBook(commandRegistry, [...createCatalogCommands({ random: { bytes: (length) => randomBytes(length) } }), ...createFinanceCommands()]),
    can,
    orgSettings: (_orgId, tx) => loadOrgSettings(tx),
    payloadHash,
    clock,
    rateLimiter: options.rateLimiter ?? allowAllLimiter,
    rateLimits: options.rateLimits,
  };
  const logger = createLogger({ level: 'error', destination: logs.destination });
  const app = createApp({ logger, pipeline });
  registerFinanceReadRoutes(app, pipeline, logger);

  async function send(type: string, payload: unknown, sendOptions: SendOptions = {}): Promise<Outcome> {
    const token = sendOptions.token ?? 'owner-a';
    const actor = tokens[token];
    if (!actor) throw new Error(`unknown token ${token}`);
    const command = {
      command_id: sendOptions.commandId ?? randomUUID(),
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

  const preview = (payload: unknown, token = 'owner-a'): Promise<Response> =>
    Promise.resolve(app.request('/v1/pricing/preview', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(payload) }));

  return { db, app, pipeline, clockRef, send, preview, close: () => db.close() };
}
