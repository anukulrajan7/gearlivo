import { randomUUID } from 'node:crypto';
import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { findRlsCatalogViolations } from '../src/catalog.ts';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';
import { actor, appendOnlyTables, buildWorld, newLine, newSchemas, newUnit, seeds } from './slice2-support.ts';
import type { World } from './slice2-support.ts';

const publishedSlice2Tables = [
  'actions.action_event',
  'actions.action_note',
  'actions.smart_action',
  'actions.smart_action_line',
  'customers.contact_event',
  'customers.contact_version',
  'customers.customer',
  'customers.customer_address',
  'customers.recipient',
  'evidence.evidence_item',
  'rental.rental',
  'rental.rental_line',
  'rental.reservation',
];

const { orgA, orgB } = seedTwoOrgs();
const fullUpdate = new Set([
  'customers.customer',
  'customers.customer_address',
  'customers.recipient',
  'rental.rental',
  'rental.rental_line',
  'rental.reservation',
  'actions.smart_action',
]);

let db: TestDatabase;
let worldA: World;
let worldB: World;

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: 12 });
  worldA = await buildWorld(db.admin, orgA);
  worldB = await buildWorld(db.admin, orgB);
});

afterAll(async () => {
  await db.close();
});

describe('slice 2 tables: RLS and grants', () => {
  it('STD-TEST-11: every table with an org_id in the slice 2 schemas has a seed here (new tables must be added)', async () => {
    const { rows } = await db.admin.query<{ name: string }>(
      `SELECT n.nspname || '.' || c.relname AS name
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = ANY ($1::text[]) AND c.relkind = 'r'
        ORDER BY 1`,
      [[...newSchemas]],
    );
    const names = rows.map((r) => r.name);
    expect(names.length).toBe(Object.keys(seeds).length);
    expect(names.filter((t) => seeds[t] === undefined)).toEqual([]);
  });

  it('STD-DB-02: no table in any tenant schema lacks FORCE RLS, a tenant policy or org_id', async () => {
    expect(await findRlsCatalogViolations(db.admin)).toEqual([]);
  });

  it('STD-TEST-11: two-org loop over every slice 2 table: own rows only, B insert refused, unset org sees nothing', async () => {
    for (const [table, seed] of Object.entries(seeds)) {
      const a = seed(orgA, 1, worldA);
      await db.withOrg(orgA, (q) => q.query(a.sql, a.values));
      const b = seed(orgB, 1, worldB);
      await db.withOrg(orgB, (q) => q.query(b.sql, b.values));

      const seenByA = await db.withOrg(orgA, (q) => q.query<{ org_id: string }>(`SELECT org_id FROM ${table}`));
      expect(seenByA.rows.length, `${table}: A sees rows`).toBeGreaterThan(0);
      expect(new Set(seenByA.rows.map((r) => r.org_id)), `${table}: A sees only A`).toEqual(new Set([orgA]));

      const leaked = await db.withOrg(orgA, (q) => q.query(`SELECT 1 FROM ${table} WHERE org_id = $1`, [orgB]));
      expect(leaked.rowCount, `${table}: zero B rows for A`).toBe(0);

      const sneak = seed(orgB, 99, worldB);
      await expect(db.withOrg(orgA, (q) => q.query(sneak.sql, sneak.values)), `${table}: B insert as A`).rejects.toThrow(/row-level security/);

      if (fullUpdate.has(table)) {
        const updated = await db.withOrg(orgA, (q) => q.query(`UPDATE ${table} SET org_id = org_id WHERE org_id = $1`, [orgB]));
        expect(updated.rowCount, `${table}: update of B's rows touches nothing`).toBe(0);
      }

      const unset = await db.app.query(`SELECT 1 FROM ${table}`);
      expect(unset.rowCount, `${table}: zero rows when app.org_id is unset`).toBe(0);
    }
  });

  it('STD-TEST-12: UPDATE and DELETE fail as app_user on every append-only table', async () => {
    for (const table of appendOnlyTables) {
      await expect(db.withOrg(orgA, (q) => q.query(`UPDATE ${table} SET org_id = org_id`)), `${table} update`).rejects.toThrow(/permission denied/);
      await expect(db.withOrg(orgA, (q) => q.query(`DELETE FROM ${table}`)), `${table} delete`).rejects.toThrow(/permission denied/);
    }
  });

  it('STD-DB-10: app_user has no DELETE anywhere in the slice 2 schemas, and PUBLIC and powersync_repl have no table grant', async () => {
    const { rows } = await db.admin.query<{ table_name: string; grantee: string; privilege_type: string }>(
      `SELECT table_schema || '.' || table_name AS table_name, grantee, privilege_type
         FROM information_schema.role_table_grants WHERE table_schema = ANY ($1::text[])`,
      [[...newSchemas]],
    );
    expect(rows.filter((r) => r.grantee === 'PUBLIC')).toEqual([]);
    const replicationGrants = [...new Set(rows.filter((r) => r.grantee === 'powersync_repl').map((r) => r.table_name))].sort();
    expect(replicationGrants).toEqual(publishedSlice2Tables);
    expect(replicationGrants.filter((t) => t.startsWith('links.'))).toEqual([]);
    expect(rows.filter((r) => r.grantee === 'powersync_repl' && r.privilege_type !== 'SELECT')).toEqual([]);
    expect(rows.filter((r) => r.grantee === 'app_user' && (r.privilege_type === 'DELETE' || r.privilege_type === 'TRUNCATE'))).toEqual([]);
  });

  it('STD-DB-37: exactly the 13 tables the S2-T12 streams read are published, and finance, links and verification codes are not', async () => {
    const { rows } = await db.admin.query<{ name: string }>(
      `SELECT schemaname || '.' || tablename AS name FROM pg_publication_tables WHERE schemaname = ANY ($1::text[]) ORDER BY 1`,
      [[...newSchemas]],
    );
    expect(rows.map((r) => r.name)).toEqual(publishedSlice2Tables);
    expect(rows.filter((r) => r.name.startsWith('links.'))).toEqual([]);
    const { rows: linkPublications } = await db.admin.query<{ name: string }>(`SELECT tablename AS name FROM pg_publication_tables WHERE schemaname = 'links'`);
    expect(linkPublications).toEqual([]);
  });
});

