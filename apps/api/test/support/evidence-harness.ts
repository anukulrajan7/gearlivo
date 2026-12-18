import { randomUUID } from 'node:crypto';
import { inject } from 'vitest';
import type { BatchResponse, CommandResult } from '@gearlivo/contracts';
import { commandRegistry } from '@gearlivo/contracts';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { can, payloadHash } from '@gearlivo/domain';
import type { Clock } from '@gearlivo/domain';
import { createApp } from '../../src/app.ts';
import { createLogger } from '../../src/logger.ts';
import { createEvidenceCommands, registerEvidenceReadRoute } from '../../src/modules/evidence/index.ts';
import type { StoragePort } from '../../src/modules/evidence/index.ts';
import { createS3Storage } from '../../src/modules/evidence/s3-storage.ts';
import type { S3Config } from '../../src/modules/evidence/s3-storage.ts';
import { loadOrgSettings } from '../../src/modules/workspace/org-settings.ts';
import { createCommandBook } from '../../src/pipeline/command-book.ts';
import type { AuthenticatedActor } from '../../src/pipeline/authenticator.ts';
import type { RateLimiter } from '../../src/pipeline/rate-limit.ts';
import { allowAllLimiter, captureLogs, fakeAuthenticator, fixedNow, orgA, orgB, userA } from './harness.ts';

export { fixedNow, orgA, orgB, userA };
export const userOps = '00000000-0000-4000-8000-0000000000e1';
export const userOther = '00000000-0000-4000-8000-0000000000e5';
export const userWarehouse = '00000000-0000-4000-8000-0000000000e2';

export const tokens: Record<string, AuthenticatedActor> = {
  'owner-a': { userId: userA, orgId: orgA, role: 'owner' },
  'ops-a': { userId: userOps, orgId: orgA, role: 'operations' },
  'ops-a2': { userId: userOther, orgId: orgA, role: 'operations' },
  'wh-a': { userId: userWarehouse, orgId: orgA, role: 'warehouse' },
  'owner-b': { userId: userA, orgId: orgB, role: 'owner' },
};

export type Outcome =
  | { status: 'synced'; result: Record<string, unknown> }
  | { status: 'rejected'; code: string; detail: string; problem: Extract<CommandResult, { status: 'rejected' }>['problem'] };

export interface EvidenceHarness {
  db: TestDatabase;
  app: ReturnType<typeof createApp>;
  storage: StoragePort;
  presignCalls: { count: number };
  send(type: string, payload: unknown, options?: { token?: string; commandId?: string }): Promise<Outcome>;
  get(path: string, token?: string): Promise<Response>;
  close(): Promise<void>;
}

export async function createEvidenceHarness(config: S3Config, rateLimiter: RateLimiter = allowAllLimiter): Promise<EvidenceHarness> {
  const db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: 12 });
  const real = createS3Storage(config);
  const presignCalls = { count: 0 };
  const storage: StoragePort = {
    ...real,
    presignPut: (request) => {
      presignCalls.count += 1;
      return real.presignPut(request);
    },
  };
  const clock: Clock = { now: () => fixedNow };
  const logs = captureLogs();
  const pool = db.app;
  const app = createApp({
    logger: createLogger({ level: 'error', destination: logs.destination }),
    pipeline: {
      pool,
      authenticator: fakeAuthenticator(tokens),
      book: createCommandBook(commandRegistry, createEvidenceCommands(storage)),
      can,
      orgSettings: (_orgId, tx) => loadOrgSettings(tx),
      payloadHash,
      clock,
      rateLimiter,
    },
  });
  registerEvidenceReadRoute(app, { pool, storage, clock, can });

  async function send(type: string, payload: unknown, options: { token?: string; commandId?: string } = {}): Promise<Outcome> {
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

  return {
    db,
    app,
    storage,
    presignCalls,
    send,
    get: async (path, token) => app.request(path, { headers: token === undefined ? {} : { authorization: `Bearer ${token}` } }),
    close: () => db.close(),
  };
}

let unitCounter = 0;

// A catalog unit is the simplest record evidence can hang on (step 'catalog'). Inserted as the owner of the schema, outside RLS.
export async function newAsset(db: TestDatabase, org: string): Promise<string> {
  unitCounter += 1;
  const n = unitCounter;
  const model = await db.admin.query<{ id: string }>(`INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', $2, $3) RETURNING id`, [org, `Ev ${String(n)}`, `dell|ev ${String(n)}`]);
  const unit = await db.admin.query<{ id: string }>(
    `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
     VALUES ($1, $2, $3, $4, $5, $6, 'available', 'A', 'catalog') RETURNING id`,
    [org, model.rows[0]?.id, `GL-${String(800000 + n)}`, String(6000000000 + n), `EVSER-${String(n)}`, `EVSER${String(n)}`],
  );
  return unit.rows[0]?.id ?? '';
}

// An INSPECT action on a fresh unit, moved to 'assigned' the way the actions tests do it. Inserted outside RLS.
export async function newAssignedAction(db: TestDatabase, org: string, assigneeId: string): Promise<{ actionId: string; assetId: string }> {
  const assetId = await newAsset(db, org);
  const created = await db.admin.query<{ id: string }>(
    `INSERT INTO actions.smart_action (org_id, type, state, origin, asset_id, reason_code, proposed_by) VALUES ($1, 'INSPECT', 'approved', 'operator', $2, 'periodic', $3) RETURNING id`,
    [org, assetId, userA],
  );
  const actionId = created.rows[0]?.id ?? '';
  await db.admin.query(`UPDATE actions.smart_action SET state = 'assigned', assignee_id = $2, due_at = '2026-12-12T10:00:00Z' WHERE id = $1`, [actionId, assigneeId]);
  return { actionId, assetId };
}
