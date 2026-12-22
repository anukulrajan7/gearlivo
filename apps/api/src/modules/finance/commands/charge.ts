import { chargeApproveSchema, chargeProposeSchema, chargeRejectSchema, chargeReverseSchema } from '@gearlivo/contracts';
import type { ApprovalEvaluationJson, ChargePropose } from '@gearlivo/contracts';
import { decideApproval, evaluateApprovalPoint, lateEstimate, ok } from '@gearlivo/domain';
import type { ChargeKind, LateLine, RateBasis, Result } from '@gearlivo/domain';
import type { Tx } from '../../../pipeline/db.ts';
import { defineCommand } from '../../../pipeline/define-command.ts';
import type { BaseContext, DomainError } from '../../../pipeline/define-command.ts';
import { loadApprovalMembers, loadApprovalPoint } from '../../workspace/index.ts';
import { loadTotals, lockCustomerBalance, toPaise } from '../balance.ts';
import { actionOnRental, chargeRentalId, discrepancyOnRental, findingOnRental, liveAdjustmentId, liveChargeId, liveLateFeeId, lockCharge, lockRecoveryItems, shareRental } from '../charge-store.ts';
import { postLedgerEntry, reverseCharge } from '../ledger.ts';
import type { PostedRef } from '../ledger.ts';
import { approverScope, fail, orgToday, postingContext, publish, writeAudit } from '../shared.ts';

const chargeableStatuses = ['reserved', 'active', 'partially_returned', 'completed'];

interface PostableCharge {
  id: string;
  customerId: string;
  rentalId: string;
  rentalLineId: string | null;
  kind: ChargeKind;
  amountPaise: bigint;
}

/** Exactly one `charge_posted` entry per charge: the ledger key and the unique index on charge_id both refuse a second (RF-019, RF-026). */
function postCharge(context: BaseContext, charge: PostableCharge, effectiveFrom: string): Promise<Result<PostedRef, DomainError>> {
  return postLedgerEntry(
    context.tx,
    postingContext(context),
    {
      type: 'charge_posted',
      chargeKind: charge.kind,
      amountPaise: charge.amountPaise,
      customerId: charge.customerId,
      rentalId: charge.rentalId,
      ...(charge.rentalLineId === null ? {} : { rentalLineId: charge.rentalLineId }),
      chargeId: charge.id,
      effectiveFrom,
      actor: { type: 'user', id: context.actor.userId },
      commandId: context.commandId,
    },
    { source: 'charge', idempotencyKey: `charge:${charge.id}` },
  );
}

/** RF-024, RF-025: the linked item exists on this rental and nothing else is already recovering money for it. */
async function checkLinks(tx: Tx, orgId: string, input: ChargePropose): Promise<Result<undefined, DomainError>> {
  if (input.action_id !== undefined && !(await actionOnRental(tx, orgId, input.action_id, input.rental_id))) return fail('CHARGE_LINK_REQUIRED', 'The action is not on this rental');
  if (input.kind !== 'damage' && input.kind !== 'missing_accessory') return ok(undefined);
  if (input.discrepancy_id === undefined && input.finding_id === undefined) return fail('CHARGE_LINK_REQUIRED');
  if (input.discrepancy_id !== undefined && !(await discrepancyOnRental(tx, orgId, input.discrepancy_id, input.rental_id))) return fail('CHARGE_LINK_REQUIRED', 'The discrepancy is not on this rental');
  if (input.finding_id !== undefined && !(await findingOnRental(tx, orgId, input.finding_id, input.rental_id))) return fail('CHARGE_LINK_REQUIRED', 'The finding is not on this rental');

  await lockRecoveryItems(tx, orgId, [input.discrepancy_id, input.finding_id]);
  const item = { discrepancyId: input.discrepancy_id, findingId: input.finding_id };
  const chargeId = await liveChargeId(tx, orgId, item);
  if (chargeId !== undefined) return fail('CHARGE_DUPLICATE_LINK', undefined, { charge_id: chargeId });
  const adjustmentId = await liveAdjustmentId(tx, orgId, item);
  if (adjustmentId !== undefined) return fail('CHARGE_DUPLICATE_LINK', undefined, { adjustment_id: adjustmentId });
  return ok(undefined);
}

