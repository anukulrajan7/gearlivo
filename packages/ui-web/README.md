# @gearlivo/ui-web: How it works

shadcn primitives (copied in, Radix, Tailwind 4) and the web composites, each with a `slots.json` manifest (ADR-0015).

State of this package: skeleton only (client slice 1, task T0). Primitives and composites come in T5.

The composites are presentational. Lint and dependency-cruiser enforce, for every file in `src`:

- no import of `@gearlivo/sdk`, `@gearlivo/db` or `@gearlivo/domain` (DST-060);
- no `fetch`, `XMLHttpRequest` or `WebSocket`, and no `@powersync/*` import (STD-SDK-01);
- the design lints of `@gearlivo/config` (spacing grid, raw colour, lucide-only icons, overlap names, tracking and case, `i18next/no-literal-string`, font hosts).

It may import `@gearlivo/tokens`, `@gearlivo/i18n` and `@gearlivo/contracts` types.

## Lint contracts

Three attributes tell the design lints what an element is. Add them on the JSX element itself.

- `data-inline-gap` (DST-009): lets `gap-1`, `gap-x-1` and `gap-y-1` (4px) pass for the space between an icon and its label. `p-1`, `m-1` and `space-*-1` still fail. Every other value must be on the 8px grid.
- `data-script="latin"` (DST-079): on an element with a copy key, lets `tracking-tight` pass for large Latin type (24px and up). Without it, any `tracking-*` class on copy fails.
- `data-status-icon` (DST-055): marks a lucide icon that shows a status. The lint fails it unless a sibling in the same parent carries text, so status is never icon only.

Run its tests: `pnpm --filter @gearlivo/ui-web test`.
