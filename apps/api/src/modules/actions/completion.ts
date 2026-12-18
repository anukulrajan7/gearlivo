import { ok, transitionAction } from '@gearlivo/domain';
import type { OutcomeCode, Result } from '@gearlivo/domain';
import type { BaseContext, DomainError } from '../../pipeline/define-command.ts';
import { appendActionEvent, fail, publishStateChanged } from './shared.ts';
import type { ActionRow, EventContext } from './shared.ts';

export type CompletionContext = EventContext & Pick<BaseContext, 'outbox'> & { actorType: 'user' | 'link' };

// SA-020, SA-063, B20 and B21: the owning command (handover.acknowledge, return.scanIn, inspection.record) calls this after its effect committed in the same transaction, so smart-actions
// writes the lifecycle row and nothing of custody, money or assets. The caller holds the action row lock and has checked the completion rule of the type (every line done, or the inspection recorded).
// The database refuses an outcome that does not belong to the type (smart_action_outcome_matches_type).
async function completeOwned(context: CompletionContext, action: ActionRow, outcome: OutcomeCode, effect: Record<string, unknown>): Promise<Result<{ row_version: number }, DomainError>> {
  const move = transitionAction({ type: action.type, from: action.state, to: 'completed' });
  if (!move.ok) return fail('INVALID_TRANSITION', `${action.state} to completed`);
  const updated = await context.tx.query<{ row_version: number }>(
    `UPDATE actions.smart_action SET state = 'completed', outcome_code = $3 WHERE org_id = $1 AND id = $2 RETURNING row_version`,
    [context.actor.orgId, action.id, outcome],
  );
  await appendActionEvent(context, {
    actionId: action.id,
    kind: 'completed',
    fromState: 'executing',
    toState: 'completed',
    actorType: context.actorType,
    effect: { outcome_code: outcome, effect },
  });
  await publishStateChanged(context, { id: action.id, type: action.type, assigneeId: action.assignee_id }, 'executing', 'completed');
  return ok({ row_version: updated.rows[0]?.row_version ?? action.row_version + 1 });
}

// B20 for a DELIVER: the last acknowledged line.
export function completeDeliver(context: CompletionContext, action: ActionRow, effect: Record<string, unknown>): Promise<Result<{ row_version: number }, DomainError>> {
  return completeOwned(context, action, 'delivered_acknowledged', effect);
}

// B21 for a COLLECT or RETURN: the last returned line (GP-024, SA-020).
export function completeReturn(context: CompletionContext, action: ActionRow, effect: Record<string, unknown>): Promise<Result<{ row_version: number }, DomainError>> {
  return completeOwned(context, action, 'returned', effect);
}

// B21 for an INSPECT: a recorded result, pass or fail (GP-026, GP-028).
export function completeInspect(context: CompletionContext, action: ActionRow, passed: boolean, effect: Record<string, unknown>): Promise<Result<{ row_version: number }, DomainError>> {
  return completeOwned(context, action, passed ? 'inspection_passed' : 'inspection_failed', effect);
}
