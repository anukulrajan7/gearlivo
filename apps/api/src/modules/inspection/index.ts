import type { AnyCommand } from '../../pipeline/define-command.ts';
import { inspectionRecord } from './commands/record.ts';

export function createInspectionCommands(): AnyCommand[] {
  return [inspectionRecord];
}
