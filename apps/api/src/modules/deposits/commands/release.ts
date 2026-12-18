import { depositReleaseSchema } from '@gearlivo/contracts';
import { checkDepositTake, ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { postLedgerEntry } from '../../finance/index.ts';
import { depositSource, fail, lineBalance, loadLine, lockRentalDeposits, openDiscrepancyCount, pendingAdjustedPaise, postingContext, publish } from '../shared.ts';

// GP-030, GP-032, GP-033, PRD section 5.2 #10: the refund, for a returned line or for a cancelled rental (a held deposit does not block a cancel, so it is refunded here). Serialised per rental by the advisory lock, so two parallel releases queue and the second sees what the first
// left. The balance is derived from the ledger, so a repeat with a new command_id after the line is paid out finds nothing left and posts nothing.
export const depositRelease = defineCommand({
  type: 'deposit.release',
  permission: 'deposit.release',
  schemaVersion: 1,
  schema: depositReleaseSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const found = await loadLine(tx, actor.orgId, input.rental_line_id);
    if (!found) return fail('NOT_FOUND', 'line');
    const rental = await lockRentalDeposits(tx, actor.orgId, found.rental_id);
    if (!rental) return fail('NOT_FOUND', 'rental');
    // The first load only finds the rental to lock; the line is read again under the lock so a status change that committed while this command queued is seen.
    const line = await loadLine(tx, actor.orgId, input.rental_line_id);
    if (!line) return fail('NOT_FOUND', 'line');
    if (line.status !== 'returned' && rental.status !== 'cancelled') return fail('INVALID_TRANSITION', 'A deposit is released only after its line is returned or its rental is cancelled');
    const open = await openDiscrepancyCount(tx, actor.orgId, line.id);
    if (open > 0) return fail('INVALID_TRANSITION', 'A deposit is not released while the line has an open discrepancy');

    const balance = await lineBalance(tx, actor.orgId, line.id);
    const pending = await pendingAdjustedPaise(tx, actor.orgId, line.id);
    if (balance.remainingPaise === 0n && balance.releasedPaise > 0n) return fail('DEPOSIT_ALREADY_RELEASED', 'Nothing is left to release on this line');
    const available = balance.remainingPaise - pending;
    const amount = input.amount_paise === undefined ? available : BigInt(input.amount_paise);
    const refusal = checkDepositTake(amount, balance.remainingPaise, pending);
    if (refusal !== undefined) {
      return fail('VALIDATION_FAILED', refusal === 'exceeds_available' ? `Only ${String(available)} paise can be released on this line` : `Amount refused: ${refusal}`);
    }
    const posted = await postLedgerEntry(
      tx,
      postingContext(context),
      {
        type: 'deposit_released',
        amountPaise: amount,
        customerId: rental.customer_id,
        rentalId: rental.id,
        rentalLineId: line.id,
        paymentMethod: input.method,
        ...(input.reference === undefined ? {} : { paymentReference: input.reference }),
        actor: { type: 'user', id: actor.userId },
        commandId: context.commandId,
      },
      { source: depositSource, idempotencyKey: `deposit_released:${context.commandId}:${line.id}` },
    );
    if (!posted.ok) return posted;
    await publish(context, 'deposit.released', line.id, { rental_id: rental.id, rental_line_id: line.id });
    return ok({ rental_id: rental.id, rental_line_id: line.id, ledger_entry_id: posted.value.id, released_paise: Number(amount), remaining_paise: Number(balance.remainingPaise - amount) });
  },
});
