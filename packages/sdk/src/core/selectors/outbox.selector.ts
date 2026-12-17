import type { Problem } from '@gearlivo/contracts';
import { ageFrom } from '../clock-offset.ts';
import type { Age } from '../clock-offset.ts';
import { isHeld } from '../commands/queue.ts';
import { memoizeLast } from '../memoize.ts';
import type { QueueRow } from '../sync-adapter.ts';

export interface OutboxItem {
  readonly commandId: string;
  readonly type: string;
  readonly status: 'queued' | 'rejected';
  readonly targetKey: string;
  readonly age: Age;
  readonly problem: Problem | undefined;
  readonly createdAtMs: number;
}

export interface OutboxGroup {
  readonly targetKey: string;
  readonly items: readonly OutboxItem[];
}

export interface OutboxSection {
  readonly kind: 'needs-attention' | 'waiting';
  readonly titleKey: string;
  readonly groups: readonly OutboxGroup[];
}

export interface Outbox {
  readonly sections: readonly OutboxSection[];
  readonly held: readonly OutboxItem[];
  readonly count: number;
}

export interface OutboxContext {
  readonly nowMs: number;
  readonly offsetMs: number | undefined;
  readonly actorId: string | undefined;
}

const targetFields = ['asset_id', 'assetId', 'model_id', 'modelId', 'memberId', 'inviteId', 'rental_id'] as const;

function targetOf(row: QueueRow): string {
  const payload = row.payload;
  if (typeof payload === 'object' && payload !== null) {
    for (const field of targetFields) {
      const value = (payload as Record<string, unknown>)[field];
      if (typeof value === 'string') return `${field}:${value}`;
    }
  }
  return `type:${row.type}`;
}

function toItem(row: QueueRow, context: OutboxContext): OutboxItem {
  return {
    commandId: row.commandId,
    type: row.type,
    status: row.status,
    targetKey: targetOf(row),
    age: ageFrom(row.clientCreatedAt, context.nowMs, context.offsetMs, row.createdOffsetMs ?? undefined),
    problem: row.problem ?? undefined,
    createdAtMs: Date.parse(row.clientCreatedAt),
  };
}

// CMD-037: rejected first, then queued. Inside a section, groups by target record ordered by their oldest item, items in creation order.
function section(kind: OutboxSection['kind'], titleKey: string, items: readonly OutboxItem[], order: ReadonlyMap<string, number>): OutboxSection {
  const groups = new Map<string, OutboxItem[]>();
  for (const item of [...items].sort((a, b) => (order.get(a.commandId) ?? 0) - (order.get(b.commandId) ?? 0))) {
    groups.set(item.targetKey, [...(groups.get(item.targetKey) ?? []), item]);
  }
  const ordered = [...groups.entries()].map(([targetKey, groupItems]): OutboxGroup => ({ targetKey, items: groupItems }));
  ordered.sort((a, b) => Math.min(...a.items.map((i) => i.createdAtMs)) - Math.min(...b.items.map((i) => i.createdAtMs)));
  return { kind, titleKey, groups: ordered };
}

export const selectOutbox: (rows: readonly QueueRow[], context: OutboxContext) => Outbox = memoizeLast(
  (rows: readonly QueueRow[], context: OutboxContext): Outbox => {
    const scope = context.actorId === undefined ? undefined : { userId: context.actorId, orgId: undefined };
    const mine = rows.filter((row) => scope === undefined || !isHeld(row, scope));
    const heldRows = rows.filter((row) => scope !== undefined && isHeld(row, scope));
    const order = new Map(rows.map((row) => [row.commandId, row.seq]));
    const rejected = mine.filter((row) => row.status === 'rejected').map((row) => toItem(row, context));
    const waiting = mine.filter((row) => row.status === 'queued').map((row) => toItem(row, context));
    const sections: OutboxSection[] = [];
    if (rejected.length > 0) sections.push(section('needs-attention', 'cmd.outbox.needsAttention', rejected, order));
    if (waiting.length > 0) sections.push(section('waiting', 'cmd.outbox.waiting', waiting, order));
    return { sections, held: heldRows.map((row) => toItem(row, context)), count: rows.length };
  },
);
