import { replicaTables } from '../probes.ts';
import type { RowProbe } from '../probes.ts';
import type { SqlParam } from '../sync-adapter.ts';

export interface Query {
  readonly sql: string;
  readonly params: readonly SqlParam[];
}

// The table name is checked against the replica list: it is the only interpolated name in the SDK.
export function rowProbeQuery(probe: RowProbe): Query {
  if (!(replicaTables as readonly string[]).includes(probe.table)) throw new Error(`Unknown replica table ${probe.table}`);
  if (probe.minRowVersion === undefined) return { sql: `SELECT 1 AS present FROM ${probe.table} WHERE id = ? LIMIT 1`, params: [probe.id] };
  return { sql: `SELECT 1 AS present FROM ${probe.table} WHERE id = ? AND row_version >= ? LIMIT 1`, params: [probe.id, probe.minRowVersion] };
}
