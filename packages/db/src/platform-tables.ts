/**
 * Closed list of tables allowed to have no `org_id` (ADR-0019 §3, STD-DB-02).
 * Additions need a migration review and an update of the ADR-0019 table first.
 * Better Auth's global identity tables are NOT listed: whether they are exempt is an
 * open founder question (plan founder point 4, ADR-0006 amendment) owned by task T3.
 */
export const platformTablesWithoutOrgId: readonly string[] = [
  'platform.operator',
  'platform.admin_audit',
  'platform.privacy_request_queue',
];
