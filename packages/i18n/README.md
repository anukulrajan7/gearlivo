# @gearlivo/i18n: How it works

Message catalogues (`locales/<locale>/<prefix>.json`), the i18next factory, the locale resolver, the money and org-date formatters, the pseudo-locale generator and the Hermes polyfills (ADR-0016).

State of this package: skeleton only (client slice 1, task T0). Content comes in T2.

Imports no other `@gearlivo` package (boundary rule `i18n-imports-no-gearlivo-package`). `ui-web`, `ui-native`, the apps and the workbench import it. `sdk` never does.

Run its tests: `pnpm --filter @gearlivo/i18n test`.
