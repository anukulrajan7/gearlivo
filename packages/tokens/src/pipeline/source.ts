import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import StyleDictionary from 'style-dictionary';
import type { DesignTokens } from 'style-dictionary/types';
import {
  flatten,
  isRecord,
  referencesIn,
  toModel,
  TokenBuildError,
  type Mode,
  type Model,
  type TokenTree,
} from './model.ts';

export interface TokenSource {
  primitive: TokenTree[];
  semanticShared: TokenTree[];
  semanticByMode: Record<Mode, TokenTree>;
  component: TokenTree[];
}

function readJsonDir(dir: string): { file: string; tree: TokenTree }[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((file) => {
      const parsed: unknown = JSON.parse(readFileSync(join(dir, file), 'utf8'));
      if (!isRecord(parsed)) throw new TokenBuildError([`${join(dir, file)} is not a JSON object`]);
      return { file, tree: parsed };
    });
}

export function readSource(srcDir: string): TokenSource {
  const semantic = readJsonDir(join(srcDir, 'semantic'));
  const light = semantic.find((s) => s.file === 'color.light.json');
  const dark = semantic.find((s) => s.file === 'color.dark.json');
  if (!light || !dark) throw new TokenBuildError(['semantic/color.light.json and semantic/color.dark.json are both required']);
  return {
    primitive: readJsonDir(join(srcDir, 'primitive')).map((s) => s.tree),
    semanticShared: semantic.filter((s) => s !== light && s !== dark).map((s) => s.tree),
    semanticByMode: { light: light.tree, dark: dark.tree },
    component: readJsonDir(join(srcDir, 'component')).map((s) => s.tree),
  };
}

function pathsOf(trees: readonly TokenTree[]): Set<string> {
  return new Set(trees.flatMap((t) => flatten(t).map((l) => l.path)));
}

export function checkParity(source: TokenSource): string[] {
  const light = pathsOf([source.semanticByMode.light]);
  const dark = pathsOf([source.semanticByMode.dark]);
  return [
    ...[...light].filter((p) => !dark.has(p)).map((p) => `semantic token ${p} has no value in dark (DS-003)`),
    ...[...dark].filter((p) => !light.has(p)).map((p) => `semantic token ${p} has no value in light (DS-003)`),
  ];
}

export function checkTiers(source: TokenSource): string[] {
  const primitives = pathsOf(source.primitive);
  const problems: string[] = [];
  for (const leaf of source.component.flatMap((t) => flatten(t))) {
    for (const ref of referencesIn(leaf.value)) {
      if (primitives.has(ref)) problems.push(`component token ${leaf.path} references primitive ${ref} (DS-001)`);
    }
  }
  return problems;
}

function mergeTrees(trees: readonly TokenTree[]): TokenTree {
  const out: TokenTree = {};
  const merge = (target: TokenTree, from: TokenTree, trail: string) => {
    for (const [key, value] of Object.entries(from)) {
      const existing = target[key];
      if (isRecord(existing) && isRecord(value) && !('$value' in existing) && !('$value' in value)) {
        merge(existing, value, `${trail}${key}.`);
      } else if (key in target && !key.startsWith('$')) {
        throw new TokenBuildError([`token ${trail}${key} is defined twice`]);
      } else {
        target[key] = value;
      }
    }
  };
  for (const tree of trees) merge(out, structuredClone(tree), '');
  return out;
}

async function resolveTree(tree: TokenTree): Promise<Model> {
  const dictionary = new StyleDictionary({
    tokens: tree as DesignTokens,
    usesDtcg: true,
    log: { verbosity: 'verbose', warnings: 'warn', errors: { brokenReferences: 'throw' } },
    platforms: { resolved: { transforms: [] } },
  });
  let exported: unknown;
  try {
    exported = (await dictionary.getPlatformTokens('resolved')).tokens;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new TokenBuildError([message.replace(/\s+/g, ' ').trim()]);
  }
  if (!isRecord(exported)) throw new TokenBuildError(['Style Dictionary returned no tokens']);
  return toModel(flatten(exported));
}

export interface ResolvedTokens {
  models: Record<Mode, Model>;
  semanticPaths: Set<string>;
}

export async function resolveSource(source: TokenSource): Promise<ResolvedTokens> {
  const problems = [...checkParity(source), ...checkTiers(source)];
  if (problems.length > 0) throw new TokenBuildError(problems);
  const semanticPaths = pathsOf([...source.semanticShared, source.semanticByMode.light]);
  const models = {} as Record<Mode, Model>;
  for (const mode of ['light', 'dark'] as const) {
    models[mode] = await resolveTree(
      mergeTrees([...source.primitive, ...source.semanticShared, source.semanticByMode[mode], ...source.component]),
    );
  }
  return { models, semanticPaths };
}
