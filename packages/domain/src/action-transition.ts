import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';

// The seven types are the closed list of the guardrails (scope-and-guardrails section 2). No code path adds an eighth.
export const ACTION_TYPES = ['DELIVER', 'COLLECT', 'RETURN', 'INSPECT', 'REPAIR', 'REPLACE', 'EXTEND'] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

// Slice 2 turns on four. The other three stay registered and are refused with ACTION_TYPE_DISABLED.
export const ENABLED_ACTION_TYPES = ['DELIVER', 'COLLECT', 'RETURN', 'INSPECT'] as const satisfies readonly ActionType[];
export type EnabledActionType = (typeof ENABLED_ACTION_TYPES)[number];

export function isActionTypeEnabled(type: ActionType): type is EnabledActionType {
  return (ENABLED_ACTION_TYPES as readonly ActionType[]).includes(type);
}

export const ACTION_STATES = ['requested', 'proposed', 'approved', 'assigned', 'executing', 'verified', 'completed', 'blocked', 'cancelled'] as const;
export type ActionState = (typeof ACTION_STATES)[number];

export const TERMINAL_ACTION_STATES = ['completed', 'cancelled'] as const satisfies readonly ActionState[];

export function isOpenActionState(state: ActionState): boolean {
  return !(TERMINAL_ACTION_STATES as readonly ActionState[]).includes(state);
}

// Appendix B of the smart-actions spec, state changes only. A reassign (B11) and a narrowing amend (B17) keep the state, so they have no row.
// The database holds the same list in actions.is_valid_action_transition; a test compares them for every pair.
const TRANSITIONS: Record<ActionState, readonly ActionState[]> = {
  requested: ['proposed', 'approved', 'cancelled'],
  proposed: ['approved', 'cancelled'],
  approved: ['assigned', 'blocked', 'cancelled'],
  assigned: ['executing', 'blocked', 'cancelled'],
  executing: ['verified', 'completed', 'blocked', 'cancelled'],
  verified: ['completed'],
  blocked: ['approved', 'assigned', 'executing', 'cancelled'],
  completed: [],
  cancelled: [],
};

export interface InvalidActionTransition {
  readonly code: 'INVALID_TRANSITION';
  readonly from: ActionState;
  readonly to: ActionState;
}

export interface ActionMove {
  readonly type: ActionType;
  readonly from: ActionState;
  readonly to: ActionState;
  readonly resumeState?: ActionState | null | undefined;
}

// B23: only EXTEND goes approved -> completed (the date change commits with the approval).
export function isValidActionTransition(type: ActionType, from: ActionState, to: ActionState): boolean {
  if (type === 'EXTEND' && from === 'approved' && to === 'completed') return true;
  return TRANSITIONS[from].includes(to);
}

// SA-008: a blocked action goes back to the state it came from, or is cancelled (B8).
export function transitionAction(move: ActionMove): Ok<ActionState> | Err<InvalidActionTransition> {
  const { type, from, to } = move;
  const invalid = err({ code: 'INVALID_TRANSITION' as const, from, to });
  if (!isValidActionTransition(type, from, to)) return invalid;
  if (from === 'blocked' && to !== 'cancelled' && to !== move.resumeState) return invalid;
  return ok(to);
}
