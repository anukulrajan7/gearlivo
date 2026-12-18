import type { AnyCommand } from '../../pipeline/define-command.ts';
import { actionAddObservation } from './commands/add-observation.ts';
import { actionAssign } from './commands/assign.ts';
import { actionBlock, actionUnblock } from './commands/block.ts';
import { actionCancel } from './commands/cancel.ts';
import { actionComplete } from './commands/complete.ts';
import { actionPropose } from './commands/propose.ts';
import { actionStart } from './commands/start.ts';

export { listMyActions, readAction } from './reads.ts';
export { completeDeliver, completeInspect, completeReturn } from './completion.ts';
export type { CompletionContext } from './completion.ts';
export { appendActionEvent, checkClientTime, isUniqueViolation, lockActionInScope, lockActionRow } from './shared.ts';
export type { ActionRow, EventContext } from './shared.ts';
export type { ActionDetail, MyActions } from './reads.ts';

export function createActionCommands(): AnyCommand[] {
  return [actionPropose, actionAssign, actionStart, actionComplete, actionCancel, actionBlock, actionUnblock, actionAddObservation];
}
