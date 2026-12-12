import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('apps/workbench', () => {
  it('T0: the placeholder story exists', () => {
    expect(readdirSync(new URL('../src', import.meta.url))).toContain('Placeholder.stories.tsx');
  });
});
