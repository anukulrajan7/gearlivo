import type { Query } from './probe.sql.ts';

const actionColumns = 'a.id, a.type, a.state, a.origin, a.rental_id, a.asset_id, a.assignee_id, a.due_at, a.blocked_reason, a.approval_reason, a.row_version, a.created_at, a.updated_at';

// SA-050: the stream already limits a warehouse or technician device to its own actions; `assignee_id` narrows an owner's or operator's device to "mine" too.
export function assignedActionsQuery(kind: string, userId: string): Query {
  return {
    sql: `SELECT ${actionColumns}, (SELECT COUNT(*) FROM smart_action_line sl WHERE sl.action_id = a.id AND sl.removed_at IS NULL) AS line_count
      FROM smart_action a WHERE a.type = ? AND a.assignee_id = ? AND a.state NOT IN ('completed', 'cancelled') ORDER BY a.due_at IS NULL, a.due_at, a.id`,
    params: [kind, userId],
  };
}

export function actionQuery(actionId: string): Query {
  return { sql: `SELECT ${actionColumns} FROM smart_action a WHERE a.id = ? LIMIT 1`, params: [actionId] };
}

export function actionLinesQuery(actionId: string): Query {
  return {
    sql: `SELECT sl.id, sl.rental_line_id, sl.rental_id, sl.removed_at, l.status AS line_status, l.asset_id, l.recipient_id, a.business_id, a.serial, m.name AS model_name, rc.display_name AS recipient_name
      FROM smart_action_line sl LEFT JOIN rental_line l ON l.id = sl.rental_line_id LEFT JOIN asset_unit a ON a.id = l.asset_id LEFT JOIN model m ON m.id = a.model_id LEFT JOIN recipient rc ON rc.id = l.recipient_id
      WHERE sl.action_id = ? ORDER BY sl.created_at, sl.id`,
    params: [actionId],
  };
}

export function actionEventsQuery(actionId: string): Query {
  return { sql: 'SELECT id, seq, kind, actor_type, actor_id, from_state, to_state, effect_ref, occurred_at FROM action_event WHERE action_id = ? ORDER BY seq', params: [actionId] };
}

export function actionNotesQuery(actionId: string): Query {
  return { sql: 'SELECT n.id, n.event_id, n.author_id, n.body, n.created_at FROM action_note n JOIN action_event e ON e.id = n.event_id WHERE e.action_id = ? ORDER BY e.seq, n.id', params: [actionId] };
}

export function actionEvidenceQuery(actionId: string): Query {
  return { sql: 'SELECT id, kind, step, status, checklist_item, rental_line_id, asset_id, content_type, captured_at, captured_by, supersedes_id FROM evidence_item WHERE action_id = ? ORDER BY captured_at, id', params: [actionId] };
}

export function evidenceForLineQuery(lineId: string): Query {
  return { sql: 'SELECT id, kind, step, status, checklist_item, action_id, captured_at, supersedes_id FROM evidence_item WHERE rental_line_id = ? ORDER BY captured_at, id', params: [lineId] };
}

// GP-077: actions waiting for approval (state `proposed`) for Home. The role filter is the stream's; the UI hides the approve button with can().
export function proposedActionsQuery(): Query {
  return { sql: `SELECT ${actionColumns} FROM smart_action a WHERE a.state = 'proposed' ORDER BY a.created_at, a.id`, params: [] };
}

// --- actions (S2-T17) ---
// SA-048: the team's open actions with the target labels the table needs. The stream already narrows a warehouse or technician device to its own rows (SA-050); the customer name is NULL on a warehouse device (CUR-029).
const rowColumns = `${actionColumns}, (SELECT COUNT(*) FROM smart_action_line sl WHERE sl.action_id = a.id AND sl.removed_at IS NULL) AS line_count, au.business_id AS asset_business_id, c.legal_name AS customer_name`;
const rowJoins = 'FROM smart_action a LEFT JOIN asset_unit au ON au.id = a.asset_id LEFT JOIN rental r ON r.id = a.rental_id LEFT JOIN customer c ON c.id = r.customer_id';

export function openActionsQuery(): Query {
  return { sql: `SELECT ${rowColumns} ${rowJoins} WHERE a.state NOT IN ('completed', 'cancelled') ORDER BY a.due_at IS NULL, a.due_at, a.created_at, a.id`, params: [] };
}

export function targetActionsQuery(target: { readonly assetId?: string | undefined; readonly rentalId?: string | undefined }): Query {
  const byAsset = target.assetId !== undefined;
  return {
    sql: `SELECT ${rowColumns} ${rowJoins} WHERE ${byAsset ? 'a.asset_id' : 'a.rental_id'} = ? AND a.state NOT IN ('completed', 'cancelled') ORDER BY a.created_at, a.id`,
    params: [target.assetId ?? target.rentalId ?? ''],
  };
}
