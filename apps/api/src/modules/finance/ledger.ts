import { MAX_LEDGER_AMOUNT_PAISE, checkDepositReversal, err, ok, planReversal, rentDueOn, validateLedgerEntry } from '@gearlivo/domain';
import type { DepositEntry, LedgerActor, NewLedgerEntry, PostedEntry, RentLine, Result } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';
import type { DomainError } from '../../pipeline/define-command.ts';
import { fail } from './shared.ts';

// The posting primitives later tasks call inside their own transactions (RF-017, RF-018, RF-028, RF-033). They never open a transaction.

export interface PostingContext {
  orgId: string;
  actor: LedgerActor;
  commandId: string;
  now: Date;
}

export interface EntryMeta {
  source: string;
  idempotencyKey?: string;
}

export interface PostedRef {
  id: string;
  replayed: boolean;
}

/** Inserts one ledger entry. With an idempotency key, the same (source, key) in the organization returns the first entry and writes nothing (RF-033). */
export async function postLedgerEntry(tx: Tx, context: PostingContext, entry: NewLedgerEntry, meta: EntryMeta): Promise<Result<PostedRef, DomainError>> {
  const checked = validateLedgerEntry(entry);
  if (!checked.ok) return fail('VALIDATION_FAILED', `Ledger entry refused: ${checked.error.join(', ')}`);

  const key = meta.idempotencyKey ?? null;
  const values = [
    context.orgId,
    entry.type,
    entry.chargeKind ?? null,
    entry.amountPaise.toString(),
    entry.customerId,
    entry.rentalId ?? null,
    entry.rentalLineId ?? null,
    entry.chargeId ?? null,
    entry.effectiveFrom ?? null,
    entry.paymentMethod ?? null,
    entry.paymentReference ?? null,
    entry.reversesEntryId ?? null,
    entry.reasonCode ?? null,
    entry.actor.type,
    entry.actor.type === 'user' ? entry.actor.id : null,
    entry.commandId,
    context.now,
    meta.source,
    key,
    entry.receivedOn ?? null,
    entry.note ?? null,
    entry.duplicateOfEntryId ?? null,
  ];
  const insert = `INSERT INTO finance.ledger_entry
       (org_id, type, charge_kind, amount_paise, customer_id, rental_id, rental_line_id, charge_id, effective_from, payment_method, payment_reference,
        reverses_entry_id, reason_code, actor_type, actor_id, command_id, occurred_at, source, idempotency_key,
        received_on, note, duplicate_of_entry_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)`;
  if (key === null) {
    const { rows } = await tx.query<{ id: string }>(`${insert} RETURNING id`, values);
    const row = rows[0];
    return row ? ok({ id: row.id, replayed: false }) : fail('INTERNAL');
  }
  const inserted = await tx.query<{ id: string }>(`${insert} ON CONFLICT (org_id, source, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING id`, values);
  const created = inserted.rows[0];
  if (created) return ok({ id: created.id, replayed: false });
  const first = await tx.query<{ id: string }>('SELECT id FROM finance.ledger_entry WHERE org_id = $1 AND source = $2 AND idempotency_key = $3', [context.orgId, meta.source, key]);
  const existing = first.rows[0];
  return existing ? ok({ id: existing.id, replayed: true }) : fail('INTERNAL');
}

const depositTypes: ReadonlySet<string> = new Set(['deposit_held', 'deposit_adjusted', 'deposit_released']);

interface EntryRow {
  id: string;
  type: PostedEntry['type'];
  amount_paise: string;
  customer_id: string;
  rental_id: string | null;
  rental_line_id: string | null;
  charge_id: string | null;
}

/** RF-028: one full reversal row that names the entry it reverses. A second attempt answers ALREADY_REVERSED and writes nothing. */
export function reverseLedgerEntry(tx: Tx, context: PostingContext, entryId: string, reasonCode: string, note?: string): Promise<Result<PostedRef, DomainError>> {
  return reverseEntry(tx, context, entryId, reasonCode, { viaCharge: false, note });
}

