import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, type BuildResult } from '../src/pipeline/build.ts';
import { isRecord, type TokenTree } from '../src/pipeline/model.ts';

export const packageRoot = join(import.meta.dirname, '..');
export const srcDir = join(packageRoot, 'src');
export const pairsFile = join(packageRoot, 'contrast.pairs.json');

let cached: Promise<BuildResult> | undefined;

export function realBuild(): Promise<BuildResult> {
  cached ??= build({ srcDir, pairsFile });
  return cached;
}

export interface Fixture {
  src: string;
  pairs: string;
  dir: string;
}

export function makeFixture(): Fixture {
  const dir = mkdtempSync(join(tmpdir(), 'gearlivo-tokens-'));
  const src = join(dir, 'src');
  for (const tier of ['primitive', 'semantic', 'component']) cpSync(join(srcDir, tier), join(src, tier), { recursive: true });
  const pairs = join(dir, 'contrast.pairs.json');
  cpSync(pairsFile, pairs);
  return { src, pairs, dir };
}

export function readTree(file: string): TokenTree {
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (!isRecord(parsed)) throw new Error(`${file} is not an object`);
  return parsed;
}

export function editTree(file: string, edit: (tree: TokenTree) => void): void {
  const tree = readTree(file);
  edit(tree);
  writeFileSync(file, JSON.stringify(tree, null, 2));
}

export function node(tree: TokenTree, path: string): TokenTree {
  let current: TokenTree = tree;
  for (const key of path.split('.')) {
    const next = current[key];
    if (!isRecord(next)) throw new Error(`no token group or token at ${path}`);
    current = next;
  }
  return current;
}

export function runScript(script: 'build' | 'contrast', args: string[]) {
  const result = spawnSync(process.execPath, [join(packageRoot, 'scripts', `${script}.ts`), ...args], { encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

export function colourOf(build: BuildResult, mode: 'light' | 'dark', name: string): string {
  const leaf = build.resolved.models[mode].get(`color.${name}`);
  if (typeof leaf?.value !== 'string') throw new Error(`no colour ${name} in ${mode}`);
  return leaf.value;
}

export function cssVarNames(css: string): Set<string> {
  return new Set([...css.matchAll(/^\s*--([a-z0-9-]+):/gm)].flatMap((m) => (m[1] === undefined ? [] : [m[1]])));
}

export function referencedVarNames(text: string): Set<string> {
  return new Set([...text.matchAll(/var\(--([a-z0-9-]+)\)/g)].flatMap((m) => (m[1] === undefined ? [] : [m[1]])));
}
