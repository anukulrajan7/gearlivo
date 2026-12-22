import { depositAdjustApproveSchema, depositAdjustProposeSchema, depositAdjustRejectSchema } from '@gearlivo/contracts';
import { checkDepositTake, decideApproval, ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { itemHasLiveCharge, lockRecoveryItems, postLedgerEntry } from '../../finance/index.ts';
import { loadApprovalMembers } from '../../workspace/index.ts';
import {
  approverScope,
  depositSource,
  discrepancyExists,
  fail,
  findingExists,
  lineBalance,
  loadAdjustment,
  loadAdjustmentDecided,
  loadLine,
  lockRentalDeposits,
  pendingAdjustedPaise,
  postingContext,
  publish,
  writeAudit,
} from '../shared.ts';

// GP-031: a deduction is first a proposal. It never touches the ledger; only the approval posts `deposit_adjusted`.
export const depositAdjustPropose = defineCommand({
  type: 'deposit.adjust.propose',
  permission: 'deposit.adjust.propose',
  schemaVersion: 1,
  schema: depositAdjustProposeSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const found = await loadLine(tx, actor.orgId, input.rental_line_id);
    if (!found) return fail('NOT_FOUND', 'line');
    const rental = await lockRentalDeposits(tx, actor.orgId, found.rental_id);
    if (!rental) return fail('NOT_FOUND', 'rental');

    const amount = BigInt(input.amount_paise);
    const balance = await lineBalance(tx, actor.orgId, found.id);
    const pending = await pendingAdjustedPaise(tx, actor.orgId, found.id);
    const refusal = checkDepositTake(amount, balance.remainingPaise, pending);
    if (refusal !== undefined) {
      return fail('VALIDATION_FAILED', refusal === 'exceeds_available' ? `Only ${String(balance.remainingPaise - pending)} paise of this line's deposit can still be deducted` : `Amount refused: ${refusal}`);
    }

    if (input.discrepancy_id !== undefined && !(await discrepancyExists(tx, actor.orgId, input.discrepancy_id))) return fail('VALIDATION_FAILED', 'The discrepancy does not exist');
    if (input.finding_id !== undefined && !(await findingExists(tx, actor.orgId, input.finding_id))) return fail('VALIDATION_FAILED', 'The finding does not exist');

    await lockRecoveryItems(tx, actor.orgId, [input.discrepancy_id, input.finding_id]);
    if (await itemHasLiveCharge(tx, actor.orgId, { discrepancyId: input.discrepancy_id, findingId: input.finding_id })) return fail('VALIDATION_FAILED', 'That discrepancy or finding already has a charge');
    const live = await tx.query(
      `SELECT 1 FROM finance.deposit_adjustment a
        WHERE a.org_id = $1 AND (($2::uuid IS NOT NULL AND a.discrepancy_id = $2) OR ($3::uuid IS NOT NULL AND a.finding_id = $3))
          AND NOT EXISTS (SELECT 1 FROM finance.deposit_adjustment_decision d WHERE d.org_id = a.org_id AND d.adjustment_id = a.id AND d.decision = 'rejected')`,
      [actor.orgId, input.discrepancy_id ?? null, input.finding_id ?? null],
    );
    if (live.rows.length > 0) return fail('VALIDATION_FAILED', 'That discrepancy or finding already has a pending or approved deduction');

    const inserted = await tx.query<{ id: string }>(
      `INSERT INTO finance.deposit_adjustment (org_id, rental_id, rental_line_id, amount_paise, reason_code, discrepancy_id, finding_id, proposed_by, command_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [actor.orgId, rental.id, found.id, amount.toString(), input.reason, input.discrepancy_id ?? null, input.finding_id ?? null, actor.userId, context.commandId],
    );
    const id = inserted.rows[0]?.id;
    if (!id) return fail('INTERNAL');
    await publish(context, 'deposit.adjustment_proposed', id, { adjustment_id: id, rental_id: rental.id });
    return ok({ adjustment_id: id, rental_id: rental.id, rental_line_id: found.id, amount_paise: input.amount_paise });
  },
});

// GP-031, WSP-053..055: the shared separation-of-duties rule under a member lock, then the single `deposit_adjusted` entry. The decision row (unique per
// adjustment) and the ledger key `deposit_adjusted:<adjustment>` both stop a second approval.
export const depositAdjustApprove = defineCommand({
  type: 'deposit.adjust.approve',
  permission: 'deposit.adjust.approve',
  schemaVersion: 1,
  deferredScopes: ['not_proposer_or_solo', 'approval_policy_not_proposer'],
  schema: depositAdjustApproveSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const adjustment = await loadAdjustment(tx, actor.orgId, input.adjustment_id);
    if (!adjustment) return fail('NOT_FOUND', 'adjustment');
    const rental = await lockRentalDeposits(tx, actor.orgId, adjustment.rental_id);
    if (!rental) return fail('NOT_FOUND', 'rental');
    if (await loadAdjustmentDecided(tx, actor.orgId, adjustment.id)) return fail('STALE_STATE', 'This deduction was already decided');

    const members = await loadApprovalMembers(tx);
    const decision = decideApproval({
      proposerId: adjustment.proposed_by,
      approverId: actor.userId,
      key: 'deposit.adjust.approve',
      members,
      operationsMayApprove: false,
      ...(input.soloApproval ? { soloApproval: input.soloApproval } : {}),
    });
    if (!decision.ok) {
      return fail('FORBIDDEN', `reason: separation_of_duties, solo_eligible: ${String(decision.error.soloEligible)}`, { reason: decision.error.reason, solo_eligible: decision.error.soloEligible });
    }
    if (!context.requireScope('deposit.adjust.approve', { assigneeId: null, satisfied: approverScope(actor.role) })) return fail('FORBIDDEN');

    const amount = BigInt(adjustment.amount_paise);
    const balance = await lineBalance(tx, actor.orgId, adjustment.rental_line_id);
    const otherPending = (await pendingAdjustedPaise(tx, actor.orgId, adjustment.rental_line_id)) - amount;
    if (checkDepositTake(amount, balance.remainingPaise, otherPending) !== undefined) return fail('VALIDATION_FAILED', 'The deposit held on this line no longer covers this deduction');

    const posted = await postLedgerEntry(
      tx,
      postingContext(context),
      {
        type: 'deposit_adjusted',
        amountPaise: amount,
        customerId: rental.customer_id,
        rentalId: rental.id,
        rentalLineId: adjustment.rental_line_id,
        actor: { type: 'user', id: actor.userId },
        commandId: context.commandId,
      },
      { source: depositSource, idempotencyKey: `deposit_adjusted:${adjustment.id}` },
    );
    if (!posted.ok) return posted;

    const solo = decision.value.selfApproved;
    await tx.query(
      `INSERT INTO finance.deposit_adjustment_decision (org_id, adjustment_id, decision, decided_by, solo_approval, solo_reason, ledger_entry_id, command_id) VALUES ($1, $2, 'approved', $3, $4, $5, $6, $7)`,
      [actor.orgId, adjustment.id, actor.userId, solo, solo ? (input.soloApproval?.reason ?? null) : null, posted.value.id, context.commandId],
    );
    if (solo) {
      await writeAudit(context, 'deposit.adjust.self_approved', 'deposit.adjust.approve', { adjustment_id: adjustment.id, rental_id: rental.id, self_approved: true, eligible_approvers: 1 });
    }
    await publish(context, 'deposit.adjusted', adjustment.id, { adjustment_id: adjustment.id, rental_id: rental.id });
    return ok({ adjustment_id: adjustment.id, ledger_entry_id: posted.value.id, self_approved: solo, remaining_paise: Number(balance.remainingPaise - amount) });
  },
});

// GP-OQ-22 (amendment A2): an owner (any holder of the approve key) rejects any pending deduction; the proposer may withdraw their own. A rejection appends a decision row
// and nothing else: the ledger is untouched, and the unique decision per adjustment makes it exclusive with an approval.
export const depositAdjustReject = defineCommand({
  type: 'deposit.adjust.reject',
  permission: 'deposit.adjust.reject',
  schemaVersion: 1,
  deferredScopes: ['own_proposal'],
  schema: depositAdjustRejectSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const adjustment = await loadAdjustment(tx, actor.orgId, input.adjustment_id);
    if (!adjustment) return fail('NOT_FOUND', 'adjustment');
    const rental = await lockRentalDeposits(tx, actor.orgId, adjustment.rental_id);
    if (!rental) return fail('NOT_FOUND', 'rental');
    if (await loadAdjustmentDecided(tx, actor.orgId, adjustment.id)) return fail('STALE_STATE', 'This deduction was already decided');
    if (!context.requireScope('deposit.adjust.reject', { assigneeId: null, satisfied: adjustment.proposed_by === actor.userId ? ['own_proposal'] : [] })) return fail('FORBIDDEN');

    await tx.query(
      `INSERT INTO finance.deposit_adjustment_decision (org_id, adjustment_id, decision, decided_by, reason_code, command_id) VALUES ($1, $2, 'rejected', $3, $4, $5)`,
      [actor.orgId, adjustment.id, actor.userId, input.reason_code, context.commandId],
    );
    const withdrawn = adjustment.proposed_by === actor.userId;
    await publish(context, 'deposit.adjustment_rejected', adjustment.id, { adjustment_id: adjustment.id, rental_id: rental.id, withdrawn });
    return ok({ adjustment_id: adjustment.id, decision: 'rejected', withdrawn, reason_code: input.reason_code });
  },
});
