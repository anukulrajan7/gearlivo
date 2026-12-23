# @gearlivo/sdk: How it works

The client SDK. It is the only data layer the UI may use (ADR-0007). Think of it as the post office of the app: screens hand it a letter (a command), it stamps it with an id, and it keeps delivering until the server confirms and the answer is back on the phone.

Four entry points:

- `@gearlivo/sdk`: core. `SyncAdapter`, commands, queue, uploader, status, auth session, queries, selectors, `can`. No React, no sync engine.
- `@gearlivo/sdk/react`: hooks on `useSyncExternalStore` (`useQuery`, `useCommand`, `useSyncStatus`, `useCan`, `useSession`). React is an optional peer.
- `@gearlivo/sdk/web`: `@powersync/web` and wa-sqlite (OPFS), `createWebAdapter`. See the explainer, section 8.
- `@gearlivo/sdk/native`: `@powersync/react-native`, op-sqlite (SQLCipher) and secure storage. Task T8.

## Layers

```
screen  -> react hooks (useQuery / useCommand / useSyncStatus / useCan)
              |
           core selectors (pure, memoized)  <-  core queries (SQL text only)
              |
           command client --> uploader --> HTTP transport --> API
              |                  |
              +---- SyncAdapter (connect, watch, enqueueCommand, status, disconnect) ----+
                                  |                                                       |
                        fake adapter (tests)                       web / native adapters (PowerSync)
```

- Reads: SQL on the local replica through `SyncAdapter.watch`. Filtering and sorting happen in SQL (STD-SDK-04).
- Writes: every write is a command with a client `command_id` (UUIDv7, CMD-OQ-03). The only local write target is `command_queue` (CMD-002). `payload_hash` is `domain.payloadHash` (CMD-001).
- `online-only` commands are sent straight away and refused while offline (CMD-005). `offline-capable` commands are saved in `command_queue` first, then uploaded (CMD-007). The registry in `packages/contracts` decides which is which. Today all 20 commands are `online-only`; the queue is proven with a test command.
- `org.create` and `member.acceptInvite` go to `POST /account/commands`. All others go to `POST /v1/commands/batch`.

## Status machine (CMD-014)

```
 online-only:      pending ------------------------------> synced
                      |   (server committed + replica has the rows)
                      +-----> rejected

 offline-capable:  queued -----(server committed)-----> queued -----(replica has the rows)-----> synced
                      |                                  (still "queued", committed = true)
                      +-----> rejected   (a per-item answer, or a whole-request 4xx)
```

`synced` is never set from the server answer alone. After a commit the command waits for a probe query (`SELECT 1 ... WHERE id = ?`, optionally `row_version >= ?`) to find its result row in the replica. A commit with no replicated row (for example `session.revoke`) is synced at once. The probe is stored with the queue row, so a restart resumes the wait. On a cold start the statuses and the unsynced count come from the local queue (CMD-041).

## Request time limit

A request with no full answer after 60 seconds is aborted and ends as `network-error`, so nothing is treated as refused. The uploader's batch has no limit. Details: [sdk-commands-and-sync.md](../../docs/explainers/sdk-commands-and-sync.md).

## Uploader retry table (CMD-018, CMD-020, CMD-024)

| Answer | What the uploader does |
|---|---|
| network error, 408, 429, 5xx | keep the commands queued, wait `backoff` and retry. Backoff is `min(60 s, 1 s * 2^n)` with equal jitter. `Retry-After` is a floor, capped at 10 minutes. `stop()` wakes the wait. |
| 200 with a per-item `rejected` | mark that item `rejected` with the problem. No retry. |
| 200 with a per-item `UNSUPPORTED_VERSION`, or HTTP 426 | set `updateRequired`, keep the queue, pause. |
| 200 with invalid `results` or a different length than the batch | malformed: count an attempt, back off, send again. |
| 401 | refresh the token once and retry once. A second 401, or a failed refresh: mark the session `reauth-required`, keep the queue, pause. Never a rejection (CMD-019). |
| 400, 403, 413, 422 | the whole batch is marked `rejected` with the problem body. No retry. |
| 404, 405, 409 and any other status | retry with backoff; after 3 tries pause (`unexpected-response`) and set `uploadPaused` in the app flags. Rows are kept. |
| rows of another user (or another org) | held: never sent, skipped (CMD-020). They go out when the original user signs in. |

