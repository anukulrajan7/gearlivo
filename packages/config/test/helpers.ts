import { cruise } from 'dependency-cruiser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { boundaryOptions, boundaryRules } from '../src/boundaries.ts';

const here = path.dirname(fileURLToPath(import.meta.url));

export const repoRoot = path.resolve(here, '../../..');
export const fixtureRoot = path.resolve(here, '../fixtures/boundaries');

export async function violationsFor(baseDir: string, roots: string[]) {
  const original = process.cwd();
  process.chdir(baseDir);
  try {
    const result = await cruise(roots, { ...boundaryOptions, validate: true, ruleSet: { forbidden: boundaryRules } });
    if (typeof result.output === 'string') throw new Error('expected object output');
    return result.output.summary.violations.map((v) => `${v.rule.name}: ${v.from} -> ${v.to}`);
  } finally {
    process.chdir(original);
  }
}
