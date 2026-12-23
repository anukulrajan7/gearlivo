import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { inject, afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { fieldSchemaOf } from '@gearlivo/email';
import type { EmailSender, OutgoingEmail, SendResult } from '@gearlivo/email';
import { createLogger } from '../src/logger.ts';
import { planNotice } from '../src/notices/planner.ts';
import { listDueSendJobs, sendDueNotices, sendNotice } from '../src/notices/sender.ts';
import type { SenderDeps } from '../src/notices/sender.ts';
import { sealSecret } from '../src/sealed-secret.ts';
import { appUrl, databaseName, orgA, orgB } from './support.ts';

const actor = '00000000-0000-4000-8000-0000000000c3';
const sealKey = randomBytes(32);
const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;
const startOn = '2029-01-01';
const endOn = '2029-01-10';

let db: TestDatabase;
let pool: pg.Pool;
let logLines: string[] = [];
let now: Date;
let counter = 0;

const logger = createLogger({ level: 'info', destination: { write: (line: string) => void logLines.push(line) } });
const advance = (ms: number) => {
  now = new Date(now.getTime() + ms);
};

interface FakeSender extends EmailSender {
  /** Every request, also the ones the provider refused. */
  readonly requests: OutgoingEmail[];
  /** Mail the provider accepted, one per idempotency key, as Resend keeps it. */
  readonly delivered: Map<string, OutgoingEmail>;
  answer: (email: OutgoingEmail) => SendResult | undefined | Promise<SendResult | undefined>;
}

function fakeSender(): FakeSender {
  const sender: FakeSender = {
    requests: [],
    delivered: new Map(),
    answer: () => undefined,
    async send(email) {
      sender.requests.push(email);
      const scripted = await sender.answer(email);
      if (scripted !== undefined) return scripted;
      sender.delivered.set(email.idempotencyKey, email);
      return { kind: 'accepted', providerMessageId: `msg-${email.idempotencyKey}` };
    },
  };
  return sender;
}

let email: FakeSender;
let stopLinkCalls = 0;

const stopLink: NonNullable<SenderDeps['stopLink']> = () => {
  stopLinkCalls += 1;
  return Promise.resolve(`https://app.example.test/l/stop-${randomUUID()}`);
};

const deps = (overrides: Partial<SenderDeps> = {}): SenderDeps => ({
  pool,
  logger,
  clock: { now: () => now },
  random: () => 0.5,
  email,
  addresses: { signIn: 'codes@login-mail.example.test', notice: 'hello@notice-mail.example.test' },
  sealKey,
  stopLink,
  ...overrides,
});

const send = (noticeId: string, overrides: Partial<SenderDeps> = {}, orgId: string = orgA) => sendNotice(deps(overrides), { orgId, noticeId });

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  pool = new pg.Pool({ connectionString: appUrl(inject('adminUrl'), await databaseName(db), inject('appPassword')), max: 6 });
  pool.on('connect', (client) => client.on('error', () => undefined));
  pool.on('error', () => undefined);
  for (const [org, name] of [
    [orgA, 'Acme Rentals'],
    [orgB, 'Borealis Hire'],
  ] as const) {
    await db.admin.query(
      `INSERT INTO identity.organization (org_id, name, kind, lifecycle_state, timezone, business_contact_email, created_by) VALUES ($1, $2, 'real', 'active', 'Asia/Kolkata', $3, $4)`,
      [org, name, org === orgA ? 'ops@acme.test' : 'ops@borealis.test', actor],
    );
  }
});

afterAll(async () => {
  await pool.end();
  await db.close();
});

beforeEach(async () => {
  now = new Date();
  email = fakeSender();
  logLines = [];
  stopLinkCalls = 0;
  await db.admin.query('UPDATE comms.send_job SET done_at = clock_timestamp(), sealed_secret = NULL WHERE done_at IS NULL');
  await db.admin.query('DELETE FROM comms.org_sender');
});

async function one(sql: string, values: unknown[]): Promise<string> {
  const { rows } = await db.admin.query<{ id: string }>(sql, values);
  return rows[0]?.id ?? '';
}

interface Contact {
  readonly kind: 'customer' | 'recipient';
  readonly id: string;
}

async function seedVersion(org: string, owner: Contact, address: string, kinds: readonly string[] = ['proposed', 'verified']): Promise<string> {
  const version = await one(
    `INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, proposed_by, command_id) VALUES ($1, $2, $3, 'Meera Iyer', $4, $5, gen_random_uuid()) RETURNING id`,
    [org, owner.kind, owner.id, address, actor],
  );
  for (const kind of kinds) await addContactEvent(org, version, kind);
  return version;
}

const addContactEvent = (org: string, version: string, kind: string) =>
  db.admin.query('INSERT INTO customers.contact_event (org_id, contact_version_id, kind) VALUES ($1, $2, $3)', [org, version, kind]);

async function replaceAddress(org: string, owner: Contact, previous: string, address: string): Promise<void> {
  await seedVersion(org, owner, address);
  await addContactEvent(org, previous, 'superseded');
}

interface Seeded {
  readonly org: string;
  readonly customer: string;
  readonly recipient: string;
  readonly rental: string;
  readonly line: string;
  readonly address: string;
  readonly version: string;
}

