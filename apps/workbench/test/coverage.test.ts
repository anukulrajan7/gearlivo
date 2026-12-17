import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadManifests } from '../parity/load.ts';

interface StoryModule {
  default: { title: string };
  [exportName: string]: unknown;
}

const modules = import.meta.glob<StoryModule>('../src/stories/composites/*.stories.tsx', { eager: true });

function covered(module: StoryModule): Set<string> {
  const tokens = new Set<string>();
  for (const [name, story] of Object.entries(module)) {
    if (name === 'default' || typeof story !== 'object' || story === null) continue;
    const parameters = (story as { parameters?: { covers?: string[] } }).parameters;
    for (const token of parameters?.covers ?? []) tokens.add(token);
  }
  return tokens;
}

function storyExports(module: StoryModule): string[] {
  return Object.keys(module).filter((name) => name !== 'default');
}

describe('DST-023, DST-063: every composite has a story for each variant and state in its slots.json', () => {
  const byTitle = new Map(Object.values(modules).map((module) => [module.default.title, module]));

  for (const manifest of loadManifests('ui-web')) {
    it(`${manifest.composite}: a story covers every variant and state value`, () => {
      const module = byTitle.get(`Composites/${manifest.composite}`);
      expect(module, `no story file titled Composites/${manifest.composite}`).toBeDefined();
      if (module === undefined) return;
      const have = covered(module);
      const missing: string[] = [];
      for (const [axis, values] of Object.entries(manifest.variants)) {
        for (const value of values) if (!have.has(`${axis}:${value}`)) missing.push(`${axis}:${value}`);
      }
      expect(missing, `${manifest.composite} has no story with parameters.covers for`).toEqual([]);
      expect(storyExports(module).length).toBeGreaterThan(0);
    });
  }

  it('every story file in src/stories/composites belongs to a composite in ui-web', () => {
    const names = new Set(loadManifests('ui-web').map((manifest) => `Composites/${manifest.composite}`));
    const files = readdirSync(join(import.meta.dirname, '..', 'src', 'stories', 'composites'));
    expect(files.length).toBe(names.size);
    for (const module of Object.values(modules)) expect(names.has(module.default.title), module.default.title).toBe(true);
  });
});
