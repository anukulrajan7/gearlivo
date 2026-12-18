import { memoizeLast } from '../memoize.ts';
import { num, text, textOrNull } from '../rows.ts';
import type { Row } from '../sync-adapter.ts';
import { parseJson } from './json.ts';

export interface ActionItem {
  readonly id: string;
  readonly type: string;
  readonly state: string;
  readonly rentalId: string | null;
  readonly assetId: string | null;
  readonly assigneeId: string | null;
  readonly dueAt: string | null;
  readonly blockedReason: string | null;
  readonly lineCount: number;
  readonly rowVersion: number;
  readonly createdAt: string;
}

export interface ActionLine {
  readonly id: string;
  readonly rentalLineId: string;
  readonly removed: boolean;
  readonly lineStatus: string | null;
  readonly businessId: string | null;
  readonly serial: string | null;
  readonly modelName: string | null;
  readonly recipientId: string | null;
  // The recipient name only, never a contact (CUR-029).
  readonly recipientName: string | null;
}

export interface ActionEvent {
  readonly id: string;
  readonly seq: number;
  readonly kind: string;
  readonly actorId: string | null;
  readonly fromState: string | null;
  readonly toState: string | null;
  // Null on a warehouse or technician device (SA-051); a malformed value reads as absent.
  readonly effect: unknown;
  readonly occurredAt: string;
}

export interface ActionNote {
  readonly id: string;
  readonly eventId: string;
  readonly authorId: string | null;
  readonly body: string;
  readonly createdAt: string;
}

export interface ActionEvidence {
  readonly id: string;
  readonly kind: string;
  readonly step: string;
  readonly status: string;
  readonly checklistItem: string | null;
  readonly rentalLineId: string | null;
  readonly assetId: string | null;
  readonly capturedAt: string | null;
}

export interface ActionDetail extends ActionItem {
  readonly lines: readonly ActionLine[];
  readonly events: readonly ActionEvent[];
  readonly notes: readonly ActionNote[];
  readonly evidence: readonly ActionEvidence[];
}

export interface ActionProgress {
  readonly done: number;
  readonly total: number;
  readonly complete: boolean;
}

export function toActionItem(row: Row): ActionItem {
  return {
    id: text(row, 'id') ?? '',
    type: text(row, 'type') ?? '',
    state: text(row, 'state') ?? '',
    rentalId: textOrNull(row, 'rental_id'),
    assetId: textOrNull(row, 'asset_id'),
    assigneeId: textOrNull(row, 'assignee_id'),
    dueAt: textOrNull(row, 'due_at'),
    blockedReason: textOrNull(row, 'blocked_reason'),
    lineCount: num(row, 'line_count') ?? 0,
    rowVersion: num(row, 'row_version') ?? 0,
    createdAt: text(row, 'created_at') ?? '',
  };
}

export const selectActionList: (rows: readonly Row[]) => readonly ActionItem[] = memoizeLast((rows: readonly Row[]) => rows.map(toActionItem));

export function toActionLine(row: Row): ActionLine {
  return {
    id: text(row, 'id') ?? '',
    rentalLineId: text(row, 'rental_line_id') ?? '',
    removed: text(row, 'removed_at') !== undefined,
    lineStatus: textOrNull(row, 'line_status'),
    businessId: textOrNull(row, 'business_id'),
    serial: textOrNull(row, 'serial'),
    modelName: textOrNull(row, 'model_name'),
    recipientId: textOrNull(row, 'recipient_id'),
    recipientName: textOrNull(row, 'recipient_name'),
  };
}

export function toActionEvent(row: Row): ActionEvent {
  return {
    id: text(row, 'id') ?? '',
    seq: num(row, 'seq') ?? 0,
    kind: text(row, 'kind') ?? '',
    actorId: textOrNull(row, 'actor_id'),
    fromState: textOrNull(row, 'from_state'),
    toState: textOrNull(row, 'to_state'),
    effect: parseJson(row['effect_ref']) ?? null,
    occurredAt: text(row, 'occurred_at') ?? '',
  };
}

export function toActionNote(row: Row): ActionNote {
  return { id: text(row, 'id') ?? '', eventId: text(row, 'event_id') ?? '', authorId: textOrNull(row, 'author_id'), body: text(row, 'body') ?? '', createdAt: text(row, 'created_at') ?? '' };
}

export function toActionEvidence(row: Row): ActionEvidence {
  return {
    id: text(row, 'id') ?? '',
    kind: text(row, 'kind') ?? '',
    step: text(row, 'step') ?? '',
    status: text(row, 'status') ?? '',
    checklistItem: textOrNull(row, 'checklist_item'),
    rentalLineId: textOrNull(row, 'rental_line_id'),
    assetId: textOrNull(row, 'asset_id'),
    capturedAt: textOrNull(row, 'captured_at'),
  };
}

export function selectActionDetail(action: readonly Row[], lines: readonly Row[], events: readonly Row[], notes: readonly Row[], evidence: readonly Row[]): ActionDetail | undefined {
  const row = action[0];
  return row ? { ...toActionItem(row), lines: lines.map(toActionLine), events: events.map(toActionEvent), notes: notes.map(toActionNote), evidence: evidence.map(toActionEvidence) } : undefined;
}

const lineDone: Readonly<Record<string, readonly string[]>> = {
  DELIVER: ['out', 'returned'],
  COLLECT: ['returned'],
  RETURN: ['returned'],
};

// SA-013: a DELIVER, COLLECT or RETURN is done line by line (the line left or came back); an INSPECT has no lines and is done once a stored inspection item exists.
export function selectActionProgress(type: string, lines: readonly ActionLine[], evidence: readonly ActionEvidence[]): ActionProgress {
  const done = lineDone[type];
  if (done === undefined) {
    const stored = evidence.some((item) => item.step === 'inspection' && item.status === 'stored');
    return { done: stored ? 1 : 0, total: 1, complete: stored };
  }
  const active = lines.filter((line) => !line.removed);
  const finished = active.filter((line) => line.lineStatus !== null && done.includes(line.lineStatus)).length;
  return { done: finished, total: active.length, complete: active.length > 0 && finished === active.length };
}
