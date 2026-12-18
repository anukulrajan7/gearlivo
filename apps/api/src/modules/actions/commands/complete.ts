import { actionCompleteSchema } from '@gearlivo/contracts';
import { isActionTypeEnabled } from '@gearlivo/domain';
import type { ActionType } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { fail, lockAction } from '../shared.ts';

const owningCommand: Partial<Record<ActionType, string>> = {
  DELIVER: 'its last acknowledgement',
  COLLECT: 'its last return.scanIn',
  RETURN: 'its last return.scanIn',
  INSPECT: 'inspection.record',
};

// SA-020, SA-063, SA-OQ-11: every enabled type now completes through the command that owns its effect (handover.acknowledge, return.scanIn, inspection.record), which writes
// the effect and the completion in one transaction. The interim completion path is closed for all four, so this command only answers: a missing action is NOT_FOUND, a stale
// version STALE_STATE, a disabled type ACTION_TYPE_DISABLED, and any other action VALIDATION_FAILED naming the owning command.
export const actionComplete = defineCommand({
  type: 'action.complete',
  permission: 'action.complete',
  schemaVersion: 1,
  schema: actionCompleteSchema,
  rules: async (context) => {
    const { input } = context;
    const action = await lockAction(context, input.action_id);
    if (!action) return fail('NOT_FOUND');
    if (action.row_version !== input.expected_version) return fail('STALE_STATE');
    if (!isActionTypeEnabled(action.type)) return fail('ACTION_TYPE_DISABLED');
    return fail('VALIDATION_FAILED', `Invalid fields: action_id (a ${action.type} completes through ${owningCommand[action.type] ?? 'its owning command'})`);
  },
});
