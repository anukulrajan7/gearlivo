import { randomUUID } from 'node:crypto';
import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';
import { buildWorld, newLine, newUnit } from './slice2-support.ts';
import type { World } from './slice2-support.ts';

const { orgA, orgB } = seedTwoOrgs();

// The value of app.definer_scope that opens each policy, and the table it opens.
const scopes = {
  due_send_jobs: 'comms.send_job',
  attempt_by_provider_message: 'comms.delivery_event',
  orgs_with_lines_out: 'rental.rental_line',
};

let db: TestDatabase;
let worldA: World;
let worldB: World;
const ids: Record<string, { attempt: string; message: string }> = {};

async function addNotice(org: string, id: string): Promise<void> {
  await db.withOrg(org, (q) =>
    q.query(
      `INSERT INTO comms.notice (org_id, id, type, event_id, recipient_kind, recipient_id, send_by, dedupe_key)
       VALUES ($1, $2, 'rental_reserved', gen_random_uuid(), 'billing_contact', gen_random_uuid(), '2030-01-08T00:00:00Z', $3)`,
      [org, id, randomUUID()],
    ),
  );
}

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  worldA = await buildWorld(db.admin, orgA);
  worldB = await buildWorld(db.admin, orgB);
  for (const org of [orgA, orgB]) {
    const row = { attempt: randomUUID(), message: `msg-${org.slice(-2)}` };
    const notice = randomUUID();
    ids[org] = row;
    await addNotice(org, notice);
    await db.admin.query(`INSERT INTO comms.delivery_attempt (org_id, id, notice_id, attempt_no) VALUES ($1, $2, $3, 1)`, [org, row.attempt, notice]);
    await db.admin.query(`INSERT INTO comms.delivery_event (org_id, attempt_id, status, provider_message_id) VALUES ($1, $2, 'sent', $3)`, [org, row.attempt, row.message]);
  }
});

afterAll(async () => {
  await db.close();
});

describe('comms lookups (SECURITY DEFINER, ADR-0022)', () => {
  const jobs: Record<string, string> = {};

  async function job(org: string, name: string, lane: string, nextTry: string, done: boolean): Promise<void> {
    const notice = randomUUID();
    jobs[name] = notice;
    await addNotice(org, notice);
    await db.admin.query(`INSERT INTO comms.send_job (org_id, notice_id, lane, next_try_at, done_at) VALUES ($1, $2, $3, now() + $4::interval, CASE WHEN $5 THEN now() END)`, [
      org,
      notice,
      lane,
      nextTry,
      done,
    ]);
  }

  beforeAll(async () => {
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
    // A provider reports several events for one message; the lookup still answers once.
    await db.admin.query(`INSERT INTO comms.delivery_event (org_id, attempt_id, status, provider_message_id) VALUES ($1, $2, 'delivered', $3)`, [orgB, ids[orgB]?.attempt, ids[orgB]?.message]);
    expect((await db.app.query('SELECT * FROM comms.attempt_by_provider_message($1)', [ids[orgB]?.message])).rowCount).toBe(1);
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

  it('NTF-041: app_user gains nothing by setting the scope itself, because the policies are for migrator only', async () => {
    for (const [scope, table] of Object.entries(scopes)) {
      await db.withOrg(orgA, async (q) => {
        await q.query(`SELECT set_config('app.definer_scope', $1, true)`, [scope]);
        expect((await q.query(`SELECT 1 FROM ${table} WHERE org_id = $1`, [orgB])).rowCount, scope).toBe(0);
        expect((await q.query(`SELECT 1 FROM ${table}`)).rowCount, `${scope}: A still sees its own rows`).toBeGreaterThan(0);
      });
      expect((await db.admin.query(`SELECT 1 FROM ${table} WHERE org_id = $1`, [orgB])).rowCount, `${scope}: B has rows to leak`).toBeGreaterThan(0);
    }
    const { rows } = await db.admin.query(
      `SELECT schemaname || '.' || tablename AS name, roles::text[] AS roles, cmd FROM pg_policies WHERE policyname = ANY ($1) ORDER BY 1`,
      [Object.keys(scopes).map((scope) => `definer_${scope}`)],
    );
    expect(rows).toEqual(Object.values(scopes).sort().map((name) => ({ name, roles: ['migrator'], cmd: 'SELECT' })));
  });
});
