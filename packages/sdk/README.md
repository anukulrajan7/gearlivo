# @gearlivo/sdk: How it works

The client SDK. It is the only data layer the UI may use (ADR-0007). Think of it as the post office of the app: screens hand it a letter (a command), it stamps it with an id, and it keeps delivering until the server confirms and the answer is back on the phone.

Four entry points:

- `@gearlivo/sdk`: core. `SyncAdapter`, commands, queue, uploader, status, auth session, queries, selectors, `can`. No React, no sync engine.
- `@gearlivo/sdk/react`: hooks on `useSyncExternalStore` (`useQuery`, `useCommand`, `useSyncStatus`, `useCan`, `useSession`). React is an optional peer.
- `@gearlivo/sdk/web`: `@powersync/web` and wa-sqlite (OPFS). Task T7.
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

## Uploader retry table (CMD-018, CMD-020, CMD-024)

| Answer | What the uploader does |
|---|---|
| network error, 5xx, 429 | keep the commands queued, wait `backoff` and retry. Backoff is `min(60 s, 1 s * 2^n)` with equal jitter. `Retry-After` is a floor. |
| 200 with a per-item `rejected` | mark that item `rejected` with the problem. No retry. |
| 200 with a per-item `UNSUPPORTED_VERSION`, or HTTP 426 | set `updateRequired`, keep the queue, pause. |
| 401 | refresh the token once and retry once. A second 401, or a failed refresh: mark the session `reauth-required`, keep the queue, pause. Never a rejection (CMD-019). |
| other 4xx (400, 403, 413, 422 ...) | the whole batch is marked `rejected` with the problem body. No retry. |
| rows of another user (or another org) | held: never sent, skipped (CMD-020). They go out when the original user signs in. |

Order: per-device creation order (`seq`). One batch holds consecutive commands for the same route, at most 100.

## Main files

- `src/core/sync-adapter.ts`, `fake-adapter.ts`: the only door to the sync engine and its in-memory twin.
- `src/core/commands/`: `envelope`, `client`, `queue`, `uploader`, `status`.
- `src/core/auth/`: `session` (code, link, token, refresh), `credential-port` (a port: web cookie and native secure storage plug in later), `device-id`.
- `src/core/queries/*.sql.ts`: SQL text only. `src/core/selectors/*.selector.ts`: pure view models (tabs, sidebar, web indicator, mobile pill, More badge, banner priority, outbox, assets, scan, unit card).
- `src/core/clock-offset.ts`: server minus device clock from the `Date` header; ages never negative (CMD-038).
- `src/react/`: provider and hooks.

## Pinned versions

Declared in `package.json`: `react` and `react-native` peers 0.89.0 / 19.3.0 (exact), dev `@types/react` 19.3.3. Runtime deps: `@gearlivo/contracts`, `@gearlivo/domain` (workspace). Tests: Vitest 5.1.2 from the root.

## Boundaries (dependency-cruiser, `packages/config/src/boundaries.ts`)

- imports `contracts` and `domain` only: never `db`, `ui-*` or `i18n` (STD-SDK-03);
- only `src/web` and `src/native` import `@powersync/*`, wa-sqlite, op-sqlite or secure storage (CMT-033, STD-RN-06).

## Run the tests

`pnpm --filter @gearlivo/sdk test`. Date tests run under `TZ=UTC` and `TZ=Pacific/Kiritimati` (STD-TEST-32): `TZ=Pacific/Kiritimati pnpm --filter @gearlivo/sdk test`.
