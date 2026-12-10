import { can } from './can.ts';
import type { ApproveKey, Role, ScopeRule } from './permission-matrix.ts';
import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';

export interface ApprovalMember {
  readonly id: string;
  readonly role: Role;
  readonly status: 'active' | 'pending_invite' | 'removed';
}

export interface SoloEligibilityInput {
  readonly proposerId: string;
  readonly key: ApproveKey;
  readonly members: readonly ApprovalMember[];
  readonly operationsMayApprove: boolean;
}

export interface SoloApproval {
  readonly reason: string;
  readonly confirmed: boolean;
}

export interface SoloApprovalInvalid {
  readonly code: 'VALIDATION_FAILED';
  readonly field: 'soloApproval';
}

export interface SeparationOfDuties {
  readonly code: 'FORBIDDEN';
  readonly reason: 'separation_of_duties';
  readonly soloEligible: boolean;
}

function approvalScopes(member: ApprovalMember, operationsMayApprove: boolean): readonly ScopeRule[] {
  if (member.role === 'owner') return ['not_proposer_or_solo'];
  if (member.role === 'operations' && operationsMayApprove) return ['approval_policy_not_proposer'];
  return [];
}

// WSP-053/055: eligible only when the proposer is an active owner and nobody else active can approve.
// Pending invites and removed members never count. A display hint; the server re-checks under lock.
export function isSoloApprovalEligible(input: SoloEligibilityInput): boolean {
  const active = input.members.filter((member) => member.status === 'active');
  const proposer = active.find((member) => member.id === input.proposerId);
  if (proposer?.role !== 'owner') return false;
  return !active.some(
    (member) => member.id !== input.proposerId && can(member.role, input.key, { satisfied: approvalScopes(member, input.operationsMayApprove) }),
  );
}

export function validateSoloApproval(input: SoloApproval): Ok<SoloApproval> | Err<SoloApprovalInvalid> {
  const reason = input.reason.trim();
  const valid = input.confirmed && reason.length >= 10 && reason.length <= 200;
  return valid ? ok({ reason, confirmed: true }) : err({ code: 'VALIDATION_FAILED', field: 'soloApproval' });
}

export interface DecideApprovalInput extends SoloEligibilityInput {
  readonly approverId: string;
  readonly soloApproval?: SoloApproval;
}

export interface ApprovalDecision {
  readonly selfApproved: boolean;
  readonly eligibleApprovers: number;
}

// WSP-024 and WSP-053: separation of duties, with the one flagged solo-owner exception.
export function decideApproval(input: DecideApprovalInput): Ok<ApprovalDecision> | Err<SeparationOfDuties> {
  if (input.approverId !== input.proposerId) {
    const eligibleApprovers = input.members.filter(
      (member) =>
        member.status === 'active' &&
        can(member.role, input.key, { satisfied: approvalScopes(member, input.operationsMayApprove) }),
    ).length;
    return ok({ selfApproved: false, eligibleApprovers });
  }
  const soloEligible = isSoloApprovalEligible(input);
  if (!soloEligible || input.soloApproval === undefined || !validateSoloApproval(input.soloApproval).ok) {
    return err({ code: 'FORBIDDEN', reason: 'separation_of_duties', soloEligible });
  }
  return ok({ selfApproved: true, eligibleApprovers: 1 });
}
