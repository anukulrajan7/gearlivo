import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { findRlsCatalogViolations } from '../src/catalog.ts';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';
import { actor } from './slice2-support.ts';
import type { Seed } from './slice2-support.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const { orgA, orgB } = seedTwoOrgs();

const appGrants: Record<string, string[]> = {
  'comms.delivery_attempt': ['INSERT', 'SELECT'],
  'comms.delivery_event': ['INSERT', 'SELECT'],
  'comms.notice': ['INSERT', 'SELECT'],
  'comms.org_hold_event': ['SELECT'],
  'comms.org_sender': ['SELECT'],
  'comms.preference_event': ['INSERT', 'SELECT'],
  'comms.send_daily_count': ['DELETE', 'INSERT', 'SELECT'],
  'comms.send_job': ['INSERT', 'SELECT'],
};

const updatableColumns: Record<string, string[]> = {
  'comms.org_sender': ['display_name', 'footer_line', 'reply_to', 'support_phone', 'updated_at'],
  'comms.send_daily_count': ['complaints', 'hard_bounces', 'sent'],
  'comms.send_job': ['done_at', 'lane', 'next_try_at', 'sealed_secret', 'tries'],
};

const appendOnly = ['comms.notice', 'comms.delivery_attempt', 'comms.delivery_event', 'comms.preference_event', 'comms.org_hold_event'];

interface Ids {
  notice: string;
  attempt: string;
  message: string;
}

let db: TestDatabase;
const ids: Record<string, Ids> = {};

const noticeInsert = (org: string, over: Partial<Record<string, unknown>> = {}): Seed => {
  const row: Record<string, unknown> = {
    org_id: org,
    id: randomUUID(),
    type: 'rental_reserved',
    event_id: randomUUID(),
    recipient_kind: 'billing_contact',
    recipient_id: randomUUID(),
    send_by: '2030-01-08T00:00:00Z',
    dedupe_key: randomUUID(),
    ...over,
  };
  const columns = Object.keys(row);
  return {
    sql: `INSERT INTO comms.notice (${columns.join(', ')}) VALUES (${columns.map((_, i) => `$${String(i + 1)}`).join(', ')})`,
    values: Object.values(row),
  };
};

const commsSeeds: Record<string, (org: string, n: number) => Seed> = {
  'comms.notice': (org) => noticeInsert(org),
  'comms.delivery_attempt': (org, n) => ({
    sql: `INSERT INTO comms.delivery_attempt (org_id, notice_id, attempt_no) VALUES ($1, $2, $3)`,
    values: [org, ids[org]?.notice, n + 1],
  }),
  'comms.delivery_event': (org, n) => ({
    sql: `INSERT INTO comms.delivery_event (org_id, attempt_id, status, provider_event_type, svix_id) VALUES ($1, $2, 'sent', 'email.sent', $3)`,
    values: [org, ids[org]?.attempt, `svix-seed-${String(n)}`],
  }),
  'comms.send_job': (org) => ({
    sql: `INSERT INTO comms.send_job (org_id, notice_id, next_try_at) VALUES ($1, $2, now() + interval '1 day')`,
    values: [org, ids[org]?.notice],
  }),
  'comms.org_sender': (org) => ({
    sql: `INSERT INTO comms.org_sender (org_id, display_name, reply_to) VALUES ($1, 'Acme', 'accounts@acme.test')`,
    values: [org],
  }),
  'comms.preference_event': (org) => ({
    sql: `INSERT INTO comms.preference_event (org_id, contact_kind, contact_id, notice_type, enabled, source, actor_type, actor_id) VALUES ($1, 'recipient', $2, 'return_overdue', false, 'staff', 'user', $3)`,
    values: [org, randomUUID(), actor],
  }),
  'comms.org_hold_event': (org) => ({
    sql: `INSERT INTO comms.org_hold_event (org_id, held, operator_id) VALUES ($1, true, $2)`,
    values: [org, actor],
  }),
  'comms.send_daily_count': (org, n) => ({
    sql: `INSERT INTO comms.send_daily_count (org_id, day, subdomain, sent) VALUES ($1, date '2030-01-01' + $2::int, 'notice', 1)`,
    values: [org, n],
  }),
};