describe('ADR-0001: reservation exclusion constraint', () => {
  const linesFor = async (world: World): Promise<{ asset: string; line: string }> => {
    const asset = await newUnit(db.admin, world.org, world.model);
    const line = await newLine(db.admin, world, asset, '2031-01-01', '2031-12-31');
    return { asset, line };
  };

  const reserve = (q: pg.PoolClient, w: World, ids: { asset: string; line: string }, start: string, end: string, status = 'held') =>
    q.query(
      `INSERT INTO rental.reservation (org_id, rental_id, rental_line_id, asset_id, start_on, end_on, status, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [w.org, w.rental, ids.line, ids.asset, start, end, status, actor],
    );

  const reserveInTx = async (w: World, ids: { asset: string; line: string }, start: string, end: string) => {
    const client = await db.app.connect();
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.org_id', $1, true)`, [w.org]);
    return { client, run: () => reserve(client, w, ids, start, end) };
  };

  it('ADR-0001: two connections insert overlapping dates for one unit, exactly one commits and the other fails 23P01', async () => {
    const ids = await linesFor(worldA);
    const first = await reserveInTx(worldA, ids, '2031-03-01', '2031-03-03');
    const second = await reserveInTx(worldA, ids, '2031-03-02', '2031-03-04');
    try {
      await first.run();
      const blocked = second.run().then(
        () => 'committed',
        (error: unknown) => (error instanceof Error && 'code' in error ? String(error.code) : 'other'),
      );
      await new Promise((resolve) => setTimeout(resolve, 300));
      await first.client.query('COMMIT');
      expect(await blocked).toBe('23P01');
    } finally {
      await second.client.query('ROLLBACK');
      first.client.release();
      second.client.release();
    }
    const { rows } = await db.admin.query<{ n: string }>(`SELECT count(*)::text AS n FROM rental.reservation WHERE asset_id = $1`, [ids.asset]);
    expect(rows[0]?.n).toBe('1');
  });

  it('ADR-0001: the waiting insert goes through when the first transaction rolls back', async () => {
    const ids = await linesFor(worldA);
    const first = await reserveInTx(worldA, ids, '2031-04-01', '2031-04-03');
    const second = await reserveInTx(worldA, ids, '2031-04-02', '2031-04-04');
    try {
      await first.run();
      const waiting = second.run();
      await new Promise((resolve) => setTimeout(resolve, 300));
      await first.client.query('ROLLBACK');
      await waiting;
      await second.client.query('COMMIT');
    } finally {
      first.client.release();
      second.client.release();
    }
    const { rows } = await db.admin.query<{ n: string }>(`SELECT count(*)::text AS n FROM rental.reservation WHERE asset_id = $1`, [ids.asset]);
    expect(rows[0]?.n).toBe('1');
  });

  it('GP-005: eight parallel overlapping inserts for one unit commit exactly one row', async () => {
    const ids = await linesFor(worldA);
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, (_, i) => db.withOrg(orgA, (q) => reserve(q, worldA, ids, `2031-05-0${String(i + 1)}`, '2031-05-09'))),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    // Eight GiST exclusion inserts can also deadlock or serialize-fail each other; S2-T6 will serialize reservations with per-unit advisory locks.
    for (const r of results) {
      if (r.status === 'rejected') expect(['23P01', '40P01', '40001']).toContain(String((r.reason as { code?: string }).code));
    }
  });

  it('GP-056: back-to-back ranges both succeed (end 3 Nov, start 4 Nov), start on the same last day fails', async () => {
    const ids = await linesFor(worldA);
    await db.withOrg(orgA, (q) => reserve(q, worldA, ids, '2031-11-01', '2031-11-03'));
    await db.withOrg(orgA, (q) => reserve(q, worldA, ids, '2031-11-04', '2031-11-06'));
    await expect(db.withOrg(orgA, (q) => reserve(q, worldA, ids, '2031-11-06', '2031-11-08'))).rejects.toMatchObject({ code: '23P01' });
  });

  it('ADR-0001: two organizations reserving the same dates never conflict', async () => {
    const a = await linesFor(worldA);
    const b = await linesFor(worldB);
    await Promise.all([
      db.withOrg(orgA, (q) => reserve(q, worldA, a, '2031-06-01', '2031-06-05')),
      db.withOrg(orgB, (q) => reserve(q, worldB, b, '2031-06-01', '2031-06-05')),
    ]);
  });

  it('ADR-0001: a released or ended reservation never blocks a new one', async () => {
    const ids = await linesFor(worldA);
    await db.withOrg(orgA, (q) => reserve(q, worldA, ids, '2031-07-01', '2031-07-05', 'released'));
    await db.withOrg(orgA, (q) => reserve(q, worldA, ids, '2031-07-01', '2031-07-05', 'ended'));
    await db.withOrg(orgA, (q) => reserve(q, worldA, ids, '2031-07-01', '2031-07-05'));
  });

  it('ADR-0001: an extension (UPDATE of end_on) into the next renter range fails 23P01 and changes nothing', async () => {
    const ids = await linesFor(worldA);
    await db.withOrg(orgA, (q) => reserve(q, worldA, ids, '2031-08-01', '2031-08-03'));
    await db.withOrg(orgA, (q) => reserve(q, worldA, ids, '2031-08-04', '2031-08-06'));
    await expect(
      db.withOrg(orgA, (q) => q.query(`UPDATE rental.reservation SET end_on = '2031-08-05' WHERE asset_id = $1 AND start_on = '2031-08-01'`, [ids.asset])),
    ).rejects.toMatchObject({ code: '23P01' });
    const { rows } = await db.admin.query<{ end_on: string }>(`SELECT end_on::text AS end_on FROM rental.reservation WHERE asset_id = $1 AND start_on = '2031-08-01'`, [ids.asset]);
    expect(rows[0]?.end_on).toBe('2031-08-03');
  });

  it('ADR-0001: the constraint is not deferrable, is named reservation_no_overlap and leads with org_id', async () => {
    const { rows } = await db.admin.query<{ conname: string; condeferrable: boolean; def: string }>(
      `SELECT conname, condeferrable, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = 'rental.reservation'::regclass AND contype = 'x'`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.conname).toBe('reservation_no_overlap');
    expect(rows[0]?.condeferrable).toBe(false);
    expect(rows[0]?.def).toMatch(/\(org_id WITH =, asset_id WITH =, daterange\(start_on, end_on, '\[\]'::text\) WITH &&\)/);
    expect(rows[0]?.def).toMatch(/status = ANY|status IN|WHERE/);
  });

  it('ADR-0001: btree_gist installs as a non-superuser that has CREATE on the database (the migrator path)', async () => {
    const trusted = await db.admin.query<{ trusted: boolean }>(`SELECT trusted FROM pg_available_extension_versions WHERE name = 'btree_gist' ORDER BY version DESC LIMIT 1`);
    expect(trusted.rows[0]?.trusted).toBe(true);
    const migrator = await db.admin.query<{ rolsuper: boolean; rolbypassrls: boolean }>(`SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'migrator'`);
    expect(migrator.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });

    const scratch = `ext_probe_${String(Date.now())}`;
    const role = `ext_role_${String(Date.now())}`;
    const password = `pw${String(Date.now())}`;
    await db.admin.query(`CREATE ROLE ${role} LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '${password}'`);
    await db.admin.query(`CREATE DATABASE ${scratch}`);
    try {
      await db.admin.query(`GRANT CREATE ON DATABASE ${scratch} TO ${role}`);
      const url = new URL(db.adminUrl);
      url.pathname = `/${scratch}`;
      url.username = role;
      url.password = password;
      const client = new pg.Client({ connectionString: url.toString() });
      await client.connect();
      try {
        const who = await client.query<{ rolsuper: boolean }>(`SELECT rolsuper FROM pg_roles WHERE rolname = current_user`);
        expect(who.rows[0]?.rolsuper).toBe(false);
        await client.query('CREATE EXTENSION IF NOT EXISTS btree_gist');
        const installed = await client.query(`SELECT 1 FROM pg_extension WHERE extname = 'btree_gist'`);
        expect(installed.rowCount).toBe(1);
      } finally {
        await client.end();
      }
    } finally {
      await db.admin.query(`DROP DATABASE IF EXISTS ${scratch} WITH (FORCE)`);
      await db.admin.query(`DROP ROLE IF EXISTS ${role}`);
    }
  });
});