async function reverseEntry(tx: Tx, context: PostingContext, entryId: string, reasonCode: string, options: { viaCharge: boolean; note?: string | undefined }): Promise<Result<PostedRef, DomainError>> {
  // Lock order everywhere is deposit lock first, then the reversal lock. A ledger row never changes, so type and rental can be read before any lock is held.
  const head = await tx.query<{ type: PostedEntry['type']; rental_id: string | null }>('SELECT type, rental_id FROM finance.ledger_entry WHERE org_id = $1 AND id = $2', [context.orgId, entryId]);
  const target = head.rows[0];
  if (target && depositTypes.has(target.type) && target.rental_id !== null) {
    await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`deposit:${context.orgId}:${target.rental_id}`]);
  }
  // The ledger grants no UPDATE, so FOR UPDATE is unavailable: concurrent reversals of one entry queue on an advisory lock instead.
  await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`ledger_reversal:${context.orgId}:${entryId}`]);
  const found = await tx.query<EntryRow>(
    `SELECT id, type, amount_paise::text, customer_id, rental_id, rental_line_id, charge_id FROM finance.ledger_entry WHERE org_id = $1 AND id = $2`,
    [context.orgId, entryId],
  );
  const row = found.rows[0];
  if (!row) return fail('NOT_FOUND');
  if (row.type === 'charge_posted' && !options.viaCharge) return fail('VALIDATION_FAILED', 'A posted charge is reversed with reverseCharge, which keeps the charge state in step with the ledger.');
  const prior = await tx.query<{ id: string }>('SELECT id FROM finance.ledger_entry WHERE org_id = $1 AND reverses_entry_id = $2', [context.orgId, entryId]);
  const original: PostedEntry = {
    id: row.id,
    type: row.type,
    amountPaise: BigInt(row.amount_paise),
    customerId: row.customer_id,
    ...(row.rental_id === null ? {} : { rentalId: row.rental_id }),
    ...(row.rental_line_id === null ? {} : { rentalLineId: row.rental_line_id }),
    ...(row.charge_id === null ? {} : { chargeId: row.charge_id }),
  };
  const plan = planReversal(original, prior.rows[0]?.id, reasonCode, context.actor, context.commandId);
  if (!plan.ok) {
    return plan.error.code === 'already_reversed' ? fail('ALREADY_REVERSED', `Already reversed by ${plan.error.reversedBy}.`) : fail('VALIDATION_FAILED', 'A reversal cannot be reversed.');
  }
  if (row.type === 'deposit_held' && row.rental_line_id !== null) {
    const line = await tx.query<{ id: string; type: DepositEntry['type']; amount_paise: string; reverses_entry_id: string | null }>(
      `SELECT id, type, amount_paise::text, reverses_entry_id FROM finance.ledger_entry
        WHERE org_id = $1 AND rental_line_id = $2 AND type IN ('deposit_held', 'deposit_released', 'deposit_adjusted', 'reversal') ORDER BY seq`,
      [context.orgId, row.rental_line_id],
    );
    const lineEntries: DepositEntry[] = line.rows.map((entry) => ({ id: entry.id, type: entry.type, amountPaise: BigInt(entry.amount_paise), reversesEntryId: entry.reverses_entry_id ?? undefined }));
    if (checkDepositReversal(lineEntries, entryId) !== undefined) return fail('VALIDATION_FAILED', 'hold already released or adjusted');
  }
  return postLedgerEntry(tx, context, { ...plan.value, ...(options.note === undefined ? {} : { note: options.note }) }, { source: 'manual' });
}

/** RF-028: reverses a posted charge in full and marks it reversed. Callers must have checked the charge is not on a tax invoice (RF-058, later). */
export async function reverseCharge(tx: Tx, context: PostingContext, chargeId: string, reasonCode: string, note?: string): Promise<Result<PostedRef, DomainError>> {
  const found = await tx.query<{ state: string }>('SELECT state FROM finance.charge WHERE org_id = $1 AND id = $2 FOR UPDATE', [context.orgId, chargeId]);
  const charge = found.rows[0];
  if (!charge) return fail('NOT_FOUND');
  if (charge.state === 'reversed') return fail('ALREADY_REVERSED');
  if (charge.state !== 'posted') return fail('INVALID_TRANSITION', `A ${charge.state} charge cannot be reversed.`);
  const posting = await tx.query<{ id: string }>(`SELECT id FROM finance.ledger_entry WHERE org_id = $1 AND charge_id = $2 AND type = 'charge_posted'`, [context.orgId, chargeId]);
  const entry = posting.rows[0];
  if (!entry) return fail('INTERNAL', 'A posted charge has no ledger entry.');
  const reversal = await reverseEntry(tx, context, entry.id, reasonCode, { viaCharge: true, note });
  if (!reversal.ok) return reversal;
  await tx.query(`UPDATE finance.charge SET state = 'reversed', updated_at = $3 WHERE org_id = $1 AND id = $2`, [context.orgId, chargeId, context.now]);
  return reversal;
}

export interface RentPosting {
  chargeId: string;
  entryId: string;
  lineId: string;
  rentalId: string;
  amountPaise: bigint;
}

export type RentPostingReason = 'rent_at_reserve' | 'scheduled_period';

interface LineRow {
  line_id: string;
  rental_id: string;
  customer_id: string;
  status: RentLine['status'];
  start_on: string;
  rate_paise: string | null;
  billable_periods: number | null;
  rate_basis: RentLine['rateBasis'];
}

