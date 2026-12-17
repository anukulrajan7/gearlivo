import { useRef, useState } from 'react';
import { useCommand } from '@gearlivo/sdk/react';
import type { CommandHandle } from '@gearlivo/sdk/react';
import type { SubmitOutcome } from '@gearlivo/sdk';
import { failureOf } from './errors.ts';
import type { Failure } from './errors.ts';

export interface Action {
  readonly handle: CommandHandle;
  readonly pending: boolean;
  // CMD-006 and CMD-014: true from submit until the replica holds the result row, not only while the request is in flight.
  readonly saving: boolean;
  readonly failure: Failure | undefined;
  run(payload: unknown): Promise<SubmitOutcome>;
  clear(): void;
}

// STD-SDK-06 and CMD-010: one user action gets one command_id. A retry after a network error, a transient answer or a re-auth
// sends the first id again, but only for the identical payload (the server rejects a reused id with another hash); an edited payload is a new action.
// A committed or rejected command ends the action, so the next click is a new one.
export function useAction(type: string): Action {
  const handle = useCommand(type);
  const retry = useRef<{ readonly commandId: string; readonly snapshot: string } | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure | undefined>(undefined);

  async function run(payload: unknown): Promise<SubmitOutcome> {
    setPending(true);
    setFailure(undefined);
    const snapshot = JSON.stringify(payload);
    const reuse = retry.current?.snapshot === snapshot ? retry.current.commandId : undefined;
    try {
      const outcome = await handle.submit(payload, reuse === undefined ? undefined : { commandId: reuse });
      const failed = failureOf(outcome);
      const retryable = outcome.kind === 'network-error' || outcome.kind === 'transient' || outcome.kind === 'reauth';
      retry.current = retryable ? { commandId: outcome.commandId, snapshot } : undefined;
      setFailure(failed);
      return outcome;
    } finally {
      setPending(false);
    }
  }

  function clear(): void {
    retry.current = undefined;
    setFailure(undefined);
  }

  return { handle, pending, saving: pending || handle.state?.status === 'pending', failure, run, clear };
}
