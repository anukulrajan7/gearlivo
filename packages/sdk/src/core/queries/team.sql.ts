import type { Query } from './probe.sql.ts';
import type { SqlParam } from '../sync-adapter.ts';

export interface MemberListFilters {
  readonly role?: string | undefined;
  readonly status?: 'active' | 'removed' | undefined;
}

// The owner's stream carries email; the operations stream does not, so the column can be NULL (WSP-036).
export function memberListQuery(filters: MemberListFilters = {}): Query {
  const where: string[] = [];
  const params: SqlParam[] = [];
  if (filters.role) {
    where.push('role = ?');
    params.push(filters.role);
  }
  if (filters.status) {
    where.push('status = ?');
    params.push(filters.status);
  }
  return {
    sql: `SELECT id, user_id, email, display_name, role, status, joined_at, removed_at FROM member${where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY (status = 'active') DESC, display_name COLLATE NOCASE, id`,
    params,
  };
}

export function memberDetailQuery(memberId: string): Query {
  return { sql: 'SELECT id, user_id, email, display_name, role, status, joined_at, removed_at FROM member WHERE id = ? LIMIT 1', params: [memberId] };
}

// The role string below is the contract role value of ROLES in @gearlivo/domain; the UI never repeats it.
export function ownerCountQuery(): Query {
  return { sql: "SELECT COUNT(*) AS owners FROM member WHERE role = 'owner' AND status = 'active'", params: [] };
}

export function pendingInviteQuery(): Query {
  return { sql: 'SELECT id, email, role, invited_by, expires_at, resend_count, created_at FROM invite ORDER BY created_at DESC, id', params: [] };
}

export function orgBasicsQuery(): Query {
  return { sql: 'SELECT id, org_id, name, timezone, lifecycle_state FROM org_basics LIMIT 1', params: [] };
}

export function meQuery(): Query {
  return { sql: 'SELECT id, org_id, user_id, display_name, preferred_locale, role FROM me LIMIT 1', params: [] };
}
