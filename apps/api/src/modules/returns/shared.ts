import { latePeriods, ok } from '@gearlivo/domain';
import type { ActionState, RateBasis, Result } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';
import type { BaseContext, DomainError } from '../../pipeline/define-command.ts';
import { lockActionInScope } from '../actions/index.ts';
import type { ActionRow } from '../actions/index.ts';
import { fail } from '../handover/shared.ts';

export { fail };

// The one gate the staff return records share: the action is a COLLECT or RETURN the actor may act on (a warehouse user only when it is assigned to them, GP-OQ-17; requireScope
// is called inside, SA-050) and it is in one of the allowed states. Like the handover commands, it borrows the action.start cell, which is assigned for a warehouse user, because there is
// no return.* assigned scope of its own (GP-OQ-29).
export async function lockReturnAction(context: BaseContext, actionId: string, allowed: readonly ActionState[]): Promise<Result<ActionRow, DomainError>> {
  const found = await lockActionInScope(context, 'action.start', actionId);
  if (!found.ok) return found;
  if (found.value.type !== 'COLLECT' && found.value.type !== 'RETURN') return fail('VALIDATION_FAILED', 'Invalid fields: action_id (not a COLLECT or RETURN)');
  if (!allowed.includes(found.value.state)) return fail('INVALID_TRANSITION', `A ${found.value.state} action takes no return records`);
  return ok(found.value);
}

export async function orgTimezone(tx: Tx, orgId: string): Promise<string> {
  const { rows } = await tx.query<{ timezone: string }>('SELECT timezone FROM identity.organization WHERE org_id = $1', [orgId]);
  return rows[0]?.timezone ?? 'UTC';
}

interface ReturnRow {
  id: string;
  action_id: string;
  rental_id: string;
  asset_id: string;
  movement_id: string;
  actor_id: string;
  returned_at: Date;
  returned_on: string;
  business_id: string;
  end_on: string;
  rate_basis: RateBasis;
  action_state: string;
  rental_status: string;
}

// The accepted return of one line, with the facts a result shows. A line has at most one (UNIQUE (org_id, rental_line_id)).
export async function loadReturn(tx: Tx, orgId: string, lineId: string): Promise<ReturnRow | undefined> {
  const { rows } = await tx.query<ReturnRow>(
    `SELECT s.id, s.action_id, s.rental_id, s.asset_id, s.movement_id, s.actor_id, s.returned_at, s.returned_on::text AS returned_on, u.business_id, l.end_on::text AS end_on,
            coalesce(l.rate_basis, r.rate_basis) AS rate_basis, a.state AS action_state, r.status AS rental_status
       FROM rental.return_scan s
       JOIN rental.rental_line l ON l.org_id = s.org_id AND l.id = s.rental_line_id
       JOIN rental.rental r ON r.org_id = s.org_id AND r.id = s.rental_id
       JOIN catalog.asset_unit u ON u.org_id = s.org_id AND u.id = s.asset_id
       JOIN actions.smart_action a ON a.org_id = s.org_id AND a.id = s.action_id
      WHERE s.org_id = $1 AND s.rental_line_id = $2`,
    [orgId, lineId],
  );
  return rows[0];
}

// GP-022, GP-081, GP-OQ-04: late periods are never stored. They are computed here, from the line's end date and its returned_on, so the result and the due list agree.
export function returnSummary(row: ReturnRow, lineId: string, alreadyReturned: boolean): Record<string, unknown> {
  return {
    return_scan_id: row.id,
    movement_id: row.movement_id,
    rental_line_id: lineId,
    rental_id: row.rental_id,
    asset_id: row.asset_id,
    business_id: row.business_id,
    action_id: row.action_id,
    returned_at: row.returned_at.toISOString(),
    returned_on: row.returned_on,
    late_periods: latePeriods(row.rate_basis, row.end_on, row.returned_on),
    action_state: row.action_state,
    rental_status: row.rental_status,
    already_returned: alreadyReturned,
  };
}
