import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createTestDatabase } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';
import { runMigrations } from '../src/migrate.ts';

describe('migration runner and 0001 roles and schemas', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  });

  afterAll(async () => {
    await db.close();
  });

  it('STD-DB-10: roles migrator, app_user and powersync_repl exist and none has BYPASSRLS or superuser', async () => {
    const { rows } = await db.admin.query<{ rolname: string; rolbypassrls: boolean; rolsuper: boolean; rolreplication: boolean }>(
      `SELECT rolname, rolbypassrls, rolsuper, rolreplication FROM pg_roles WHERE rolname IN ('migrator', 'app_user', 'powersync_repl') ORDER BY rolname`,
    );
    expect(rows.map((r) => r.rolname)).toEqual(['app_user', 'migrator', 'powersync_repl']);
    expect(rows.every((r) => !r.rolbypassrls && !r.rolsuper)).toBe(true);
    expect(rows.find((r) => r.rolname === 'powersync_repl')?.rolreplication).toBe(true);
    expect(rows.find((r) => r.rolname === 'app_user')?.rolreplication).toBe(false);
  });

  it('STD-DB-01: schemas identity, catalog and platform exist and are owned by migrator', async () => {
    const { rows } = await db.admin.query<{ nspname: string; owner: string }>(
      `SELECT n.nspname, pg_get_userbyid(n.nspowner) AS owner FROM pg_namespace n WHERE n.nspname IN ('identity', 'catalog', 'platform') ORDER BY 1`,
    );
    expect(rows).toEqual([
      { nspname: 'catalog', owner: 'migrator' },
      { nspname: 'identity', owner: 'migrator' },
      { nspname: 'platform', owner: 'migrator' },
    ]);
  });

  it('STD-DB-10: app_user cannot create objects in the tenant schemas', async () => {
    await expect(db.app.query('CREATE TABLE platform.sneaky (id int)')).rejects.toThrow(/permission denied/);
  });

  it('STD-DB-30: running the migrations again applies nothing', async () => {
    const applied = await runMigrations({ connectionString: db.adminUrl });
    expect(applied).toEqual([]);
  });

  it('STD-DB-30: a migration file applied twice is recorded once', async () => {
    const { rows } = await db.admin.query<{ n: string }>(`SELECT count(*)::text AS n FROM public.schema_migrations WHERE name = '0001_roles_and_schemas.sql'`);
    expect(rows[0]?.n).toBe('1');
  });
});