async function seedRental(org: string = orgA, options: { verified?: boolean; emailEnabled?: boolean; optedOut?: string[] } = {}): Promise<Seeded> {
  counter += 1;
  const address = `billing${String(counter)}@beta-traders.test`;
  const customer = await one(
    `INSERT INTO customers.customer (org_id, legal_name, legal_name_key, email_enabled, opted_out_notice_types, created_by) VALUES ($1, 'Beta Traders', $2, $3, $4, $5) RETURNING id`,
    [org, randomUUID(), options.emailEnabled ?? true, options.optedOut ?? [], actor],
  );
  const version = await seedVersion(org, { kind: 'customer', id: customer }, address, options.verified === false ? ['proposed'] : ['proposed', 'verified']);
  const recipient = await one(`INSERT INTO customers.recipient (org_id, customer_id, created_by) VALUES ($1, $2, $3) RETURNING id`, [org, customer, actor]);
  const model = await one(`INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', 'Latitude 5440', $2) RETURNING id`, [org, randomUUID()]);
  const rental = await one(`INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, created_by) VALUES ($1, $2, 'reserved', 'daily', $3, $4, $5) RETURNING id`, [
    org,
    customer,
    startOn,
    endOn,
    actor,
  ]);
  const serial = `SEND${String(counter)}`;
  const asset = await one(
    `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
     VALUES ($1, $2, $3, $4, $5, $5, 'available', 'A', 'catalog') RETURNING id`,
    [org, model, `GL-${String(800000 + counter)}`, String(8000000000 + counter), serial],
  );
  const line = await one(`INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`, [
    org,
    rental,
    asset,
    recipient,
    startOn,
    endOn,
  ]);
  return { org, customer, recipient, rental, line, address, version };
}

interface NoticeOptions {
  readonly type?: string;
  readonly fields?: Record<string, unknown>;
  readonly recipient?: Contact;
  readonly sendBy?: Date;
  readonly lane?: 'priority' | 'normal';
  readonly eventId?: string;
  readonly secret?: string;
}

const lineFields = { model: 'Dell Latitude 5440', serial4: '4321', endDate: endOn };

// What the planner or a later part writes: a notice and its job.
async function addNotice(seed: Seeded, options: NoticeOptions = {}): Promise<string> {
  const type = options.type ?? 'rental_reserved';
  const fields = options.fields ?? (type === 'rental_reserved' ? { ref: 'R-ABCD1234', count: 2, startDate: startOn, endDate: endOn } : lineFields);
  const recipient = options.recipient ?? { kind: 'customer' as const, id: seed.customer };
  const id = await one(
    `INSERT INTO comms.notice (org_id, type, event_id, recipient_kind, recipient_id, subject_kind, subject_id, rental_line_id, fields, send_by, dedupe_key)
     VALUES ($1, $2, $3, $4, $5, 'rental', $6, $7, $8::jsonb, $9, $10) RETURNING id`,
    [
      seed.org,
      type,
      options.eventId ?? null,
      recipient.kind === 'customer' ? 'billing_contact' : 'recipient',
      recipient.id,
      seed.rental,
      type === 'rental_reserved' ? null : seed.line,
      JSON.stringify(fields),
      options.sendBy ?? new Date(now.getTime() + 7 * day),
      randomUUID(),
    ],
  );
  await db.admin.query(`INSERT INTO comms.send_job (org_id, notice_id, lane, next_try_at, sealed_secret) VALUES ($1, $2, $3, $4, $5)`, [seed.org, id, options.lane ?? 'normal', now, options.secret ?? null]);
  return id;
}

const essential = async (seed: Seeded, options: NoticeOptions = {}) =>
  addNotice(seed, { type: 'otp', fields: { minutes: 10 }, secret: sealSecret(sealKey, 'code', '493817'), sendBy: new Date(now.getTime() + 10 * minute), ...options });

async function addContactChangedEvent(seed: Seeded, to: string): Promise<string> {
  return one(`INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, gen_random_uuid(), $2, 'contact.changed.email', $3::jsonb, $4) RETURNING id`, [
    seed.org,
    actor,
    JSON.stringify({ to, customerName: 'Beta Traders', changedOn: '2027-01-10' }),
    randomUUID(),
  ]);
}

const contactChanged = async (seed: Seeded, previous: string) =>
  addNotice(seed, { type: 'contact_changed', fields: { customerName: 'Beta Traders', date: '2027-01-10' }, eventId: await addContactChangedEvent(seed, previous) });

async function job(noticeId: string) {
  const { rows } = await db.admin.query<{ tries: number; next_try_at: Date; sealed_secret: string | null; done_at: Date | null }>(
    'SELECT tries, next_try_at, sealed_secret, done_at FROM comms.send_job WHERE notice_id = $1',
    [noticeId],
  );
  const row = rows[0];
  if (!row) throw new Error('no job');
  return row;
}

const attempts = async (noticeId: string) =>
  (
    await db.admin.query<{ id: string; attempt_no: number; address: string | null; locale: string | null; template_version: string | null; reply_to: string | null }>(
      'SELECT id, attempt_no, address, locale, template_version, reply_to FROM comms.delivery_attempt WHERE notice_id = $1 ORDER BY attempt_no',
      [noticeId],
    )
  ).rows;

// Status events only, as "attempt:status:reason". The markers of single tries are read by `markers`.
const statuses = async (noticeId: string) =>
  (
    await db.admin.query<{ line: string }>(
      `SELECT a.attempt_no || ':' || e.status || coalesce(':' || e.reason, '') AS line FROM comms.delivery_event e
         JOIN comms.delivery_attempt a ON a.org_id = e.org_id AND a.id = e.attempt_id
        WHERE a.notice_id = $1 AND e.status <> 'queued' ORDER BY a.attempt_no, e.occurred_at, e.created_at`,
      [noticeId],
    )
  ).rows.map((row) => row.line);

const markers = async (noticeId: string) =>
  (
    await db.admin.query<{ marker: string }>(
      `SELECT split_part(e.provider_event_type, ':', 1) AS marker FROM comms.delivery_event e
         JOIN comms.delivery_attempt a ON a.org_id = e.org_id AND a.id = e.attempt_id
        WHERE a.notice_id = $1 AND e.provider_event_type IS NOT NULL ORDER BY a.attempt_no, e.created_at`,
      [noticeId],
    )
  ).rows.map((row) => row.marker);

const unavailable: SendResult = { kind: 'retryable', reason: 'provider_error', status: 503 };
const rateLimited: SendResult = { kind: 'retryable', reason: 'rate_limited', status: 429 };

