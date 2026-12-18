import { actionAssignSchema } from '@gearlivo/contracts';
import { ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { appendActionEvent, checkAssignment, fail, lockAction, publishStateChanged } from '../shared.ts';

// B10 approved -> assigned, B11 reassign in assigned, blocked or executing (SA-033, SA-036).
export const actionAssign = defineCommand({
  type: 'action.assign',
  permission: 'action.assign',
  schemaVersion: 1,
  schema: actionAssignSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const action = await lockAction(context, input.action_id);
    if (!action) return fail('NOT_FOUND');
    if (action.row_version !== input.expected_version) return fail('STALE_STATE');
    const reassign = action.state === 'assigned' || action.state === 'blocked' || action.state === 'executing';
    if (action.state !== 'approved' && !reassign) return fail('INVALID_TRANSITION', `${action.state} cannot be assigned`);

    const bad = await checkAssignment(context, action.type, input.assignee_id, input.due_at);
    if (bad) return bad;

    const to = reassign ? action.state : 'assigned';
    const updated = await tx.query<{ row_version: number }>(
      `UPDATE actions.smart_action SET state = $3, assignee_id = $4, due_at = $5 WHERE org_id = $1 AND id = $2 RETURNING row_version`,
      [actor.orgId, action.id, to, input.assignee_id, input.due_at],
    );
    await appendActionEvent(context, {
      actionId: action.id,
      kind: reassign ? 'reassigned' : 'assigned',
      fromState: action.state,
      toState: to,
      effect: { previous_assignee_id: action.assignee_id, assignee_id: input.assignee_id, due_at: input.due_at },
    });
    await publishStateChanged(context, { id: action.id, type: action.type, assigneeId: input.assignee_id }, action.state, to);
    return ok({ action_id: action.id, state: to, row_version: updated.rows[0]?.row_version ?? action.row_version + 1 });
  },
});
