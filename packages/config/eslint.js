import { defineConfig, globalIgnores } from 'eslint/config';
import i18nextPlugin from 'eslint-plugin-i18next';
import tseslint from 'typescript-eslint';
import { findThirdPartyFontHosts, gearlivoPlugin } from './lint-rules.js';

export { findThirdPartyFontHosts, gearlivoPlugin };
export const i18nPlugin = i18nextPlugin;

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

const syncEngineImports = [
  '@powersync/*',
  'wa-sqlite',
  '@journeyapps/wa-sqlite',
  '@op-engineering/op-sqlite',
  'react-native-keychain',
  'expo-secure-store',
  'hono/client',
  'drizzle-orm',
  'drizzle-orm/*',
  '@gearlivo/db',
];

const iconLibraryImports = [
  'react-icons',
  'react-icons/*',
  '@heroicons/*',
  '@radix-ui/react-icons',
  '@expo/vector-icons',
  '@expo/vector-icons/*',
  'react-native-vector-icons',
  'react-native-vector-icons/*',
  '@tabler/icons',
  '@tabler/icons-*',
  '@fortawesome/*',
  '@mui/icons-material',
  '@mui/icons-material/*',
  '@phosphor-icons/*',
  'phosphor-react',
  'phosphor-react-native',
  'react-feather',
  'iconoir-react',
  '@iconify/*',
];

const noNetworkGlobals = [
  { name: 'fetch', message: 'STD-SDK-01: UI never calls fetch. Data comes from packages/sdk hooks.' },
  { name: 'XMLHttpRequest', message: 'STD-SDK-01: UI never calls XMLHttpRequest. Data comes from packages/sdk hooks.' },
  { name: 'WebSocket', message: 'STD-SDK-01: UI never opens a WebSocket. Data comes from packages/sdk hooks.' },
];

const noNetworkProperties = ['window', 'globalThis', 'self'].map((object) => ({
  object,
  property: 'fetch',
  message: 'STD-SDK-01: UI never calls fetch. Data comes from packages/sdk hooks.',
}));

function restrictedImports(extra) {
  return [
    'error',
    {
      patterns: [
        { group: syncEngineImports, message: 'STD-SDK-01 / CMT-033: only packages/sdk/src/{web,native} import the sync engine, SQL or the Hono client.' },
        ...extra,
      ],
    },
  ];
}

export const appRules = {
  'no-restricted-globals': ['error', ...noNetworkGlobals],
  'no-restricted-properties': ['error', ...noNetworkProperties],
  'no-restricted-imports': restrictedImports([]),
};

export const uiPackageRules = {
  'no-restricted-globals': ['error', ...noNetworkGlobals],
  'no-restricted-properties': ['error', ...noNetworkProperties],
  'no-restricted-imports': restrictedImports([
    { group: ['@gearlivo/sdk', '@gearlivo/sdk/*', '@gearlivo/domain', '@gearlivo/domain/*'], message: 'DST-060 / STD-WEB-17 / STD-RN-16: composites are presentational. Only tokens, i18n and contracts types.' },
  ]),
};

const iconImportRestriction = {
  group: iconLibraryImports,
  message: 'DS-041 / DST-055: icons come from lucide-react or lucide-react-native only.',
};

export const designLintRules = {
  'gearlivo/spacing-grid': 'error',
  'gearlivo/no-raw-colour': 'error',
  'gearlivo/lucide-icon-a11y': 'error',
  'gearlivo/no-overlap-names': 'error',
  'gearlivo/no-copy-tracking-or-case': 'error',
  'gearlivo/no-third-party-font-host': 'error',
  'no-restricted-imports': ['error', { patterns: [iconImportRestriction] }],
};

export const copyLintRules = {
  'i18next/no-literal-string': [
    'error',
    {
      mode: 'jsx-only',
      'jsx-attributes': {
        exclude: ['className', 'styleName', 'style', 'type', 'key', 'id', 'width', 'height', 'data-.*', 'testID', 'role', 'accessibilityRole', 'href', 'src', 'name', 'htmlFor', 'variant', 'size', 'lang', 'dir', 'autoComplete', 'inputMode', 'keyboardType', 'fill', 'stroke', 'viewBox', 'd', 'to', 'slot', 'slots', 'copyKey', 'titleKey', 'bodyKey', 'actionKey', 'reasonKey', 'errorKey', 'labelKey'],
      },
    },
  ],
};

export const fieldCopyRules = { 'gearlivo/no-task-word': 'warn' };

function mergeRestrictedImports(...entries) {
  return ['error', { patterns: entries.flatMap((entry) => entry[1].patterns) }];
}

function layerConfig(layer, field) {
  if (!layer) return [];
  const boundary = layer === 'ui' ? uiPackageRules : appRules;
  const designFiles = ['src/**/*.{ts,tsx}'];
  const designIgnores = ['**/*.test.{ts,tsx}', '**/test/**'];
  return [
    {
      files: designFiles,
      ignores: designIgnores,
      plugins: { gearlivo: gearlivoPlugin },
      rules: {
        ...boundary,
        ...designLintRules,
        'no-restricted-imports': mergeRestrictedImports(boundary['no-restricted-imports'], designLintRules['no-restricted-imports']),
      },
    },
    {
      files: designFiles,
      ignores: ['**/*.test.{ts,tsx}', '**/test/**', '**/*.stories.{ts,tsx}'],
      plugins: { i18next: i18nextPlugin },
      rules: copyLintRules,
    },
    ...(field
      ? [{ files: designFiles, ignores: ['**/*.test.{ts,tsx}', '**/test/**'], plugins: { gearlivo: gearlivoPlugin }, rules: fieldCopyRules }]
      : []),
  ];
}

export function createConfig(tsconfigRootDir, options = {}) {
  const { domain = false, noConsole = true, layer = undefined, field = false } = options;
  return defineConfig(
    globalIgnores(['**/dist/**', '**/node_modules/**', '**/fixtures/**', '**/.turbo/**', '**/coverage/**', '**/*.gen.ts', '**/storybook-static/**']),
    {
      files: ['**/*.{ts,tsx}'],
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
    ...layerConfig(layer, field),
    {
      files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
      extends: [tseslint.configs.disableTypeChecked],
    },
  );
}