/** RF-013, RF-023: the server derives the late fee again; what the form showed is never trusted. */
async function lateFeeFor(tx: Tx, orgId: string, lineId: string, today: string): Promise<bigint> {
  const { rows } = await tx.query<{ status: LateLine['status']; rate_basis: RateBasis | null; rate_paise: string | null; late_fee_bp: number | null; end_on: string; returned_on: string | null }>(
    'SELECT status, rate_basis, rate_paise::text, late_fee_bp, end_on::text, returned_on::text FROM rental.rental_line WHERE org_id = $1 AND id = $2',
    [orgId, lineId],
  );
  const line = rows[0];
  if (!line?.rate_basis || line.rate_paise === null || line.late_fee_bp === null) return 0n;
  return lateEstimate({ status: line.status, rateBasis: line.rate_basis, ratePaise: BigInt(line.rate_paise), lateFeeBp: line.late_fee_bp, endOn: line.end_on, returnedOn: line.returned_on ?? undefined }, today).amountPaise;
}

// RF-021..025: a person proposes; the organization's "charges and fees" point decides whether a second person must agree. When it does not, the charge posts here
// with approver `system` and the reason why.
export const chargePropose = defineCommand({
  type: 'charge.propose',
  permission: 'charge.propose',
  schemaVersion: 1,
  schema: chargeProposeSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const rental = await shareRental(tx, actor.orgId, input.rental_id);
    if (!rental) return fail('NOT_FOUND', 'rental');
    if (!chargeableStatuses.includes(rental.status)) return fail('INVALID_TRANSITION', `A ${rental.status} rental cannot be charged`);
    if (input.rental_line_id !== undefined) {
      const line = await tx.query('SELECT 1 FROM rental.rental_line WHERE org_id = $1 AND id = $2 AND rental_id = $3', [actor.orgId, input.rental_line_id, input.rental_id]);
      if (line.rows.length === 0) return fail('VALIDATION_FAILED', 'The line is not on this rental');
    }
    const links = await checkLinks(tx, actor.orgId, input);
    if (!links.ok) return links;

    const now = context.clock.now();
    const today = await orgToday(tx, actor.orgId, now);
    const amount = BigInt(input.amount_paise);
    if (input.kind === 'late_fee' && input.rental_line_id !== undefined) {
      // A second late fee on one line may be right (the unit stayed out longer), but never by accident: it needs a reason.
      await lockRecoveryItems(tx, actor.orgId, [input.rental_line_id]);
      const earlier = await liveLateFeeId(tx, actor.orgId, input.rental_line_id);
      if (earlier !== undefined && input.amount_reason === undefined) return fail('VALIDATION_FAILED', 'This line already has a late fee, so another one needs a reason', { charge_id: earlier });
    }
    const estimate = input.kind === 'late_fee' && input.rental_line_id !== undefined ? await lateFeeFor(tx, actor.orgId, input.rental_line_id, today) : undefined;
    if (estimate !== undefined && estimate !== amount && input.amount_reason === undefined) {
      return fail('VALIDATION_FAILED', `The amount differs from the estimate of ${String(estimate)} paise, so it needs a reason`, { estimate_paise: toPaise(estimate) });
    }

    const point = await loadApprovalPoint(tx, actor.orgId, 'chargeFee');
    const evaluation = evaluateApprovalPoint(point, amount);
    const stored: ApprovalEvaluationJson = { ...evaluation, threshold_paise: point.thresholdPaise === null ? null : toPaise(point.thresholdPaise), policy_version: point.version };
    const auto = !evaluation.required;
    const inserted = await tx.query<{ id: string }>(
      `INSERT INTO finance.charge (org_id, rental_id, customer_id, rental_line_id, kind, amount_paise, estimate_paise, amount_reason, effective_from, state, discrepancy_id, finding_id,
         action_id, proposed_by, approver_type, decided_at, decision_reason, approval_policy_version, approval_evaluation, command_id, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19::jsonb, $20, $21) RETURNING id`,
      [
        actor.orgId,
        input.rental_id,
        rental.customer_id,
        input.rental_line_id ?? null,
        input.kind,
        amount.toString(),
        // The column holds an estimate above zero; "no fee was due" is kept as no estimate plus the required reason.
        estimate === undefined || estimate === 0n ? null : estimate.toString(),
        input.amount_reason ?? null,
        today,
        auto ? 'posted' : 'proposed',
        input.discrepancy_id ?? null,
        input.finding_id ?? null,
        input.action_id ?? null,
        actor.userId,
        auto ? 'system' : null,
        auto ? now : null,
        auto ? evaluation.reason : null,
        point.version,
        JSON.stringify(stored),
        context.commandId,
        input.note ?? null,
      ],
    );
    const id = inserted.rows[0]?.id;
    if (!id) return fail('INTERNAL');

    let entryId: string | null = null;
    if (auto) {
      const posted = await postCharge(context, { id, customerId: rental.customer_id, rentalId: input.rental_id, rentalLineId: input.rental_line_id ?? null, kind: input.kind, amountPaise: amount }, today);
      if (!posted.ok) return posted;
      entryId = posted.value.id;
    }
    await publish(context, auto ? 'charge.posted' : 'charge.proposed', id, { charge_id: id, rental_id: input.rental_id });
    return ok({ charge_id: id, rental_id: input.rental_id, state: auto ? 'posted' : 'proposed', amount_paise: input.amount_paise, ledger_entry_id: entryId, approval: stored });
  },
});

