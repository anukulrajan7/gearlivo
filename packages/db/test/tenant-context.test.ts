import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';

describe('tenant context', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: 1 });
  });

  afterAll(async () => {
    await db.close();
  });

  it('STD-DB-05: app.org_id is set inside withOrg and empty after commit on the same pooled connection', async () => {
    const { orgA } = seedTwoOrgs();

    const inside = await db.withOrg(orgA, async (q) => {
      const pid = await q.query<{ pid: number; org: string }>(`SELECT pg_backend_pid() AS pid, current_setting('app.org_id', true) AS org`);
      return pid.rows[0];
    });
    expect(inside?.org).toBe(orgA);

    const after = await db.app.query<{ pid: number; org: string | null }>(
      `SELECT pg_backend_pid() AS pid, current_setting('app.org_id', true) AS org`,
    );
    expect(after.rows[0]?.pid).toBe(inside?.pid);
    expect(after.rows[0]?.org ?? '').toBe('');
  });

  it('STD-DB-05: app.org_id is empty after a rollback too', async () => {
    const { orgB } = seedTwoOrgs();
    await expect(
      db.withOrg(orgB, () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    const after = await db.app.query<{ org: string | null }>(`SELECT current_setting('app.org_id', true) AS org`);
    expect(after.rows[0]?.org ?? '').toBe('');
  });

  it('STD-TEST-10: the test connection is app_user, not owner, no BYPASSRLS', async () => {
    const { rows } = await db.app.query<{ current_user: string; rolbypassrls: boolean; rolsuper: boolean }>(
      `SELECT current_user, r.rolbypassrls, r.rolsuper FROM pg_roles r WHERE r.rolname = current_user`,
    );
    expect(rows[0]).toEqual({ current_user: 'app_user', rolbypassrls: false, rolsuper: false });
  });

  it('STD-TEST-11: seedTwoOrgs returns two different org ids', () => {
    const { orgA, orgB } = seedTwoOrgs();
    expect(orgA).not.toBe(orgB);
  });
});