async function dueNow(noticeId: string): Promise<void> {
  const next = (await job(noticeId)).next_try_at;
  now = new Date(Math.max(now.getTime(), next.getTime()));
}

describe('sender: an accepted notice', () => {
  it('NTF-007, NTF-012, NTF-016: sends to the active verified address and records the attempt, the outcome and a finished job', async () => {
    const seed = await seedRental();
    const noticeId = await addNotice(seed);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'sent', attemptNo: 1 });
    expect(email.requests).toHaveLength(1);
    expect(email.requests[0]).toMatchObject({
      idempotencyKey: `${noticeId}:1`,
      to: seed.address,
      replyTo: 'ops@acme.test',
      from: '"Acme Rentals via Gearlivo" <hello@notice-mail.example.test>',
      subject: 'Your rental R-ABCD1234 with Acme Rentals is reserved',
    });
    expect(email.requests[0]?.headers['List-Unsubscribe']).toMatch(/^<https:\/\/app\.example\.test\/l\/stop-/);
    expect(await attempts(noticeId)).toMatchObject([{ attempt_no: 1, address: seed.address, locale: 'en-IN', template_version: '1', reply_to: 'ops@acme.test' }]);
    expect(await statuses(noticeId)).toEqual(['1:sent']);
    expect(await job(noticeId)).toMatchObject({ tries: 1, sealed_secret: null });
    expect((await job(noticeId)).done_at).not.toBeNull();
    const sent = await db.admin.query('SELECT provider_message_id FROM comms.delivery_event WHERE provider_message_id = $1', [`msg-${noticeId}:1`]);
    expect(sent.rows).toHaveLength(1);
  });

  it('NTF-002: a finished job is not sent again', async () => {
    const noticeId = await addNotice(await seedRental());
    await send(noticeId);
    advance(day);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'skipped', reason: 'not_claimed' });
    expect(email.requests).toHaveLength(1);
  });

  it('NTF-002: a job that is not due yet is left alone', async () => {
    const noticeId = await addNotice(await seedRental());
    now = new Date(now.getTime() - hour);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'skipped', reason: 'not_claimed' });
    expect(email.requests).toHaveLength(0);
  });

  it('NTF-038: a notice due at night is sent at once', async () => {
    now = new Date('2029-03-01T20:30:00.000Z');
    const noticeId = await addNotice(await seedRental());
    await expect(send(noticeId)).resolves.toMatchObject({ outcome: 'sent' });
  });

  it('NTF-007, NTF-009: what the planner stores passes the email schema and is sent for both types it plans', async () => {
    const seed = await seedRental();
    const reserved = await one(`INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, gen_random_uuid(), $2, 'rental.reserved', $3::jsonb, $4) RETURNING id`, [
      orgA,
      actor,
      JSON.stringify({ rental_id: seed.rental, customer_id: seed.customer, start_on: startOn, end_on: endOn }),
      randomUUID(),
    ]);
    const commandId = randomUUID();
    const changed = await one(`INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, $2, $3, 'contact.changed.email', $4::jsonb, $5) RETURNING id`, [
      orgA,
      commandId,
      actor,
      JSON.stringify({ to: 'previous@beta-traders.test', customerName: `Beta \u202e${'x'.repeat(250)}`, changedOn: '2027-01-10' }),
      `${commandId}:${seed.version}`,
    ]);
    for (const eventId of [reserved, changed]) {
      const planned = await planNotice({ pool, logger, clock: { now: () => now } }, { orgId: orgA, id: eventId });
      if (planned.outcome !== 'planned') throw new Error('not planned');
      const { rows } = await db.admin.query<{ fields: unknown }>('SELECT fields FROM comms.notice WHERE id = $1', [planned.noticeId]);
      expect(fieldSchemaOf(planned.noticeType).safeParse(rows[0]?.fields).success).toBe(true);
      // The planner's job is due by the database clock, which can be a few milliseconds ahead of this one.
      advance(minute);
      await expect(send(planned.noticeId)).resolves.toMatchObject({ outcome: 'sent' });
    }
    expect(email.requests.map((request) => request.to)).toEqual([seed.address, 'previous@beta-traders.test']);
  });
});

