import { rentalReserveSchema } from '@gearlivo/contracts';
import { PLATFORM_TERMS_VERSION, ok, splitDepositPaise } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { computeRentalPreview } from '../../finance/index.ts';
import { enqueueNotice } from '../../notices/index.ts';
import { checkRecipients, fail, findAlternatives, findOverdueUnit, ineligibleReason, loadLines, lockRental, lockUnitsShared, orgToday, postRentCharges, postingContext, publish } from '../shared.ts';
import type { Alternative, LineRow } from '../shared.ts';
import type { Tx } from '../../../pipeline/db.ts';
import type { DomainError } from '../../../pipeline/define-command.ts';
import type { Err } from '@gearlivo/domain';

function isReservationConflict(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const e = error as { code?: unknown; constraint?: unknown };
  return e.code === '23P01' && e.constraint === 'reservation_no_overlap';
}

interface ConflictRow {
  line_id: string;
  asset_id: string;
  business_id: string;
  model_id: string;
  other_rental_id: string;
  other_start_on: string;
  other_end_on: string;
}

// GP-005, ADR-0001 point 3: after ROLLBACK TO SAVEPOINT the transaction is usable again, so the conflicts and the alternatives can be read in it.
async function conflictRejection(tx: Tx, orgId: string, rentalId: string, startOn: string, endOn: string, lines: readonly LineRow[]): Promise<Err<DomainError>> {
  const { rows } = await tx.query<ConflictRow>(
    `SELECT l.id AS line_id, l.asset_id, u.business_id, u.model_id, r.rental_id AS other_rental_id, r.start_on::text AS other_start_on, r.end_on::text AS other_end_on
       FROM rental.rental_line l
       JOIN catalog.asset_unit u ON u.org_id = l.org_id AND u.id = l.asset_id
       JOIN rental.reservation r ON r.org_id = l.org_id AND r.asset_id = l.asset_id AND r.rental_id <> l.rental_id AND r.status IN ('held', 'active')
        AND daterange(r.start_on, r.end_on, '[]') && daterange($3::date, $4::date, '[]')
      WHERE l.org_id = $1 AND l.rental_id = $2
      ORDER BY l.line_no, l.id`,
    [orgId, rentalId, startOn, endOn],
  );
  const excluded = lines.map((line) => line.asset_id);
  const perLine = 5;
  const pool = new Map<string, Alternative[]>();
  for (const modelId of new Set(rows.map((row) => row.model_id))) {
    const wanted = rows.filter((row) => row.model_id === modelId).length * perLine;
    pool.set(modelId, await findAlternatives(tx, orgId, { modelId, startOn, endOn, excludeAssetIds: excluded, limit: wanted }));
  }
  const conflicts = [];
  for (const row of rows) {
    const alternatives = (pool.get(row.model_id) ?? []).splice(0, perLine);
    conflicts.push({
      line_id: row.line_id,
      asset_id: row.asset_id,
      business_id: row.business_id,
      conflicting_rental_id: row.other_rental_id,
      conflicting_start_on: row.other_start_on,
      conflicting_end_on: row.other_end_on,
      alternatives,
    });
  }
  const names = conflicts.map((conflict) => conflict.business_id).join(', ');
  return fail('RESERVATION_CONFLICT', conflicts.length > 0 ? `No unit was reserved. Already reserved for these dates: ${names}.` : 'No unit was reserved. A unit was taken while you were reserving.', { conflicts });
}

