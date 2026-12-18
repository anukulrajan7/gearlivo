import { actionCompleteSchema } from '@gearlivo/contracts';
import { COMPLETION_EVIDENCE_STEP, isActionTypeEnabled, isOutcomeForType, ok, transitionAction } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { appendActionEvent, fail, lockAction, mayAct, publishStateChanged } from '../shared.ts';

// B20 executing -> completed with a typed outcome and the evidence the type mandates (SA-011, SA-013).
// In slice 2 this is the single completion path; the owning feature commands (handover, return, inspection) call the same rules later (SA-020).
export const actionComplete = defineCommand({
  type: 'action.complete',
  permission: 'action.complete',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: actionCompleteSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const action = await lockAction(context, input.action_id);
    if (!action) return fail('NOT_FOUND');
    if (!mayAct(actor, 'action.complete', action.assignee_id)) return fail('FORBIDDEN');
    if (action.row_version !== input.expected_version) return fail('STALE_STATE');
    if (!isActionTypeEnabled(action.type)) return fail('ACTION_TYPE_DISABLED');
    const move = transitionAction({ type: action.type, from: action.state, to: 'completed' });
    if (!move.ok) return fail('INVALID_TRANSITION', `${action.state} to completed`);
    if (!isOutcomeForType(action.type, input.outcome_code)) return fail('VALIDATION_FAILED', `Invalid fields: outcome_code (not an outcome of ${action.type})`);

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
