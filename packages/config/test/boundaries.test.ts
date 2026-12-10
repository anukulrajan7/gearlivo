import { cruise } from 'dependency-cruiser';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import type { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { boundaryOptions, boundaryRules } from '../src/boundaries.ts';
import { domainRules } from '../eslint.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../..');
const fixtureRoot = path.resolve(here, '../fixtures/boundaries');

async function violationsFor(baseDir: string, roots: string[]) {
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

describe('boundaries', () => {
  it('STD-TS-06: the real tree has no boundary violations', async () => {
    const violations = await violationsFor(repoRoot, ['apps', 'packages']);
    expect(violations).toEqual([]);
  });

  it('STD-TS-07: domain importing a framework is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/domain/src/imports-framework.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^domain-is-pure: .*imports-framework\.ts -> hono/));
  });

  it('STD-TS-07: domain importing node:fs is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/domain/src/imports-node.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^domain-is-pure: .*imports-node\.ts/));
  });

  it('ADR-0003: domain importing another package is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/domain/src/imports-db.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^domain-is-pure: .*imports-db\.ts -> packages\/db/));
  });

  it('ADR-0003: sdk importing db is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/sdk/src/imports-db.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^sdk-never-db: .*imports-db\.ts -> packages\/db/));
  });

  it('ADR-0003: contracts importing sdk is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/contracts/src/imports-sdk.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^contracts-imports-domain-only: .*imports-sdk\.ts/));
  });

  it('ADR-0003: one app importing another app is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['apps/api/src/imports-web.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^apps-never-import-each-other: .*imports-web\.ts -> apps\/web/));
  });

  it('ADR-0003: a package importing an app is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/db/src/imports-app.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^packages-never-import-apps: .*imports-app\.ts/));
  });
});

describe('domain lint rules', () => {
  async function lint(code: string) {
    const eslint = new ESLint({
      cwd: repoRoot,
      overrideConfigFile: true,
      overrideConfig: [
        {
          files: ['**/*.ts'],
          languageOptions: { parser: tseslint.parser },
          rules: domainRules as unknown as Linter.RulesRecord,
        },
      ],
    });
    const [result] = await eslint.lintText(code, { filePath: path.join(repoRoot, 'packages/domain/src/planted.ts') });
    return result?.messages.map((m) => m.ruleId) ?? [];
  }

  it('STD-TS-07: importing zod, hono or node:* fails lint', async () => {
    expect(await lint("import { z } from 'zod';\nexport const a = z;")).toContain('no-restricted-imports');
    expect(await lint("import { Hono } from 'hono';\nexport const a = Hono;")).toContain('no-restricted-imports');
    expect(await lint("import fs from 'node:fs';\nexport const a = fs;")).toContain('no-restricted-imports');
  });

  it('STD-SHR-05: Date.now, new Date() and Math.random fail lint', async () => {
    expect(await lint('export const a = Date.now();')).toContain('no-restricted-properties');
    expect(await lint('export const a = Math.random();')).toContain('no-restricted-properties');
    expect(await lint('export const a = new Date();')).toContain('no-restricted-syntax');
  });

  it('STD-TS-07: clean domain code passes', async () => {
    expect(await lint('export const a = 1;')).toEqual([]);
  });
});

describe('package edges', () => {
  const allowed: Record<string, string[]> = {
    domain: [],
    contracts: ['domain'],
    db: ['domain'],
    sdk: ['contracts', 'domain'],
    config: [],
  };

  function workspaceDeps(dir: string): string[] {
    const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
      .filter((n) => n.startsWith('@gearlivo/'))
      .map((n) => n.slice('@gearlivo/'.length))
      .filter((n) => n !== 'config');
  }

  it('STD-TS-06: package.json lists only the allowed internal edges', () => {
    for (const name of readdirSync(path.join(repoRoot, 'packages'))) {
      const rule = allowed[name];
      if (rule === undefined) continue;
      const bad = workspaceDeps(path.join(repoRoot, 'packages', name)).filter((d) => !rule.includes(d));
      expect(bad, `packages/${name}`).toEqual([]);
    }
  });

  it('STD-TS-06: apps list packages only, never another app', () => {
    for (const name of readdirSync(path.join(repoRoot, 'apps'))) {
      const bad = workspaceDeps(path.join(repoRoot, 'apps', name)).filter((d) => !readdirSync(path.join(repoRoot, 'packages')).includes(d));
      expect(bad, `apps/${name}`).toEqual([]);
    }
  });
});
