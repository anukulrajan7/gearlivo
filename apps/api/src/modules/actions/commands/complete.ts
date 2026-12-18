import { actionCompleteSchema } from '@gearlivo/contracts';
import type { ActionComplete } from '@gearlivo/contracts';
import { COMPLETION_EVIDENCE_STEP, isActionTypeEnabled, isOutcomeForType, ok, transitionAction } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import type { BaseContext } from '../../../pipeline/define-command.ts';
import { appendActionEvent, fail, lockAction, publishStateChanged } from '../shared.ts';
import type { ActionRow } from '../shared.ts';

const effectKindForType: Record<string, 'handover' | 'return' | 'inspection'> = {
  DELIVER: 'handover',
  COLLECT: 'return',
  RETURN: 'return',
  INSPECT: 'inspection',
};

// The assets the action is about: its own asset, or the assets of its open lines.
async function targetAssetIds(context: BaseContext, action: ActionRow): Promise<string[]> {
  if (action.asset_id !== null) return [action.asset_id];
  const { rows } = await context.tx.query<{ asset_id: string }>(
    `SELECT l.asset_id FROM actions.smart_action_line sl
       JOIN rental.rental_line l ON l.org_id = sl.org_id AND l.id = sl.rental_line_id
      WHERE sl.org_id = $1 AND sl.action_id = $2 AND sl.removed_at IS NULL`,
    [context.actor.orgId, action.id],
  );
  return rows.map((r) => r.asset_id);
}

// SA-013 interim: until the owning commands exist the effect is a custody movement (handover, return) or an asset event (inspection) of this org on one of the action's targets.
async function effectPointsAtTarget(context: BaseContext, action: ActionRow, effect: NonNullable<ActionComplete['effect']>): Promise<boolean> {
  if (effectKindForType[action.type] !== effect.kind) return false;
  const assets = await targetAssetIds(context, action);
  if (assets.length === 0) return false;
  const found =
    effect.kind === 'inspection'
      ? await context.tx.query(`SELECT 1 FROM catalog.asset_event WHERE org_id = $1 AND id = $2 AND subject_type = 'asset' AND subject_id = ANY($3::uuid[])`, [context.actor.orgId, effect.id, assets])
      : await context.tx.query(`SELECT 1 FROM catalog.movement WHERE org_id = $1 AND id = $2 AND asset_id = ANY($3::uuid[])`, [context.actor.orgId, effect.id, assets]);
  return (found.rowCount ?? 0) > 0;
}

// B20 executing -> completed with a typed outcome and the evidence the type mandates (SA-011, SA-013).
// INTERIM (SA-020, SA-063, SA-OQ-11): handover.acknowledge now completes a DELIVER itself, so this path refuses DELIVER. It stays for COLLECT, RETURN and INSPECT until return.scanIn and inspection.record land.
export const actionComplete = defineCommand({
  type: 'action.complete',
  permission: 'action.complete',
  schemaVersion: 1,
  schema: actionCompleteSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const action = await lockAction(context, input.action_id);
    if (!action) return fail('NOT_FOUND');
    if (action.row_version !== input.expected_version) return fail('STALE_STATE');
    if (!isActionTypeEnabled(action.type)) return fail('ACTION_TYPE_DISABLED');
    if (action.type === 'DELIVER') return fail('VALIDATION_FAILED', 'Invalid fields: action_id (a DELIVER completes through its last acknowledgement)');
    const move = transitionAction({ type: action.type, from: action.state, to: 'completed' });
    if (!move.ok) return fail('INVALID_TRANSITION', `${action.state} to completed`);
    if (!isOutcomeForType(action.type, input.outcome_code)) return fail('VALIDATION_FAILED', `Invalid fields: outcome_code (not an outcome of ${action.type})`);
    if (input.effect && !(await effectPointsAtTarget(context, action, input.effect))) return fail('EFFECT_REF_INVALID', input.effect.kind);

    const step = COMPLETION_EVIDENCE_STEP[action.type];
    const evidence = await tx.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM evidence.evidence_item WHERE org_id = $1 AND action_id = $2 AND step = $3 AND status = 'stored'`,
      [actor.orgId, action.id, step],
    );
    if ((evidence.rows[0]?.n ?? 0) < 1) return fail('EVIDENCE_MISSING', `Missing: ${step} evidence`);

    const updated = await tx.query<{ row_version: number }>(
      `UPDATE actions.smart_action SET state = 'completed', outcome_code = $3 WHERE org_id = $1 AND id = $2 RETURNING row_version`,
      [actor.orgId, action.id, input.outcome_code],
    );
    await appendActionEvent(context, {
      actionId: action.id,
      kind: 'completed',
      fromState: 'executing',
      toState: 'completed',
      effect: { outcome_code: input.outcome_code, ...(input.effect ? { effect: input.effect } : {}) },
    });
    await publishStateChanged(context, { id: action.id, type: action.type, assigneeId: action.assignee_id }, 'executing', 'completed');
    return ok({ action_id: action.id, state: 'completed', outcome_code: input.outcome_code, row_version: updated.rows[0]?.row_version ?? action.row_version + 1 });
  },
});
