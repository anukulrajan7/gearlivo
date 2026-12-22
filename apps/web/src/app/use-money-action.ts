import { useRef, useState } from 'react';
import type { Slice2Command, Slice2Outcome } from '@gearlivo/sdk';
import { useSdk } from '@gearlivo/sdk/react';
import type { Failure } from './errors.ts';
import { failureOfSlice2 } from './use-rental-action.ts';

export interface MoneyAttempt<P> {
  readonly commandId: string;
  readonly payload: P;
}

// Attempts with no answer yet, per app session, so they survive a closed dialog and a change of page. They do not survive a reload.
const unanswered = new WeakMap<object, Map<string, MoneyAttempt<unknown>>>();

export interface MoneyAction<P> {
  readonly pending: boolean;
  readonly failure: Failure | undefined;
  /** The attempt for this scope that was sent and has not been answered. A new form must ask about it before it sends anything (RF-052). */
  unansweredFor(scope: string): MoneyAttempt<P> | undefined;
  /** `undefined` when an attempt is already in flight and nothing was sent. */
  run(scope: string, payload: P): Promise<Slice2Outcome | undefined>;
  /** Sends exactly what was sent before, under the same id, so the server records it at most once. */
  repeat(scope: string, attempt: MoneyAttempt<P>): Promise<Slice2Outcome | undefined>;
  /** The user says the next entry is a different one, so it gets its own id. The unanswered attempt is kept until that entry is sent. `clear` cancels this. */
  startNew(scope: string): void;
  clear(): void;
}

function failureOfMoney(outcome: Slice2Outcome): Failure | undefined {
  if (outcome.kind === 'network-error' || outcome.kind === 'transient') return { kind: 'unavailable', copyKey: 'rf.money.noAnswer' };
  const failure = failureOfSlice2(outcome);
  if (failure?.problem?.code === 'IDEMPOTENCY_KEY_REUSED') return { ...failure, copyKey: 'rf.money.earlierAttempt' };
  return failure;
}

// RF-052, RF-019, CMD-010. The id is stored before the command is sent, because the user may leave the page while it hangs.
// A rejection means nothing was recorded and the server keeps the rejection under that id, so the next attempt takes a new id.
// No answer means it may have been recorded: the id is kept even if the open form is edited. The same payload then returns the first result, and a changed
// one is refused (IDEMPOTENCY_KEY_REUSED) when the first attempt was recorded. Either way one id records money at most once.
export function useMoneyAction<P>(command: Slice2Command<P>): MoneyAction<P> {
  const { commands } = useSdk();
  const inFlight = useRef(false);
  const newEntry = useRef<string | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure | undefined>(undefined);

  function attempts(): Map<string, MoneyAttempt<unknown>> {
    const found = unanswered.get(commands) ?? new Map<string, MoneyAttempt<unknown>>();
    unanswered.set(commands, found);
    return found;
  }

  async function send(scope: string, attempt: MoneyAttempt<P>, repeated: boolean, replaced?: MoneyAttempt<unknown>): Promise<Slice2Outcome | undefined> {
    if (inFlight.current) return undefined;
    inFlight.current = true;
    setPending(true);
    setFailure(undefined);
    attempts().set(scope, attempt);
    try {
      const outcome = await command(attempt.payload, { commandId: attempt.commandId });
      const answered = outcome.kind === 'committed' || outcome.kind === 'rejected';
      const unknown = outcome.kind === 'network-error' || outcome.kind === 'transient';
      // Any other outcome was never carried out, but an earlier send under the same id may have been.
      const settled = answered || (!unknown && !repeated);
      // A late answer must not remove a newer attempt.
      if (settled && attempts().get(scope)?.commandId === attempt.commandId) {
        // A refused new entry recorded nothing, so the attempt it stood in for is still the one without an answer.
        if (replaced !== undefined && outcome.kind !== 'committed') attempts().set(scope, replaced);
        else attempts().delete(scope);
      }
      if (outcome.kind === 'committed' || !settled) newEntry.current = undefined;
      setFailure(failureOfMoney(outcome));
      return outcome;
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return {
    pending,
    failure,
    // A scope starts with the command type, so its payload is always this command's.
    unansweredFor: (scope) => attempts().get(scope) as MoneyAttempt<P> | undefined,
    run: (scope, payload) => {
      const kept = attempts().get(scope);
      const earlier = newEntry.current === scope ? undefined : kept;
      return send(scope, { commandId: earlier?.commandId ?? commands.newCommandId(), payload }, earlier !== undefined, earlier === undefined ? kept : undefined);
    },
    repeat: (scope, attempt) => send(scope, attempt, true),
    startNew: (scope) => {
      newEntry.current = scope;
    },
    clear: () => {
      newEntry.current = undefined;
      setFailure(undefined);
    },
  };
}
