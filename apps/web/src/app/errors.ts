import { errorEntry } from '@gearlivo/contracts';
import type { Problem } from '@gearlivo/contracts';
import type { SubmitOutcome } from '@gearlivo/sdk';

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
};

export function copyKeyForProblem(problem: Problem): string {
  const key = errorEntry(problem.code).copyKey;
  return copyKeys[key] ?? key;
}

export type FailureKind = 'needs-connection' | 'unavailable' | 'reauth' | 'update-required' | 'rejected';

export interface Failure {
  readonly kind: FailureKind;
  readonly copyKey: string;
  readonly problem?: Problem;
}

// Turns what the SDK returned into the one line of copy the screen shows. `undefined` means the command went through.
export function failureOf(outcome: SubmitOutcome): Failure | undefined {
  switch (outcome.kind) {
    case 'committed':
    case 'queued':
      return undefined;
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
