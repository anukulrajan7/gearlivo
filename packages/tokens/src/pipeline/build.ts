import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { checkContrast, colourTable, type ContrastPair, type ContrastReport } from './contrast.ts';
import {
  emitNativeGlobalCss,
  emitNativeTheme,
  emitTailwindPreset,
  emitTailwindTheme,
  emitTokensCss,
  emitTypes,
} from './emit.ts';
import { isRecord, modes, TokenBuildError } from './model.ts';
import { readSource, resolveSource, type ResolvedTokens } from './source.ts';

export interface BuildOptions {
  srcDir: string;
  pairsFile: string;
}

export interface BuildResult {
  resolved: ResolvedTokens;
  files: Record<string, string>;
  contrast: ContrastReport;
}

export function readPairs(pairsFile: string): ContrastPair[] {
  const parsed: unknown = JSON.parse(readFileSync(pairsFile, 'utf8'));
  const list = isRecord(parsed) ? parsed['pairs'] : undefined;
  if (!Array.isArray(list)) throw new TokenBuildError([`${pairsFile} has no "pairs" array`]);
  return list as ContrastPair[];
}

export async function loadResolved(srcDir: string): Promise<ResolvedTokens> {
  return resolveSource(readSource(srcDir));
}

export async function build(options: BuildOptions): Promise<BuildResult> {
  const resolved = await loadResolved(options.srcDir);
  const pairs = readPairs(options.pairsFile);
  const contrast = checkContrast(pairs, resolved);
  const breakpoints: Record<string, string> = {};
  for (const [path, leaf] of resolved.models.light) {
    if (path.startsWith('breakpoint.')) breakpoints[path.slice('breakpoint.'.length)] = String(leaf.value);
  }
  const resolvedPairs = contrast.results.map((r) => ({
    fg: r.pair.fg,
    bg: r.pair.bg,
    kind: r.pair.kind,
    theme: r.theme,
    fgHex: r.fgHex,
    bgHex: r.bgHex,
    ratio: Number(r.ratio.toFixed(2)),
    required: r.required,
  }));
  const colours = Object.fromEntries(modes.map((mode) => [mode, Object.fromEntries(colourTable(resolved, mode))]));
  const files: Record<string, string> = {
    'css/tokens.css': emitTokensCss(resolved, breakpoints),
    'tailwind/theme.css': emitTailwindTheme(resolved),
    'tailwind/preset.cjs': emitTailwindPreset(resolved),
    'native/global.css': emitNativeGlobalCss(resolved),
    'native/theme.ts': emitNativeTheme(resolved),
    'types/tokens.d.ts': emitTypes(resolved),
    'contrast/pairs.resolved.json': `${JSON.stringify({ pairs: resolvedPairs, colours }, null, 2)}\n`,
  };
  return { resolved, files, contrast };
}

export function writeFiles(outDir: string, files: Record<string, string>): void {
  for (const [relative, content] of Object.entries(files)) {
    const target = join(outDir, relative);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}
