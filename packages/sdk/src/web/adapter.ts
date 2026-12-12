import { PowerSyncDatabase, WASQLiteVFS } from '@powersync/web';
import { createStore } from '../core/store.ts';
import type { MutableStore, Store } from '../core/store.ts';
import { queueQuery } from '../core/queries/queue.sql.ts';
import type { Problem } from '@gearlivo/contracts';
import type { QueueEntry, QueuePatch, QueueRow, Row, SqlParam, SyncAdapter, SyncStatus } from '../core/sync-adapter.ts';
import { createConnectivity } from './connectivity.ts';
import type { Connectivity, ConnectivityWindow } from './connectivity.ts';
import { createWebConnector } from './credentials.ts';
import type { WebConnector } from './credentials.ts';
import { deleteOpfsDatabase } from './opfs.ts';
import { webSchema } from './schema.ts';

interface SqlContext {
  execute(sql: string, params?: unknown[]): Promise<unknown>;
  getAll<T>(sql: string, params?: unknown[]): Promise<T[]>;
}

interface PowerSyncStatusLike {
  readonly connected: boolean;
  readonly connecting: boolean;
  readonly downloading: boolean;
  readonly hasSynced: boolean | undefined;
  readonly lastSyncedAt: Date | undefined;
}

interface WatchHandler {
  onResult(result: { rows?: { _array: unknown[] } }): void;
  onError?(error: Error): void;
}

// The part of PowerSyncDatabase the adapter uses. Tests pass a fake with this shape.
export interface WebDatabase extends SqlContext {
  readonly currentStatus: PowerSyncStatusLike;
  init(): Promise<void>;
  writeLock<T>(callback: (context: SqlContext) => Promise<T>): Promise<T>;
  watchWithCallback(sql: string, params: unknown[], handler: WatchHandler, options?: { signal?: AbortSignal }): void;
  registerListener(listener: { statusChanged?: (status: PowerSyncStatusLike) => void }): () => void;
  connect(connector: WebConnector): Promise<void>;
  disconnect(): Promise<void>;
  disconnectAndClear(): Promise<void>;
  close(): Promise<void>;
}

export interface WipeChannel {
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage(message: unknown): void;
  close(): void;
}

export const wipedMessage = 'gearlivo:wiped';
const wipeChannelName = 'gearlivo:wipe';
const defaultSignOutTimeoutMs = 5000;

export interface WebAdapterOptions {
  readonly apiBaseUrl: string;
  readonly powerSyncUrl: string;
  readonly dbFilename?: string;
  readonly fetchFn?: typeof fetch;
  readonly enableMultiTabs?: boolean;
  readonly window?: ConnectivityWindow;
  readonly openDatabase?: (dbFilename: string) => WebDatabase;
  readonly deleteLocalFiles?: (dbFilename: string) => Promise<void>;
  readonly signOutTimeoutMs?: number;
  readonly createWipeChannel?: () => WipeChannel | undefined;
  // Another tab signed out and deleted the shared database: this tab has closed it and holds no data. The app shows the signed-out screen.
  readonly onRemoteWipe?: () => void;
}

export interface WebAdapter extends SyncAdapter {
  readonly connectivity: Store<boolean>;
  signOut(): Promise<void>;
}

const defaultDbFilename = 'gearlivo.db';

export function openPowerSyncDatabase(dbFilename: string, enableMultiTabs?: boolean): WebDatabase {
  return new PowerSyncDatabase({
    schema: webSchema,
    database: { dbFilename, vfs: WASQLiteVFS.OPFSCoopSyncVFS, ...(enableMultiTabs === undefined ? {} : { enableMultiTabs }) },
  });
}

function json(value: unknown): string | null {
  return value === null || value === undefined ? null : JSON.stringify(value);
}

function parse(value: unknown): unknown {
  return typeof value === 'string' ? (JSON.parse(value) as unknown) : null;
}

