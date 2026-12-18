import type { AnyCommand } from '../../pipeline/define-command.ts';
import { handoverAcknowledgeOnDevice } from './commands/acknowledge-on-device.ts';
import { handoverRecordAccessories, handoverWaive } from './commands/accessories.ts';
import { handoverRemoveScan } from './commands/remove-scan.ts';
import { handoverScanOut } from './commands/scan-out.ts';

export { handoverAcknowledgeLink } from './link-acknowledge.ts';

export function createHandoverCommands(): AnyCommand[] {
  return [handoverScanOut, handoverRemoveScan, handoverRecordAccessories, handoverWaive, handoverAcknowledgeOnDevice];
}
