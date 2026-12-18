import type { Query } from './probe.sql.ts';
import type { SqlParam } from '../sync-adapter.ts';

export interface RentalListFilters {
  readonly status?: string | undefined;
  readonly customerId?: string | undefined;
}

// A warehouse device has no customer table, so the customer name is NULL there (CUR-029); every money column on a line is NULL too (GP-051).
const rentalColumns = `r.id, r.status, r.rate_basis, r.start_on, r.end_on, r.customer_id, r.terms_version, r.row_version, r.created_at, r.updated_at, c.legal_name AS customer_name,
  (SELECT COUNT(*) FROM rental_line l WHERE l.rental_id = r.id) AS line_count`;

export function rentalListQuery(filters: RentalListFilters = {}): Query {
  const where: string[] = [];
  const params: SqlParam[] = [];
  if (filters.status) {
    where.push('r.status = ?');
    params.push(filters.status);
  }
  if (filters.customerId) {
    where.push('r.customer_id = ?');
    params.push(filters.customerId);
  }
  return { sql: `SELECT ${rentalColumns} FROM rental r LEFT JOIN customer c ON c.id = r.customer_id${where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY r.start_on DESC, r.id`, params };
}

export function rentalDetailQuery(rentalId: string): Query {
  return { sql: `SELECT ${rentalColumns} FROM rental r LEFT JOIN customer c ON c.id = r.customer_id WHERE r.id = ? LIMIT 1`, params: [rentalId] };
}

// CUR-013, CUR-029: recipient.display_name is on every stream (migration 0671 backfills it) and holds the verified name. The newest contact_version can be a pending, unverified name, so it is never a fallback: NULL until display_name exists.
const lineColumns = `l.id, l.rental_id, l.asset_id, l.recipient_id, l.status, l.start_on, l.end_on, l.dispatched_at, l.returned_at, l.rate_basis, l.rate_paise, l.expected_deposit_paise,
  a.business_id, a.serial, a.state AS asset_state, m.make, m.name AS model_name, rc.display_name AS recipient_name, rs.id AS reservation_id, rs.status AS reservation_status`;

const lineJoins = `FROM rental_line l
  LEFT JOIN asset_unit a ON a.id = l.asset_id
  LEFT JOIN model m ON m.id = a.model_id
  LEFT JOIN recipient rc ON rc.id = l.recipient_id
  LEFT JOIN reservation rs ON rs.rental_line_id = l.id AND rs.status IN ('held', 'active')`;

export function rentalLinesQuery(rentalId: string): Query {
  return { sql: `SELECT ${lineColumns} ${lineJoins} WHERE l.rental_id = ? ORDER BY l.created_at, l.id`, params: [rentalId] };
}

export function rentalLineQuery(lineId: string): Query {
  return { sql: `SELECT ${lineColumns} ${lineJoins} WHERE l.id = ? LIMIT 1`, params: [lineId] };
}

// GP-051: the due list is computed at read time from the lines still out. The org calendar (today) is applied by the selector.
export function dueLinesQuery(): Query {
  return {
    sql: `SELECT ${lineColumns}, r.customer_id, c.legal_name AS customer_name ${lineJoins}
      JOIN rental r ON r.id = l.rental_id LEFT JOIN customer c ON c.id = r.customer_id
      WHERE l.status = 'out' AND l.returned_at IS NULL ORDER BY l.end_on, l.id`,
    params: [],
  };
}

// GP-026, GP-027: migration 0670 publishes no return or inspection table. What a device can know is the unit's state, its INSPECT actions and its own queued commands.
export function assetStateQuery(assetId: string): Query {
  return { sql: 'SELECT id, state FROM asset_unit WHERE id = ? LIMIT 1', params: [assetId] };
}

export function inspectionActionsQuery(assetId: string): Query {
  return { sql: "SELECT id, state, row_version, created_at FROM smart_action WHERE asset_id = ? AND type = 'INSPECT' ORDER BY created_at, id", params: [assetId] };
}
