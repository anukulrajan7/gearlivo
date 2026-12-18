import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createTestDatabase } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const syncConfig = readFileSync(path.join(here, '../sync/sync-config.yaml'), 'utf8');

const publishedTables = [
  'actions.action_event',
  'actions.action_note',
  'actions.smart_action',
  'actions.smart_action_line',
  'catalog.asset_event',
  'catalog.asset_financial',
  'catalog.asset_unit',
  'catalog.model',
  'catalog.movement',
  'customers.contact_event',
  'customers.contact_version',
  'customers.customer',
  'customers.customer_address',
  'customers.recipient',
  'evidence.evidence_item',
  'identity.approval_policy',
  'identity.invite',
  'identity.member',
  'identity.organization',
  'rental.rental',
  'rental.rental_line',
  'rental.reservation',
];

describe('sync config and publication', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  });

  afterAll(async () => {
    await db.close();
  });

  it('STD-DB-37: the powersync publication holds exactly the tables the sync streams read', async () => {
    const { rows } = await db.admin.query<{ name: string }>(
      `SELECT schemaname || '.' || tablename AS name FROM pg_publication_tables WHERE pubname = 'powersync' ORDER BY 1`,
    );
    expect(rows.map((r) => r.name)).toEqual(publishedTables);
    const streamed = [...syncConfig.matchAll(/FROM\s+([a-z_]+\.[a-z_]+)/g)].map((m) => m[1]).sort();
    expect([...new Set(streamed)]).toEqual(publishedTables);
  });

  it('STD-DB-37: powersync_repl has a SELECT policy on every published table, and no other role gets one', async () => {
    const { rows } = await db.admin.query<{ name: string; roles: string[] }>(
      `SELECT schemaname || '.' || tablename AS name, roles::text[] AS roles FROM pg_policies WHERE policyname = 'powersync_repl_read' ORDER BY 1`,
    );
    expect(rows.map((r) => r.name)).toEqual(publishedTables);
    for (const row of rows) expect(row.roles).toEqual(['powersync_repl']);
  });

  it('CMD-027: every stream filters on the org_id claim and a role claim, and never on client parameters', () => {
    expect(syncConfig).not.toMatch(/subscription\.parameter|connection\.parameter|subscription\.parameters|connection\.parameters/);
    const queries = syncConfig.split(/\n\s+(?:query:|- )\s*\|/).slice(1);
    expect(queries.length).toBe(43);
    for (const query of queries) {
      expect(query).toContain("org_id = auth.parameter('org_id')");
      expect(query).toContain("auth.parameter('role')");
    }
  });

  it('WSP-064, RF-065: org_state carries operations_can_set_rates to owner, operations and warehouse only, and no other stream selects it', () => {
    const state = syncConfig.slice(syncConfig.indexOf('org_state:'), syncConfig.indexOf('org_basics:'));
    expect(state).toContain('timezone, operations_can_set_rates\n');
    expect(state).not.toContain("'technician'");
    expect(syncConfig.match(/operations_can_set_rates/g)?.length).toBe(1);
  });

  it('SHL-042: org_basics reaches every role and selects only id, name, timezone and lifecycle state', () => {
    const basics = syncConfig.slice(syncConfig.indexOf('org_basics:'), syncConfig.indexOf('me:'));
    expect(basics).toContain('SELECT org_id AS id, org_id, name, timezone, lifecycle_state\n');
    for (const role of ['owner', 'operations', 'warehouse', 'technician']) expect(basics).toContain(`auth.parameter('role') = '${role}'`);
    expect(basics).not.toMatch(/currency|kind|business_|working_hours|created_by/);
  });

  it('CMD-027: me selects only the caller own member row, by user id, without the email', () => {
    const me = syncConfig.slice(syncConfig.indexOf('me:'), syncConfig.indexOf('invites_owner:'));
    expect(me).toContain('SELECT id, org_id, user_id, display_name, preferred_locale, role\n');
    expect(me).toContain('user_id = auth.user_id()');
    expect(me).not.toMatch(/email|joined_at|removed_at/);
  });

  it('WST-014: invites_owner is owner-only, pending-only and never selects the token hash', () => {
    const invites = syncConfig.slice(syncConfig.indexOf('invites_owner:'), syncConfig.indexOf('team_owner:'));
    expect(invites).toContain("auth.parameter('role') = 'owner'");
    expect(invites).not.toMatch(/operations|warehouse|technician/);
    expect(invites).toContain('accepted_at IS NULL');
    expect(invites).toContain('revoked_at IS NULL');
    expect(invites).not.toMatch(/token|hash|accepted_by/);
    expect(syncConfig.match(/FROM\s+identity\.invite\b/g)?.length).toBe(1);
    expect(syncConfig.indexOf('invites_owner:')).not.toBe(-1);
    expect(syncConfig.indexOf('invites_owner:')).toBeLessThan(syncConfig.indexOf('team_owner:'));
  });

  it('CMD-027: no stream selects or mentions accepted_by or a token hash anywhere', () => {
    // Deliberately broad: no stream, comment or parameter may mention any token at all (the invite secret lives in identity.invite_token).
    expect(syncConfig).not.toMatch(/accepted_by|token_hash|token/);
  });

  it('STD-DB-37: the invites_owner select list is the publication column list minus the filter-only columns revoked_at and accepted_at', async () => {
    const select = /invites_owner:[\s\S]*?SELECT ([^\n]+)\n/.exec(syncConfig)?.[1] ?? '';
    const selected = select.split(',').map((c) => c.trim()).sort();
    const { rows } = await db.admin.query<{ attnames: string[] }>(
      `SELECT attnames::text[] AS attnames FROM pg_publication_tables WHERE pubname = 'powersync' AND tablename = 'invite'`,
    );
    const published = (rows[0]?.attnames ?? []).filter((c) => !['revoked_at', 'accepted_at'].includes(c)).sort();
    expect(selected).toEqual(published);
  });

  it('STD-DB-37: the invite publication column list excludes token_hash and accepted_by', async () => {
    const { rows } = await db.admin.query<{ attnames: string[] }>(
      `SELECT attnames::text[] AS attnames FROM pg_publication_tables WHERE pubname = 'powersync' AND tablename = 'invite'`,
    );
    expect(rows[0]?.attnames).not.toContain('token_hash');
    expect(rows[0]?.attnames).not.toContain('accepted_by');
  });

  it('GP-016, STD-DB-37: every rental stream selects terms_version and the publication column list holds it, and the web schema has the column', async () => {
    const queries = [...syncConfig.matchAll(/SELECT ([^\n]+)\n\s+FROM rental\.rental\n/g)].map((m) => m[1] ?? '');
    expect(queries.length).toBe(2);
    for (const select of queries) expect(select.split(',').map((c) => c.trim())).toContain('terms_version');
    const { rows } = await db.admin.query<{ attnames: string[] }>(`SELECT attnames::text[] AS attnames FROM pg_publication_tables WHERE pubname = 'powersync' AND schemaname = 'rental' AND tablename = 'rental'`);
    expect(rows[0]?.attnames).toContain('terms_version');
    expect(rows[0]?.attnames).not.toContain('preview_hash');
  });

  it('CAT-037: purchase cost is read only by the owner stream and no stream selects it from another table', () => {
    expect(syncConfig.match(/purchase_cost/g)?.length).toBe(1);
    const cost = syncConfig.slice(syncConfig.indexOf('asset_cost:'), syncConfig.indexOf('org_settings_owner:'));
    expect(cost).toContain("auth.parameter('role') = 'owner'");
    expect(cost).not.toContain('operations');
    expect(cost).not.toContain('warehouse');
  });

  it('WSP-036: the team list is split by role and only the owner stream selects email and the other personal columns', () => {
    const owner = syncConfig.slice(syncConfig.indexOf('team_owner:'), syncConfig.indexOf('team_operations:'));
    const operations = syncConfig.slice(syncConfig.indexOf('team_operations:'), syncConfig.indexOf('catalog:'));
    expect(owner).toContain("auth.parameter('role') = 'owner'");
    expect(owner).not.toContain('operations');
    expect(owner).toContain('email');
    expect(operations).toContain("auth.parameter('role') = 'operations'");
    expect(operations).not.toContain("'owner'");
    expect(operations).toContain('SELECT id, org_id, user_id, display_name, role, status\n');
    expect(operations).not.toMatch(/email|preferred_locale|joined_at|removed_at/);
    const withoutInvites = syncConfig.slice(0, syncConfig.indexOf('invites_owner:')) + syncConfig.slice(syncConfig.indexOf('team_owner:'));
    const withoutCustomers = withoutInvites.slice(0, withoutInvites.indexOf('customers_staff:'));
    expect(withoutCustomers.match(/\bemail\b/g)?.length).toBe(1);
  });

  it('WSP-020, WSP-023: working hours and the approval policy versions are owner-only streams of their own, and org_basics stays free of both', () => {
    const settings = syncConfig.slice(syncConfig.indexOf('org_settings_owner:'), syncConfig.indexOf('approval_policy_owner:'));
    const policy = syncConfig.slice(syncConfig.indexOf('approval_policy_owner:'), syncConfig.indexOf('customers_staff:'));
    for (const stream of [settings, policy]) {
      expect(stream).toContain("auth.parameter('role') = 'owner'");
      expect(stream).not.toMatch(/operations|warehouse|technician/);
    }
    expect(settings).toContain('SELECT org_id AS id, org_id, working_hours\n');
    expect(policy).toContain('points, created_by, created_at\n');
    expect(syncConfig.match(/working_hours/g)?.length).toBe(2);
  });

  it('STD-TEST-13: no stream selects a token, a hash, a phone or a contact email', () => {
    expect(syncConfig).not.toMatch(/token|hash|business_phone|business_contact_email/);
  });

  function streamText(name: string): string {
    const start = syncConfig.indexOf(`\n  ${name}:`);
    const rest = syncConfig.slice(start + 1);
    const end = rest.slice(1).search(/\n  (?:# [^\n]*\n  )*[a-z_]+:\n/);
    return end === -1 ? rest : rest.slice(0, end + 1);
  }

  it('CUR-029, CUR-030: only the owner and operations stream selects contact data; warehouse gets name and address columns; technician has no customer stream', () => {
    const staff = streamText('customers_staff');
    expect(staff).toMatch(/auth\.parameter\('role'\) = 'owner'/);
    expect(staff).not.toMatch(/warehouse|technician/);
    const warehouse = streamText('customers_warehouse');
    expect(warehouse).not.toMatch(/'owner'|'operations'|'technician'/);
    expect(warehouse).toContain('SELECT id, org_id, delivery_address_id, display_name, status\n');
    expect(warehouse).toContain('SELECT id, org_id, label, lines, city, state, pin\n');
    expect(warehouse).not.toMatch(/email|phone|employee_id|gstin|billing|customer_id|legal_name|contact_event|contact_version/);
    expect(syncConfig).not.toMatch(/customers_technician/);
    expect(streamText('actions_technician')).not.toMatch(/customers\./);
  });

  it('GP-051, RF-043: the warehouse rental streams select no money or price snapshot column, and no stream reads finance tables', () => {
    const warehouse = streamText('rentals_warehouse');
    expect(warehouse).not.toMatch(/rate_|_paise|deposit|late_fee|billable|policy_id|schedule_rule|anchor_on|period_count|customer_id/);
    expect(syncConfig).not.toMatch(/finance\./);
    expect(syncConfig).not.toMatch(/link_otp|link_grant|link_audit|verification_code|command_log|outbox/);
  });

  it('SA-050, SA-051: warehouse and technician action streams filter on the assigned user, and the technician stream on INSPECT', () => {
    for (const name of ['actions_warehouse', 'actions_technician']) {
      const text = streamText(name);
      expect(text).toContain('assignee_id = auth.user_id()');
      expect(text).not.toMatch(/owner|operations/);
      expect(text).not.toContain('effect_ref');
    }
    expect(streamText('actions_warehouse')).not.toContain("'INSPECT'");
    expect(streamText('actions_technician')).toContain("type = 'INSPECT'");
    expect(streamText('actions_technician')).not.toContain('warehouse');
  });

  it('EVD-012, LNK-022: the evidence stream selects neither storage key nor checksums, and no stream reads a links table', () => {
    expect(streamText('evidence')).not.toMatch(/storage_key|sha256|token|hash|scope|resource_key|link_ref|command_id|contact_owner/);
    expect(syncConfig).not.toMatch(/links\./);
    expect(syncConfig).not.toMatch(/links_staff/);
  });

  it('STD-DB-37: the slice-2 publication column lists leave out every secret, key, checksum and command column', async () => {
    const { rows } = await db.admin.query<{ tablename: string; attnames: string[] }>(
      `SELECT tablename, attnames::text[] AS attnames FROM pg_publication_tables
        WHERE pubname = 'powersync' AND tablename IN ('action_event', 'evidence_item', 'rental', 'contact_version', 'contact_event') ORDER BY 1`,
    );
    expect(rows.map((r) => r.tablename)).toEqual(['action_event', 'contact_event', 'contact_version', 'evidence_item', 'rental']);
    const secrets = ['token_hash', 'link_ref', 'resource_key', 'scope', 'storage_key', 'sha256_declared', 'sha256_computed', 'preview_hash', 'command_id', 'issued_by', 'upload_expires_at', 'size_bytes_declared'];
    for (const row of rows) for (const secret of secrets) expect(row.attnames, `${row.tablename}.${secret}`).not.toContain(secret);
  });

  it('STD-DB-37: the published slice-2 tables never include finance, link secrets, verification codes or the pipeline tables', async () => {
    const { rows } = await db.admin.query<{ name: string }>(
      `SELECT schemaname || '.' || tablename AS name FROM pg_publication_tables WHERE pubname = 'powersync'
        AND (schemaname IN ('finance', 'platform', 'links') OR tablename IN ('link_otp', 'link_grant', 'link_audit', 'verification_code'))`,
    );
    expect(rows).toEqual([]);
  });
});
