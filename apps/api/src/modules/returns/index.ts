import type { AnyCommand } from '../../pipeline/define-command.ts';
import { returnRecordAccessories } from './commands/record-accessories.ts';
import { returnScanIn } from './commands/scan-in.ts';

export { registerDueReadRoute } from './due-read.ts';

export function createReturnCommands(): AnyCommand[] {
  return [returnScanIn, returnRecordAccessories];
}
