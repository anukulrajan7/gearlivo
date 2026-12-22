import type { ApprovalEvaluationJson, ChargeDetail } from '@gearlivo/contracts';
import { isSoloApprovalEligible } from '@gearlivo/domain';
import type { ApprovalMember, ChargeKind } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';

export interface ChargeRow {
  id: string;
  rental_id: string;
  rental_line_id: string | null;
  customer_id: string;
  kind: ChargeKind;
  amount_paise: string;
  state: ChargeDetail['state'];
  proposed_by: string | null;
}

/** Locks the charge row, so two decisions on one charge run one after the other (RF-026). */
export async function lockCharge(tx: Tx, orgId: string, chargeId: string): Promise<ChargeRow | undefined> {
  const { rows } = await tx.query<ChargeRow>(
    'SELECT id, rental_id, rental_line_id, customer_id, kind, amount_paise::text, state, proposed_by FROM finance.charge WHERE org_id = $1 AND id = $2 FOR UPDATE',
    [orgId, chargeId],
  );
  return rows[0];
}

/** The rental row comes first in every money command: rental, then customer balance, then charge. rental.cancel holds it FOR UPDATE, so the two queue instead of deadlocking. */
export async function shareRental(tx: Tx, orgId: string, rentalId: string): Promise<{ customer_id: string; status: string } | undefined> {
  const { rows } = await tx.query<{ customer_id: string; status: string }>('SELECT customer_id, status FROM rental.rental WHERE org_id = $1 AND id = $2 FOR SHARE', [orgId, rentalId]);
  return rows[0];
}

export async function chargeRentalId(tx: Tx, orgId: string, chargeId: string): Promise<string | undefined> {
  const { rows } = await tx.query<{ rental_id: string }>('SELECT rental_id FROM finance.charge WHERE org_id = $1 AND id = $2', [orgId, chargeId]);
  return rows[0]?.rental_id;
}

export async function liveLateFeeId(tx: Tx, orgId: string, lineId: string): Promise<string | undefined> {
  const { rows } = await tx.query<{ id: string }>(`SELECT id FROM finance.charge WHERE org_id = $1 AND rental_line_id = $2 AND kind = 'late_fee' AND state IN ('proposed', 'posted') LIMIT 1`, [orgId, lineId]);
  return rows[0]?.id;
}

/** RF-025: a charge and a deposit deduction for one item live in two tables, so no unique index can cover both. Both commands take this lock before they look. */
export async function lockRecoveryItems(tx: Tx, orgId: string, itemIds: readonly (string | undefined)[]): Promise<void> {
  for (const id of itemIds.filter((item) => item !== undefined).sort()) {
    await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`recovery:${orgId}:${id}`]);
  }
}

export interface RecoveryItem {
  discrepancyId?: string | undefined;
  findingId?: string | undefined;
}

export async function itemHasLiveCharge(tx: Tx, orgId: string, item: RecoveryItem): Promise<boolean> {
  return (await liveChargeId(tx, orgId, item)) !== undefined;
}

export async function liveChargeId(tx: Tx, orgId: string, item: RecoveryItem): Promise<string | undefined> {
  const { rows } = await tx.query<{ id: string }>(
    `SELECT id FROM finance.charge WHERE org_id = $1 AND state IN ('proposed', 'posted') AND (discrepancy_id = $2::uuid OR finding_id = $3::uuid) LIMIT 1`,
    [orgId, item.discrepancyId ?? null, item.findingId ?? null],
  );
  return rows[0]?.id;
}

/** A pending or approved deduction (GP-031). A rejected one frees the item. */
export async function liveAdjustmentId(tx: Tx, orgId: string, item: RecoveryItem): Promise<string | undefined> {
  const { rows } = await tx.query<{ id: string }>(
    `SELECT a.id FROM finance.deposit_adjustment a
      WHERE a.org_id = $1 AND (a.discrepancy_id = $2::uuid OR a.finding_id = $3::uuid)
        AND NOT EXISTS (SELECT 1 FROM finance.deposit_adjustment_decision d WHERE d.org_id = a.org_id AND d.adjustment_id = a.id AND d.decision = 'rejected')
      LIMIT 1`,
    [orgId, item.discrepancyId ?? null, item.findingId ?? null],
  );
  return rows[0]?.id;
}

export async function discrepancyOnRental(tx: Tx, orgId: string, discrepancyId: string, rentalId: string): Promise<boolean> {
  const { rows } = await tx.query('SELECT 1 FROM rental.discrepancy WHERE org_id = $1 AND id = $2 AND rental_id = $3', [orgId, discrepancyId, rentalId]);
  return rows.length > 0;
}

