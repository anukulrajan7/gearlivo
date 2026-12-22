import type { EstimatedItem } from '@gearlivo/contracts';
import { balanceOf, lateEstimate } from '@gearlivo/domain';
import type { Balance, ChargeKind, PaymentMethod, RateBasis } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';

// Balances are derived from finance.ledger_entry on every read (RF-038); no table stores one. Estimates are derived apart and never enter a balance (RF-020).

/** JSON numbers carry paise exactly only below 2^53 (RF-010). A sum past it is a bug or an attack, never something to round. */
export function toPaise(value: bigint): number {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new Error('A paise total is outside the safe integer range');
  return number;
}

/** Appendix B, with `e` the entry and `o` the entry it reverses: the signed effect on the net. Deposit entries give 0. */
export const effectSql = `CASE
    WHEN e.type = 'charge_posted' THEN e.amount_paise
    WHEN e.type = 'payment_recorded' THEN -e.amount_paise
    WHEN e.type = 'reversal' AND o.type = 'charge_posted' THEN -e.amount_paise
    WHEN e.type = 'reversal' AND o.type = 'payment_recorded' THEN e.amount_paise
    ELSE 0 END`;
export const entryWithOriginalSql = `finance.ledger_entry e LEFT JOIN finance.ledger_entry o ON o.org_id = e.org_id AND o.id = e.reverses_entry_id`;

export type MoneyScope = { customerId: string } | { rentalId: string };

export interface MoneyTotals extends Balance {
  billedPaise: bigint;
  collectedPaise: bigint;
  depositHeldPaise: bigint;
  includesTax: boolean;
}

export async function loadTotals(tx: Tx, orgId: string, scope: MoneyScope): Promise<MoneyTotals> {
  const [column, id] = 'rentalId' in scope ? (['rental_id', scope.rentalId] as const) : (['customer_id', scope.customerId] as const);
  const { rows } = await tx.query<{ billed: string; paid: string; deposit: string; includes_tax: boolean }>(
    `SELECT coalesce(sum(x.effect) FILTER (WHERE x.kind = 'charge_posted'), 0)::text AS billed,
            coalesce(sum(x.effect) FILTER (WHERE x.kind = 'payment_recorded'), 0)::text AS paid,
            coalesce(sum(x.deposit), 0)::text AS deposit,
            coalesce(bool_or(x.is_tax), false) AS includes_tax
       FROM (
         SELECT coalesce(o.type, e.type) AS kind, ${effectSql} AS effect, coalesce(o.charge_kind, e.charge_kind) IS NOT DISTINCT FROM 'tax' AS is_tax,
                CASE coalesce(o.type, e.type) WHEN 'deposit_held' THEN 1 WHEN 'deposit_released' THEN -1 WHEN 'deposit_adjusted' THEN -1 ELSE 0 END
                  * CASE WHEN e.type = 'reversal' THEN -1 ELSE 1 END * e.amount_paise AS deposit
           FROM ${entryWithOriginalSql}
          WHERE e.org_id = $1 AND e.${column} = $2
       ) x`,
    [orgId, id],
  );
  const billedPaise = BigInt(rows[0]?.billed ?? '0');
  const paid = BigInt(rows[0]?.paid ?? '0');
  return { billedPaise, collectedPaise: -paid, depositHeldPaise: BigInt(rows[0]?.deposit ?? '0'), includesTax: rows[0]?.includes_tax === true, ...balanceOf(billedPaise + paid) };
}

export function sumsJson(totals: MoneyTotals) {
  return {
    billed_paise: toPaise(totals.billedPaise),
    collected_paise: toPaise(totals.collectedPaise),
    net_paise: toPaise(totals.netPaise),
    due_paise: toPaise(totals.duePaise),
    credit_paise: toPaise(totals.creditPaise),
    includes_tax: totals.includesTax,
  };
}

/** Everyone who changes a customer's payments queues here, so an overpayment check and a reversal's before/after figures see a settled balance (RF-035, RF-037). */
export async function lockCustomerBalance(tx: Tx, orgId: string, customerId: string): Promise<void> {
  await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`customer_balance:${orgId}:${customerId}`]);
}

