import { randomUUID } from 'node:crypto';
import { inject } from 'vitest';
import type { BatchResponse, CommandResult } from '@gearlivo/contracts';
import { commandRegistry } from '@gearlivo/contracts';
import type { PathKind } from '@gearlivo/contracts';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { can, payloadHash } from '@gearlivo/domain';
import type { Clock } from '@gearlivo/domain';
import { loadOrgSettings } from '../../src/modules/workspace/org-settings.ts';
import { createApp } from '../../src/app.ts';
import { createLogger } from '../../src/logger.ts';
import { createActionCommands } from '../../src/modules/actions/index.ts';
import { createCommandBook } from '../../src/pipeline/command-book.ts';
import type { AnyCommand } from '../../src/pipeline/define-command.ts';
import type { AuthenticatedActor } from '../../src/pipeline/authenticator.ts';
import type { LogCapture } from './harness.ts';
import { allowAllLimiter, captureLogs, fakeAuthenticator, fixedNow, orgA, orgB, userA } from './harness.ts';

export { fixedNow, orgA, orgB, userA };

export const userOps = '00000000-0000-4000-8000-0000000000e1';
export const userWarehouse = '00000000-0000-4000-8000-0000000000e2';
export const userTech = '00000000-0000-4000-8000-0000000000e3';
export const userTech2 = '00000000-0000-4000-8000-0000000000e4';

export type Outcome =
  | { status: 'synced'; result: Record<string, unknown> }
  | { status: 'rejected'; code: string; detail: string; problem: Extract<CommandResult, { status: 'rejected' }>['problem'] };

export interface ActionsHarness {
  db: TestDatabase;
  logs: LogCapture;
  app: ReturnType<typeof createApp>;
  send(type: string, payload: unknown, options?: SendOptions): Promise<Outcome>;
  actor(token: string): AuthenticatedActor;
  world(org?: string): Promise<World>;
  close(): Promise<void>;
}

export interface HarnessOptions {
  extraCommands?: readonly AnyCommand[];
  extraRegistry?: Readonly<Record<string, PathKind>>;
}

export interface SendOptions {
  token?: string;
  commandId?: string;
}

export interface World {
  org: string;
  rental: string;
  lines: [string, string, string];
  assets: [string, string, string];
}

const tokens: Record<string, AuthenticatedActor> = {
  'owner-a': { userId: userA, orgId: orgA, role: 'owner' },
  'ops-a': { userId: userOps, orgId: orgA, role: 'operations' },
  'wh-a': { userId: userWarehouse, orgId: orgA, role: 'warehouse' },
  'tech-a': { userId: userTech, orgId: orgA, role: 'technician' },
  'tech2-a': { userId: userTech2, orgId: orgA, role: 'technician' },
  'owner-b': { userId: userA, orgId: orgB, role: 'owner' },
};

export const clientNow = fixedNow;

let unit = 0;

export async function createActionsHarness(options: HarnessOptions = {}): Promise<ActionsHarness> {
  const db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: 12 });
  const clock: Clock = { now: () => fixedNow };
  const logs = captureLogs();
  const app = createApp({
    logger: createLogger({ level: 'error', destination: logs.destination }),
    pipeline: {
      pool: db.app,
      authenticator: fakeAuthenticator(tokens),
      book: createCommandBook({ ...commandRegistry, ...options.extraRegistry }, [...createActionCommands(), ...(options.extraCommands ?? [])]),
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

  async function one(sql: string, values: unknown[]): Promise<string> {
    const { rows } = await db.admin.query<{ id: string }>(sql, values);
    const id = rows[0]?.id;
    if (id === undefined) throw new Error(`no row for ${sql}`);
    return id;
  }

  // A reserved rental with three lines on three available units, plus active members of every role in org A.
  async function world(org = orgA): Promise<World> {
    const customer = await one(`INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, 'World Co', 'world co', $2) RETURNING id`, [org, userA]);
    const recipient = await one(`INSERT INTO customers.recipient (org_id, customer_id, created_by) VALUES ($1, $2, $3) RETURNING id`, [org, customer, userA]);
    const model = await one(`INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', $2, $3) RETURNING id`, [org, `M ${randomUUID()}`, randomUUID()]);
    const rental = await one(
      `INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, created_by) VALUES ($1, $2, 'reserved', 'daily', '2029-01-01', '2029-01-05', $3) RETURNING id`,
      [org, customer, userA],
    );
    const assets: string[] = [];
    const lines: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      unit += 1;
      const asset = await one(
        `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
         VALUES ($1, $2, $3, $4, $5, $6, 'available', 'A', 'catalog') RETURNING id`,
        [org, model, `GL-${String(800000 + unit)}`, String(6000000000 + unit), `ASER-${String(unit)}`, `ASER${String(unit)}`],
      );
      assets.push(asset);
      lines.push(await one(`INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on) VALUES ($1, $2, $3, $4, '2029-01-01', '2029-01-05') RETURNING id`, [org, rental, asset, recipient]));
    }
    const [l0 = '', l1 = '', l2 = ''] = lines;
    const [a0 = '', a1 = '', a2 = ''] = assets;
    return { org, rental, lines: [l0, l1, l2], assets: [a0, a1, a2] };
  }

  async function seedMembers(): Promise<void> {
    const members: [string, string, string][] = [
      [orgA, userA, 'owner'],
      [orgA, userOps, 'operations'],
      [orgA, userWarehouse, 'warehouse'],
      [orgA, userTech, 'technician'],
      [orgA, userTech2, 'technician'],
    ];
    for (const [org, user, role] of members) {
      await db.admin.query(`INSERT INTO identity.member (org_id, user_id, email, display_name, role) VALUES ($1, $2, $3, $4, $5)`, [org, user, `${user}@example.test`, role, role]);
    }
  }
  await seedMembers();

  return { db, logs, app, send, actor: (token) => {
      const found = tokens[token];
      if (!found) throw new Error(`unknown token ${token}`);
      return found;
    }, world, close: () => db.close() };
}
