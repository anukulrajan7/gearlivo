import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'tailwindcss';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? sources(full) : /\.tsx?$/.test(name) ? [full] : [];
  });
}

async function build(): Promise<string> {
  const theme = readFileSync(join(root, '..', 'tokens', 'dist', 'tailwind', 'theme.css'), 'utf8');
  const compiler = await compile(`@tailwind utilities;\n${theme}`, {
    loadStylesheet: (id, base) => Promise.resolve({ content: '', base, path: id }),
  });
  const candidates = new Set<string>();
  for (const file of sources(join(root, 'src'))) {
    for (const token of readFileSync(file, 'utf8').split(/[\s'"`<>{}()=,;]+/)) candidates.add(token);
  }
  return compiler.build([...candidates]);
}

describe('built CSS', () => {
  it('DST-085: the token utilities the components use are generated, and the CSS has no blur or backdrop filter', async () => {
    const css = await build();
    for (const utility of [
      'text-label',
      'text-title-page',
      'text-display-number',
      'text-mono-lg',
      'rounded-xs',
      'rounded-lg',
      'max-w-list',
      'shadow-elev-3',
      'bg-scrim',
      'bg-success-subtle',
      'text-success-icon',
      'bg-neutral-subtle',
      'bg-primary-hover',
      'outline-ring',
      'text-link',
      'bg-destructive',
    ]) {
      expect(css, utility).toContain(utility);
    }
    expect(css).not.toMatch(/backdrop-filter|blur\(/);
  });

  it('DS-036: no class list pairs focus-visible:outline-2 or data-[highlighted]:outline-2 with outline-none or outline-hidden, which sets outline-style none in Tailwind 4 and hides the ring', () => {
    const offenders: string[] = [];
    for (const file of sources(join(root, 'src'))) {
      for (const literal of readFileSync(file, 'utf8').match(/'[^'\n]*'|"[^"\n]*"|`[^`\n]*`/g) ?? []) {
        if (/(focus-visible|data-\[highlighted\]):outline-2/.test(literal) && /(^|[\s'"`])outline-(none|hidden)([\s'"`]|$)/.test(literal)) offenders.push(`${file}: ${literal.slice(0, 80)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
