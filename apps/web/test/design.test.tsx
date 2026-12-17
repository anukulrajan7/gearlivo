import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createWorld, expectNoMissingKeys } from './harness.tsx';

afterEach(() => {
  expectNoMissingKeys();
});

const tokensCss = readFileSync(createRequire(join(import.meta.dirname, 'package.json')).resolve('@gearlivo/tokens/css/tokens.css'), 'utf8');
const appCss = readFileSync(join(import.meta.dirname, '..', 'src', 'styles.css'), 'utf8');
const indexHtml = readFileSync(join(import.meta.dirname, '..', 'index.html'), 'utf8');

function block(css: string, opener: string): string {
  const start = css.indexOf(opener);
  if (start === -1) return '';
  const end = css.indexOf('\n}\n', start);
  return css.slice(start, end === -1 ? undefined : end);
}

// The computed-style halves of these IDs need a real browser (Playwright, T14). Here: the CSS the browser will compute from.
describe('design tokens in the web app (component-level parts)', () => {
  it('DST-004: the dark palette redefines --background under prefers-color-scheme and the page forces no theme', () => {
    const dark = block(tokensCss, '@media (prefers-color-scheme: dark)');
    expect(dark).toContain('--background:');
    expect(indexHtml).not.toMatch(/class="[^"]*dark/);
  });

  it('DST-010: Inter leads the sans stack with the Indic Noto fonts, JetBrains Mono is the mono face, and only Noto 400 and 600 ship', () => {
    const sans = /--font-sans: ([^;]+);/.exec(tokensCss)?.[1] ?? '';
    expect(sans.startsWith('"Inter"')).toBe(true);
    for (const family of ['Devanagari', 'Telugu', 'Tamil', 'Kannada', 'Bengali']) expect(sans).toContain(`Noto Sans ${family}`);
    expect(tokensCss).toMatch(/--font-mono: "JetBrains Mono"/);
    const notoWeights = [...appCss.matchAll(/noto-sans-devanagari\/(\d+)\.css/g)].map((match) => match[1]);
    expect(notoWeights.sort()).toEqual(['400', '600']);
  });

  it('DST-012: under reduced motion every duration token is zero, and the web frame uses no animation class', async () => {
    const reduced = block(tokensCss, '@media (prefers-reduced-motion: reduce)');
    for (const name of ['fast', 'base', 'slow', 'settle']) expect(reduced).toMatch(new RegExp(`--duration-${name}: 0\\.01ms`));
    const world = await createWorld();
    const view = world.open('/');
    await screen.findByRole('heading', { level: 1, name: 'Home' });
    expect(view.container.innerHTML).not.toMatch(/animate-/);
  });
});
