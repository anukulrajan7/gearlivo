import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react';
import type { Problem } from '@gearlivo/contracts';
import type { Slice2Command, Slice2Outcome } from '@gearlivo/sdk';
import { useSdk } from '@gearlivo/sdk/react';
import type { Failure } from './errors.ts';
import { failureOfSlice2 } from './use-rental-action.ts';

export interface MoneyAttempt<P> {
  readonly commandId: string;
  readonly payload: P;
}

interface Session {
  // Attempts with no answer yet, per app session, so they survive a closed dialog and a change of page. They do not survive a reload.
  readonly attempts: Map<string, MoneyAttempt<unknown>>;
  /** How many sends are in flight per scope, from any page. */
  readonly sending: Map<string, number>;
  readonly answers: Map<string, Slice2Outcome>;
  readonly waiting: Map<string, Set<(outcome: Slice2Outcome, answered: boolean) => void>>;
  readonly watchers: Set<() => void>;
  version: number;
}

const sessions = new WeakMap<object, Session>();

function sessionOf(commands: object): Session {
  const found = sessions.get(commands) ?? { attempts: new Map(), sending: new Map(), answers: new Map(), waiting: new Map(), watchers: new Set(), version: 0 };
  sessions.set(commands, found);
  return found;
}

function countSending(session: Session, scope: string, change: 1 | -1): void {
  session.sending.set(scope, (session.sending.get(scope) ?? 0) + change);
  session.version += 1;
  for (const watcher of session.watchers) watcher();
}

function useSession(): Session {
  const { commands } = useSdk();
  const session = sessionOf(commands);
  useSyncExternalStore(
    (watcher) => {
      session.watchers.add(watcher);
      return () => {
        session.watchers.delete(watcher);
      };
    },
    () => session.version,
  );
  return session;
}

/** Calls `listener` when the attempt with this command_id is answered, whichever form or page sent it, or `unanswered` when a send ends without an answer. */
export function useMoneyAnswer(commandId: string | undefined, listener: (outcome: Slice2Outcome) => void, unanswered: () => void): void {
  const session = useSession();
  const answered = useEffectEvent(listener);
  const lost = useEffectEvent(unanswered);
  useEffect(() => {
    if (commandId === undefined) return undefined;
    const waiter = (outcome: Slice2Outcome, settled: boolean): void => {
      if (settled) answered(outcome);
      else lost();
    };
    const waiters = session.waiting.get(commandId) ?? new Set();
    session.waiting.set(commandId, waiters.add(waiter));
    const already = session.answers.get(commandId);
    if (already !== undefined) queueMicrotask(() => { if (waiters.has(waiter)) waiter(already, true); });
    return () => {
      waiters.delete(waiter);
    };
  }, [session, commandId]);
}

/** `refused-repeat`: a later send of an unanswered attempt was refused as a whole request, so the attempt is still unanswered. */
export type MoneyOutcome = Slice2Outcome | { readonly kind: 'refused-repeat'; readonly commandId: string; readonly problem: Problem };

export interface MoneyAction<P> {
  /** A send from this form's hook is in flight, whatever its scope. */
  readonly busy: boolean;
  /** This form's hook has a send in flight for this scope. */
  pendingFor(scope: string): boolean;
  /** A send for this scope is in flight from any page, also one that was left and opened again. */
  sendingFor(scope: string): boolean;
  /** The last failure, only for the scope that sent the command. */
  failureFor(scope: string): Failure | undefined;
  /** Why a form for this scope cannot send yet: another entry is still in flight. */
  waitingKeyFor(scope: string): string | undefined;
  /** The attempt for this scope that was sent and has not been answered. A new form must ask about it before it sends anything (RF-052). */
  unansweredFor(scope: string): MoneyAttempt<P> | undefined;
  /** `undefined` when an attempt is already in flight and nothing was sent. */
  run(scope: string, payload: P): Promise<MoneyOutcome | undefined>;
  /** Sends exactly what was sent before, under the same id, so the server records it at most once. */
  repeat(scope: string, attempt: MoneyAttempt<P>): Promise<MoneyOutcome | undefined>;
  /** The user says the next entry is a different one, so it gets its own id. The unanswered attempt is kept until that entry is sent. `clear` cancels this. */
  startNew(scope: string): void;
  clear(): void;
}

