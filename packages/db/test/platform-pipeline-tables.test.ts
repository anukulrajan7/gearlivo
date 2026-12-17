import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { findRlsCatalogViolations } from '../src/catalog.ts';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';

const { orgA, orgB } = seedTwoOrgs();
const actor = '00000000-0000-4000-8000-0000000000c3';

const seeds: Record<string, (org: string, n: number) => { sql: string; values: unknown[] }> = {
  'platform.command_log': (org, n) => ({
    sql: `INSERT INTO platform.command_log (org_id, command_id, actor_id, device_id, type, schema_version, payload_hash, payload, client_created_at, status, result)
          VALUES ($1, gen_random_uuid(), $2, 'dev', 'test.noop', 1, $3, '{}'::jsonb, now(), 'synced', '{}'::jsonb)`,
    values: [org, actor, `hash-${String(n)}`],
  }),
  'platform.outbox': (org, n) => ({
    sql: `INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key)
          VALUES ($1, gen_random_uuid(), $2, 'test.topic', '{}'::jsonb, $3)`,
    values: [org, actor, `key-${String(n)}`],
  }),
  'platform.audit_log': (org, n) => ({
    sql: `INSERT INTO platform.audit_log (org_id, actor_id, action, command_type, reason, request_id)
          VALUES ($1, $2, 'command.denied', 'test.noop', $3, 'req-1')`,
    values: [org, actor, `reason-${String(n)}`],
  }),
  'identity.organization': (org) => ({
    sql: `INSERT INTO identity.organization (org_id, name, timezone, business_contact_email, lifecycle_state, created_by)
          VALUES ($1, 'Seed org', 'Asia/Kolkata', 'seed@example.test', 'trial', $2)
          ON CONFLICT (org_id) DO UPDATE SET name = EXCLUDED.name`,
    values: [org, actor],
  }),
  'identity.member': (org, n) => ({
    sql: `INSERT INTO identity.member (org_id, user_id, email, display_name, role)
          VALUES ($1, gen_random_uuid(), $2, 'Seed member', 'owner')`,
    values: [org, `seed-${String(n)}@example.test`],
  }),
  'identity.invite': (org, n) => ({
    sql: `INSERT INTO identity.invite (org_id, id, email, role, invited_by, expires_at)
          VALUES ($1::uuid, md5($1::text || $4::text)::uuid, $2, 'technician', $3, now() + interval '7 days')`,
    values: [org, `invitee-${String(n)}@example.test`, actor, String(n)],
  }),
  'identity.invite_token': (org, n) => ({
    sql: `INSERT INTO identity.invite_token (org_id, invite_id, token_hash)
          VALUES ($1::uuid, md5($1::text || $2::text)::uuid, encode(sha256(convert_to($1::text || $2::text, 'UTF8')), 'hex'))`,
    values: [org, String(n)],
  }),
  'identity.approval_policy': (org, n) => ({
    sql: `INSERT INTO identity.approval_policy (org_id, version, points, created_by) VALUES ($1, $2, '{}'::jsonb, $3)`,
    values: [org, n, actor],
  }),
  'identity.org_lifecycle_event': (org) => ({
    sql: `INSERT INTO identity.org_lifecycle_event (org_id, new_state, reason_code, requested_by) VALUES ($1, 'trial', 'trial_started', 'system')`,
    values: [org],
  }),
  'identity.session_org': (org) => ({
    sql: `INSERT INTO identity.session_org (org_id, session_id, user_id) VALUES ($1, gen_random_uuid(), $2)`,
    values: [org, actor],
  }),
};

const modelCte = (org: string, n: number) =>
  `m AS (INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ('${org}', 'laptop', 'Dell', 'Latitude ${String(n)}', 'dell|' || gen_random_uuid()::text) RETURNING org_id, id)`;

const unitCte = (org: string, n: number) =>
  `${modelCte(org, n)}, u AS (
     INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
     SELECT org_id, id, 'GL-' || (floor(random() * 900000000) + 100000000)::bigint, upper(substr(md5(random()::text || clock_timestamp()::text), 1, 10)), 'SER-' || md5(random()::text), upper(md5(random()::text)), 'available', 'A', 'catalog' FROM m
     RETURNING org_id, id)`;

