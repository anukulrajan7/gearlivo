import type { ProbeFor, RowProbe } from '../probes.ts';
import { rowProbeQuery } from '../queries/probe.sql.ts';
import type { QueueRow, SyncAdapter } from '../sync-adapter.ts';
import { accountCommandTypes } from './envelope.ts';

export interface UploadScope {
  readonly userId: string;
  readonly orgId: string | undefined;
}

// CMD-020: a command is held when another user wrote it on this device (or it belongs to another organization).
export function isHeld(row: QueueRow, scope: UploadScope): boolean {
  if (row.actorId !== scope.userId) return true;
  return row.orgId !== undefined && scope.orgId !== undefined && !accountCommandTypes.includes(row.type) && row.orgId !== scope.orgId;
}

export function heldRows(rows: readonly QueueRow[], scope: UploadScope | undefined): readonly QueueRow[] {
  return rows.filter((row) => (scope === undefined ? true : isHeld(row, scope)));
}

export interface QueueBuckets {
  readonly held: number;
  readonly rejected: number;
  readonly queued: number;
}

// One pass, three disjoint buckets: a row held for another user is held even if it is also rejected (CMD-020).
export function countQueueBuckets(rows: readonly QueueRow[], scope: UploadScope | undefined): QueueBuckets {
  let held = 0;
  let rejected = 0;
  let queued = 0;
  for (const row of rows) {
    if (scope && isHeld(row, scope)) held += 1;
    else if (row.status === 'rejected') rejected += 1;
    else queued += 1;
  }
  return { held, rejected, queued };
}

// Per-device creation order (CMD-018). Rows the server already committed wait only for their replica rows.
export function uploadable(rows: readonly QueueRow[], scope: UploadScope): QueueRow[] {
  return rows.filter((row) => row.status === 'queued' && !row.committed && !isHeld(row, scope)).sort((a, b) => a.seq - b.seq);
}

export function committedRows(rows: readonly QueueRow[], scope: UploadScope): QueueRow[] {
  return rows.filter((row) => row.status === 'queued' && row.committed && !isHeld(row, scope));
}

// Resolves once the replica holds the probed row (CMD-014). Reads the local table, so a restart can resume it.
export function awaitRows(adapter: SyncAdapter, probe: RowProbe): Promise<void> {
  const query = rowProbeQuery(probe);
  const watch = adapter.watch(query.sql, query.params);
  return new Promise((resolve) => {
    const check = (): boolean => {
      if ((watch.getSnapshot()?.length ?? 0) === 0) return false;
      unsubscribe();
      resolve();
      return true;
    };
    const unsubscribe = watch.subscribe(() => {
      check();
    });
    check();
  });
}

export function probeOf(row: QueueRow, probeFor: ProbeFor): RowProbe | undefined {
  return row.result ? probeFor(row.type, row.result) : undefined;
}
