import type { Query } from './probe.sql.ts';

// Local-only table, created by each adapter. Columns match QueueRow (snake_case there).
export const commandQueueColumns = [
  'seq',
  'command_id',
  'org_id',
  'actor_id',
  'device_id',
  'type',
  'schema_version',
  'payload',
  'payload_hash',
  'client_created_at',
  'created_offset_ms',
  'status',
  'committed',
  'result',
  'problem',
  'attempts',
] as const;

export function queueQuery(): Query {
  return { sql: `SELECT ${commandQueueColumns.join(', ')} FROM command_queue ORDER BY seq ASC`, params: [] };
}
