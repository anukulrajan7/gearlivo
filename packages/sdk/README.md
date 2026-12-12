# @gearlivo/sdk: How it works

The client SDK. Four entry points:

- `@gearlivo/sdk`: core (`SyncAdapter`, commands, queue, uploader, status, auth session, queries, selectors, `useCan` logic). No React, no sync engine.
- `@gearlivo/sdk/react`: hooks on `useSyncExternalStore`.
- `@gearlivo/sdk/web`: `@powersync/web` and wa-sqlite (OPFS).
- `@gearlivo/sdk/native`: `@powersync/react-native`, op-sqlite (SQLCipher) and secure storage.

State of this package: empty entry points only (client slice 1, task T0). Core comes in T3, the adapters in T7 and T8.

Boundaries (dependency-cruiser, `packages/config/src/boundaries.ts`):

- imports `contracts` and `domain` only: never `db`, `ui-*` or `i18n` (STD-SDK-03);
- only `src/web` and `src/native` import `@powersync/*`, wa-sqlite, op-sqlite or secure storage (CMT-033, STD-RN-06).

Run its tests: `pnpm --filter @gearlivo/sdk test`.
