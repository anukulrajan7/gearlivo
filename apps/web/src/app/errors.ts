import { errorRegistry } from '@gearlivo/contracts';
import type { Problem } from '@gearlivo/contracts';
import type { SubmitOutcome } from '@gearlivo/sdk';
import type { RefusedRepeat } from './command-attempt.ts';

// SHL-S09: the 403 variant is for a route the role can never open. It carries no record and no identifier.
export class ForbiddenError extends Error {
  constructor() {
    super('forbidden');
    this.name = 'ForbiddenError';
  }
}

export function isForbidden(error: unknown): error is ForbiddenError {
  return error instanceof ForbiddenError;
}

const copyKeys: Readonly<Record<string, string>> = {
  'common.notAvailable': 'shl.notAvailable.404',
  // The server names no email, so the web invite page never shows a masked address (fact 2 of the T10 handover).
  'wsp.error.inviteEmailMismatch': 'wsp.error.inviteEmailMismatchGeneric',
};

export function copyKeyForProblem(problem: Problem): string {
  const key = errorRegistry.find((entry) => entry.code === problem.code)?.copyKey ?? 'wsp.error.generic';
  return copyKeys[key] ?? key;
}

export type FailureKind = 'needs-connection' | 'unavailable' | 'reauth' | 'update-required' | 'rejected';

export interface Failure {
  readonly kind: FailureKind;
  readonly copyKey: string;
  readonly problem?: Problem;
}

// Turns what the SDK returned into the one line of copy the screen shows. `undefined` means the command went through.
export function failureOf(outcome: SubmitOutcome | RefusedRepeat): Failure | undefined {
  switch (outcome.kind) {
    case 'committed':
    case 'queued':
      return undefined;
    // No problem: a field error from this refusal would say the value is wrong.
    case 'refused-repeat':
      return { kind: 'unavailable', copyKey: 'cmd.error.refusedRepeat' };
    case 'needs-connection':
      return { kind: 'needs-connection', copyKey: 'cmd.disabled.needsConnection' };
    case 'rejected':
      return { kind: 'rejected', copyKey: copyKeyForProblem(outcome.problem), problem: outcome.problem };
    case 'reauth':
    case 'not-signed-in':
      return { kind: 'reauth', copyKey: 'cmd.error.unauthenticated' };
    case 'update-required':
      return { kind: 'update-required', copyKey: 'cmd.error.unsupportedVersion' };
    case 'unknown-type':
    case 'network-error':
    case 'transient':
      return { kind: 'unavailable', copyKey: 'wsp.error.generic' };
  }
}

// --- rentals (S2-T16) ---
// The copy key of a problem code that arrives without a full Problem (a refused preview answers with the code only).
export function copyKeyForCode(code: string): string {
  const key = errorRegistry.find((entry) => entry.code === code)?.copyKey ?? 'wsp.error.generic';
  return copyKeys[key] ?? key;
}
