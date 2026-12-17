import path from 'node:path';
import { ESLint } from 'eslint';
import type { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { appRules, uiPackageRules } from '../eslint.js';
import { fixtureRoot, repoRoot, violationsFor } from './helpers.ts';

describe('client boundaries (dependency-cruiser)', () => {
  it('DST-060: a ui-web composite importing packages/sdk is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/ui-web/src/imports-sdk.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^ui-never-sdk-db-domain: .*imports-sdk\.ts -> packages\/sdk/));
  });

  it('DST-060: a ui-native composite importing packages/sdk is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/ui-native/src/imports-sdk.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^ui-never-sdk-db-domain: .*imports-sdk\.ts -> packages\/sdk/));
  });

  it('DST-060: a ui-web composite importing packages/db is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/ui-web/src/imports-db.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^ui-never-sdk-db-domain: .*imports-db\.ts -> packages\/db/));
  });

  it('DST-060: a ui-native composite importing packages/domain is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/ui-native/src/imports-domain.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^ui-never-sdk-db-domain: .*imports-domain\.ts -> packages\/domain/));
  });

  it('ADR-0015: ui-web may import tokens and i18n', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/ui-web/src/imports-tokens-and-i18n.ts']);
    expect(violations).toEqual([]);
  });

  it('STD-SDK-03: sdk importing a ui package is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/sdk/src/imports-ui.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^sdk-never-db: .*imports-ui\.ts -> packages\/ui-web/));
  });

  it('STD-SDK-03: sdk importing i18n is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/sdk/src/imports-i18n.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^sdk-never-db: .*imports-i18n\.ts -> packages\/i18n/));
  });

  it('STD-SDK-03: an sdk test file importing db is caught (no test exclusion)', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/sdk/test/imports-db.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^sdk-never-db: .*imports-db\.ts -> packages\/db/));
  });

  it('ADR-0016: i18n importing another gearlivo package is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/i18n/src/imports-tokens.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^i18n-imports-no-gearlivo-package: .*imports-tokens\.ts -> packages\/tokens/));
  });

  it('STD-TS-06: apps/mobile importing apps/web is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['apps/mobile/src/imports-web.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^apps-never-import-each-other: .*imports-web\.ts -> apps\/web/));
  });

  it('STD-SDK-01: apps/web importing react-native is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['apps/web/src/imports-react-native.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^web-never-react-native: .*imports-react-native\.ts -> react-native/));
  });

  it('CMT-033: a web screen importing @powersync/* is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['apps/web/src/screens/imports-powersync.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^sync-engine-only-in-sdk-adapters: .*imports-powersync\.ts -> .*@powersync\/web/));
  });

  it('CMT-033: a mobile screen importing op-sqlite is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['apps/mobile/src/screens/imports-op-sqlite.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^sync-engine-only-in-sdk-adapters: .*imports-op-sqlite\.ts -> .*op-sqlite/));
  });

  it('DST-060: a ui-web composite importing @powersync/* is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/ui-web/src/imports-powersync.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^sync-engine-only-in-sdk-adapters: .*imports-powersync\.ts/));
  });

  it('CMT-033: sdk core importing @powersync/* is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/sdk/src/core/imports-powersync.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^sync-engine-only-in-sdk-adapters: .*core\/imports-powersync\.ts/));
  });

  it('CMT-033: sdk web and native adapters may import the sync engine', async () => {
    const web = await violationsFor(fixtureRoot, ['packages/sdk/src/web/imports-powersync.ts']);
    const native = await violationsFor(fixtureRoot, ['packages/sdk/src/native/imports-op-sqlite.ts']);
    expect([...web, ...native]).toEqual([]);
  });

  it('STD-TS-06: apps/web importing packages/db is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['apps/web/src/imports-db.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^apps-never-db: .*imports-db\.ts -> packages\/db/));
  });

  it('STD-TS-06: apps/mobile importing packages/db is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['apps/mobile/src/imports-db.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^apps-never-db: .*imports-db\.ts -> packages\/db/));
  });

  it('STD-TS-06: apps/workbench importing packages/db is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['apps/workbench/src/imports-db.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^apps-never-db: .*imports-db\.ts -> packages\/db/));
  });

  it('plan section 2: apps/mobile importing ui-web is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['apps/mobile/src/imports-ui-web.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^mobile-never-web-only-code: .*imports-ui-web\.ts -> packages\/ui-web/));
  });

  it('STD-SDK-01: apps/mobile importing sdk/src/web is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['apps/mobile/src/imports-sdk-web.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^mobile-never-web-only-code: .*imports-sdk-web\.ts -> packages\/sdk\/src\/web/));
  });

  it('plan section 2: apps/web importing ui-native is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['apps/web/src/imports-ui-native.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^web-never-native-only-code: .*imports-ui-native\.ts -> packages\/ui-native/));
  });

  it('STD-SDK-01: apps/web importing sdk/src/native is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['apps/web/src/imports-sdk-native.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^web-never-native-only-code: .*imports-sdk-native\.ts -> packages\/sdk\/src\/native/));
  });

  it('plan section 2: apps/workbench importing ui-native is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['apps/workbench/src/imports-ui-native.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^web-never-native-only-code: .*imports-ui-native\.ts -> packages\/ui-native/));
  });

  it('plan section 2: ui-web importing ui-native is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/ui-web/src/imports-ui-native.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^ui-web-never-ui-native: .*imports-ui-native\.ts -> packages\/ui-native/));
  });

  it('plan section 2: ui-native importing ui-web is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/ui-native/src/imports-ui-web.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^ui-native-never-ui-web: .*imports-ui-web\.ts -> packages\/ui-web/));
  });

  it('STD-TS-06: tokens importing i18n is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/tokens/src/imports-i18n.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^tokens-imports-no-gearlivo-package: .*imports-i18n\.ts -> packages\/i18n/));
  });

  it('STD-TS-06: tokens importing domain is caught', async () => {
    const violations = await violationsFor(fixtureRoot, ['packages/tokens/src/imports-domain.ts']);
    expect(violations).toContainEqual(expect.stringMatching(/^tokens-imports-no-gearlivo-package: .*imports-domain\.ts -> packages\/domain/));
  });
});

