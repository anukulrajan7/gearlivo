import type { Row, SyncAdapter } from '@gearlivo/sdk';

export interface Query {
  readonly sql: string;
  readonly params: readonly (string | number | null)[];
}

// Runs a query the way the hooks do: through adapter.watch, resolving on the first result. Returns the rows and the elapsed milliseconds.
export function watchOnce(adapter: SyncAdapter, query: Query): Promise<{ rows: readonly Row[]; ms: number }> {
  const started = performance.now();
  const store = adapter.watch(query.sql, query.params);
  return new Promise((resolve) => {
    const finish = (): boolean => {
      const rows = store.getSnapshot();
      if (rows === undefined) return false;
      unsubscribe();
      resolve({ rows, ms: performance.now() - started });
      return true;
    };
    const unsubscribe = store.subscribe(() => {
      finish();
    });
    finish();
  });
}
