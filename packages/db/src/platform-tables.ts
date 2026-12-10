/**
 * Closed list of tables allowed to have no `org_id` (ADR-0019 §3, STD-DB-02).
 * Additions need a migration review and an update of the ADR-0019 table first.
 * Better Auth tables are exempt under STD-DB-02 Exception 2 and live in their own
 * closed registry, `auth-tables.ts` (added with the auth migration, task T3).
 */
export const platformTablesWithoutOrgId: readonly string[] = [
  'platform.operator',
  'platform.admin_audit',
  'platform.privacy_request_queue',
];
