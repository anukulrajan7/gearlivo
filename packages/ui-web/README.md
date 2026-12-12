# @gearlivo/ui-web: How it works

shadcn primitives (copied in, Radix, Tailwind 4) and the web composites, each with a `slots.json` manifest (ADR-0015).

State of this package: skeleton only (client slice 1, task T0). Primitives and composites come in T5.

The composites are presentational. Lint and dependency-cruiser enforce, for every file in `src`:

- no import of `@gearlivo/sdk`, `@gearlivo/db` or `@gearlivo/domain` (DST-060);
- no `fetch`, `XMLHttpRequest` or `WebSocket`, and no `@powersync/*` import (STD-SDK-01);
- the design lints of `@gearlivo/config` (spacing grid, raw colour, lucide-only icons, overlap names, tracking and case, `i18next/no-literal-string`, font hosts).

It may import `@gearlivo/tokens`, `@gearlivo/i18n` and `@gearlivo/contracts` types.

Run its tests: `pnpm --filter @gearlivo/ui-web test`.
