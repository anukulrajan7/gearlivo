import { randomBytes, randomUUID } from 'node:crypto';
import type { Hono } from 'hono';
import { inject } from 'vitest';
import type { BatchResponse, CommandResult } from '@gearlivo/contracts';
import { commandRegistry } from '@gearlivo/contracts';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { can, payloadHash } from '@gearlivo/domain';
import type { Role } from '@gearlivo/domain';
import { createApp } from '../../src/app.ts';
import { createLogger } from '../../src/logger.ts';
import { createActionCommands } from '../../src/modules/actions/index.ts';
import { createHandoverCommands, handoverAcknowledgeLink } from '../../src/modules/handover/index.ts';
import { createInspectionCommands } from '../../src/modules/inspection/index.ts';
import { createReturnCommands, registerDueReadRoute } from '../../src/modules/returns/index.ts';
import { createLinksModule } from '../../src/modules/links/index.ts';
import { hashOfToken } from './links-harness.ts';
import { loadOrgSettings } from '../../src/modules/workspace/org-settings.ts';
import type { AppEnv } from '../../src/pipeline/context.ts';
import { createCommandBook } from '../../src/pipeline/command-book.ts';
import type { AuthenticatedActor } from '../../src/pipeline/authenticator.ts';
import type { PipelineDeps } from '../../src/pipeline/deps.ts';
import type { RateLimiter } from '../../src/pipeline/rate-limit.ts';
import { allowAllLimiter, captureLogs, fakeAuthenticator, orgA, orgB, userA } from './harness.ts';
import { connectTestValkey } from './valkey.ts';

export { orgA, orgB, userA };

export const userOps = '00000000-0000-4000-8000-0000000000e1';
export const userWarehouse = '00000000-0000-4000-8000-0000000000e2';
export const userTech = '00000000-0000-4000-8000-0000000000e3';
export const userWarehouse2 = '00000000-0000-4000-8000-0000000000e4';

export type Outcome =
  | { status: 'synced'; result: Record<string, unknown> }
  | { status: 'rejected'; code: string; detail: string; problem: Extract<CommandResult, { status: 'rejected' }>['problem'] };

export interface Reply {
  status: number;
  json: Record<string, unknown>;
}

export interface HandoverWorld {
  org: string;
  customer: string;
  recipient: string;
  model: string;
  rental: string;
  action: string;
  lines: string[];
  assets: string[];
  serials: string[];
  businessIds: string[];
}

export interface WorldOptions {
  org?: string;
  lines?: number;
  accessories?: string[];
  assignee?: string;
  recipients?: number;
}

export interface ReturnWorldOptions extends WorldOptions {
  type?: 'RETURN' | 'COLLECT';
  startOn?: string;
  endOn?: string;
  basis?: 'daily' | 'weekly' | 'monthly';
  timezone?: string;
}

export const tokens: Record<string, AuthenticatedActor> = {
  'owner-a': { userId: userA, orgId: orgA, role: 'owner' },
  'ops-a': { userId: userOps, orgId: orgA, role: 'operations' },
  'wh-a': { userId: userWarehouse, orgId: orgA, role: 'warehouse' },
  'wh2-a': { userId: userWarehouse2, orgId: orgA, role: 'warehouse' },
  'tech-a': { userId: userTech, orgId: orgA, role: 'technician' },
  'owner-b': { userId: userA, orgId: orgB, role: 'owner' },
};

export const roleTokens: Record<Role, string> = { owner: 'owner-a', operations: 'ops-a', warehouse: 'wh-a', technician: 'tech-a' };

