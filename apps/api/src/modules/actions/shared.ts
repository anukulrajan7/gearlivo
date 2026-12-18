import type { ErrorCode } from '@gearlivo/contracts';
import { canExecuteType, err, evaluateEligibility, ok } from '@gearlivo/domain';
import type { ActionState, ActionType, AssetState, EnabledActionType, Err, PermissionKey, RentalLineStatus, RentalStatus, Result } from '@gearlivo/domain';
import type { AuthenticatedActor } from '../../pipeline/authenticator.ts';
import type { BaseContext, DomainError } from '../../pipeline/define-command.ts';
import type { Tx } from '../../pipeline/db.ts';

export function fail(code: ErrorCode, detail?: string): Err<DomainError> {
  return err(detail === undefined ? { code } : { code, detail });
}

export type EventKind =
  | 'auto_approved'
  | 'assigned'
  | 'reassigned'
  | 'started'
  | 'blocked'
  | 'unblocked'
  | 'completed'
  | 'cancelled'
  | 'effect_recorded'
  | 'scan_removed';

export interface ActionRow {
  id: string;
  type: ActionType;
  state: ActionState;
  rental_id: string | null;
  asset_id: string | null;
  assignee_id: string | null;
  due_at: Date | null;
  blocked_reason: string | null;
  resume_state: ActionState | null;
  proposed_by: string;
  row_version: number;
}

const actionColumns = `id, type, state, rental_id, asset_id, assignee_id, due_at, blocked_reason, resume_state, proposed_by, row_version`;

// FOR UPDATE: a second command on the same action waits here, then reads the new row_version and gets STALE_STATE (SA-006).
export async function lockActionRow(tx: Tx, orgId: string, actionId: string): Promise<ActionRow | undefined> {
  const { rows } = await tx.query<ActionRow>(`SELECT ${actionColumns} FROM actions.smart_action WHERE org_id = $1 AND id = $2 FOR UPDATE`, [orgId, actionId]);
  return rows[0];
}

export function lockAction(context: BaseContext, actionId: string): Promise<ActionRow | undefined> {
  return lockActionRow(context.tx, context.actor.orgId, actionId);
}

export async function loadAction(tx: Tx, orgId: string, actionId: string): Promise<ActionRow | undefined> {
  const { rows } = await tx.query<ActionRow>(`SELECT ${actionColumns} FROM actions.smart_action WHERE org_id = $1 AND id = $2`, [orgId, actionId]);
  return rows[0];
}

// SA-050: the real assigned-scope check, in the order unlocked read, scope, lock. A caller who is out of scope never reaches FOR UPDATE, so they cannot hold or wait on
// another person's row, and an action that is not theirs answers the same FORBIDDEN whatever its state. The scope is checked again on the locked row in case it was reassigned meanwhile.
export async function lockActionInScope(context: BaseContext, permission: PermissionKey, actionId: string): Promise<Result<ActionRow, DomainError>> {
  const unlocked = await loadAction(context.tx, context.actor.orgId, actionId);
  if (!unlocked) return fail('NOT_FOUND');
  if (!context.requireScope(permission, { assigneeId: unlocked.assignee_id })) return fail('FORBIDDEN');
  const locked = await lockAction(context, actionId);
  if (!locked) return fail('NOT_FOUND');
  if (!context.requireScope(permission, { assigneeId: locked.assignee_id })) return fail('FORBIDDEN');
  return ok(locked);
}

const maxClientClockSkewMs = 7 * 24 * 3_600_000;

// A device clock is evidence of when something happened, not a fact: one more than 7 days from the server clock is refused.
export function checkClientTime(context: BaseContext, field: string, instant: string | undefined): Err<DomainError> | undefined {
  if (instant === undefined) return undefined;
  if (Math.abs(Date.parse(instant) - context.clock.now().getTime()) > maxClientClockSkewMs) return fail('VALIDATION_FAILED', `Invalid fields: ${field} (more than 7 days from server time)`);
  return undefined;
}

export interface EventInput {
  actionId: string;
  kind: EventKind;
  fromState: ActionState | null;
  toState: ActionState;
  effect?: Record<string, unknown>;
  actorType?: 'user' | 'system' | 'link';
  clientOccurredAt?: string;
}

// What an event write and a state-change record need. A link grant has no session: its caller passes the link id as actor.userId and actorType 'link'.
export type EventContext = Pick<BaseContext, 'tx' | 'commandId' | 'clock'> & { actor: { orgId: string; userId: string } };

