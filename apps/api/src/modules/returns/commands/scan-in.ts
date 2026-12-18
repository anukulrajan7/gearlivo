import { returnScanInSchema } from '@gearlivo/contracts';
import { normalizeSerial, ok, orgDateOf, returnTime, transitionAsset } from '@gearlivo/domain';
import type { AssetState } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import type { CommandContext } from '../../../pipeline/define-command.ts';
import { appendActionEvent, checkClientTime, completeReturn, isUniqueViolation, lockActionInScope } from '../../actions/index.ts';
import { recordDiscrepancy } from '../../discrepancy/index.ts';
import { loadActionLine } from '../../handover/shared.ts';
import { enqueueNotice } from '../../notices/index.ts';
import { lockRental } from '../../rentals/index.ts';
import { fail, loadReturn, orgTimezone, returnSummary } from '../shared.ts';
import type { z } from 'zod';

type Input = z.output<typeof returnScanInSchema>;

// GP-043 for a return: the same actor scanning the same unit again is a retry and answers with the original result (GP-OQ-09: no discrepancy). Another actor on a returned line is a
// disagreement about a custody fact: INVALID_TRANSITION, and onRejected writes the custody_fact_rejected discrepancy (CMD-022).
const differentFacts = 'This line is already returned with different facts';

async function answerForReturnedLine(context: CommandContext<Input>, lineId: string) {
  const earlier = await loadReturn(context.tx, context.actor.orgId, lineId);
  if (!earlier) return undefined;
  if (earlier.actor_id !== context.actor.userId) return fail('INVALID_TRANSITION', differentFacts);
  return ok(returnSummary(earlier, lineId, true));
}

