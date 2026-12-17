import { normalizeSerial } from '@gearlivo/domain';
import type { AssetState } from '@gearlivo/domain';
import { hasAnyKey, parseScanInput } from '../scan-input.ts';
import type { SqlParam } from '../sync-adapter.ts';
import type { Query } from './probe.sql.ts';

// Filtering and sorting happen here, in SQL, never in a selector or a component (STD-SDK-04, DS-021).
const assetColumns = `a.id, a.model_id, a.business_id, a.public_code, a.serial, a.serial_key, a.asset_tag, a.asset_tag_key, a.state,
  a.condition_grade, a.warranty_end, a.purchase_date, a.row_version, a.created_at, a.updated_at,
  m.name AS model_name, m.make AS model_make, m.category AS model_category,
  (SELECT mv.to_custody_type FROM movement mv WHERE mv.asset_id = a.id ORDER BY mv.seq DESC LIMIT 1) AS custody_type,
  (SELECT mv.to_custody_ref FROM movement mv WHERE mv.asset_id = a.id ORDER BY mv.seq DESC LIMIT 1) AS custody_ref`;

const assetFrom = 'FROM asset_unit a LEFT JOIN model m ON m.id = a.model_id';

export const assetSortKeys = ['business_id', 'model', 'state', 'warranty_end', 'updated_at'] as const;
export type AssetSortKey = (typeof assetSortKeys)[number];

const sortSql: Record<AssetSortKey, (d: 'ASC' | 'DESC') => string> = {
  business_id: (d) => `a.business_id ${d}`,
  model: (d) => `m.name COLLATE NOCASE ${d}, a.business_id ASC`,
  state: (d) => `a.state ${d}, a.business_id ASC`,
  warranty_end: (d) => `a.warranty_end IS NULL, a.warranty_end ${d}, a.business_id ASC`,
  updated_at: (d) => `a.updated_at ${d}`,
};

