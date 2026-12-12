import { batchResponseSchema, maxBatchSize, problemFor, problemSchema } from '@gearlivo/contracts';
import type { ErrorCode, Problem } from '@gearlivo/contracts';
import type { Clock } from '@gearlivo/domain';
import type { AppFlags } from '../app-flags.ts';
import type { SessionPort } from '../auth/session.ts';
import type { HttpResult, HttpTransport } from '../http.ts';
import type { ProbeFor } from '../probes.ts';
import { resultProbeFor } from '../probes.ts';
import type { MutableStore, Store } from '../store.ts';
import type { QueueRow, SyncAdapter } from '../sync-adapter.ts';
import { envelopeFromQueue, routeFor } from './envelope.ts';
import { awaitRows, committedRows, probeOf, uploadable } from './queue.ts';
import type { StatusBook } from './status.ts';

export const backoffBaseMs = 1000;
export const backoffCapMs = 60_000;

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
  if (/^\d+$/.test(header)) return Number(header) * 1000;
  const date = Date.parse(header);
  return Number.isNaN(date) ? undefined : Math.max(0, date - now.getTime());
}

export type DrainOutcome =
  | { readonly kind: 'drained' }
  | { readonly kind: 'paused'; readonly reason: 'reauth' | 'update-required' | 'offline' | 'stopped' };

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
  readonly sleep: (ms: number) => Promise<void>;
  readonly probeFor?: ProbeFor;
  readonly onResponse?: (result: HttpResult) => void;
}

function syntheticProblem(status: number, body: unknown): Problem {
  const parsed = problemSchema.safeParse(body);
  if (parsed.success) return parsed.data;
  const code = (typeof (body as { code?: unknown } | undefined)?.code === 'string' ? (body as { code: string }).code : status === 403 ? 'FORBIDDEN' : status === 413 ? 'PAYLOAD_TOO_LARGE' : status === 422 ? 'VALIDATION_FAILED' : 'BAD_REQUEST') as ErrorCode;
  try {
    return problemFor(code, { instance: '/v1/commands/batch', requestId: 'client' });
  } catch {
    return problemFor('BAD_REQUEST', { instance: '/v1/commands/batch', requestId: 'client' });
  }
}

export function createUploader(deps: UploaderDeps): Uploader {
  const probeFor = deps.probeFor ?? resultProbeFor;
  const pending = new Set<Promise<void>>();
  const pendingSettle = new Set<string>();
  const flight: { running: Promise<DrainOutcome> | undefined; rerun: boolean } = { running: undefined, rerun: false };
  const rerunRequested = (): boolean => flight.rerun;
  let stopped = false;
  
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
      await deps.adapter.queue.remove(row.commandId);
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
      const result = await deps.http.send({ method: 'POST', path, body: { commands: batch.map(envelopeFromQueue) }, bearer: token });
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
          if (parsed.success) {
            refreshed = false;
            attempt = 0;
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
        } else if (status >= 400 && status < 500 && status !== 429) {
          await reject(batch, () => syntheticProblem(status, result.body));
          refreshed = false;
          continue;
        }
      }

      const retryAfterMs = result.kind === 'response' ? parseRetryAfter(result.headers.retryAfter, deps.clock.now()) : undefined;
      for (const row of batch) await deps.adapter.queue.patch(row.commandId, { attempts: row.attempts + 1 });
      setUploading(false);
      await deps.sleep(backoffDelay({ attempt, random: deps.random, retryAfterMs }));
      attempt += 1;
    }
  }

  const uploader: Uploader = {
    drain() {
      stopped = false;
      if (flight.running) {
        flight.rerun = true;
        return flight.running;
      }
      const started = (async (): Promise<DrainOutcome> => {
        let outcome: DrainOutcome;
        do {
          flight.rerun = false;
          outcome = await run();
        } while (rerunRequested());
        flight.running = undefined;
        setUploading(false);
        return outcome;
      })();
      flight.running = started;
      return started;
    },
    kick() {
      void uploader.drain();
    },
    stop() {
      stopped = true;
    },
    async idle() {
      await flight.running;
    },
    async settled() {
      await flight.running;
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