describe('RF-003 and RF-005: price policy windows', () => {
  const insertPolicy = (model: string, basis: string, from: string, to: string | null, org = orgA) =>
    db.withOrg(org, (q) =>
      q.query(`INSERT INTO finance.price_policy (org_id, model_id, rate_basis, rate_paise, effective_from, effective_to, created_by) VALUES ($1, $2, $3, 12000, $4, $5, $6)`, [org, model, basis, from, to, actor]),
    );

  it('RF-003: overlapping windows for one model and basis are refused by the exclusion constraint (23P01)', async () => {
    await insertPolicy(worldA.model, 'weekly', '2032-01-01', '2032-01-31');
    await expect(insertPolicy(worldA.model, 'weekly', '2032-01-31', '2032-02-15')).rejects.toMatchObject({ code: '23P01' });
    await expect(insertPolicy(worldA.model, 'weekly', '2031-12-01', null)).rejects.toMatchObject({ code: '23P01' });
  });

  it('RF-003: adjacent windows, another basis and another organization are all allowed', async () => {
    await insertPolicy(worldA.model, 'monthly', '2032-01-01', '2032-01-31');
    await insertPolicy(worldA.model, 'monthly', '2032-02-01', null);
    await insertPolicy(worldA.model, 'daily', '2032-01-15', null);
    await insertPolicy(worldB.model, 'monthly', '2032-01-01', null, orgB);
  });

  it('RF-003: a second open-ended policy for the same model and basis is refused', async () => {
    await insertPolicy(worldA.model, 'daily', '2040-01-01', null).catch(() => undefined);
    await expect(insertPolicy(worldA.model, 'daily', '2041-01-01', null)).rejects.toMatchObject({ code: '23P01' });
  });

  it('RF-005: supersede sets effective_to once and the new window is then accepted', async () => {
    const model = worldB.model;
    await insertPolicy(model, 'weekly', '2033-01-01', null, orgB);
    await db.withOrg(orgB, (q) => q.query(`UPDATE finance.price_policy SET effective_to = '2033-02-28' WHERE model_id = $1 AND rate_basis = 'weekly' AND effective_from = '2033-01-01'`, [model]));
    await insertPolicy(model, 'weekly', '2033-03-01', null, orgB);
    await expect(
      db.withOrg(orgB, (q) => q.query(`UPDATE finance.price_policy SET effective_to = '2033-02-20' WHERE model_id = $1 AND rate_basis = 'weekly' AND effective_from = '2033-01-01'`, [model])),
    ).rejects.toThrow(/one update/);
  });

  it('RF-005: rate, model, basis and start date cannot be edited and a policy cannot be deleted', async () => {
    for (const column of ['rate_paise = 1', 'model_id = model_id', 'effective_from = effective_from']) {
      await expect(db.withOrg(orgA, (q) => q.query(`UPDATE finance.price_policy SET ${column}`)), column).rejects.toThrow(/permission denied/);
    }
    await expect(db.withOrg(orgA, (q) => q.query(`DELETE FROM finance.price_policy`))).rejects.toThrow(/permission denied/);
  });

  it('RF-001: rate and deposit are positive paise and late_fee_bp stays within 0..30000', async () => {
    for (const bad of ['rate_paise = 0', 'late_fee_bp = 30001']) {
      const sql = bad.startsWith('rate')
        ? `INSERT INTO finance.price_policy (org_id, model_id, rate_basis, rate_paise, effective_from, created_by) VALUES ('${orgA}', '${worldA.model}', 'daily', 0, '2050-01-01', '${actor}')`
        : `INSERT INTO finance.price_policy (org_id, model_id, rate_basis, rate_paise, late_fee_bp, effective_from, created_by) VALUES ('${orgA}', '${worldA.model}', 'daily', 1, 30001, '2050-01-01', '${actor}')`;
      await expect(db.withOrg(orgA, (q) => q.query(sql)), bad).rejects.toThrow(/check constraint/);
    }
  });
});

