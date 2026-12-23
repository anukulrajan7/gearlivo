import { useRef, useState } from 'react';
import { useCommand } from '@gearlivo/sdk/react';
import type { CommandHandle } from '@gearlivo/sdk/react';
import type { SubmitOutcome } from '@gearlivo/sdk';
import { readSend } from './command-attempt.ts';
import type { Attempt, RefusedRepeat } from './command-attempt.ts';
import { failureOf } from './errors.ts';
import type { Failure } from './errors.ts';

export interface Action {
  readonly handle: CommandHandle;
  readonly pending: boolean;
  // CMD-006 and CMD-014: true from submit until the replica holds the result row, not only while the request is in flight.
  readonly saving: boolean;
  readonly failure: Failure | undefined;
  run(payload: unknown): Promise<SubmitOutcome | RefusedRepeat>;
  clear(): void;
}

// STD-SDK-06 and CMD-010: one user action gets one command_id. A retry sends the first id again, but only for the identical payload
// (the server rejects a reused id with another hash); an edited payload is a new action. `readSend` says when the action is over.
export function useAction(type: string): Action {
  const handle = useCommand(type);
  const retry = useRef<(Attempt & { readonly snapshot: string }) | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure | undefined>(undefined);

  async function run(payload: unknown): Promise<SubmitOutcome | RefusedRepeat> {
    setPending(true);
    setFailure(undefined);
    const snapshot = JSON.stringify(payload);
    const prior = retry.current?.snapshot === snapshot ? retry.current : undefined;
    try {
      const outcome = await handle.submit(payload, prior === undefined ? undefined : { commandId: prior.commandId });
      const { answer, attempt } = readSend(outcome, prior);
      // Without an id nothing was sent, so what is kept stays, also when it is for another payload.
      if ('commandId' in outcome) retry.current = attempt === undefined ? undefined : { ...attempt, snapshot };
      setFailure(failureOf(answer));
      return answer;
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
