import { join } from 'node:path';
import * as radix from '@radix-ui/colors';
import { describe, expect, it } from 'vitest';
import { build, loadResolved } from '../src/pipeline/build.ts';
import { checkContrast, colourTable, type ContrastPair } from '../src/pipeline/contrast.ts';
import { contrastRatio, modes } from '../src/pipeline/model.ts';
import { readPairs } from '../src/pipeline/build.ts';
import { colourOf, editTree, makeFixture, node, pairsFile, readTree, realBuild, runScript, srcDir } from './helpers.ts';

const roles = ['success', 'warning', 'danger', 'info', 'neutral', 'ai'] as const;
const scaleOf = { success: 'grass', warning: 'amber', danger: 'tomato', info: 'blue', neutral: 'sand', ai: 'violet' } as const;

function ramp(name: string): Record<string, string> {
  return (radix as unknown as Record<string, Record<string, string>>)[name] ?? {};
}

function step(name: string, n: number): string {
  const base = name.replace(/Dark$/, '');
  return ramp(name)[`${base}${String(n)}`] ?? '';
}

describe('DST-006: every declared pair passes in light and dark', () => {
  it('the real contrast.pairs.json has no problems and covers both themes', async () => {
    const { contrast } = await realBuild();
    expect(contrast.problems).toEqual([]);
    for (const mode of modes) {
      const rows = contrast.results.filter((r) => r.theme === mode);
      expect(rows.length).toBeGreaterThan(80);
      for (const row of rows) expect(row.ratio, `${row.pair.fg} on ${row.pair.bg} ${mode}`).toBeGreaterThanOrEqual(row.pair.kind === 'text' ? 4.5 : 3);
    }
  });

  it('the contrast script exits zero on the real source', () => {
    const result = runScript('contrast', []);
    expect(result.status).toBe(0);
  });
});

