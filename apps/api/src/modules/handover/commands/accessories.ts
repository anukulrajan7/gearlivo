import { handoverRecordAccessoriesSchema, handoverWaiveSchema } from '@gearlivo/contracts';
import { ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { checkClientTime } from '../../actions/index.ts';
import { activeScan, fail, loadActionLine, lockExecutingDeliver } from '../shared.ts';

// GP-012, GP-072: the answers for every required accessory of one scanned line, "packed" or "missing". Exactly the model's list, each item once: the client sends a
// line only when every item has an answer. Insert-only; the latest answer after the line's latest scan is the one that counts (GP-080).
export const handoverRecordAccessories = defineCommand({
  type: 'handover.recordAccessories',
  permission: 'handover.recordCondition',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: handoverRecordAccessoriesSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const locked = await lockExecutingDeliver(context, input.action_id);
    if (!locked.ok) return locked;
    const badTime = checkClientTime(context, 'occurred_at', input.occurred_at);
    if (badTime) return badTime;
    const line = await loadActionLine(tx, actor.orgId, input.action_id, input.rental_line_id);
    if (!line) return fail('VALIDATION_FAILED', 'Invalid fields: rental_line_id (not a line of this action)');
    if (line.status !== 'reserved') return fail('INVALID_TRANSITION', `A ${line.status} line takes no accessory record`);
    if (!(await activeScan(tx, actor.orgId, line.id))) return fail('INVALID_TRANSITION', 'Scan the unit before recording its accessories');

    const required = line.required_accessories.map((item) => item.name);
    const named = input.items.map((item) => item.name);
    if (new Set(named).size !== named.length || named.length !== required.length || !required.every((name) => named.includes(name))) {
      return fail('VALIDATION_FAILED', 'Invalid fields: items (must answer each required accessory once)');
    }
    for (const item of input.items) {
      await tx.query(`INSERT INTO rental.handover_accessory (org_id, action_id, rental_line_id, item_name, answer, actor_id, command_id, client_created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, [
        actor.orgId,
        input.action_id,
        line.id,
        item.name,
        item.answer,
        actor.userId,
        context.commandId,
        input.occurred_at ?? null,
      ]);
    }
    return ok({ rental_line_id: line.id, recorded: input.items.length, missing: input.items.filter((item) => item.answer === 'missing').map((item) => item.name) });
  },
});

// GP-012, GP-OQ-10: operations waive a required accessory with a reason, online only. The permission cell already refuses a warehouse user.
export const handoverWaive = defineCommand({
  type: 'handover.waive',
  permission: 'accessory.waiveAtDispatch',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: handoverWaiveSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const locked = await lockExecutingDeliver(context, input.action_id);
    if (!locked.ok) return locked;
    const line = await loadActionLine(tx, actor.orgId, input.action_id, input.rental_line_id);
    if (!line) return fail('VALIDATION_FAILED', 'Invalid fields: rental_line_id (not a line of this action)');
    if (line.status !== 'reserved') return fail('INVALID_TRANSITION', `A ${line.status} line takes no waiver`);
    if (!(await activeScan(tx, actor.orgId, line.id))) return fail('INVALID_TRANSITION', 'Scan the unit before waiving an accessory');
    if (!line.required_accessories.some((item) => item.name === input.item)) return fail('VALIDATION_FAILED', 'Invalid fields: item (not a required accessory of this unit)');
    const inserted = await tx.query<{ id: string }>(
      `INSERT INTO rental.handover_waiver (org_id, action_id, rental_line_id, item_name, reason, actor_id, command_id) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [actor.orgId, input.action_id, line.id, input.item, input.reason, actor.userId, context.commandId],
    );
    return ok({ waiver_id: inserted.rows[0]?.id ?? '', rental_line_id: line.id, item: input.item });
  },
});
