import { handoverRemoveScanSchema } from '@gearlivo/contracts';
import { ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { appendActionEvent, lockActionInScope } from '../../actions/index.ts';
import { fail, loadActionLine } from '../shared.ts';

// GP-078, GP-OQ-23: undoes a wrongly accepted scan by inserting a removal row (never an update or delete) and a scan_removed event. It is refused once the line is
// acknowledged, because custody moved with that acknowledgement. A repeat for a scan that already has its removal answers with that removal and adds nothing.
export const handoverRemoveScan = defineCommand({
  type: 'handover.removeScan',
  permission: 'handover.removeScan',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: handoverRemoveScanSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const found = await lockActionInScope(context, 'action.start', input.action_id);
    if (!found.ok) return found;
    const action = found.value;
    if (action.type !== 'DELIVER') return fail('VALIDATION_FAILED', 'Invalid fields: action_id (not a DELIVER)');

    const scan = await tx.query<{ id: string }>(`SELECT id FROM rental.handover_scan WHERE org_id = $1 AND id = $2 AND action_id = $3 AND rental_line_id = $4`, [
      actor.orgId,
      input.scan_id,
      action.id,
      input.rental_line_id,
    ]);
    if (!scan.rows[0]) return fail('VALIDATION_FAILED', 'Invalid fields: scan_id (not a scan of this line)');
    const removed = await tx.query<{ id: string }>('SELECT id FROM rental.handover_scan_removal WHERE org_id = $1 AND scan_id = $2', [actor.orgId, input.scan_id]);
    if (removed.rows[0]) return ok({ removal_id: removed.rows[0].id, scan_id: input.scan_id, rental_line_id: input.rental_line_id, already_removed: true });

    if (action.state !== 'executing') return fail('INVALID_TRANSITION', `A ${action.state} action takes no handover records`);
    const line = await loadActionLine(tx, actor.orgId, action.id, input.rental_line_id);
    if (!line) return fail('VALIDATION_FAILED', 'Invalid fields: rental_line_id (not a line of this action)');
    if (line.status !== 'reserved') return fail('INVALID_TRANSITION', `A ${line.status} line has handed over; return it instead`);

    const inserted = await tx.query<{ id: string }>(
      `INSERT INTO rental.handover_scan_removal (org_id, scan_id, action_id, rental_line_id, actor_id, command_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [actor.orgId, input.scan_id, action.id, line.id, actor.userId, context.commandId],
    );
    await appendActionEvent(context, { actionId: action.id, kind: 'scan_removed', fromState: 'executing', toState: 'executing', effect: { scan_id: input.scan_id, rental_line_id: line.id } });
    return ok({ removal_id: inserted.rows[0]?.id ?? '', scan_id: input.scan_id, rental_line_id: line.id, already_removed: false });
  },
});