describe('DST-007: the script fails on a weak pair and on a foreground without a pair', () => {
  it('lists the 3.9:1 text pair and the undeclared -foreground token with theme and ratio', () => {
    const fixture = makeFixture();
    const weak = '#80807b';
    const ratio = contrastRatio(weak, '#fdfdfc');
    expect(ratio).toBeGreaterThan(3.8);
    expect(ratio).toBeLessThan(4);
    editTree(join(fixture.src, 'semantic', 'color.light.json'), (tree) => {
      const colour = node(tree, 'color');
      node(tree, 'color.muted-foreground')['$value'] = weak;
      colour['zebra-foreground'] = { $type: 'color', $value: '{color.white}' };
    });
    editTree(join(fixture.src, 'semantic', 'color.dark.json'), (tree) => {
      node(tree, 'color')['zebra-foreground'] = { $type: 'color', $value: '{color.white}' };
    });
    const result = runScript('contrast', ['--src', fixture.src, '--pairs', fixture.pairs]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(`muted-foreground on background (text) in light: ${ratio.toFixed(2)}:1, needs 4.5:1`);
    expect(result.stderr).toContain('zebra-foreground has no declared contrast pair');
  });
});

describe('DST-006: translucent tokens cannot be contrast pairs', () => {
  it('rejects a declared pair that names a token with alpha below 1', async () => {
    const { resolved } = await realBuild();
    const report = checkContrast([{ fg: 'foreground', bg: 'scrim', kind: 'ui' }], resolved);
    expect(report.problems.some((p) => p.includes('scrim') && p.includes('alpha'))).toBe(true);
    expect(report.results).toEqual([]);
  });
});

describe('DST-074: Ink + Indigo resolves as decided', () => {
  it('primary is sand 12, ring and link are indigo, solid fills are step 11 and amber is step 9 with amber 12', async () => {
    const result = await realBuild();
    expect(colourOf(result, 'light', 'primary')).toBe(step('sand', 12));
    expect(colourOf(result, 'dark', 'primary')).toBe(step('sandDark', 12));
    expect(colourOf(result, 'light', 'ring')).toBe(step('indigo', 9));
    expect(colourOf(result, 'dark', 'ring')).toBe(step('indigoDark', 10));
    expect(colourOf(result, 'light', 'link')).toBe(step('indigo', 11));
    expect(colourOf(result, 'dark', 'link')).toBe(step('indigoDark', 11));
    for (const role of roles.filter((r) => r !== 'warning')) {
      const solid = role === 'neutral' ? 'neutral-fill' : role;
      expect(colourOf(result, 'light', solid)).toBe(step(scaleOf[role], 11));
      expect(colourOf(result, 'dark', solid)).toBe(step(`${scaleOf[role]}Dark`, 11));
    }
    expect(colourOf(result, 'light', 'warning')).toBe(step('amber', 9));
    expect(colourOf(result, 'dark', 'warning')).toBe(step('amberDark', 9));
    expect(colourOf(result, 'light', 'warning-foreground')).toBe(step('amber', 12));
    expect(colourOf(result, 'dark', 'warning-foreground')).toBe(step('amber', 12));
    expect(result.contrast.problems).toEqual([]);
  });

  it('a Direction B style swap of primary rebuilds touching only semantic alias files', async () => {
    const fixture = makeFixture();
    for (const mode of modes) {
      editTree(join(fixture.src, 'semantic', `color.${mode}.json`), (tree) => {
        node(tree, 'color.primary')['$value'] = mode === 'light' ? '{color.brand.11}' : '{color.brandDark.9}';
      });
    }
    const swapped = await build({ srcDir: fixture.src, pairsFile: fixture.pairs });
    expect(swapped.files['css/tokens.css']).toContain('--primary:');
    expect(swapped.contrast.results.length).toBeGreaterThan(0);
  });

  it('no source description carries a pending D-10 marker', () => {
    for (const file of ['primitive/color.json', 'semantic/color.light.json', 'semantic/color.dark.json']) {
      expect(JSON.stringify(readTree(join(srcDir, file)))).not.toMatch(/pending D-10/i);
    }
  });
});

describe('DST-076: the added pairs are declared and a weak solid fill is caught', () => {
  it('every role has its subtle, icon and surface pairs in the real list, and they pass in both themes', async () => {
    const pairs = readPairs(pairsFile);
    const has = (fg: string, bg: string, kind: string) => pairs.some((p) => p.fg === fg && p.bg === bg && p.kind === kind);
    for (const role of roles) {
      expect(has(`${role}-subtle-foreground`, `${role}-subtle`, 'text'), role).toBe(true);
      expect(has(`${role}-icon`, `${role}-subtle`, 'ui'), role).toBe(true);
      for (const surface of ['background', 'card', 'canvas', 'raised']) expect(has(`${role}-icon`, surface, 'ui'), `${role} ${surface}`).toBe(true);
    }
    const { contrast } = await realBuild();
    expect(contrast.results.filter((r) => r.pair.fg === 'danger-icon' && r.pair.bg === 'raised').map((r) => r.theme).sort()).toEqual(['dark', 'light']);
  });

  it('a fixture with grass step 9 under white text fails', () => {
    const fixture = makeFixture();
    for (const mode of modes) {
      editTree(join(fixture.src, 'semantic', `color.${mode}.json`), (tree) => {
        node(tree, 'color')['grass-nine'] = { $type: 'color', $value: '{color.grass.9}' };
      });
    }
    editTree(fixture.pairs, (tree) => {
      const list = tree['pairs'] as ContrastPair[];
      list.push({ fg: 'card', bg: 'grass-nine', kind: 'text' });
    });
    const result = runScript('contrast', ['--src', fixture.src, '--pairs', fixture.pairs]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('card on grass-nine (text) in light');
  });

  it('a fixture with a missing added pair fails and names it', () => {
    const fixture = makeFixture();
    editTree(fixture.pairs, (tree) => {
      tree['pairs'] = (tree['pairs'] as ContrastPair[]).filter((p) => !(p.fg === 'info-icon' && p.bg === 'info-subtle'));
    });
    const result = runScript('contrast', ['--src', fixture.src, '--pairs', fixture.pairs]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('required pair info-icon on info-subtle (ui) is not declared');
  });
});

describe('DST-082: surface tokens and the nav marker', () => {
  it('canvas, sunken, raised and nav-marker have the DS-061 values in both themes', async () => {
    const result = await realBuild();
    expect(colourOf(result, 'light', 'canvas')).toBe(step('sand', 2));
    expect(colourOf(result, 'dark', 'canvas')).toBe(step('sandDark', 1));
    expect(colourOf(result, 'light', 'sunken')).toBe(step('sand', 2));
    expect(colourOf(result, 'dark', 'sunken')).toBe(step('sandDark', 1));
    expect(colourOf(result, 'light', 'raised')).toBe('#ffffff');
    expect(colourOf(result, 'dark', 'raised')).toBe(step('sandDark', 3));
    expect(colourOf(result, 'dark', 'popover')).toBe(step('sandDark', 3));
    expect(colourOf(result, 'dark', 'card')).toBe(step('sandDark', 2));
    expect(colourOf(result, 'light', 'nav-marker')).toBe(step('indigo', 9));
    expect(colourOf(result, 'dark', 'nav-marker')).toBe(step('indigoDark', 9));
  });

  it('foreground and muted-foreground pass 4.5:1 on canvas, sunken and raised, and nav-marker has no pair', async () => {
    const { contrast } = await realBuild();
    for (const bg of ['canvas', 'sunken', 'raised']) {
      for (const fg of ['foreground', 'muted-foreground']) {
        const rows = contrast.results.filter((r) => r.pair.fg === fg && r.pair.bg === bg);
        expect(rows.map((r) => r.theme).sort(), `${fg} on ${bg}`).toEqual(['dark', 'light']);
        for (const row of rows) expect(row.ratio).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(readPairs(pairsFile).filter((p) => p.fg === 'nav-marker' || p.bg === 'nav-marker')).toEqual([]);
  });
});

describe('DST-083: tinted text is step 12 in light', () => {
  const reference: Record<string, number> = { success: 10.85, info: 11.26, danger: 10.34, warning: 10.47, neutral: 14.32, ai: 11.99 };

  it('every role subtle-foreground is step 12 on step 3 at the reference ratio, and every icon is at least 3:1', async () => {
    const result = await realBuild();
    const table = colourTable(result.resolved, 'light');
    for (const role of roles) {
      const fg = table.get(`${role}-subtle-foreground`) ?? '';
      const bg = table.get(`${role}-subtle`) ?? '';
      expect(fg).toBe(step(scaleOf[role], 12));
      expect(contrastRatio(fg, bg)).toBeCloseTo(reference[role] ?? 0, 1);
      expect(contrastRatio(table.get(`${role}-icon`) ?? '', bg)).toBeGreaterThanOrEqual(3);
    }
  });

  it('the dark subtle-foreground is still step 11', async () => {
    const result = await realBuild();
    const table = colourTable(result.resolved, 'dark');
    for (const role of roles) expect(table.get(`${role}-subtle-foreground`)).toBe(step(`${scaleOf[role]}Dark`, 11));
  });

  it('a fixture that sets light danger-subtle-foreground back to tomato step 11 fails at about 4.33:1', async () => {
    const fixture = makeFixture();
    editTree(join(fixture.src, 'semantic', 'color.light.json'), (tree) => {
      node(tree, 'color.danger-subtle-foreground')['$value'] = '{color.tomato.11}';
    });
    const resolved = await loadResolved(fixture.src);
    const report = checkContrast(readPairs(fixture.pairs), resolved);
    expect(report.problems.join('\n')).toMatch(/danger-subtle-foreground on danger-subtle \(text\) in light: 4\.3\d:1/);
    const result = runScript('contrast', ['--src', fixture.src, '--pairs', fixture.pairs]);
    expect(result.status).not.toBe(0);
  });
});
