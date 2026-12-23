import type { IForbiddenRuleType, ICruiseOptions } from 'dependency-cruiser';

const toolingConfig = '(^|/)(eslint|vitest)\\.config\\.[cm]?[jt]s$';
const adr = 'ADR-0003 / ARCHITECTURE section 3';

export const boundaryRules: IForbiddenRuleType[] = [
  {
    name: 'domain-is-pure',
    severity: 'error',
    comment: `STD-TS-07, ${adr}: packages/domain imports nothing outside itself: no framework, no node:*, no other package.`,
    from: { path: '^packages/domain/src/', pathNot: '\\.test\\.ts$' },
    to: { path: '.', pathNot: '^packages/domain/' },
  },
  {
    name: 'contracts-imports-domain-only',
    severity: 'error',
    comment: `STD-TS-06, ${adr}: contracts may import domain only.`,
    from: { path: '^packages/contracts/src/' },
    to: { path: '^(packages|apps)/', pathNot: '^packages/(contracts|domain)/' },
  },
  {
    name: 'db-imports-domain-only',
    severity: 'error',
    comment: `STD-TS-06, ${adr}: db may import domain only.`,
    from: { path: '^packages/db/src/' },
    to: { path: '^(packages|apps)/', pathNot: '^packages/(db|domain)/' },
  },
  {
    name: 'sdk-never-db',
    severity: 'error',
    comment: `STD-TS-06, ${adr}: sdk never imports db. It may import contracts and domain. Only eslint and vitest config files are exempt: they import @gearlivo/config.`,
    from: { path: '^packages/sdk/', pathNot: toolingConfig },
    to: { path: '^(packages|apps)/', pathNot: '^packages/(sdk|contracts|domain)/' },
  },
  {
    name: 'ui-never-sdk-db-domain',
    severity: 'error',
    comment: `DST-060, DS-045, STD-WEB-17, STD-RN-16: ui-web and ui-native are presentational. They never import sdk, db or domain.`,
    from: { path: '^packages/ui-(web|native)/' },
    to: { path: '^packages/(sdk|db|domain)/' },
  },
  {
    name: 'i18n-imports-no-gearlivo-package',
    severity: 'error',
    comment: `ADR-0015 amendment 2026-12-12: packages/i18n imports no other @gearlivo package. Only eslint and vitest config files are exempt: they import @gearlivo/config.`,
    from: { path: '^packages/i18n/', pathNot: toolingConfig },
    to: { path: '^(packages|apps)/', pathNot: '^packages/i18n/' },
  },
  {
    name: 'email-imports-contracts-domain-tokens-i18n-only',
    severity: 'error',
    comment: `Notifications plan part C: packages/email never imports db or sdk. Only eslint and vitest config files are exempt: they import @gearlivo/config.`,
    from: { path: '^packages/email/', pathNot: toolingConfig },
    to: { path: '^(packages|apps)/', pathNot: '^packages/(email|contracts|domain|tokens|i18n)/' },
  },
  {
    name: 'apps-never-db',
    severity: 'error',
    comment: `STD-TS-06, ${adr}: web, mobile and workbench never import packages/db. Data reaches them through the sdk.`,
    from: { path: '^apps/(web|mobile|workbench)/' },
    to: { path: '^packages/db/' },
  },
  {
    name: 'mobile-never-web-only-code',
    severity: 'error',
    comment: `Plan section 2, STD-SDK-01: apps/mobile never imports ui-web or sdk/src/web (the OPFS and wa-sqlite adapter).`,
    from: { path: '^apps/mobile/' },
    to: { path: '^packages/(ui-web/|sdk/src/web/)' },
  },
  {
    name: 'web-never-native-only-code',
    severity: 'error',
    comment: `Plan section 2, STD-SDK-01: apps/web and apps/workbench never import ui-native or sdk/src/native (the op-sqlite adapter).`,
    from: { path: '^apps/(web|workbench)/' },
    to: { path: '^packages/(ui-native/|sdk/src/native/)' },
  },
  {
    name: 'ui-web-never-ui-native',
    severity: 'error',
    comment: `Plan section 2: ui-web and ui-native are separate platform packages and share only tokens, i18n and contracts types.`,
    from: { path: '^packages/ui-web/' },
    to: { path: '^packages/ui-native/' },
  },
  {
    name: 'ui-native-never-ui-web',
    severity: 'error',
    comment: `Plan section 2: ui-web and ui-native are separate platform packages and share only tokens, i18n and contracts types.`,
    from: { path: '^packages/ui-native/' },
    to: { path: '^packages/ui-web/' },
  },
  {
    name: 'tokens-imports-no-gearlivo-package',
    severity: 'error',
    comment: `STD-TS-06, plan section 2: packages/tokens is a leaf. It imports no other @gearlivo package. Only eslint and vitest config files are exempt: they import @gearlivo/config.`,
    from: { path: '^packages/tokens/', pathNot: toolingConfig },
    to: { path: '^(packages|apps)/', pathNot: '^packages/tokens/' },
  },
  {
    name: 'web-never-react-native',
    severity: 'error',
    comment: `STD-SDK-01, ${adr}: apps/web never imports react-native or a react-native-* package.`,
    from: { path: '^apps/web/' },
    to: { path: '(^|node_modules/)react-native(-|/|$)' },
  },
  {
    name: 'sync-engine-only-in-sdk-adapters',
    severity: 'error',
    comment: `CMT-033, DST-060, STD-RN-06: only packages/sdk/src/web and packages/sdk/src/native import @powersync/*, wa-sqlite, op-sqlite or secure storage. Screens, selectors, composites and sdk core never do.`,
    from: { path: '^(apps|packages)/', pathNot: '^packages/sdk/src/(web|native)/' },
    to: {
      path: '(^|node_modules/)(@powersync/|wa-sqlite|@journeyapps/wa-sqlite|@op-engineering/op-sqlite|react-native-keychain|expo-secure-store)',
    },
  },
  {
    name: 'packages-never-import-apps',
    severity: 'error',
    comment: `STD-TS-06, ${adr}: packages never import an app.`,
    from: { path: '^packages/' },
    to: { path: '^apps/' },
  },
  {
    name: 'apps-never-import-each-other',
    severity: 'error',
    comment: `STD-TS-06, ${adr}: an app never imports another app.`,
    from: { path: '^apps/([^/]+)/' },
    to: { path: '^apps/', pathNot: '^apps/$1/' },
  },
  {
    name: 'no-circular',
    severity: 'error',
    comment: `STD-TS-06, ${adr}: no import cycles.`,
    from: {},
    to: { circular: true },
  },
];

export const boundaryOptions: ICruiseOptions = {
  exclude: { path: '(^|/)(node_modules|dist|build|storybook-static|fixtures|\\.turbo)(/|$)' },
  tsPreCompilationDeps: true,
  doNotFollow: { path: 'node_modules' },
  moduleSystems: ['es6', 'cjs'],
};