describe('sender: claim and crashes', () => {
  it('NTF-002: two workers at once send one email', async () => {
    const noticeId = await addNotice(await seedRental());
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    email.answer = () => held.then(() => undefined);
    const workers = [send(noticeId), send(noticeId)];
    // The worker that lost the claim returns while the other is still at the provider.
    await Promise.race([...workers, new Promise((resolve) => setTimeout(resolve, 5_000))]);
    release();
    expect((await Promise.all(workers)).map((result) => result.outcome).sort()).toEqual(['sent', 'skipped']);
    expect(email.requests).toHaveLength(1);
    expect(await attempts(noticeId)).toHaveLength(1);
  });

  it('NTF-002: two claims that overlap in the database give one claim', async () => {
    const noticeId = await addNotice(await seedRental());
    // Stops the first claim half way, before anything it writes is visible.
    const holder = await db.admin.connect();
    await holder.query('BEGIN');
    await holder.query('LOCK TABLE comms.delivery_attempt IN SHARE MODE');
    const workers = [send(noticeId), send(noticeId)].map((worker) => worker.catch((error: unknown) => ({ outcome: String(error) })));
    await Promise.race([...workers, new Promise((resolve) => setTimeout(resolve, 3_000))]);
    await holder.query('COMMIT');
    holder.release();
    expect((await Promise.all(workers)).map((result) => result.outcome).sort()).toEqual(['sent', 'skipped']);
    expect(email.requests).toHaveLength(1);
  });

  it('NTF-002: no transaction and no row lock is held while the provider is called', async () => {
    const noticeId = await addNotice(await seedRental());
    let openTransactions = -1;
    email.answer = async () => {
      const { rows } = await db.admin.query<{ count: number }>(`SELECT count(*)::int AS count FROM pg_stat_activity WHERE datname = current_database() AND usename = 'app_user' AND state LIKE 'idle in transaction%'`);
      openTransactions = rows[0]?.count ?? -1;
      await db.admin.query('SELECT 1 FROM comms.send_job WHERE notice_id = $1 FOR UPDATE NOWAIT', [noticeId]);
      return undefined;
    };
    await expect(send(noticeId)).resolves.toMatchObject({ outcome: 'sent' });
    expect(openTransactions).toBe(0);
  });

  it('NTF-017: a worker that dies before the send is retried after its lease, and the notice goes once', async () => {
    const noticeId = await addNotice(await seedRental());
    const dying: EmailSender = { send: () => new Promise(() => undefined) };
    void send(noticeId, { email: dying }).catch(() => undefined);
    await expect.poll(async () => (await job(noticeId)).tries).toBe(1);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'skipped', reason: 'not_claimed' });
    advance(2 * minute);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'sent', attemptNo: 1 });
    expect(email.delivered.size).toBe(1);
    expect(await attempts(noticeId)).toHaveLength(1);
  });

  it('NTF-016: a worker that dies during the send repeats the same key and content', async () => {
    const noticeId = await addNotice(await seedRental());
    email.answer = () => new Promise(() => undefined);
    void send(noticeId).catch(() => undefined);
    await expect.poll(() => email.requests.length).toBe(1);
    email.answer = () => undefined;
    advance(2 * minute);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'sent', attemptNo: 1 });
    expect(email.requests[1]).toEqual(email.requests[0]);
    // The stop link is the same one: it was made once and kept sealed on the job.
    expect(stopLinkCalls).toBe(1);
  });

  it('NTF-016: a worker that dies after the send and before the outcome repeats the same key, so the provider delivers once', async () => {
    const noticeId = await addNotice(await seedRental());
    // The database is gone for this worker from the moment the claim is committed.
    let connections = 0;
    const lost = { connect: () => (++connections === 1 ? pool.connect() : Promise.reject(new Error('database gone'))) } as unknown as pg.Pool;
    await expect(send(noticeId, { pool: lost })).rejects.toMatchObject({ name: 'NoticeSendError' });
    expect(email.delivered.size).toBe(1);
    expect(await statuses(noticeId)).toEqual([]);
    advance(2 * minute);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'sent', attemptNo: 1 });
    expect(email.delivered.size).toBe(1);
    expect(email.requests[1]).toEqual(email.requests[0]);
    expect(await statuses(noticeId)).toEqual(['1:sent']);
  });

  it('NTF-017: a worker whose lease was taken over does not move the job', async () => {
    const noticeId = await addNotice(await seedRental());
    let finish: (result: SendResult) => void = () => undefined;
    const slow: EmailSender = { send: () => new Promise((resolve) => (finish = resolve)) };
    const first = send(noticeId, { email: slow });
    await expect.poll(async () => (await job(noticeId)).tries).toBe(1);
    advance(2 * minute);
    await send(noticeId);
    const done = await job(noticeId);
    finish(unavailable);
    await first;
    expect(await job(noticeId)).toEqual(done);
  });
});

describe('sender: retries', () => {
  it('NTF-017: a 503 keeps the attempt, backs off 5 times and ends failed as provider_unavailable', async () => {
    const noticeId = await addNotice(await seedRental());
    email.answer = () => unavailable;
    const waits: number[] = [];
    for (let tried = 0; tried < 5; tried += 1) {
      const result = await send(noticeId);
      if (result.outcome !== 'retry') throw new Error(`unexpected ${result.outcome}`);
      expect(result.reason).toBe('provider_error');
      waits.push(result.nextTryAt.getTime() - now.getTime());
      await expect(send(noticeId)).resolves.toMatchObject({ outcome: 'skipped' });
      await dueNow(noticeId);
    }
    expect(waits).toEqual([1.5, 3, 6, 12, 24].map((minutes) => minutes * minute));
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'failed', reason: 'provider_unavailable' });
    expect(new Set(email.requests.map((request) => request.idempotencyKey))).toEqual(new Set([`${noticeId}:1`]));
    expect(await statuses(noticeId)).toEqual(['1:failed:provider_unavailable']);
    expect(await markers(noticeId)).toEqual(Array.from({ length: 6 }).flatMap(() => ['send.started', 'send.unknown']));
    expect((await job(noticeId)).done_at).not.toBeNull();
  });

  it('NTF-017: it never retries past send-by', async () => {
    const noticeId = await addNotice(await seedRental(), { sendBy: new Date(now.getTime() + minute) });
    email.answer = () => unavailable;
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'failed', reason: 'expired_unsent' });
    expect(await statuses(noticeId)).toEqual(['1:failed:expired_unsent']);
  });

  it('NTF-017: waits at least as long as the provider asks', async () => {
    const noticeId = await addNotice(await seedRental());
    email.answer = () => ({ ...rateLimited, retryAfterMs: hour });
    const result = await send(noticeId);
    expect(result).toEqual({ outcome: 'retry', reason: 'rate_limited', nextTryAt: new Date(now.getTime() + hour) });
  });

  it('NTF-017: a quota error uses our own backoff', async () => {
    const noticeId = await addNotice(await seedRental());
    email.answer = () => ({ kind: 'retryable', reason: 'quota_exceeded', status: 429, code: 'daily_quota_exceeded' });
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'retry', reason: 'quota_exceeded', nextTryAt: new Date(now.getTime() + 1.5 * minute) });
  });

  it('NTF-017: a permanent refusal ends the job as provider_rejected', async () => {
    const noticeId = await addNotice(await seedRental());
    email.answer = () => ({ kind: 'permanent', reason: 'rejected', status: 422, code: 'validation_error' });
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'failed', reason: 'provider_rejected' });
    expect(await statuses(noticeId)).toEqual(['1:failed:provider_rejected']);
    expect((await job(noticeId)).done_at).not.toBeNull();
  });

  it.each([401, 403])('NTF-017: %d is our own setup error: an alert, no verdict on the address, and the notice survives until send-by', async (status) => {
    const noticeId = await addNotice(await seedRental());
    email.answer = () => ({ kind: 'permanent', reason: 'rejected', status });
    for (let tried = 0; tried < 8; tried += 1) {
      await expect(send(noticeId)).resolves.toMatchObject({ outcome: 'retry', reason: 'setup_rejected' });
      await dueNow(noticeId);
    }
    expect(await statuses(noticeId)).toEqual([]);
    expect(logLines.map((line) => JSON.parse(line) as { level: number }).some((line) => line.level === 50)).toBe(true);
    // Setup errors do not use up the five retries of an outage that follows.
    email.answer = () => unavailable;
    await expect(send(noticeId)).resolves.toMatchObject({ outcome: 'retry', reason: 'provider_error' });
  });

  it('NTF-017: with a setup error at the last moment the job waits for send-by and then expires', async () => {
    const sendBy = new Date(now.getTime() + minute);
    const noticeId = await addNotice(await seedRental(), { sendBy });
    email.answer = () => ({ kind: 'permanent', reason: 'rejected', status: 401 });
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'retry', reason: 'setup_rejected', nextTryAt: sendBy });
    await dueNow(noticeId);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'failed', reason: 'expired_unsent' });
  });

  it('NTF-017: an outcome that stays unknown is never repeated once the provider may have forgotten the key', async () => {
    const noticeId = await addNotice(await seedRental());
    email.answer = () => unavailable;
    await send(noticeId);
    email.answer = () => undefined;
    advance(23 * hour);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'failed', reason: 'provider_unavailable' });
    expect(email.requests).toHaveLength(1);
    expect((await job(noticeId)).done_at).not.toBeNull();
  });

  it('NTF-017: a refusal does not expire with the key, so a late retry still sends', async () => {
    const noticeId = await addNotice(await seedRental());
    email.answer = () => rateLimited;
    await send(noticeId);
    email.answer = () => undefined;
    advance(2 * day);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'sent', attemptNo: 1 });
  });

  it('NTF-017: a worker that keeps dying stops after the retries are used up', async () => {
    const noticeId = await addNotice(await seedRental());
    const dying: EmailSender = { send: () => new Promise(() => undefined) };
    for (let tried = 1; tried <= 6; tried += 1) {
      void send(noticeId, { email: dying }).catch(() => undefined);
      await expect.poll(async () => (await job(noticeId)).tries).toBe(tried);
      advance(2 * minute);
    }
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'failed', reason: 'provider_unavailable' });
    expect(email.requests).toHaveLength(0);
  });
});

