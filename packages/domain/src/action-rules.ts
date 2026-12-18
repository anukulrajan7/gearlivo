import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';
import type { ActionType, EnabledActionType } from './action-transition.ts';
import type { AssetState } from './asset-state.ts';
import type { Role } from './permission-matrix.ts';

export type OutcomeCode =
  | 'delivered_acknowledged'
  | 'returned'
  | 'inspection_passed'
  | 'inspection_failed'
  | 'repaired'
  | 'not_repairable'
  | 'replacement_delivered'
  | 'dates_extended';

// Appendix C, "Completion: command -> outcome_code".
export const OUTCOMES_BY_TYPE: Record<ActionType, readonly OutcomeCode[]> = {
  DELIVER: ['delivered_acknowledged'],
  COLLECT: ['returned'],
  RETURN: ['returned'],
  INSPECT: ['inspection_passed', 'inspection_failed'],
  REPAIR: ['repaired', 'not_repairable'],
  REPLACE: ['replacement_delivered'],
  EXTEND: ['dates_extended'],
};

export function isOutcomeForType(type: ActionType, outcome: string): outcome is OutcomeCode {
  return (OUTCOMES_BY_TYPE[type] as readonly string[]).includes(outcome);
}

// Appendix C, "Assignee roles" (SA-034). EXTEND is system-executed and has no assignee.
export const ASSIGNEE_ROLES: Record<ActionType, readonly Role[]> = {
  DELIVER: ['owner', 'operations', 'warehouse'],
  COLLECT: ['owner', 'operations', 'warehouse'],
  RETURN: ['owner', 'operations', 'warehouse'],
  INSPECT: ['owner', 'operations', 'technician'],
  REPAIR: ['owner', 'operations', 'technician'],
  REPLACE: ['owner', 'operations', 'warehouse'],
  EXTEND: [],
};

export function canExecuteType(role: Role, type: ActionType): boolean {
  return ASSIGNEE_ROLES[type].includes(role);
}

// Appendix C, "Evidence required to complete" (SA-013): the step of evidence.evidence_item that must hold a stored item.
export const COMPLETION_EVIDENCE_STEP: Record<EnabledActionType, 'handover' | 'return' | 'inspection'> = {
  DELIVER: 'handover',
  COLLECT: 'return',
  RETURN: 'return',
  INSPECT: 'inspection',
};

export const INSPECT_REASONS = ['post_return', 'post_repair', 'fault_check', 'periodic'] as const;
export type InspectReason = (typeof INSPECT_REASONS)[number];

export const BLOCK_REASONS = ['awaiting_stock', 'awaiting_vendor', 'awaiting_customer', 'awaiting_parts'] as const;
export type BlockReason = (typeof BLOCK_REASONS)[number];

export const USER_CANCEL_REASONS = ['withdrawn', 'no_longer_needed', 'customer_changed_mind'] as const;
export type UserCancelReason = (typeof USER_CANCEL_REASONS)[number];

export type RentalStatus = 'draft' | 'reserved' | 'active' | 'partially_returned' | 'completed' | 'cancelled';
export type RentalLineStatus = 'reserved' | 'out' | 'returned' | 'released';

export interface EligibilityTarget {
  readonly rentalStatus?: RentalStatus | undefined;
  readonly lines?: readonly { readonly status: RentalLineStatus; readonly assetState: AssetState }[] | undefined;
  readonly assetState?: AssetState | undefined;
}

export type IneligibleReason =
  | 'sa.eligibility.rentalNotReserved'
  | 'sa.eligibility.rentalNotActive'
  | 'sa.eligibility.lineNotReserved'
  | 'sa.eligibility.lineNotOut'
  | 'sa.eligibility.assetRetiredOrLost'
  | 'sa.eligibility.assetStateNotInspectable'
  | 'sa.eligibility.noLines'
  | 'sa.eligibility.noTarget';

export interface Ineligible {
  readonly code: 'ACTION_TARGET_INELIGIBLE';
  readonly reason: IneligibleReason;
}

// SA-017: the one function that decides whether a (type, target) pair is allowed. Propose, start and the type picker all call it.
// Appendix C "Eligible when". Only the four enabled types have rules; the others are refused before they reach this function.
export function evaluateEligibility(type: EnabledActionType, target: EligibilityTarget): Ok<true> | Err<Ineligible> {
  const no = (reason: IneligibleReason) => err({ code: 'ACTION_TARGET_INELIGIBLE' as const, reason });
  switch (type) {
    case 'DELIVER':
    case 'COLLECT':
    case 'RETURN': {
      if (target.rentalStatus === undefined) return no('sa.eligibility.noTarget');
      const lines = target.lines ?? [];
      if (lines.length === 0) return no('sa.eligibility.noLines');
      if (type === 'DELIVER') {
        if (target.rentalStatus !== 'reserved' && target.rentalStatus !== 'active') return no('sa.eligibility.rentalNotReserved');
        if (lines.some((line) => line.status !== 'reserved')) return no('sa.eligibility.lineNotReserved');
      } else {
        if (target.rentalStatus !== 'active' && target.rentalStatus !== 'partially_returned') return no('sa.eligibility.rentalNotActive');
        if (lines.some((line) => line.status !== 'out')) return no('sa.eligibility.lineNotOut');
      }
      if (lines.some((line) => line.assetState === 'retired' || line.assetState === 'lost')) return no('sa.eligibility.assetRetiredOrLost');
      return ok(true);
    }
    case 'INSPECT': {
      if (target.assetState === undefined) return no('sa.eligibility.noTarget');
      if (target.assetState === 'retired' || target.assetState === 'lost') return no('sa.eligibility.assetRetiredOrLost');
      if (target.assetState === 'out') return no('sa.eligibility.assetStateNotInspectable');
      return ok(true);
    }
  }
}

// Approval is never needed for the four enabled types (Appendix C): the reason says why.
export function autoApprovalReason(type: EnabledActionType, rentalStatus: RentalStatus | undefined): 'reserved_rental' | 'active_rental' | 'no_approval_point' {
  if (type === 'INSPECT') return 'no_approval_point';
  if (type === 'DELIVER') return rentalStatus === 'reserved' ? 'reserved_rental' : 'active_rental';
  return 'active_rental';
}

export type DueBucket = 'overdue' | 'today' | 'later';

// SA-038: Overdue = due before now; Today = later on today's org date; Later = a later org date. toOrgDate maps an instant to YYYY-MM-DD in the org timezone.
export function dueBucket(dueAt: Date, now: Date, toOrgDate: (instant: Date) => string): DueBucket {
  if (dueAt.getTime() < now.getTime()) return 'overdue';
  return toOrgDate(dueAt) === toOrgDate(now) ? 'today' : 'later';
}
