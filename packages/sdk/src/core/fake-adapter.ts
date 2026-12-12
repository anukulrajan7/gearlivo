import { createStore } from './store.ts';
import type { MutableStore, Store } from './store.ts';
import type { QueueEntry, QueuePatch, QueueRow, Row, SqlParam, SyncAdapter, SyncAuth, SyncStatus } from './sync-adapter.ts';

export interface FakeAdapter extends SyncAdapter {
  readonly connectedWith: SyncAuth[];
  setStatus(patch: Partial<SyncStatus>): void;
  upsertRow(table: string, row: Row): void;
  onQuery(match: RegExp, produce: (sql: string, params: readonly SqlParam[]) => readonly Row[]): void;
}

// Understands the probe query of probes/queries (SELECT 1 ... FROM <table> WHERE id = ? [AND row_version >= ?]) and any registered handler.
const probePattern = /^SELECT 1 AS present FROM (\w+) WHERE id = \?(?: AND row_version >= \?)? LIMIT 1$/;

export function createFakeAdapter(): FakeAdapter {
  const tables = new Map<string, Row[]>();
  const handlers: { match: RegExp; produce: (sql: string, params: readonly SqlParam[]) => readonly Row[] }[] = [];
  const watches: { sql: string; params: readonly SqlParam[]; store: MutableStore<readonly Row[] | undefined> }[] = [];
  const status = createStore<SyncStatus>({ connected: true, syncing: false, hasSynced: true, lastSyncedAt: undefined });
  const queueRows = createStore<readonly QueueRow[] | undefined>([]);
  let seq = 0;
  const connectedWith: SyncAuth[] = [];

  function evaluate(sql: string, params: readonly SqlParam[]): readonly Row[] {
    const probe = probePattern.exec(sql);
    if (probe?.[1]) {
      const [id, minVersion] = params;
      const found = (tables.get(probe[1]) ?? []).some((row) => row['id'] === id && (minVersion === undefined || Number(row['row_version'] ?? Infinity) >= Number(minVersion)));
      return found ? [{ present: 1 }] : [];
    }
    for (const handler of handlers) if (handler.match.test(sql)) return handler.produce(sql, params);
    return [];
  }

  function refresh(): void {
    for (const watch of watches) watch.store.set(evaluate(watch.sql, watch.params));
  }

  const current = (): readonly QueueRow[] => queueRows.getSnapshot() ?? [];

  return {
    connectedWith,
    queue: {
      rows: queueRows,
      list: () => Promise.resolve(current()),
      patch(commandId: string, patch: QueuePatch) {
        queueRows.set(current().map((row) => (row.commandId === commandId ? { ...row, ...patch } : row)));
        return Promise.resolve();
      },
      remove(commandId: string) {
        queueRows.set(current().filter((row) => row.commandId !== commandId));
        return Promise.resolve();
      },
    },
    connect(auth) {
      connectedWith.push(auth);
      return Promise.resolve();
    },
    watch(sql, params = []): Store<readonly Row[] | undefined> {
      const store = createStore<readonly Row[] | undefined>(evaluate(sql, params));
      watches.push({ sql, params, store });
      return store;
    },
    enqueueCommand(entry: QueueEntry) {
      seq += 1;
      queueRows.set([...current(), { ...entry, seq, status: 'queued', committed: false, result: null, problem: null, attempts: 0 }]);
      return Promise.resolve();
    },
    status: () => status,
    disconnect() {
      tables.clear();
      queueRows.set([]);
      return Promise.resolve();
    },
    setStatus(patch) {
      status.set({ ...status.getSnapshot(), ...patch });
    },
    upsertRow(table, row) {
      const rows = (tables.get(table) ?? []).filter((r) => r['id'] !== row['id']);
      tables.set(table, [...rows, row]);
      refresh();
    },
    onQuery(match, produce) {
      handlers.push({ match, produce });
      refresh();
    },
  };
}
