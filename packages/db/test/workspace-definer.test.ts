import { createHash, randomUUID } from 'node:crypto';
import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';

const { orgA, orgB } = seedTwoOrgs();
const owner = '00000000-0000-4000-8000-0000000000c3';

const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

describe('workspace SECURITY DEFINER functions (founder review item)', () => {
  let db: TestDatabase;

  async function user(email: string): Promise<string> {
    const { rows } = await db.admin.query<{ id: string }>(`INSERT INTO identity."user" (name, email) VALUES ('Test Person', $1) RETURNING id`, [email]);
    return rows[0]?.id ?? '';
  }

  async function invite(org: string, email: string, token: string, patch = ''): Promise<void> {
    const { rows } = await db.admin.query<{ id: string }>(
      `INSERT INTO identity.invite (org_id, email, role, invited_by, expires_at)
       VALUES ($1, $2, 'technician', $3, now() + interval '7 days') RETURNING id`,
      [org, email, owner],
    );
    const inviteId = rows[0]?.id ?? '';
    await db.admin.query('INSERT INTO identity.invite_token (org_id, invite_id, token_hash) VALUES ($1, $2, $3)', [org, inviteId, hashOf(token)]);
    if (patch) await db.admin.query(`UPDATE identity.invite SET ${patch} WHERE id = $1`, [inviteId]);
  }

  const accept = (token: string, userId: string) =>
    db.app.query<{ result_outcome: string; result_org_id: string | null }>('SELECT result_outcome, result_org_id FROM identity.accept_invite($1, $2)', [hashOf(token), userId]);

  const membersOf = async (userId: string) => (await db.admin.query<{ org_id: string }>('SELECT org_id FROM identity.member WHERE user_id = $1', [userId])).rows;

  beforeAll(async () => {
    db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  });

  afterAll(async () => {
    await db.close();
  });

  it('WSP-011: a valid invite inserts exactly one member row, in the invite organization only, and returns that organization id', async () => {
    const id = await user('sana@acme.test');
    await invite(orgA, 'sana@acme.test', 'tok-valid');
    const { rows } = await accept('tok-valid', id);
    expect(rows).toEqual([{ result_outcome: 'accepted', result_org_id: orgA }]);
    expect(await membersOf(id)).toEqual([{ org_id: orgA }]);
    const used = await db.admin.query('SELECT i.accepted_at, i.accepted_by FROM identity.invite i JOIN identity.invite_token t ON t.invite_id = i.id WHERE t.token_hash = $1', [hashOf('tok-valid')]);
    expect(used.rows[0]).toMatchObject({ accepted_by: id });
  });

  it('WSP-012: an expired invite is refused and inserts nothing', async () => {
    const id = await user('late@acme.test');
    await invite(orgA, 'late@acme.test', 'tok-expired', `expires_at = now() - interval '1 second'`);
    expect((await accept('tok-expired', id)).rows).toEqual([{ result_outcome: 'invalid', result_org_id: null }]);
    expect(await membersOf(id)).toEqual([]);
  });

  it('WSP-012: a revoked invite is refused and inserts nothing', async () => {
    const id = await user('revoked@acme.test');
    await invite(orgA, 'revoked@acme.test', 'tok-revoked', 'revoked_at = now()');
    expect((await accept('tok-revoked', id)).rows[0]?.result_outcome).toBe('invalid');
    expect(await membersOf(id)).toEqual([]);
  });

  it('WSP-012: a used invite cannot be used twice', async () => {
    const id = await user('twice@acme.test');
    await invite(orgA, 'twice@acme.test', 'tok-once');
    expect((await accept('tok-once', id)).rows[0]?.result_outcome).toBe('accepted');
    expect((await accept('tok-once', id)).rows[0]?.result_outcome).toBe('invalid');
    expect(await membersOf(id)).toHaveLength(1);
  });

  it('WSP-011: another signed-in user cannot use the invite, and the invite stays usable by the right one', async () => {
    const wrong = await user('ravi@acme.test');
    const right = await user('meera@acme.test');
    await invite(orgB, 'meera@acme.test', 'tok-mismatch');
    expect((await accept('tok-mismatch', wrong)).rows).toEqual([{ result_outcome: 'email_mismatch', result_org_id: null }]);
    expect(await membersOf(wrong)).toEqual([]);
    expect((await accept('tok-mismatch', right)).rows).toEqual([{ result_outcome: 'accepted', result_org_id: orgB }]);
  });

  it('WSP-012: an unknown token or unknown user inserts nothing', async () => {
    const id = await user('nobody@acme.test');
    expect((await accept('never-issued', id)).rows[0]?.result_outcome).toBe('invalid');
    await invite(orgA, 'ghost@acme.test', 'tok-ghost');
    expect((await accept('tok-ghost', randomUUID())).rows[0]?.result_outcome).toBe('invalid');
    expect(await membersOf(id)).toEqual([]);
  });

  it('WSP-007: the function leaves the caller tenant context alone and opens no new access', async () => {
    const id = await user('ctx@acme.test');
    await invite(orgA, 'ctx@acme.test', 'tok-ctx');
    const client = await db.app.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.org_id', $1, true)`, [orgB]);
      await client.query('SELECT * FROM identity.accept_invite($1, $2)', [hashOf('tok-ctx'), id]);
      const setting = await client.query<{ v: string }>(`SELECT current_setting('app.org_id', true) AS v`);
      expect(setting.rows[0]?.v).toBe(orgB);
      expect((await client.query(`SELECT current_setting('app.definer_scope', true) AS v`)).rows[0]).toEqual({ v: '' });
      expect((await client.query('SELECT 1 FROM identity.member WHERE org_id = $1', [orgA])).rowCount).toBe(0);
      expect((await client.query('SELECT 1 FROM identity."user"')).rowCount).toBe(0);
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  it('WSP-007: EXECUTE is granted to app_user only, and both functions are owned by migrator with a pinned search_path', async () => {
    const { rows } = await db.admin.query<{ proname: string; owner: string; definer: boolean; config: string[]; acl: string | null }>(
      `SELECT p.proname, pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS definer, p.proconfig AS config, p.proacl::text AS acl
         FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'identity' AND p.prosecdef`,
    );
    expect(rows.map((r) => r.proname).sort()).toEqual(['accept_invite', 'account_pending_invites', 'account_user', 'create_org_owner_member', 'find_active_memberships', 'invite_preview']);
    for (const row of rows) {
      expect(row.owner).toBe('migrator');
      expect(row.config).toContain('search_path=pg_catalog, pg_temp');
      expect(row.acl).toMatch(/app_user=X\/migrator/);
      expect(row.acl).not.toMatch(/(^\{|,)=X/);
    }
  });

  async function organization(org: string, name: string): Promise<void> {
    await db.admin.query(
      `INSERT INTO identity.organization (org_id, name, lifecycle_state, timezone, business_contact_email, created_by) VALUES ($1, $2, 'trial', 'Asia/Kolkata', 'ops@x.test', $3) ON CONFLICT DO NOTHING`,
      [org, name, owner],
    );
  }

  it('WSP-056: account_pending_invites lists only invites for the verified email of that user, and never a token or another email', async () => {
    const acme = randomUUID();
    const beta = randomUUID();
    await organization(acme, 'Acme');
    await organization(beta, 'Beta');
    const id = await user('card@acme.test');
    const other = await user('card-other@acme.test');
    await invite(acme, 'card@acme.test', 'tok-card');
    await invite(beta, 'card-other@acme.test', 'tok-card-other');
    await db.admin.query(`UPDATE identity."user" SET email_verified = true WHERE id = ANY($1)`, [[id, other]]);
    const { rows } = await db.app.query<Record<string, unknown>>('SELECT * FROM identity.account_pending_invites($1)', [id]);
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0] ?? {}).sort()).toEqual(['result_expires_at', 'result_invite_id', 'result_inviter_name', 'result_org_name', 'result_role']);
    expect(JSON.stringify(rows)).not.toContain('tok-card');
    await db.admin.query(`UPDATE identity."user" SET email_verified = false WHERE id = $1`, [id]);
    expect((await db.app.query('SELECT * FROM identity.account_pending_invites($1)', [id])).rows).toEqual([]);
  });

  it('WSP-012: invite_preview answers only for a live invite and exposes no email', async () => {
    const acme = randomUUID();
    await organization(acme, 'Acme');
    await invite(acme, 'prev@acme.test', 'tok-prev');
    await invite(acme, 'prev-dead@acme.test', 'tok-prev-dead', 'revoked_at = now()');
    const live = await db.app.query<Record<string, unknown>>('SELECT * FROM identity.invite_preview($1)', [hashOf('tok-prev')]);
    expect(live.rows).toHaveLength(1);
    expect(Object.keys(live.rows[0] ?? {}).sort()).toEqual(['result_inviter_name', 'result_org_name', 'result_role']);
    expect((await db.app.query('SELECT * FROM identity.invite_preview($1)', [hashOf('tok-prev-dead')])).rows).toEqual([]);
    expect((await db.app.query('SELECT * FROM identity.invite_preview($1)', [hashOf('nope')])).rows).toEqual([]);
  });

  it('WSP-056: app_user setting app.definer_scope itself reads 0 rows from invite, invite_token, organization and member, while the definer functions do return them', async () => {
    const scoped = randomUUID();
    await organization(scoped, 'Scoped');
    const id = await user('scope@acme.test');
    await db.admin.query(`UPDATE identity."user" SET email_verified = true WHERE id = $1`, [id]);
    await db.admin.query(`INSERT INTO identity.member (org_id, user_id, email, display_name, role) VALUES ($1, $2, 'scope-owner@acme.test', 'Owner', 'owner')`, [scoped, owner]);
    await invite(scoped, 'scope@acme.test', 'tok-scope');

    expect((await db.app.query('SELECT * FROM identity.account_pending_invites($1)', [id])).rows).toHaveLength(1);
    expect((await db.app.query('SELECT * FROM identity.invite_preview($1)', [hashOf('tok-scope')])).rows).toHaveLength(1);

    for (const scope of ['account_read', 'invite_preview']) {
      const client = await db.app.connect();
      try {
        await client.query('BEGIN');
        await client.query(`SELECT set_config('app.definer_scope', $1, true)`, [scope]);
        for (const table of ['identity.invite', 'identity.invite_token', 'identity.organization', 'identity.member']) {
          const { rows } = await client.query<{ n: string }>(`SELECT count(*) AS n FROM ${table}`);
          expect(rows[0]?.n, `${table} under ${scope}`).toBe('0');
        }
        await client.query('ROLLBACK');
      } finally {
        client.release();
      }
    }
  });

  it('WSP-004: find_active_memberships returns only the one user memberships, three columns, and marks the bound session', async () => {
    const id = await user('lookup@acme.test');
    const other = await user('lookup-other@acme.test');
    const session = randomUUID();
    await db.admin.query(`INSERT INTO identity.member (org_id, user_id, email, display_name, role) VALUES ($1, $2, 'lookup@acme.test', 'L', 'warehouse')`, [orgA, id]);
    await db.admin.query(`INSERT INTO identity.member (org_id, user_id, email, display_name, role) VALUES ($1, $2, 'lookup-other@acme.test', 'O', 'owner')`, [orgB, other]);
    await db.admin.query(`INSERT INTO identity.session_org (org_id, session_id, user_id) VALUES ($1, $2, $3)`, [orgA, session, id]);
    const { rows } = await db.app.query('SELECT * FROM identity.find_active_memberships($1, $2)', [id, session]);
    expect(rows).toEqual([{ result_org_id: orgA, result_role: 'warehouse', result_bound: true }]);
  });

  it('WSP-006: create_org_owner_member works only in an empty organization of the caller context, once', async () => {
    const id = await user('founder@acme.test');
    const other = await user('victim@acme.test');
    const orgC = randomUUID();
    await db.withOrg(orgC, (q) =>
      q.query(`INSERT INTO identity.organization (org_id, name, timezone, business_contact_email, lifecycle_state, created_by) VALUES ($1, 'C', 'Asia/Kolkata', 'c@x.test', 'trial', $2)`, [orgC, id]),
    );
    await expect(db.app.query('SELECT identity.create_org_owner_member($1)', [id])).rejects.toThrow(/no organization in context/);
    await db.withOrg(orgC, (q) => q.query('SELECT identity.create_org_owner_member($1)', [id]));
    expect((await db.admin.query('SELECT role, email FROM identity.member WHERE org_id = $1', [orgC])).rows).toEqual([{ role: 'owner', email: 'founder@acme.test' }]);
    await expect(db.withOrg(orgC, (q) => q.query('SELECT identity.create_org_owner_member($1)', [other]))).rejects.toThrow(/already has members/);
    await expect(db.withOrg(orgB, (q) => q.query('SELECT identity.create_org_owner_member($1)', [other]))).rejects.toThrow(/no organization in context/);
  });

  it('WSP-012: invite_token is tenant-isolated, never published, and powersync_repl has no grant or policy on it', async () => {
    await invite(orgA, 'tokena@acme.test', 'tok-iso-a');
    await invite(orgB, 'tokenb@acme.test', 'tok-iso-b');
    const seenByA = await db.withOrg(orgA, (q) => q.query<{ org_id: string; token_hash: string }>('SELECT org_id, token_hash FROM identity.invite_token'));
    expect(seenByA.rows.length).toBeGreaterThan(0);
    expect(new Set(seenByA.rows.map((r) => r.org_id))).toEqual(new Set([orgA]));
    expect(seenByA.rows.map((r) => r.token_hash)).not.toContain(hashOf('tok-iso-b'));
    const foreign = (await db.admin.query<{ id: string }>('SELECT id FROM identity.invite WHERE org_id = $1 LIMIT 1', [orgB])).rows[0]?.id;
    await expect(
      db.withOrg(orgA, (q) => q.query(`INSERT INTO identity.invite_token (org_id, invite_id, token_hash) VALUES ($1, $2, repeat('a', 64))`, [orgB, foreign])),
    ).rejects.toThrow(/row-level security/);
    expect((await db.app.query('SELECT 1 FROM identity.invite_token')).rows).toEqual([]);

    const published = await db.admin.query(`SELECT 1 FROM pg_publication_tables WHERE pubname = 'powersync' AND tablename = 'invite_token'`);
    expect(published.rows).toEqual([]);
    const grants = await db.admin.query(`SELECT has_table_privilege('powersync_repl', 'identity.invite_token', 'SELECT') AS can_select`);
    expect(grants.rows).toEqual([{ can_select: false }]);
    const policies = await db.admin.query(`SELECT 1 FROM pg_policies WHERE tablename = 'invite_token' AND 'powersync_repl' = ANY(roles)`);
    expect(policies.rows).toEqual([]);
    const columns = await db.admin.query(`SELECT 1 FROM information_schema.columns WHERE table_schema = 'identity' AND table_name = 'invite' AND column_name = 'token_hash'`);
    expect(columns.rows).toEqual([]);
  });
});
