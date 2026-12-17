import { useRef, useState } from 'react';
import { useCommand } from '@gearlivo/sdk/react';
import type { CommandHandle } from '@gearlivo/sdk/react';
import type { SubmitOutcome } from '@gearlivo/sdk';
import { failureOf } from './errors.ts';
import type { Failure } from './errors.ts';

export interface Action {
  readonly handle: CommandHandle;
  readonly pending: boolean;
  readonly failure: Failure | undefined;
  run(payload: unknown): Promise<SubmitOutcome>;
  clear(): void;
}

// STD-SDK-06 and CMD-010: one user action gets one command_id. A retry after a network error, a transient answer or a re-auth
// sends the first id again; a committed or rejected command ends the action, so the next click is a new one.
export function useAction(type: string): Action {
  const handle = useCommand(type);
  const retryId = useRef<string | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure | undefined>(undefined);

  async function run(payload: unknown): Promise<SubmitOutcome> {
    setPending(true);
    setFailure(undefined);
    try {
      const outcome = await handle.submit(payload, retryId.current === undefined ? undefined : { commandId: retryId.current });
      const failed = failureOf(outcome);
      const retryable = outcome.kind === 'network-error' || outcome.kind === 'transient' || outcome.kind === 'reauth';
      retryId.current = retryable ? outcome.commandId : undefined;
      setFailure(failed);
      return outcome;
    } finally {
      setPending(false);
    }
  }

  function clear(): void {
    retryId.current = undefined;
    setFailure(undefined);
  }

  return { handle, pending, failure, run, clear };
}
