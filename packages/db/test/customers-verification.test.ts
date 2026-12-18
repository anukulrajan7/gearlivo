import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';
import { actor, buildWorld } from './slice2-support.ts';
import type { World } from './slice2-support.ts';

const { orgA } = seedTwoOrgs();
let db: TestDatabase;
let world: World;

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: 6 });
  world = await buildWorld(db.admin, orgA);
});

afterAll(async () => {
  await db.close();
});

const insertCode = (q: { query: (sql: string, values: unknown[]) => Promise<unknown> }, hash = 'a'.repeat(64)) =>
  q.query(
    `INSERT INTO customers.verification_code (org_id, contact_version_id, salt, code_hash, issued_at, expires_at, command_id) VALUES ($1, $2, 's', $3, now(), now() + interval '10 minutes', gen_random_uuid())`,
    [orgA, world.contactVersion, hash],
  );

describe('customers.verification_code', () => {
  it('CUR-016: only a 64-character lowercase hex hash is accepted, so a 6-digit code cannot be stored as plain text', async () => {
    await expect(db.withOrg(orgA, (q) => insertCode(q, '123456'))).rejects.toThrow(/check constraint/);
  });

  it('CUR-017: at most one live code per contact version', async () => {
    await db.withOrg(orgA, (q) => insertCode(q));
    await expect(db.withOrg(orgA, (q) => insertCode(q, 'b'.repeat(64)))).rejects.toThrow(/duplicate key/);
    await db.withOrg(orgA, (q) => q.query(`UPDATE customers.verification_code SET invalidated_at = now() WHERE contact_version_id = $1`, [world.contactVersion]));
    await db.withOrg(orgA, (q) => insertCode(q, 'c'.repeat(64)));
  });

  it('CUR-017: app_user may change attempts, used_at and invalidated_at only, and can delete nothing', async () => {
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE customers.verification_code SET code_hash = $1`, ['d'.repeat(64)]))).rejects.toThrow(/permission denied/);
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE customers.verification_code SET expires_at = now()`))).rejects.toThrow(/permission denied/);
    await expect(db.withOrg(orgA, (q) => q.query('DELETE FROM customers.verification_code'))).rejects.toThrow(/permission denied/);
    await db.withOrg(orgA, (q) => q.query(`UPDATE customers.verification_code SET attempts = attempts + 1 WHERE used_at IS NULL AND invalidated_at IS NULL`));
  });

  it('CUR-028: the billing contact has channel preferences that default to email on and nothing opted out', async () => {
    const { rows } = await db.admin.query<{ email_enabled: boolean; opted_out_notice_types: string[] }>(
      `INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, 'Pref Co', 'pref co', $2) RETURNING email_enabled, opted_out_notice_types`,
      [orgA, actor],
    );
    expect(rows[0]).toEqual({ email_enabled: true, opted_out_notice_types: [] });
  });
});
