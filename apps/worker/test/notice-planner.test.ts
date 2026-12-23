import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { inject, afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { createLogger } from '../src/logger.ts';
import { createNotificationPort, secretPayloadKeys } from '../src/notifications.ts';
import { NoticePayloadError, NoticeSourceError, planNotice } from '../src/notices/planner.ts';
import { relayOutboxRow } from '../src/outbox-relay.ts';
import { appUrl, databaseName, orgA, orgB, outboxRow, waitFor } from './support.ts';

const actor = '00000000-0000-4000-8000-0000000000c3';
const happenedAt = new Date('2027-01-10T06:00:00.000Z');
const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
const after = (ms: number) => new Date(happenedAt.getTime() + ms);

let db: TestDatabase;
let pool: pg.Pool;
let logLines: string[] = [];
let unitCounter = 0;

const logger = createLogger({ level: 'info', destination: { write: (line: string) => void logLines.push(line) } });

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  pool = new pg.Pool({ connectionString: appUrl(inject('adminUrl'), await databaseName(db), inject('appPassword')), max: 4 });
  // The crash test ends a backend that is in use; without a listener pg would throw outside the test.
  pool.on('connect', (client) => client.on('error', () => undefined));
  pool.on('error', () => undefined);
  for (const [org, timezone] of [
    [orgA, 'Asia/Kolkata'],
    [orgB, 'America/New_York'],
  ] as const) {
    await db.admin.query(
      `INSERT INTO identity.organization (org_id, name, kind, lifecycle_state, timezone, business_contact_email, created_by) VALUES ($1, 'Acme Rentals', 'real', 'active', $2, 'ops@example.test', $3)`,
      [org, timezone, actor],
    );
  }
});

afterAll(async () => {
  await pool.end();
  await db.close();
});

const plan = (org: string, id: string, now: Date = after(60_000)) => planNotice({ pool, logger, clock: { now: () => now } }, { orgId: org, id });

async function one(sql: string, values: unknown[]): Promise<string> {
  const { rows } = await db.admin.query<{ id: string }>(sql, values);
  return rows[0]?.id ?? '';
}

async function addEvent(org: string, topic: string, payload: unknown, options: { key?: string; commandId?: string; at?: Date } = {}): Promise<string> {
  return one(`INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key, created_at) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7) RETURNING id`, [
    org,
    options.commandId ?? randomUUID(),
    actor,
    topic,
    JSON.stringify(payload),
    options.key ?? randomUUID(),
    options.at ?? happenedAt,
  ]);
}

async function seedCustomer(org: string, options: { emailEnabled?: boolean; optedOut?: string[] } = {}): Promise<string> {
  return one(
    `INSERT INTO customers.customer (org_id, legal_name, legal_name_key, email_enabled, opted_out_notice_types, created_by) VALUES ($1, 'Beta Traders', $2, $3, $4, $5) RETURNING id`,
    [org, randomUUID(), options.emailEnabled ?? true, options.optedOut ?? [], actor],
  );
}

const seedRecipient = (org: string, customer: string) => one(`INSERT INTO customers.recipient (org_id, customer_id, created_by) VALUES ($1, $2, $3) RETURNING id`, [org, customer, actor]);

async function seedRental(org: string, options: { status?: string; customer?: string; units?: number } = {}): Promise<{ rental: string; customer: string }> {
  const customer = options.customer ?? (await seedCustomer(org));
  const recipient = await seedRecipient(org, customer);
  const model = await one(`INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', 'Latitude 5440', $2) RETURNING id`, [org, randomUUID()]);
  const rental = await one(`INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, created_by) VALUES ($1, $2, $3, 'daily', '2029-01-01', '2029-01-10', $4) RETURNING id`, [
    org,
    customer,
    options.status ?? 'reserved',
    actor,
  ]);
  for (let index = 0; index < (options.units ?? 2); index += 1) {
    unitCounter += 1;
    const serial = `PLAN${String(unitCounter)}`;
    const asset = await one(
      `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
       VALUES ($1, $2, $3, $4, $5, $5, 'available', 'A', 'catalog') RETURNING id`,
      [org, model, `GL-${String(900000 + unitCounter)}`, String(9000000000 + unitCounter), serial],
    );
    await db.admin.query(`INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on) VALUES ($1, $2, $3, $4, '2029-01-01', '2029-01-10')`, [
      org,
      rental,
      asset,
      recipient,
    ]);
  }
  return { rental, customer };
}

