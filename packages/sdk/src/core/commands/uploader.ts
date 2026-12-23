import { batchResponseSchema, maxBatchSize } from '@gearlivo/contracts';
import type { Problem } from '@gearlivo/contracts';
import type { Clock } from '@gearlivo/domain';
import type { AppFlags } from '../app-flags.ts';
import type { SessionPort } from '../auth/session.ts';
import type { HttpResult, HttpTransport } from '../http.ts';
import type { ProbeFor } from '../probes.ts';
import { resultProbeFor } from '../probes.ts';
import type { MutableStore, Store } from '../store.ts';
import type { QueueRow, SyncAdapter } from '../sync-adapter.ts';
import { envelopeFromQueue, problemFor, routeFor } from './envelope.ts';
import { awaitRows, committedRows, probeOf, uploadable } from './queue.ts';
import { responseClass } from './response-class.ts';
import type { StatusBook } from './status.ts';

export const backoffBaseMs = 1000;
export const backoffCapMs = 60_000;
// A server (or a proxy in front of it) must not park the queue for hours with one header.
export const maxRetryAfterMs = 600_000;
// 404, 405, 409 and other unclassified answers: this many tries, then the uploader pauses and keeps the rows.
export const maxUnexpectedAttempts = 3;

export interface BackoffInput {
  readonly attempt: number;
  readonly random: () => number;
  readonly retryAfterMs?: number | undefined;
}

// Exponential backoff with equal jitter. Retry-After is a floor: the server asked us to wait at least that long (CMD-018).
export function backoffDelay(input: BackoffInput): number {
  const ceiling = Math.min(backoffCapMs, backoffBaseMs * 2 ** input.attempt);
  const jittered = Math.floor(ceiling / 2 + input.random() * (ceiling / 2));
  return Math.max(jittered, input.retryAfterMs ?? 0);
}

export function parseRetryAfter(header: string | undefined, now: Date): number | undefined {
  if (!header) return undefined;
  if (/^\d+$/.test(header)) return Math.min(maxRetryAfterMs, Number(header) * 1000);
  const date = Date.parse(header);
  return Number.isNaN(date) ? undefined : Math.min(maxRetryAfterMs, Math.max(0, date - now.getTime()));
}

export type DrainOutcome =
  | { readonly kind: 'drained' }
  | { readonly kind: 'paused'; readonly reason: 'reauth' | 'update-required' | 'offline' | 'stopped' | 'unexpected-response' };

export interface Uploader {
  drain(): Promise<DrainOutcome>;
  kick(): void;
  stop(): void;
  // idle: no upload in flight. settled: also every committed command has seen its replica rows.
  idle(): Promise<void>;
  settled(): Promise<void>;
  readonly uploading: Store<boolean>;
}

export interface UploaderDeps {
  readonly adapter: SyncAdapter;
  readonly http: HttpTransport;
  readonly session: SessionPort;
  readonly flags: MutableStore<AppFlags>;
  readonly statusBook: StatusBook;
  readonly clock: Clock;
  readonly random: () => number;
  readonly sleep: (ms: number, signal: AbortSignal) => Promise<void>;
  readonly onError?: (error: unknown) => void;
  readonly probeFor?: ProbeFor;
  readonly onResponse?: (result: HttpResult) => void;
}

// Resolves early when the signal aborts, so stop() does not wait out a long backoff.
export function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const done = (): void => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done);
  });
}

