import type { Query } from './probe.sql.ts';
import type { SqlParam } from '../sync-adapter.ts';

export interface CustomerListFilters {
  readonly search?: string | undefined;
  readonly hasDevices?: boolean | undefined;
  readonly unverified?: boolean | undefined;
  readonly limit?: number | undefined;
  readonly offset?: number | undefined;
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

// CUR-013, CUR-019: a version is the current contact when it has a `verified` event and no event that ended it. A carried version has its own `verified` event.
function verifiedContactSql(ownerKind: string, ownerId: string): string {
  return `EXISTS (SELECT 1 FROM contact_version v WHERE v.owner_kind = '${ownerKind}' AND v.owner_id = ${ownerId}
    AND EXISTS (SELECT 1 FROM contact_event e WHERE e.contact_version_id = v.id AND e.kind = 'verified')
    AND NOT EXISTS (SELECT 1 FROM contact_event e WHERE e.contact_version_id = v.id AND e.kind IN ('superseded', 'cancelled', 'expired', 'erased')))`;
}

// CUR-026: distinct assets in `out` lines, so a unit on two lines counts once.
const devicesOutSql = `(SELECT COUNT(DISTINCT l.asset_id) FROM rental_line l JOIN rental r ON r.id = l.rental_id WHERE r.customer_id = c.id AND l.status = 'out' AND l.returned_at IS NULL)`;

function filterClauses(filters: CustomerListFilters): { readonly where: string; readonly params: readonly SqlParam[] } {
  const where: string[] = [];
  const params: SqlParam[] = [];
  const search = filters.search?.trim() ?? '';
  if (search !== '') {
    const like = `%${escapeLike(search)}%`;
    where.push(`(c.legal_name LIKE ? ESCAPE '\\' OR c.gstin LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM recipient rc WHERE rc.customer_id = c.id AND (rc.display_name LIKE ? ESCAPE '\\'
      OR EXISTS (SELECT 1 FROM contact_version cv WHERE cv.owner_kind = 'recipient' AND cv.owner_id = rc.id AND cv.email LIKE ? ESCAPE '\\'))))`);
    params.push(like, like, like, like);
  }
  if (filters.hasDevices === true) where.push(`${devicesOutSql} > 0`);
  if (filters.unverified === true) where.push(`NOT ${verifiedContactSql('customer', 'c.id')}`);
  return { where: where.length === 0 ? '' : ` WHERE ${where.join(' AND ')}`, params };
}

// CUR-036: search and filters run as SQL on the replica; the list pages with LIMIT and OFFSET.
export function customerListQuery(filters: CustomerListFilters = {}): Query {
  const { where, params } = filterClauses(filters);
  const page: SqlParam[] = [];
  let paging = '';
  if (filters.limit !== undefined) {
    paging = ' LIMIT ? OFFSET ?';
    page.push(filters.limit, filters.offset ?? 0);
  }
  return {
    sql: `SELECT c.id, c.legal_name, c.gstin, c.row_version, ${devicesOutSql} AS devices_out,
      (SELECT COUNT(*) FROM rental r WHERE r.customer_id = c.id AND r.status IN ('reserved', 'active', 'partially_returned')) AS open_rentals,
      (SELECT MAX(r.start_on) FROM rental r WHERE r.customer_id = c.id AND r.status NOT IN ('draft', 'cancelled')) AS last_rental_on,
      ${verifiedContactSql('customer', 'c.id')} AS has_verified_contact
      FROM customer c${where} ORDER BY c.legal_name_key, c.id${paging}`,
    params: [...params, ...page],
  };
}

export function customerCountQuery(filters: CustomerListFilters = {}): Query {
  const { where, params } = filterClauses(filters);
  return { sql: `SELECT COUNT(*) AS total FROM customer c${where}`, params };
}

export function customerDetailQuery(customerId: string): Query {
  return {
    sql: `SELECT c.id, c.legal_name, c.gstin, c.billing_address_lines, c.billing_city, c.billing_state, c.billing_pin, c.email_enabled, c.opted_out_notice_types, c.row_version,
      ${devicesOutSql} AS devices_out, ${verifiedContactSql('customer', 'c.id')} AS has_verified_contact
      FROM customer c WHERE c.id = ? LIMIT 1`,
    params: [customerId],
  };
}

export function customerAddressesQuery(customerId: string): Query {
  return { sql: 'SELECT id, customer_id, label, lines, city, state, pin, retired_at FROM customer_address WHERE customer_id = ? ORDER BY created_at, id', params: [customerId] };
}

// CUR-016: the closest match by normalized name (CUR-003) or GSTIN; the screen shows it as a warning and never blocks Save.
export function customerDuplicatesQuery(nameKey: string, gstin: string | undefined, excludeId?: string): Query {
  const where: string[] = [];
  const params: SqlParam[] = [];
  if (nameKey !== '') {
    where.push('legal_name_key = ?');
    params.push(nameKey);
  }
  if (gstin !== undefined && gstin !== '') {
    where.push('gstin = ?');
    params.push(gstin);
  }
  if (where.length === 0) return { sql: 'SELECT id, legal_name FROM customer WHERE 0 LIMIT 5', params: [] };
  let sql = `SELECT id, legal_name FROM customer WHERE (${where.join(' OR ')})`;
  if (excludeId !== undefined) {
    sql += ' AND id <> ?';
    params.push(excludeId);
  }
  return { sql: `${sql} ORDER BY legal_name_key LIMIT 5`, params };
}

// A warehouse device syncs only id, delivery address, display name and status of a recipient (CUR-029): every other column reads NULL there.
const recipientColumns = `rc.id, rc.customer_id, rc.employee_id, rc.delivery_address_id, rc.display_name, rc.status, rc.email_enabled, rc.opted_out_notice_types, rc.row_version,
  (SELECT COUNT(DISTINCT COALESCE(l.asset_id, l.id)) FROM rental_line l WHERE l.recipient_id = rc.id AND l.status IN ('reserved', 'out') AND l.returned_at IS NULL) AS devices_out,
  ${verifiedContactSql('recipient', 'rc.id')} AS has_verified_contact`;

export function customerRecipientsQuery(customerId: string): Query {
  return { sql: `SELECT ${recipientColumns} FROM recipient rc WHERE rc.customer_id = ? ORDER BY rc.status, rc.display_name, rc.id`, params: [customerId] };
}

export function recipientDetailQuery(recipientId: string): Query {
  return {
    sql: `SELECT ${recipientColumns}, c.legal_name AS customer_name FROM recipient rc LEFT JOIN customer c ON c.id = rc.customer_id WHERE rc.id = ? LIMIT 1`,
    params: [recipientId],
  };
}

// CUR-009: the devices a recipient holds are the lines still reserved or out; either one blocks Deactivate.
export function recipientDevicesQuery(recipientId: string): Query {
  return {
    sql: `SELECT l.id, l.rental_id, l.asset_id, l.status, l.end_on, a.business_id, a.serial, m.make, m.name AS model_name
      FROM rental_line l LEFT JOIN asset_unit a ON a.id = l.asset_id LEFT JOIN model m ON m.id = a.model_id
      WHERE l.recipient_id = ? AND l.status IN ('reserved', 'out') AND l.returned_at IS NULL ORDER BY l.end_on, l.id`,
    params: [recipientId],
  };
}

export function contactVersionsQuery(ownerKind: string, ownerId: string): Query {
  return {
    sql: `SELECT v.id, v.seq, v.owner_kind, v.owner_id, v.name, v.email, v.phone, v.verification_method, v.proposed_by, v.proposed_at,
      (SELECT mb.display_name FROM member mb WHERE mb.user_id = v.proposed_by ORDER BY (mb.status = 'active') DESC LIMIT 1) AS proposed_by_name
      FROM contact_version v WHERE v.owner_kind = ? AND v.owner_id = ? ORDER BY v.seq DESC`,
    params: [ownerKind, ownerId],
  };
}

export function contactEventsQuery(ownerKind: string, ownerId: string): Query {
  return {
    sql: `SELECT e.contact_version_id, e.kind, e.occurred_at, e.seq FROM contact_event e JOIN contact_version v ON v.id = e.contact_version_id
      WHERE v.owner_kind = ? AND v.owner_id = ? ORDER BY e.seq`,
    params: [ownerKind, ownerId],
  };
}

// CUR-025: the devices a customer holds now, with the person who holds each (the recipient's verified display name).
export function customerDevicesQuery(customerId: string): Query {
  return {
    sql: `SELECT l.id, l.rental_id, l.asset_id, l.end_on, a.business_id, a.serial, m.make, m.name AS model_name, rc.display_name AS recipient_name
      FROM rental_line l JOIN rental r ON r.id = l.rental_id LEFT JOIN asset_unit a ON a.id = l.asset_id LEFT JOIN model m ON m.id = a.model_id LEFT JOIN recipient rc ON rc.id = l.recipient_id
      WHERE r.customer_id = ? AND l.status = 'out' AND l.returned_at IS NULL ORDER BY l.end_on, l.id`,
    params: [customerId],
  };
}