// The payload rental.reserve publishes.
const reservedPayload = (seed: { rental: string; customer: string }) => ({ rental_id: seed.rental, customer_id: seed.customer, start_on: '2029-01-01', end_on: '2029-01-10' });
const addReserved = (org: string, seed: { rental: string; customer: string }, at?: Date) => addEvent(org, 'rental.reserved', reservedPayload(seed), at === undefined ? {} : { at });

// What contact.verify writes: the outbox key is the command id and the id of the version that was replaced.
async function addContactChanged(
  org: string,
  owner: { kind: 'customer' | 'recipient'; id: string },
  options: { customerName?: string; at?: Date; versionId?: string } = {},
): Promise<string> {
  const versionId =
    options.versionId ??
    (await one(`INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, proposed_by, command_id) VALUES ($1, $2, $3, 'Meera', 'meera@acme.test', $4, gen_random_uuid()) RETURNING id`, [
      org,
      owner.kind,
      owner.id,
      actor,
    ]));
  const commandId = randomUUID();
  return addEvent(
    org,
    'contact.changed.email',
    { to: 'meera@acme.test', customerName: options.customerName ?? 'Beta Traders', changedOn: (options.at ?? happenedAt).toISOString().slice(0, 10) },
    { commandId, key: `${commandId}:${versionId}`, ...(options.at === undefined ? {} : { at: options.at }) },
  );
}

interface NoticeRow {
  id: string;
  org_id: string;
  type: string;
  event_id: string;
  recipient_kind: string;
  recipient_id: string;
  subject_kind: string | null;
  subject_id: string | null;
  rental_line_id: string | null;
  fields: Record<string, unknown>;
  send_by: Date;
}

const noticesOf = async (eventId: string): Promise<NoticeRow[]> => (await db.admin.query<NoticeRow>('SELECT * FROM comms.notice WHERE event_id = $1', [eventId])).rows;

const jobsOf = async (eventId: string) =>
  (
    await db.admin.query<{ org_id: string; lane: string; tries: number; sealed_secret: string | null; done_at: Date | null; due: boolean }>(
      `SELECT j.org_id, j.lane, j.tries, j.sealed_secret, j.done_at, j.next_try_at <= clock_timestamp() AS due
         FROM comms.send_job j JOIN comms.notice n ON n.org_id = j.org_id AND n.id = j.notice_id WHERE n.event_id = $1`,
      [eventId],
    )
  ).rows;

async function expectNothingFor(eventId: string): Promise<void> {
  expect(await noticesOf(eventId)).toEqual([]);
  expect(await jobsOf(eventId)).toEqual([]);
}

const waitingOnLocks = (count: number) =>
  waitFor('planners waiting on a lock', async () => {
    const { rows } = await db.admin.query<{ pid: number }>(`SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND usename = 'app_user' AND wait_event_type = 'Lock'`);
    return rows.length === count ? rows.map((row) => row.pid) : undefined;
  });

// Holds back inserts into one table, so a test can stop the planner at that statement.
async function holdInserts(table: 'comms.notice' | 'comms.send_job'): Promise<() => Promise<void>> {
  const client = await db.admin.connect();
  await client.query('BEGIN');
  await client.query(`LOCK TABLE ${table} IN SHARE MODE`);
  return async () => {
    await client.query('COMMIT');
    client.release();
  };
}

