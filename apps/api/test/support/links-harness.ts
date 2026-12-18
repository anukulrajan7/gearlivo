import { createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Hono } from 'hono';
import { inject } from 'vitest';
import { z } from 'zod';
import type { BatchResponse, CommandResult } from '@gearlivo/contracts';
import { commandRegistry } from '@gearlivo/contracts';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { can, payloadHash } from '@gearlivo/domain';
import type { Role } from '@gearlivo/domain';
import { createApp } from '../../src/app.ts';
import { createLogger } from '../../src/logger.ts';
import { createLinksModule, defineLinkCommand, defaultLinkLimits } from '../../src/modules/links/index.ts';
import type { AnyLinkCommand, LinkLimits } from '../../src/modules/links/index.ts';
import { deriveLinkKeys } from '../../src/modules/links/crypto.ts';
import type { LinkLimiter } from '../../src/modules/links/limiter.ts';
import { fail } from '../../src/modules/links/shared.ts';
import { loadOrgSettings } from '../../src/modules/workspace/org-settings.ts';
import type { AppEnv } from '../../src/pipeline/context.ts';
import { createCommandBook } from '../../src/pipeline/command-book.ts';
import type { AuthenticatedActor } from '../../src/pipeline/authenticator.ts';
import type { RateLimiter } from '../../src/pipeline/rate-limit.ts';
import { allowAllLimiter, captureLogs, fakeAuthenticator, orgA, orgB, userA } from './harness.ts';
import type { LogCapture } from './harness.ts';
import { connectTestValkey } from './valkey.ts';

export { orgA, orgB, userA };

export const userOps = '00000000-0000-4000-8000-0000000000e1';
export const userWarehouse = '00000000-0000-4000-8000-0000000000e2';
export const userTech = '00000000-0000-4000-8000-0000000000e3';
export const userOpsB = '00000000-0000-4000-8000-0000000000e4';

export const sealMaster = Buffer.alloc(32, 9);
export const baseUrl = 'https://app.example.test/l';

export interface World {
  org: string;
  customer: string;
  recipient: string;
  contactVersion: string;
  model: string;
  asset: string;
  rental: string;
  line: string;
  email: string;
  serial: string;
}

export type Outcome =
  | { status: 'synced'; result: Record<string, unknown> }
  | { status: 'rejected'; code: string; detail: string; problem: Extract<CommandResult, { status: 'rejected' }>['problem'] };

export interface Issued {
  token: string;
  linkRef: string;
  linkId: string;
  result: Record<string, unknown>;
}

export interface Reply {
  status: number;
  headers: Headers;
  json: Record<string, unknown>;
  text: string;
}

export interface LinksHarnessOptions {
  limits?: Partial<LinkLimits>;
  limiter?: LinkLimiter;
  staffLimiter?: RateLimiter;
  actions?: readonly AnyLinkCommand[];
}

// A consuming handover.acknowledge for tests: it writes one row into the test effect table, so a rolled back submit leaves nothing behind.
export const testAcknowledge = defineLinkCommand({
  type: 'handover.acknowledge',
  purpose: 'handover_ack',
  operation: 'acknowledge',
  consumes: true,
  schema: z.strictObject({ label: z.string().min(1).max(40).default('ack'), reject: z.boolean().optional(), explode: z.boolean().optional() }),
  effects: async ({ tx, orgId, input }) => {
    if (input.reject === true) return fail('VALIDATION_FAILED', 'Invalid fields: label');
    if (input.explode === true) throw new Error('boom');
    await tx.query('INSERT INTO platform.test_effect (org_id, label) VALUES ($1, $2)', [orgId, input.label]);
    return { ok: true, value: { label: input.label } };
  },
});

export interface LinksHarness {
  db: TestDatabase;
  app: Hono<AppEnv>;
  clockRef: { now: Date };
  logs: LogCapture;
  world(org?: string, options?: { verified?: boolean; email?: string; lineStatus?: string }): Promise<World>;
  changeVerifiedEmail(world: World, email: string): Promise<void>;
  eraseContact(world: World): Promise<void>;
  send(type: string, payload: unknown, options?: { token?: string; commandId?: string }): Promise<Outcome>;
  issue(world: World, overrides?: Record<string, unknown>, token?: string): Promise<Issued>;
  get(path: string, headers?: Record<string, string>): Promise<Reply>;
  post(path: string, body: unknown, headers?: Record<string, string>): Promise<Reply>;
  resolve(token: string, headers?: Record<string, string>): Promise<Reply>;
  requestCode(token: string, headers?: Record<string, string>): Promise<Reply>;
  verify(token: string, code: string, headers?: Record<string, string>): Promise<Reply>;
  submit(token: string, payload?: Record<string, unknown>, options?: { commandId?: string; grant?: string; headers?: Record<string, string> }): Promise<Reply>;
  codeFor(linkId: string, nth?: number): Promise<string>;
  passOtp(world: World, issued: Issued): Promise<string>;
  insertLink(world: World, overrides?: Record<string, unknown>): Promise<{ token: string; linkRef: string; linkId: string }>;
  count(table: string, where?: string, values?: unknown[]): Promise<number>;
  resetLimits(): Promise<void>;
  close(): Promise<void>;
}

