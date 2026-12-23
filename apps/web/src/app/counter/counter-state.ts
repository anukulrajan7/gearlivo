import type { Problem } from '@gearlivo/contracts';
import type { Attempt as CommandAttempt } from '../command-attempt.ts';

// GP-044, GP-078: what the counter screen knows about one line of a DELIVER. Nothing is queued on the web (GP-064), so every state here is a server answer, never a promise.
export type ScanState =
  | { readonly kind: 'waiting' }
  | { readonly kind: 'saving' }
  // GP-080, EVD-031: `at` is the client time of the scan the server will compare photos against. It is undefined when the server answered with a scan it already had.
  | { readonly kind: 'scanned'; readonly scanId: string; readonly at: string | undefined }
  | { readonly kind: 'rejected'; readonly problem: Problem };

export type AckState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'saving' }
  | { readonly kind: 'done' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'refused-repeat' }
  | { readonly kind: 'rejected'; readonly problem: Problem };

export type AccessoryAnswerValue = 'packed' | 'missing';

export interface LineProgress {
  readonly scan: ScanState;
  readonly answers: Readonly<Record<string, AccessoryAnswerValue>>;
  readonly recorded: boolean;
  readonly waived: readonly string[];
  readonly ack: AckState;
  // CMD-010, GP-065: the attempts without a final answer, by command key. A retry of the same action sends the same command_id again.
  readonly commandIds: Readonly<Record<string, Attempt>>;
}

// The same command_id must carry the same payload, so the first attempt's client time is kept with its id.
export interface Attempt extends CommandAttempt {
  readonly occurredAt: string;
}

export const freshLine: LineProgress = { scan: { kind: 'waiting' }, answers: {}, recorded: false, waived: [], ack: { kind: 'idle' }, commandIds: {} };

export const commandKey = {
  scan: (serial: string, method: string): string => `scan|${serial}|${method}`,
  remove: (scanId: string): string => `remove|${scanId}`,
  record: (items: readonly { readonly name: string; readonly answer: string }[]): string => `record|${items.map((item) => `${item.name}=${item.answer}`).join(',')}`,
  waive: (name: string, reason: string): string => `waive|${name}|${reason}`,
  ack: (signer: string, acceptTerms: boolean): string => `ack|${signer}|${String(acceptTerms)}`,
} as const;

export type LineEvent =
  | { readonly kind: 'scanSaving' }
  | { readonly kind: 'scanned'; readonly scanId: string; readonly at: string | undefined }
  | { readonly kind: 'scanFailed' }
  | { readonly kind: 'scanRejected'; readonly problem: Problem }
  | { readonly kind: 'removed' }
  | { readonly kind: 'answered'; readonly name: string; readonly answer: AccessoryAnswerValue }
  | { readonly kind: 'recorded' }
  | { readonly kind: 'waived'; readonly name: string }
  | { readonly kind: 'ack'; readonly state: AckState }
  | { readonly kind: 'idKept'; readonly key: string; readonly attempt: Attempt }
  | { readonly kind: 'idSettled'; readonly key: string };

// GP-080: a removed scan takes its accessory answers, waivers and acknowledgement attempt with it; the server ignores records made before the latest scan, so the screen shows them as not done.
export function reduceLine(line: LineProgress, event: LineEvent): LineProgress {
  switch (event.kind) {
    case 'scanSaving':
      return { ...line, scan: { kind: 'saving' } };
    case 'scanned':
      return { ...line, scan: { kind: 'scanned', scanId: event.scanId, at: event.at } };
    case 'scanFailed':
      return { ...line, scan: { kind: 'waiting' } };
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
    case 'idKept':
      return { ...line, commandIds: { ...line.commandIds, [event.key]: event.attempt } };
    case 'idSettled':
      return { ...line, commandIds: Object.fromEntries(Object.entries(line.commandIds).filter(([key]) => key !== event.key)) };
  }
}

// GP-080, EVD-031: a stored photo counts toward a scan only when it was captured after that scan. Without a scan time (the server kept an earlier scan) every stored photo counts.
export function photosAfterScan(items: readonly { readonly status: string; readonly capturedAt: string | null }[], scanAt: string | undefined): number {
  const after = scanAt === undefined ? Number.NEGATIVE_INFINITY : Date.parse(scanAt);
  return items.filter((item) => item.status === 'stored' && (scanAt === undefined || (item.capturedAt !== null && Date.parse(item.capturedAt) > after))).length;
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