export interface RentOptions {
  today: string;
  rentalId?: string;
  reason: RentPostingReason;
  limit?: number;
}

/**
 * RF-018, RF-056: posts rent for every daily or weekly line whose start date has been reached (org date), once per line.
 * Amount is the line snapshot (rate x periods), effective from the line's start date. Safe to call again: a line that already has a rent charge is skipped,
 * and the unique indexes on finance.charge and finance.ledger_entry hold even for two callers at the same moment (RF-019).
 * On `err` the caller must roll back its transaction: earlier lines of the same call may already be inserted.
 */
export async function postRentCharges(tx: Tx, context: PostingContext, options: RentOptions): Promise<Result<RentPosting[], DomainError>> {
  const { rows } = await tx.query<LineRow>(
    `SELECT l.id AS line_id, l.rental_id, r.customer_id, l.status, l.start_on::text, l.rate_paise::text, l.billable_periods, l.rate_basis
       FROM rental.rental_line l JOIN rental.rental r ON r.org_id = l.org_id AND r.id = l.rental_id
      WHERE l.org_id = $1
        AND l.rate_paise IS NOT NULL AND l.status <> 'released' AND l.start_on <= $2
        AND r.status IN ('reserved', 'active', 'partially_returned', 'completed')
        AND ($3::uuid IS NULL OR l.rental_id = $3)
        AND NOT EXISTS (SELECT 1 FROM finance.charge c WHERE c.org_id = l.org_id AND c.rental_line_id = l.id AND c.kind = 'rent' AND c.billing_period_id IS NULL)
      ORDER BY l.start_on, l.id
      LIMIT $4`,
    [context.orgId, options.today, options.rentalId ?? null, options.limit ?? 500],
  );
  const lines: RentLine[] = rows.map((row) => ({
    lineId: row.line_id,
    rentalId: row.rental_id,
    customerId: row.customer_id,
    status: row.status,
    startOn: row.start_on,
    ratePaise: row.rate_paise === null ? null : BigInt(row.rate_paise),
    billablePeriods: row.billable_periods,
    rateBasis: row.rate_basis,
  }));

  const posted: RentPosting[] = [];
  for (const due of rentDueOn(lines, options.today, new Set())) {
    if (due.amountPaise > MAX_LEDGER_AMOUNT_PAISE) return fail('VALIDATION_FAILED', `Rent for line ${due.lineId} is too large to post.`);
    const charge = await tx.query<{ id: string }>(
      `INSERT INTO finance.charge (org_id, rental_id, customer_id, rental_line_id, kind, amount_paise, effective_from, state, proposed_by, approver_type, decided_at, decision_reason, command_id)
       VALUES ($1, $2, $3, $4, 'rent', $5, $6, 'posted', $7, 'system', $8, $9, $10)
       ON CONFLICT (org_id, rental_line_id) WHERE kind = 'rent' AND billing_period_id IS NULL DO NOTHING
       RETURNING id`,
      [context.orgId, due.rentalId, due.customerId, due.lineId, due.amountPaise.toString(), due.effectiveFrom, context.actor.type === 'user' ? context.actor.id : null, context.now, options.reason, context.commandId],
    );
    const created = charge.rows[0];
    if (!created) continue;
    const entry = await postLedgerEntry(
      tx,
      context,
      {
        type: 'charge_posted',
        amountPaise: due.amountPaise,
        customerId: due.customerId,
        rentalId: due.rentalId,
        rentalLineId: due.lineId,
        chargeId: created.id,
        chargeKind: 'rent',
        effectiveFrom: due.effectiveFrom,
        actor: context.actor,
        commandId: context.commandId,
      },
      { source: 'rent', idempotencyKey: `rent:${due.lineId}` },
    );
    if (!entry.ok) return err(entry.error);
    posted.push({ chargeId: created.id, entryId: entry.value.id, lineId: due.lineId, rentalId: due.rentalId, amountPaise: due.amountPaise });
  }
  return ok(posted);
}

/** RF-018: before dispatch, a cancellation reverses every live rent charge of the rental in full, each linked to its original. */
export async function reverseRentCharges(tx: Tx, context: PostingContext, rentalId: string, reasonCode: string): Promise<Result<PostedRef[], DomainError>> {
  const live = await tx.query<{ id: string }>(`SELECT id FROM finance.charge WHERE org_id = $1 AND rental_id = $2 AND kind = 'rent' AND state = 'posted' ORDER BY created_at, id`, [context.orgId, rentalId]);
  const reversals: PostedRef[] = [];
  for (const { id } of live.rows) {
    const reversal = await reverseCharge(tx, context, id, reasonCode);
    if (!reversal.ok) return err(reversal.error);
    reversals.push(reversal.value);
  }
  return ok(reversals);
}
