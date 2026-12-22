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
import { createFinanceCommands, registerFinanceReadRoutes, registerInvoiceReadRoutes } from '../../src/modules/finance/index.ts';
import { createDepositCommands, registerDepositReadRoutes } from '../../src/modules/deposits/index.ts';
import { createRentalCommands, registerRentalCancellationRoute } from '../../src/modules/rentals/index.ts';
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
export const userOwner2 = '00000000-0000-4000-8000-0000000000e5';

export type Outcome =
  | { status: 'synced'; result: Record<string, unknown> }
  | { status: 'rejected'; code: string; detail: string; problem: Extract<CommandResult, { status: 'rejected' }>['problem'] };

export interface SendOptions {
  token?: string;
  commandId?: string;
}

export const tokens: Record<string, AuthenticatedActor> = {
  'owner-a': { userId: userA, orgId: orgA, role: 'owner' },
  'owner2-a': { userId: userOwner2, orgId: orgA, role: 'owner' },
  'ops-a': { userId: userOps, orgId: orgA, role: 'operations' },
  'wh-a': { userId: userWarehouse, orgId: orgA, role: 'warehouse' },
  'tech-a': { userId: userTech, orgId: orgA, role: 'technician' },
  'owner-b': { userId: userA, orgId: orgB, role: 'owner' },
};

export const roleTokens: Record<Role, string> = { owner: 'owner-a', operations: 'ops-a', warehouse: 'wh-a', technician: 'tech-a' };

export interface RentalsHarness {
  db: TestDatabase;
  app: ReturnType<typeof createApp>;
  clockRef: { now: Date };
  send(type: string, payload: unknown, options?: SendOptions): Promise<Outcome>;
  sql(text: string, values?: unknown[]): Promise<Record<string, unknown>[]>;
  one(text: string, values?: unknown[]): Promise<string>;
  newCustomer(org?: string): Promise<{ customer: string; recipient: string }>;
  newModel(org?: string, policy?: { rate?: number; deposit?: number | null; basis?: string; from?: string }): Promise<string>;
  newUnit(model: string, org?: string, state?: string): Promise<string>;
  addMember(user: string, role: Role, org?: string): Promise<void>;
  close(): Promise<void>;
}

export interface RentalsHarnessOptions {
  rateLimiter?: RateLimiter;
  rateLimits?: PipelineDeps['rateLimits'];
}

export async function createRentalsHarness(options: RentalsHarnessOptions = {}): Promise<RentalsHarness> {
  const db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: 16 });
  for (const org of [orgA, orgB]) {
    await db.admin.query(
      `INSERT INTO identity.organization (org_id, name, timezone, business_contact_email, lifecycle_state, created_by) VALUES ($1, 'Org', 'Asia/Kolkata', 'o@x.test', 'trial', $2)`,
      [org, userA],
    );
    await db.admin.query(`INSERT INTO identity.member (org_id, user_id, email, display_name, role) VALUES ($1, $2, $3, 'owner', 'owner')`, [org, userA, `${userA}@${org}.test`]);
  }
  const clockRef = { now: fixedNow };
  const clock: Clock = { now: () => clockRef.now };
  const logs = captureLogs();
  const pipeline: PipelineDeps = {
    pool: db.app,
    authenticator: fakeAuthenticator(tokens),
    book: createCommandBook(commandRegistry, [...createCatalogCommands({ random: { bytes: (length) => randomBytes(length) } }), ...createFinanceCommands(), ...createRentalCommands(), ...createDepositCommands()]),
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
  registerInvoiceReadRoutes(app, pipeline);
  registerDepositReadRoutes(app, pipeline, logger);
  registerRentalCancellationRoute(app, pipeline);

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
    if (!first) throw new Error(`no result (HTTP ${String(res.status)}): ${JSON.stringify(body)}`);
    if (first.status === 'synced') return { status: 'synced', result: first.result };
    return { status: 'rejected', code: first.problem.code, detail: first.problem.detail, problem: first.problem };
  }

  const sql = async (text: string, values: unknown[] = []): Promise<Record<string, unknown>[]> => (await db.admin.query<Record<string, unknown>>(text, values)).rows;
  async function one(text: string, values: unknown[] = []): Promise<string> {
    const id = (await sql(text, values))[0]?.['id'];
    if (typeof id !== 'string') throw new Error(`no row for ${text}`);
    return id;
  }

  let n = 0;
  const harness: RentalsHarness = {
    db,
    app,
    clockRef,
    send,
    sql,
    one,
    close: () => db.close(),
    newCustomer: async (org = orgA) => {
      n += 1;
      const customer = await one(`INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, $2, $3, $4) RETURNING id`, [org, `Rental Co ${String(n)}`, `rental co ${String(n)}`, userA]);
      const recipient = await one(`INSERT INTO customers.recipient (org_id, customer_id, created_by) VALUES ($1, $2, $3) RETURNING id`, [org, customer, userA]);
      return { customer, recipient };
    },
    newModel: async (org = orgA, policy = {}) => {
      n += 1;
      const model = await one(`INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', $2, $3) RETURNING id`, [org, `Rental model ${String(n)}`, `dell|rental model ${String(n)}`]);
      await sql(
        `INSERT INTO finance.price_policy (org_id, model_id, rate_basis, rate_paise, expected_deposit_paise, effective_from, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [org, model, policy.basis ?? 'daily', policy.rate ?? 100_000, policy.deposit === undefined ? 500_000 : policy.deposit, policy.from ?? '2026-01-01', userA],
      );
      return model;
    },
    newUnit: async (model, org = orgA, state = 'available') => {
      n += 1;
      const id = await one(
        `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
         VALUES ($1, $2, $3, $4, $5, $6, 'available', 'A', 'catalog') RETURNING id`,
        [org, model, `GL-${String(700000 + n)}`, String(7000000000 + n), `RSER-${String(n)}`, `RSER${String(n)}`],
      );
      if (state === 'retired') await sql(`UPDATE catalog.asset_unit SET state = 'retired', retire_reason = 'end_of_life' WHERE id = $1`, [id]);
      else if (state === 'lost') await sql(`UPDATE catalog.asset_unit SET state = 'lost', state_before_lost = 'available' WHERE id = $1`, [id]);
      else if (state !== 'available') await sql('UPDATE catalog.asset_unit SET state = $2 WHERE id = $1', [id, state]);
      return id;
    },
    addMember: async (user, role, org = orgA) => {
      await sql(`INSERT INTO identity.member (org_id, user_id, email, display_name, role) VALUES ($1, $2, $3, $4, $5)`, [org, user, `${user}@${org}.test`, role, role]);
    },
  };
  return harness;
}

export function synced(outcome: Outcome): Record<string, unknown> {
  if (outcome.status !== 'synced') throw new Error(`expected synced, got ${outcome.code}: ${outcome.detail}`);
  return outcome.result;
}

export function codeOf(outcome: Outcome): string {
  return outcome.status === 'rejected' ? outcome.code : 'synced';
}

export function str(value: unknown): string {
  if (typeof value !== 'string') throw new Error(`expected string, got ${typeof value}`);
  return value;
}
