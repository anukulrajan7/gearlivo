import { actionCancelSchema } from '@gearlivo/contracts';
import { ok, transitionAction } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { appendActionEvent, fail, lockAction, publishStateChanged } from '../shared.ts';

// B8 and B9 (SA-010). From executing only while no effect was recorded on the timeline; completed and verified are never cancellable.
export const actionCancel = defineCommand({
  type: 'action.cancel',
  permission: 'action.cancel',
  schemaVersion: 1,
  schema: actionCancelSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const action = await lockAction(context, input.action_id);
    if (!action) return fail('NOT_FOUND');
    if (action.row_version !== input.expected_version) return fail('STALE_STATE');
    const move = transitionAction({ type: action.type, from: action.state, to: 'cancelled', resumeState: action.resume_state });
    if (!move.ok) return fail('INVALID_TRANSITION', `${action.state} to cancelled`);
    if (action.state === 'executing') {
      const effects = await tx.query<{ n: number }>(`SELECT count(*)::int AS n FROM actions.action_event WHERE org_id = $1 AND action_id = $2 AND kind = 'effect_recorded'`, [actor.orgId, action.id]);
      if ((effects.rows[0]?.n ?? 0) > 0) return fail('INVALID_TRANSITION', 'The action already has a committed effect');
    }

    const updated = await tx.query<{ row_version: number }>(
      `UPDATE actions.smart_action SET state = 'cancelled', cancel_reason = $3, blocked_reason = NULL, resume_state = NULL WHERE org_id = $1 AND id = $2 RETURNING row_version`,
      [actor.orgId, action.id, input.reason],
    );
    await appendActionEvent(context, { actionId: action.id, kind: 'cancelled', fromState: action.state, toState: 'cancelled', effect: { cancel_reason: input.reason } });
    await publishStateChanged(context, { id: action.id, type: action.type, assigneeId: action.assignee_id }, action.state, 'cancelled');
    return ok({ action_id: action.id, state: 'cancelled', row_version: updated.rows[0]?.row_version ?? action.row_version + 1 });
  },
});