describe('planner: rental.reserved', () => {
  it('NTF-002, NTF-007: plans one rental_reserved notice with typed fields, a recipient reference and one send job', async () => {
    const seed = await seedRental(orgA);
    const eventId = await addReserved(orgA, seed);
    const result = await plan(orgA, eventId);
    const notices = await noticesOf(eventId);
    expect(result).toEqual({ outcome: 'planned', noticeType: 'rental_reserved', noticeId: notices[0]?.id });
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({
      org_id: orgA,
      type: 'rental_reserved',
      recipient_kind: 'billing_contact',
      recipient_id: seed.customer,
      subject_kind: 'rental',
      subject_id: seed.rental,
      rental_line_id: null,
    });
    expect(notices[0]?.fields).toEqual({ ref: `R-${seed.rental.slice(0, 8).toUpperCase()}`, count: 2, startDate: '2029-01-01', endDate: '2029-01-10' });
    expect(await jobsOf(eventId)).toEqual([{ org_id: orgA, lane: 'normal', tries: 0, sealed_secret: null, done_at: null, due: true }]);
    const attempts = await db.admin.query('SELECT 1 FROM comms.delivery_attempt');
    expect(attempts.rows).toEqual([]);
  });

  it('NTF-002: the same event planned twice gives one notice and one job, also after its send-by', async () => {
    const eventId = await addReserved(orgA, await seedRental(orgA));
    const first = await plan(orgA, eventId);
    const noticeId = first.outcome === 'planned' ? first.noticeId : '';
    expect(await plan(orgA, eventId)).toEqual({ outcome: 'already_planned', noticeType: 'rental_reserved', noticeId });
    expect(await plan(orgA, eventId, after(2 * sevenDaysMs))).toEqual({ outcome: 'already_planned', noticeType: 'rental_reserved', noticeId });
    expect(await noticesOf(eventId)).toHaveLength(1);
    expect(await jobsOf(eventId)).toHaveLength(1);
  });

  it('NTF-002: two workers planning one event at once give one notice and one job', async () => {
    const eventId = await addReserved(orgA, await seedRental(orgA));
    const release = await holdInserts('comms.notice');
    const both = Promise.all([plan(orgA, eventId), plan(orgA, eventId)]);
    both.catch(() => undefined);
    await waitingOnLocks(2).finally(release);
    expect((await both).map((result) => result.outcome).sort()).toEqual(['already_planned', 'planned']);
    expect(await noticesOf(eventId)).toHaveLength(1);
    expect(await jobsOf(eventId)).toHaveLength(1);
  });

  it('NTF-002: a worker that dies between the notice and the job leaves neither, and planning again gives one of each', async () => {
    const eventId = await addReserved(orgA, await seedRental(orgA));
    const release = await holdInserts('comms.send_job');
    const dying = plan(orgA, eventId);
    const failed = expect(dying).rejects.toThrow();
    try {
      const [pid] = await waitingOnLocks(1);
      await db.admin.query('SELECT pg_terminate_backend($1)', [pid]);
      await failed;
    } finally {
      await release();
    }
    await expectNothingFor(eventId);
    await expect(plan(orgA, eventId)).resolves.toMatchObject({ outcome: 'planned' });
    expect(await noticesOf(eventId)).toHaveLength(1);
    expect(await jobsOf(eventId)).toHaveLength(1);
  });

  it('NTF-017: send-by is the event time plus the catalogue rule, whenever the planner runs', async () => {
    const eventId = await addReserved(orgA, await seedRental(orgA));
    await plan(orgA, eventId, after(sevenDaysMs - 1));
    expect((await noticesOf(eventId))[0]?.send_by).toEqual(after(sevenDaysMs));
  });

  it('NTF-017: an event at or past its send-by plans no send, and the log line holds ids only', async () => {
    const seed = await seedRental(orgA);
    const eventId = await addReserved(orgA, seed);
    logLines = [];
    expect(await plan(orgA, eventId, after(sevenDaysMs))).toEqual({ outcome: 'skipped', reason: 'past_send_by', noticeType: 'rental_reserved' });
    await expectNothingFor(eventId);
    expect(logLines).toHaveLength(1);
    const line = JSON.parse(logLines[0] ?? '{}') as Record<string, unknown>;
    expect(line).toMatchObject({ orgId: orgA, outboxId: eventId, topic: 'rental.reserved' });
    expect(logLines[0]).not.toContain(seed.customer);
    expect(logLines[0]).not.toContain('2029-01-01');
  });

  it('NTF-002: a rental whose confirmation the older path already queued gets no second email', async () => {
    const seed = await seedRental(orgA);
    await addEvent(orgA, 'notice.reservation_confirmed.email', { to: 'billing@acme.test' }, { key: `notice:${seed.rental}:reservation_confirmed` });
    const eventId = await addReserved(orgA, seed);
    expect(await plan(orgA, eventId)).toEqual({ outcome: 'skipped', reason: 'handled_by_old_path', noticeType: 'rental_reserved' });
    await expectNothingFor(eventId);
    const other = await addReserved(orgA, await seedRental(orgA));
    await expect(plan(orgA, other)).resolves.toMatchObject({ outcome: 'planned' });
  });

  it('NTF-006, NTF-008, NTF-036: opt-out, email off, no verified contact and a cancelled rental are decided at send time, not here', async () => {
    for (const seed of [
      await seedRental(orgA, { customer: await seedCustomer(orgA, { optedOut: ['rental_reserved'] }) }),
      await seedRental(orgA, { customer: await seedCustomer(orgA, { emailEnabled: false }) }),
      await seedRental(orgA, { status: 'cancelled' }),
    ]) {
      const eventId = await addReserved(orgA, seed);
      await expect(plan(orgA, eventId)).resolves.toMatchObject({ outcome: 'planned' });
      expect(await jobsOf(eventId)).toHaveLength(1);
    }
  });
});

