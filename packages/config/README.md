# @gearlivo/config: How it works

Shared build and lint setup for every package.

- `tsconfig.base.json`: strict TypeScript settings that every package extends.
- `eslint.js`: `createConfig(dir, { domain })` builds the strict typescript-eslint config. `domain: true` adds the rules that keep `packages/domain` free of frameworks, `node:*`, `new Date()`, `Math.random()` and `throw`.
- `vitest.base.ts`: shared test defaults.
- `src/boundaries.ts`: dependency-cruiser rules for the dependency directions (domain imports nothing, sdk never imports db, apps never import each other). The test plants violations under `fixtures/boundaries` and checks each is caught.

Run its tests: `pnpm --filter @gearlivo/config test`.
