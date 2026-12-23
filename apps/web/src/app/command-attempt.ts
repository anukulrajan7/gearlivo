import type { Problem } from '@gearlivo/contracts';
import type { Slice2Outcome, SubmitOutcome } from '@gearlivo/sdk';

/** A send that may already be recorded was refused as a whole request, so it is still unanswered. */
export interface RefusedRepeat {
  readonly kind: 'refused-repeat';
  readonly commandId: string;
  readonly problem: Problem;
}

/** A command that was given an id and has no final answer. */
export interface Attempt {
  readonly commandId: string;
  /** A send of it got no answer. */
  readonly mayBeRecorded: boolean;
}

// CMD-008, CMD-010, RF-052: what an answer says about a command and its id. Only a commit, or a rejection of the command itself, is final.
// No answer means it may be recorded. A refusal of the whole request never reached the command, so after that it says nothing about the earlier send.
export function readSend<O extends SubmitOutcome | Slice2Outcome>(outcome: O, prior: Attempt | undefined): { readonly answer: O | RefusedRepeat; readonly attempt: Attempt | undefined } {
  if (outcome.kind === 'rejected' && outcome.wholeRequest === true && prior?.mayBeRecorded === true) {
    return { answer: { kind: 'refused-repeat', commandId: outcome.commandId, problem: outcome.problem }, attempt: prior };
  }
  if (outcome.kind === 'committed' || outcome.kind === 'rejected' || outcome.kind === 'queued') return { answer: outcome, attempt: undefined };
  // No id: nothing was sent.
  if (!('commandId' in outcome)) return { answer: outcome, attempt: prior };
  const mayBeRecorded = prior?.mayBeRecorded === true || outcome.kind === 'network-error' || outcome.kind === 'transient';
  return { answer: outcome, attempt: { commandId: outcome.commandId, mayBeRecorded } };
}
