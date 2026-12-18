import type { AnyCommand } from '../../pipeline/define-command.ts';
import { depositAdjustApprove, depositAdjustPropose, depositAdjustReject } from './commands/adjust.ts';
import { depositRecord } from './commands/record.ts';
import { depositRelease } from './commands/release.ts';

export { registerDepositReadRoutes } from './read.ts';

export function createDepositCommands(): AnyCommand[] {
  return [depositRecord, depositRelease, depositAdjustPropose, depositAdjustApprove, depositAdjustReject];
}
