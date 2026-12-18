import type { ErrorCode } from '@gearlivo/contracts';
import { depositBalance, err } from '@gearlivo/domain';
import type { DepositBalance, DepositEntry, Err, LedgerEntryType, RentalStatus, ScopeRule } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';
import type { BaseContext, DomainError } from '../../pipeline/define-command.ts';
import type { PostingContext } from '../finance/index.ts';

export function fail(code: ErrorCode, detail?: string, extensions?: Record<string, unknown>): Err<DomainError> {
  return err({ code, ...(detail === undefined ? {} : { detail }), ...(extensions === undefined ? {} : { extensions }) });
}

// The ledger source of every deposit entry. With the key it forms the unique (org, source, idempotency_key) of RF-033.
export const depositSource = 'deposit';

export interface DepositRental {
  id: string;
  customer_id: string;
  status: RentalStatus;
}

// GP-032: every deposit command of one rental queues on this advisory lock, so released + adjusted can never pass held. FOR SHARE on the rental row also makes a
// concurrent cancel wait. The ledger grants no UPDATE, so FOR UPDATE on it is not possible; the advisory lock is the serialiser.
export async function lockRentalDeposits(tx: Tx, orgId: string, rentalId: string): Promise<DepositRental | undefined> {
  await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`deposit:${orgId}:${rentalId}`]);
  const { rows } = await tx.query<DepositRental>('SELECT id, customer_id, status FROM rental.rental WHERE org_id = $1 AND id = $2 FOR SHARE', [orgId, rentalId]);
  return rows[0];
}

export interface DepositLine {
  id: string;
  rental_id: string;
  status: string;
  expected_deposit_paise: string | null;
}

export async function loadLine(tx: Tx, orgId: string, lineId: string): Promise<DepositLine | undefined> {
  const { rows } = await tx.query<DepositLine>('SELECT id, rental_id, status, expected_deposit_paise::text FROM rental.rental_line WHERE org_id = $1 AND id = $2', [orgId, lineId]);
  return rows[0];
}

interface EntryRow {
  id: string;
  type: LedgerEntryType;
  amount_paise: string;
  reverses_entry_id: string | null;
}

// The balance is derived from the ledger every time (GP-029..033); there is no balance column to drift.
export async function lineBalance(tx: Tx, orgId: string, lineId: string): Promise<DepositBalance> {
  const { rows } = await tx.query<EntryRow>(
    `SELECT id, type, amount_paise::text, reverses_entry_id FROM finance.ledger_entry
      WHERE org_id = $1 AND rental_line_id = $2 AND type IN ('deposit_held', 'deposit_released', 'deposit_adjusted', 'reversal') ORDER BY seq`,
    [orgId, lineId],
  );
  const entries: DepositEntry[] = rows.map((row) => ({ id: row.id, type: row.type, amountPaise: BigInt(row.amount_paise), reversesEntryId: row.reverses_entry_id ?? undefined }));
  return depositBalance(entries);
}

// A pending adjustment already claims part of the balance, so a release or a second proposal cannot spend it (GP-032).
export async function pendingAdjustedPaise(tx: Tx, orgId: string, lineId: string): Promise<bigint> {
  const { rows } = await tx.query<{ total: string }>(
    `SELECT coalesce(sum(a.amount_paise), 0)::text AS total FROM finance.deposit_adjustment a
      WHERE a.org_id = $1 AND a.rental_line_id = $2
        AND NOT EXISTS (SELECT 1 FROM finance.deposit_adjustment_decision d WHERE d.org_id = a.org_id AND d.adjustment_id = a.id)`,
    [orgId, lineId],
  );
  return BigInt(rows[0]?.total ?? '0');
}

// GP-031: a deduction names a real discrepancy or inspection finding of this organization; the composite foreign keys of migration 0634 enforce the same at the database.
export async function discrepancyExists(tx: Tx, orgId: string, discrepancyId: string): Promise<boolean> {
  const { rows } = await tx.query('SELECT 1 FROM rental.discrepancy WHERE org_id = $1 AND id = $2', [orgId, discrepancyId]);
  return rows.length > 0;
}

export async function findingExists(tx: Tx, orgId: string, findingId: string): Promise<boolean> {
  const { rows } = await tx.query('SELECT 1 FROM rental.inspection_finding WHERE org_id = $1 AND id = $2', [orgId, findingId]);
  return rows.length > 0;
}

// GP-030: a discrepancy of the line is open until a rental.discrepancy_resolution row points at it.
export async function openDiscrepancyCount(tx: Tx, orgId: string, lineId: string): Promise<number> {
  const { rows } = await tx.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM rental.discrepancy d
      WHERE d.org_id = $1 AND d.rental_line_id = $2
        AND NOT EXISTS (SELECT 1 FROM rental.discrepancy_resolution x WHERE x.org_id = d.org_id AND x.discrepancy_id = d.id)`,
    [orgId, lineId],
  );
  return rows[0]?.n ?? 0;
}

export function postingContext(context: BaseContext): PostingContext {
  return { orgId: context.actor.orgId, actor: { type: 'user', id: context.actor.userId }, commandId: context.commandId, now: context.clock.now() };
}

export async function publish(context: BaseContext, topic: string, subjectId: string, payload: Record<string, unknown>): Promise<void> {
  await context.outbox.add({ topic, payload, idempotencyKey: `${context.commandId}:${subjectId}` });
}

export async function writeAudit(context: BaseContext, action: string, commandType: string, detail: Record<string, unknown>): Promise<void> {
  await context.tx.query(
    `INSERT INTO platform.audit_log (org_id, actor_id, action, command_id, command_type, request_id, detail, occurred_at) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
    [context.actor.orgId, context.actor.userId, action, context.commandId, commandType, context.commandId, JSON.stringify(detail), context.clock.now()],
  );
}

// Which scope the approver's cell holds (Appendix A): only the owner cell is satisfiable until the approval policy gains a per-point switch for operations.
export function approverScope(role: string): readonly ScopeRule[] {
  return role === 'owner' ? ['not_proposer_or_solo'] : [];
}

export interface AdjustmentRow {
  id: string;
  rental_id: string;
  rental_line_id: string;
  amount_paise: string;
  proposed_by: string;
  decided: boolean;
}

export async function loadAdjustment(tx: Tx, orgId: string, adjustmentId: string): Promise<AdjustmentRow | undefined> {
  const { rows } = await tx.query<AdjustmentRow>(
    `SELECT a.id, a.rental_id, a.rental_line_id, a.amount_paise::text, a.proposed_by,
            EXISTS (SELECT 1 FROM finance.deposit_adjustment_decision d WHERE d.org_id = a.org_id AND d.adjustment_id = a.id) AS decided
       FROM finance.deposit_adjustment a WHERE a.org_id = $1 AND a.id = $2`,
    [orgId, adjustmentId],
  );
  return rows[0];
}

export async function loadAdjustmentDecided(tx: Tx, orgId: string, adjustmentId: string): Promise<boolean> {
  const { rows } = await tx.query('SELECT 1 FROM finance.deposit_adjustment_decision WHERE org_id = $1 AND adjustment_id = $2', [orgId, adjustmentId]);
  return rows.length > 0;
}
