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
    from: { path: '^packages/sdk/' },
    to: { path: '^(packages|apps)/', pathNot: '^packages/(sdk|contracts|domain)/' },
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
  exclude: { path: '(^|/)(node_modules|dist|fixtures|\\.turbo)(/|$)' },
  tsPreCompilationDeps: true,
  doNotFollow: { path: 'node_modules' },
  moduleSystems: ['es6', 'cjs'],
};
