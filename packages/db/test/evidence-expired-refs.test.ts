import { randomUUID } from 'node:crypto';
import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';
import { actor, newUnit } from './slice2-support.ts';

const { orgA, orgB } = seedTwoOrgs();

describe('evidence.expired_upload_refs (SECURITY DEFINER, founder review item)', () => {
  let db: TestDatabase;
  const ids: Record<string, string> = {};

  async function item(org: string, asset: string, name: string, status: string, expires: string): Promise<void> {
    const id = randomUUID();
    ids[name] = id;
    await db.admin.query(
      `INSERT INTO evidence.evidence_item (org_id, id, kind, step, status, asset_id, storage_key, content_type, size_bytes_declared, sha256_declared, captured_at, captured_by, upload_expires_at, command_id)
       VALUES ($1::uuid, $2::uuid, 'photo', 'catalog', $3, $4, 'org/' || $1::text || '/evidence/' || $2::text || '/original', 'image/jpeg', 100, decode(repeat('ab', 32), 'hex'), now(), $5, now() + $6::interval, gen_random_uuid())`,
      [org, id, status, asset, actor, expires],
    );
  }

  beforeAll(async () => {
    db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
    const assets: Record<string, string> = {};
    for (const org of [orgA, orgB]) {
      const { rows } = await db.admin.query<{ id: string }>(
        `INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', 'Refs Latitude', 'dell|refs latitude') RETURNING id`,
        [org],
      );
      assets[org] = await newUnit(db.admin, org, rows[0]?.id ?? '');
    }
    await item(orgA, assets[orgA] ?? '', 'a-late', 'uploading', '-1 hour');
    await item(orgB, assets[orgB] ?? '', 'b-late', 'uploading', '-2 days');
    await item(orgA, assets[orgA] ?? '', 'a-live', 'uploading', '1 day');
    await item(orgB, assets[orgB] ?? '', 'b-expired', 'upload_expired', '-3 days');
  });

  afterAll(async () => {
    await db.close();
  });

  it('EVD-011: the sweep sees expired uploads of every organization with no organization set, and nothing but two ids', async () => {
    const { rows, fields } = await db.app.query<{ ref_org_id: string; ref_id: string }>('SELECT ref_org_id, ref_id FROM evidence.expired_upload_refs(100)');
    expect(fields.map((f) => f.name)).toEqual(['ref_org_id', 'ref_id']);
    expect(rows.map((r) => r.ref_id).sort()).toEqual([ids['a-late'], ids['b-late']].sort());
    expect(new Set(rows.map((r) => r.ref_org_id))).toEqual(new Set([orgA, orgB]));
  });

  it('STD-DB-10: the function does not widen app_user: a direct SELECT without an organization returns nothing', async () => {
    const direct = await db.app.query('SELECT 1 FROM evidence.evidence_item');
    expect(direct.rowCount).toBe(0);
  });

  it('ADR-0022: app_user gains nothing by setting the scope itself, because the policy is for migrator only', async () => {
    expect((await db.admin.query(`SELECT 1 FROM evidence.evidence_item WHERE org_id = $1`, [orgB])).rowCount, 'B has rows to leak').toBeGreaterThan(0);
    await db.withOrg(orgA, async (q) => {
      await q.query(`SELECT set_config('app.definer_scope', 'expired_upload_refs', true)`);
      expect((await q.query(`SELECT 1 FROM evidence.evidence_item WHERE org_id = $1`, [orgB])).rowCount).toBe(0);
    });
    const { rows } = await db.admin.query(`SELECT roles::text[] AS roles, cmd FROM pg_policies WHERE policyname = 'definer_expired_upload_refs'`);
    expect(rows).toEqual([{ roles: ['migrator'], cmd: 'SELECT' }]);
  });

  it('STD-DB-10: owned by migrator, SECURITY DEFINER with a pinned search_path, PUBLIC cannot execute it', async () => {
    const { rows } = await db.admin.query<{ owner: string; secdef: boolean; config: string[] | null; public_can: boolean; app_can: boolean; repl_can: boolean }>(
      `SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS secdef, p.proconfig AS config,
              has_function_privilege('public', p.oid, 'EXECUTE') AS public_can,
              has_function_privilege('app_user', p.oid, 'EXECUTE') AS app_can,
              has_function_privilege('powersync_repl', p.oid, 'EXECUTE') AS repl_can
         FROM pg_proc p WHERE p.proname = 'expired_upload_refs'`,
    );
    expect(rows[0]).toMatchObject({ owner: 'migrator', secdef: true, public_can: false, app_can: true, repl_can: false });
    expect(rows[0]?.config).toEqual(expect.arrayContaining(['search_path=pg_catalog, pg_temp']));
  });
});
