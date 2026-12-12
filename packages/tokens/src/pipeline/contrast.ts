import { collectVars } from './emit.ts';
import { contrastRatio, modes, type Mode } from './model.ts';
import type { ResolvedTokens } from './source.ts';

export type PairKind = 'text' | 'ui';

export interface ContrastPair {
  fg: string;
  bg: string;
  kind: PairKind;
}

export const thresholds: Record<PairKind, number> = { text: 4.5, ui: 3 };

export interface PairResult {
  pair: ContrastPair;
  theme: Mode;
  ratio: number;
  required: number;
  passes: boolean;
  fgHex: string;
  bgHex: string;
}

export interface ContrastReport {
  results: PairResult[];
  problems: string[];
}

export function colourTable(resolved: ResolvedTokens, mode: Mode): Map<string, string> {
  const { vars } = collectVars(resolved, 'web');
  return new Map(vars.filter((v) => v.hex !== undefined).map((v) => [v.name, v.hex?.[mode] ?? '']));
}

function translucentNames(resolved: ResolvedTokens): Set<string> {
  const { vars } = collectVars(resolved, 'web');
  const names = new Set<string>();
  for (const v of vars) {
    if (v.hex === undefined) continue;
    const alphas = modes.map((mode) => resolved.models[mode].get(v.path)?.alpha ?? 1);
    if (alphas.some((alpha) => alpha < 1)) names.add(v.name);
  }
  return names;
}

export function checkContrast(pairs: readonly ContrastPair[], resolved: ResolvedTokens): ContrastReport {
  const results: PairResult[] = [];
  const problems: string[] = [];
  const translucent = translucentNames(resolved);
  const known = colourTable(resolved, 'light');
  for (const mode of modes) {
    const table = colourTable(resolved, mode);
    for (const pair of pairs) {
      const alphaToken = [pair.fg, pair.bg].find((name) => translucent.has(name));
      if (alphaToken !== undefined) {
        if (mode === 'light') problems.push(`pair ${pair.fg} on ${pair.bg}: ${alphaToken} has alpha below 1, so a raw hex contrast check would be wrong`);
        continue;
      }
      const fgHex = table.get(pair.fg);
      const bgHex = table.get(pair.bg);
      if (fgHex === undefined || bgHex === undefined) {
        if (mode === 'light') problems.push(`pair ${pair.fg} on ${pair.bg}: unknown token ${fgHex === undefined ? pair.fg : pair.bg}`);
        continue;
      }
      const ratio = contrastRatio(fgHex, bgHex);
      const required = thresholds[pair.kind];
      const passes = ratio >= required;
      results.push({ pair, theme: mode, ratio, required, passes, fgHex, bgHex });
      if (!passes) {
        problems.push(`${pair.fg} on ${pair.bg} (${pair.kind}) in ${mode}: ${ratio.toFixed(2)}:1, needs ${String(required)}:1`);
      }
    }
  }
  const declared = new Set(pairs.map((p) => p.fg));
  for (const name of known.keys()) {
    if (name.endsWith('-foreground') && !declared.has(name)) problems.push(`${name} has no declared contrast pair (DS-006)`);
  }
  const listed = new Set(pairs.map((p) => `${p.fg}|${p.bg}|${p.kind}`));
  for (const required of requiredPairs([...known.keys()])) {
    if (!listed.has(`${required.fg}|${required.bg}|${required.kind}`)) {
      problems.push(`required pair ${required.fg} on ${required.bg} (${required.kind}) is not declared (DS-058)`);
    }
  }
  return { results, problems };
}

export function requiredPairs(tokenNames: readonly string[]): ContrastPair[] {
  const roles = tokenNames
    .filter((n) => n.endsWith('-subtle-foreground'))
    .map((n) => n.slice(0, -'-subtle-foreground'.length))
    .filter((role) => role !== 'primary');
  const surfaces = ['background', 'card', 'canvas', 'raised'];
  return [
    ...roles.flatMap((role): ContrastPair[] => [
      { fg: `${role}-subtle-foreground`, bg: `${role}-subtle`, kind: 'text' },
      { fg: `${role}-icon`, bg: `${role}-subtle`, kind: 'ui' },
      ...surfaces.map((bg): ContrastPair => ({ fg: `${role}-icon`, bg, kind: 'ui' })),
    ]),
    ...['canvas', 'sunken', 'raised'].flatMap((bg): ContrastPair[] => [
      { fg: 'foreground', bg, kind: 'text' },
      { fg: 'muted-foreground', bg, kind: 'text' },
    ]),
  ];
}