export interface HandoverHarness {
  db: TestDatabase;
  app: Hono<AppEnv>;
  send(type: string, payload: unknown, options?: { token?: string; commandId?: string }): Promise<Outcome>;
  sql(text: string, values?: unknown[]): Promise<Record<string, unknown>[]>;
  count(table: string, where?: string, values?: unknown[]): Promise<number>;
  world(options?: WorldOptions): Promise<HandoverWorld>;
  returnWorld(options?: ReturnWorldOptions): Promise<HandoverWorld>;
  get(path: string, token?: string): Promise<Reply>;
  scan(world: HandoverWorld, index: number, token?: string): Promise<Outcome>;
  evidence(world: HandoverWorld, index: number, kind?: 'photo' | 'signature', capturedAt?: Date): Promise<string>;
  ready(world: HandoverWorld, index: number): Promise<string>;
  ackPayload(world: HandoverWorld, index: number, extra?: Record<string, unknown>): Record<string, unknown>;
  insertLink(world: HandoverWorld, index: number): Promise<{ token: string; linkId: string }>;
  submitLink(token: string, payload: Record<string, unknown>, commandId?: string): Promise<Reply>;
  close(): Promise<void>;
}

export interface HandoverHarnessOptions {
  rateLimiter?: RateLimiter;
  rateLimits?: { actorPerMinute?: number };
}

let counter = 0;