Order: per-device creation order (`seq`). One batch holds consecutive commands for the same route, at most 100.

## Things to know

- `select` passed to `useQuery` must be a stable function (module level or `useCallback`). A new function each render recomputes the view model every render.
- `useCommand` tracks one command in flight per hook instance. A second `submit` replaces the tracked `commandId`; the first still runs to the end. Use one hook per button.
- Command ids are UUIDv7 with millisecond ordering. Two ids made in the same millisecond have no defined order; creation order for upload is the queue `seq`, not the id (CMD-018).
- A drain that throws (for example the local database fails) rejects, clears its flight and sets `uploading` to false. `kick()` reports it through the optional `onError` and never leaves an unhandled rejection.
- More-badge label: the selector returns `shl.tab.more.a11y` with `count`. The tab renderer adds `name`, `index` and `total`.
- `useSyncStatus` keeps one memo per `Sdk` object, and `uploadPaused` is exposed there. No copy is defined for it yet.

Explainer: [`docs/explainers/sdk-commands-and-sync.md`](../../docs/explainers/sdk-commands-and-sync.md).

## Main files

- `src/core/sync-adapter.ts`, `fake-adapter.ts`: the only door to the sync engine and its in-memory twin.
- `src/core/commands/`: `envelope`, `client`, `queue`, `uploader`, `status`.
- `src/core/auth/`: `session` (code, link, token, refresh), `credential-port` (a port: web cookie and native secure storage plug in later), `device-id`.
- `src/core/queries/*.sql.ts`: SQL text only. `src/core/selectors/*.selector.ts`: pure view models (tabs, sidebar, web indicator, mobile pill, More badge, banner priority, outbox, assets, scan, unit card).
- `src/core/clock-offset.ts`: server minus device clock from the `Date` header; ages never negative (CMD-038).
- `src/react/`: provider and hooks.

## Pinned versions

Declared in `package.json`: `react` and `react-native` peers 0.89.0 / 19.3.0 (exact), dev `@types/react` 19.3.3. The one hook test file (`test/react/hooks.test.ts`) uses dev `react-dom` 19.3.0, `@testing-library/react` 16.3.3, `@testing-library/dom` 10.4.2, `jsdom` 31.2.0. Runtime deps: `@gearlivo/contracts`, `@gearlivo/domain` (workspace), `@powersync/web` 2.7.2, `@powersync/common` 2.5.1, `@journeyapps/wa-sqlite` 2.0.11 (web adapter only). Browser tests: dev `@playwright/test` 1.66.0, `vite` 8.4.0. Tests: Vitest 5.1.2 from the root.

## Boundaries (dependency-cruiser, `packages/config/src/boundaries.ts`)

- imports `contracts` and `domain` only: never `db`, `ui-*` or `i18n` (STD-SDK-03);
- only `src/web` and `src/native` import `@powersync/*`, wa-sqlite, op-sqlite or secure storage (CMT-033, STD-RN-06).

## Run the tests

`pnpm --filter @gearlivo/sdk test`. Date tests run under `TZ=UTC` and `TZ=Pacific/Kiritimati` (STD-TEST-32): `TZ=Pacific/Kiritimati pnpm --filter @gearlivo/sdk test`.

Real-browser tests (web adapter, OPFS scan): `pnpm --filter @gearlivo/sdk run test:browser` (needs `pnpm --filter @gearlivo/sdk exec playwright install chromium` once). Not part of turbo `test`.