async function insert(org: string, seed: Seed): Promise<void> {
  await db.withOrg(org, (q) => q.query(seed.sql, seed.values));
}

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  for (const org of [orgA, orgB]) {
    const row: Ids = { notice: randomUUID(), attempt: randomUUID(), message: `msg-${org.slice(-2)}` };
    ids[org] = row;
    await insert(org, noticeInsert(org, { id: row.notice }));
    await db.admin.query(`INSERT INTO comms.delivery_attempt (org_id, id, notice_id, attempt_no, address) VALUES ($1, $2, $3, 1, 'rita@example.test')`, [org, row.attempt, row.notice]);
    await db.admin.query(`INSERT INTO comms.delivery_event (org_id, attempt_id, status, provider_message_id) VALUES ($1, $2, 'sent', $3)`, [org, row.attempt, row.message]);
  }
});

afterAll(async () => {
  await db.close();
});

describe('comms tables: isolation and grants', () => {
  it('NTF-041: every table in comms has a seed here, FORCE RLS, a tenant policy and org_id', async () => {
    const { rows } = await db.admin.query<{ name: string }>(
      `SELECT n.nspname || '.' || c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'comms' AND c.relkind = 'r' ORDER BY 1`,
    );
    expect(rows.map((r) => r.name)).toEqual(Object.keys(appGrants));
    expect(Object.keys(commsSeeds).sort()).toEqual(Object.keys(appGrants));
    expect(await findRlsCatalogViolations(db.admin)).toEqual([]);
  });

  it('NTF-041 NTF-019: two organizations never see or write each other, and an unset organization sees nothing', async () => {
    for (const [table, seed] of Object.entries(commsSeeds)) {
      for (const org of [orgA, orgB]) {
        const own = seed(org, 1);
        if (table === 'comms.org_hold_event') await db.admin.query(own.sql, own.values);
        else await insert(org, own);
      }

      const seenByA = await db.withOrg(orgA, (q) => q.query<{ org_id: string }>(`SELECT org_id FROM ${table}`));
      expect(new Set(seenByA.rows.map((r) => r.org_id)), `${table}: A sees only A`).toEqual(new Set([orgA]));

      const leaked = await db.withOrg(orgA, (q) => q.query(`SELECT 1 FROM ${table} WHERE org_id = $1`, [orgB]));
      expect(leaked.rowCount, `${table}: zero B rows for A`).toBe(0);

      const sneak = seed(orgB, 50);
      await expect(insert(orgA, sneak), `${table}: B insert as A`).rejects.toThrow(table === 'comms.org_hold_event' ? /permission denied/ : /row-level security/);

      const unset = await db.app.query(`SELECT 1 FROM ${table}`);
      expect(unset.rowCount, `${table}: zero rows when app.org_id is unset`).toBe(0);
      await expect(db.app.query(seed(orgA, 60).sql, seed(orgA, 60).values), `${table}: insert when app.org_id is unset`).rejects.toThrow(
        table === 'comms.org_hold_event' ? /permission denied/ : /row-level security/,
      );
    }

    const updated = await db.withOrg(orgA, (q) => q.query(`UPDATE comms.send_job SET tries = 9 WHERE org_id = $1`, [orgB]));
    expect(updated.rowCount).toBe(0);
    const removed = await db.withOrg(orgA, (q) => q.query(`DELETE FROM comms.send_daily_count WHERE org_id = $1`, [orgB]));
    expect(removed.rowCount).toBe(0);
  });

  it('NTF-028: UPDATE and DELETE fail as app_user on every append-only comms table', async () => {
    for (const table of appendOnly) {
      await expect(db.withOrg(orgA, (q) => q.query(`UPDATE ${table} SET org_id = org_id`)), `${table} update`).rejects.toThrow(/permission denied/);
      await expect(db.withOrg(orgA, (q) => q.query(`DELETE FROM ${table}`)), `${table} delete`).rejects.toThrow(/permission denied/);
    }
  });

  it('NTF-028 NTF-038: app_user holds exactly the planned grants and cannot write quiet_hours, and nobody else holds any', async () => {
    const tables = await db.admin.query<{ name: string; grantee: string; privilege: string }>(
      `SELECT table_schema || '.' || table_name AS name, grantee, privilege_type AS privilege
         FROM information_schema.role_table_grants
        WHERE table_schema = 'comms' AND grantee IN ('app_user', 'powersync_repl', 'PUBLIC') ORDER BY 1, 3`,
    );
    expect(tables.rows.filter((r) => r.grantee !== 'app_user')).toEqual([]);
    const held: Record<string, string[]> = {};
    for (const row of tables.rows) (held[row.name] ??= []).push(row.privilege);
    expect(held).toEqual(appGrants);

    const columns = await db.admin.query<{ name: string; column_name: string }>(
      `SELECT table_schema || '.' || table_name AS name, column_name FROM information_schema.column_privileges
        WHERE table_schema = 'comms' AND grantee = 'app_user' AND privilege_type = 'UPDATE' ORDER BY 1, 2`,
    );
    const insertable = await db.admin.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.column_privileges
        WHERE table_schema = 'comms' AND table_name = 'org_sender' AND grantee = 'app_user' AND privilege_type = 'INSERT' ORDER BY 1`,
    );
    expect(insertable.rows.map((r) => r.column_name)).toEqual(['display_name', 'footer_line', 'org_id', 'reply_to', 'support_phone', 'updated_at']);
    const updatable: Record<string, string[]> = {};
    for (const row of columns.rows) (updatable[row.name] ??= []).push(row.column_name);
    expect(updatable).toEqual(updatableColumns);

    await expect(
      insert(orgA, { sql: `INSERT INTO comms.org_sender (org_id, display_name, reply_to, quiet_hours) VALUES ($1, 'Acme', 'a@acme.test', '{}')`, values: [orgA] }),
      'quiet_hours on insert',
    ).rejects.toThrow(/permission denied/);

    for (const [table, column] of [
      ['comms.org_sender', 'quiet_hours'],
      ['comms.send_job', 'notice_id'],
      ['comms.send_daily_count', 'day'],
    ] as const) {
      await expect(db.withOrg(orgA, (q) => q.query(`UPDATE ${table} SET ${column} = ${column}`)), `${table}.${column}`).rejects.toThrow(/permission denied/);
    }
    const jobs = await db.withOrg(orgA, (q) => q.query(`UPDATE comms.send_job SET tries = tries + 1, lane = 'priority', next_try_at = now(), sealed_secret = 'v1.a.b'`));
    expect(jobs.rowCount).toBeGreaterThan(0);
  });
});

describe('comms tables: unique keys and closed lists', () => {
  const refused = (seed: Seed, pattern: RegExp) => expect(insert(orgA, seed)).rejects.toThrow(pattern);

  it('NTF-041: every unique key starts with org_id, and one exclusion constraint works across organizations on purpose', async () => {
    const { rows } = await db.admin.query<{ name: string; first: string }>(
      `SELECT i.indexrelid::regclass::text AS name, a.attname AS first
         FROM pg_index i
         JOIN pg_class c ON c.oid = i.indrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace
         JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = i.indkey[0]
        WHERE n.nspname = 'comms' AND i.indisunique`,
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((r) => r.first !== 'org_id')).toEqual([]);
    const across = await db.admin.query(`SELECT conname AS name FROM pg_constraint WHERE connamespace = 'comms'::regnamespace AND contype = 'x'`);
    expect(across.rows).toEqual([{ name: 'delivery_event_message_one_org' }]);
  });

  it('NTF-002 NTF-005: a second notice for the same event and recipient kind, or the same dedupe key, is refused', async () => {
    const event = randomUUID();
    await insert(orgA, noticeInsert(orgA, { event_id: event, dedupe_key: 'line-1:1' }));
    await refused(noticeInsert(orgA, { event_id: event }), /notice_org_id_event_id_recipient_kind_key/);
    await refused(noticeInsert(orgA, { dedupe_key: 'line-1:1' }), /notice_org_id_dedupe_key_key/);
    await insert(orgA, noticeInsert(orgA, { event_id: event, recipient_kind: 'recipient' }));
    await insert(orgB, noticeInsert(orgB, { event_id: event, dedupe_key: 'line-1:1' }));
  });

  it('NTF-023: attempt numbers, svix ids, jobs and daily counts are unique inside one organization', async () => {
    const notice = ids[orgA]?.notice;
    const attempt = ids[orgA]?.attempt;
    await refused({ sql: `INSERT INTO comms.delivery_attempt (org_id, notice_id, attempt_no) VALUES ($1, $2, 1)`, values: [orgA, notice] }, /duplicate key/);
    const event: Seed = { sql: `INSERT INTO comms.delivery_event (org_id, attempt_id, status, provider_event_type, svix_id) VALUES ($1, $2, 'delivered', 'email.delivered', 'svix-once')`, values: [orgA, attempt] };
    await insert(orgA, event);
    await refused(event, /duplicate key/);
    await refused({ sql: `INSERT INTO comms.send_job (org_id, notice_id, next_try_at) VALUES ($1, $2, now())`, values: [orgA, notice] }, /duplicate key/);
    const count: Seed = { sql: `INSERT INTO comms.send_daily_count (org_id, day, subdomain) VALUES ($1, '2031-01-01', 'sign_in')`, values: [orgA] };
    await insert(orgA, count);
    await refused(count, /duplicate key/);
  });

  it('NTF-023: a provider message id belongs to one organization, and may repeat inside it', async () => {
    const accepted = (org: string): Seed => ({ sql: `INSERT INTO comms.delivery_event (org_id, attempt_id, status, provider_message_id) VALUES ($1, $2, 'sent', $3)`, values: [org, ids[org]?.attempt, ids[orgB]?.message] });
    await refused(accepted(orgA), /delivery_event_message_one_org/);
    await insert(orgB, accepted(orgB));
  });

  it('NTF-041: an attempt, event or job cannot point at another organization row', async () => {
    await refused({ sql: `INSERT INTO comms.delivery_attempt (org_id, notice_id, attempt_no) VALUES ($1, $2, 7)`, values: [orgA, ids[orgB]?.notice] }, /foreign key/);
    await refused({ sql: `INSERT INTO comms.delivery_event (org_id, attempt_id, status) VALUES ($1, $2, 'sent')`, values: [orgA, ids[orgB]?.attempt] }, /foreign key/);
    await refused({ sql: `INSERT INTO comms.send_job (org_id, notice_id, next_try_at) VALUES ($1, $2, now())`, values: [orgA, ids[orgB]?.notice] }, /foreign key/);
  });

  it('NTF-007: notice types, recipient kinds and subjects are closed lists', async () => {
    await refused(noticeInsert(orgA, { type: 'newsletter' }), /notice_type_check/);
    await refused(noticeInsert(orgA, { recipient_kind: 'someone@example.test' }), /notice_recipient_kind_check/);
    await refused(noticeInsert(orgA, { subject_kind: 'ticket', subject_id: randomUUID() }), /check constraint/);
    await refused(noticeInsert(orgA, { subject_kind: 'rental' }), /check constraint/);
    await refused(noticeInsert(orgA, { rental_line_id: randomUUID() }), /check constraint/);
    await refused(noticeInsert(orgA, { fields: '[]' }), /check constraint/);
  });

  it('NTF-028: attempts are email only, and events hold only spec statuses and reasons, never an open or click', async () => {
    const attempt = ids[orgA]?.attempt;
    await refused({ sql: `INSERT INTO comms.delivery_attempt (org_id, notice_id, attempt_no, channel) VALUES ($1, $2, 8, 'whatsapp')`, values: [orgA, ids[orgA]?.notice] }, /check constraint/);
    const event = (columns: string, values: string): Seed => ({ sql: `INSERT INTO comms.delivery_event (org_id, attempt_id, ${columns}) VALUES ($1, $2, ${values})`, values: [orgA, attempt] });
    await refused(event('status', `'opened'`), /check constraint/);
    await refused(event('provider_event_type', `'email.opened'`), /check constraint/);
    await refused(event('provider_event_type', `'email.clicked'`), /check constraint/);
    await refused(event('status', `'suppressed'`), /check constraint/);
    await refused(event('status, reason', `'suppressed', 'bounced'`), /check constraint/);
    await refused(event('status, reason', `'sent', 'opted_out'`), /check constraint/);
    await refused(event('svix_id', `'svix-empty'`), /check constraint/);
    await insert(orgA, event('status, reason', `'suppressed', 'fact_changed'`));
    await insert(orgA, event('status, reason', `'failed', 'expired_unsent'`));
    await insert(orgA, event('status, provider_event_type', `'delivered', 'email.complained'`));
    await insert(orgA, event('provider_event_type, svix_id', `'email.something_new', 'svix-unknown'`));
  });

  it('NTF-011 NTF-028: the locale and reason lists are exactly the planned ones', async () => {
    const { rows } = await db.admin.query<{ name: string; def: string }>(
      `SELECT conname AS name, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE connamespace = 'comms'::regnamespace AND conname IN ('delivery_attempt_locale_check', 'delivery_event_reason_check') ORDER BY 1`,
    );
    const literals = rows.map((r) => [...r.def.matchAll(/'([^']+)'::text/g)].map((m) => m[1]));
    expect(literals).toEqual([
      ['en-IN', 'hi-IN', 'te-IN', 'ta-IN', 'kn-IN', 'mr-IN', 'bn-IN'],
      [
        'suppressed',
        ...['suppressed', 'no_verified_contact', 'recipient_inactive', 'opted_out', 'email_disabled', 'fact_changed', 'address_undeliverable'],
        ...['bounced', 'failed', 'provider_unavailable', 'expired_unsent', 'invalid_recipient', 'provider_rejected', 'bounced', 'provider_suppressed'],
      ],
    ]);
  });

  it('NTF-020 NTF-033: a job seals its secret and drops it when done, and preferences cover optional types only', async () => {
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE comms.send_job SET sealed_secret = 'https://example.test/l/token'`))).rejects.toThrow(/check constraint/);
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE comms.send_job SET done_at = now(), sealed_secret = 'v1.a.b'`))).rejects.toThrow(/check constraint/);
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE comms.send_job SET lane = 'bulk'`))).rejects.toThrow(/check constraint/);
    const preference = (type: string | null, source = 'staff', actorType = 'user', actorId: string | null = actor): Seed => ({
      sql: `INSERT INTO comms.preference_event (org_id, contact_kind, contact_id, notice_type, enabled, source, actor_type, actor_id) VALUES ($1, 'customer', $2, $3, false, $4, $5, $6)`,
      values: [orgA, randomUUID(), type, source, actorType, actorId],
    });
    await insert(orgA, preference(null));
    await insert(orgA, preference('rental_reserved', 'provider_complaint', 'system', null));
    for (const type of ['otp', 'contact_changed', 'member_invite', 'link_issued']) await refused(preference(type), /check constraint/);
    await refused(preference(null, 'import'), /check constraint/);
    await refused(preference(null, 'staff', 'user', null), /check constraint/);
  });

  it('NTF-039: sender details keep their limits and counts never go negative', async () => {
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE comms.org_sender SET display_name = ''`))).rejects.toThrow(/check constraint/);
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE comms.org_sender SET display_name = repeat('a', 61)`))).rejects.toThrow(/check constraint/);
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE comms.org_sender SET footer_line = repeat('a', 161)`))).rejects.toThrow(/check constraint/);
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE comms.org_sender SET footer_line = E'a\\nb'`))).rejects.toThrow(/check constraint/);
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE comms.org_sender SET support_phone = repeat('1', 41)`))).rejects.toThrow(/check constraint/);
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE comms.org_sender SET reply_to = E'a@b.test\\nBcc: x@y.test'`))).rejects.toThrow(/check constraint/);
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE comms.send_daily_count SET complaints = -1`))).rejects.toThrow(/check constraint/);
  });
});

describe('comms tables stay on the server', () => {
  it('NTF-041: no comms table is in a publication or in the sync rules', async () => {
    const { rows } = await db.admin.query(`SELECT 1 FROM pg_publication_tables WHERE schemaname = 'comms'`);
    expect(rows).toEqual([]);
    expect(readFileSync(path.join(here, '../sync/sync-config.yaml'), 'utf8')).not.toMatch(/comms\./);
  });
});