describe('planner: contact.changed.email', () => {
  it('NTF-007, NTF-009: plans one contact_changed notice for the billing contact with the name and date only, and no address', async () => {
    const customer = await seedCustomer(orgA, { optedOut: ['contact_changed'], emailEnabled: false });
    const eventId = await addContactChanged(orgA, { kind: 'customer', id: customer });
    await expect(plan(orgA, eventId)).resolves.toMatchObject({ outcome: 'planned', noticeType: 'contact_changed' });
    const notices = await noticesOf(eventId);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ type: 'contact_changed', event_id: eventId, recipient_kind: 'billing_contact', recipient_id: customer, subject_kind: 'customer', subject_id: customer });
    expect(notices[0]?.fields).toEqual({ customerName: 'Beta Traders', date: '2027-01-10' });
    expect(JSON.stringify(notices[0])).not.toContain('@');
    expect(notices[0]?.send_by).toEqual(after(sevenDaysMs));
    expect(await jobsOf(eventId)).toHaveLength(1);
  });

  it('NTF-009: a recipient contact change names the recipient and the customer it belongs to', async () => {
    const customer = await seedCustomer(orgA);
    const recipient = await seedRecipient(orgA, customer);
    const eventId = await addContactChanged(orgA, { kind: 'recipient', id: recipient });
    await plan(orgA, eventId);
    expect((await noticesOf(eventId))[0]).toMatchObject({ recipient_kind: 'recipient', recipient_id: recipient, subject_kind: 'customer', subject_id: customer });
  });

  it.each([
    [orgA, '2026-12-10T19:00:00.000Z', '2026-12-11'],
    [orgB, '2026-12-11T02:00:00.000Z', '2026-12-10'],
  ])('NTF-009, NTF-014: the date is the day in the time zone of organization %s, not the UTC date on the event', async (org, instant, date) => {
    const at = new Date(instant);
    const eventId = await addContactChanged(org, { kind: 'customer', id: await seedCustomer(org) }, { at });
    await plan(org, eventId, at);
    expect((await noticesOf(eventId))[0]?.fields).toMatchObject({ date });
  });

  it('NTF-007, NTF-009: after relaying, the event row still holds the previous address the sender reads', async () => {
    const eventId = await addContactChanged(orgA, { kind: 'customer', id: await seedCustomer(orgA) });
    const sent: string[] = [];
    const port = createNotificationPort({ send: (mail) => Promise.resolve(void sent.push(mail.to)) });
    await expect(relayOutboxRow({ pool, port, logger, maxAttempts: 3 }, { orgId: orgA, id: eventId })).resolves.toBe('delivered');
    expect(sent).toEqual(['meera@acme.test']);
    const row = await outboxRow(db.admin, eventId);
    expect(row.published).toBe(true);
    expect(row.payload['to']).toBe('meera@acme.test');
    expect(secretPayloadKeys['contact.changed.email']).toBeUndefined();
  });
});

describe('planner: names', () => {
  it('NTF-004: stores the cleaned name, cut to 200 code points', async () => {
    const eventId = await addContactChanged(orgA, { kind: 'customer', id: await seedCustomer(orgA) }, { customerName: `\u202eBeta\r\n ${'x'.repeat(250)}` });
    await plan(orgA, eventId);
    expect((await noticesOf(eventId))[0]?.fields['customerName']).toBe(`Beta ${'x'.repeat(195)}`);
  });

  it('NTF-004: a name with nothing visible plans nothing and says which field, without logging it', async () => {
    const eventId = await addContactChanged(orgA, { kind: 'customer', id: await seedCustomer(orgA) }, { customerName: '\u200d\u202e\u2800' });
    logLines = [];
    expect(await plan(orgA, eventId)).toEqual({ outcome: 'unusable_field', noticeType: 'contact_changed', fields: ['customerName'] });
    await expectNothingFor(eventId);
    expect(JSON.parse(logLines[0] ?? '{}')).toMatchObject({ level: 50, orgId: orgA, outboxId: eventId, fields: ['customerName'] });
    expect(logLines.join('')).not.toContain('meera');
  });
});

