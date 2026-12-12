import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createTestDatabase } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const syncConfig = readFileSync(path.join(here, '../sync/sync-config.yaml'), 'utf8');

const publishedTables = [
  'catalog.asset_event',
  'catalog.asset_financial',
  'catalog.asset_unit',
  'catalog.model',
  'catalog.movement',
  'identity.invite',
  'identity.member',
  'identity.organization',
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
    expect(queries.length).toBe(11);
    for (const query of queries) {
      expect(query).toContain("org_id = auth.parameter('org_id')");
      expect(query).toContain("auth.parameter('role')");
    }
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
  });

  it('STD-DB-37: the invite publication column list excludes token_hash and accepted_by', async () => {
    const { rows } = await db.admin.query<{ attnames: string[] }>(
      `SELECT attnames::text[] AS attnames FROM pg_publication_tables WHERE pubname = 'powersync' AND tablename = 'invite'`,
    );
    expect(rows[0]?.attnames).not.toContain('token_hash');
    expect(rows[0]?.attnames).not.toContain('accepted_by');
  });

  it('CAT-037: purchase cost is read only by the owner stream and no stream selects it from another table', () => {
    expect(syncConfig.match(/purchase_cost/g)?.length).toBe(1);
    const cost = syncConfig.slice(syncConfig.indexOf('asset_cost:'));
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
    expect(withoutInvites.match(/\bemail\b/g)?.length).toBe(1);
  });

  it('STD-TEST-13: no stream selects a token, a hash, a phone or a contact email', () => {
    expect(syncConfig).not.toMatch(/token|hash|business_phone|business_contact_email/);
  });
});
