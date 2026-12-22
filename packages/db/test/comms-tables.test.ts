import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { findRlsCatalogViolations } from '../src/catalog.ts';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';
import { actor, buildWorld, newLine, newUnit } from './slice2-support.ts';
import type { Seed, World } from './slice2-support.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const { orgA, orgB } = seedTwoOrgs();

const appGrants: Record<string, string[]> = {
  'comms.delivery_attempt': ['INSERT', 'SELECT'],
  'comms.delivery_event': ['INSERT', 'SELECT'],
  'comms.notice': ['INSERT', 'SELECT'],
  'comms.org_hold_event': ['SELECT'],
  'comms.org_sender': ['INSERT', 'SELECT'],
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
let worldA: World;
let worldB: World;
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
  worldA = await buildWorld(db.admin, orgA);
  worldB = await buildWorld(db.admin, orgB);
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

  it('NTF-041: two organizations never see or write each other, and an unset organization sees nothing', async () => {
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

  it('NTF-028: app_user holds exactly the planned grants, and nobody else holds any', async () => {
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
    const updatable: Record<string, string[]> = {};
    for (const row of columns.rows) (updatable[row.name] ??= []).push(row.column_name);
    expect(updatable).toEqual(updatableColumns);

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

  it('NTF-041: every unique key starts with org_id', async () => {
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
  });

  it('NTF-002: a second notice for the same event and recipient kind, or the same dedupe key, is refused', async () => {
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

  it('NTF-020: a job seals its secret and drops it when done, and preferences cover optional types only', async () => {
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
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE comms.org_sender SET reply_to = E'a@b.test\\nBcc: x@y.test'`))).rejects.toThrow(/check constraint/);
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE comms.send_daily_count SET complaints = -1`))).rejects.toThrow(/check constraint/);
  });
});

describe('comms lookups (SECURITY DEFINER, founder review item)', () => {
  const jobs: Record<string, string> = {};

  async function job(org: string, name: string, lane: string, nextTry: string, done: boolean): Promise<void> {
    const notice = randomUUID();
    jobs[name] = notice;
    await insert(org, noticeInsert(org, { id: notice }));
    await db.admin.query(`INSERT INTO comms.send_job (org_id, notice_id, lane, next_try_at, done_at) VALUES ($1, $2, $3, now() + $4::interval, CASE WHEN $5 THEN now() END)`, [
      org,
      notice,
      lane,
      nextTry,
      done,
    ]);
  }

  beforeAll(async () => {
    await db.admin.query('DELETE FROM comms.send_job');
    await job(orgA, 'a-due', 'normal', '-1 hour', false);
    await job(orgB, 'b-code', 'priority', '-1 minute', false);
    await job(orgA, 'a-later', 'normal', '1 day', false);
    await job(orgB, 'b-done', 'normal', '-1 day', true);
  });

  it('NTF-019: due jobs of every organization come back with no organization set, priority lane first, and nothing but two ids', async () => {
    const { rows, fields } = await db.app.query<{ ref_org_id: string; ref_id: string }>('SELECT * FROM comms.due_send_jobs(100)');
    expect(fields.map((f) => f.name)).toEqual(['ref_org_id', 'ref_id']);
    expect(rows).toEqual([
      { ref_org_id: orgB, ref_id: jobs['b-code'] },
      { ref_org_id: orgA, ref_id: jobs['a-due'] },
    ]);
  });

  it('NTF-005: organizations with lines out come back as ids only, and can be paged', async () => {
    const all = 'SELECT * FROM comms.orgs_with_lines_out(100)';
    expect((await db.app.query(all)).rows).toEqual([]);

    await db.admin.query(`UPDATE rental.rental_line SET status = 'out' WHERE id = $1`, [worldB.line]);
    const second = await newLine(db.admin, worldB, await newUnit(db.admin, orgB, worldB.model), '2029-02-01', '2029-02-02');
    await db.admin.query(`UPDATE rental.rental_line SET status = 'out' WHERE id = $1`, [second]);
    const one = await db.app.query(all);
    expect(one.fields.map((f) => f.name)).toEqual(['ref_org_id']);
    expect(one.rows).toEqual([{ ref_org_id: orgB }]);

    await db.admin.query(`UPDATE rental.rental_line SET status = 'out' WHERE id = $1`, [worldA.line]);
    expect((await db.app.query('SELECT * FROM comms.orgs_with_lines_out(1)')).rows).toEqual([{ ref_org_id: orgA }]);
    expect((await db.app.query('SELECT * FROM comms.orgs_with_lines_out(100, $1)', [orgA])).rows).toEqual([{ ref_org_id: orgB }]);
  });

  it('NTF-023: a provider message id resolves to its attempt, and an unknown one to nothing', async () => {
    const { rows, fields } = await db.app.query('SELECT * FROM comms.attempt_by_provider_message($1)', [ids[orgB]?.message]);
    expect(fields.map((f) => f.name)).toEqual(['ref_org_id', 'ref_id']);
    expect(rows).toEqual([{ ref_org_id: orgB, ref_id: ids[orgB]?.attempt }]);
    expect((await db.app.query(`SELECT * FROM comms.attempt_by_provider_message('msg-unknown')`)).rows).toEqual([]);
    expect((await db.app.query(`SELECT * FROM comms.attempt_by_provider_message(NULL)`)).rows).toEqual([]);
  });

  it('NTF-041: the lookups do not widen app_user, even right after they ran in the same transaction', async () => {
    await db.withOrg(orgA, async (q) => {
      await q.query('SELECT * FROM comms.due_send_jobs(10)');
      await q.query('SELECT * FROM comms.orgs_with_lines_out(10)');
      await q.query('SELECT * FROM comms.attempt_by_provider_message($1)', [ids[orgB]?.message]);
      for (const table of ['comms.send_job', 'comms.delivery_event', 'comms.delivery_attempt', 'rental.rental_line']) {
        expect((await q.query(`SELECT 1 FROM ${table} WHERE org_id = $1`, [orgB])).rowCount, table).toBe(0);
      }
    });
    for (const table of ['comms.send_job', 'comms.delivery_event', 'rental.rental_line']) {
      expect((await db.app.query(`SELECT 1 FROM ${table}`)).rowCount, table).toBe(0);
    }
  });

  it('NTF-041: owned by migrator, SECURITY DEFINER with a pinned search_path, and only app_user may execute them', async () => {
    const { rows } = await db.admin.query<{ name: string; owner: string; secdef: boolean; config: string[]; public_can: boolean; app_can: boolean; repl_can: boolean }>(
      `SELECT p.proname AS name, pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS secdef, p.proconfig AS config,
              has_function_privilege('public', p.oid, 'EXECUTE') AS public_can,
              has_function_privilege('app_user', p.oid, 'EXECUTE') AS app_can,
              has_function_privilege('powersync_repl', p.oid, 'EXECUTE') AS repl_can
         FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'comms' ORDER BY 1`,
    );
    expect(rows.map((r) => r.name)).toEqual(['attempt_by_provider_message', 'due_send_jobs', 'orgs_with_lines_out']);
    for (const row of rows) {
      expect(row, row.name).toMatchObject({ owner: 'migrator', secdef: true, public_can: false, app_can: true, repl_can: false });
      expect(row.config, row.name).toEqual(expect.arrayContaining(['search_path=pg_catalog, pg_temp']));
    }
  });
});

describe('comms tables stay on the server', () => {
  it('NTF-041: no comms table is in a publication or in the sync rules', async () => {
    const { rows } = await db.admin.query(`SELECT 1 FROM pg_publication_tables WHERE schemaname = 'comms'`);
    expect(rows).toEqual([]);
    expect(readFileSync(path.join(here, '../sync/sync-config.yaml'), 'utf8')).not.toMatch(/comms\./);
  });
});