describe('sender: the address or content changed between two tries', () => {
  it('NTF-010: after a clear refusal the old attempt is closed and the next number goes to the new address only', async () => {
    const seed = await seedRental();
    const noticeId = await addNotice(seed);
    email.answer = () => rateLimited;
    await send(noticeId);
    await replaceAddress(orgA, { kind: 'customer', id: seed.customer }, seed.version, 'rohan@beta-traders.test');
    email.answer = () => undefined;
    await dueNow(noticeId);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'sent', attemptNo: 2 });
    expect([...email.delivered.values()].map((mail) => mail.to)).toEqual(['rohan@beta-traders.test']);
    expect(email.requests[1]?.idempotencyKey).toBe(`${noticeId}:2`);
    expect(await attempts(noticeId)).toMatchObject([{ address: seed.address }, { address: 'rohan@beta-traders.test' }]);
    expect(await statuses(noticeId)).toEqual(['1:failed:provider_unavailable', '2:sent']);
    expect(stopLinkCalls).toBe(1);
  });

  it('NTF-010: when the earlier try may have been accepted, nothing goes to the new address and the job ends', async () => {
    const seed = await seedRental();
    const noticeId = await addNotice(seed);
    email.answer = () => unavailable;
    await send(noticeId);
    await replaceAddress(orgA, { kind: 'customer', id: seed.customer }, seed.version, 'rohan@beta-traders.test');
    email.answer = () => undefined;
    await dueNow(noticeId);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'failed', reason: 'provider_unavailable' });
    expect(email.requests).toHaveLength(1);
    expect(await attempts(noticeId)).toHaveLength(1);
  });

  it('NTF-016: a changed sender name is changed content and takes the next number after a refusal', async () => {
    const noticeId = await addNotice(await seedRental());
    email.answer = () => rateLimited;
    await send(noticeId);
    await db.admin.query(`INSERT INTO comms.org_sender (org_id, display_name, reply_to) VALUES ($1, 'Acme Hire', 'ops@acme.test')`, [orgA]);
    email.answer = () => undefined;
    await dueNow(noticeId);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'sent', attemptNo: 2 });
    expect(email.requests[1]?.from).toContain('Acme Hire');
  });
});

