import type { AnyCommand } from '../../pipeline/define-command.ts';
import { inspectionMarkReady } from './commands/mark-ready.ts';
import { inspectionRecord } from './commands/record.ts';

export function createInspectionCommands(): AnyCommand[] {
  return [inspectionRecord, inspectionMarkReady];
}