describe('RF-017: the ledger is append-only', () => {
  it('RF-017: UPDATE and DELETE on finance.ledger_entry fail as app_user', async () => {
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE finance.ledger_entry SET amount_paise = 1`))).rejects.toThrow(/permission denied/);
    await expect(db.withOrg(orgA, (q) => q.query(`DELETE FROM finance.ledger_entry`))).rejects.toThrow(/permission denied/);
  });

  it('RF-017: the trigger also stops UPDATE and DELETE for a superuser-level connection', async () => {
    await expect(db.admin.query(`UPDATE finance.ledger_entry SET amount_paise = 1`)).rejects.toThrow(/append-only/);
    await expect(db.admin.query(`DELETE FROM finance.ledger_entry`)).rejects.toThrow(/append-only/);
  });

  it('RF-017: amount_paise is a bigint greater than 0', async () => {
    const col = await db.admin.query<{ data_type: string }>(`SELECT data_type FROM information_schema.columns WHERE table_schema = 'finance' AND table_name = 'ledger_entry' AND column_name = 'amount_paise'`);
    expect(col.rows[0]?.data_type).toBe('bigint');
    for (const amount of [0, -5]) {
      await expect(
        db.withOrg(orgA, (q) =>
          q.query(
            `INSERT INTO finance.ledger_entry (org_id, type, amount_paise, customer_id, payment_method, actor_id, command_id) VALUES ($1, 'payment_recorded', $2, $3, 'cash', $4, gen_random_uuid())`,
            [orgA, amount, worldA.customer, actor],
          ),
        ),
      ).rejects.toThrow(/check constraint/);
    }
  });

  it('RF-028: a reversal needs a reason and the entry it reverses, and one entry is reversed only once', async () => {
    const reverse = (reason: string | null, target: string | null) =>
      db.withOrg(orgA, (q) =>
        q.query(
          `INSERT INTO finance.ledger_entry (org_id, type, amount_paise, customer_id, rental_id, rental_line_id, reverses_entry_id, reason_code, actor_id, command_id)
           VALUES ($1, 'reversal', 500000, $2, $3, $4, $5, $6, $7, gen_random_uuid())`,
          [orgA, worldA.customer, worldA.rental, worldA.line, target, reason, actor],
        ),
      );
    await expect(reverse('wrong_amount', null)).rejects.toThrow(/check constraint/);
    await expect(reverse(null, worldA.ledger)).rejects.toThrow(/check constraint/);
    await reverse('wrong_amount', worldA.ledger);
    await expect(reverse('wrong_amount', worldA.ledger)).rejects.toMatchObject({ code: '23505' });
  });

  it('GP-029: a deposit entry must name its rental line, and a charge needs its rental and kind', async () => {
    await expect(
      db.withOrg(orgA, (q) => q.query(`INSERT INTO finance.ledger_entry (org_id, type, amount_paise, customer_id, actor_id, command_id) VALUES ($1, 'deposit_held', 100, $2, $3, gen_random_uuid())`, [orgA, worldA.customer, actor])),
    ).rejects.toThrow(/check constraint/);
    await expect(
      db.withOrg(orgA, (q) => q.query(`INSERT INTO finance.ledger_entry (org_id, type, amount_paise, customer_id, actor_id, command_id) VALUES ($1, 'charge_posted', 100, $2, $3, gen_random_uuid())`, [orgA, worldA.customer, actor])),
    ).rejects.toThrow(/check constraint/);
  });

  it('GP-031: a solo approval needs a reason of 10 to 200 characters and a rejection cannot be solo', async () => {
    const decide = (solo: boolean, reason: string | null, decision: string) =>
      db.withOrg(orgA, async (q) => {
        const adj = await q.query<{ id: string }>(
          `INSERT INTO finance.deposit_adjustment (org_id, rental_id, rental_line_id, amount_paise, reason_code, discrepancy_id, proposed_by, command_id) VALUES ($1, $2, $3, 10, 'x', $5, $4, gen_random_uuid()) RETURNING id`,
          [orgA, worldA.rental, worldA.line, actor, worldA.discrepancy],
        );
        const entry = decision === 'approved'
          ? (await q.query<{ id: string }>(`INSERT INTO finance.ledger_entry (org_id, type, amount_paise, customer_id, rental_id, rental_line_id, actor_id, command_id) VALUES ($1, 'deposit_adjusted', 10, $2, $3, $4, $5, gen_random_uuid()) RETURNING id`, [orgA, worldA.customer, worldA.rental, worldA.line, actor])).rows[0]?.id ?? null
          : null;
        return q.query(
          `INSERT INTO finance.deposit_adjustment_decision (org_id, adjustment_id, decision, decided_by, solo_approval, solo_reason, ledger_entry_id, reason_code, command_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, gen_random_uuid())`,
          [orgA, adj.rows[0]?.id, decision, actor, solo, reason, entry, decision === 'rejected' ? 'wrong_amount' : null],
        );
      });
    await expect(decide(true, 'short', 'approved')).rejects.toThrow(/check constraint/);
    await expect(decide(true, null, 'approved')).rejects.toThrow(/check constraint/);
    await expect(decide(true, 'a proper reason here', 'rejected')).rejects.toThrow(/check constraint/);
    await decide(true, 'only owner on the team', 'approved');
  });

  it('GP-031: one decision per adjustment', async () => {
    const decide = () =>
      db.withOrg(orgA, (q) =>
        q.query(`INSERT INTO finance.deposit_adjustment_decision (org_id, adjustment_id, decision, decided_by, reason_code, command_id) VALUES ($1, $2, 'rejected', $3, 'wrong_amount', gen_random_uuid())`, [orgA, worldA.adjustment, actor]),
      );
    await decide();
    await expect(decide()).rejects.toMatchObject({ code: '23505' });
  });
});

describe('customers, actions, links and evidence rules', () => {
  it('CUR-002: a GSTIN is 15 uppercase letters or digits', async () => {
    const insert = (gstin: string) =>
      db.withOrg(orgA, (q) => q.query(`INSERT INTO customers.customer (org_id, legal_name, legal_name_key, gstin, created_by) VALUES ($1, 'G', 'g', $2, $3)`, [orgA, gstin, actor]));
    await expect(insert('29abcde1234f1z5')).rejects.toThrow(/check constraint/);
    await expect(insert('29ABCDE1234F1Z')).rejects.toThrow(/check constraint/);
    await insert('29ABCDE1234F1Z5');
  });

  it('CUR-048: a billing address needs its state, and a PIN has 6 digits', async () => {
    await expect(
      db.withOrg(orgA, (q) => q.query(`INSERT INTO customers.customer (org_id, legal_name, legal_name_key, billing_address_lines, created_by) VALUES ($1, 'B', 'b', '1 Road', $2)`, [orgA, actor])),
    ).rejects.toThrow(/check constraint/);
    await expect(
      db.withOrg(orgA, (q) => q.query(`INSERT INTO customers.customer (org_id, legal_name, legal_name_key, billing_address_lines, billing_state, billing_pin, created_by) VALUES ($1, 'B', 'b', '1 Road', 'Kerala', '123', $2)`, [orgA, actor])),
    ).rejects.toThrow(/check constraint/);
  });

  it('CUR-007: a second active recipient of one customer with the same employee ID is refused', async () => {
    const add = (employee: string, status = 'active') =>
      db.withOrg(orgA, (q) => q.query(`INSERT INTO customers.recipient (org_id, customer_id, employee_id, status, created_by) VALUES ($1, $2, $3, $4, $5)`, [orgA, worldA.customer, employee, status, actor]));
    await add('E-1');
    await expect(add('E-1')).rejects.toMatchObject({ code: '23505' });
    await add('E-1', 'inactive');
  });

  it('CUR-013: contact versions and events cannot be updated or deleted, and each lifecycle step is recorded once per version', async () => {
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE customers.contact_version SET email = 'changed@example.test'`))).rejects.toThrow(/permission denied/);
    await expect(db.withOrg(orgA, (q) => q.query(`DELETE FROM customers.contact_event`))).rejects.toThrow(/permission denied/);
    const add = () => db.withOrg(orgA, (q) => q.query(`INSERT INTO customers.contact_event (org_id, contact_version_id, kind) VALUES ($1, $2, 'superseded')`, [orgA, worldA.contactVersion]));
    await add();
    await expect(add()).rejects.toMatchObject({ code: '23505' });
  });

  it('CUR-006: there is no way to delete a customer or recipient as app_user', async () => {
    await expect(db.withOrg(orgA, (q) => q.query(`DELETE FROM customers.customer`))).rejects.toThrow(/permission denied/);
    await expect(db.withOrg(orgA, (q) => q.query(`DELETE FROM customers.recipient`))).rejects.toThrow(/permission denied/);
  });

  it('SA-015: an action type outside the seven is refused, and an action needs an asset or a rental', async () => {
    const insert = (type: string, asset: string | null) =>
      db.withOrg(orgA, (q) => q.query(`INSERT INTO actions.smart_action (org_id, type, state, origin, asset_id, proposed_by) VALUES ($1, $2, 'proposed', 'operator', $3, $4)`, [orgA, type, asset, actor]));
    await expect(insert('TICKET', worldA.asset)).rejects.toThrow(/check constraint/);
    await expect(insert('INSPECT', null)).rejects.toThrow(/check constraint/);
    await insert('REPAIR', worldA.asset);
  });

  it('SA-015: every one of the seven types passes the type CHECK; the deferred lines rule is held back and the transaction rolls back', async () => {
    const types = ['DELIVER', 'COLLECT', 'RETURN', 'INSPECT', 'REPAIR', 'REPLACE', 'EXTEND'];
    const assets = await Promise.all(types.map(() => newUnit(db.admin, orgA, worldA.model)));
    const client = await db.admin.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET CONSTRAINTS ALL DEFERRED');
      for (const [i, type] of types.entries()) {
        const { rowCount } = await client.query(
          `INSERT INTO actions.smart_action (org_id, type, state, origin, rental_id, asset_id, proposed_by) VALUES ($1, $2, 'proposed', 'operator', $3, $4, $5)`,
          [orgA, type, worldA.rental, assets[i], actor],
        );
        expect(rowCount, type).toBe(1);
      }
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });

  it('SA-016: smart_action has no title, description, category, priority or custom field column', async () => {
    const { rows } = await db.admin.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = 'actions' AND column_name ~* '(title|description|category|priority|custom|comment)'`,
    );
    expect(rows).toEqual([]);
  });

  it('SA-043: a note is 1 to 500 characters and an event holds at most one note', async () => {
    const note = (event: string, body: string) =>
      db.withOrg(orgA, (q) => q.query(`INSERT INTO actions.action_note (org_id, event_id, author_id, body) VALUES ($1, $2, $3, $4)`, [orgA, event, actor, body]));
    await expect(note(worldA.event, '')).rejects.toThrow(/check constraint/);
    await expect(note(worldA.event, 'x'.repeat(501))).rejects.toThrow(/check constraint/);
    await note(worldA.event, 'x'.repeat(500));
    await expect(note(worldA.event, 'second note')).rejects.toMatchObject({ code: '23505' });
  });

  it('SA-005: a retried command does not append a second event of the same kind to one action', async () => {
    const command = '00000000-0000-4000-8000-0000000000e5';
    const add = () =>
      db.withOrg(orgA, (q) => q.query(`INSERT INTO actions.action_event (org_id, action_id, kind, actor_type, actor_id, command_id) VALUES ($1, $2, 'approved', 'user', $3, $4)`, [orgA, worldA.action, actor, command]));
    await add();
    await expect(add()).rejects.toMatchObject({ code: '23505' });
  });

  it('LNK-001: a link stores a 32-byte token hash, never a token, and the schema has no token column', async () => {
    const insert = (hash: string) =>
      db.withOrg(orgA, (q) =>
        q.query(
          `INSERT INTO links.secure_link (org_id, link_ref, token_hash, purpose, resource_key, scope, expires_at, issued_by, command_id)
           VALUES ($1, $2, decode($3, 'hex'), 'handover_ack', $4, '{}'::jsonb, now() + interval '1 day', $5, gen_random_uuid())`,
          [orgA, `ref-${hash.slice(0, 6)}`, hash, `res-${hash.slice(0, 6)}`, actor],
        ),
      );
    await expect(insert('ab'.repeat(16))).rejects.toThrow(/check constraint/);
    await expect(insert('cd'.repeat(33))).rejects.toThrow(/check constraint/);
    await insert('ef'.repeat(32));
    const { rows } = await db.admin.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_schema = 'links' AND column_name ~* '(^token$|token_plain|raw|secret|url)'`);
    expect(rows).toEqual([]);
  });

  it('LNK-008: only one live link per purpose and resource, and a revoked one frees the slot', async () => {
    const issue = (ref: string) =>
      db.withOrg(orgA, (q) =>
        q.query(
          `INSERT INTO links.secure_link (org_id, link_ref, token_hash, purpose, resource_key, scope, expires_at, issued_by, command_id)
           VALUES ($1, $2, decode(md5($2) || md5($2 || 'x'), 'hex'), 'preference_opt_out', 'recipient:one', '{}'::jsonb, now() + interval '1 day', $3, gen_random_uuid())`,
          [orgA, ref, actor],
        ),
      );
    await issue('first');
    await expect(issue('second')).rejects.toMatchObject({ code: '23505' });
    await db.withOrg(orgA, (q) => q.query(`UPDATE links.secure_link SET revoked_at = now(), revoke_reason = 'reissued' WHERE link_ref = 'first'`));
    await issue('second');
  });

  it('LNK-024: app_user can change use_count and the revoke columns only, and never delete a link', async () => {
    await db.withOrg(orgA, (q) => q.query(`UPDATE links.secure_link SET use_count = use_count + 1 WHERE link_ref = 'ref-1'`));
    for (const column of ["expires_at = now() + interval '9 days'", "scope = '{}'::jsonb", 'max_uses = 99', 'token_hash = token_hash']) {
      await expect(db.withOrg(orgA, (q) => q.query(`UPDATE links.secure_link SET ${column}`)), column).rejects.toThrow(/permission denied/);
    }
    await expect(db.withOrg(orgA, (q) => q.query(`DELETE FROM links.secure_link`))).rejects.toThrow(/permission denied/);
  });

  it('LNK-013: there is no stored state column on a link', async () => {
    const { rows } = await db.admin.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_schema = 'links' AND table_name = 'secure_link' AND column_name IN ('state', 'status')`);
    expect(rows).toEqual([]);
  });

  const insertEvidence = (key: (org: string, id: string) => string, sha = 'aa'.repeat(32)) =>
    db.withOrg(orgA, (q) =>
      q.query<{ id: string }>(
        `WITH i AS (SELECT gen_random_uuid() AS id)
         INSERT INTO evidence.evidence_item (org_id, id, kind, step, rental_id, storage_key, content_type, size_bytes_declared, sha256_declared, captured_at, captured_by, upload_expires_at, command_id)
         SELECT $1::uuid, id, 'photo', 'return', $2::uuid, $3 || id::text || $4, 'image/jpeg', 10, decode($5, 'hex'), now(), $6::uuid, now() + interval '1 hour', gen_random_uuid() FROM i RETURNING id`,
        [orgA, worldA.rental, key(orgA, '').split('|')[0], key(orgA, '').split('|')[1] ?? '/p.jpg', sha, actor],
      ),
    );

  it('EVD-013: a storage key outside org/<org_id>/evidence/<evidence_id>/ is refused', async () => {
    await expect(insertEvidence(() => `org/${orgB}/evidence/|/p.jpg`)).rejects.toThrow(/check constraint/);
    await expect(insertEvidence(() => `org/${orgA}/evidence/other-id|/p.jpg`)).rejects.toThrow(/check constraint/);
    const ok = await insertEvidence((org) => `org/${org}/evidence/|/p.jpg`);
    expect(ok.rowCount).toBe(1);
  });

  it('EVD-016: only a stored item has a computed hash equal to the declared one', async () => {
    const created = await insertEvidence((org) => `org/${org}/evidence/|/q.jpg`);
    const id = created.rows[0]?.id ?? '';
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE evidence.evidence_item SET status = 'stored' WHERE id = $1`, [id]))).rejects.toThrow(/check constraint/);
    await expect(
      db.withOrg(orgA, (q) => q.query(`UPDATE evidence.evidence_item SET status = 'stored', size_bytes_stored = 10, sha256_computed = decode($2, 'hex') WHERE id = $1`, [id, 'bb'.repeat(32)])),
    ).rejects.toThrow(/check constraint/);
  });

  it('EVD-012: a stored record is immutable; only a supersede is allowed, and a superseded one is final', async () => {
    const created = await insertEvidence((org) => `org/${org}/evidence/|/r.jpg`);
    const id = created.rows[0]?.id ?? '';
    await db.withOrg(orgA, (q) => q.query(`UPDATE evidence.evidence_item SET status = 'stored', size_bytes_stored = 10, sha256_computed = sha256_declared WHERE id = $1`, [id]));
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE evidence.evidence_item SET size_bytes_stored = 11 WHERE id = $1`, [id]))).rejects.toThrow(/immutable/);
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE evidence.evidence_item SET status = 'integrity_failed' WHERE id = $1`, [id]))).rejects.toThrow(/immutable/);
    await db.withOrg(orgA, (q) => q.query(`UPDATE evidence.evidence_item SET status = 'superseded' WHERE id = $1`, [id]));
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE evidence.evidence_item SET status = 'uploading' WHERE id = $1`, [id]))).rejects.toThrow(/final|immutable/);
    await expect(db.withOrg(orgA, (q) => q.query(`DELETE FROM evidence.evidence_item`))).rejects.toThrow(/permission denied/);
  });

  it('EVD-010: a hash mismatch moves an upload to integrity_failed, which is final', async () => {
    const created = await insertEvidence((org) => `org/${org}/evidence/|/s.jpg`);
    const id = created.rows[0]?.id ?? '';
    await db.withOrg(orgA, (q) => q.query(`UPDATE evidence.evidence_item SET status = 'integrity_failed', sha256_computed = decode($2, 'hex'), size_bytes_stored = 10 WHERE id = $1`, [id, 'cc'.repeat(32)]));
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE evidence.evidence_item SET status = 'uploading' WHERE id = $1`, [id]))).rejects.toThrow(/final/);
  });
});

