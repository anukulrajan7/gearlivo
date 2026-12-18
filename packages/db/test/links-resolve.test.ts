import { createHash, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';

const { orgA, orgB } = seedTwoOrgs();
const actor = '00000000-0000-4000-8000-0000000000c3';
const now = new Date('2026-12-18T10:00:00.000Z');

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
});

afterAll(async () => {
  await db.close();
});

function hashOf(token: Buffer): Buffer {
  return createHash('sha256').update(token).digest();
}

async function insertLink(org: string, overrides: { revoked?: boolean; maxUses?: number | null; useCount?: number; expiresAt?: string } = {}): Promise<Buffer> {
  const hash = hashOf(randomBytes(32));
  await db.admin.query(
    `INSERT INTO links.secure_link (org_id, link_ref, token_hash, purpose, resource_key, scope, max_uses, use_count, expires_at, revoked_at, revoke_reason, issued_by, command_id, created_at)
     VALUES ($1, $2, $3, 'handover_ack', $4, '{}'::jsonb, $5, $6, $7, $8, $9, $10, gen_random_uuid(), '2026-11-01T00:00:00Z')`,
    [
      org,
      `ref-${hash.toString('hex').slice(0, 10)}`,
      hash,
      `res-${hash.toString('hex').slice(0, 10)}`,
      overrides.maxUses === undefined ? 1 : overrides.maxUses,
      overrides.useCount ?? 0,
      overrides.expiresAt ?? '2026-12-20T00:00:00Z',
      overrides.revoked ? '2026-12-17T12:00:00Z' : null,
      overrides.revoked ? 'manual' : null,
      actor,
    ],
  );
  return hash;
}

async function resolve(hash: Buffer, at: Date = now) {
  const { rows } = await db.app.query<{ link_org_id: string; link_id: string; link_purpose: string; link_state: string }>('SELECT * FROM links.resolve_link($1, $2)', [hash, at]);
  return rows;
}

describe('links.resolve_link (LNK-012, LNK-037)', () => {
  it('LNT-038: a token resolves with no organization set, to org, link id, purpose and state only', async () => {
    const hash = await insertLink(orgA);
    const rows = await resolve(hash);
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0] ?? {}).sort()).toEqual(['link_id', 'link_org_id', 'link_purpose', 'link_state']);
    expect(rows[0]).toMatchObject({ link_org_id: orgA, link_purpose: 'handover_ack', link_state: 'active' });
  });

  it('LNT-013: the state follows the precedence revoked, used, expired, active, and an unlimited link is never used', async () => {
    expect((await resolve(await insertLink(orgA, { revoked: true, useCount: 1, expiresAt: '2026-12-01T00:00:00Z' })))[0]?.link_state).toBe('revoked');
    expect((await resolve(await insertLink(orgA, { useCount: 1, expiresAt: '2026-12-01T00:00:00Z' })))[0]?.link_state).toBe('used');
    expect((await resolve(await insertLink(orgA, { expiresAt: '2026-12-01T00:00:00Z' })))[0]?.link_state).toBe('expired');
    expect((await resolve(await insertLink(orgA, { maxUses: null, useCount: 500 })))[0]?.link_state).toBe('active');
  });

  it('LNT-039: the instant of expiry is the boundary, evaluated at the time the caller passes', async () => {
    const hash = await insertLink(orgA, { expiresAt: '2026-12-18T18:29:59.999Z' });
    expect((await resolve(hash, new Date('2026-12-18T18:29:59.000Z')))[0]?.link_state).toBe('active');
    expect((await resolve(hash, new Date('2026-12-18T18:30:00.000Z')))[0]?.link_state).toBe('expired');
  });

  it('LNT-012: an unknown hash returns no row, the same as no link', async () => {
    expect(await resolve(hashOf(randomBytes(32)))).toEqual([]);
  });

  it('LNT-038: a link of org B resolves to org B, and reading the table as org A with the same hash returns nothing', async () => {
    const hash = await insertLink(orgB);
    expect((await resolve(hash))[0]?.link_org_id).toBe(orgB);
    const asA = await db.withOrg(orgA, (q) => q.query('SELECT 1 FROM links.secure_link WHERE token_hash = $1', [hash]));
    expect(asA.rowCount).toBe(0);
  });

  it('STD-DB-10: the definer function is executable by app_user only, and app_user still cannot read the table with no organization set', async () => {
    const { rows } = await db.admin.query<{ grantee: string }>(
      `SELECT grantee FROM information_schema.routine_privileges WHERE routine_schema = 'links' AND routine_name = 'resolve_link' ORDER BY grantee`,
    );
    expect(rows.map((r) => r.grantee).filter((g) => g !== 'migrator')).toEqual(['app_user']);
    const proc = await db.admin.query<{ prosecdef: boolean; owner: string; config: string[] }>(
      `SELECT p.prosecdef, pg_get_userbyid(p.proowner) AS owner, p.proconfig AS config FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'links' AND p.proname = 'resolve_link'`,
    );
    expect(proc.rows[0]).toMatchObject({ prosecdef: true, owner: 'migrator' });
    expect(proc.rows[0]?.config).toContain('search_path=pg_catalog, pg_temp');
    const direct = await db.app.query('SELECT 1 FROM links.secure_link');
    expect(direct.rowCount).toBe(0);
  });
});

describe('link OTP, grant and audit tables', () => {
  it('LNK-032: the audit table is append-only for app_user and accepts only the closed kind list', async () => {
    const hash = await insertLink(orgA);
    const linkId = (await resolve(hash))[0]?.link_id;
    const insert = (kind: string) =>
      db.withOrg(orgA, (q) => q.query(`INSERT INTO links.link_audit (org_id, link_id, link_ref, kind, actor_kind) VALUES ($1, $2, 'r', $3, 'link')`, [orgA, linkId, kind]));
    await insert('resolved');
    await expect(insert('token_leaked')).rejects.toThrow(/check constraint/);
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE links.link_audit SET kind = 'issued'`))).rejects.toThrow(/permission denied/);
    await expect(db.withOrg(orgA, (q) => q.query(`DELETE FROM links.link_audit`))).rejects.toThrow(/permission denied/);
  });

  it('LNK-019: a code and a grant are 32-byte hashes, and app_user can update only the counters and revoke time', async () => {
    const hash = await insertLink(orgA);
    const linkId = (await resolve(hash))[0]?.link_id;
    await expect(
      db.withOrg(orgA, (q) =>
        q.query(`INSERT INTO links.link_otp (org_id, link_id, contact_version_id, code_hash, expires_at) VALUES ($1, $2, gen_random_uuid(), '\\x0102', now() + interval '1 minute')`, [orgA, linkId]),
      ),
    ).rejects.toThrow(/check constraint/);
    await db.withOrg(orgA, (q) =>
      q.query(`INSERT INTO links.link_otp (org_id, link_id, contact_version_id, code_hash, expires_at) VALUES ($1, $2, gen_random_uuid(), $3, now() + interval '1 minute')`, [orgA, linkId, randomBytes(32)]),
    );
    await db.withOrg(orgA, (q) => q.query(`UPDATE links.link_otp SET attempts = attempts + 1, invalidated_at = now()`));
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE links.link_otp SET code_hash = code_hash`))).rejects.toThrow(/permission denied/);
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE links.link_grant SET grant_hash = grant_hash`))).rejects.toThrow(/permission denied/);
  });
});