export function createUploader(deps: UploaderDeps): Uploader {
  const probeFor = deps.probeFor ?? resultProbeFor;
  const pending = new Set<Promise<void>>();
  const pendingSettle = new Set<string>();
  const flight: { running: Promise<DrainOutcome> | undefined; rerun: boolean } = { running: undefined, rerun: false };
  const rerunRequested = (): boolean => flight.rerun;
  let stopped = false;
  let abort = new AbortController();
  let uploadingNow = false;
  const listeners = new Set<() => void>();
  const setUploading = (value: boolean): void => {
    if (uploadingNow === value) return;
    uploadingNow = value;
    for (const listener of [...listeners]) listener();
  };

  function settle(row: QueueRow): void {
    const probe = probeOf(row, probeFor);
    const finish = async (): Promise<void> => {
      if (probe) await awaitRows(deps.adapter, probe);
      deps.statusBook.apply(row.commandId, { kind: 'rows-arrived' });
      try {
        await deps.adapter.queue.remove(row.commandId);
      } catch (error) {
        // The row stays committed; the next drain settles it again (CMD-014).
        deps.onError?.(error);
      }
    };
    const task = finish().finally(() => {
      pending.delete(task);
      pendingSettle.delete(row.commandId);
    });
    pending.add(task);
  }

  async function reject(rows: readonly QueueRow[], toProblem: (row: QueueRow) => Problem): Promise<void> {
    for (const row of rows) {
      const problem = toProblem(row);
      await deps.adapter.queue.patch(row.commandId, { status: 'rejected', problem });
      deps.statusBook.apply(row.commandId, { kind: 'rejected', problem });
    }
  }

  async function run(): Promise<DrainOutcome> {
    let refreshed = false;
    let attempt = 0;
    let unexpected = 0;
    for (;;) {
      if (stopped) return { kind: 'paused', reason: 'stopped' };
      if (deps.flags.getSnapshot().updateRequired) return { kind: 'paused', reason: 'update-required' };
      const snapshot = deps.session.store.getSnapshot();
      if (snapshot.state !== 'signed-in' || snapshot.userId === undefined) return { kind: 'paused', reason: 'reauth' };
      const scope = { userId: snapshot.userId, orgId: snapshot.orgId };
      const rows = await deps.adapter.queue.list();
      for (const row of committedRows(rows, scope)) if (!pendingSettle.has(row.commandId)) {
        pendingSettle.add(row.commandId);
        settle(row);
      }
      const ready = uploadable(rows, scope);
      const first = ready[0];
      if (!first) return { kind: 'drained' };
      if (!deps.adapter.status().getSnapshot().connected) return { kind: 'paused', reason: 'offline' };

      const path = routeFor(first.type);
      const batch: QueueRow[] = [];
      for (const row of ready) {
        if (routeFor(row.type) !== path || batch.length >= maxBatchSize) break;
        batch.push(row);
      }
      const token = await deps.session.getAccessToken();
      if (token === undefined) return { kind: 'paused', reason: 'reauth' };

      setUploading(true);
      const result = await deps.http.send({ method: 'POST', path, body: { commands: batch.map(envelopeFromQueue) }, bearer: token, noTimeout: true });
      deps.onResponse?.(result);

      if (result.kind === 'response') {
        const status = result.status;
        if (status === 401) {
          if (refreshed || !(await deps.session.refresh())) {
            deps.session.markReauthRequired();
            setUploading(false);
            return { kind: 'paused', reason: 'reauth' };
          }
          refreshed = true;
          continue;
        }
        if (status === 426) {
          deps.flags.set({ ...deps.flags.getSnapshot(), updateRequired: true });
          setUploading(false);
          return { kind: 'paused', reason: 'update-required' };
        }
        if (status === 200) {
          const parsed = batchResponseSchema.safeParse(result.body);
          if (parsed.success && parsed.data.results.length === batch.length) {
            refreshed = false;
            attempt = 0;
            unexpected = 0;
            if (deps.flags.getSnapshot().uploadPaused) deps.flags.set({ ...deps.flags.getSnapshot(), uploadPaused: false });
            for (const item of parsed.data.results) {
              const row = batch[item.index];
              if (!row) continue;
              if (item.status === 'synced') {
                await deps.adapter.queue.patch(row.commandId, { committed: true, result: item.result });
                deps.statusBook.apply(row.commandId, { kind: 'committed' });
                pendingSettle.add(row.commandId);
                settle({ ...row, committed: true, result: item.result });
              } else if (item.problem.code === 'UNSUPPORTED_VERSION') {
                deps.flags.set({ ...deps.flags.getSnapshot(), updateRequired: true });
              } else {
                await reject([row], () => item.problem);
              }
            }
            continue;
          }
        } else {
          const kind = responseClass(status);
          if (kind === 'reject-all') {
            await reject(batch, () => problemFor(path, status, result.body));
            refreshed = false;
            continue;
          }
          if (kind === 'unexpected') {
            unexpected += 1;
            if (unexpected >= maxUnexpectedAttempts) {
              for (const row of batch) await deps.adapter.queue.patch(row.commandId, { attempts: row.attempts + 1 });
              deps.flags.set({ ...deps.flags.getSnapshot(), uploadPaused: true });
              setUploading(false);
              return { kind: 'paused', reason: 'unexpected-response' };
            }
          }
        }
      }

      const retryAfterMs = result.kind === 'response' ? parseRetryAfter(result.headers.retryAfter, deps.clock.now()) : undefined;
      for (const row of batch) await deps.adapter.queue.patch(row.commandId, { attempts: row.attempts + 1 });
      setUploading(false);
      await deps.sleep(backoffDelay({ attempt, random: deps.random, retryAfterMs }), abort.signal);
      attempt += 1;
    }
  }

  const uploader: Uploader = {
    drain() {
      if (flight.running) {
        flight.rerun = true;
        return flight.running;
      }
      stopped = false;
      abort = new AbortController();
      const started = (async (): Promise<DrainOutcome> => {
        try {
          let outcome: DrainOutcome;
          do {
            flight.rerun = false;
            outcome = await run();
          } while (rerunRequested());
          return outcome;
        } finally {
          flight.running = undefined;
          setUploading(false);
        }
      })();
      flight.running = started;
      return started;
    },
    kick() {
      uploader.drain().catch((error: unknown) => {
        deps.onError?.(error);
      });
    },
    stop() {
      stopped = true;
      abort.abort();
    },
    async idle() {
      await flight.running?.catch(() => undefined);
    },
    async settled() {
      await flight.running?.catch(() => undefined);
      while (pending.size > 0) await Promise.all([...pending]);
    },
    uploading: {
      getSnapshot: () => uploadingNow,
      subscribe(listener) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    },
  };
  return uploader;
}
