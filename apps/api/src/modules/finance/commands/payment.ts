import { paymentRecordSchema, paymentReverseSchema } from '@gearlivo/contracts';
import type { paymentWarnings } from '@gearlivo/contracts';
import { can, daysBetween, normalizePaymentReference, ok, overpaymentExcess } from '@gearlivo/domain';
import type { PaymentMethod } from '@gearlivo/domain';
import type { Tx } from '../../../pipeline/db.ts';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { loadTotals, lockCustomerBalance, toPaise } from '../balance.ts';
import type { MoneyTotals } from '../balance.ts';
import { shareRental } from '../charge-store.ts';
import { postLedgerEntry, reverseLedgerEntry } from '../ledger.ts';
import { fail, orgToday, postingContext, publish } from '../shared.ts';

const oldPaymentDays = 90;

const position = (totals: MoneyTotals) => ({ due_paise: toPaise(totals.duePaise), credit_paise: toPaise(totals.creditPaise) });

interface EarlierEntry {
  id: string;
  type: 'payment_recorded' | 'deposit_held';
  amount_paise: string;
  posted_on: string;
  customer_id: string;
  customer_name: string;
  rental_id: string | null;
}

/** RF-032: the newest unreversed payment or collected deposit with the same method and reference, whatever case or spacing it was typed in. */
async function earlierEntry(tx: Tx, orgId: string, method: PaymentMethod, reference: string): Promise<EarlierEntry | undefined> {
  const { rows } = await tx.query<EarlierEntry>(
    `SELECT e.id, e.type, e.amount_paise::text, e.posted_on::text, e.customer_id, c.legal_name AS customer_name, e.rental_id
       FROM finance.ledger_entry e JOIN customers.customer c ON c.org_id = e.org_id AND c.id = e.customer_id
      WHERE e.org_id = $1 AND e.payment_method = $2 AND upper(regexp_replace(e.payment_reference, '\\s', '', 'g')) = $3
        AND e.type IN ('payment_recorded', 'deposit_held')
        AND NOT EXISTS (SELECT 1 FROM finance.ledger_entry r WHERE r.org_id = e.org_id AND r.reverses_entry_id = e.id)
      ORDER BY e.seq DESC LIMIT 1`,
    [orgId, method, reference],
  );
  return rows[0];
}