function toQueueRow(raw: Record<string, unknown>): QueueRow {
  return {
    seq: Number(raw['seq']),
    commandId: String(raw['command_id']),
    orgId: typeof raw['org_id'] === 'string' ? raw['org_id'] : undefined,
    actorId: String(raw['actor_id']),
    deviceId: String(raw['device_id']),
    type: String(raw['type']),
    schemaVersion: Number(raw['schema_version']),
    payload: parse(raw['payload']),
    payloadHash: String(raw['payload_hash']),
    clientCreatedAt: String(raw['client_created_at']),
    createdOffsetMs: raw['created_offset_ms'] === null || raw['created_offset_ms'] === undefined ? null : Number(raw['created_offset_ms']),
    status: raw['status'] === 'rejected' ? 'rejected' : 'queued',
    committed: Number(raw['committed']) === 1,
    result: parse(raw['result']) as QueueRow['result'],
    problem: parse(raw['problem']) as Problem | null,
    attempts: Number(raw['attempts']),
  };
}

const patchColumns: Record<keyof QueuePatch, string> = { status: 'status', committed: 'committed', result: 'result', problem: 'problem', attempts: 'attempts' };

function patchValue(key: keyof QueuePatch, value: unknown): SqlParam {
  if (key === 'committed') return value === true ? 1 : 0;
  if (key === 'result' || key === 'problem') return json(value);
  return value as SqlParam;
}

function defaultWipeChannel(): WipeChannel | undefined {
  return typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(wipeChannelName);
}