/**
 * RF-024: a finding belongs to the rental of its INSPECT action, or, for an inspection of the unit alone, to the rental that returned the unit last before the
 * inspection. So a finding can never be charged to the unit's next customer. Every finding stored today was recorded by a person, which is what "confirmed"
 * means; undecided AI findings are not in this table.
 */
export async function findingOnRental(tx: Tx, orgId: string, findingId: string, rentalId: string): Promise<boolean> {
  const { rows } = await tx.query(
    `SELECT 1 FROM rental.inspection_finding f
       JOIN rental.inspection i ON i.org_id = f.org_id AND i.id = f.inspection_id
       JOIN actions.smart_action a ON a.org_id = i.org_id AND a.id = i.action_id
      WHERE f.org_id = $1 AND f.id = $2
        AND $3::uuid = coalesce(a.rental_id, (
          SELECT l.rental_id FROM rental.rental_line l
           WHERE l.org_id = i.org_id AND l.asset_id = i.asset_id AND l.returned_at <= i.recorded_at ORDER BY l.returned_at DESC LIMIT 1))`,
    [orgId, findingId, rentalId],
  );
  return rows.length > 0;
}

export async function actionOnRental(tx: Tx, orgId: string, actionId: string, rentalId: string): Promise<boolean> {
  const { rows } = await tx.query('SELECT 1 FROM actions.smart_action WHERE org_id = $1 AND id = $2 AND rental_id = $3', [orgId, actionId, rentalId]);
  return rows.length > 0;
}

interface DetailRow extends Omit<ChargeDetail, 'charge_id' | 'amount_paise' | 'estimate_paise' | 'proposed_at' | 'decided_at' | 'approval' | 'solo_eligible'> {
  id: string;
  amount_paise: string;
  estimate_paise: string | null;
  created_at: Date;
  decided_at: Date | null;
  approval_evaluation: ApprovalEvaluationJson | null;
}

/** Charges of a rental, or one charge, newest first. Once posted, `effective_from` is the date on the ledger entry. */
export async function loadChargeDetails(tx: Tx, orgId: string, viewerId: string, filter: { rentalId: string } | { chargeId: string }): Promise<ChargeDetail[]> {
  const [column, id] = 'rentalId' in filter ? (['rental_id', filter.rentalId] as const) : (['id', filter.chargeId] as const);
  const { rows } = await tx.query<DetailRow>(
    `SELECT c.id, c.rental_id, c.rental_line_id, c.kind, c.state, c.amount_paise::text, c.estimate_paise::text, c.amount_reason, c.note,
            coalesce(e.effective_from, c.effective_from)::text AS effective_from, c.discrepancy_id, c.finding_id, c.action_id, c.proposed_by, c.created_at,
            c.approver_type, c.decided_by, c.decided_at, c.decision_reason, c.self_approved, c.approval_evaluation
       FROM finance.charge c LEFT JOIN finance.ledger_entry e ON e.org_id = c.org_id AND e.charge_id = c.id AND e.type = 'charge_posted'
      WHERE c.org_id = $1 AND c.${column} = $2 ORDER BY c.created_at DESC, c.id`,
    [orgId, id],
  );
  const members = rows.some((row) => row.state === 'proposed' && row.proposed_by === viewerId) ? await loadActiveMembers(tx) : [];
  return rows.map(({ id: chargeId, amount_paise, estimate_paise, created_at, decided_at, approval_evaluation, ...rest }) => ({
    ...rest,
    charge_id: chargeId,
    amount_paise: Number(amount_paise),
    estimate_paise: estimate_paise === null ? null : Number(estimate_paise),
    proposed_at: created_at.toISOString(),
    decided_at: decided_at?.toISOString() ?? null,
    approval: approval_evaluation,
    solo_eligible: rest.state === 'proposed' && rest.proposed_by === viewerId && isSoloCharge(viewerId, members),
  }));
}

/** Read without locks, for display hints only (RF-057). charge.approve uses loadApprovalMembers, which locks. */
export async function loadActiveMembers(tx: Tx): Promise<ApprovalMember[]> {
  const { rows } = await tx.query<{ user_id: string; role: ApprovalMember['role'] }>(`SELECT user_id, role FROM identity.member WHERE status = 'active'`);
  return rows.map((row) => ({ id: row.user_id, role: row.role, status: 'active' }));
}

export function isSoloCharge(proposerId: string, members: readonly ApprovalMember[]): boolean {
  return isSoloApprovalEligible({ proposerId, key: 'charge.approve', members, operationsMayApprove: false });
}