const catalogSeeds: Record<string, (org: string, n: number) => { sql: string; values: unknown[] }> = {
  'catalog.model': (org, n) => ({ sql: `WITH ${modelCte(org, n)} SELECT 1`, values: [] }),
  'catalog.asset_unit': (org, n) => ({ sql: `WITH ${unitCte(org, n)} SELECT 1`, values: [] }),
  'catalog.asset_financial': (org, n) => ({
    sql: `WITH ${unitCte(org, n)} INSERT INTO catalog.asset_financial (org_id, asset_id, purchase_cost_paise) SELECT org_id, id, 1000 FROM u`,
    values: [],
  }),
  'catalog.asset_counter': (org, n) => ({
    sql: `INSERT INTO catalog.asset_counter (org_id, last_value) VALUES ($1, $2)
          ON CONFLICT (org_id) DO UPDATE SET last_value = excluded.last_value`,
    values: [org, n],
  }),
  'catalog.asset_event': (org, n) => ({
    sql: `INSERT INTO catalog.asset_event (org_id, subject_type, subject_id, kind, actor_id, command_id, after)
          VALUES ($1, 'asset', gen_random_uuid(), 'asset_created', $2, gen_random_uuid(), jsonb_build_object('n', $3::int))`,
    values: [org, actor, n],
  }),
  'catalog.movement': (org, n) => ({
    sql: `WITH ${unitCte(org, n)} INSERT INTO catalog.movement (org_id, asset_id, to_custody_type, method, actor_id, command_id)
          SELECT org_id, id, 'stock_location', 'system', '${actor}', gen_random_uuid() FROM u`,
    values: [],
  }),
};
Object.assign(seeds, catalogSeeds);

const appendOnly = new Set([
  'platform.command_log',
  'platform.audit_log',
  'catalog.asset_event',
  'catalog.movement',
  'identity.approval_policy',
  'identity.org_lifecycle_event',
]);

