import { err, nextLifecycleState, ok } from '@gearlivo/domain';
import type { LifecycleReason, OrgState, Result } from '@gearlivo/domain';
import type pg from 'pg';
import { withOrgTx } from '../../pipeline/db.ts';
import type { DomainError } from '../../pipeline/define-command.ts';
import { writeAudit } from './shared.ts';

export interface LifecycleTransitionRequest {
  orgId: string;
  reason: LifecycleReason;
  requestedBy: 'SUB' | 'LGL' | 'system';
  requestId: string;
}

export interface LifecycleChange {
  oldState: OrgState | null;
  newState: OrgState;
}

const systemActor = '00000000-0000-0000-0000-000000000000';

// WSP-039: the only writer of lifecycle_state. It is a function for SUB and LGL, not a command: no user can call it.
export async function transitionOrgLifecycle(pool: pg.Pool, request: LifecycleTransitionRequest): Promise<Result<LifecycleChange, DomainError>> {
  return withOrgTx(pool, { orgId: request.orgId, userId: systemActor }, async (tx) => {
    const found = await tx.query<{ lifecycle_state: OrgState | null }>('SELECT lifecycle_state FROM identity.organization FOR UPDATE');
    const row = found.rows[0];
    if (!row) return err({ code: 'NOT_FOUND' });
    const from = row.lifecycle_state ?? undefined;
    const before = await tx.query<{ old_state: OrgState | null }>(`SELECT old_state FROM identity.org_lifecycle_event WHERE new_state = 'closed' ORDER BY occurred_at DESC LIMIT 1`);
    const next = nextLifecycleState({ from, reason: request.reason, stateBeforeClose: before.rows[0]?.old_state ?? undefined });
    if (!next.ok) return err({ code: 'INVALID_TRANSITION', detail: `${from ?? 'none'} cannot take ${request.reason}` });
    await tx.query('UPDATE identity.organization SET lifecycle_state = $1', [next.value]);
    await tx.query('INSERT INTO identity.org_lifecycle_event (org_id, old_state, new_state, reason_code, requested_by) VALUES ($1, $2, $3, $4, $5)', [
      request.orgId,
      from ?? null,
      next.value,
      request.reason,
      request.requestedBy,
    ]);
    await writeAudit(tx, { actorId: systemActor, orgId: request.orgId, requestId: request.requestId }, 'org.lifecycle.changed', 'org.lifecycle.transition', {
      oldState: from ?? null,
      newState: next.value,
      reason: request.reason,
      requestedBy: request.requestedBy,
    });
    return ok({ oldState: from ?? null, newState: next.value });
  });
}
