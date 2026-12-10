import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export const domainForbiddenImports = [
  {
    group: ['node:*', 'fs', 'path', 'crypto', 'os', 'http', 'https', 'net', 'child_process'],
    message: 'STD-TS-07 / ADR-0003: packages/domain imports no framework and no node:* module.',
  },
  {
    group: ['react', 'react-dom', 'react-native', 'react/*', 'hono', 'hono/*', 'drizzle-orm', 'drizzle-orm/*', 'zod', 'zod/*', 'pg', '@hono/*'],
    message: 'STD-TS-07 / ADR-0003: packages/domain imports no framework (zod lives in contracts, STD-OQ-01).',
  },
];

export const domainRestrictedSyntax = [
  {
    selector: "NewExpression[callee.name='Date'][arguments.length=0]",
    message: 'STD-TEST-33 / STD-SHR-05: inject a Clock, do not call new Date() in domain code.',
  },
  {
    selector: 'ThrowStatement',
    message: 'STD-TS-05: return a Result for expected outcomes; throw only in assertNever and notImplemented.',
  },
];

export const domainRules = {
  'no-restricted-imports': ['error', { patterns: domainForbiddenImports }],
  'no-restricted-properties': [
    'error',
    { object: 'Date', property: 'now', message: 'STD-SHR-05: inject a Clock.' },
    { object: 'Math', property: 'random', message: 'STD-SHR-05: inject a RandomSource.' },
  ],
  'no-restricted-syntax': ['error', ...domainRestrictedSyntax],
};

export function createConfig(tsconfigRootDir, options = {}) {
  const { domain = false, noConsole = true } = options;
  return defineConfig(
    globalIgnores(['**/dist/**', '**/node_modules/**', '**/fixtures/**', '**/.turbo/**', '**/coverage/**']),
    {
      files: ['**/*.ts'],
      extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
      languageOptions: {
        parserOptions: { projectService: true, tsconfigRootDir },
      },
      rules: {
        '@typescript-eslint/ban-ts-comment': ['error', { 'ts-expect-error': 'allow-with-description', minimumDescriptionLength: 5 }],
        '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'separate-type-imports' }],
        '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
        '@typescript-eslint/switch-exhaustiveness-check': 'error',
        '@typescript-eslint/no-non-null-assertion': 'error',
        '@typescript-eslint/no-floating-promises': 'error',
        ...(noConsole ? { 'no-console': 'error' } : {}),
        ...(domain ? domainRules : {}),
      },
    },
    {
      files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
      extends: [tseslint.configs.disableTypeChecked],
    },
  );
}
