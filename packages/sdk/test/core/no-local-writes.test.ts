import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createFakeAdapter } from '../../src/core/fake-adapter.ts';
import { assetListQuery, assetScanQuery } from '../../src/core/queries/assets.sql.ts';

const coreDir = join(import.meta.dirname, '../../src/core');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

describe('commands: SDK surface', () => {
  it('CMD-002: no SQL write outside command_queue and no write method on the adapter', () => {
    const writePattern = /\b(?:INSERT\s+(?:OR\s+\w+\s+)?INTO|UPDATE|DELETE\s+FROM|REPLACE\s+INTO)\s+([A-Za-z_."]+)/g;
    const offenders: string[] = [];
    for (const file of files(coreDir).filter((f) => f.endsWith('.ts'))) {
      for (const match of readFileSync(file, 'utf8').matchAll(writePattern)) {
        if (match[1] !== 'command_queue') offenders.push(`${file}: ${match[0]}`);
      }
    }
    expect(offenders).toEqual([]);
    expect(assetListQuery({}).sql.trimStart().startsWith('SELECT')).toBe(true);
    expect(assetScanQuery('GL-000123').sql.trimStart().startsWith('SELECT')).toBe(true);
    expect(Object.keys(createFakeAdapter()).filter((k) => /^(execute|write|run|exec)/.test(k))).toEqual([]);
  });

  it('CMD-033: no core or react file imports a sync engine', () => {
    const forbidden = /from '(?:@powersync\/|wa-sqlite|@journeyapps\/|@op-engineering\/|react-native-keychain|expo-secure-store)/;
    const sources = [...files(coreDir), ...files(join(coreDir, '../react'))].filter((f) => f.endsWith('.ts'));
    expect(sources.length).toBeGreaterThan(10);
    expect(sources.filter((f) => forbidden.test(readFileSync(f, 'utf8')))).toEqual([]);
  });

  it('CMD-033: selectors import no adapter, http or session module', () => {
    const selectorFiles = files(join(coreDir, 'selectors')).filter((f) => f.endsWith('.selector.ts'));
    expect(selectorFiles.length).toBeGreaterThan(5);
    const bad = /^import (?!type)[^\n]* from '\.\.\/(?:sync-adapter|fake-adapter|http|auth\/|commands\/(?:client|uploader))/m;
    expect(selectorFiles.filter((f) => bad.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});