const tokens: Record<string, AuthenticatedActor> = {
  'owner-a': { userId: userA, orgId: orgA, role: 'owner' },
  'ops-a': { userId: userOps, orgId: orgA, role: 'operations' },
  'wh-a': { userId: userWarehouse, orgId: orgA, role: 'warehouse' },
  'tech-a': { userId: userTech, orgId: orgA, role: 'technician' },
  'ops-b': { userId: userOpsB, orgId: orgB, role: 'operations' },
};

export const roleTokens: Record<Role, string> = { owner: 'owner-a', operations: 'ops-a', warehouse: 'wh-a', technician: 'tech-a' };

let counter = 0;

export function hashOfToken(token: string): Buffer {
  return createHash('sha256').update(Buffer.from(token, 'base64url')).digest();
}

export function openSealed(field: 'url' | 'code', sealed: string): string {
  const keys = deriveLinkKeys(sealMaster);
  const [, iv, body] = sealed.split('.');
  const raw = Buffer.from(body ?? '', 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', keys.seal, Buffer.from(iv ?? '', 'base64url'));
  decipher.setAAD(Buffer.from(`gearlivo:link:v1:${field}`));
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([decipher.update(raw.subarray(0, raw.length - 16)), decipher.final()]).toString('utf8');
}

export function tokenOfUrl(url: unknown): string {
  if (typeof url !== 'string') throw new Error('no url in result');
  return url.slice(baseUrl.length + 1);
}

export async function createLinksHarness(options: LinksHarnessOptions = {}): Promise<LinksHarness> {
  const db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: 20 });
  await db.admin.query(`
    CREATE TABLE platform.test_effect (
      org_id uuid NOT NULL,
      id uuid NOT NULL DEFAULT gen_random_uuid(),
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
  for (const [org, name, zone] of [
    [orgA, 'Acme Rentals', 'Asia/Kolkata'],
    [orgB, 'Beta Hire', 'Asia/Kolkata'],
  ] as const) {
    await db.admin.query(
      `INSERT INTO identity.organization (org_id, name, timezone, business_contact_email, lifecycle_state, created_by) VALUES ($1, $2, $3, 'owner@example.test', 'active', $4)`,
      [org, name, zone, userA],
    );
  }

  const valkey = connectTestValkey();
  await valkey.flushdb();
  const logs = captureLogs();
  const logger = createLogger({ level: 'debug', destination: logs.destination });
  const clockRef = { now: new Date() };
  const clock = { now: () => clockRef.now };

  const module = createLinksModule({
    pool: db.app,
    valkey,
    clock,
    logger,
    config: { sealKey: sealMaster, baseUrl, random: { bytes: (length) => randomBytes(length) }, limits: { otpCooldownSeconds: 0, ...options.limits } },
    clientIp: (c) => c.req.header('x-test-ip') ?? '203.0.113.1',
    ...(options.actions ? { actions: options.actions } : { actions: [testAcknowledge] }),
    ...(options.limiter ? { limiter: options.limiter } : {}),
  });
  const app = createApp({
    logger,
    pipeline: {
      pool: db.app,
      authenticator: fakeAuthenticator(tokens),
      book: createCommandBook(commandRegistry, module.commands),
      can,
      orgSettings: (_orgId, tx) => loadOrgSettings(tx),
      payloadHash,
      clock,
      rateLimiter: options.staffLimiter ?? allowAllLimiter,
    },
    linkRoutes: module.routes,
  });

  async function exec<T>(sql: string, values: unknown[] = []): Promise<T[]> {
    const { rows } = await db.admin.query<T & Record<string, unknown>>(sql, values);
    return rows;
  }

  async function world(org = orgA, opts: { verified?: boolean; email?: string; lineStatus?: string } = {}): Promise<World> {
    counter += 1;
    const n = counter;
    const email = opts.email ?? `priya${String(n)}@example.test`;
    const [customer] = await exec<{ id: string }>(`INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, $2, $3, $4) RETURNING id`, [org, `Customer ${String(n)}`, `customer ${String(n)}`, userA]);
    const [recipient] = await exec<{ id: string }>(`INSERT INTO customers.recipient (org_id, customer_id, created_by) VALUES ($1, $2, $3) RETURNING id`, [org, customer?.id, userA]);
    const [version] = await exec<{ id: string }>(
      `INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, proposed_by, command_id) VALUES ($1, 'recipient', $2, 'Priya', $3, $4, gen_random_uuid()) RETURNING id`,
      [org, recipient?.id, email, userA],
    );
    if (opts.verified !== false) await exec(`INSERT INTO customers.contact_event (org_id, contact_version_id, kind) VALUES ($1, $2, 'verified')`, [org, version?.id]);
    const [model] = await exec<{ id: string }>(`INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', $2, $3) RETURNING id`, [org, `Latitude ${String(n)}`, `dell|latitude ${String(n)}`]);
    const serial = `SER-${String(n).padStart(4, '0')}-4821`;
    const [asset] = await exec<{ id: string }>(
      `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
       VALUES ($1, $2, $3, $4, $5, $6, 'available', 'A', 'catalog') RETURNING id`,
      [org, model?.id, `GL-${String(800000 + n)}`, String(6000000000 + n), serial, serial.replaceAll('-', '')],
    );
    const [rental] = await exec<{ id: string }>(`INSERT INTO rental.rental (org_id, customer_id, rate_basis, start_on, end_on, created_by) VALUES ($1, $2, 'daily', '2029-01-01', '2029-01-05', $3) RETURNING id`, [org, customer?.id, userA]);
    const [line] = await exec<{ id: string }>(
      `INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on, status) VALUES ($1, $2, $3, $4, '2029-01-01', '2029-01-05', $5) RETURNING id`,
      [org, rental?.id, asset?.id, recipient?.id, opts.lineStatus ?? 'reserved'],
    );
    return { org, customer: customer?.id ?? '', recipient: recipient?.id ?? '', contactVersion: version?.id ?? '', model: model?.id ?? '', asset: asset?.id ?? '', rental: rental?.id ?? '', line: line?.id ?? '', email, serial };
  }

  async function changeVerifiedEmail(w: World, email: string): Promise<void> {
    const [version] = await exec<{ id: string }>(
      `INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, proposed_by, command_id) VALUES ($1, 'recipient', $2, 'Priya', $3, $4, gen_random_uuid()) RETURNING id`,
      [w.org, w.recipient, email, userA],
    );
    await exec(`INSERT INTO customers.contact_event (org_id, contact_version_id, kind) VALUES ($1, $2, 'verified')`, [w.org, version?.id]);
    await exec(`INSERT INTO customers.contact_event (org_id, contact_version_id, kind) SELECT $1, v.id, 'superseded' FROM customers.contact_version v WHERE v.org_id = $1 AND v.owner_id = $2 AND v.id <> $3`, [w.org, w.recipient, version?.id]);
  }

  async function eraseContact(w: World): Promise<void> {
    await exec(`INSERT INTO customers.contact_event (org_id, contact_version_id, kind) SELECT $1, v.id, 'erased' FROM customers.contact_version v WHERE v.org_id = $1 AND v.owner_id = $2`, [w.org, w.recipient]);
  }

  async function send(type: string, payload: unknown, opts: { token?: string; commandId?: string } = {}): Promise<Outcome> {
    const token = opts.token ?? 'ops-a';
    const actor = tokens[token];
    if (!actor) throw new Error(`unknown token ${token}`);
    const command = {
      command_id: opts.commandId ?? randomUUID(),
      org_id: actor.orgId,
      actor_id: actor.userId,
      device_id: 'device-1',
      type,
      schema_version: 1,
      payload,
      payload_hash: payloadHash(payload),
      client_created_at: clockRef.now.toISOString(),
    };
    const res = await app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ commands: [command] }) });
    const body = (await res.json()) as Partial<BatchResponse>;
    const first = body.results?.[0];
    if (!first) throw new Error(`no result: ${JSON.stringify(body)}`);
    if (first.status === 'synced') return { status: 'synced', result: first.result };
    return { status: 'rejected', code: first.problem.code, detail: first.problem.detail, problem: first.problem };
  }

  async function issue(w: World, overrides: Record<string, unknown> = {}, token = 'ops-a'): Promise<Issued> {
    const outcome = await send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: w.line }, ...overrides }, { token });
    if (outcome.status !== 'synced') throw new Error(`issue rejected: ${outcome.code} ${outcome.detail}`);
    const [row] = await exec<{ id: string }>('SELECT id FROM links.secure_link WHERE link_ref = $1', [outcome.result['link_ref']]);
    return { token: tokenOfUrl(outcome.result['url']), linkRef: String(outcome.result['link_ref']), linkId: row?.id ?? '', result: outcome.result };
  }

  async function toReply(res: Response): Promise<Reply> {
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = {};
    }
    return { status: res.status, headers: res.headers, json, text };
  }

  const get = async (path: string, headers: Record<string, string> = {}) => toReply(await app.request(path, { method: 'GET', headers }));
  const post = async (path: string, body: unknown, headers: Record<string, string> = {}) =>
    toReply(await app.request(path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }));
  const link = (token: string, headers: Record<string, string> = {}) => ({ authorization: `Link ${token}`, ...headers });

  async function codeFor(linkId: string, nth = 0): Promise<string> {
    const rows = await exec<{ payload: { sealedCode?: string } }>(`SELECT payload FROM platform.outbox WHERE topic = 'link.otp.email' AND actor_id = $1 ORDER BY created_at, id`, [linkId]);
    const sealed = rows[nth < 0 ? rows.length + nth : nth]?.payload.sealedCode;
    if (!sealed) throw new Error('no sealed code in the outbox');
    return openSealed('code', sealed);
  }

  async function passOtp(_world: World, issued: Issued): Promise<string> {
    const requested = await post('/link/otp/request', {}, link(issued.token));
    if (requested.status !== 200) throw new Error(`otp request failed: ${requested.text}`);
    const verified = await post('/link/otp/verify', { code: await codeFor(issued.linkId, -1) }, link(issued.token));
    if (verified.status !== 200) throw new Error(`otp verify failed: ${verified.text}`);
    return String(verified.json['grant']);
  }

  async function insertLink(w: World, overrides: Record<string, unknown> = {}): Promise<{ token: string; linkRef: string; linkId: string }> {
    counter += 1;
    const token = randomBytes(32).toString('base64url');
    const linkRef = `lnk_seed${String(counter)}`;
    const fields = {
      purpose: 'handover_ack',
      scope: { rental_line_id: w.line, rental_id: w.rental, recipient_id: w.recipient, operations: ['acknowledge'] },
      requires_otp: false,
      max_uses: 1,
      expires_at: new Date(clockRef.now.getTime() + 72 * 3_600_000),
      created_at: new Date(clockRef.now.getTime() - 3_600_000),
      ...overrides,
    };
    const [row] = await exec<{ id: string }>(
      `INSERT INTO links.secure_link (org_id, link_ref, token_hash, purpose, resource_key, scope, contact_owner_kind, contact_owner_id, requires_otp, max_uses, expires_at, issued_by, command_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'recipient', $7, $8, $9, $10, $11, gen_random_uuid(), $12) RETURNING id`,
      [w.org, linkRef, hashOfToken(token), fields.purpose, `seed:${linkRef}`, JSON.stringify(fields.scope), w.recipient, fields.requires_otp, fields.max_uses, fields.expires_at, userA, fields.created_at],
    );
    return { token, linkRef, linkId: row?.id ?? '' };
  }

  async function count(table: string, where = 'true', values: unknown[] = []): Promise<number> {
    const [row] = await exec<{ n: string }>(`SELECT count(*)::text AS n FROM ${table} WHERE ${where}`, values);
    return Number(row?.n);
  }

  return {
    db,
    app: app as unknown as Hono<AppEnv>,
    clockRef,
    logs,
    world,
    changeVerifiedEmail,
    eraseContact,
    send,
    issue,
    get,
    post,
    resolve: (token, headers) => get('/link/resolve', link(token, headers)),
    requestCode: (token, headers) => post('/link/otp/request', {}, link(token, headers)),
    verify: (token, code, headers) => post('/link/otp/verify', { code }, link(token, headers)),
    submit: (token, payload = {}, opts = {}) =>
      post('/link/actions/handover.acknowledge', { command_id: opts.commandId ?? randomUUID(), payload }, link(token, { ...(opts.grant ? { 'x-link-grant': opts.grant } : {}), ...opts.headers })),
    codeFor,
    passOtp,
    insertLink,
    count,
    resetLimits: async () => {
      await valkey.flushdb();
    },
    close: async () => {
      await valkey.quit();
      await db.close();
    },
  };
}

export { defaultLinkLimits };
