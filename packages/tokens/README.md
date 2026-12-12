# @gearlivo/tokens: How it works

Design tokens shared by web and native: DTCG source, the Style Dictionary build, the contrast script and the state map (the role, lucide icon name and copy key of each state, as platform-neutral data).

State of this package: skeleton only (client slice 1, task T0). The token source, build and outputs come in T1 (DST-001, 002, 003, 006, 007, 008, 074, 076, 082 to 084, 086).

Imports no other `@gearlivo` package. `ui-web`, `ui-native`, the apps and the workbench import it (ADR-0015).

Run its tests: `pnpm --filter @gearlivo/tokens test`.
