import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { replicaTables } from '../../src/core/probes.ts';
import { webSchema } from '../../src/web/schema.ts';

interface Stream {
  readonly query?: string;
  readonly queries?: readonly string[];
}

interface SyncConfig {
  readonly streams: Record<string, Stream>;
}

interface Output {
  readonly stream: string;
  readonly table: string;
  readonly columns: readonly string[];
}

const config = parse(readFileSync(new URL('../../../db/sync/sync-config.yaml', import.meta.url), 'utf8')) as SyncConfig;

// One output per SELECT. The table is the alias after `FROM schema.table AS x`, else the source table; a column is its `AS x` alias, else its own name.
function outputs(): Output[] {
  const found: Output[] = [];
  for (const [stream, definition] of Object.entries(config.streams)) {
    for (const sql of [...(definition.query ? [definition.query] : []), ...(definition.queries ?? [])]) {
      const match = /^\s*SELECT\s+([\s\S]+?)\s+FROM\s+(\w+)\.(\w+)(?:\s+AS\s+(\w+))?(?=\s|$)/i.exec(sql);
      if (!match) throw new Error(`Cannot read stream ${stream}: ${sql}`);
      const columns = (match[1] ?? '').split(',').map((part) => {
        const piece = part.trim();
        return /\s+AS\s+(\w+)$/i.exec(piece)?.[1] ?? piece;
      });
      found.push({ stream, table: match[4] ?? match[3] ?? '', columns });
    }
  }
  return found;
}

function schemaColumns(table: string): string[] {
  return (webSchema.tables.find((t) => t.name === table)?.columns.map((c) => c.name) ?? []).sort();
}

describe('web schema against sync-config.yaml', () => {
  const all = outputs();

  it('CMD-033: the output tables of all streams are exactly the replica tables of the web schema', () => {
    const streamTables = [...new Set(all.map((o) => o.table))].sort();
    const schemaTables = webSchema.tables.filter((t) => !t.localOnly).map((t) => t.name).sort();
    expect(streamTables).toEqual(schemaTables);
  });

  it('CMD-033: for every table the streams together select exactly the schema columns, and every select includes id', () => {
    for (const table of new Set(all.map((o) => o.table))) {
      const selects = all.filter((o) => o.table === table);
      for (const select of selects) expect(select.columns, `${select.stream}.${table} selects id`).toContain('id');
      const union = [...new Set(selects.flatMap((s) => s.columns))].filter((c) => c !== 'id').sort();
      expect(union, table).toEqual(schemaColumns(table));
    }
  });

  it('CMD-014: every probe table in replicaTables is a table of the schema', () => {
    const schemaTables = new Set(webSchema.tables.map((t) => t.name));
    for (const table of replicaTables) expect(schemaTables.has(table), table).toBe(true);
  });
});