export function failureOfMoney(outcome: MoneyOutcome): Failure | undefined {
  if (outcome.kind === 'refused-repeat') return { kind: 'unavailable', copyKey: 'rf.money.refusedRepeat' };
  if (outcome.kind === 'network-error' || outcome.kind === 'transient') return { kind: 'unavailable', copyKey: 'rf.money.noAnswer' };
  const failure = failureOfSlice2(outcome);
  if (failure?.problem?.code === 'IDEMPOTENCY_KEY_REUSED') return { ...failure, copyKey: 'rf.money.earlierAttempt' };
  return failure;
}

// RF-052, RF-019, CMD-010. The id is stored before the command is sent, because the user may leave the page while it hangs.
// A rejection means nothing was recorded and the server keeps the rejection under that id, so the next attempt takes a new id.
// No answer means it may have been recorded: the id is kept even if the open form is edited. The same payload then returns the first result, and a changed
// one is refused (IDEMPOTENCY_KEY_REUSED) when the first attempt was recorded. Either way one id records money at most once.
// A repeat refused as a whole request never reached the command (CMD-008), so it is no answer either.
export function useMoneyAction<P>(command: Slice2Command<P>): MoneyAction<P> {
  const { commands } = useSdk();
  const session = useSession();
  const inFlight = useRef(false);
  const newEntry = useRef<string | undefined>(undefined);
  const [busyScope, setBusyScope] = useState<string | undefined>(undefined);
  const [failed, setFailed] = useState<{ readonly scope: string; readonly failure: Failure } | undefined>(undefined);
  const { attempts } = session;

  const pendingFor = (scope: string): boolean => busyScope === scope;

  async function send(scope: string, attempt: MoneyAttempt<P>, repeated: boolean, replaced?: MoneyAttempt<unknown>): Promise<MoneyOutcome | undefined> {
    if (inFlight.current) return undefined;
    inFlight.current = true;
    setBusyScope(scope);
    setFailed(undefined);
    session.answers.delete(attempt.commandId);
    attempts.set(scope, attempt);
    countSending(session, scope, 1);
    try {
      const outcome = await command(attempt.payload, { commandId: attempt.commandId });
      const refusedRepeat = repeated && outcome.kind === 'rejected' && outcome.wholeRequest === true ? outcome : undefined;
      const answered = outcome.kind === 'committed' || (outcome.kind === 'rejected' && refusedRepeat === undefined);
      const unknown = outcome.kind === 'network-error' || outcome.kind === 'transient';
      // Any other outcome was never carried out, but an earlier send under the same id may have been.
      const settled = answered || (!unknown && !repeated);
      // A late answer must not remove a newer attempt.
      if (settled && attempts.get(scope)?.commandId === attempt.commandId) {
        // A refused new entry recorded nothing, so the attempt it stood in for is still the one without an answer.
        if (replaced !== undefined && outcome.kind !== 'committed') attempts.set(scope, replaced);
        else attempts.delete(scope);
      }
      if (outcome.kind === 'committed' || !settled) newEntry.current = undefined;
      const result: MoneyOutcome = refusedRepeat === undefined ? outcome : { kind: 'refused-repeat', commandId: refusedRepeat.commandId, problem: refusedRepeat.problem };
      const failure = failureOfMoney(result);
      setFailed(failure === undefined ? undefined : { scope, failure });
      if (settled) session.answers.set(attempt.commandId, outcome);
      for (const waiter of session.waiting.get(attempt.commandId) ?? []) waiter(outcome, settled);
      return result;
    } finally {
      inFlight.current = false;
      setBusyScope(undefined);
      countSending(session, scope, -1);
    }
  }

  return {
    busy: busyScope !== undefined,
    pendingFor,
    sendingFor: (scope) => (session.sending.get(scope) ?? 0) > 0,
    failureFor: (scope) => (failed?.scope === scope ? failed.failure : undefined),
    waitingKeyFor: (scope) => (busyScope !== undefined && busyScope !== scope ? 'rf.money.stillSending' : undefined),
    // A scope starts with the command type, so its payload is always this command's.
    unansweredFor: (scope) => attempts.get(scope) as MoneyAttempt<P> | undefined,
    run: (scope, payload) => {
      const kept = attempts.get(scope);
      const earlier = newEntry.current === scope ? undefined : kept;
      return send(scope, { commandId: earlier?.commandId ?? commands.newCommandId(), payload }, earlier !== undefined, earlier === undefined ? kept : undefined);
    },
    repeat: (scope, attempt) => send(scope, attempt, true),
    startNew: (scope) => {
      newEntry.current = scope;
    },
    clear: () => {
      newEntry.current = undefined;
      setFailed(undefined);
    },
  };
}
