import { actionBlockSchema, actionUnblockSchema } from '@gearlivo/contracts';
import { ok, transitionAction } from '@gearlivo/domain';
import type { ActionState } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { appendActionEvent, fail, lockAction, mayAct, publishStateChanged } from '../shared.ts';

// B12 (SA-008): approved, assigned and executing can block; the state it came from is remembered. awaiting_approval is not offered here (SA-009).
export const actionBlock = defineCommand({
  type: 'action.block',
  permission: 'action.block',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: actionBlockSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const action = await lockAction(context, input.action_id);
    if (!action) return fail('NOT_FOUND');
    if (!mayAct(actor, 'action.block', action.assignee_id)) return fail('FORBIDDEN');
    if (action.row_version !== input.expected_version) return fail('STALE_STATE');
    const move = transitionAction({ type: action.type, from: action.state, to: 'blocked' });
    if (!move.ok) return fail('INVALID_TRANSITION', `${action.state} to blocked`);

    const updated = await tx.query<{ row_version: number }>(
      `UPDATE actions.smart_action SET state = 'blocked', blocked_reason = $3, resume_state = $4 WHERE org_id = $1 AND id = $2 RETURNING row_version`,
      [actor.orgId, action.id, input.reason, action.state],
    );
    await appendActionEvent(context, { actionId: action.id, kind: 'blocked', fromState: action.state, toState: 'blocked', effect: { blocked_reason: input.reason, resume_state: action.state } });
    await publishStateChanged(context, { id: action.id, type: action.type, assigneeId: action.assignee_id }, action.state, 'blocked');
    return ok({ action_id: action.id, state: 'blocked', row_version: updated.rows[0]?.row_version ?? action.row_version + 1 });
  },
});

// B13: back to resume_state. A pending amendment (awaiting_approval) is left only by its approve or reject command (SA-009).
export const actionUnblock = defineCommand({
  type: 'action.unblock',
  permission: 'action.unblock',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: actionUnblockSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const action = await lockAction(context, input.action_id);
    if (!action) return fail('NOT_FOUND');
    if (!mayAct(actor, 'action.unblock', action.assignee_id)) return fail('FORBIDDEN');
    if (action.row_version !== input.expected_version) return fail('STALE_STATE');
    if (action.state !== 'blocked' || action.resume_state === null) return fail('INVALID_TRANSITION', `${action.state} is not blocked`);
    if (action.blocked_reason === 'awaiting_approval') return fail('INVALID_TRANSITION', 'An amendment awaiting approval is not unblocked');
    const target: ActionState = action.resume_state;
    const move = transitionAction({ type: action.type, from: 'blocked', to: target, resumeState: action.resume_state });
    if (!move.ok) return fail('INVALID_TRANSITION', `blocked to ${target}`);

    const updated = await tx.query<{ row_version: number }>(
      `UPDATE actions.smart_action SET state = $3, blocked_reason = NULL, resume_state = NULL WHERE org_id = $1 AND id = $2 RETURNING row_version`,
      [actor.orgId, action.id, target],
    );
    await appendActionEvent(context, { actionId: action.id, kind: 'unblocked', fromState: 'blocked', toState: target });
    await publishStateChanged(context, { id: action.id, type: action.type, assigneeId: action.assignee_id }, 'blocked', target);
    return ok({ action_id: action.id, state: target, row_version: updated.rows[0]?.row_version ?? action.row_version + 1 });
  },
});