describe('sender: checks before every send', () => {
  const nothingSent = async (noticeId: string, status: string) => {
    expect(email.requests).toHaveLength(0);
    expect(await statuses(noticeId)).toEqual([status]);
    expect(await job(noticeId)).toMatchObject({ sealed_secret: null });
    expect((await job(noticeId)).done_at).not.toBeNull();
  };

  it('NTF-019: an otp picked up after 11 minutes fails as expired_unsent and its code is removed', async () => {
    const noticeId = await essential(await seedRental());
    advance(11 * minute);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'failed', reason: 'expired_unsent' });
    await nothingSent(noticeId, '1:failed:expired_unsent');
  });

  it.each([
    ['rental_reserved', "UPDATE rental.rental SET status = 'cancelled' WHERE id = $1"],
    ['handover_acknowledged', 'SELECT $1::uuid'],
    ['line_returned', 'SELECT $1::uuid'],
    ['return_overdue', 'SELECT $1::uuid'],
  ])('NTF-006: %s whose fact is not true is suppressed as fact_changed', async (type, change) => {
    // The seeded line is still reserved, so no line fact of these types holds.
    const seed = await seedRental();
    const fields = type === 'handover_acknowledged' ? { ref: 'R-1', recipientName: 'Ravi', model: 'Dell', serial4: '4321', date: startOn } : type === 'line_returned' ? { ref: 'R-1', model: 'Dell', serial4: '4321', date: endOn } : undefined;
    const noticeId = await addNotice(seed, { type, ...(fields === undefined ? {} : { fields }) });
    await db.admin.query(change, [seed.rental]);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'suppressed', reason: 'fact_changed' });
    await nothingSent(noticeId, '1:suppressed:fact_changed');
  });

  it('NTF-006: the fact is checked again on a retry', async () => {
    const seed = await seedRental();
    const noticeId = await addNotice(seed);
    email.answer = () => rateLimited;
    await send(noticeId);
    await db.admin.query("UPDATE rental.rental SET status = 'cancelled' WHERE id = $1", [seed.rental]);
    email.requests.length = 0;
    await dueNow(noticeId);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'suppressed', reason: 'fact_changed' });
    await nothingSent(noticeId, '1:suppressed:fact_changed');
  });

  it('NTF-008: a contact with no verified version is suppressed and never retried', async () => {
    const noticeId = await addNotice(await seedRental(orgA, { verified: false }));
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'suppressed', reason: 'no_verified_contact' });
    await nothingSent(noticeId, '1:suppressed:no_verified_contact');
    advance(day);
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'skipped', reason: 'not_claimed' });
  });

  it('NTF-008: an inactive recipient is suppressed', async () => {
    const seed = await seedRental();
    await seedVersion(orgA, { kind: 'recipient', id: seed.recipient }, 'ravi@beta-traders.test');
    await db.admin.query("UPDATE customers.recipient SET status = 'inactive' WHERE id = $1", [seed.recipient]);
    const noticeId = await addNotice(seed, { recipient: { kind: 'recipient', id: seed.recipient } });
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'suppressed', reason: 'recipient_inactive' });
    await nothingSent(noticeId, '1:suppressed:recipient_inactive');
  });

  it.each([
    ['opted_out', { optedOut: ['rental_reserved'] }],
    ['email_disabled', { emailEnabled: false }],
  ])('NTF-033, NTF-036: an optional notice is suppressed as %s, recorded and audited', async (reason, preferences) => {
    const noticeId = await addNotice(await seedRental(orgA, preferences));
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'suppressed', reason });
    await nothingSent(noticeId, `1:suppressed:${reason}`);
    const audit = await db.admin.query(`SELECT 1 FROM platform.audit_log WHERE org_id = $1 AND action = 'notice.suppressed' AND reason = $2 AND detail->>'notice_id' = $3`, [orgA, reason, noticeId]);
    expect(audit.rows).toHaveLength(1);
  });

  it('NTF-009, NTF-033: contact_changed goes to the previous address, whatever the preferences say', async () => {
    const seed = await seedRental(orgA, { emailEnabled: false, optedOut: ['contact_changed'] });
    const noticeId = await contactChanged(seed, 'previous@beta-traders.test');
    await expect(send(noticeId)).resolves.toMatchObject({ outcome: 'sent' });
    expect(email.requests[0]?.to).toBe('previous@beta-traders.test');
    expect(email.requests[0]?.headers).toEqual({});
    expect((await attempts(noticeId))[0]?.address).toBe('previous@beta-traders.test');
  });

  it('NTF-009: a contact change with no readable previous address fails and never uses the new one', async () => {
    const seed = await seedRental();
    const noticeId = await addNotice(seed, { type: 'contact_changed', fields: { customerName: 'Beta', date: startOn }, eventId: randomUUID() });
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'failed', reason: 'invalid_recipient' });
    await nothingSent(noticeId, '1:failed:invalid_recipient');
  });

  it('NTF-007, NTF-010: an address changed before the first try gets the notice, the old one nothing', async () => {
    const seed = await seedRental();
    const noticeId = await addNotice(seed);
    await replaceAddress(orgA, { kind: 'customer', id: seed.customer }, seed.version, 'rohan@beta-traders.test');
    await send(noticeId);
    expect(email.requests.map((mail) => mail.to)).toEqual(['rohan@beta-traders.test']);
  });

  it('NTF-004: stored fields that do not fit their type fail the notice without sending', async () => {
    const noticeId = await addNotice(await seedRental(), { fields: { ref: 'R-1', note: 'free text' } });
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'failed', reason: 'provider_rejected' });
    expect(email.requests).toHaveLength(0);
  });
});