describe('handover tables (S2-T7)', () => {
  it('GP-078: the action event kind scan_removed is allowed; an unknown kind is still refused', async () => {
    const insert = (kind: string) =>
      db.admin.query(`INSERT INTO actions.action_event (org_id, action_id, kind, actor_type, actor_id, command_id) VALUES ($1, $2, $3, 'user', $4, gen_random_uuid())`, [orgA, worldA.action, kind, actor]);
    await expect(insert('scan_removed')).resolves.toBeDefined();
    await expect(insert('scan_deleted')).rejects.toThrow(/check constraint/);
  });

  it('GP-078: a scan has at most one removal', async () => {
    const scan = await db.admin.query<{ id: string }>(
      `INSERT INTO rental.handover_scan (org_id, action_id, rental_line_id, asset_id, serial_entered, method, actor_id, command_id) VALUES ($1, $2, $3, $4, 'S', 'scan', $5, gen_random_uuid()) RETURNING id`,
      [orgA, worldA.action, worldA.line, worldA.asset, actor],
    );
    const removal = () =>
      db.admin.query(`INSERT INTO rental.handover_scan_removal (org_id, scan_id, action_id, rental_line_id, actor_id, command_id) VALUES ($1, $2, $3, $4, $5, gen_random_uuid())`, [
        orgA,
        scan.rows[0]?.id,
        worldA.action,
        worldA.line,
        actor,
      ]);
    await expect(removal()).resolves.toBeDefined();
    await expect(removal()).rejects.toThrow(/duplicate key/);
  });

  it('GP-011, GP-OQ-24: a manual scan needs the reason label unreadable, and no other reason is stored', async () => {
    const insert = (method: string, reason: string | null) =>
      db.admin.query(
        `INSERT INTO rental.handover_scan (org_id, action_id, rental_line_id, asset_id, serial_entered, method, manual_reason, actor_id, command_id) VALUES ($1, $2, $3, $4, 'S', $5, $6, $7, gen_random_uuid())`,
        [orgA, worldA.action, worldA.line, worldA.asset, method, reason, actor],
      );
    await expect(insert('manual', null)).rejects.toThrow(/check constraint/);
    await expect(insert('scan', 'label unreadable')).rejects.toThrow(/check constraint/);
    await expect(insert('manual', 'other')).rejects.toThrow(/check constraint/);
    await expect(insert('manual', 'label unreadable')).resolves.toBeDefined();
  });
});

