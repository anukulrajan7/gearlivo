import { actionStartSchema } from '@gearlivo/contracts';
import { isActionTypeEnabled, ok, transitionAction } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { appendActionEvent, checkClientTime, checkEligibility, fail, lockActionInScope, publishStateChanged } from '../shared.ts';

// B18 assigned -> executing (SA-039). The tap is the explicit start: no other command starts an action (SA-040).
export const actionStart = defineCommand({
  type: 'action.start',
  permission: 'action.start',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: actionStartSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const found = await lockActionInScope(context, 'action.start', input.action_id);
    if (!found.ok) return found;
    const action = found.value;
    const badTime = checkClientTime(context, 'occurred_at', input.occurred_at);
    if (badTime) return badTime;
    if (action.row_version !== input.expected_version) return fail('STALE_STATE');
    const move = transitionAction({ type: action.type, from: action.state, to: 'executing' });
    if (!move.ok) return fail('INVALID_TRANSITION', `${action.state} to executing`);

    // SA-041: the target must still be eligible when the start arrives, possibly hours after it was queued.
    if (isActionTypeEnabled(action.type)) {
      const eligible = await checkEligibility(tx, actor.orgId, action.type, { rentalId: action.rental_id, assetId: action.asset_id, lineIds: 'action', actionId: action.id });
      if (!eligible.ok) return eligible;
    }

    const updated = await tx.query<{ row_version: number }>(`UPDATE actions.smart_action SET state = 'executing' WHERE org_id = $1 AND id = $2 RETURNING row_version`, [actor.orgId, action.id]);
    await appendActionEvent(context, {
      actionId: action.id,
      kind: 'started',
      fromState: 'assigned',
      toState: 'executing',
      ...(input.occurred_at === undefined ? {} : { clientOccurredAt: input.occurred_at }),
    });
    await publishStateChanged(context, { id: action.id, type: action.type, assigneeId: action.assignee_id }, 'assigned', 'executing');
    return ok({ action_id: action.id, state: 'executing', row_version: updated.rows[0]?.row_version ?? action.row_version + 1 });
  },
});