describe('client boundaries (eslint)', () => {
  async function lint(rules: unknown, code: string, filePath: string) {
    const eslint = new ESLint({
      cwd: repoRoot,
      overrideConfigFile: true,
      overrideConfig: [
        {
          files: ['**/*.ts', '**/*.tsx'],
          languageOptions: { parser: tseslint.parser },
          rules: rules as Linter.RulesRecord,
        },
      ],
    });
    const [result] = await eslint.lintText(code, { filePath: path.join(repoRoot, filePath) });
    return result?.messages.map((m) => m.ruleId) ?? [];
  }

  it('STD-SDK-01: fetch in a web screen fails lint', async () => {
    const ids = await lint(appRules, "export const load = () => fetch('/v1/assets');", 'apps/web/src/screens/assets.ts');
    expect(ids).toContain('no-restricted-globals');
  });

  it('STD-SDK-01: fetch in a ui composite fails lint', async () => {
    const ids = await lint(uiPackageRules, "export const load = () => fetch('/x');", 'packages/ui-web/src/planted.ts');
    expect(ids).toContain('no-restricted-globals');
  });

  it('STD-SDK-01: a screen importing @powersync/* fails lint', async () => {
    const ids = await lint(appRules, "import { PowerSyncDatabase } from '@powersync/web';\nexport const a = PowerSyncDatabase;", 'apps/web/src/screens/assets.ts');
    expect(ids).toContain('no-restricted-imports');
  });

  it('DST-060: a ui composite importing @gearlivo/sdk fails lint', async () => {
    const ids = await lint(uiPackageRules, "import { x } from '@gearlivo/sdk';\nexport const a = x;", 'packages/ui-web/src/planted.ts');
    expect(ids).toContain('no-restricted-imports');
  });

  it('STD-SDK-01: clean screen code passes', async () => {
    expect(await lint(appRules, 'export const a = 1;', 'apps/web/src/screens/assets.ts')).toEqual([]);
  });
});
