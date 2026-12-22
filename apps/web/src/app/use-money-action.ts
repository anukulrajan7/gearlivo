import { useRef, useState } from 'react';
import type { Slice2Command, Slice2Outcome } from '@gearlivo/sdk';
import { useSdk } from '@gearlivo/sdk/react';
import type { Failure } from './errors.ts';
import { failureOfSlice2 } from './use-rental-action.ts';

// Command ids whose outcome is unknown, per app session, so they survive a closed dialog and a change of page.
const unanswered = new WeakMap<object, Map<string, string>>();

export interface MoneyAction<P> {
  readonly pending: boolean;
  readonly failure: Failure | undefined;
  /** True while an attempt for this scope was sent and no answer came back. */
  hasUnanswered(scope: string): boolean;
  /** `undefined` when an attempt is already in flight and nothing was sent. */
  run(scope: string, payload: P): Promise<Slice2Outcome | undefined>;
  clear(): void;
}

function failureOfMoney(outcome: Slice2Outcome): Failure | undefined {
  if (outcome.kind === 'network-error' || outcome.kind === 'transient') return { kind: 'unavailable', copyKey: 'rf.money.noAnswer' };
  const failure = failureOfSlice2(outcome);
  if (failure?.problem?.code === 'IDEMPOTENCY_KEY_REUSED') return { ...failure, copyKey: 'rf.money.earlierAttempt' };
  return failure;
}

// RF-052, RF-019, CMD-010. A rejection means nothing was recorded and the server keeps the rejection under that id, so the next attempt takes a new id.
// No answer means it may have been recorded: the id is kept even if the form is edited. The same payload then returns the first result, and a changed one
// is refused (IDEMPOTENCY_KEY_REUSED) when the first attempt was recorded. Either way one id records money at most once.
export function useMoneyAction<P>(command: Slice2Command<P>): MoneyAction<P> {
  const { commands } = useSdk();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure | undefined>(undefined);

  function ids(): Map<string, string> {
    const found = unanswered.get(commands) ?? new Map<string, string>();
    unanswered.set(commands, found);
    return found;
  }

  async function run(scope: string, payload: P): Promise<Slice2Outcome | undefined> {
    if (inFlight.current) return undefined;
    inFlight.current = true;
    setPending(true);
    setFailure(undefined);
    const commandId = ids().get(scope);
    try {
      const outcome = await command(payload, commandId === undefined ? undefined : { commandId });
      if (outcome.kind === 'committed' || outcome.kind === 'rejected') ids().delete(scope);
      else if ('commandId' in outcome) ids().set(scope, outcome.commandId);
      setFailure(failureOfMoney(outcome));
      return outcome;
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return { pending, failure, run, hasUnanswered: (scope) => ids().has(scope), clear: () => { setFailure(undefined); } };
}
