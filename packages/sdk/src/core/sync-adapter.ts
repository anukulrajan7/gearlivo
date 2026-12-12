import type { Problem } from '@gearlivo/contracts';
import type { Role } from '@gearlivo/domain';
import type { Store } from './store.ts';

export type SqlParam = string | number | null;

export type Row = Readonly<Record<string, unknown>>;

export interface SyncStatus {
  readonly connected: boolean;
  readonly syncing: boolean;
  readonly hasSynced: boolean;
  readonly lastSyncedAt: string | undefined;
  // The engine's credential call was refused (401 or 403) and sync stopped; the session must be re-established. Web only for now.
  readonly authRequired?: boolean;
}

export interface SyncAuth {
  readonly userId: string;
  readonly orgId: string | undefined;
  readonly role: Role | undefined;
  getToken(): Promise<string | undefined>;
}

export interface QueueEntry {
  readonly commandId: string;
  readonly orgId: string | undefined;
  readonly actorId: string;
  readonly deviceId: string;
  readonly type: string;
  readonly schemaVersion: number;
  readonly payload: unknown;
  readonly payloadHash: string;
  readonly clientCreatedAt: string;
  // Server minus device clock when the command was created, or null when it was not known (CMD-038).
  readonly createdOffsetMs: number | null;
}

export type QueueRowStatus = 'queued' | 'rejected';

export interface QueueRow extends QueueEntry {
  // Per-device creation order (CMD-018).
  readonly seq: number;
  readonly status: QueueRowStatus;
  // The server committed it; the row stays until the replica holds the result (CMD-014).
  readonly committed: boolean;
  readonly result: Readonly<Record<string, unknown>> | null;
  readonly problem: Problem | null;
  readonly attempts: number;
}

export type QueuePatch = Partial<Pick<QueueRow, 'status' | 'committed' | 'result' | 'problem' | 'attempts'>>;

// The local command_queue table, the only local write target (CMD-002).
export interface QueueStore {
  readonly rows: Store<readonly QueueRow[] | undefined>;
  list(): Promise<readonly QueueRow[]>;
  patch(commandId: string, patch: QueuePatch): Promise<void>;
  remove(commandId: string): Promise<void>;
}

// CMD-033: the one door to the sync engine. Reads are SQL on the replica; the only write is the command queue.
export interface SyncAdapter {
  readonly queue: QueueStore;
  connect(auth: SyncAuth): Promise<void>;
  watch(sql: string, params?: readonly SqlParam[]): Store<readonly Row[] | undefined>;
  enqueueCommand(entry: QueueEntry): Promise<void>;
  status(): Store<SyncStatus>;
  disconnect(options?: { readonly wipe?: boolean }): Promise<void>;
}
