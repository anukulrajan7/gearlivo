import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { PowerSyncDatabase } from '@powersync/node';
import type { PowerSyncBackendConnector } from '@powersync/node';
import type { Problem } from '@gearlivo/contracts';
import { createStore, queueQuery } from '@gearlivo/sdk';
import type { MutableStore, QueueEntry, QueuePatch, QueueRow, Row, SqlParam, Store, SyncAdapter, SyncAuth, SyncStatus } from '@gearlivo/sdk';
import { webSchema } from '../../../packages/sdk/src/web/schema.ts';

export interface NodeAdapterOptions {
  readonly dir: string;
  readonly dbFilename: string;
  readonly powerSyncUrl: string;
  readonly secureDelete?: boolean;
}

export interface NodeAdapter extends SyncAdapter {
  readonly dbFile: string;
  rawBytes(): Buffer;
  checkpoint(): Promise<void>;
  execute(sql: string, params?: readonly SqlParam[]): Promise<void>;
  getAll(sql: string, params?: readonly SqlParam[]): Promise<Row[]>;
  close(): Promise<void>;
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

// Test-only: the SDK SyncAdapter on @powersync/node, so the SDK core runs against the real stack without a browser.
export function createNodeAdapter(options: NodeAdapterOptions): NodeAdapter {
  const secureDelete = options.secureDelete ?? true;
  const dbFile = path.join(options.dir, options.dbFilename);
  const db = new PowerSyncDatabase({
    schema: webSchema,
    database: {
      dbFilename: options.dbFilename,
      dbLocation: options.dir,
      initializeConnection: async (connection) => {
        const wanted = secureDelete ? 1 : 0;
        await connection.execute(`PRAGMA secure_delete = ${String(wanted)}`);
        const applied = await connection.get<{ secure_delete: number }>('PRAGMA secure_delete');
        if (applied.secure_delete !== wanted) throw new Error(`PRAGMA secure_delete is ${String(applied.secure_delete)}, wanted ${String(wanted)}`);
      },
    },
  });
  const status: MutableStore<SyncStatus> = createStore<SyncStatus>({ connected: false, syncing: false, hasSynced: false, lastSyncedAt: undefined });
  const stopStatusListener = db.registerListener({
    statusChanged: (current) => {
      status.set({
        connected: current.connected,
        syncing: current.downloading || current.connecting,
        hasSynced: current.hasSynced === true,
        lastSyncedAt: current.lastSyncedAt?.toISOString(),
      });
    },
  });

  function watchStore(sql: string, params: readonly SqlParam[], map: (raw: Record<string, unknown>) => Row): Store<readonly Row[] | undefined> {
    const store = createStore<readonly Row[] | undefined>(undefined);
    let listeners = 0;
    let controller: AbortController | undefined;
    return {
      getSnapshot: store.getSnapshot,
      subscribe(listener) {
        const unsubscribe = store.subscribe(listener);
        listeners += 1;
        if (listeners === 1) {
          const mine = new AbortController();
          controller = mine;
          db.watchWithCallback(
            sql,
            [...params],
            {
              onResult: (result) => {
                store.set((result.array).map((raw) => map(raw as Record<string, unknown>)));
              },
              onError: () => undefined,
            },
            { signal: mine.signal },
          );
        }
        return () => {
          unsubscribe();
          listeners -= 1;
          if (listeners === 0) {
            controller?.abort();
            controller = undefined;
          }
        };
      },
    };
  }

  const queueRows = watchStore(queueQuery().sql, [], (raw) => toQueueRow(raw) as unknown as Row) as unknown as Store<readonly QueueRow[] | undefined>;

  return {
    dbFile,
    queue: {
      rows: queueRows,
      async list() {
        const rows = await db.getAll<Record<string, unknown>>(queueQuery().sql);
        return rows.map(toQueueRow);
      },
      async patch(commandId, patch) {
        const keys = (Object.keys(patch) as (keyof QueuePatch)[]).filter((key) => patch[key] !== undefined);
        if (keys.length === 0) return;
        const sets = keys.map((key) => `${patchColumns[key]} = ?`).join(', ');
        await db.execute(`UPDATE command_queue SET ${sets} WHERE command_id = ?`, [...keys.map((key) => patchValue(key, patch[key])), commandId]);
      },
      async remove(commandId) {
        await db.writeLock(async (context) => {
          await context.execute('DELETE FROM command_queue WHERE command_id = ?', [commandId]);
        });
      },
    },
    async connect(auth: SyncAuth) {
      const connector: PowerSyncBackendConnector = {
        fetchCredentials: async () => {
          const token = await auth.getToken();
          return token === undefined ? null : { endpoint: options.powerSyncUrl, token };
        },
        uploadData: () => Promise.resolve(),
      };
      await db.connect(connector);
    },
    watch: (sql, params = []) => watchStore(sql, params, (raw) => raw),
    async enqueueCommand(entry: QueueEntry) {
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
        await db.disconnectAndClear();
        return;
      }
      await db.disconnect();
    },
    rawBytes() {
      const parts = [options.dbFilename, `${options.dbFilename}-wal`].map((name) => path.join(options.dir, name)).filter((file) => existsSync(file));
      return Buffer.concat(parts.map((file) => readFileSync(file)));
    },
    async checkpoint() {
      await db.execute('PRAGMA wal_checkpoint(TRUNCATE)');
    },
    async execute(sql, params = []) {
      await db.execute(sql, [...params]);
    },
    getAll: (sql, params = []) => db.getAll<Row>(sql, [...params]),
    async close() {
      stopStatusListener();
      await db.close();
      rmSync(options.dir, { recursive: true, force: true });
    },
  };
}
