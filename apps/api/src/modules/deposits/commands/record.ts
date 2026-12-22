import { depositRecordSchema } from '@gearlivo/contracts';
import { checkDepositCollect, ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { lockPaymentReference, postLedgerEntry } from '../../finance/index.ts';
import { depositSource, fail, lineBalance, loadLine, lockRentalDeposits, postingContext, publish } from '../shared.ts';

const collectableStatuses = ['reserved', 'active', 'partially_returned'];

// GP-029: a deposit is received against a rental that holds units. One `deposit_held` entry per line, the whole command in one transaction, so a refused line
// leaves nothing behind. The cap is the line's expected deposit: a repeat with a new command_id that would collect twice goes over it and is refused.
export const depositRecord = defineCommand({
  type: 'deposit.record',
  permission: 'deposit.record',
  schemaVersion: 1,
  schema: depositRecordSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const rental = await lockRentalDeposits(tx, actor.orgId, input.rental_id);
    if (!rental) return fail('NOT_FOUND', 'rental');
    if (!collectableStatuses.includes(rental.status)) return fail('INVALID_TRANSITION', `A ${rental.status} rental cannot take a deposit`);

    if (input.reference !== undefined) await lockPaymentReference(tx, actor.orgId, input.method, input.reference);
    const entries: { rental_line_id: string; ledger_entry_id: string; amount_paise: number; held_paise: number }[] = [];
    for (const allocation of input.allocations) {
      const line = await loadLine(tx, actor.orgId, allocation.rental_line_id);
      if (line?.rental_id !== rental.id) return fail('VALIDATION_FAILED', `Line ${allocation.rental_line_id} is not a line of this rental`);
      if (line.status === 'released') return fail('INVALID_TRANSITION', 'A released line cannot take a deposit');
      const amount = BigInt(allocation.amount_paise);
      const balance = await lineBalance(tx, actor.orgId, line.id);
      const expected = line.expected_deposit_paise === null ? null : BigInt(line.expected_deposit_paise);
      const refusal = checkDepositCollect(amount, balance.heldPaise, expected);
      if (refusal !== undefined) {
        return fail('VALIDATION_FAILED', refusal === 'exceeds_available' ? `Line ${line.id} would hold more than its expected deposit of ${String(expected ?? 0n)} paise` : `Amount refused: ${refusal}`);
      }
      const posted = await postLedgerEntry(
        tx,
        postingContext(context),
        {
          type: 'deposit_held',
          amountPaise: amount,
          customerId: rental.customer_id,
          rentalId: rental.id,
          rentalLineId: line.id,
          paymentMethod: input.method,
          ...(input.reference === undefined ? {} : { paymentReference: input.reference }),
          actor: { type: 'user', id: actor.userId },
          commandId: context.commandId,
        },
        { source: depositSource, idempotencyKey: `deposit_held:${context.commandId}:${line.id}` },
      );
      if (!posted.ok) return posted;
      entries.push({ rental_line_id: line.id, ledger_entry_id: posted.value.id, amount_paise: allocation.amount_paise, held_paise: Number(balance.heldPaise + amount) });
    }
    await publish(context, 'deposit.recorded', rental.id, { rental_id: rental.id, lines: entries.length });
    return ok({ rental_id: rental.id, entries });
  },
});
