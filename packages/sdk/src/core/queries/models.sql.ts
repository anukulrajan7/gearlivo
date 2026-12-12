import type { Query } from './probe.sql.ts';

export function modelListQuery(options: { readonly includeArchived?: boolean } = {}): Query {
  return {
    sql: `SELECT m.id, m.category, m.make, m.name, m.archived_at, m.row_version,
  (SELECT COUNT(*) FROM asset_unit a WHERE a.model_id = m.id) AS unit_count
  FROM model m${options.includeArchived ? '' : ' WHERE m.archived_at IS NULL'} ORDER BY m.make COLLATE NOCASE, m.name COLLATE NOCASE`,
    params: [],
  };
}
