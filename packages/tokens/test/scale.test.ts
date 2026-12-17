import { describe, expect, it } from 'vitest';
import { lineHeightFor, lookupState, scripts, stateMap, unknownState } from '../src/index.ts';
import { realBuild } from './helpers.ts';

function modelValue(build: Awaited<ReturnType<typeof realBuild>>, path: string): string {
  const leaf = build.resolved.models.light.get(path);
  if (leaf === undefined) throw new Error(`missing token ${path}`);
  return String(leaf.value);
}

function cssValue(css: string, name: string, media = ''): string | undefined {
  const scope = media === '' ? css.slice(0, css.indexOf('@media')) : css.slice(css.indexOf(media));
  return new RegExp(`--${name}: ([^;]+);`).exec(scope)?.[1];
}

describe('DST-084: layout tokens', () => {
  it('exist with the DS-063 values and sit on the 8 px grid', async () => {
    const result = await realBuild();
    const expected: Record<string, string> = {
      'layout.page-gutter.web': '16px', 'layout.page-gutter.md': '24px', 'layout.page-gutter.lg': '32px', 'layout.page-gutter.xl': '40px', 'layout.page-gutter.mobile': '16px',
      'layout.section-gap.web': '32px', 'layout.section-gap.mobile': '24px',
      'layout.card-padding.web': '24px', 'layout.card-padding.mobile': '16px',
      'layout.field-gap': '16px', 'layout.form-max': '720px', 'layout.read-max': '640px', 'layout.detail-max': '1280px', 'layout.list-max': '1440px',
    };
    for (const [path, value] of Object.entries(expected)) {
      expect(modelValue(result, path), path).toBe(value);
      expect(Number.parseFloat(value) % 8, `${path} is on the grid`).toBe(0);
    }
    const css = result.files['css/tokens.css'] ?? '';
    expect(cssValue(css, 'form-max')).toBe('720px');
    expect(cssValue(css, 'section-gap')).toBe('32px');
    expect(result.files['native/global.css']).toContain('--section-gap: 24px;');
  });

  it('the computed page gutter is 16, 24, 32 and 40 at viewports 600, 800, 1100 and 1300', async () => {
    const css = (await realBuild()).files['css/tokens.css'] ?? '';
    const gutterAt = (viewport: number): number => {
      let gutter = Number.parseFloat(cssValue(css, 'page-gutter') ?? 'NaN');
      for (const m of css.matchAll(/@media \(min-width: (\d+)px\) \{\s*:root \{\s*--page-gutter: (\d+)px;/g)) {
        if (viewport >= Number(m[1])) gutter = Number(m[2]);
      }
      return gutter;
    };
    expect([600, 800, 1100, 1300].map(gutterAt)).toEqual([16, 24, 32, 40]);
  });
});

describe('DST-086: type roles and per-script line heights', () => {
  const roles: Record<string, [web: [number, number] | undefined, mobile: [number, number], weight: number]> = {
    'display-number': [[32, 40], [28, 36], 600],
    'title-page': [[24, 32], [22, 28], 600],
    'title-section': [[18, 28], [18, 24], 600],
    'title-card': [[16, 24], [16, 24], 600],
    body: [[14, 20], [16, 24], 400],
    'body-lg': [[16, 24], [17, 24], 400],
    label: [[14, 20], [15, 20], 500],
    caption: [[12, 16], [13, 20], 500],
    'mono-sm': [[13, 20], [14, 20], 500],
    'mono-lg': [[16, 24], [17, 24], 500],
    'mono-xl': [undefined, [24, 32], 600],
  };

  it('every role has the C.1 web and mobile sizes, and mono-xl is mobile only', async () => {
    const result = await realBuild();
    const has = (path: string) => result.resolved.models.light.has(path);
    for (const [role, [web, mobile, weight]] of Object.entries(roles)) {
      expect(modelValue(result, `type.${role}.mobile.size`)).toBe(`${String(mobile[0])}px`);
      expect(modelValue(result, `type.${role}.mobile.line-height`)).toBe(`${String(mobile[1])}px`);
      expect(modelValue(result, `type.${role}.weight`)).toBe(String(weight));
      if (web === undefined) {
        expect(has(`type.${role}.web.size`)).toBe(false);
        expect(result.files['css/tokens.css']).not.toContain(`--text-${role}-`);
      } else {
        expect(modelValue(result, `type.${role}.web.size`)).toBe(`${String(web[0])}px`);
        expect(modelValue(result, `type.${role}.web.line-height`)).toBe(`${String(web[1])}px`);
        expect(result.files['css/tokens.css']).toContain(`--text-${role}-size: ${String(web[0] / 16)}rem;`);
      }
      expect(result.files['native/global.css']).toContain(`--text-${role}-size: ${String(mobile[0])}px;`);
    }
    expect(result.files['native/theme.ts']).toContain('"mono-xl"');
  });

  it('line height resolves per script to the C.1 table, rounded up to a multiple of 4', () => {
    const table: Record<number, [number, number, number]> = {
      12: [16, 20, 24], 13: [20, 24, 24], 14: [20, 24, 24], 15: [20, 24, 28], 16: [24, 28, 28], 17: [24, 28, 32],
      18: [28, 32, 32], 22: [28, 36, 40], 24: [32, 40, 44], 28: [36, 48, 48], 32: [40, 52, 56],
    };
    for (const [size, [latin, indic, telugu]] of Object.entries(table)) {
      const px = Number(size);
      expect(lineHeightFor(px, 'latin'), `${size} latin`).toBe(latin);
      for (const script of ['devanagari', 'bengali', 'tamil'] as const) expect(lineHeightFor(px, script), `${size} ${script}`).toBe(indic);
      for (const script of ['telugu', 'kannada'] as const) expect(lineHeightFor(px, script), `${size} ${script}`).toBe(telugu);
    }
    expect(lineHeightFor(16, 'devanagari')).toBe(28);
    expect(lineHeightFor(24, 'telugu')).toBe(44);
    expect(scripts).toHaveLength(6);
  });
});

describe('DST-016: the state map is complete and consistent', () => {
  it('has 149 vocabulary values plus the 7 values of homeSeverity, metricStatus and approvalFlag', () => {
    expect(stateMap).toHaveLength(156);
    const count = (group: string) => stateMap.filter((e) => e.group === group).length;
    expect(count('homeSeverity')).toBe(3);
    expect(count('metricStatus')).toBe(3);
    expect(count('approvalFlag')).toBe(1);
    expect(stateMap.filter((e) => !['homeSeverity', 'metricStatus', 'approvalFlag'].includes(e.group))).toHaveLength(149);
  });

  it('has one entry per group and value, a unique copy key of the right shape, a lucide-style icon and a label of at most 32 characters', () => {
    const pairs = new Set(stateMap.map((e) => `${e.group}.${e.value}`));
    expect(pairs.size).toBe(stateMap.length);
    expect(new Set(stateMap.map((e) => e.copyKey)).size).toBe(stateMap.length);
    for (const e of stateMap) {
      expect(e.copyKey).toMatch(new RegExp(`^common\\.state\\.${e.group}\\.[A-Za-z][A-Za-z]*$`));
      expect(e.icon, e.copyKey).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      if (!e.label.includes("{")) expect(e.label.length, e.copyKey).toBeLessThanOrEqual(32);
      expect(e.label, e.copyKey).not.toBe('');
    }
  });

  it('maps an unknown value to the neutral "Unknown status" entry (DS-018)', () => {
    expect(unknownState).toEqual({ role: 'neutral', icon: 'circle-help', label: 'Unknown status', copyKey: 'common.state.unknown' });
    expect(lookupState('asset', 'teleported')).toBe(unknownState);
    expect(lookupState('asset', 'overdue')).toBe(unknownState);
    expect(lookupState('assetDerived', 'overdue')).toMatchObject({ role: 'danger', icon: 'calendar-x' });
  });
});