export async function appendActionEvent(context: EventContext, event: EventInput): Promise<string> {
  const actorType = event.actorType ?? 'user';
  const { rows } = await context.tx.query<{ id: string }>(
    `INSERT INTO actions.action_event (org_id, action_id, kind, actor_type, actor_id, from_state, to_state, command_id, effect_ref, occurred_at, client_occurred_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11) RETURNING id`,
    [
      context.actor.orgId,
      event.actionId,
      event.kind,
      actorType,
      actorType === 'system' ? null : context.actor.userId,
      event.fromState,
      event.toState,
      context.commandId,
      event.effect === undefined ? null : JSON.stringify(event.effect),
      context.clock.now(),
      event.clientOccurredAt ?? null,
    ],
  );
  return rows[0]?.id ?? '';
}

// SA-053: one action.state_changed record per transition. It sends nothing itself; notifications decides.
export async function publishStateChanged(
  context: Pick<BaseContext, 'outbox' | 'commandId'>,
  action: { id: string; type: ActionType; assigneeId: string | null },
  from: ActionState | null,
  to: ActionState,
): Promise<void> {
  await context.outbox.add({
    topic: 'action.state_changed',
    payload: { action_id: action.id, type: action.type, from_state: from, to_state: to, assignee_id: action.assigneeId },
    idempotencyKey: `${context.commandId}:${action.id}:${to}`,
  });
}

interface LineTargetRow {
  status: RentalLineStatus;
  asset_state: AssetState;
}

// SA-017: loads the facts the pure eligibility function needs. Used by propose and by start, so both decide the same way.
export async function checkEligibility(
  tx: Tx,
  orgId: string,
  type: EnabledActionType,
  target: { rentalId: string | null; assetId: string | null; lineIds: readonly string[] | 'action'; actionId?: string },
): Promise<Result<{ rentalStatus: RentalStatus | undefined }, DomainError>> {
  let rentalStatus: RentalStatus | undefined;
  let lines: LineTargetRow[] | undefined;
  let assetState: AssetState | undefined;

  if (target.rentalId !== null) {
    const rental = await tx.query<{ status: RentalStatus }>('SELECT status FROM rental.rental WHERE org_id = $1 AND id = $2', [orgId, target.rentalId]);
    if (!rental.rows[0]) return fail('NOT_FOUND', 'rental');
    rentalStatus = rental.rows[0].status;
    const lineQuery =
      target.lineIds === 'action'
        ? await tx.query<LineTargetRow>(
            `SELECT l.status, u.state AS asset_state FROM actions.smart_action_line sl
               JOIN rental.rental_line l ON l.org_id = sl.org_id AND l.id = sl.rental_line_id
               JOIN catalog.asset_unit u ON u.org_id = l.org_id AND u.id = l.asset_id
              WHERE sl.org_id = $1 AND sl.action_id = $2 AND sl.removed_at IS NULL`,
            [orgId, target.actionId],
          )
        : await tx.query<LineTargetRow>(
            `SELECT l.status, u.state AS asset_state FROM rental.rental_line l
               JOIN catalog.asset_unit u ON u.org_id = l.org_id AND u.id = l.asset_id
              WHERE l.org_id = $1 AND l.rental_id = $2 AND l.id = ANY($3::uuid[])`,
            [orgId, target.rentalId, target.lineIds],
          );
    lines = lineQuery.rows;
    if (target.lineIds !== 'action' && lines.length !== new Set(target.lineIds).size) return fail('NOT_FOUND', 'rental line');
  }
  if (type === 'INSPECT') {
    if (target.assetId === null) return fail('VALIDATION_FAILED', 'Invalid fields: asset_id');
    const asset = await tx.query<{ state: AssetState }>('SELECT state FROM catalog.asset_unit WHERE org_id = $1 AND id = $2', [orgId, target.assetId]);
    if (!asset.rows[0]) return fail('NOT_FOUND', 'asset');
    assetState = asset.rows[0].state;
  }

  const verdict = evaluateEligibility(type, { rentalStatus, lines: lines?.map((l) => ({ status: l.status, assetState: l.asset_state })), assetState });
  if (!verdict.ok) return fail('ACTION_TARGET_INELIGIBLE', verdict.error.reason);
  return ok({ rentalStatus });
}

export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const e = error as { code?: unknown; constraint?: unknown };
  return e.code === '23505' && (constraint === undefined || e.constraint === constraint);
}

// SA-034, SA-035: the assignee is an active member whose role can run the type, and the due time is in the future.
export async function checkAssignment(
  context: BaseContext,
  type: ActionType,
  assigneeId: string,
  dueAt: string,
): Promise<Err<DomainError> | undefined> {
  if (Date.parse(dueAt) <= context.clock.now().getTime()) return fail('VALIDATION_FAILED', 'Invalid fields: due_at (must be in the future)');
  const { rows } = await context.tx.query<{ role: AuthenticatedActor['role'] }>(
    `SELECT role FROM identity.member WHERE org_id = $1 AND user_id = $2 AND status = 'active'`,
    [context.actor.orgId, assigneeId],
  );
  const member = rows[0];
  if (!member || !canExecuteType(member.role, type)) return fail('ASSIGNEE_INELIGIBLE');
  return undefined;
}