// GP-022, GP-024, GP-081, GP-OQ-25: one command per received laptop. In one transaction: one custody movement back to the stock location (CAT-018: out to inspection), the unit to
// inspection, the line returned with its returned_on (the org date of the return time), the reservation ended, the rental partially_returned or completed, and the COLLECT or RETURN
// completed when no line of it is still out (B21). Lock order is action, rental, line, unit, so two devices on one line queue on the action and the second sees the first one's rows.
export const returnScanIn = defineCommand({
  type: 'return.scanIn',
  permission: 'return.scanIn',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: returnScanInSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const orgId = actor.orgId;
    const found = await lockActionInScope(context, 'action.start', input.action_id);
    if (!found.ok) return found;
    const action = found.value;
    if (action.type !== 'COLLECT' && action.type !== 'RETURN') return fail('VALIDATION_FAILED', 'Invalid fields: action_id (not a COLLECT or RETURN)');
    const badTime = checkClientTime(context, 'occurred_at', input.occurred_at);
    if (badTime) return badTime;

    const line = await loadActionLine(tx, orgId, action.id, input.rental_line_id);
    if (!line) return fail('VALIDATION_FAILED', 'Invalid fields: rental_line_id (not a line of this action)');
    const entered = normalizeSerial(input.serial);
    if (!entered.ok || entered.value.key !== line.serial_key) return fail('SERIAL_MISMATCH', `Expected ${line.business_id}`, { expected_business_id: line.business_id });

    const rental = await lockRental(tx, orgId, line.rental_id);
    if (!rental) return fail('NOT_FOUND', 'rental');
    const locked = await tx.query<{ status: string }>('SELECT status FROM rental.rental_line WHERE org_id = $1 AND id = $2 FOR UPDATE', [orgId, line.id]);
    const lineStatus = locked.rows[0]?.status;
    if (lineStatus === 'returned') {
      const answered = await answerForReturnedLine(context, line.id);
      if (answered) return answered;
    }
    if (action.state !== 'executing') return fail('INVALID_TRANSITION', `A ${action.state} action takes no return`);
    if (lineStatus !== 'out') return fail('INVALID_TRANSITION', `A ${lineStatus ?? 'missing'} line cannot be returned`);
    if (rental.status !== 'active' && rental.status !== 'partially_returned') return fail('INVALID_TRANSITION', `A ${rental.status} rental takes no return`);

    const unit = await tx.query<{ state: AssetState }>('SELECT state FROM catalog.asset_unit WHERE org_id = $1 AND id = $2 FOR UPDATE', [orgId, line.asset_id]);
    const unitState = unit.rows[0]?.state;
    if (!unitState) return fail('NOT_FOUND', 'asset');
    if (unitState !== 'out') return fail('INVALID_TRANSITION', `A unit in ${unitState} is not received as a return; a lost unit is marked found first (CAT-024)`);
    const move = transitionAsset(unitState, 'inspection');
    if (!move.ok) return fail('INVALID_TRANSITION', `${unitState} to inspection`);

    const committedAt = context.clock.now();
    const returnedAt = returnTime(input.occurred_at === undefined ? undefined : new Date(input.occurred_at), committedAt);
    const returnedOn = orgDateOf(returnedAt, await orgTimezone(tx, orgId));

    const custody = await tx.query<{ to_custody_type: string; to_custody_ref: string | null }>(
      'SELECT to_custody_type, to_custody_ref FROM catalog.movement WHERE org_id = $1 AND asset_id = $2 ORDER BY seq DESC LIMIT 1',
      [orgId, line.asset_id],
    );
    const from = custody.rows[0] ?? { to_custody_type: 'recipient', to_custody_ref: line.recipient_id };
    await tx.query('SAVEPOINT return_scan_in');
    try {
      const movement = await tx.query<{ id: string }>(
        `INSERT INTO catalog.movement (org_id, asset_id, from_custody_type, from_custody_ref, to_custody_type, to_custody_ref, method, actor_id, command_id, occurred_at, client_created_at)
         VALUES ($1, $2, $3, $4, 'stock_location', NULL, $5, $6, $7, $8, $9) RETURNING id`,
        [orgId, line.asset_id, from.to_custody_type, from.to_custody_ref, input.method, actor.userId, context.commandId, returnedAt, input.occurred_at ?? null],
      );
      await tx.query(
        `INSERT INTO rental.return_scan (org_id, action_id, rental_id, rental_line_id, asset_id, movement_id, serial_entered, method, manual_reason, actor_id, command_id, client_created_at,
                                         returned_at, returned_on, committed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        [
          orgId,
          action.id,
          rental.id,
          line.id,
          line.asset_id,
          movement.rows[0]?.id ?? '',
          input.serial,
          input.method,
          input.manual_reason ?? null,
          actor.userId,
          context.commandId,
          input.occurred_at ?? null,
          returnedAt,
          returnedOn,
          committedAt,
        ],
      );
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      await tx.query('ROLLBACK TO SAVEPOINT return_scan_in');
      return (await answerForReturnedLine(context, line.id)) ?? fail('INVALID_TRANSITION', 'This line is already returned');
    }

    await tx.query(`UPDATE catalog.asset_unit SET state = 'inspection' WHERE org_id = $1 AND id = $2`, [orgId, line.asset_id]);
    await tx.query(`UPDATE rental.reservation SET status = 'ended' WHERE org_id = $1 AND rental_line_id = $2 AND status = 'active'`, [orgId, line.id]);
    await tx.query(`UPDATE rental.rental_line SET status = 'returned', returned_at = $3, returned_on = $4, updated_at = $5 WHERE org_id = $1 AND id = $2`, [orgId, line.id, returnedAt, returnedOn, committedAt]);
    const stillOpen = await tx.query<{ n: number }>(`SELECT count(*)::int AS n FROM rental.rental_line WHERE org_id = $1 AND rental_id = $2 AND status IN ('reserved', 'out')`, [orgId, rental.id]);
    if ((stillOpen.rows[0]?.n ?? 0) === 0) await tx.query(`UPDATE rental.rental SET status = 'completed' WHERE org_id = $1 AND id = $2`, [orgId, rental.id]);
    else if (rental.status === 'active') await tx.query(`UPDATE rental.rental SET status = 'partially_returned' WHERE org_id = $1 AND id = $2`, [orgId, rental.id]);

    const effect = { kind: 'return', rental_line_id: line.id };
    await appendActionEvent(context, {
      actionId: action.id,
      kind: 'effect_recorded',
      fromState: 'executing',
      toState: 'executing',
      effect,
      ...(input.occurred_at === undefined ? {} : { clientOccurredAt: input.occurred_at }),
    });
    const openOnAction = await tx.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM actions.smart_action_line sl JOIN rental.rental_line l ON l.org_id = sl.org_id AND l.id = sl.rental_line_id
        WHERE sl.org_id = $1 AND sl.action_id = $2 AND sl.removed_at IS NULL AND l.status NOT IN ('returned', 'released')`,
      [orgId, action.id],
    );
    if ((openOnAction.rows[0]?.n ?? 0) === 0) {
      const completed = await completeReturn({ tx, commandId: context.commandId, clock: context.clock, actor: { orgId, userId: actor.userId }, outbox: context.outbox, actorType: 'user' }, action, effect);
      if (!completed.ok) return completed;
    }
    await enqueueNotice(tx, context, { type: 'return_received', rentalId: rental.id, commandType: 'return.scanIn' });

    const done = await loadReturn(tx, orgId, line.id);
    return done ? ok(returnSummary(done, line.id, false)) : fail('INTERNAL');
  },
  onRejected: rejectionRecorder,
});

// CMD-022: the custody_fact_rejected discrepancy outlives the rolled-back command, so it is written here, in its own transaction, after the rejection.
async function rejectionRecorder(context: CommandContext<Input>, rejection: { code: string; detail?: string | undefined }): Promise<undefined> {
  if (rejection.code !== 'INVALID_TRANSITION' || rejection.detail !== differentFacts) return undefined;
  const { tx, actor, input } = context;
  const line = await loadActionLine(tx, actor.orgId, input.action_id, input.rental_line_id);
  if (!line) return undefined;
  await recordDiscrepancy(tx, actor.orgId, {
    kind: 'custody_fact_rejected',
    rentalId: line.rental_id,
    rentalLineId: line.id,
    assetId: line.asset_id,
    actionId: input.action_id,
    sourceCommandType: 'return.scanIn',
    actorId: actor.userId,
    commandId: context.commandId,
    clientCreatedAt: input.occurred_at,
  });
  return undefined;
}