describe('sender: setup that is not ready leaves the job open', () => {
  const stillOpen = async (noticeId: string) => {
    expect(email.requests).toHaveLength(0);
    expect(await attempts(noticeId)).toEqual([]);
    expect(await job(noticeId)).toMatchObject({ tries: 0, done_at: null });
  };

  it('NTF-035: without a stop link function an optional notice is not sent and its job stays due', async () => {
    const noticeId = await addNotice(await seedRental());
    const before = await job(noticeId);
    await expect(sendNotice({ ...deps(), stopLink: undefined }, { orgId: orgA, noticeId })).resolves.toEqual({ outcome: 'waiting', reason: 'no_stop_link' });
    await stillOpen(noticeId);
    expect(await job(noticeId)).toEqual(before);
    expect(await listDueSendJobs(pool)).toContainEqual({ orgId: orgA, noticeId });
  });

  it('NTF-033: without a stop link function an essential notice is still sent', async () => {
    const noticeId = await essential(await seedRental());
    await expect(sendNotice({ ...deps(), stopLink: undefined }, { orgId: orgA, noticeId })).resolves.toMatchObject({ outcome: 'sent' });
  });

  it('NTF-012: a draft template is not sent', async () => {
    const seed = await seedRental();
    await db.admin.query("UPDATE rental.rental_line SET status = 'out' WHERE id = $1", [seed.line]);
    const noticeId = await addNotice(seed, { type: 'return_due_soon' });
    await expect(send(noticeId)).resolves.toMatchObject({ outcome: 'blocked', reason: 'template_not_ready' });
    await stillOpen(noticeId);
    await dueNow(noticeId);
    await send(noticeId);
    // The link made on the first pass is kept, so a blocked notice does not make a new one every time.
    expect(stopLinkCalls).toBe(1);
  });

  it('NTF-035: a stop link that is not a usable URL is not kept', async () => {
    const noticeId = await addNotice(await seedRental());
    await expect(send(noticeId, { stopLink: () => Promise.resolve('http://app.example.test/l/stop') })).resolves.toMatchObject({ outcome: 'blocked', reason: 'sender_setup' });
    await stillOpen(noticeId);
    await dueNow(noticeId);
    await expect(send(noticeId)).resolves.toMatchObject({ outcome: 'sent' });
  });

  it('NTF-006: a type with no fact check yet is not sent', async () => {
    const noticeId = await addNotice(await seedRental(), { type: 'member_invite', fields: { inviter: 'Asha' } });
    await expect(send(noticeId)).resolves.toMatchObject({ outcome: 'blocked', reason: 'no_fact_check' });
    await stillOpen(noticeId);
  });

  it('NTF-039: with no usable reply-to nothing is sent, an alert is logged, and it expires at send-by', async () => {
    await db.admin.query(`UPDATE identity.organization SET business_contact_email = 'not-an-address' WHERE org_id = $1`, [orgA]);
    try {
      const sendBy = new Date(now.getTime() + 5 * minute);
      const noticeId = await addNotice(await seedRental(), { sendBy });
      await expect(send(noticeId)).resolves.toEqual({ outcome: 'blocked', reason: 'no_reply_to', nextTryAt: sendBy });
      await stillOpen(noticeId);
      expect(JSON.parse(logLines[0] ?? '{}')).toMatchObject({ level: 50, reason: 'no_reply_to' });
      await dueNow(noticeId);
      await expect(send(noticeId)).resolves.toEqual({ outcome: 'failed', reason: 'expired_unsent' });
    } finally {
      await db.admin.query(`UPDATE identity.organization SET business_contact_email = 'ops@acme.test' WHERE org_id = $1`, [orgA]);
    }
  });
});

describe('sender: identity', () => {
  it('NTF-015, NTF-039: uses the organization sender row', async () => {
    await db.admin.query(`INSERT INTO comms.org_sender (org_id, display_name, reply_to, footer_line, support_phone) VALUES ($1, 'Acme Hire', 'help@acme.test', '12 MG Road, Hyderabad', '+91 40 2345 6789')`, [orgA]);
    await send(await addNotice(await seedRental()));
    expect(email.requests[0]).toMatchObject({ replyTo: 'help@acme.test', from: '"Acme Hire via Gearlivo" <hello@notice-mail.example.test>' });
    expect(email.requests[0]?.text).toContain('12 MG Road, Hyderabad\n+91 40 2345 6789');
  });

  it('NTF-039: without a row, the organization name is cleaned and cut to 60 code points', async () => {
    await db.admin.query('UPDATE identity.organization SET name = $2 WHERE org_id = $1', [orgA, `Acme\u202e ${'y'.repeat(100)}`]);
    try {
      await send(await addNotice(await seedRental()));
      expect(email.requests[0]?.from).toContain(`"Acme ${'y'.repeat(55)} via Gearlivo"`);
      expect(email.requests[0]?.replyTo).toBe('ops@acme.test');
    } finally {
      await db.admin.query(`UPDATE identity.organization SET name = 'Acme Rentals' WHERE org_id = $1`, [orgA]);
    }
  });

  it('NTF-039: an invalid footer and phone are dropped with an alert, and the notice is still sent', async () => {
    await db.admin.query(`INSERT INTO comms.org_sender (org_id, display_name, reply_to, footer_line, support_phone) VALUES ($1, 'Acme Hire', 'help@acme.test', 'Pay at www.evil.test', 'call us')`, [orgA]);
    await expect(send(await addNotice(await seedRental()))).resolves.toMatchObject({ outcome: 'sent' });
    expect(email.requests[0]?.text).not.toMatch(/evil|call us/);
    expect(logLines.map((line) => JSON.parse(line) as Record<string, unknown>).find((line) => line['level'] === 50)).toMatchObject({ fields: ['footerAddress', 'supportPhone'] });
    expect(logLines.join('')).not.toMatch(/evil|call us/);
  });
});

