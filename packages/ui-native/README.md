# @gearlivo/ui-native: How it works

React Native Reusables primitives (copied in, NativeWind v4) and the native composites, the `PortalHost` context and a `slots.json` manifest per composite (ADR-0015).

State of this package: skeleton only (client slice 1, task T0). Primitives and composites come in T6. Its tests will run on Jest with the `react-native` preset (founder point 14); the placeholder test below runs on Vitest until then.

The same presentational rules as `@gearlivo/ui-web` apply (boundaries and design lints). It is also a field-app package, so the "task" copy warning (DS-074) is on.

Run its tests: `pnpm --filter @gearlivo/ui-native test`.