// RF-026, WSP-053..055: the shared separation-of-duties rule under a member lock, then the one ledger entry.
export const chargeApprove = defineCommand({
  type: 'charge.approve',
  permission: 'charge.approve',
  schemaVersion: 1,
  deferredScopes: ['not_proposer_or_solo'],
  schema: chargeApproveSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const rentalId = await chargeRentalId(tx, actor.orgId, input.charge_id);
    const rental = rentalId === undefined ? undefined : await shareRental(tx, actor.orgId, rentalId);
    const charge = await lockCharge(tx, actor.orgId, input.charge_id);
    if (!charge || !rental) return fail('NOT_FOUND', 'charge');
    // RF-021 again: the rental may have been cancelled after the proposal.
    if (!chargeableStatuses.includes(rental.status)) return fail('INVALID_TRANSITION', `A ${rental.status} rental cannot be charged`);
    if (charge.state !== 'proposed' || charge.proposed_by === null) return fail('INVALID_TRANSITION', `A ${charge.state} charge cannot be approved`);

    const decision = decideApproval({
      proposerId: charge.proposed_by,
      approverId: actor.userId,
      key: 'charge.approve',
      members: await loadApprovalMembers(tx),
      operationsMayApprove: false,
      ...(input.soloApproval ? { soloApproval: input.soloApproval } : {}),
    });
    if (!decision.ok) {
      const { reason, soloEligible } = decision.error;
      return fail('FORBIDDEN', `reason: ${reason}`, { reason, ...(soloEligible ? { solo_eligible: true } : {}) });
    }
    if (!context.requireScope('charge.approve', { assigneeId: null, satisfied: approverScope(actor.role) })) return fail('FORBIDDEN');

    const now = context.clock.now();
    const solo = decision.value.selfApproved;
    await tx.query(
      `UPDATE finance.charge SET state = 'posted', approver_type = 'user', decided_by = $3, decided_at = $4, self_approved = $5, solo_reason = $6, updated_at = $4 WHERE org_id = $1 AND id = $2`,
      [actor.orgId, charge.id, actor.userId, now, solo, solo ? (input.soloApproval?.reason ?? null) : null],
    );
    const posted = await postCharge(
      context,
      { id: charge.id, customerId: charge.customer_id, rentalId: charge.rental_id, rentalLineId: charge.rental_line_id, kind: charge.kind, amountPaise: BigInt(charge.amount_paise) },
      await orgToday(tx, actor.orgId, now),
    );
    if (!posted.ok) return posted;
    if (solo) await writeAudit(context, 'charge.self_approved', 'charge.approve', { charge_id: charge.id, rental_id: charge.rental_id, self_approved: true, eligible_approvers: 1 });
    await publish(context, 'charge.posted', charge.id, { charge_id: charge.id, rental_id: charge.rental_id });
    return ok({ charge_id: charge.id, rental_id: charge.rental_id, state: 'posted', ledger_entry_id: posted.value.id, self_approved: solo });
  },
});

