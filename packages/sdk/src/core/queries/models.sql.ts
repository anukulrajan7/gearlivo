import type { SqlParam } from '../sync-adapter.ts';
import type { Query } from './probe.sql.ts';

export interface ModelListOptions {
  readonly includeArchived?: boolean;
  readonly category?: string;
}

// CAT-S04: the unit count is a SQL subquery, never a JavaScript count over the asset list.
export function modelListQuery(options: ModelListOptions = {}): Query {
  const where: string[] = [];
  const params: SqlParam[] = [];
  if (!options.includeArchived) where.push('m.archived_at IS NULL');
  if (options.category) {
    where.push('m.category = ?');
    params.push(options.category);
  }
  return {
    sql: `SELECT m.id, m.category, m.make, m.name, m.archived_at, m.row_version, m.required_accessories,
  (SELECT COUNT(*) FROM asset_unit a WHERE a.model_id = m.id) AS unit_count
  FROM model m${where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY m.make COLLATE NOCASE, m.name COLLATE NOCASE`,
    params,
  };
}

export function modelDetailQuery(modelId: string): Query {
  return {
    sql: `SELECT m.id, m.category, m.make, m.name, m.specs, m.extra_specs, m.required_accessories, m.archived_at, m.row_version,
  (SELECT COUNT(*) FROM asset_unit a WHERE a.model_id = m.id) AS unit_count
  FROM model m WHERE m.id = ? LIMIT 1`,
    params: [modelId],
  };
}

// CAT-S05: the units of a model by stored state. Retired units are counted, so the total matches the unit list with "Show retired" on.
export function modelStateCountsQuery(modelId: string): Query {
  return { sql: 'SELECT a.state AS state, COUNT(*) AS total FROM asset_unit a WHERE a.model_id = ? GROUP BY a.state ORDER BY a.state', params: [modelId] };
}
