import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { authTablesWithoutOrgId } from '../src/auth-tables.ts';
import { findRlsCatalogViolations } from '../src/catalog.ts';
import { lintMigration } from '../src/lint/migration-lint.ts';
import { createTestDatabase } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';

const gated = `nullif(current_setting('app.auth_layer', true), '') = 'on'`;

const authMigration = `-- phase: expand
-- requirements: STD-DB-02, ADR-0006
CREATE TABLE identity.session (id uuid PRIMARY KEY);
ALTER TABLE identity.session ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.session FORCE ROW LEVEL SECURITY;
CREATE POLICY auth_layer_only ON identity.session FOR ALL TO app_user USING (${gated}) WITH CHECK (${gated});`;

describe('auth tables registry (STD-DB-02 Exception 2)', () => {
  it('STD-DB-02: a registered auth table may have no org_id but still needs FORCE RLS and a policy', () => {
    expect(lintMigration(authMigration, 'x.sql')).toEqual([]);
    const noForce = authMigration.replace('ALTER TABLE identity.session FORCE ROW LEVEL SECURITY;\n', '');
    expect(lintMigration(noForce, 'x.sql').map((v) => v.rule)).toContain('force-rls');
    const noPolicy = authMigration.slice(0, authMigration.indexOf('CREATE POLICY'));
    expect(lintMigration(noPolicy, 'x.sql').map((v) => v.rule)).toContain('policy-missing');
  });

  it('STD-DB-02: an auth-table policy that is not gated on app.auth_layer is caught', () => {
    const open = authMigration.replaceAll(gated, 'true');
    expect(lintMigration(open, 'x.sql').map((v) => v.rule)).toContain('policy-form');
  });

  it('STD-DB-02: a table next to the registry names still needs org_id', () => {
    const sql = authMigration.replaceAll('identity.session', 'identity.session_extra');
    expect(lintMigration(sql, 'x.sql').map((v) => v.rule)).toContain('org-id-column');
  });

  it('STD-DB-02: the registry is the closed Better Auth list without the organization plugin tables', () => {
    expect([...authTablesWithoutOrgId].sort()).toEqual([
      'identity.account',
      'identity.jwks',
      'identity.session',
      'identity.user',
      'identity.verification',
    ]);
  });
});

describe('auth tables in a real database', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  });

  afterAll(async () => {
    await db.close();
  });

  it('STD-DB-02: the catalog check passes: every registered auth table exists, has FORCE RLS and a policy', async () => {
    expect(await findRlsCatalogViolations(db.admin)).toEqual([]);
    const { rows } = await db.admin.query<{ t: string; forced: boolean }>(
      `SELECT n.nspname || '.' || c.relname AS t, c.relforcerowsecurity AS forced
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'identity' AND c.relkind = 'r'`,
    );
    for (const table of authTablesWithoutOrgId) expect(rows).toContainEqual({ t: table, forced: true });
  });

  it('STD-DB-02: the catalog check catches a table with no org_id that is not on a registry', async () => {
    const client = await db.admin.connect();
    try {
      await client.query('BEGIN');
      await client.query(`CREATE TABLE identity.planted (id int)`);
      await client.query(`ALTER TABLE identity.planted ENABLE ROW LEVEL SECURITY`);
      await client.query(`ALTER TABLE identity.planted FORCE ROW LEVEL SECURITY`);
      await client.query(`CREATE POLICY p ON identity.planted FOR ALL TO app_user USING (false) WITH CHECK (false)`);
      const violations = await findRlsCatalogViolations(client);
      expect(violations).toContainEqual(expect.stringContaining('identity.planted: no org_id'));
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  it('STD-DB-02: app_user sees nothing and cannot write until the auth layer setting is on', async () => {
    const id = '00000000-0000-4000-8000-0000000000c3';
    await db.admin.query(`INSERT INTO identity."user" (id, name, email) VALUES ($1, 'x', 'x@example.com')`, [id]);
    expect((await db.app.query('SELECT id FROM identity."user"')).rows).toEqual([]);
    await expect(
      db.app.query(`INSERT INTO identity."user" (id, name, email) VALUES (gen_random_uuid(), 'y', 'y@example.com')`),
    ).rejects.toThrow(/row-level security/);

    const client = await db.app.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.auth_layer', 'on', true)`);
      expect((await client.query('SELECT id FROM identity."user"')).rows).toEqual([{ id }]);
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  it('STD-DB-02: powersync_repl has no grant on any auth table', async () => {
    for (const table of authTablesWithoutOrgId) {
      const { rows } = await db.admin.query<{ ok: boolean }>(`SELECT has_table_privilege('powersync_repl', $1, 'SELECT') AS ok`, [table]);
      expect(rows[0]?.ok, table).toBe(false);
    }
  });
});
