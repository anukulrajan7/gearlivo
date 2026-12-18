import type { Query } from './probe.sql.ts';

// GP-012, GP-072: the accessories a model requires, per line of an action. The model row is on every stream that carries the action, so the counter reads them from the replica.
export function actionAccessoriesQuery(actionId: string): Query {
  return {
    sql: `SELECT sl.rental_line_id, m.required_accessories FROM smart_action_line sl
      JOIN rental_line l ON l.id = sl.rental_line_id JOIN asset_unit a ON a.id = l.asset_id JOIN model m ON m.id = a.model_id
      WHERE sl.action_id = ? AND sl.removed_at IS NULL ORDER BY sl.created_at, sl.id`,
    params: [actionId],
  };
}

// A3, EVD-031: photos of the web inspection hang on the unit, because the INSPECT action may not exist yet when the first photo is taken.
export function assetEvidenceQuery(assetId: string, step: string): Query {
  return { sql: 'SELECT id, kind, step, status, checklist_item, rental_line_id, asset_id, captured_at FROM evidence_item WHERE asset_id = ? AND step = ? ORDER BY captured_at, id', params: [assetId, step] };
}