export function createWebAdapter(options: WebAdapterOptions): WebAdapter {
  const dbFilename = options.dbFilename ?? defaultDbFilename;
  const openDatabase = options.openDatabase ?? ((name: string) => openPowerSyncDatabase(name, options.enableMultiTabs));
  const deleteLocalFiles = options.deleteLocalFiles ?? deleteOpfsDatabase;
  const win = options.window ?? (globalThis);
  const connectivity: Connectivity = createConnectivity(win);
  const connector = createWebConnector({
    apiBaseUrl: options.apiBaseUrl,
    powerSyncUrl: options.powerSyncUrl,
    ...(options.fetchFn ? { fetchFn: options.fetchFn } : {}),
    onAuthRequired: markAuthRequired,
  });
  const doFetch = options.fetchFn ?? fetch;
  const signOutTimeoutMs = options.signOutTimeoutMs ?? defaultSignOutTimeoutMs;

  let database: WebDatabase | undefined;
  let opening: Promise<WebDatabase> | undefined;
  let stopStatusListener: (() => void) | undefined;
  let epoch = 0;

  let authRequired = false;
  const status: MutableStore<SyncStatus> = createStore<SyncStatus>({ connected: false, syncing: false, hasSynced: false, lastSyncedAt: undefined, authRequired: false });
  const watchers = new Set<() => void>();
  const resetters = new Set<() => void>();

  function publishStatus(): void {
    const ps = database?.currentStatus;
    status.set({
      connected: connectivity.getSnapshot() && (ps?.connected ?? false),
      syncing: ps?.downloading === true || ps?.connecting === true,
      hasSynced: ps?.hasSynced === true,
      lastSyncedAt: ps?.lastSyncedAt?.toISOString(),
      authRequired,
    });
  }
  connectivity.subscribe(publishStatus);

  // The session cookie was refused: stop PowerSync from retrying with it and let the app ask for a sign-in.
  function markAuthRequired(): void {
    authRequired = true;
    publishStatus();
    if (database) void database.disconnect().catch(() => undefined);
  }

  // CMD-029: secure_delete overwrites deleted rows with zeros. The pragma is per connection. @powersync/web 2.7.2 has no hook that runs a statement on every connection it opens,
  // so it runs on every open (read back) and again before each delete and before the wipe.
  async function assertSecureDelete(context: SqlContext): Promise<void> {
    await context.execute('PRAGMA secure_delete = ON');
    const rows = await context.getAll<Record<string, unknown>>('PRAGMA secure_delete');
    const value = rows[0] ? Object.values(rows[0])[0] : undefined;
    if (Number(value) !== 1) throw new Error('PRAGMA secure_delete did not turn on; refusing to open the local database');
  }

  async function open(): Promise<WebDatabase> {
    const db = openDatabase(dbFilename);
    try {
      await db.init();
      await db.writeLock(assertSecureDelete);
    } catch (error) {
      await db.close().catch(() => undefined);
      throw error;
    }
    database = db;
    stopStatusListener = db.registerListener({ statusChanged: publishStatus });
    publishStatus();
    return db;
  }

  function ready(): Promise<WebDatabase> {
    if (database) return Promise.resolve(database);
    opening ??= open().catch((error: unknown) => {
      opening = undefined;
      throw error;
    });
    return opening;
  }

  function watchStore(sql: string, params: readonly SqlParam[], map: (raw: Record<string, unknown>) => Row): MutableStore<readonly Row[] | undefined> {
    const store = createStore<readonly Row[] | undefined>(undefined);
    resetters.add(() => {
      store.set(undefined);
    });
    let listeners = 0;
    let controller: AbortController | undefined;
    const start = (): void => {
      const mine = new AbortController();
      controller = mine;
      watchers.add(stop);
      const myEpoch = epoch;
      void ready().then(
        (db) => {
          if (mine.signal.aborted || myEpoch !== epoch) return;
          db.watchWithCallback(
            sql,
            [...params],
            {
              onResult: (result) => {
                store.set((result.rows?._array ?? []).map((raw) => map(raw as Record<string, unknown>)));
              },
            },
            { signal: mine.signal },
          );
        },
        () => undefined,
      );
    };
    const stop = (): void => {
      controller?.abort();
      controller = undefined;
      watchers.delete(stop);
    };
    return {
      getSnapshot: store.getSnapshot,
      set: store.set,
      update: store.update,
      subscribe(listener) {
        const unsubscribe = store.subscribe(listener);
        listeners += 1;
        if (listeners === 1) start();
        return () => {
          unsubscribe();
          listeners -= 1;
          if (listeners === 0) stop();
        };
      },
    };
  }

  const queueRows = watchStore(queueQuery().sql, [], (raw) => toQueueRow(raw) as unknown as Row) as unknown as Store<readonly QueueRow[] | undefined>;

  async function listQueue(): Promise<readonly QueueRow[]> {
    const db = await ready();
    const rows = await db.getAll<Record<string, unknown>>(queueQuery().sql);
    return rows.map(toQueueRow);
  }

  function stopLocalWork(): void {
    epoch += 1;
    for (const stop of watchers) stop();
    stopStatusListener?.();
    stopStatusListener = undefined;
  }

  function resetMemory(): void {
    for (const reset of resetters) reset();
    authRequired = false;
    publishStatus();
  }

  async function attempt(errors: unknown[], step: () => Promise<unknown>): Promise<void> {
    try {
      await step();
    } catch (error) {
      errors.push(error);
    }
  }

  // Takes the open database (if any) away from the adapter. An open that is still running is awaited so it can be closed; a database that was never opened is never opened here.
  async function takeDatabase(): Promise<WebDatabase | undefined> {
    if (opening) await opening.catch(() => undefined);
    const db = database;
    database = undefined;
    opening = undefined;
    return db;
  }

  function fail(errors: unknown[]): void {
    if (errors.length === 0) return;
    if (errors.length === 1) throw errors[0] instanceof Error ? errors[0] : new Error('Local wipe failed');
    throw new AggregateError(errors, 'Local wipe failed in more than one step');
  }

  // CMD-029: every step runs even when an earlier one fails, and the files are always deleted. Errors are thrown after the delete ran.
  async function teardownLocal(): Promise<void> {
    const errors: unknown[] = [];
    wipeChannel?.postMessage(wipedMessage);
    stopLocalWork();
    const db = await takeDatabase();
    if (db) {
      await attempt(errors, () => db.disconnect());
      await attempt(errors, () => db.writeLock((context) => context.execute('PRAGMA secure_delete = ON')));
      await attempt(errors, () => db.disconnectAndClear());
      await attempt(errors, () => db.close());
    }
    await attempt(errors, () => deleteLocalFiles(dbFilename));
    resetMemory();
    fail(errors);
  }

  // Another tab deleted the files. Close this tab's handles so the delete can finish, then drop everything held in memory.
  async function closeAfterRemoteWipe(): Promise<void> {
    const errors: unknown[] = [];
    stopLocalWork();
    const db = await takeDatabase();
    if (db) {
      await attempt(errors, () => db.disconnect());
      await attempt(errors, () => db.close());
    }
    resetMemory();
    options.onRemoteWipe?.();
  }

  const wipeChannel = (options.createWipeChannel ?? defaultWipeChannel)();
  if (wipeChannel) {
    wipeChannel.onmessage = (event) => {
      if (event.data === wipedMessage) void closeAfterRemoteWipe();
    };
  }

  async function endServerSession(): Promise<void> {
    try {
      await doFetch(`${options.apiBaseUrl}/auth/sign-out`, { method: 'POST', credentials: 'include', signal: AbortSignal.timeout(signOutTimeoutMs) });
    } catch {
      // CMD-056: offline or slow, the server session ends at inactivity expiry.
    }
  }

  return {
    connectivity,
    queue: {
      rows: queueRows,
      list: listQueue,
      async patch(commandId, patch) {
        const keys = (Object.keys(patch) as (keyof QueuePatch)[]).filter((key) => patch[key] !== undefined);
        if (keys.length === 0) return;
        const db = await ready();
        const sets = keys.map((key) => `${patchColumns[key]} = ?`).join(', ');
        await db.execute(`UPDATE command_queue SET ${sets} WHERE command_id = ?`, [...keys.map((key) => patchValue(key, patch[key])), commandId]);
      },
      async remove(commandId) {
        const db = await ready();
        await db.writeLock(async (context) => {
          await context.execute('PRAGMA secure_delete = ON');
          await context.execute('DELETE FROM command_queue WHERE command_id = ?', [commandId]);
        });
      },
    },
    // The session is the HttpOnly cookie, so the auth argument of the SyncAdapter door is not needed here.
    async connect() {
      const db = await ready();
      authRequired = false;
      publishStatus();
      await db.connect(connector);
    },
    watch(sql, params = []) {
      return watchStore(sql, params, (raw) => raw);
    },
    // seq = MAX(seq) + 1 inside the one INSERT: PowerSync serialises writes through its write lock, so two commands never read the same MAX. seq only orders rows; it is not a unique key (id is command_id).
    async enqueueCommand(entry: QueueEntry) {
      const db = await ready();
      await db.execute(
        `INSERT INTO command_queue (id, seq, command_id, org_id, actor_id, device_id, type, schema_version, payload, payload_hash, client_created_at, created_offset_ms, status, committed, result, problem, attempts)
         SELECT ?, COALESCE(MAX(seq), 0) + 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 0, NULL, NULL, 0 FROM command_queue`,
        [
          entry.commandId,
          entry.commandId,
          entry.orgId ?? null,
          entry.actorId,
          entry.deviceId,
          entry.type,
          entry.schemaVersion,
          json(entry.payload),
          entry.payloadHash,
          entry.clientCreatedAt,
          entry.createdOffsetMs,
        ],
      );
    },
    status: () => status,
    async disconnect(disconnectOptions) {
      if (disconnectOptions?.wipe === true) {
        await teardownLocal();
        return;
      }
      if (database) await database.disconnect();
    },
    // CMD-029, CMD-056: the server call and the local wipe run together. The wipe never waits for the network, and a failed wipe is reported only after the server call settled.
    async signOut() {
      const server = endServerSession();
      const local = teardownLocal();
      const [, result] = await Promise.allSettled([server, local]);
      if (result.status === 'rejected') throw result.reason as Error;
    },
  };
}