// RF-030..035: money that arrived outside the app is written down once. Lock order: the named rental, customer balance, reference. The rental lock makes a
// running rental.cancel finish first, so the due is not read just before its rent is reversed. The second keeps the overpayment check
// true until commit; the third makes two people typing the same UTR at the same moment queue, so the second one sees the first (RF-032).
export const paymentRecord = defineCommand({
  type: 'payment.record',
  permission: 'payment.record',
  schemaVersion: 1,
  deferredScopes: ['rental_named'],
  schema: paymentRecordSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    if (!context.requireScope('payment.record', { assigneeId: null, satisfied: input.rental_id === undefined ? [] : ['rental_named'] })) return fail('FORBIDDEN', 'Name the rental this payment is for');
    const seesCustomer = can(actor.role, 'finance.read');

    let customerId = input.customer_id;
    if (input.rental_id !== undefined) {
      const owner = (await shareRental(tx, actor.orgId, input.rental_id))?.customer_id;
      if (owner === undefined) return fail('NOT_FOUND', 'rental');
      if (customerId !== undefined && customerId !== owner) return fail('VALIDATION_FAILED', 'The rental belongs to another customer');
      customerId = owner;
    } else if (customerId !== undefined) {
      const customer = await tx.query('SELECT 1 FROM customers.customer WHERE org_id = $1 AND id = $2', [actor.orgId, customerId]);
      if (customer.rows.length === 0) return fail('NOT_FOUND', 'customer');
    }
    if (customerId === undefined) return fail('VALIDATION_FAILED', 'Name the customer or the rental');

    const normalized = normalizePaymentReference(input.method, input.reference);
    if (!normalized.ok) return fail('VALIDATION_FAILED', `The reference was refused: ${normalized.error.code}`);
    const { reference, unusual } = normalized.value;
    const today = await orgToday(tx, actor.orgId, context.clock.now());
    const age = daysBetween(input.received_on, today);
    if (age < 0) return fail('VALIDATION_FAILED', 'The received date cannot be in the future');
    const warnings: (typeof paymentWarnings)[number][] = [...(unusual ? (['reference_format'] as const) : []), ...(age > oldPaymentDays ? (['received_long_ago'] as const) : [])];

    await lockCustomerBalance(tx, actor.orgId, customerId);
    let duplicateOf: string | undefined;
    if (reference !== undefined) {
      await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`payment_reference:${actor.orgId}:${input.method}:${reference}`]);
      const earlier = await earlierEntry(tx, actor.orgId, input.method, reference);
      if (earlier && input.acknowledge_duplicate !== true) {
        // RF-051: someone who sees rental amounts only learns that the reference is taken, not whose money it was.
        const visible = seesCustomer || (earlier.rental_id !== null && earlier.rental_id === input.rental_id);
        return fail('DUPLICATE_PAYMENT_REFERENCE', undefined, {
          earlier: {
            entry_id: earlier.id,
            type: earlier.type,
            posted_on: earlier.posted_on,
            ...(visible ? { amount_paise: Number(earlier.amount_paise), customer_id: earlier.customer_id, customer_name: earlier.customer_name, rental_id: earlier.rental_id } : {}),
          },
        });
      }
      duplicateOf = earlier?.id;
    }

    const scope = input.rental_id === undefined ? { customerId } : { rentalId: input.rental_id };
    const amount = BigInt(input.amount_paise);
    const before = await loadTotals(tx, actor.orgId, scope);
    const excess = overpaymentExcess(amount, before.netPaise);
    if (excess > 0n && input.acknowledge_overpayment !== true) return fail('OVERPAYMENT_NEEDS_CONFIRMATION', undefined, { excess_paise: toPaise(excess), due_paise: toPaise(before.duePaise) });

    const posted = await postLedgerEntry(
      tx,
      postingContext(context),
      {
        type: 'payment_recorded',
        amountPaise: amount,
        customerId,
        ...(input.rental_id === undefined ? {} : { rentalId: input.rental_id }),
        paymentMethod: input.method,
        ...(reference === undefined ? {} : { paymentReference: reference }),
        receivedOn: input.received_on,
        ...(input.note === undefined ? {} : { note: input.note }),
        ...(duplicateOf === undefined ? {} : { duplicateOfEntryId: duplicateOf }),
        actor: { type: 'user', id: actor.userId },
        commandId: context.commandId,
      },
      { source: 'manual', idempotencyKey: context.commandId },
    );
    if (!posted.ok) return posted;

    await publish(context, 'payment.recorded', posted.value.id, { payment_id: posted.value.id, customer_id: customerId, rental_id: input.rental_id ?? null });
    return ok({
      payment_id: posted.value.id,
      amount_paise: input.amount_paise,
      rental_id: input.rental_id ?? null,
      duplicate_of: duplicateOf ?? null,
      warnings,
      ...(input.rental_id === undefined ? {} : { rental_balance: position(await loadTotals(tx, actor.orgId, { rentalId: input.rental_id })) }),
      ...(seesCustomer ? { customer_balance: position(await loadTotals(tx, actor.orgId, { customerId })) } : {}),
    });
  },
});

// RF-036, RF-037: always the full amount. If the payment had become credit, that credit goes first and the rest is due again; the result shows both sides.
export const paymentReverse = defineCommand({
  type: 'payment.reverse',
  permission: 'payment.reverse',
  schemaVersion: 1,
  schema: paymentReverseSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const found = await tx.query<{ customer_id: string; rental_id: string | null }>(`SELECT customer_id, rental_id FROM finance.ledger_entry WHERE org_id = $1 AND id = $2 AND type = 'payment_recorded'`, [actor.orgId, input.payment_id]);
    const payment = found.rows[0];
    if (!payment) return fail('NOT_FOUND', 'payment');
    await lockCustomerBalance(tx, actor.orgId, payment.customer_id);
    const before = await loadTotals(tx, actor.orgId, { customerId: payment.customer_id });
    const reversal = await reverseLedgerEntry(tx, postingContext(context), input.payment_id, input.reason_code, input.note);
    if (!reversal.ok) return reversal;
    const after = await loadTotals(tx, actor.orgId, { customerId: payment.customer_id });
    await publish(context, 'payment.reversed', input.payment_id, { payment_id: input.payment_id, customer_id: payment.customer_id, rental_id: payment.rental_id });
    return ok({ payment_id: input.payment_id, reversal_id: reversal.value.id, before: position(before), after: position(after), credit_removed_paise: toPaise(before.creditPaise - after.creditPaise) });
  },
});
