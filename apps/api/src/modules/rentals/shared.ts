import type { ErrorCode } from '@gearlivo/contracts';
import { err, ok } from '@gearlivo/domain';
import type { AssetState, Err, RateBasis, RentalStatus, Result } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';
import type { BaseContext, DomainError } from '../../pipeline/define-command.ts';
import { assertRecipientLinkable } from '../customers/index.ts';
import { orgToday, postRentCharges, reverseRentCharges } from '../finance/index.ts';
import type { PostingContext } from '../finance/index.ts';

export function fail(code: ErrorCode, detail?: string, extensions?: Record<string, unknown>): Err<DomainError> {
  return err({ code, ...(detail === undefined ? {} : { detail }), ...(extensions === undefined ? {} : { extensions }) });
}

export interface RentalRow {
  id: string;
  customer_id: string;
  status: RentalStatus;
  rate_basis: RateBasis;
  start_on: string;
  end_on: string;
  preview_hash: string | null;
  total_paise: string | null;
  expected_deposit_paise: string | null;
  row_version: number;
}

const rentalColumns = `id, customer_id, status, rate_basis, start_on::text, end_on::text, preview_hash, total_paise::text, expected_deposit_paise::text, row_version`;

// FOR UPDATE: reserve, cancel and approve of one rental queue here, so each sees the status the one before it left.
export async function lockRental(tx: Tx, orgId: string, rentalId: string): Promise<RentalRow | undefined> {
  const { rows } = await tx.query<RentalRow>(`SELECT ${rentalColumns} FROM rental.rental WHERE org_id = $1 AND id = $2 FOR UPDATE`, [orgId, rentalId]);
  return rows[0];
}

export interface LineRow {
  id: string;
  asset_id: string;
  recipient_id: string;
  status: string;
  model_id: string;
  business_id: string;
  asset_state: AssetState;
}

// GP-006, CAT-021: share-locks the rental's units in id order (the order of the advisory locks) before their state is read. asset.retire takes the row FOR UPDATE, so
// a retire and a reserve of one unit queue here and the second one sees what the first committed.
export async function lockUnitsShared(tx: Tx, orgId: string, rentalId: string): Promise<void> {
  await tx.query(
    `SELECT u.id FROM catalog.asset_unit u
      WHERE u.org_id = $1 AND u.id IN (SELECT l.asset_id FROM rental.rental_line l WHERE l.org_id = $1 AND l.rental_id = $2)
      ORDER BY u.id FOR SHARE OF u`,
    [orgId, rentalId],
  );
}

export async function loadLines(tx: Tx, orgId: string, rentalId: string): Promise<LineRow[]> {
  const { rows } = await tx.query<LineRow>(
    `SELECT l.id, l.asset_id, l.recipient_id, l.status, u.model_id, u.business_id, u.state AS asset_state
       FROM rental.rental_line l JOIN catalog.asset_unit u ON u.org_id = l.org_id AND u.id = l.asset_id
      WHERE l.org_id = $1 AND l.rental_id = $2 ORDER BY l.line_no, l.id`,
    [orgId, rentalId],
  );
  return rows;
}

// GP-006: a unit can be booked while it is not retired, lost, in repair or in inspection (readiness not passed). An `out` unit may be booked for dates after its
// current rental, unless that rental is overdue (see findOverdueUnit); the exclusion constraint decides the overlap, never this check (ADR-0001 point 5).
const bookableStates: readonly AssetState[] = ['available', 'out'];

export function ineligibleReason(state: AssetState): string | undefined {
  return bookableStates.includes(state) ? undefined : state;
}

// An `out` unit whose live rental ended before the new start and is already past its end date, with no return recorded, cannot be promised again: nobody knows when it
// comes back. A future booking after a rental that is still on time stays allowed.
export async function findOverdueUnit(tx: Tx, orgId: string, assetIds: readonly string[], startOn: string, today: string): Promise<{ business_id: string; end_on: string } | undefined> {
  const { rows } = await tx.query<{ business_id: string; end_on: string }>(
    `SELECT u.business_id, max(r.end_on)::text AS end_on
       FROM rental.reservation r JOIN catalog.asset_unit u ON u.org_id = r.org_id AND u.id = r.asset_id
      WHERE r.org_id = $1 AND r.asset_id = ANY($2::uuid[]) AND r.status = 'active' AND u.state = 'out' AND r.end_on < $3::date AND r.end_on < $4::date
      GROUP BY u.business_id ORDER BY u.business_id LIMIT 1`,
    [orgId, assetIds, startOn, today],
  );
  return rows[0];
}

