import type { AnyCommand } from '../../pipeline/define-command.ts';
import { rentalCancel, rentalCancelApprove } from './commands/cancel.ts';
import { rentalCreateDraft } from './commands/create-draft.ts';
import { rentalReserve } from './commands/reserve.ts';

export { registerRentalCancellationRoute } from './cancellation-read.ts';
export { findAlternatives, lockRental } from './shared.ts';
export type { Alternative } from './shared.ts';

export function createRentalCommands(): AnyCommand[] {
  return [rentalCreateDraft, rentalReserve, rentalCancel, rentalCancelApprove];
}