export async function createHandoverHarness(options: HandoverHarnessOptions = {}): Promise<HandoverHarness> {
  const db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: 24 });
  for (const org of [orgA, orgB]) {
    await db.admin.query(
      `INSERT INTO identity.organization (org_id, name, timezone, business_contact_email, lifecycle_state, created_by) VALUES ($1, 'Org', 'Asia/Kolkata', 'o@x.test', 'active', $2)`,
      [org, userA],
    );
    await db.admin.query(`INSERT INTO identity.member (org_id, user_id, email, display_name, role) VALUES ($1, $2, $3, 'owner', 'owner')`, [org, userA, `${userA}@${org}.test`]);
  }
  for (const [user, role] of [
    [userOps, 'operations'],
    [userWarehouse, 'warehouse'],
    [userWarehouse2, 'warehouse'],
    [userTech, 'technician'],
  ] as const) {
    await db.admin.query(`INSERT INTO identity.member (org_id, user_id, email, display_name, role) VALUES ($1, $2, $3, $4, $5)`, [orgA, user, `${user}@example.test`, role, role]);
  }

  const valkey = connectTestValkey();
  await valkey.flushdb();
  const logs = captureLogs();
  const logger = createLogger({ level: 'error', destination: logs.destination });
  const clock = { now: () => new Date() };
  const links = createLinksModule({
    pool: db.app,
    valkey,
    clock,
    logger,
    config: { sealKey: Buffer.alloc(32, 9), baseUrl: 'https://app.example.test/l', random: { bytes: (length) => randomBytes(length) }, limits: { otpCooldownSeconds: 0 } },
    clientIp: () => '203.0.113.1',
    actions: [handoverAcknowledgeLink],
  });
  const pipeline: PipelineDeps = {
    pool: db.app,
    authenticator: fakeAuthenticator(tokens),
    book: createCommandBook(commandRegistry, [...createActionCommands(), ...createHandoverCommands(), ...createReturnCommands(), ...createInspectionCommands(), ...links.commands]),
    can,
    orgSettings: (_orgId, tx) => loadOrgSettings(tx),
    payloadHash,
    clock,
    rateLimiter: options.rateLimiter ?? allowAllLimiter,
    rateLimits: options.rateLimits,
  };
  const app = createApp({ logger, pipeline, linkRoutes: links.routes });
  registerDueReadRoute(app, pipeline);

  async function send(type: string, payload: unknown, sendOptions: { token?: string; commandId?: string } = {}): Promise<Outcome> {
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
      client_created_at: new Date().toISOString(),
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
  async function one(text: string, values: unknown[]): Promise<string> {
    const id = (await sql(text, values))[0]?.['id'];
    if (typeof id !== 'string') throw new Error(`no row for ${text}`);
    return id;
  }
  const count = async (table: string, where = 'true', values: unknown[] = []): Promise<number> => Number((await sql(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`, values))[0]?.['n']);

  // A reserved rental with n lines on n units, every line for one recipient unless options.recipients says more, and a DELIVER over all lines that is assigned and started.
  async function world(opts: WorldOptions = {}): Promise<HandoverWorld> {
    const org = opts.org ?? orgA;
    const lineCount = opts.lines ?? 1;
    counter += 1;
    const n = counter;
    const customer = await one(`INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, $2, $3, $4) RETURNING id`, [org, `HO Co ${String(n)}`, `ho co ${String(n)}`, userA]);
    const recipients: string[] = [];
    for (let i = 0; i < (opts.recipients ?? 1); i += 1) recipients.push(await one(`INSERT INTO customers.recipient (org_id, customer_id, created_by) VALUES ($1, $2, $3) RETURNING id`, [org, customer, userA]));
    const model = await one(`INSERT INTO catalog.model (org_id, category, make, name, name_key, required_accessories) VALUES ($1, 'laptop', 'Dell', $2, $3, $4::jsonb) RETURNING id`, [
      org,
      `Latitude ${String(n)}`,
      `dell|latitude ${String(n)}`,
      JSON.stringify((opts.accessories ?? []).map((name) => ({ name, quantity: 1 }))),
    ]);
    const rental = await one(
      `INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, terms_version, created_by) VALUES ($1, $2, 'reserved', 'daily', '2029-01-01', '2029-01-05', 'platform-terms-test', $3) RETURNING id`,
      [org, customer, userA],
    );
    const lines: string[] = [];
    const assets: string[] = [];
    const serials: string[] = [];
    const businessIds: string[] = [];
    for (let i = 0; i < lineCount; i += 1) {
      const serial = `HSER-${String(n)}-${String(i).padStart(3, '0')}`;
      const businessId = `GL-${String(900000 + n * 1000 + i)}`;
      const asset = await one(
        `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
         VALUES ($1, $2, $3, $4, $5, $6, 'available', 'A', 'catalog') RETURNING id`,
        [org, model, businessId, String(5000000000 + n * 1000 + i), serial, serial.replaceAll('-', '')],
      );
      await sql(`INSERT INTO catalog.movement (org_id, asset_id, to_custody_type, method, actor_id, command_id) VALUES ($1, $2, 'stock_location', 'system', $3, gen_random_uuid())`, [org, asset, userA]);
      const line = await one(
        `INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on, line_no) VALUES ($1, $2, $3, $4, '2029-01-01', '2029-01-05', $5) RETURNING id`,
        [org, rental, asset, recipients[i % recipients.length], i],
      );
      await sql(`INSERT INTO rental.reservation (org_id, rental_id, rental_line_id, asset_id, start_on, end_on, created_by) VALUES ($1, $2, $3, $4, '2029-01-01', '2029-01-05', $5)`, [org, rental, line, asset, userA]);
      lines.push(line);
      assets.push(asset);
      serials.push(serial);
      businessIds.push(businessId);
    }
    const assignee = opts.assignee ?? (org === orgA ? userWarehouse : userA);
    const ownerToken = org === orgA ? 'owner-a' : 'owner-b';
    const proposed = await send('action.propose', { type: 'DELIVER', rental_id: rental, rental_line_ids: lines, assignee_id: assignee, due_at: new Date(Date.now() + 86_400_000).toISOString() }, { token: ownerToken });
    if (proposed.status !== 'synced') throw new Error(`propose rejected: ${proposed.code} ${proposed.detail}`);
    const action = String(proposed.result['action_id']);
    if (org === orgA) {
      const started = await send('action.start', { action_id: action, expected_version: Number(proposed.result['row_version']) }, { token: assignee === userWarehouse2 ? 'wh2-a' : 'wh-a' });
      if (started.status !== 'synced') throw new Error(`start rejected: ${started.code} ${started.detail}`);
    } else {
      await sql(`UPDATE actions.smart_action SET state = 'executing' WHERE id = $1`, [action]);
    }
    return { org, customer, recipient: recipients[0] ?? '', model, rental, action, lines, assets, serials, businessIds };
  }

  // A rental that has already been handed over: every unit out with its custody at the recipient, reservations active, lines out, rental active, and a RETURN (or COLLECT)
  // over all lines that is assigned and started. The DELIVER of world() is cancelled, so the lines are free for the return action.
  async function returnWorld(opts: ReturnWorldOptions = {}): Promise<HandoverWorld> {
    const w = await world(opts);
    const startOn = opts.startOn ?? '2029-01-01';
    const endOn = opts.endOn ?? '2029-01-05';
    await sql(`UPDATE actions.smart_action SET state = 'cancelled', cancel_reason = 'withdrawn' WHERE id = $1`, [w.action]);
    await sql(`UPDATE rental.rental SET start_on = $2, end_on = $3, rate_basis = $4 WHERE id = $1`, [w.rental, startOn, endOn, opts.basis ?? 'daily']);
    await sql(`UPDATE rental.rental_line SET start_on = $2, end_on = $3, status = 'out', dispatched_at = now() WHERE rental_id = $1`, [w.rental, startOn, endOn]);
    await sql(`UPDATE rental.reservation SET start_on = $2, end_on = $3, status = 'active' WHERE rental_id = $1`, [w.rental, startOn, endOn]);
    await sql(`UPDATE rental.rental SET status = 'active' WHERE id = $1`, [w.rental]);
    await sql(`UPDATE catalog.asset_unit SET state = 'out' WHERE id = ANY($1::uuid[])`, [w.assets]);
    for (const [index, asset] of w.assets.entries()) {
      await sql(
        `INSERT INTO catalog.movement (org_id, asset_id, from_custody_type, to_custody_type, to_custody_ref, method, actor_id, command_id)
         SELECT org_id, $1, 'stock_location', 'recipient', recipient_id, 'signature', $2, gen_random_uuid() FROM rental.rental_line WHERE id = $3`,
        [asset, userA, w.lines[index]],
      );
    }
    if (opts.timezone) await sql(`UPDATE identity.organization SET timezone = $2 WHERE org_id = $1`, [w.org, opts.timezone]);
    const assignee = opts.assignee ?? (w.org === orgA ? userWarehouse : userA);
    const ownerToken = w.org === orgA ? 'owner-a' : 'owner-b';
    const proposed = await send('action.propose', { type: opts.type ?? 'RETURN', rental_id: w.rental, rental_line_ids: w.lines, assignee_id: assignee, due_at: new Date(Date.now() + 86_400_000).toISOString() }, { token: ownerToken });
    if (proposed.status !== 'synced') throw new Error(`propose rejected: ${proposed.code} ${proposed.detail}`);
    const action = String(proposed.result['action_id']);
    if (w.org === orgA) {
      const started = await send('action.start', { action_id: action, expected_version: Number(proposed.result['row_version']) }, { token: assignee === userWarehouse2 ? 'wh2-a' : 'wh-a' });
      if (started.status !== 'synced') throw new Error(`start rejected: ${started.code} ${started.detail}`);
    } else {
      await sql(`UPDATE actions.smart_action SET state = 'executing' WHERE id = $1`, [action]);
    }
    return { ...w, action };
  }

  async function get(path: string, token = 'owner-a'): Promise<Reply> {
    const res = await app.request(path, { method: 'GET', headers: token === '' ? {} : { authorization: `Bearer ${token}` } });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = {};
    }
    return { status: res.status, json };
  }

  const scan = (w: HandoverWorld, index: number, token = 'wh-a'): Promise<Outcome> =>
    send('handover.scanOut', { action_id: w.action, rental_line_id: w.lines[index], serial: w.serials[index], method: 'scan' }, { token });

  async function evidence(w: HandoverWorld, index: number, kind: 'photo' | 'signature' = 'photo', capturedAt: Date = new Date()): Promise<string> {
    const id = randomUUID();
    const hash = Buffer.alloc(32, 7);
    await sql(
      `INSERT INTO evidence.evidence_item (org_id, id, kind, step, status, rental_id, rental_line_id, action_id, storage_key, content_type, size_bytes_declared, sha256_declared, size_bytes_stored, sha256_computed,
          captured_at, captured_by, upload_expires_at, command_id)
       VALUES ($1, $2, $3, 'handover', 'stored', $4, $5, $6, $7, 'image/jpeg', 10, $8, 10, $8, $10, $9, now(), gen_random_uuid())`,
      [w.org, id, kind, w.rental, w.lines[index], w.action, `org/${w.org}/evidence/${id}/p.jpg`, hash, userA, capturedAt],
    );
    return id;
  }

  // Scan, answer every required accessory as packed, and store one photo, so the line is ready to acknowledge.
  async function ready(w: HandoverWorld, index: number): Promise<string> {
    const scanned = await scan(w, index);
    if (scanned.status !== 'synced') throw new Error(`scan rejected: ${scanned.code} ${scanned.detail}`);
    const names = (await sql(`SELECT jsonb_array_elements(required_accessories)->>'name' AS name FROM catalog.model WHERE id = $1`, [w.model])).map((row) => String(row['name']));
    if (names.length > 0) {
      const recorded = await send('handover.recordAccessories', { action_id: w.action, rental_line_id: w.lines[index], items: names.map((name) => ({ name, answer: 'packed' })) }, { token: 'wh-a' });
      if (recorded.status !== 'synced') throw new Error(`accessories rejected: ${recorded.code} ${recorded.detail}`);
    }
    await evidence(w, index);
    return String(scanned.result['scan_id']);
  }

  const ackPayload = (w: HandoverWorld, index: number, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
    action_id: w.action,
    rental_line_id: w.lines[index],
    signer_name: 'Priya Sharma',
    typed_confirmation: true,
    accept_terms: true,
    ...extra,
  });

  async function insertLink(w: HandoverWorld, index: number): Promise<{ token: string; linkId: string }> {
    counter += 1;
    const token = randomBytes(32).toString('base64url');
    const lineRows = await sql('SELECT recipient_id FROM rental.rental_line WHERE id = $1', [w.lines[index]]);
    const recipient = String(lineRows[0]?.['recipient_id']);
    const linkId = await one(
      `INSERT INTO links.secure_link (org_id, link_ref, token_hash, purpose, resource_key, scope, contact_owner_kind, contact_owner_id, requires_otp, max_uses, expires_at, issued_by, command_id, created_at)
       VALUES ($1, $2, $3, 'handover_ack', $4, $5::jsonb, 'recipient', $6, false, 1, now() + interval '72 hours', $7, gen_random_uuid(), now() - interval '1 hour') RETURNING id`,
      [
        w.org,
        `lnk_ho${String(counter)}`,
        hashOfToken(token),
        `rental_line:${w.lines[index] ?? ''}`,
        JSON.stringify({ rental_line_id: w.lines[index], rental_id: w.rental, recipient_id: recipient, operations: ['acknowledge'] }),
        recipient,
        userA,
      ],
    );
    return { token, linkId };
  }

  async function submitLink(token: string, payload: Record<string, unknown>, commandId: string = randomUUID()): Promise<Reply> {
    const res = await app.request('/link/actions/handover.acknowledge', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Link ${token}` },
      body: JSON.stringify({ command_id: commandId, payload }),
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = {};
    }
    return { status: res.status, json };
  }

  return {
    db,
    app: app as unknown as Hono<AppEnv>,
    send,
    sql,
    count,
    world,
    returnWorld,
    get,
    scan,
    evidence,
    ready,
    ackPayload,
    insertLink,
    submitLink,
    close: async () => {
      await valkey.quit();
      await db.close();
    },
  };
}

export function codeOf(outcome: Outcome): string {
  return outcome.status === 'rejected' ? outcome.code : 'synced';
}

export function synced(outcome: Outcome): Record<string, unknown> {
  if (outcome.status !== 'synced') throw new Error(`expected synced, got ${outcome.code}: ${outcome.detail}`);
  return outcome.result;
}

export function str(value: unknown): string {
  if (typeof value !== 'string') throw new Error(`expected string, got ${typeof value}`);
  return value;
}
