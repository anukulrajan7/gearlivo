import type { Problem } from '@gearlivo/contracts';
import { createStore } from '../store.ts';
import type { Store } from '../store.ts';
import type { QueueRow } from '../sync-adapter.ts';

// CMD-014: pending (online wait) -> queued -> synced | rejected. synced needs the server commit AND the replica rows.
export type CommandStatus = 'pending' | 'queued' | 'synced' | 'rejected';

export interface CommandState {
  readonly commandId: string;
  readonly type: string;
  readonly status: CommandStatus;
  readonly committed: boolean;
  readonly problem: Problem | undefined;
}

export type StatusEvent =
  | { readonly kind: 'committed' }
  | { readonly kind: 'rows-arrived' }
  | { readonly kind: 'rejected'; readonly problem: Problem };

export function initialState(commandId: string, type: string, mode: 'online' | 'queued'): CommandState {
  return { commandId, type, status: mode === 'online' ? 'pending' : 'queued', committed: false, problem: undefined };
}

export function stateFromQueueRow(row: QueueRow): CommandState {
  return { commandId: row.commandId, type: row.type, status: row.status, committed: row.committed, problem: row.problem ?? undefined };
}

export function reduceStatus(state: CommandState, event: StatusEvent): CommandState {
  if (state.status === 'synced' || state.status === 'rejected') return state;
  switch (event.kind) {
    case 'committed':
      return { ...state, committed: true };
    case 'rows-arrived':
      return state.committed ? { ...state, status: 'synced' } : state;
    case 'rejected':
      return { ...state, status: 'rejected', problem: event.problem };
  }
}

export interface StatusBook extends Store<ReadonlyMap<string, CommandState>> {
  readonly get: (commandId: string) => CommandState | undefined;
  readonly begin: (commandId: string, type: string, mode: 'online' | 'queued') => void;
  readonly apply: (commandId: string, event: StatusEvent) => void;
  readonly forget: (commandId: string) => void;
  readonly hydrate: (rows: readonly QueueRow[]) => void;
  readonly changes: readonly StatusChange[];
}

export interface StatusChange {
  readonly commandId: string;
  readonly status: CommandStatus;
  readonly at: number;
}

export function createStatusBook(now: () => number = () => 0): StatusBook {
  const store = createStore<ReadonlyMap<string, CommandState>>(new Map());
  const changes: StatusChange[] = [];
  const put = (state: CommandState): void => {
    const next = new Map(store.getSnapshot());
    next.set(state.commandId, state);
    store.set(next);
  };
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    changes,
    get: (commandId) => store.getSnapshot().get(commandId),
    begin: (commandId, type, mode) => {
      put(initialState(commandId, type, mode));
    },
    apply(commandId, event) {
      const current = store.getSnapshot().get(commandId);
      if (!current) return;
      const next = reduceStatus(current, event);
      if (next === current) return;
      put(next);
      if (next.status !== current.status) changes.push({ commandId, status: next.status, at: now() });
    },
    forget(commandId) {
      const next = new Map(store.getSnapshot());
      next.delete(commandId);
      store.set(next);
    },
    // CMD-041: the cold start renders statuses from the local queue before any network call.
    hydrate(rows) {
      const next = new Map(store.getSnapshot());
      for (const row of rows) next.set(row.commandId, stateFromQueueRow(row));
      store.set(next);
    },
  };
}

export interface AnnouncementEvent {
  readonly commandId: string;
  readonly status: CommandStatus;
  readonly at: number;
}

export type Announcement =
  | { readonly kind: 'single'; readonly commandId: string; readonly status: CommandStatus }
  | { readonly kind: 'merged'; readonly count: number; readonly status: CommandStatus };

export const announcementWindowMs = 1000;

// CMD-036: changes arriving within 1 second of the first one in a group merge into one announcement.
export function mergeAnnouncements(events: readonly AnnouncementEvent[], windowMs: number = announcementWindowMs): Announcement[] {
  const sorted = [...events].sort((a, b) => a.at - b.at);
  const groups: AnnouncementEvent[][] = [];
  for (const event of sorted) {
    const group = groups.at(-1);
    const start = group?.[0];
    if (group && start && event.at - start.at <= windowMs) group.push(event);
    else groups.push([event]);
  }
  return groups.map((group): Announcement => {
    const first = group[0];
    if (!first) throw new Error('empty announcement group');
    if (group.length === 1) return { kind: 'single', commandId: first.commandId, status: first.status };
    const status = group.every((e) => e.status === first.status) ? first.status : 'synced';
    return { kind: 'merged', count: group.length, status };
  });
}
