import { handoverScanOutSchema } from '@gearlivo/contracts';
import { normalizeSerial, ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { checkClientTime } from '../../actions/index.ts';
import { activeScan, fail, loadActionLine, lockExecutingDeliver } from '../shared.ts';

// GP-010, GP-011, GP-044: records one unit checked against one line of an executing DELIVER. The server re-validates the serial against the line's reserved unit
// (SERIAL_MISMATCH rolls back, so a wrong unit leaves no row). A line that is already scanned answers with the scan it has, so a retry or a second device adds nothing.
export const handoverScanOut = defineCommand({
  type: 'handover.scanOut',
  permission: 'handover.scanOut',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: handoverScanOutSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const locked = await lockExecutingDeliver(context, input.action_id);
    if (!locked.ok) return locked;
    const badTime = checkClientTime(context, 'occurred_at', input.occurred_at);
    if (badTime) return badTime;

    const line = await loadActionLine(tx, actor.orgId, input.action_id, input.rental_line_id);
    if (!line) return fail('VALIDATION_FAILED', 'Invalid fields: rental_line_id (not a line of this action)');
    if (line.status !== 'reserved') return fail('INVALID_TRANSITION', `A ${line.status} line takes no scan`);

    const entered = normalizeSerial(input.serial);
    if (!entered.ok || entered.value.key !== line.serial_key) return fail('SERIAL_MISMATCH', `Expected ${line.business_id}`, { expected_business_id: line.business_id });

    const existing = await activeScan(tx, actor.orgId, line.id);
    if (existing) return ok({ scan_id: existing.id, rental_line_id: line.id, asset_id: line.asset_id, business_id: line.business_id, already_scanned: true });

    const inserted = await tx.query<{ id: string }>(
      `INSERT INTO rental.handover_scan (org_id, action_id, rental_line_id, asset_id, serial_entered, method, manual_reason, actor_id, command_id, client_created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [actor.orgId, input.action_id, line.id, line.asset_id, input.serial, input.method, input.manual_reason ?? null, actor.userId, context.commandId, input.occurred_at ?? null],
    );
    return ok({ scan_id: inserted.rows[0]?.id ?? '', rental_line_id: line.id, asset_id: line.asset_id, business_id: line.business_id, already_scanned: false });
  },
});
