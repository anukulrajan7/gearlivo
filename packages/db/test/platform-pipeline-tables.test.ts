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
};

const appendOnly = new Set(['platform.command_log', 'platform.audit_log']);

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
    expect(tenantTables).toEqual(expect.arrayContaining(['platform.command_log', 'platform.outbox', 'platform.audit_log']));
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
