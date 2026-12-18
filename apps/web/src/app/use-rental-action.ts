import { useRef, useState } from 'react';
import type { Slice2Command, Slice2Outcome } from '@gearlivo/sdk';
import { failureOf } from './errors.ts';
import type { Failure } from './errors.ts';

export interface RentalAction<P> {
  readonly pending: boolean;
  readonly failure: Failure | undefined;
  run(payload: P): Promise<Slice2Outcome>;
  clear(): void;
}

export function failureOfSlice2(outcome: Slice2Outcome): Failure | undefined {
  if (outcome.kind === 'OFFLINE_REQUIRED') return { kind: 'needs-connection', copyKey: 'cmd.disabled.needsConnection' };
  if (outcome.kind === 'invalid') return { kind: 'unavailable', copyKey: 'common.form.error.invalid' };
  return failureOf(outcome);
}

// STD-SDK-06, CMD-010: one user action gets one command_id. A retry after a network error or a transient answer sends the first id again, only for the identical payload.
// A committed or rejected command ends the action. OFFLINE_REQUIRED is shown as the "needs connection" state and nothing is queued (CMD-005).
export function useRentalAction<P>(command: Slice2Command<P>): RentalAction<P> {
  const retry = useRef<{ readonly commandId: string; readonly snapshot: string } | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure | undefined>(undefined);

  async function run(payload: P): Promise<Slice2Outcome> {
    setPending(true);
    setFailure(undefined);
    const snapshot = JSON.stringify(payload);
    const reuse = retry.current?.snapshot === snapshot ? retry.current.commandId : undefined;
    try {
      const outcome = await command(payload, reuse === undefined ? undefined : { commandId: reuse });
      const retryable = outcome.kind === 'network-error' || outcome.kind === 'transient' || outcome.kind === 'reauth';
      retry.current = retryable ? { commandId: outcome.commandId, snapshot } : undefined;
      setFailure(failureOfSlice2(outcome));
      return outcome;
    } finally {
      setPending(false);
    }
  }

  function clear(): void {
    retry.current = undefined;
    setFailure(undefined);
  }

  return { pending, failure, run, clear };
}