// GP-004, GP-005, GP-056, GP-061, ADR-0001. Order: lock the rental, price again and compare the hash, check each unit, lock the units in id order, insert the
// reservations in id order inside a savepoint, store the snapshot, post only the rent already owed.
export const rentalReserve = defineCommand({
  type: 'rental.reserve',
  permission: 'rental.reserve',
  schemaVersion: 1,
  schema: rentalReserveSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const rental = await lockRental(tx, actor.orgId, input.rental_id);
    if (!rental) return fail('NOT_FOUND', 'rental');
    if (rental.status !== 'draft') return fail('INVALID_TRANSITION', `A ${rental.status} rental cannot be reserved`);

    await lockUnitsShared(tx, actor.orgId, rental.id);
    const lines = await loadLines(tx, actor.orgId, rental.id);
    if (lines.length === 0) return fail('VALIDATION_FAILED', 'A rental needs at least one line');
    for (const line of lines) {
      const reason = ineligibleReason(line.asset_state);
      if (reason !== undefined) return fail('VALIDATION_FAILED', `Unit ${line.business_id} is ${reason} and cannot be rented`);
    }
    const today = await orgToday(tx, actor.orgId, context.clock.now());
    const overdue = await findOverdueUnit(tx, actor.orgId, lines.map((line) => line.asset_id), rental.start_on, today);
    if (overdue) return fail('VALIDATION_FAILED', `Unit ${overdue.business_id} is still out, overdue since ${overdue.end_on}`);
    const recipients = await checkRecipients(context, rental.customer_id, lines.map((line) => line.recipient_id));
    if (recipients) return recipients;

    if (rental.rate_basis === 'monthly') return fail('VALIDATION_FAILED', 'Monthly rentals are not available yet');
    const preview = await computeRentalPreview(tx, actor.orgId, {
      startOn: rental.start_on,
      endOn: rental.end_on,
      rateBasis: rental.rate_basis,
      lines: lines.map((line) => ({ modelId: line.model_id })),
    });
    if (!preview.ok) return preview;
    const snapshot = preview.value;
    if (snapshot.preview_hash !== input.preview_hash) {
      const before = rental.total_paise === null ? 0 : Number(rental.total_paise);
      return fail('PRICE_CHANGED', 'The price changed since you built this draft. Nothing was reserved.', { preview: snapshot, delta_paise: snapshot.total_paise - before });
    }

    const sortedAssets = [...new Set(lines.map((line) => line.asset_id))].sort();
    for (const assetId of sortedAssets) {
      await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`reservation:${actor.orgId}:${assetId}`]);
    }

    const ordered = [...lines].sort((a, b) => (a.asset_id < b.asset_id ? -1 : a.asset_id > b.asset_id ? 1 : 0));
    const reservations: { line_id: string; reservation_id: string }[] = [];
    await tx.query('SAVEPOINT reserve_units');
    try {
      for (const line of ordered) {
        const inserted = await tx.query<{ id: string }>(
          `INSERT INTO rental.reservation (org_id, rental_id, rental_line_id, asset_id, start_on, end_on, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
          [actor.orgId, rental.id, line.id, line.asset_id, rental.start_on, rental.end_on, actor.userId],
        );
        reservations.push({ line_id: line.id, reservation_id: inserted.rows[0]?.id ?? '' });
      }
      await tx.query('RELEASE SAVEPOINT reserve_units');
    } catch (error) {
      if (!isReservationConflict(error)) throw error;
      await tx.query('ROLLBACK TO SAVEPOINT reserve_units');
      return conflictRejection(tx, actor.orgId, rental.id, rental.start_on, rental.end_on, lines);
    }

    // GP-OQ-03: one deposit amount entered by the operator is split equally across the lines, leftover paise to the first. Without one, each line keeps its policy deposit (RF-016).
    const override = input.deposit_total_paise === undefined ? undefined : splitDepositPaise(BigInt(input.deposit_total_paise), lines.length);
    for (const [index, line] of lines.entries()) {
      const item = snapshot.lines[index];
      if (!item) return fail('INTERNAL', 'The preview and the lines disagree');
      const deposit = override ? (override[index] ?? 0n).toString() : item.expected_deposit_paise === null ? null : String(item.expected_deposit_paise);
      await tx.query(
        `UPDATE rental.rental_line SET policy_id = $3, rate_basis = $4, rate_paise = $5, billable_periods = $6, late_fee_bp = $7, expected_deposit_paise = $8, status = 'reserved', updated_at = $9
          WHERE org_id = $1 AND id = $2`,
        [actor.orgId, line.id, item.policy_id, item.rate_basis, item.rate_paise, item.billable_periods, item.late_fee_bp, deposit, context.clock.now()],
      );
    }
    const depositTotal = input.deposit_total_paise ?? snapshot.expected_deposit_total_paise;
    await tx.query(
      `UPDATE rental.rental SET status = 'reserved', preview_hash = $3, total_paise = $4, expected_deposit_paise = $5, terms_version = $6, reserved_at = $7, reserved_by = $8 WHERE org_id = $1 AND id = $2`,
      [actor.orgId, rental.id, snapshot.preview_hash, snapshot.total_paise, depositTotal, PLATFORM_TERMS_VERSION, context.clock.now(), actor.userId],
    );

    // GP-061: rent is owed from the start date. A future start posts nothing here; the daily job posts it then (RF-056).
    let posted = 0;
    if (rental.start_on <= today) {
      const rent = await postRentCharges(tx, postingContext(context), { today, rentalId: rental.id, reason: 'rent_at_reserve' });
      if (!rent.ok) return rent;
      posted = rent.value.length;
    }

    await publish(context, 'rental.reserved', rental.id, { rental_id: rental.id, customer_id: rental.customer_id, start_on: rental.start_on, end_on: rental.end_on });
    await enqueueNotice(tx, context, { type: 'reservation_confirmed', rentalId: rental.id, commandType: 'rental.reserve' });
    return ok({
      rental_id: rental.id,
      status: 'reserved',
      terms_version: PLATFORM_TERMS_VERSION,
      total_paise: snapshot.total_paise,
      expected_deposit_total_paise: depositTotal,
      reservations,
      rent_charges_posted: posted,
    });
  },
});
