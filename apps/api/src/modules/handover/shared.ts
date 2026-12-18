import type { ErrorCode } from '@gearlivo/contracts';
import { err, ok } from '@gearlivo/domain';
import type { AssetState, Err, Result } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';
import type { BaseContext, DomainError, Outbox } from '../../pipeline/define-command.ts';
import { lockActionInScope } from '../actions/index.ts';
import type { ActionRow } from '../actions/index.ts';

export function fail(code: ErrorCode, detail?: string, extensions?: Record<string, unknown>): Err<DomainError> {
  return err({ code, ...(detail === undefined ? {} : { detail }), ...(extensions === undefined ? {} : { extensions }) });
}

export interface HandoverLine {
  id: string;
  rental_id: string;
  recipient_id: string;
  status: string;
  asset_id: string;
  serial_key: string;
  business_id: string;
  asset_state: AssetState;
  required_accessories: { name: string; quantity: number }[];
}

// GP-010: the line must belong to the action (an open smart_action_line).
export async function loadActionLine(tx: Tx, orgId: string, actionId: string, lineId: string): Promise<HandoverLine | undefined> {
  const { rows } = await tx.query<HandoverLine>(
    `SELECT l.id, l.rental_id, l.recipient_id, l.status, l.asset_id, u.serial_key, u.business_id, u.state AS asset_state, m.required_accessories
       FROM actions.smart_action_line sl
       JOIN rental.rental_line l ON l.org_id = sl.org_id AND l.id = sl.rental_line_id
       JOIN catalog.asset_unit u ON u.org_id = l.org_id AND u.id = l.asset_id
       JOIN catalog.model m ON m.org_id = u.org_id AND m.id = u.model_id
      WHERE sl.org_id = $1 AND sl.action_id = $2 AND sl.rental_line_id = $3 AND sl.removed_at IS NULL`,
    [orgId, actionId, lineId],
  );
  return rows[0];
}

export interface ActiveScan {
  id: string;
  asset_id: string;
  method: string;
  scanned_at: Date;
  client_created_at: Date | null;
  /** GP-080, CMD-022: the scan's device time, or the server time when the scan carried none. Later records are compared with this, in the device's own time. */
  effective_at: Date;
}

// GP-044, GP-078: a line is scanned while it has a scan that no removal closed. A re-scan of a scanned line adds nothing (see scan-out), so there is at most one.
export async function activeScan(tx: Tx, orgId: string, lineId: string): Promise<ActiveScan | undefined> {
  const { rows } = await tx.query<ActiveScan>(
    `SELECT s.id, s.asset_id, s.method, s.scanned_at, s.client_created_at, coalesce(s.client_created_at, s.scanned_at) AS effective_at FROM rental.handover_scan s
      WHERE s.org_id = $1 AND s.rental_line_id = $2
        AND NOT EXISTS (SELECT 1 FROM rental.handover_scan_removal r WHERE r.org_id = s.org_id AND r.scan_id = s.id)
      ORDER BY s.seq DESC LIMIT 1`,
    [orgId, lineId],
  );
  return rows[0];
}

// The one gate every staff handover command shares: the action is a DELIVER the actor may act on (a warehouse user only when it is assigned to them, GP-OQ-17;
// requireScope is called inside, SA-050) and it is executing.
// There is no handover.* assigned scope of its own: the gate borrows the action.start cell, which is assigned for a warehouse user (GP-OQ-17). Making the handover.* warehouse cells
// assigned in Appendix A would replace the borrow (GP-OQ-29).
export async function lockExecutingDeliver(context: BaseContext, actionId: string): Promise<Result<ActionRow, DomainError>> {
  const found = await lockActionInScope(context, 'action.start', actionId);
  if (!found.ok) return found;
  if (found.value.type !== 'DELIVER') return fail('VALIDATION_FAILED', 'Invalid fields: action_id (not a DELIVER)');
  if (found.value.state !== 'executing') return fail('INVALID_TRANSITION', `A ${found.value.state} action takes no handover records`);
  return ok(found.value);
}

// The outbox of a link grant: the link has no session, so its actor id is the link id (LNK-024).
export function linkOutbox(tx: Tx, orgId: string, linkId: string, commandId: string): Outbox {
  return {
    add: async (event, options) => {
      const conflict = options?.onConflict === 'ignore' ? ' ON CONFLICT (org_id, topic, idempotency_key) DO NOTHING' : '';
      const inserted = await tx.query(`INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, $2, $3, $4, $5::jsonb, $6)${conflict}`, [
        orgId,
        commandId,
        linkId,
        event.topic,
        JSON.stringify(event.payload),
        event.idempotencyKey,
      ]);
      return (inserted.rowCount ?? 0) > 0;
    },
  };
}
