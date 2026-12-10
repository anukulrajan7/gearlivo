import type { OrgState } from './lifecycle-gate.ts';
import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';

export const LIFECYCLE_REASONS = [
  'trial_started',
  'trial_converted',
  'trial_expired',
  'payment_failed',
  'payment_recovered',
  'owner_closed',
  'owner_reopened',
  'abandoned',
] as const;
export type LifecycleReason = (typeof LIFECYCLE_REASONS)[number];

export interface InvalidLifecycleTransition {
  readonly code: 'INVALID_TRANSITION';
  readonly from: OrgState | undefined;
  readonly reason: LifecycleReason;
}

export interface LifecycleTransitionInput {
  readonly from: OrgState | undefined;
  readonly reason: LifecycleReason;
  readonly stateBeforeClose?: OrgState | undefined;
}

// WSP-039 and D-3 (H-31): trial end leads to custody_safe. A reopen goes back to the state held before the close.
export function nextLifecycleState(input: LifecycleTransitionInput): Ok<OrgState> | Err<InvalidLifecycleTransition> {
  const { from, reason } = input;
  const invalid = err({ code: 'INVALID_TRANSITION' as const, from, reason });
  switch (reason) {
    case 'trial_started':
      return from === undefined ? ok('trial') : invalid;
    case 'trial_converted':
      return from === 'trial' ? ok('active') : invalid;
    case 'trial_expired':
      return from === 'trial' ? ok('custody_safe') : invalid;
    case 'payment_failed':
      return from === 'active' ? ok('past_due') : invalid;
    case 'payment_recovered':
      return from === 'past_due' || from === 'custody_safe' ? ok('active') : invalid;
    case 'owner_closed':
      return from !== undefined && from !== 'closed' ? ok('closed') : invalid;
    case 'abandoned':
      return from === 'trial' || from === 'custody_safe' ? ok('closed') : invalid;
    case 'owner_reopened':
      return from === 'closed' ? ok(input.stateBeforeClose ?? 'active') : invalid;
  }
}