describe('platform pipeline tables', () => {
  let db: TestDatabase;
  let tenantTables: string[];

  beforeAll(async () => {
    db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
    const { rows } = await db.admin.query<{ name: string }>(
      `SELECT n.nspname || '.' || c.relname AS name
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname IN ('identity', 'catalog', 'platform') AND c.relkind = 'r'
          AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'org_id' AND NOT a.attisdropped)
        ORDER BY 1`,
    );
    tenantTables = rows.map((r) => r.name);
    for (const table of tenantTables) {
      const seed = seeds[table];
      if (!seed) continue;
      const a = seed(orgA, 1);
      const b = seed(orgB, 1);
      await db.admin.query(a.sql, a.values);
      await db.admin.query(b.sql, b.values);
    }
  });

  afterAll(async () => {
    await db.close();
  });

  it('STD-TEST-11: every table with an org_id column has a seed in this test (new tables must be added here)', () => {
    expect(tenantTables.filter((t) => seeds[t] === undefined)).toEqual([]);
    expect(tenantTables).toEqual(
      expect.arrayContaining(['platform.command_log', 'platform.outbox', 'platform.audit_log', ...Object.keys(catalogSeeds)]),
    );
  });

  it('STD-DB-02: the catalog has no table without FORCE RLS and a policy', async () => {
    expect(await findRlsCatalogViolations(db.admin)).toEqual([]);
  });

  it('STD-TEST-11: two-org loop, generated from the catalog, over every table with an org_id', async () => {
    for (const table of tenantTables) {
      const seed = seeds[table];
      if (!seed) throw new Error(`no seed for ${table}`);

      const seenByA = await db.withOrg(orgA, (q) => q.query<{ org_id: string }>(`SELECT org_id FROM ${table}`));
      expect(seenByA.rows.length, `${table}: A sees its own rows`).toBeGreaterThan(0);
      expect(new Set(seenByA.rows.map((r) => r.org_id)), `${table}: A sees only A`).toEqual(new Set([orgA]));

      const leaked = await db.withOrg(orgA, (q) => q.query(`SELECT 1 FROM ${table} WHERE org_id = $1`, [orgB]));
      expect(leaked.rowCount, `${table}: zero B rows for A`).toBe(0);

      const sneak = seed(orgB, 99);
      await expect(
        db.withOrg(orgA, (q) => q.query(sneak.sql, sneak.values)),
        `${table}: insert with B's org_id fails as A`,
      ).rejects.toThrow(/row-level security/);

      const fine = seed(orgA, 100);
      await db.withOrg(orgA, (q) => q.query(fine.sql, fine.values));

      if (!appendOnly.has(table)) {
        const updated = await db.withOrg(orgA, (q) => q.query(`UPDATE ${table} SET org_id = org_id WHERE org_id = $1`, [orgB]));
        expect(updated.rowCount, `${table}: update of B's rows touches nothing`).toBe(0);
      }

      const unset = await db.app.query(`SELECT 1 FROM ${table}`);
      expect(unset.rowCount, `${table}: zero rows when app.org_id is unset`).toBe(0);
    }
  });

  it('STD-TEST-12: UPDATE and DELETE on the append-only tables fail as app_user', async () => {
    for (const table of appendOnly) {
      await expect(db.withOrg(orgA, (q) => q.query(`UPDATE ${table} SET org_id = org_id`)), `${table} update`).rejects.toThrow(/permission denied/);
      await expect(db.withOrg(orgA, (q) => q.query(`DELETE FROM ${table}`)), `${table} delete`).rejects.toThrow(/permission denied/);
    }
  });

  it('STD-TEST-12: no grant to PUBLIC or powersync_repl on the pipeline tables, and app_user has no UPDATE or DELETE on the append-only ones', async () => {
    const { rows } = await db.admin.query<{ table_name: string; grantee: string; privilege_type: string }>(
      `SELECT table_schema || '.' || table_name AS table_name, grantee, privilege_type
         FROM information_schema.role_table_grants
        WHERE table_schema = 'platform' AND table_name IN ('command_log', 'outbox', 'audit_log')`,
    );
    expect(rows.filter((r) => r.grantee === 'PUBLIC' || r.grantee === 'powersync_repl')).toEqual([]);
    const appGrants = rows.filter((r) => r.grantee === 'app_user' && appendOnly.has(r.table_name)).map((r) => r.privilege_type);
    expect(appGrants.sort()).toEqual(['INSERT', 'INSERT', 'SELECT', 'SELECT']);
  });

  it('CMD-010: command_log is keyed by (org_id, command_id), so one org cannot see or collide with another org id reuse', async () => {
    const id = '00000000-0000-4000-8000-0000000000d4';
    const insert = (org: string) =>
      db.withOrg(org, (q) =>
        q.query(
          `INSERT INTO platform.command_log (org_id, command_id, actor_id, device_id, type, schema_version, payload_hash, payload, client_created_at, status, result)
           VALUES ($1, $2, $3, 'dev', 'test.noop', 1, 'h', NULL, now(), 'synced', '{}'::jsonb)`,
          [org, id, actor],
        ),
      );
    await insert(orgA);
    await insert(orgB);
    await expect(insert(orgA)).rejects.toThrow(/duplicate key/);
  });

  it('CMD-013: the payload column is nullable and a rejection needs an error code', async () => {
    const id = '00000000-0000-4000-8000-0000000000d5';
    await expect(
      db.withOrg(orgA, (q) =>
        q.query(
          `INSERT INTO platform.command_log (org_id, command_id, actor_id, device_id, type, schema_version, payload_hash, payload, client_created_at, status, result)
           VALUES ($1, $2, $3, 'dev', 'test.noop', 1, 'h', NULL, now(), 'rejected', '{}'::jsonb)`,
          [orgA, id, actor],
        ),
      ),
    ).rejects.toThrow(/check constraint/);
  });
});