// RF-027: an approver rejects, or the proposer withdraws. Nothing reaches the ledger.
export const chargeReject = defineCommand({
  type: 'charge.reject',
  permission: 'charge.reject',
  schemaVersion: 1,
  deferredScopes: ['not_proposer', 'own_proposal'],
  schema: chargeRejectSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const charge = await lockCharge(tx, actor.orgId, input.charge_id);
    if (!charge) return fail('NOT_FOUND', 'charge');
    const own = charge.proposed_by === actor.userId;
    // Appendix A: the owner cell is "not proposer (proposer may withdraw)", so an owner's own proposal satisfies it too. The operations cell is own proposals only.
    if (!context.requireScope('charge.reject', { assigneeId: null, satisfied: own ? ['own_proposal', 'not_proposer'] : ['not_proposer'] })) return fail('FORBIDDEN');
    if (charge.state !== 'proposed') return fail('INVALID_TRANSITION', `A ${charge.state} charge cannot be rejected`);
    await tx.query(`UPDATE finance.charge SET state = 'rejected', approver_type = 'user', decided_by = $3, decided_at = $4, decision_reason = $5, updated_at = $4 WHERE org_id = $1 AND id = $2`, [
      actor.orgId,
      charge.id,
      actor.userId,
      context.clock.now(),
      input.reason_code,
    ]);
    await publish(context, 'charge.rejected', charge.id, { charge_id: charge.id, rental_id: charge.rental_id, withdrawn: own });
    return ok({ charge_id: charge.id, rental_id: charge.rental_id, state: 'rejected', withdrawn: own, reason_code: input.reason_code });
  },
});

// RF-028: one full reversal; the charge and its entry stay in the history.
export const chargeReverse = defineCommand({
  type: 'charge.reverse',
  permission: 'charge.reverse',
  schemaVersion: 1,
  schema: chargeReverseSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const rentalId = await chargeRentalId(tx, actor.orgId, input.charge_id);
    const rental = rentalId === undefined ? undefined : await shareRental(tx, actor.orgId, rentalId);
    if (rentalId === undefined || !rental) return fail('NOT_FOUND', 'charge');
    const charge = { customer_id: rental.customer_id, rental_id: rentalId };
    await lockCustomerBalance(tx, actor.orgId, charge.customer_id);
    const before = await loadTotals(tx, actor.orgId, { customerId: charge.customer_id });
    const reversal = await reverseCharge(tx, postingContext(context), input.charge_id, input.reason_code, input.note);
    if (!reversal.ok) return reversal;
    const after = await loadTotals(tx, actor.orgId, { customerId: charge.customer_id });
    await publish(context, 'charge.reversed', input.charge_id, { charge_id: input.charge_id, rental_id: charge.rental_id });
    return ok({
      charge_id: input.charge_id,
      reversal_id: reversal.value.id,
      before: { due_paise: toPaise(before.duePaise), credit_paise: toPaise(before.creditPaise) },
      after: { due_paise: toPaise(after.duePaise), credit_paise: toPaise(after.creditPaise) },
    });
  },
});
