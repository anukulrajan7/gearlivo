import { mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as radix from '@radix-ui/colors';
import { describe, expect, it } from 'vitest';
import { build, loadResolved } from '../src/pipeline/build.ts';
import { checkTiers } from '../src/pipeline/source.ts';
import { readSource } from '../src/pipeline/source.ts';
import { TokenBuildError } from '../src/pipeline/model.ts';
import { cssVarNames, editTree, makeFixture, node, packageRoot, realBuild, referencedVarNames, srcDir } from './helpers.ts';

describe('DST-001: components reference semantic or component tokens, never primitives', () => {
  it('the real source passes the graph check', () => {
    expect(checkTiers(readSource(srcDir))).toEqual([]);
  });

  it('a fixture component token that references a primitive fails the check', async () => {
    const fixture = makeFixture();
    editTree(join(fixture.src, 'component', 'button.json'), (tree) => {
      node(tree, 'button')['bad'] = { $type: 'color', $value: '{color.sand.12}' };
    });
    await expect(loadResolved(fixture.src)).rejects.toThrow(/component token button\.bad references primitive color\.sand\.12/);
  });

  it('a fixture component token that references a scale primitive fails the check', async () => {
    const fixture = makeFixture();
    editTree(join(fixture.src, 'component', 'badge.json'), (tree) => {
      node(tree, 'badge')['radius'] = { $type: 'dimension', $value: '{scale.radius.4}' };
    });
    await expect(loadResolved(fixture.src)).rejects.toThrow(/badge\.radius references primitive scale\.radius\.4/);
  });
});

describe('DST-002: web and native outputs use identical variable names', () => {
  it('tokens.css and native/global.css define the same names, except mobile-only type roles', async () => {
    const { files } = await realBuild();
    const web = cssVarNames(files['css/tokens.css'] ?? '');
    const native = cssVarNames(files['native/global.css'] ?? '');
    const onlyNative = [...native].filter((n) => !web.has(n));
    const onlyWeb = [...web].filter((n) => !native.has(n));
    expect(onlyWeb).toEqual([]);
    expect(onlyNative.sort()).toEqual(['text-mono-xl-family', 'text-mono-xl-line-height', 'text-mono-xl-size', 'text-mono-xl-weight']);
  });

  it('every colour variable is used by the Tailwind 4 theme, the Tailwind 3 preset and theme.ts', async () => {
    const { files } = await realBuild();
    const defined = cssVarNames(files['css/tokens.css'] ?? '');
    const colours = [...(files['css/tokens.css'] ?? '').matchAll(/^\s*--([a-z-]+): [\d.]+ [\d.]+% [\d.]+%/gm)].flatMap((m) => (m[1] === undefined ? [] : [m[1]]));
    expect(colours.length).toBeGreaterThan(80);
    const theme = files['tailwind/theme.css'] ?? '';
    const preset = files['tailwind/preset.cjs'] ?? '';
    const nativeTheme = files['native/theme.ts'] ?? '';
    for (const name of new Set(colours)) {
      expect(theme, `theme.css ${name}`).toContain(`--color-${name}: hsl(var(--${name}))`);
      expect(preset, `preset ${name}`).toContain(`hsl(var(--${name})`);
      expect(nativeTheme, `theme.ts ${name}`).toContain(`"${name}":`);
    }
    const nativeDefined = cssVarNames(files['native/global.css'] ?? '');
    for (const used of referencedVarNames(theme)) expect(defined.has(used), `theme.css uses ${used}`).toBe(true);
    for (const used of referencedVarNames(preset)) expect(nativeDefined.has(used), `preset uses ${used}`).toBe(true);
  });

  it('the preset loads as a CommonJS Tailwind preset', async () => {
    const { files } = await realBuild();
    const dir = mkdtempSync(join(tmpdir(), 'gearlivo-preset-'));
    const file = join(dir, 'preset.cjs');
    writeFileSync(file, files['tailwind/preset.cjs'] ?? '');
    const loaded: unknown = createRequire(import.meta.url)(file);
    expect(loaded).toHaveProperty('theme.extend.colors.background');
  });
});

describe('DST-003: the build fails and names the token', () => {
  it('a semantic token missing in dark fails', async () => {
    const fixture = makeFixture();
    editTree(join(fixture.src, 'semantic', 'color.dark.json'), (tree) => {
      delete node(tree, 'color')['link'];
    });
    const error = await loadResolved(fixture.src).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TokenBuildError);
    expect((error as TokenBuildError).message).toContain('color.link has no value in dark');
  });

  it('an alias cycle fails and names the tokens', async () => {
    const fixture = makeFixture();
    editTree(join(fixture.src, 'semantic', 'color.light.json'), (tree) => {
      const colour = node(tree, 'color');
      colour['loop-a'] = { $type: 'color', $value: '{color.loop-b}' };
      colour['loop-b'] = { $type: 'color', $value: '{color.loop-a}' };
    });
    editTree(join(fixture.src, 'semantic', 'color.dark.json'), (tree) => {
      const colour = node(tree, 'color');
      colour['loop-a'] = { $type: 'color', $value: '{color.loop-b}' };
      colour['loop-b'] = { $type: 'color', $value: '{color.loop-a}' };
    });
    await expect(loadResolved(fixture.src)).rejects.toThrow(/Circular definition cycle for \{color\.loop-a\}/);
  });

  it('an alias that cannot be resolved fails and names it', async () => {
    const fixture = makeFixture();
    for (const mode of ['light', 'dark']) {
      editTree(join(fixture.src, 'semantic', `color.${mode}.json`), (tree) => {
        node(tree, 'color')['dangling'] = { $type: 'color', $value: '{color.nowhere.1}' };
      });
    }
    await expect(loadResolved(fixture.src)).rejects.toThrow(/\{color\.dangling\} tries to reference \{color\.nowhere\.1\}/);
  });
});

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    if (entry === 'node_modules') return [];
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? filesUnder(full) : [full];
  });
}

