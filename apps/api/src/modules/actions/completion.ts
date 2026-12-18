import { ok, transitionAction } from '@gearlivo/domain';
import type { Result } from '@gearlivo/domain';
import type { BaseContext, DomainError } from '../../pipeline/define-command.ts';
import { appendActionEvent, fail, publishStateChanged } from './shared.ts';
import type { ActionRow, EventContext } from './shared.ts';

export type CompletionContext = EventContext & Pick<BaseContext, 'outbox'> & { actorType: 'user' | 'link' };

// B20 for a DELIVER (SA-020, SA-063): the owning command (handover.acknowledge) calls this after its effect committed in the same transaction, so smart-actions
// writes the lifecycle row and nothing of custody, money or assets. The caller holds the action row lock and has checked every line is acknowledged or released.
export async function completeDeliver(context: CompletionContext, action: ActionRow, effect: Record<string, unknown>): Promise<Result<{ row_version: number }, DomainError>> {
  const move = transitionAction({ type: action.type, from: action.state, to: 'completed' });
  if (!move.ok) return fail('INVALID_TRANSITION', `${action.state} to completed`);
  const updated = await context.tx.query<{ row_version: number }>(
    `UPDATE actions.smart_action SET state = 'completed', outcome_code = 'delivered_acknowledged' WHERE org_id = $1 AND id = $2 RETURNING row_version`,
    [context.actor.orgId, action.id],
  );
  await appendActionEvent(context, {
    actionId: action.id,
    kind: 'completed',
    fromState: 'executing',
    toState: 'completed',
    actorType: context.actorType,
    effect: { outcome_code: 'delivered_acknowledged', effect },
  });
  await publishStateChanged(context, { id: action.id, type: action.type, assigneeId: action.assignee_id }, 'executing', 'completed');
  return ok({ row_version: updated.rows[0]?.row_version ?? action.row_version + 1 });
}