describe('sender: secrets', () => {
  it('NTF-020: the code is opened only for the email and removed from the job once accepted', async () => {
    const noticeId = await essential(await seedRental());
    await expect(send(noticeId)).resolves.toMatchObject({ outcome: 'sent' });
    expect(email.requests[0]?.text).toContain('493817');
    expect(email.requests[0]?.from).toContain('codes@login-mail.example.test');
    expect(await job(noticeId)).toMatchObject({ sealed_secret: null });
    const stored = await db.admin.query<{ row: string }>(
      `SELECT concat(n::text, a::text, e::text) AS row FROM comms.notice n JOIN comms.delivery_attempt a ON a.notice_id = n.id JOIN comms.delivery_event e ON e.attempt_id = a.id WHERE n.id = $1`,
      [noticeId],
    );
    expect(stored.rows.map((row) => row.row).join('')).not.toContain('493817');
  });

  it('NTF-020: the stop link is kept only sealed while the job is open', async () => {
    const noticeId = await addNotice(await seedRental());
    email.answer = () => unavailable;
    await send(noticeId);
    const sealed = (await job(noticeId)).sealed_secret;
    expect(sealed).toMatch(/^v1\./);
    expect(sealed).not.toContain('stop-');
  });

  it('NTF-020: a secret that cannot be opened is a setup error and the job is kept', async () => {
    const noticeId = await essential(await seedRental());
    await expect(send(noticeId, { sealKey: randomBytes(32) })).resolves.toMatchObject({ outcome: 'blocked', reason: 'secret_unreadable' });
    expect((await job(noticeId)).sealed_secret).not.toBeNull();
    expect(email.requests).toHaveLength(0);
  });

  it('NTF-020: no log line, error or result holds an address, name, subject, field, code, link or key', async () => {
    const results: unknown[] = [];
    const outcomes: (SendResult | undefined)[] = [undefined, unavailable, { kind: 'permanent', reason: 'rejected', status: 401 }, { kind: 'permanent', reason: 'rejected', status: 422 }];
    for (const outcome of outcomes) {
      email.answer = () => outcome;
      results.push(await send(await essential(await seedRental())));
      results.push(await send(await addNotice(await seedRental())));
    }
    // A sender that breaks its own contract, with the request in the message.
    const throwing: EmailSender = { send: (request) => Promise.reject(new Error(JSON.stringify(request))) };
    results.push(await send(await essential(await seedRental()), { email: throwing }));
    const failing = await addNotice(await seedRental());
    results.push(
      await send(failing, { stopLink: () => Promise.reject(new Error('https://app.example.test/l/stop-secret')) }).catch((error: unknown) => `${String(error)} ${String((error as Error).cause)} ${JSON.stringify(error)}`),
    );
    await sendDueNotices(deps({ stopLink: () => Promise.reject(new Error('https://app.example.test/l/stop-secret')) }));
    expect(results.length).toBeGreaterThan(8);
    expect(logLines.length).toBeGreaterThan(8);
    const everything = `${logLines.join('')}${JSON.stringify(results)}`;
    expect(everything).not.toMatch(/@|beta-traders|Beta Traders|Meera|Acme|493817|stop-|R-ABCD1234|reserved for you|is reserved|v1\./i);
    expect(everything).not.toContain(sealKey.toString('base64'));
    expect(everything).not.toContain(sealKey.toString('hex'));
  });
});

describe('sender: the due list and the backlog', () => {
  it('NTF-019: the priority lane goes first, then creation order', async () => {
    now = new Date(Date.now() - hour);
    const seed = await seedRental();
    const first = await addNotice(seed);
    const second = await addNotice(seed);
    const code = await essential(seed, { lane: 'priority' });
    advance(minute);
    expect((await listDueSendJobs(pool)).map((ref) => ref.noticeId)).toEqual([code, first, second]);
    await sendDueNotices(deps());
    expect(email.requests.map((mail) => mail.idempotencyKey)).toEqual([`${code}:1`, `${first}:1`, `${second}:1`]);
  });

  it('NTF-018: one notice that throws does not block the others', async () => {
    now = new Date(Date.now() - hour);
    const bad = await addNotice(await seedRental());
    const good = await essential(await seedRental());
    advance(minute);
    const sent = await sendDueNotices(deps({ stopLink: () => Promise.reject(new Error('down')) }));
    expect(sent).toEqual([
      { orgId: orgA, noticeId: bad, result: undefined },
      { orgId: orgA, noticeId: good, result: { outcome: 'sent', attemptNo: 1 } },
    ]);
    expect(await job(bad)).toMatchObject({ tries: 0, done_at: null });
  });

  it('NTF-018: after a 30 minute outage 14 queued notices are each sent once, in creation order', async () => {
    // In the past, so that rescheduled jobs also count as due by the database clock that the listing uses.
    now = new Date(Date.now() - day);
    const notices: string[] = [];
    for (let index = 0; index < 14; index += 1) notices.push(await addNotice(await seedRental()));
    const start = now.getTime();
    email.answer = () => unavailable;
    // The shortest waits the jitter allows are the hardest case.
    const shortest = deps({ random: () => 0 });
    while (now.getTime() - start < 30 * minute) {
      await sendDueNotices(shortest);
      advance(10_000);
    }
    email.answer = () => undefined;
    advance(35 * minute);
    const before = email.requests.length;
    await sendDueNotices(shortest);
    expect(email.requests.slice(before).map((mail) => mail.idempotencyKey)).toEqual(notices.map((id) => `${id}:1`));
    expect(email.delivered.size).toBe(14);
    expect(await sendDueNotices(shortest)).toEqual([]);
  });
});

describe('sender: organizations', () => {
  it('NTF-041: a job is only ever read and sent under its own organization', async () => {
    now = new Date(Date.now() - hour);
    const theirs = await seedRental(orgB);
    const noticeId = await addNotice(theirs);
    await expect(send(noticeId, {}, orgA)).resolves.toEqual({ outcome: 'skipped', reason: 'not_claimed' });
    expect(email.requests).toHaveLength(0);
    expect(await attempts(noticeId)).toEqual([]);
    advance(minute);
    const mine = await addNotice(await seedRental(orgA));
    advance(minute);
    await sendDueNotices(deps());
    expect(email.requests.map((mail) => [mail.to, mail.replyTo])).toEqual([
      [theirs.address, 'ops@borealis.test'],
      [expect.stringContaining('beta-traders') as string, 'ops@acme.test'],
    ]);
    const leaked = await db.admin.query('SELECT 1 FROM comms.delivery_attempt WHERE notice_id = ANY($1) AND org_id <> CASE notice_id WHEN $2 THEN $3::uuid ELSE $4::uuid END', [[noticeId, mine], noticeId, orgB, orgA]);
    expect(leaked.rows).toEqual([]);
  });

  it('NTF-009, NTF-041: the previous address is never read from another organization', async () => {
    const theirs = await seedRental(orgB);
    const eventId = await addContactChangedEvent(theirs, 'previous@borealis-customer.test');
    const mine = await seedRental(orgA);
    const noticeId = await addNotice(mine, { type: 'contact_changed', fields: { customerName: 'Beta', date: startOn }, eventId });
    await expect(send(noticeId)).resolves.toEqual({ outcome: 'failed', reason: 'invalid_recipient' });
    expect(email.requests).toHaveLength(0);
  });
});
