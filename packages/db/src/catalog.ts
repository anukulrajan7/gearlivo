import { authTablesWithoutOrgId } from './auth-tables.ts';
import { platformTablesWithoutOrgId } from './platform-tables.ts';
import type { QueryResult, QueryResultRow } from 'pg';

export interface Queryable {
  query<R extends QueryResultRow>(text: string, values?: unknown[]): Promise<QueryResult<R>>;
}

export const tenantSchemas = ['identity', 'catalog', 'platform', 'customers', 'rental', 'actions', 'finance', 'links', 'evidence', 'comms'] as const;

export async function findRlsCatalogViolations(db: Queryable): Promise<string[]> {
  const { rows } = await db.query<{ table_name: string; rls: boolean; forced: boolean; policies: string; has_org_id: boolean }>(
    `SELECT n.nspname || '.' || c.relname AS table_name,
            c.relrowsecurity AS rls,
            c.relforcerowsecurity AS forced,
            (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid)::text AS policies,
            EXISTS (SELECT 1 FROM pg_attribute a
                     WHERE a.attrelid = c.oid AND a.attname = 'org_id' AND NOT a.attisdropped) AS has_org_id
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = ANY ($1::text[])
        AND c.relkind IN ('r', 'p')
      ORDER BY 1`,
    [tenantSchemas],
  );
  return rows.flatMap((row) => {
    const problems: string[] = [];
    if (!row.rls) problems.push('RLS not enabled');
    if (!row.forced) problems.push('FORCE ROW LEVEL SECURITY missing');
    if (row.policies === '0') problems.push('no policy');
    const exempt = platformTablesWithoutOrgId.includes(row.table_name) || authTablesWithoutOrgId.includes(row.table_name);
    if (!row.has_org_id && !exempt) problems.push('no org_id and not on a closed registry (STD-DB-02)');
    return problems.length > 0 ? [`${row.table_name}: ${problems.join(', ')}`] : [];
  });
}
