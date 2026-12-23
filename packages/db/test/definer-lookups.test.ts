import { randomUUID } from 'node:crypto';
import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';
import { actor, buildWorld } from './slice2-support.ts';

const { orgA, orgB } = seedTwoOrgs();

// The closed list of ADR-0022. A new row needs the founder's approval there first.
const lookups = [
  { name: 'platform.pending_outbox_refs', table: 'platform.outbox', scope: 'outbox_refs', returns: 'TABLE(ref_org_id uuid, ref_id uuid)', limit: 500 },
  { name: 'evidence.expired_upload_refs', table: 'evidence.evidence_item', scope: 'expired_upload_refs', returns: 'TABLE(ref_org_id uuid, ref_id uuid)', limit: 500 },
  { name: 'comms.due_send_jobs', table: 'comms.send_job', scope: 'due_send_jobs', returns: 'TABLE(ref_org_id uuid, ref_id uuid)', limit: 500 },
  { name: 'comms.orgs_with_lines_out', table: 'rental.rental_line', scope: 'orgs_with_lines_out', returns: 'TABLE(ref_org_id uuid)', limit: 500 },
  { name: 'comms.attempt_by_provider_message', table: 'comms.delivery_event', scope: 'attempt_by_provider_message', returns: 'TABLE(ref_org_id uuid, ref_id uuid)', limit: 1 },
];

// Not lookups, and not approved by ADR-0022: they serve one signed-in person, one link or one row's own trigger.
const otherDefinerFunctions = [
  'actions.close_action_lines',
  'identity.accept_invite',
  'identity.account_pending_invites',
  'identity.account_user',
  'identity.create_org_owner_member',
  'identity.find_active_memberships',
  'identity.invite_preview',
  'links.resolve_link',
];

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  for (const org of [orgA, orgB]) {
    const world = await buildWorld(db.admin, org);
    const { rows } = await db.admin.query<{ asset_id: string }>('SELECT asset_id FROM rental.rental_line WHERE id = $1', [world.line]);
    const evidence = randomUUID();
    const notice = randomUUID();
    const attempt = randomUUID();
    await db.admin.query(
      `INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, gen_random_uuid(), $2, 'asset.created', '{}'::jsonb, $3)`,
      [org, actor, randomUUID()],
    );
    await db.admin.query(
      `INSERT INTO evidence.evidence_item (org_id, id, kind, step, status, asset_id, storage_key, content_type, size_bytes_declared, sha256_declared, captured_at, captured_by, upload_expires_at, command_id)
       VALUES ($1::uuid, $2::uuid, 'photo', 'catalog', 'uploading', $3, 'org/' || $1::text || '/evidence/' || $2::text || '/original', 'image/jpeg', 100, decode(repeat('ab', 32), 'hex'), now(), $4, now(), gen_random_uuid())`,
      [org, evidence, rows[0]?.asset_id, actor],
    );
    await db.admin.query(
      `INSERT INTO comms.notice (org_id, id, type, event_id, recipient_kind, recipient_id, send_by, dedupe_key)
       VALUES ($1, $2, 'rental_reserved', gen_random_uuid(), 'billing_contact', gen_random_uuid(), '2030-01-08T00:00:00Z', $3)`,
      [org, notice, randomUUID()],
    );
    await db.admin.query(`INSERT INTO comms.send_job (org_id, notice_id, lane, next_try_at) VALUES ($1, $2, 'normal', now())`, [org, notice]);
    await db.admin.query(`INSERT INTO comms.delivery_attempt (org_id, id, notice_id, attempt_no) VALUES ($1, $2, $3, 1)`, [org, attempt, notice]);
    await db.admin.query(`INSERT INTO comms.delivery_event (org_id, attempt_id, status, provider_message_id) VALUES ($1, $2, 'sent', $3)`, [org, attempt, `msg-${org}`]);
  }
});

afterAll(async () => {
  await db.close();
});

/** How many organizations the owner of the lookups can see in a table with this scope set and no organization. */
async function orgsVisibleToMigrator(table: string, scope: string): Promise<number> {
  const client = await db.admin.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.definer_scope', $1, true), set_config('app.org_id', '', true)`, [scope]);
    await client.query('SET LOCAL ROLE migrator');
    const { rows } = await client.query<{ n: number }>(`SELECT count(DISTINCT org_id)::int AS n FROM ${table}`);
    return rows[0]?.n ?? -1;
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

describe('lookups across organizations (ADR-0022)', () => {
  it.each(lookups)('ADR-0022 rule 1: $name returns ids only', async ({ name, returns }) => {
    const { rows } = await db.admin.query('SELECT pg_get_function_result($1::regproc) AS returns', [name]);
    expect(rows).toEqual([{ returns }]);
  });

  it.each(lookups)('ADR-0022 rule 2: only app_user may execute $name, besides its owner', async ({ name }) => {
    const { rows } = await db.admin.query<{ grantee: string }>(
      `SELECT CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee)::text END AS grantee
         FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = $1::regproc AND a.privilege_type = 'EXECUTE' ORDER BY 1`,
      [name],
    );
    expect(rows.map((row) => row.grantee)).toEqual(['app_user', 'migrator']);
  });

  it.each(lookups)('ADR-0022 rule 3: the policy on $table opens only in the scope of $name', async ({ table, scope }) => {
    expect(await orgsVisibleToMigrator(table, scope), 'its own scope').toBe(2);
    // Every scope any function sets, so a policy cannot open for an invite, account or link function either.
    const { rows } = await db.admin.query<{ scope: string }>(
      `SELECT DISTINCT substr(setting, length('app.definer_scope=') + 1) AS scope FROM pg_proc p, unnest(p.proconfig) AS setting WHERE setting LIKE 'app.definer_scope=%'`,
    );
    const scopes = rows.map((row) => row.scope);
    expect(scopes).toEqual(expect.arrayContaining([...lookups.map((lookup) => lookup.scope), 'accept_invite', 'account_read', 'resolve_link']));
    for (const other of ['', ...scopes.filter((value) => value !== scope)]) {
      expect(await orgsVisibleToMigrator(table, other), `scope "${other}"`).toBe(0);
    }
  });

  it.each(lookups)('ADR-0022 rule 4: $name returns at most $limit rows', async ({ name, limit }) => {
    const { rows } = await db.admin.query<{ body: string }>('SELECT prosrc AS body FROM pg_proc WHERE oid = $1::regproc', [name]);
    expect(rows[0]?.body.trim()).toMatch(limit === 1 ? /\n\s*LIMIT 1$/ : /\n\s*LIMIT least\(greatest\(p_limit, 1\), 500\)$/);
  });

  it('ADR-0022 rule 6: no other SECURITY DEFINER function appears without a decision', async () => {
    const { rows } = await db.admin.query<{ name: string }>(
      `SELECT n.nspname || '.' || p.proname AS name FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE p.prosecdef AND n.nspname NOT IN ('pg_catalog', 'information_schema') ORDER BY 1`,
    );
    expect(rows.map((row) => row.name)).toEqual([...lookups.map((lookup) => lookup.name), ...otherDefinerFunctions].sort());
  });
});