describe('planner: events with no send', () => {
  it.each([
    ['action.state_changed', 'action_status_changed'],
    ['notice.handover_done.email', 'handover_acknowledged'],
    ['notice.return_received.email', 'line_returned'],
  ])('NTF-057: %s writes no notice, no job and no attempt in v1', async (topic, noticeType) => {
    const eventId = await addEvent(orgA, topic, { to: 'billing@acme.test', to_state: 'proposed' });
    expect(await plan(orgA, eventId)).toEqual({ outcome: 'skipped', reason: 'not_sent_in_v1', noticeType });
    await expectNothingFor(eventId);
    expect((await outboxRow(db.admin, eventId)).published).toBe(false);
  });

  it('NTF-002: a topic with no notice plans nothing', async () => {
    const eventId = await addEvent(orgA, 'rental.cancelled', { rental_id: randomUUID() });
    expect(await plan(orgA, eventId)).toEqual({ outcome: 'skipped', reason: 'no_notice_for_topic' });
    await expectNothingFor(eventId);
  });

  it('NTF-001: an event that was never committed plans nothing', async () => {
    const eventId = randomUUID();
    expect(await plan(orgA, eventId)).toEqual({ outcome: 'skipped', reason: 'event_not_found' });
    await expectNothingFor(eventId);
  });
});

describe('planner: bad payloads', () => {
  it.each([
    ['rental.reserved', { rental_id: 'secret-rental', customer_id: randomUUID(), start_on: '2029-13-45' }, ['rental_id', 'start_on', 'end_on']],
    ['contact.changed.email', { to: 'secret-address', customerName: '' }, ['to', 'customerName']],
    ['contact.changed.email', ['secret-list'], ['(payload)']],
  ])('NTF-004: a %s payload off its schema fails with the topic and field names, never the values', async (topic, payload, fields) => {
    const eventId = await addEvent(orgA, topic, payload);
    const error = await plan(orgA, eventId).then(
      () => undefined,
      (thrown: unknown) => thrown,
    );
    expect(error).toBeInstanceOf(NoticePayloadError);
    expect(error).toMatchObject({ topic, fields });
    const text = `${String(error)} ${JSON.stringify(error)} ${(error as Error).stack ?? ''}`;
    expect(text).toContain(topic);
    expect(text).not.toMatch(/secret-|2029-13-45/);
    await expectNothingFor(eventId);
  });

  it('NTF-009: a contact change whose outbox key names no contact version fails with a typed error', async () => {
    const eventId = await addEvent(orgA, 'contact.changed.email', { to: 'meera@acme.test', customerName: 'Beta' }, { key: 'not-a-version' });
    await expect(plan(orgA, eventId)).rejects.toMatchObject({ name: 'NoticePayloadError', fields: ['idempotency_key'] });
  });
});

describe('planner: facts that do not match', () => {
  it('NTF-007: a rental of another customer, or one with no lines, is an error and not a notice', async () => {
    const seed = await seedRental(orgA);
    for (const payloadSeed of [{ rental: seed.rental, customer: await seedCustomer(orgA) }, await seedRental(orgA, { units: 0 })]) {
      const eventId = await addReserved(orgA, payloadSeed);
      await expect(plan(orgA, eventId)).rejects.toMatchObject({ name: 'NoticeSourceError', missing: 'rental' });
      await expectNothingFor(eventId);
    }
  });
});

describe('planner: organizations', () => {
  it('NTF-041: an organization never sees or plans another organization’s event', async () => {
    const eventId = await addReserved(orgB, await seedRental(orgB));
    expect(await plan(orgA, eventId)).toEqual({ outcome: 'skipped', reason: 'event_not_found' });
    await expectNothingFor(eventId);
    await plan(orgB, eventId);
    expect(await noticesOf(eventId)).toMatchObject([{ org_id: orgB }]);
    const seenByA = await db.withOrg(orgA, (q) => q.query('SELECT 1 FROM comms.notice WHERE event_id = $1', [eventId]));
    expect(seenByA.rows).toEqual([]);
  });

  it('NTF-041: an event of one organization that names another’s rental or contact plans nothing', async () => {
    const theirs = await seedRental(orgB);
    const reserved = await addReserved(orgA, theirs);
    await expect(plan(orgA, reserved)).rejects.toBeInstanceOf(NoticeSourceError);
    await expectNothingFor(reserved);
    const version = await one(
      `INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, proposed_by, command_id) VALUES ($1, 'customer', $2, 'Meera', 'meera@acme.test', $3, gen_random_uuid()) RETURNING id`,
      [orgB, theirs.customer, actor],
    );
    const changed = await addContactChanged(orgA, { kind: 'customer', id: theirs.customer }, { versionId: version });
    await expect(plan(orgA, changed)).rejects.toMatchObject({ name: 'NoticeSourceError', missing: 'contact_version' });
    await expectNothingFor(changed);
  });
});
