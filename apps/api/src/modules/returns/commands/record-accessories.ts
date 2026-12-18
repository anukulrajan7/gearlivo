import { returnRecordAccessoriesSchema } from '@gearlivo/contracts';
import { ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { checkClientTime } from '../../actions/index.ts';
import { recordDiscrepancy } from '../../discrepancy/index.ts';
import { loadActionLine } from '../../handover/shared.ts';
import { fail, lockReturnAction } from '../shared.ts';

// GP-023, GP-072: the answers for the accessories of one returned line, "came back" or "missing". Each missing item becomes one accessory_missing discrepancy on the line and
// nothing else: no charge, no deposit change (GP-023). A name the unit's model does not require is refused. The same item reported missing again writes no second discrepancy.
// The line must already be returned: the scan comes first (GP-S08 step 1), so the discrepancy can name the unit.
export const returnRecordAccessories = defineCommand({
  type: 'return.recordAccessories',
  permission: 'return.recordAccessories',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: returnRecordAccessoriesSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    // The last scan completes the action (B21) before the accessory step of that laptop arrives, so a completed action still takes the answers.
    const locked = await lockReturnAction(context, input.action_id, ['executing', 'completed']);
    if (!locked.ok) return locked;
    const badTime = checkClientTime(context, 'occurred_at', input.occurred_at);
    if (badTime) return badTime;

    const line = await loadActionLine(tx, actor.orgId, input.action_id, input.rental_line_id);
    if (!line) return fail('VALIDATION_FAILED', 'Invalid fields: rental_line_id (not a line of this action)');
    if (line.status !== 'returned') return fail('INVALID_TRANSITION', 'Scan the unit in before recording its accessories');

    const required = line.required_accessories.map((item) => item.name);
    const named = input.items.map((item) => item.name);
    if (new Set(named).size !== named.length || named.some((name) => !required.includes(name))) return fail('VALIDATION_FAILED', 'Invalid fields: items (each item once, and only required accessories)');

    const missing = input.items.filter((item) => item.answer === 'missing').map((item) => item.name);
    let created = 0;
    for (const name of missing) {
      const written = await recordDiscrepancy(tx, actor.orgId, {
        kind: 'accessory_missing',
        rentalId: line.rental_id,
        rentalLineId: line.id,
        assetId: line.asset_id,
        actionId: input.action_id,
        itemName: name,
        sourceCommandType: 'return.recordAccessories',
        actorId: actor.userId,
        commandId: context.commandId,
        clientCreatedAt: input.occurred_at,
      });
      if (written) created += 1;
    }
    return ok({ rental_line_id: line.id, answered: input.items.length, missing, discrepancies_created: created });
  },
});
