import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';

const { orgA, orgB } = seedTwoOrgs();
const actor = '00000000-0000-4000-8000-0000000000c3';

describe('platform.pending_outbox_refs (SECURITY DEFINER, founder review item)', () => {
  let db: TestDatabase;
  const ids: Record<string, string> = {};

  async function row(org: string, key: string, topic: string, patch = ''): Promise<void> {
    const { rows } = await db.admin.query<{ id: string }>(
      `INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, gen_random_uuid(), $2, $3, '{"secret": "never returned"}'::jsonb, $4) RETURNING id`,
      [org, actor, topic, key],
    );
    ids[key] = rows[0]?.id ?? '';
    if (patch) await db.admin.query(`UPDATE platform.outbox SET ${patch} WHERE id = $1`, [ids[key]]);
  }

  beforeAll(async () => {
    db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
    await row(orgA, 'a-event', 'asset.created');
    await row(orgB, 'b-event', 'asset.created');
    await row(orgA, 'a-email', 'member.invite.email');
    await row(orgA, 'a-done', 'asset.created', 'published_at = now()');
    await row(orgB, 'b-poison', 'asset.created', 'attempts = 10');
  });

  afterAll(async () => {
    await db.close();
  });

  const refs = (topics: string[]) =>
    db.app.query<{ ref_org_id: string; ref_id: string }>('SELECT ref_org_id, ref_id FROM platform.pending_outbox_refs(100, 10, $1::text[])', [topics]);
  const allTopics = ['asset.created', 'member.invite.email'];

  it('ADR-0010: the relay sees unpublished rows of every organization with no organization set, and nothing but two ids', async () => {
    const { rows, fields } = await refs(allTopics);
    expect(fields.map((f) => f.name)).toEqual(['ref_org_id', 'ref_id']);
    expect(new Set(rows.map((r) => r.ref_id))).toEqual(new Set([ids['a-event'], ids['b-event'], ids['a-email']]));
    expect(new Set(rows.map((r) => r.ref_org_id))).toEqual(new Set([orgA, orgB]));
  });

  it('ADR-0010: published rows and rows at the attempt limit are not returned', async () => {
    const { rows } = await refs(allTopics);
    const returned = rows.map((r) => r.ref_id);
    expect(returned).not.toContain(ids['a-done']);
    expect(returned).not.toContain(ids['b-poison']);
  });

  it('CMD-009: only topics in the allowlist are returned; unknown topics and an empty list return nothing', async () => {
    const withoutEmail = await refs(['asset.created']);
    expect(withoutEmail.rows.map((r) => r.ref_id)).not.toContain(ids['a-email']);
    expect(withoutEmail.rows).toHaveLength(2);
    expect((await refs(['topic.nobody.consumes'])).rows).toHaveLength(0);
    expect((await refs([])).rows).toHaveLength(0);
  });

  it('STD-DB-10: the function does not widen app_user: a direct SELECT on the outbox without an organization still returns nothing', async () => {
    const direct = await db.app.query('SELECT 1 FROM platform.outbox');
    expect(direct.rowCount).toBe(0);
  });

  it('ADR-0022: app_user gains nothing by setting the scope itself, because the policy is for migrator only', async () => {
    expect((await db.admin.query(`SELECT 1 FROM platform.outbox WHERE org_id = $1`, [orgB])).rowCount, 'B has rows to leak').toBeGreaterThan(0);
    await db.withOrg(orgA, async (q) => {
      await q.query(`SELECT set_config('app.definer_scope', 'outbox_refs', true)`);
      expect((await q.query(`SELECT 1 FROM platform.outbox WHERE org_id = $1`, [orgB])).rowCount).toBe(0);
    });
    const { rows } = await db.admin.query(`SELECT roles::text[] AS roles, cmd FROM pg_policies WHERE policyname = 'definer_outbox_refs'`);
    expect(rows).toEqual([{ roles: ['migrator'], cmd: 'SELECT' }]);
  });

  it('STD-DB-10: the function is owned by migrator, is SECURITY DEFINER with a pinned search_path, and PUBLIC cannot execute it', async () => {
    const { rows } = await db.admin.query<{ owner: string; secdef: boolean; config: string[] | null; public_can: boolean; app_can: boolean; repl_can: boolean }>(
      `SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS secdef, p.proconfig AS config,
              has_function_privilege('public', p.oid, 'EXECUTE') AS public_can,
              has_function_privilege('app_user', p.oid, 'EXECUTE') AS app_can,
              has_function_privilege('powersync_repl', p.oid, 'EXECUTE') AS repl_can
         FROM pg_proc p WHERE p.proname = 'pending_outbox_refs'`,
    );
    expect(rows[0]).toMatchObject({ owner: 'migrator', secdef: true, public_can: false, app_can: true, repl_can: false });
    expect(rows[0]?.config).toEqual(expect.arrayContaining(['search_path=pg_catalog, pg_temp']));
  });
});
