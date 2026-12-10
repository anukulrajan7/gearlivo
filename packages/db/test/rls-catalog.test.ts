import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { findRlsCatalogViolations } from '../src/catalog.ts';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) => readFileSync(path.join(here, 'fixtures/test-only-migrations', name), 'utf8');

describe('RLS catalog', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  });

  afterAll(async () => {
    await db.close();
  });

  it('STD-DB-02: every table in identity, catalog and platform has FORCE RLS and a policy', async () => {
    expect(await findRlsCatalogViolations(db.admin)).toEqual([]);
  });

  it('STD-DB-02: the catalog test fails on a planted table with no RLS (test-only migration)', async () => {
    const client = await db.admin.connect();
    try {
      await client.query('BEGIN');
      await client.query(fixture('9001_bad_table.sql'));
      const violations = await findRlsCatalogViolations(client);
      expect(violations).toContainEqual(expect.stringContaining('platform.planted_bad_table'));
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
    expect(await findRlsCatalogViolations(db.admin)).toEqual([]);
  });

  it('STD-TEST-11: two orgs never see each other, and an unset org sees nothing', async () => {
    const { orgA, orgB } = seedTwoOrgs();
    const client = await db.admin.connect();
    try {
      await client.query('BEGIN');
      await client.query(fixture('9002_good_probe.sql'));
      await client.query('GRANT USAGE ON SCHEMA platform TO app_user');
      await client.query('COMMIT');

      await db.withOrg(orgA, (q) => q.query(`INSERT INTO platform.probe (org_id, label) VALUES ($1, 'a')`, [orgA]));
      await db.withOrg(orgB, (q) => q.query(`INSERT INTO platform.probe (org_id, label) VALUES ($1, 'b')`, [orgB]));

      const seenByA = await db.withOrg(orgA, (q) => q.query<{ label: string }>('SELECT label FROM platform.probe'));
      expect(seenByA.rows.map((r) => r.label)).toEqual(['a']);

      await expect(
        db.withOrg(orgA, (q) => q.query(`INSERT INTO platform.probe (org_id, label) VALUES ($1, 'sneak')`, [orgB])),
      ).rejects.toThrow(/row-level security/);

      const noOrg = await db.app.query('SELECT label FROM platform.probe');
      expect(noOrg.rows).toEqual([]);

      expect(await findRlsCatalogViolations(db.admin)).toEqual([]);
    } finally {
      await client.query('DROP TABLE IF EXISTS platform.probe');
      client.release();
    }
  });
});