export interface AssetListFilters {
  readonly states?: readonly AssetState[];
  // CAT-033: retired units stay hidden unless asked. An explicit `states` filter wins, so a Home tile for retired still works.
  readonly excludeRetired?: boolean;
  readonly category?: string;
  readonly modelId?: string;
  readonly grade?: string;
  readonly custodianType?: string;
  // ISO dates (YYYY-MM-DD). The caller computes them from its Clock.
  readonly warrantyEndBetween?: { readonly from: string; readonly to: string };
  readonly search?: string;
  readonly sort?: AssetSortKey;
  readonly direction?: 'asc' | 'desc';
  readonly limit?: number;
  readonly offset?: number;
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

interface Clauses {
  readonly where: readonly string[];
  readonly params: readonly SqlParam[];
}

function filterClauses(filters: AssetListFilters): Clauses {
  const where: string[] = [];
  const params: SqlParam[] = [];
  if (filters.states && filters.states.length > 0) {
    where.push(`a.state IN (${filters.states.map(() => '?').join(', ')})`);
    params.push(...filters.states);
  } else if (filters.excludeRetired) {
    where.push("a.state <> 'retired'");
  }
  if (filters.category) {
    where.push('m.category = ?');
    params.push(filters.category);
  }
  if (filters.modelId) {
    where.push('a.model_id = ?');
    params.push(filters.modelId);
  }
  if (filters.grade) {
    where.push('a.condition_grade = ?');
    params.push(filters.grade);
  }
  if (filters.custodianType) {
    where.push('(SELECT mv.to_custody_type FROM movement mv WHERE mv.asset_id = a.id ORDER BY mv.seq DESC LIMIT 1) = ?');
    params.push(filters.custodianType);
  }
  if (filters.warrantyEndBetween) {
    where.push('a.warranty_end BETWEEN ? AND ?');
    params.push(filters.warrantyEndBetween.from, filters.warrantyEndBetween.to);
  }
  const search = filters.search?.trim();
  if (search) {
    const escaped = escapeLike(search);
    // CAT-033: business ID by prefix, serial by prefix, or by suffix when the search is 3+ characters, make and model by substring.
    // SQLite LIKE is case-insensitive and cannot use the BINARY indexes, so search is a scan; the equality filters above use the indexes.
    const clauses = ["a.business_id LIKE ? ESCAPE '\\'", "a.serial LIKE ? ESCAPE '\\'"];
    params.push(`${escaped}%`, `${escaped}%`);
    if (Array.from(search).length >= 3) {
      clauses.push("a.serial LIKE ? ESCAPE '\\'");
      params.push(`%${escaped}`);
    }
    clauses.push("m.name LIKE ? ESCAPE '\\'", "m.make LIKE ? ESCAPE '\\'");
    params.push(`%${escaped}%`, `%${escaped}%`);
    where.push(`(${clauses.join(' OR ')})`);
  }
  return { where, params };
}

function whereSql(clauses: Clauses): string {
  return clauses.where.length > 0 ? ` WHERE ${clauses.where.join(' AND ')}` : '';
}

export function assetListQuery(filters: AssetListFilters): Query {
  const clauses = filterClauses(filters);
  const orderBy = sortSql[filters.sort ?? 'business_id'](filters.direction === 'desc' ? 'DESC' : 'ASC');
  const limit = Math.max(1, Math.min(filters.limit ?? 50, 500));
  return {
    sql: `SELECT ${assetColumns} ${assetFrom}${whereSql(clauses)} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    params: [...clauses.params, limit, Math.max(0, filters.offset ?? 0)],
  };
}

// The row total behind a page: the same filters as the list, without sort, limit or offset (CAT-032).
export function assetCountQuery(filters: AssetListFilters): Query {
  const clauses = filterClauses(filters);
  return { sql: `SELECT COUNT(*) AS total ${assetFrom}${whereSql(clauses)}`, params: clauses.params };
}

// CAT-013: the model's own specs ride along so the detail can flag a unit whose snapshot differs. CAT-035: custody is the latest movement.
export function assetDetailQuery(assetId: string): Query {
  return {
    sql: `SELECT ${assetColumns}, a.specs, a.extra_specs, a.retire_reason, a.lost_note, a.state_before_lost, a.grade_verified_at,
  (SELECT mv.occurred_at FROM movement mv WHERE mv.asset_id = a.id ORDER BY mv.seq DESC LIMIT 1) AS custody_since,
  m.specs AS model_specs, m.extra_specs AS model_extra_specs, m.required_accessories AS model_required_accessories
  ${assetFrom} WHERE a.id = ? LIMIT 1`,
    params: [assetId],
  };
}

// CAT-037: purchase cost is its own table and syncs to the owner only, so the row is simply absent for everyone else.
export function assetCostQuery(assetId: string): Query {
  return { sql: 'SELECT id, purchase_cost_paise FROM asset_financial WHERE asset_id = ? LIMIT 1', params: [assetId] };
}

// CAT-036: typed events and movements in one list, newest first. A movement sorts above the event written in the same instant, so the
// first custody reads above "Added to the fleet". Actor names come from the synced member rows; a role that does not sync them gets null.
export function assetHistoryQuery(assetId: string): Query {
  return {
    sql: `SELECT 'event' AS source, e.id AS id, e.seq AS seq, e.kind AS kind, e.occurred_at AS occurred_at, e.before AS before, e.after AS after,
  NULL AS custody_type, NULL AS method,
  (SELECT mb.display_name FROM member mb WHERE mb.user_id = e.actor_id ORDER BY (mb.status = 'active') DESC LIMIT 1) AS actor_name
  FROM asset_event e
  WHERE e.subject_type = 'asset' AND e.subject_id = ?
UNION ALL
SELECT 'movement' AS source, v.id AS id, v.seq AS seq, NULL AS kind, v.occurred_at AS occurred_at, NULL AS before, NULL AS after,
  v.to_custody_type AS custody_type, v.method AS method,
  (SELECT mb.display_name FROM member mb WHERE mb.user_id = v.actor_id ORDER BY (mb.status = 'active') DESC LIMIT 1) AS actor_name
  FROM movement v
  WHERE v.asset_id = ?
ORDER BY occurred_at DESC, source DESC, seq DESC`,
    params: [assetId, assetId],
  };
}

// CAT-046: the typed serial is normalised the same way the server does it (CAT-009), then looked up among the units that are not retired.
// A value that cannot be a serial yet (under 3 characters) gets a query that finds nothing.
export function serialClashQuery(serial: string): Query {
  const normalized = normalizeSerial(serial);
  if (!normalized.ok) return { sql: 'SELECT id, business_id FROM asset_unit WHERE 0 LIMIT 1', params: [] };
  return { sql: "SELECT id, business_id FROM asset_unit WHERE serial_key = ? AND state <> 'retired' LIMIT 1", params: [normalized.value.key] };
}

// CAT-028: every interpretation of the input in one query. selectAssetByScanInput picks by precedence.
export function assetScanQuery(input: string): Query {
  const keys = parseScanInput(input);
  if (!hasAnyKey(keys)) return { sql: `SELECT ${assetColumns} ${assetFrom} WHERE 0 LIMIT 1`, params: [] };
  return {
    sql: `SELECT ${assetColumns} ${assetFrom} WHERE a.public_code = ? OR a.business_id = ? OR a.asset_tag_key = ? OR a.serial_key = ? LIMIT 20`,
    params: [keys.publicCode, keys.businessId, keys.assetTagKey, keys.serialKey],
  };
}

// CAT-030: the manual path. A serial, a business ID, or the first or last 3+ characters of a serial.
export function assetManualQuery(input: string): Query {
  const text = input.trim().toUpperCase().replace(/[\s\p{Pd}]/gu, '');
  if (Array.from(text).length < 3) return { sql: `SELECT ${assetColumns} ${assetFrom} WHERE 0 LIMIT 1`, params: [] };
  const like = escapeLike(text);
  return {
    sql: `SELECT ${assetColumns} ${assetFrom} WHERE a.serial_key LIKE ? ESCAPE '\\' OR a.serial_key LIKE ? ESCAPE '\\' OR REPLACE(a.business_id, '-', '') = ? ORDER BY a.business_id LIMIT 20`,
    params: [`${like}%`, `%${like}`, text],
  };
}
