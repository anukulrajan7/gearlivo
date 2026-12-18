import type { Problem } from '@gearlivo/contracts';

// GP-044, GP-078: what the counter screen knows about one line of a DELIVER. Nothing is queued on the web (GP-064), so every state here is a server answer, never a promise.
export type ScanState =
  | { readonly kind: 'waiting' }
  | { readonly kind: 'saving' }
  | { readonly kind: 'scanned'; readonly scanId: string }
  | { readonly kind: 'rejected'; readonly problem: Problem };

export type AckState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'saving' }
  | { readonly kind: 'done' }
  | { readonly kind: 'rejected'; readonly problem: Problem };

export type AccessoryAnswerValue = 'packed' | 'missing';

export interface LineProgress {
  readonly scan: ScanState;
  readonly answers: Readonly<Record<string, AccessoryAnswerValue>>;
  readonly recorded: boolean;
  readonly waived: readonly string[];
  readonly ack: AckState;
}

export const freshLine: LineProgress = { scan: { kind: 'waiting' }, answers: {}, recorded: false, waived: [], ack: { kind: 'idle' } };

export type LineEvent =
  | { readonly kind: 'scanSaving' }
  | { readonly kind: 'scanned'; readonly scanId: string }
  | { readonly kind: 'scanRejected'; readonly problem: Problem }
  | { readonly kind: 'removed' }
  | { readonly kind: 'answered'; readonly name: string; readonly answer: AccessoryAnswerValue }
  | { readonly kind: 'recorded' }
  | { readonly kind: 'waived'; readonly name: string }
  | { readonly kind: 'ack'; readonly state: AckState };

// GP-080: a removed scan takes its accessory answers, waivers and acknowledgement attempt with it; the server ignores records made before the latest scan, so the screen shows them as not done.
export function reduceLine(line: LineProgress, event: LineEvent): LineProgress {
  switch (event.kind) {
    case 'scanSaving':
      return { ...line, scan: { kind: 'saving' } };
    case 'scanned':
      return { ...line, scan: { kind: 'scanned', scanId: event.scanId } };
    case 'scanRejected':
      return { ...line, scan: { kind: 'rejected', problem: event.problem } };
    case 'removed':
      return freshLine;
    case 'answered':
      return { ...line, answers: { ...line.answers, [event.name]: event.answer }, recorded: false };
    case 'recorded':
      return { ...line, recorded: true };
    case 'waived':
      return line.waived.includes(event.name) ? line : { ...line, waived: [...line.waived, event.name] };
    case 'ack':
      return { ...line, ack: event.state };
  }
}

export function allAnswered(line: LineProgress, required: readonly string[]): boolean {
  return required.every((name) => line.answers[name] !== undefined);
}

export function unresolvedItems(line: LineProgress, required: readonly string[]): readonly string[] {
  return required.filter((name) => line.answers[name] === 'missing' && !line.waived.includes(name));
}

// GP-012, GP-072: a scanned line is checked once every accessory is answered, recorded, and each missing one is waived.
export function lineChecked(line: LineProgress, required: readonly string[]): boolean {
  if (line.scan.kind !== 'scanned') return false;
  if (required.length === 0) return true;
  return allAnswered(line, required) && line.recorded && unresolvedItems(line, required).length === 0;
}

// GP-010: a serial is compared without case, spaces and hyphens, as the server compares serial_key.
export function serialKey(value: string): string {
  return value.toUpperCase().replace(/[\s-]/g, '');
}

export function lastFour(serial: string | null): string {
  return serial === null ? '' : serial.slice(-4);
}