describe('return and inspection tables (S2-T8)', () => {
  const newReturnedFixture = async () => {
    const asset = await newUnit(db.admin, orgA, worldA.model);
    const line = await newLine(db.admin, worldA, asset, '2031-02-01', '2031-02-05');
    return { asset, line };
  };

  it('GP-081: returned_on goes from empty to a date once and any later change is refused', async () => {
    const { line } = await newReturnedFixture();
    await db.admin.query(`UPDATE rental.rental_line SET status = 'returned', returned_at = now(), returned_on = '2031-02-05' WHERE id = $1`, [line]);
    await expect(db.admin.query(`UPDATE rental.rental_line SET returned_on = '2031-02-06' WHERE id = $1`, [line])).rejects.toThrow(/set once/);
    await expect(db.admin.query(`UPDATE rental.rental_line SET returned_on = NULL WHERE id = $1`, [line])).rejects.toThrow(/set once/);
    await expect(db.admin.query(`UPDATE rental.rental_line SET returned_at = now() + interval '1 day' WHERE id = $1`, [line])).rejects.toThrow(/set once/);
  });

  it('GP-081: a line that is not returned keeps returned_on empty, and an unrelated update of a returned line is allowed', async () => {
    const { line } = await newReturnedFixture();
    await expect(db.admin.query(`UPDATE rental.rental_line SET returned_on = '2031-02-05' WHERE id = $1`, [line])).rejects.toThrow(/check constraint/);
    await db.admin.query(`UPDATE rental.rental_line SET status = 'returned', returned_at = now(), returned_on = '2031-02-05' WHERE id = $1`, [line]);
    await expect(db.admin.query(`UPDATE rental.rental_line SET updated_at = now() WHERE id = $1`, [line])).resolves.toBeDefined();
  });

  it('GP-022: a line has at most one return scan, so two racing returns cannot both insert', async () => {
    const { asset, line } = await newReturnedFixture();
    const insert = () =>
      db.admin.query(
        `WITH m AS (INSERT INTO catalog.movement (org_id, asset_id, to_custody_type, method, actor_id, command_id) VALUES ($1, $2, 'stock_location', 'scan', $5, gen_random_uuid()) RETURNING id)
         INSERT INTO rental.return_scan (org_id, action_id, rental_id, rental_line_id, asset_id, movement_id, serial_entered, method, actor_id, command_id, returned_at, returned_on)
         SELECT $1, $3, $4, $6, $2, m.id, 'S', 'scan', $5, gen_random_uuid(), now() - interval '1 second', '2031-02-05' FROM m`,
        [orgA, asset, worldA.action, worldA.rental, actor, line],
      );
    await expect(insert()).resolves.toBeDefined();
    await expect(insert()).rejects.toThrow(/duplicate key/);
  });

  it('GP-081, GP-OQ-25: the return time cannot be later than the server commit time', async () => {
    const { asset, line } = await newReturnedFixture();
    await expect(
      db.admin.query(
        `WITH m AS (INSERT INTO catalog.movement (org_id, asset_id, to_custody_type, method, actor_id, command_id) VALUES ($1, $2, 'stock_location', 'scan', $5, gen_random_uuid()) RETURNING id)
         INSERT INTO rental.return_scan (org_id, action_id, rental_id, rental_line_id, asset_id, movement_id, serial_entered, method, actor_id, command_id, returned_at, returned_on)
         SELECT $1, $3, $4, $6, $2, m.id, 'S', 'scan', $5, gen_random_uuid(), now() + interval '1 hour', '2031-02-05' FROM m`,
        [orgA, asset, worldA.action, worldA.rental, actor, line],
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it('GP-026: an inspection check and a finding come from the closed lists, and a finding needs a recorded check', async () => {
    const asset = await newUnit(db.admin, orgA, worldA.model);
    const created = await db.admin.query<{ id: string }>(
      `INSERT INTO actions.smart_action (org_id, type, state, origin, asset_id, rental_id, proposed_by) VALUES ($1, 'INSPECT', 'proposed', 'operator', $2, $3, $4) RETURNING id`,
      [orgA, asset, worldA.rental, actor],
    );
    const action = created.rows[0]?.id ?? '';
    const inspection = await db.admin.query<{ id: string }>(
      `INSERT INTO rental.inspection (org_id, action_id, asset_id, grade, outcome, actor_id, command_id) VALUES ($1, $2, $3, 'A', 'needs_repair', $4, gen_random_uuid()) RETURNING id`,
      [orgA, action, asset, actor],
    );
    const id = inspection.rows[0]?.id;
    const check = (key: string, result: string) => db.admin.query(`INSERT INTO rental.inspection_check (org_id, inspection_id, check_key, result) VALUES ($1, $2, $3, $4)`, [orgA, id, key, result]);
    const finding = (key: string, type: string) => db.admin.query(`INSERT INTO rental.inspection_finding (org_id, inspection_id, check_key, finding_type) VALUES ($1, $2, $3, $4)`, [orgA, id, key, type]);
    await expect(check('smell', 'pass')).rejects.toThrow(/check constraint/);
    await expect(check('display', 'maybe')).rejects.toThrow(/check constraint/);
    await expect(finding('display', 'screen_damage')).rejects.toThrow(/foreign key/);
    await check('display', 'fail');
    await expect(check('display', 'fail')).rejects.toThrow(/duplicate key/);
    await expect(finding('display', 'free text')).rejects.toThrow(/check constraint/);
    await expect(finding('display', 'screen_damage')).resolves.toBeDefined();
    await expect(db.admin.query(`INSERT INTO rental.inspection (org_id, action_id, asset_id, grade, outcome, actor_id, command_id) VALUES ($1, $2, $3, 'E', 'ready', $4, gen_random_uuid())`, [orgA, action, asset, actor])).rejects.toThrow(/check constraint/);
  });

  it('GP-023, GP-043: a discrepancy has a closed kind, accessory_missing needs the item, and the same missing item of a line is written once', async () => {
    const insert = (kind: string, item: string | null, command: string | null = null) =>
      db.admin.query(
        `INSERT INTO rental.discrepancy (org_id, kind, rental_id, rental_line_id, asset_id, item_name, source_command_type, actor_id, command_id) VALUES ($1, $2, $3, $4, $5, $6, 'return.recordAccessories', $7, coalesce($8::uuid, gen_random_uuid()))`,
        [orgA, kind, worldA.rental, worldA.line, worldA.asset, item, actor, command],
      );
    await expect(insert('damage', null)).rejects.toThrow(/check constraint/);
    await expect(insert('accessory_missing', null)).rejects.toThrow(/check constraint/);
    await expect(insert('custody_fact_rejected', 'charger')).rejects.toThrow(/check constraint/);
    await expect(insert('accessory_missing', 'bag')).resolves.toBeDefined();
    await expect(insert('accessory_missing', 'bag')).rejects.toThrow(/duplicate key/);
    await expect(insert('accessory_missing', 'sleeve')).resolves.toBeDefined();
  });

  it('GP-030, GP-031: a resolution is one closed value per discrepancy, and a deposit adjustment must point at a real discrepancy or finding of its own org', async () => {
    const resolve = (discrepancy: string, resolution: string) =>
      db.admin.query(`INSERT INTO rental.discrepancy_resolution (org_id, discrepancy_id, resolution, resolved_by, command_id) VALUES ($1, $2, $3, $4, gen_random_uuid())`, [orgA, discrepancy, resolution, actor]);
    const made = await db.admin.query<{ id: string }>(
      `INSERT INTO rental.discrepancy (org_id, kind, rental_id, rental_line_id, asset_id, source_command_type, actor_id, command_id) VALUES ($1, 'custody_fact_rejected', $2, $3, $4, 'return.scanIn', $5, gen_random_uuid()) RETURNING id`,
      [orgA, worldA.rental, worldA.line, worldA.asset, actor],
    );
    const id = made.rows[0]?.id ?? '';
    await expect(resolve(id, 'ignored')).rejects.toThrow(/check constraint/);
    await expect(resolve(randomUUID(), 'found')).rejects.toThrow(/foreign key/);
    await expect(resolve(id, 'written_off')).resolves.toBeDefined();
    await expect(resolve(id, 'found')).rejects.toThrow(/duplicate key/);
    const adjust = (discrepancy: string | null, finding: string | null) =>
      db.admin.query(
        `INSERT INTO finance.deposit_adjustment (org_id, rental_id, rental_line_id, amount_paise, reason_code, discrepancy_id, finding_id, proposed_by, command_id) VALUES ($1, $2, $3, 10, 'x', $4, $5, $6, gen_random_uuid())`,
        [orgA, worldA.rental, worldA.line, discrepancy, finding, actor],
      );
    await expect(adjust(randomUUID(), null)).rejects.toThrow(/foreign key/);
    await expect(adjust(null, randomUUID())).rejects.toThrow(/foreign key/);
    await expect(adjust(worldB.discrepancy, null)).rejects.toThrow(/foreign key/);
    await expect(adjust(worldA.discrepancy, null)).resolves.toBeDefined();
  });
});

