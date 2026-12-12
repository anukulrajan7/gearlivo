# @gearlivo/ui-native: How it works

React Native Reusables primitives (copied in, NativeWind v4) and the native composites, the `PortalHost` context and a `slots.json` manifest per composite (ADR-0015).

State of this package: skeleton only (client slice 1, task T0). Primitives and composites come in T6. Its tests will run on Jest with the `react-native` preset (founder point 14); the placeholder test below runs on Vitest until then.

The same presentational rules as `@gearlivo/ui-web` apply (boundaries and design lints). It is also a field-app package, so the "task" copy warning (DS-074) is on.

## Lint contracts

Three attributes tell the design lints what an element is. Add them on the JSX element itself.

- `data-inline-gap` (DST-009): lets `gap-1`, `gap-x-1` and `gap-y-1` (4px) pass for the space between an icon and its label. `p-1`, `m-1` and `space-*-1` still fail. Every other value must be on the 8px grid.
- `data-script="latin"` (DST-079): on an element with a copy key, lets `tracking-tight` pass for large Latin type (24px and up). Without it, any `tracking-*` class on copy fails.
- `data-status-icon` (DST-055): marks a lucide icon that shows a status. The lint fails it unless a sibling in the same parent carries text, so status is never icon only.

Run its tests: `pnpm --filter @gearlivo/ui-native test`.
