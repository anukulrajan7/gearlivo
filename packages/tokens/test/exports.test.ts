import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { packageRoot, realBuild } from './helpers.ts';

function targets(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(targets);
  return [];
}

describe('package exports', () => {
  const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8')) as { exports: Record<string, unknown> };

  it('every export target exists once the build has run', async () => {
    const { files } = await realBuild();
    for (const [entry, value] of Object.entries(manifest.exports)) {
      for (const target of targets(value)) {
        const inDist = target.startsWith('./dist/') ? target.slice('./dist/'.length) : undefined;
        const found = inDist === undefined ? existsSync(join(packageRoot, target)) : inDist in files;
        expect(found, `${entry} -> ${target}`).toBe(true);
      }
    }
  });

  it('every conditional export has a default condition', () => {
    for (const [entry, value] of Object.entries(manifest.exports)) {
      if (typeof value === 'object' && value !== null) expect(value, entry).toHaveProperty('default');
    }
  });
});
