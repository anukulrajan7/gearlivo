import type { IForbiddenRuleType, ICruiseOptions } from 'dependency-cruiser';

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
    comment: `STD-TS-06, ${adr}: sdk never imports db. It may import contracts and domain.`,
    from: { path: '^packages/sdk/src/' },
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
    comment: `ADR-0015 amendment 2026-12-12: packages/i18n imports no other @gearlivo package.`,
    from: { path: '^packages/i18n/src/' },
    to: { path: '^(packages|apps)/', pathNot: '^packages/i18n/' },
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
