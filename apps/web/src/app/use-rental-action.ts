import { useRef, useState } from 'react';
import type { Slice2Command, Slice2Outcome } from '@gearlivo/sdk';
import { readSend } from './command-attempt.ts';
import type { Attempt, RefusedRepeat } from './command-attempt.ts';
import { failureOf } from './errors.ts';
import type { Failure } from './errors.ts';

export interface RentalAction<P> {
  readonly pending: boolean;
  readonly failure: Failure | undefined;
  run(payload: P): Promise<Slice2Outcome | RefusedRepeat>;
  clear(): void;
}

export function failureOfSlice2(outcome: Slice2Outcome | RefusedRepeat): Failure | undefined {
  if (outcome.kind === 'OFFLINE_REQUIRED') return { kind: 'needs-connection', copyKey: 'cmd.disabled.needsConnection' };
  if (outcome.kind === 'invalid') return { kind: 'unavailable', copyKey: 'common.form.error.invalid' };
  return failureOf(outcome);
}

// STD-SDK-06, CMD-010: one user action gets one command_id. A retry sends the first id again, only for the identical payload. `readSend` says when the action is over.
// OFFLINE_REQUIRED is shown as the "needs connection" state and nothing is queued (CMD-005).
export function useRentalAction<P>(command: Slice2Command<P>): RentalAction<P> {
  const retry = useRef<(Attempt & { readonly snapshot: string }) | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure | undefined>(undefined);

  async function run(payload: P): Promise<Slice2Outcome | RefusedRepeat> {
    setPending(true);
    setFailure(undefined);
    const snapshot = JSON.stringify(payload);
    const prior = retry.current?.snapshot === snapshot ? retry.current : undefined;
    try {
      const outcome = await command(payload, prior === undefined ? undefined : { commandId: prior.commandId });
      const { answer, attempt } = readSend(outcome, prior);
      // Without an id nothing was sent, so what is kept stays, also when it is for another payload.
      if ('commandId' in outcome) retry.current = attempt === undefined ? undefined : { ...attempt, snapshot };
      setFailure(failureOfSlice2(answer));
      return answer;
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
