import { rentalCancelApproveSchema, rentalCancelSchema } from '@gearlivo/contracts';
import { decideApproval, ok } from '@gearlivo/domain';
import type { ScopeRule } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { loadApprovalMembers, loadApprovalPoint } from '../../workspace/index.ts';
import { executeCancellation, fail, lockRental, writeAudit } from '../shared.ts';

// GP-007, GP-OQ-08 (amendment A1). A draft cancels at once. A reserved rental cancels at once unless the org's "Cancel after reserve" point is on (and the
// rental total reaches its threshold): then the command answers APPROVAL_REQUIRED and onRejected records the pending proposal, because the rejected
// transaction rolls back and would lose it.
export const rentalCancel = defineCommand({
  type: 'rental.cancel',
  permission: 'rental.cancel',
  schemaVersion: 1,
  schema: rentalCancelSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const rental = await lockRental(tx, actor.orgId, input.rental_id);
    if (!rental) return fail('NOT_FOUND', 'rental');
    if (rental.status === 'reserved') {
      const point = await loadApprovalPoint(tx, actor.orgId, 'cancellationAfterReservation');
      const total = rental.total_paise === null ? 0n : BigInt(rental.total_paise);
      if (point.enabled && (point.thresholdPaise === null || total >= point.thresholdPaise)) return fail('APPROVAL_REQUIRED', 'Cancelling a reserved rental needs approval');
    }
    const done = await executeCancellation(context, rental);
    return done.ok ? ok({ ...done.value }) : done;
  },
  onRejected: async ({ input, tx, actor, commandId }, rejection) => {
    if (rejection.code !== 'APPROVAL_REQUIRED') return undefined;
    const rental = await lockRental(tx, actor.orgId, input.rental_id);
    if (rental?.status !== 'reserved') return undefined;
    const pending = await tx.query<{ id: string }>(
      `SELECT p.id FROM rental.cancellation_proposal p
        WHERE p.org_id = $1 AND p.rental_id = $2 AND NOT EXISTS (SELECT 1 FROM rental.cancellation_decision d WHERE d.org_id = p.org_id AND d.proposal_id = p.id)
        ORDER BY p.proposed_at LIMIT 1`,
      [actor.orgId, rental.id],
    );
    const existing = pending.rows[0]?.id;
    const point = await loadApprovalPoint(tx, actor.orgId, 'cancellationAfterReservation');
    const proposalId =
      existing ??
      (
        await tx.query<{ id: string }>(
          `INSERT INTO rental.cancellation_proposal (org_id, rental_id, proposed_by, policy_version, command_id) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [actor.orgId, rental.id, actor.userId, point.version, commandId],
        )
      ).rows[0]?.id;
    return { ...rejection, extensions: { proposal_id: proposalId, rental_id: rental.id } };
  },
});

// Which scope the approver's cell holds (Appendix A: owner "not proposer, or solo"; operations "approval policy, not proposer"). Operations may not approve until the
// approval policy gains a per-point switch for them, so only the owner cell is satisfiable today.
function approverScope(role: string): readonly ScopeRule[] {
  return role === 'owner' ? ['not_proposer_or_solo'] : [];
}

// The thin alias of the shared approval rule (WSP-024, WSP-053..055): decideApproval under a member lock, then the same cancellation rental.cancel runs.
export const rentalCancelApprove = defineCommand({
  type: 'rental.cancel.approve',
  permission: 'rental.cancel.approve',
  schemaVersion: 1,
  deferredScopes: ['not_proposer_or_solo', 'approval_policy_not_proposer'],
  schema: rentalCancelApproveSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const found = await tx.query<{ rental_id: string; proposed_by: string }>('SELECT rental_id, proposed_by FROM rental.cancellation_proposal WHERE org_id = $1 AND id = $2', [actor.orgId, input.proposal_id]);
    const proposal = found.rows[0];
    if (!proposal) return fail('NOT_FOUND', 'proposal');
    const rental = await lockRental(tx, actor.orgId, proposal.rental_id);
    if (!rental) return fail('NOT_FOUND', 'rental');
    const decided = await tx.query('SELECT 1 FROM rental.cancellation_decision WHERE org_id = $1 AND proposal_id = $2', [actor.orgId, input.proposal_id]);
    if ((decided.rowCount ?? 0) > 0) return fail('STALE_STATE', 'This proposal was already decided');
    if (rental.status !== 'reserved') return fail('INVALID_TRANSITION', `A ${rental.status} rental cannot be cancelled by approval`);

    const members = await loadApprovalMembers(tx);
    const decision = decideApproval({
      proposerId: proposal.proposed_by,
      approverId: actor.userId,
      key: 'rental.cancel.approve',
      members,
      operationsMayApprove: false,
      ...(input.soloApproval ? { soloApproval: input.soloApproval } : {}),
    });
    if (!decision.ok) {
      return fail('FORBIDDEN', `reason: separation_of_duties, solo_eligible: ${String(decision.error.soloEligible)}`, { reason: decision.error.reason, solo_eligible: decision.error.soloEligible });
    }
    if (!context.requireScope('rental.cancel.approve', { assigneeId: null, satisfied: approverScope(actor.role) })) return fail('FORBIDDEN');

    const solo = decision.value.selfApproved;
    await tx.query(
      `INSERT INTO rental.cancellation_decision (org_id, proposal_id, decision, decided_by, solo_approval, solo_reason, command_id) VALUES ($1, $2, 'approved', $3, $4, $5, $6)`,
      [actor.orgId, input.proposal_id, actor.userId, solo, solo ? (input.soloApproval?.reason ?? null) : null, context.commandId],
    );
    if (solo) {
      await writeAudit(context, 'rental.cancel.self_approved', 'rental.cancel.approve', { proposal_id: input.proposal_id, rental_id: rental.id, self_approved: true, eligible_approvers: 1 });
    }
    const done = await executeCancellation(context, rental);
    return done.ok ? ok({ ...done.value, proposal_id: input.proposal_id, self_approved: solo }) : done;
  },
});
