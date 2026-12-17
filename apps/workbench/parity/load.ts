import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Allowlist, Manifest } from './compare.ts';

const repoRoot = join(import.meta.dirname, '..', '..', '..');

export function loadManifests(packageDir: 'ui-web' | 'ui-native'): Manifest[] {
  const composites = join(repoRoot, 'packages', packageDir, 'src', 'composites');
  return readdirSync(composites, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => JSON.parse(readFileSync(join(composites, entry.name, 'slots.json'), 'utf8')) as Manifest);
}

export function loadAllowlist(): Allowlist {
  return JSON.parse(readFileSync(join(import.meta.dirname, 'allowlist.json'), 'utf8')) as Allowlist;
}