describe('DST-008: an alternate brand ramp rebuilds without touching components', () => {
  it('swapping color.brand to the iris ramp builds, passes contrast and leaves component files alone', async () => {
    const fixture = makeFixture();
    const before = Object.fromEntries(filesUnder(join(fixture.src, 'component')).map((f) => [f, readFileSync(f, 'utf8')]));
    editTree(join(fixture.src, 'primitive', 'color.json'), (tree) => {
      for (const [group, source] of [['brand', radix.iris], ['brandDark', radix.irisDark]] as const) {
        for (let i = 1; i <= 12; i++) {
          const hex = (source as Record<string, string>)[`iris${String(i)}`];
          node(tree, `color.${group}.${String(i)}`)['$value'] = hex;
        }
      }
    });
    const result = await build({ srcDir: fixture.src, pairsFile: fixture.pairs });
    expect(result.contrast.problems).toEqual([]);
    expect(result.files['css/tokens.css']).not.toBe((await realBuild()).files['css/tokens.css']);
    for (const [file, text] of Object.entries(before)) expect(readFileSync(file, 'utf8')).toBe(text);
  });

  it('no component source and no ui package names color.brand', () => {
    for (const dir of ['component']) {
      for (const file of filesUnder(join(srcDir, dir))) expect(readFileSync(file, 'utf8')).not.toMatch(/color\.(brand|neutral)/);
    }
    for (const pkg of ['ui-web', 'ui-native']) {
      const root = join(packageRoot, '..', pkg);
      for (const file of filesUnder(root).filter((f) => /\.(ts|tsx|css|json)$/.test(f))) {
        expect(readFileSync(file, 'utf8'), file).not.toMatch(/color\.brand/);
      }
    }
  });

  it('a fixture file write is isolated from the real source', () => {
    const fixture = makeFixture();
    writeFileSync(join(fixture.src, 'primitive', 'extra.json'), '{}');
    expect(readdirSync(join(srcDir, 'primitive'))).not.toContain('extra.json');
  });
});
