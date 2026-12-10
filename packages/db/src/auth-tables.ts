/**
 * Closed list of Better Auth tables allowed to have no `org_id` (STD-DB-02, Exception 2).
 * They are read and written only by the auth layer (the pool that sets `app.auth_layer`),
 * never through sync rules or business queries. Each one still needs ENABLE + FORCE ROW LEVEL
 * SECURITY and a policy gated on `app.auth_layer`. A new table needs an amendment first.
 * The organization plugin tables are not here: orgs, members and invites are our own tenant
 * tables (founder point 4, plan 2026-12-08).
 */
export const authTablesWithoutOrgId: readonly string[] = [
  'identity.user',
  'identity.session',
  'identity.account',
  'identity.verification',
  'identity.jwks',
];
