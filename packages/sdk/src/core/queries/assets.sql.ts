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

export function assetListQuery(filters: AssetListFilters): Query {
  const where: string[] = [];
  const params: SqlParam[] = [];
  if (filters.states && filters.states.length > 0) {
    where.push(`a.state IN (${filters.states.map(() => '?').join(', ')})`);
    params.push(...filters.states);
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
  const orderBy = sortSql[filters.sort ?? 'business_id'](filters.direction === 'desc' ? 'DESC' : 'ASC');
  const limit = Math.max(1, Math.min(filters.limit ?? 50, 500));
  params.push(limit, Math.max(0, filters.offset ?? 0));
  return {
    sql: `SELECT ${assetColumns} ${assetFrom}${where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    params,
  };
}

export function assetDetailQuery(assetId: string): Query {
  return { sql: `SELECT ${assetColumns}, a.specs, a.extra_specs, a.retire_reason, a.lost_note ${assetFrom} WHERE a.id = ? LIMIT 1`, params: [assetId] };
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