// CUR-010, CUR-011: each line names an active recipient of the rental's customer.
export async function checkRecipients(context: Pick<BaseContext, 'tx' | 'actor' | 'clock'>, customerId: string, recipientIds: readonly string[]): Promise<Err<DomainError> | undefined> {
  for (const recipientId of new Set(recipientIds)) {
    const linkable = await assertRecipientLinkable(context, customerId, recipientId);
    if (!linkable.ok) return linkable;
  }
  return undefined;
}

export interface Alternative {
  asset_id: string;
  business_id: string;
}

// GP-005, CAT-019: up to 5 other units of the same model that are bookable now and free for the same dates. Same daterange expression as the constraint.
export async function findAlternatives(tx: Tx, orgId: string, input: { modelId: string; startOn: string; endOn: string; excludeAssetIds: readonly string[]; limit: number }): Promise<Alternative[]> {
  const { rows } = await tx.query<Alternative>(
    `SELECT u.id AS asset_id, u.business_id FROM catalog.asset_unit u
      WHERE u.org_id = $1 AND u.model_id = $2 AND u.state = ANY($6::text[]) AND NOT (u.id = ANY($5::uuid[]))
        AND NOT EXISTS (
          SELECT 1 FROM rental.reservation r
           WHERE r.org_id = u.org_id AND r.asset_id = u.id AND r.status IN ('held', 'active') AND daterange(r.start_on, r.end_on, '[]') && daterange($3::date, $4::date, '[]')
        )
      ORDER BY u.business_id LIMIT $7`,
    [orgId, input.modelId, input.startOn, input.endOn, input.excludeAssetIds, bookableStates, input.limit],
  );
  return rows;
}

export async function loadApprovalPoint(tx: Tx, orgId: string): Promise<{ enabled: boolean; thresholdPaise: bigint | null; version: number | null }> {
  const { rows } = await tx.query<{ version: number; points: { cancellationAfterReservation?: { enabled?: boolean; thresholdPaise?: number | null } } }>(
    'SELECT version, points FROM identity.approval_policy WHERE org_id = $1 ORDER BY version DESC LIMIT 1',
    [orgId],
  );
  const row = rows[0];
  const point = row?.points.cancellationAfterReservation;
  return { enabled: point?.enabled === true, thresholdPaise: point?.thresholdPaise == null ? null : BigInt(point.thresholdPaise), version: row?.version ?? null };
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

export interface Cancelled {
  rental_id: string;
  status: 'cancelled';
  released_reservations: number;
  reversed_charges: number;
}

// GP-007, RF-018: the one cancellation both rental.cancel and rental.cancel.approve run. Reservations are released (a status change, never a delete), the lines
// are released, any posted rent is reversed in full, and the rental moves to cancelled, all in the caller's transaction.
export async function executeCancellation(context: BaseContext, rental: RentalRow): Promise<Result<Cancelled, DomainError>> {
  const { tx, actor } = context;
  const dispatched = await tx.query<{ n: number }>(`SELECT count(*)::int AS n FROM rental.rental_line WHERE org_id = $1 AND rental_id = $2 AND (status IN ('out', 'returned') OR dispatched_at IS NOT NULL)`, [actor.orgId, rental.id]);
  if ((dispatched.rows[0]?.n ?? 0) > 0) return fail('INVALID_TRANSITION', 'A line has already been dispatched');
  if (rental.status !== 'draft' && rental.status !== 'reserved') return fail('INVALID_TRANSITION', `A ${rental.status} rental cannot be cancelled`);

  const released = await tx.query(`UPDATE rental.reservation SET status = 'released' WHERE org_id = $1 AND rental_id = $2 AND status = 'held'`, [actor.orgId, rental.id]);
  await tx.query(`UPDATE rental.rental_line SET status = 'released', updated_at = $3 WHERE org_id = $1 AND rental_id = $2`, [actor.orgId, rental.id, context.clock.now()]);
  const reversals = await reverseRentCharges(tx, postingContext(context), rental.id, 'rental_cancelled');
  if (!reversals.ok) return reversals;
  await tx.query(`UPDATE rental.rental SET status = 'cancelled', cancelled_at = $3, cancelled_by = $4 WHERE org_id = $1 AND id = $2`, [actor.orgId, rental.id, context.clock.now(), actor.userId]);
  await publish(context, 'rental.cancelled', rental.id, { rental_id: rental.id, from_status: rental.status });
  return ok({ rental_id: rental.id, status: 'cancelled', released_reservations: released.rowCount ?? 0, reversed_charges: reversals.value.length });
}

export { orgToday, postRentCharges };
