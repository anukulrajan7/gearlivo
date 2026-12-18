import { can, dueBucket, ok } from '@gearlivo/domain';
import type { ActionState, ActionType, DueBucket, Result } from '@gearlivo/domain';
import type { AuthenticatedActor } from '../../pipeline/authenticator.ts';
import type { Tx } from '../../pipeline/db.ts';
import type { DomainError } from '../../pipeline/define-command.ts';
import { fail, loadAction } from './shared.ts';

// Reads run outside the command pipeline, so this is the one place the read scope is decided: owner, operations and warehouse on role, a technician only on their own action.
function mayRead(actor: AuthenticatedActor, assigneeId: string | null): boolean {
  return can(actor.role, 'action.read', { satisfied: assigneeId !== null && assigneeId === actor.userId ? ['assigned'] : [] });
}

export interface TimelineEntry {
  id: string;
  seq: string;
  kind: string;
  actor_type: string;
  actor_id: string | null;
  from_state: ActionState | null;
  to_state: ActionState | null;
  occurred_at: Date;
  effect_ref: Record<string, unknown> | null;
  note: string | null;
}

export interface ActionDetail {
  id: string;
  type: ActionType;
  state: ActionState;
  rental_id: string | null;
  asset_id: string | null;
  assignee_id: string | null;
  due_at: Date | null;
  row_version: number;
  timeline: TimelineEntry[];
}

// SA-050, SA-051: a technician or warehouse user reads only an action assigned to them (FORBIDDEN otherwise); another organization's id is NOT_FOUND through RLS.
// The timeline is events only, ordered by the insert sequence (SA-042).
export async function readAction(tx: Tx, actor: AuthenticatedActor, actionId: string): Promise<Result<ActionDetail, DomainError>> {
  const action = await loadAction(tx, actor.orgId, actionId);
  if (!action) return fail('NOT_FOUND');
  if (!mayRead(actor, action.assignee_id)) return fail('FORBIDDEN');
  const events = await tx.query<TimelineEntry>(
    `SELECT e.id, e.seq::text AS seq, e.kind, e.actor_type, e.actor_id, e.from_state, e.to_state, e.occurred_at, e.effect_ref, n.body AS note
       FROM actions.action_event e LEFT JOIN actions.action_note n ON n.org_id = e.org_id AND n.event_id = e.id
      WHERE e.org_id = $1 AND e.action_id = $2 ORDER BY e.seq`,
    [actor.orgId, actionId],
  );
  return ok({
    id: action.id,
    type: action.type,
    state: action.state,
    rental_id: action.rental_id,
    asset_id: action.asset_id,
    assignee_id: action.assignee_id,
    due_at: action.due_at,
    row_version: action.row_version,
    timeline: events.rows,
  });
}

export interface MyActionItem {
  id: string;
  type: ActionType;
  state: ActionState;
  rental_id: string | null;
  asset_id: string | null;
  due_at: Date;
  blocked_reason: string | null;
  bucket: DueBucket;
}

export type MyActions = Record<DueBucket, MyActionItem[]>;

// "My jobs" (SA-047, SA-069): open actions assigned to the caller, grouped Overdue, Today, Later in the org timezone (SA-038).
// The SDK builds the same list from the local replica with the same domain dueBucket; this server form is the reference for it.
export async function listMyActions(tx: Tx, actor: AuthenticatedActor, now: Date, timeZone: string): Promise<MyActions> {
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const toOrgDate = (instant: Date) => formatter.format(instant);
  const { rows } = await tx.query<Omit<MyActionItem, 'bucket'>>(
    `SELECT id, type, state, rental_id, asset_id, due_at, blocked_reason FROM actions.smart_action
      WHERE org_id = $1 AND assignee_id = $2 AND state IN ('assigned', 'executing', 'blocked') ORDER BY due_at, id`,
    [actor.orgId, actor.userId],
  );
  const grouped: MyActions = { overdue: [], today: [], later: [] };
  for (const row of rows) {
    const bucket = dueBucket(row.due_at, now, toOrgDate);
    grouped[bucket].push({ ...row, bucket });
  }
  return grouped;
}