export interface EstimatedRow {
  customerId: string;
  item: EstimatedItem;
}

/**
 * RF-013, RF-020, Appendix B: estimated = derived late estimates + proposed charges (not those of a cancelled rental, which can no longer be billed). A line whose late fee is already proposed or billed gives no second, derived
 * estimate, so one lateness is never counted twice. `customerIds` or `rentalId` narrows the read.
 */
export async function loadEstimates(tx: Tx, orgId: string, today: string, filter: { customerIds: readonly string[] } | { rentalId: string }): Promise<EstimatedRow[]> {
  const params = [orgId, 'customerIds' in filter ? filter.customerIds : null, 'rentalId' in filter ? filter.rentalId : null];
  const scope = (alias: string, rental: string): string => `${alias}.org_id = $1 AND ($2::uuid[] IS NULL OR ${alias}.customer_id = ANY($2)) AND ($3::uuid IS NULL OR ${rental} = $3)`;
  const lines = await tx.query<{ line_id: string; rental_id: string; customer_id: string; rate_basis: RateBasis; rate_paise: string; late_fee_bp: number; status: 'out' | 'returned'; end_on: string; returned_on: string | null }>(
    `SELECT l.id AS line_id, l.rental_id, r.customer_id, l.rate_basis, l.rate_paise::text, l.late_fee_bp, l.status, l.end_on::text, l.returned_on::text
       FROM rental.rental_line l JOIN rental.rental r ON r.org_id = l.org_id AND r.id = l.rental_id
      WHERE ${scope('r', 'r.id')}
        AND l.rate_paise IS NOT NULL AND l.rate_basis IS NOT NULL AND l.late_fee_bp > 0
        AND ((l.status = 'out' AND l.end_on < $4) OR (l.status = 'returned' AND l.returned_on > l.end_on))
        AND NOT EXISTS (SELECT 1 FROM finance.charge c WHERE c.org_id = l.org_id AND c.rental_line_id = l.id AND c.kind = 'late_fee' AND c.state IN ('proposed', 'posted'))
      ORDER BY l.end_on, l.id`,
    [...params, today],
  );
  const proposed = await tx.query<{ id: string; rental_id: string; customer_id: string; kind: ChargeKind; amount_paise: string }>(
    `SELECT c.id, c.rental_id, c.customer_id, c.kind, c.amount_paise::text FROM finance.charge c JOIN rental.rental r ON r.org_id = c.org_id AND r.id = c.rental_id
      WHERE ${scope('c', 'c.rental_id')} AND c.state = 'proposed' AND r.status <> 'cancelled' ORDER BY c.created_at, c.id`,
    params,
  );
  const late = lines.rows.map((row): EstimatedRow => {
    const estimate = lateEstimate({ status: row.status, rateBasis: row.rate_basis, ratePaise: BigInt(row.rate_paise), lateFeeBp: row.late_fee_bp, endOn: row.end_on, returnedOn: row.returned_on ?? undefined }, today);
    return { customerId: row.customer_id, item: { source: 'late_estimate', rental_id: row.rental_id, rental_line_id: row.line_id, late_periods: estimate.periods, amount_paise: toPaise(estimate.amountPaise) } };
  });
  const charges = proposed.rows.map((row): EstimatedRow => ({ customerId: row.customer_id, item: { source: 'proposed_charge', rental_id: row.rental_id, charge_id: row.id, kind: row.kind, amount_paise: Number(row.amount_paise) } }));
  return [...late, ...charges];
}

export function estimatedTotal(rows: readonly EstimatedRow[]): number {
  return rows.reduce((sum, row) => sum + row.item.amount_paise, 0);
}

/** RF-032: payments and deposits share one set of references, so both take this lock. Case and spacing are ignored, as in the duplicate check. */
export async function lockPaymentReference(tx: Tx, orgId: string, method: PaymentMethod, reference: string): Promise<void> {
  await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`payment_reference:${orgId}:${method}:${reference.replace(/\s/g, '').toUpperCase()}`]);
}
