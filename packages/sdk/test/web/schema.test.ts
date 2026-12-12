import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { commandQueueColumns } from '../../src/core/queries/queue.sql.ts';
import { commandQueueTable, replicaTables } from '../../src/core/probes.ts';
import { webSchema } from '../../src/web/schema.ts';

const syncConfig = readFileSync(new URL('../../../db/sync/sync-config.yaml', import.meta.url), 'utf8');

// Every SELECT in the stream file: its output table (the source table name) and its output columns (alias or plain name).
function streamSelects(): { table: string; columns: string[] }[] {
  const found: { table: string; columns: string[] }[] = [];
  // `FROM schema.table AS alias` names the device table after the alias (T4b streams org_basics, me, invite).
  for (const match of syncConfig.matchAll(/SELECT\s+([\s\S]*?)\s+FROM\s+\w+\.(\w+)(?:\s+AS\s+(\w+))?/g)) {
    const columns = (match[1] ?? '').split(',').map((part) => {
      const piece = part.trim();
      const alias = /\s+AS\s+(\w+)$/i.exec(piece);
      return alias?.[1] ?? piece;
    });
    found.push({ table: match[3] ?? match[2] ?? '', columns });
  }
  return found;
}

describe('web schema', () => {
  it('CMD-033: replica tables are exactly the tables the sync streams select from', () => {
    const streamTables = [...new Set(streamSelects().map((s) => s.table))].sort();
    const schemaReplica = webSchema.tables.filter((t) => !t.localOnly).map((t) => t.name).sort();
    expect(schemaReplica).toEqual(streamTables);
    expect(schemaReplica).toEqual([...replicaTables].sort());
  });

  it('CMD-033: every column a stream sends exists in the schema (id is implicit)', () => {
    for (const select of streamSelects()) {
      const table = webSchema.tables.find((t) => t.name === select.table);
      const names = new Set(table?.columns.map((c) => c.name));
      for (const column of select.columns.filter((c) => c !== 'id')) expect(names.has(column), `${select.table}.${column}`).toBe(true);
    }
  });

  it('CMD-002: command_queue is local-only and has the queue columns', () => {
    const queue = webSchema.tables.find((t) => t.name === commandQueueTable);
    expect(queue?.localOnly).toBe(true);
    const names = queue?.columns.map((c) => c.name) ?? [];
    for (const column of commandQueueColumns) expect(names).toContain(column);
  });
});
