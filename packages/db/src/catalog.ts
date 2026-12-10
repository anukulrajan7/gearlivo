import type { QueryResult, QueryResultRow } from 'pg';

export interface Queryable {
  query<R extends QueryResultRow>(text: string): Promise<QueryResult<R>>;
}

export const tenantSchemas = ['identity', 'catalog', 'platform'] as const;

export async function findRlsCatalogViolations(db: Queryable): Promise<string[]> {
  const { rows } = await db.query<{ table_name: string; rls: boolean; forced: boolean; policies: string }>(
    `SELECT n.nspname || '.' || c.relname AS table_name,
            c.relrowsecurity AS rls,
            c.relforcerowsecurity AS forced,
            (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid)::text AS policies
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = ANY (ARRAY['identity', 'catalog', 'platform'])
        AND c.relkind IN ('r', 'p')
      ORDER BY 1`,
  );
  return rows.flatMap((row) => {
    const problems: string[] = [];
    if (!row.rls) problems.push('RLS not enabled');
    if (!row.forced) problems.push('FORCE ROW LEVEL SECURITY missing');
    if (row.policies === '0') problems.push('no policy');
    return problems.length > 0 ? [`${row.table_name}: ${problems.join(', ')}`] : [];
  });
}
