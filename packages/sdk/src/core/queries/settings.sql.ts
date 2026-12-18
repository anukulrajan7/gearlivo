import type { Query } from './probe.sql.ts';

// WSP-S09: name, currency and timezone come from the organization row; the hours come from the owner-only org_settings row.
export function orgSettingsQuery(): Query {
  return {
    sql: 'SELECT o.id, o.name, o.currency, o.timezone, s.working_hours FROM organization o LEFT JOIN org_settings s ON s.org_id = o.org_id LIMIT 1',
    params: [],
  };
}

// WSP-064: the switch rides on the organization row that owner, operations and warehouse already receive; it is read for the rates gate (RF-065).
export function ratesSettingQuery(): Query {
  return { sql: 'SELECT operations_can_set_rates FROM organization LIMIT 1', params: [] };
}

// WSP-S10, WSP-025: the highest version is the current policy; the saver is read from the member rows by user id.
export function approvalPolicyQuery(): Query {
  return {
    sql: 'SELECT p.id, p.version, p.points, p.created_by, p.created_at, (SELECT m.display_name FROM member m WHERE m.user_id = p.created_by LIMIT 1) AS created_by_name FROM approval_policy p ORDER BY p.version DESC LIMIT 1',
    params: [],
  };
}
