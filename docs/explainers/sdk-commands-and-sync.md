# SDK commands and sync: how it works

- **Status:** Current
- **Last updated:** 2026-12-18
- **Owner area:** `packages/sdk`

## 1. What it does, in simple English

Think of a post office counter. A screen hands in a letter (a command). The clerk stamps it with a number (the `command_id`) and keeps trying to deliver it until the server confirms. Even if the phone is off, the stamped letter stays in the tray. Where the analogy breaks: a letter is "delivered" only when the server has committed it and the phone's own copy of the data (the replica) has the new rows, not when the server says "ok".

Screens never call `fetch` or SQL. They use hooks and selectors from `@gearlivo/sdk`. This note covers the command client, the uploader (the retry loop), the status machine, the sync indicator, the banner and the clock offset. The `SyncAdapter` interface, the fake adapter and the pure selectors are in the same package; the PowerSync adapters come in T7 (web) and T8 (native).

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| CMT-001 (CMD-001) | Every envelope field is present; `payload_hash` is `domain.payloadHash`; `org.create` goes to `/account/commands`; command ids are UUIDv7 | `packages/sdk/test/core/envelope.test.ts`, `session.test.ts` |
| CMT-002 (CMD-002) | No local write outside `command_queue` | `no-local-writes.test.ts` |
| CMT-005, CMT-007 | Online-only commands are refused offline; offline-capable commands are saved before they report `queued` | `status.test.ts` |
| CMT-014 (CMD-014) | `synced` needs the server commit and the replica rows; `settled()` survives a failed `queue.remove` | `status.test.ts`, `uploader-resilience.test.ts` |
| CMT-018 (CMD-018) | Upload in creation order; backoff; Retry-After; status classes; short results; abortable sleep; one flight | `uploader.test.ts`, `uploader-resilience.test.ts` |
| CMT-019, CMT-024 | 401 refresh once, never a rejection; 426 pauses and sets `updateRequired` | `uploader.test.ts` |
| CMT-020 (CMD-020) | Another user's rows are held and counted once | `uploader.test.ts`, `uploader-resilience.test.ts`, `test/react/hooks.test.ts` |
| CMT-033 (CMD-033) | Core and react import no sync engine; selectors import no adapter | `no-local-writes.test.ts` |
| CMT-036 | Status announcements merge inside 1 second | `status.test.ts` |
| CMT-037, CMT-038, CMT-041 | Outbox order, clock offset ages, statuses from the local queue on cold start. `Date` is exposed to browsers (API test in `apps/api/test/cors.test.ts`) | `clock-and-outbox.test.ts` |
| SHT-002, SHT-012, SHT-013 | Tabs by role, More badge, sidebar | `shell-selectors.test.ts` |
| SHT-027, SHT-082 | One web indicator state, one mobile pill state; every returned i18n key exists in en-IN | `shell-selectors.test.ts`, `i18n-keys.test.ts` |
| SHT-080 | One banner at a time by priority | `shell-selectors.test.ts` |
| CTT-029 to CTT-031 | Scan resolution and unit card | `scan.test.ts` |
| SHL-026 | Indicator rules (web and mobile) | `shell-selectors.test.ts` |

`SyncAdapter` has a sixth member, `queue`, beyond the five of CMD-033 (`connect`, `watch`, `enqueueCommand`, `status`, `disconnect`). It is the one door to the `command_queue` table (list, patch, remove, and a rows store). It is needed so the uploader and the status book never write SQL themselves (CMD-002).

## 3. The step-by-step flow

1. **Screen:** calls `useCommand(type).submit(payload)` in `packages/sdk/src/react/hooks.ts`. One command in flight per hook; a second submit replaces the tracked `commandId` (the first still finishes).
2. **SDK, command client:** `src/core/commands/client.ts`. `canSubmit` checks the registry in `packages/contracts` (CMD-005). The client makes the id (UUIDv7, `src/core/uuid7.ts`), builds the envelope (`envelope.ts`) and routes it: `POST /account/commands` for `org.create` and `member.acceptInvite`, else `POST /v1/commands/batch`.
3. **Online-only path:** sent straight away. Outcomes: `committed`, `rejected`, `transient`, `network-error`, `reauth`, `update-required`, `needs-connection`.

**Time limit (`src/core/http.ts`).** A request that has no full answer (headers and body) after 60 seconds is aborted and reported as `network-error`: not a refusal, so the caller keeps the `command_id`. It covers commands, reads, account reads and the session calls. The uploader's batch is the one exception (`noTimeout`): no screen waits for it, and a large batch on a slow network must not be cut off and sent again. Photo uploads, the public link client and the web adapter's sign-out do not use this transport. It uses `AbortController` with a timer because the package also runs in React Native.
4. **Offline-capable path:** `adapter.enqueueCommand` first, then `uploader.kick()`. The uploader (`uploader.ts`) takes the oldest rows for one route (at most 100), sends them, then patches the queue.
5. **API:** `apps/api` runs the pipeline for each command: authenticate, org check, idempotency, `can()`, validate, transaction, outbox, `command_log`. A rejected command is a per-item result inside a 200.
6. **DB and outbox:** server side, not in this package.
7. **Back on the device:** after a commit the SDK watches the replica with a probe query (`src/core/probes.ts`, `queries/probe.sql.ts`) until the result row exists. Then the status becomes `synced` and the queue row is removed.

The probe assumes the replica table names in `replicaTables` (`model`, `asset_unit` ...). The T7 and T8 adapters must create their local schema with the same names, or a probe waits forever.

### Uploader answer table

| Answer | Class | What the uploader does |
|---|---|---|
| network error, 408, 429, 5xx | transient | keep rows, wait `min(60 s, 1 s * 2^n)` with equal jitter, retry. `Retry-After` is a floor, capped at 10 minutes. `stop()` wakes the wait. |
| 200 with a per-item `rejected` | per item | mark that row `rejected`. No retry. Per-item codes in the API are business outcomes (even `RATE_LIMITED`, the invite-resend cap), none is transient. |
| 200 with a per-item `UNSUPPORTED_VERSION`, or HTTP 426 | update | set `updateRequired`, keep rows, pause. |
| 200 whose `results` is not valid, or not the same length as the batch | malformed | count an attempt on each row, back off, send again. |
| 401 | auth | refresh once and retry once. A second 401 or a failed refresh: mark the session `reauth-required`, keep rows, pause (CMD-019). |
| 400, 403, 413, 422 | reject-all | the whole batch becomes `rejected` with the problem (`instance` is the route that was called). |
| 404, 405, 409 and any other status | unexpected | retry with backoff; after 3 tries pause with reason `unexpected-response` and set `uploadPaused` in the app flags. Rows are kept. No copy exists for this state yet, so the summary only exposes the boolean. |
| rows of another user or org | held | never sent (CMD-020). They go out when the original user signs in. |

The online client follows the same classes: transient and unexpected answers return `transient` (retry with the same `commandId`), reject-all answers return `rejected` with `wholeRequest: true`. A `rejected` without it is one command refused inside a 200 answer. The difference matters for a repeated send: a whole-request refusal (a proxy can give one) never looked at the `command_id`, so it says nothing about an earlier send under it.

## 4. Where the data lives

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| `command_queue` (local SQLite only) | commands waiting, committed-but-not-replicated, rejected, held | n/a: device-local, one user's data; the adapter wipes it on sign-out | no (rows are patched and removed) |
| replica tables (`model`, `asset_unit` ...) | the synced copy the probe and queries read | enforced on the server by the sync rules | server decides |

The server tables and RLS are described in the API and sync explainers.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| Queue never uploads after one bad read | An adapter call threw inside `drain()` and left the flight marked as running. Fixed: `drain()` clears the flight in `finally`, `kick()` reports through `onError` | `uploader.ts` `drain`, `kick` | `error` from `onError` |
| Offline pill or indicator never clears | Offline: `adapter.status().connected` is false, so the drain pauses with `offline` | `uploader.ts` `run` | n/a |
| "Sign in to send" with rows queued | 401 twice or refresh failed: session is `reauth-required`. Rows are kept | `session.ts`, `uploader.ts` | `request_id` |
| Update screen, rows kept | HTTP 426 or per-item `UNSUPPORTED_VERSION` | `flags.updateRequired` | `code` |
| Rows shown as held, nothing uploads | They belong to another user or org (CMD-020) | `isHeld` in `queue.ts` | `command_id`, `actor_id` |
| Command went through but retry creates a duplicate | A retry used a new `command_id`. Pass `{ commandId }` from the first outcome | `client.ts` `submit` | `command_id` |
| Same `command_id` after a transient error | By design: the server replays the stored result (CMD-010) | `client.ts` | `command_id` |
| Uploader stops with `unexpected-response` | 404, 405 or 409 three times in a row, often a wrong base URL or a proxy | `flags.uploadPaused`, request logs | `request_id` |
| Backoff does not wait as long as the server asked | `Retry-After` is capped at 10 minutes on purpose | `parseRetryAfter` | n/a |
| Hot loop of requests with a 200 | Old code accepted a short `results` array; now a length mismatch is a malformed answer with backoff | `uploader.ts` | `attempts` on the queue row |
| Row stays after it synced | `queue.remove` failed once; the row stays `committed` and the next drain settles it again | `settle` in `uploader.ts` | `command_id` |
| Ages are wrong on web | `Date` header not readable cross-origin. The API now exposes `date` in CORS `exposeHeaders`; check `apps/api/src/pipeline/middleware.ts` | `clock-offset.ts` | n/a |
| More badge label shows raw key | The tab renderer must pass `name`, `index`, `total` with the `count` the selector gives | `more-badge.selector.ts` | n/a |
| A button stays busy and nothing happens | the request hung and the transport had no time limit (fixed: 60 seconds, then `network-error`) | `requestTimeoutMs` in `http.ts` | `command_id` |
| A slow read shows "needs a connection" while online | the answer took more than 60 seconds | `http.ts`, API request logs | `request_id` |
| Probe waits forever | The adapter schema has another table name than `replicaTables` | `probes.ts`, adapter schema | `table`, `id` |
| A warehouse device shows no recipient or an empty price column | By design (CUR-029, GP-051): the warehouse streams carry no money or contact column, and recipients (name from `recipient.display_name`) only through its own assigned actions | `customers_warehouse`, `rentals_warehouse` in `sync-config.yaml` | `stream`, `role` |
| A technician sees no asset after being assigned | Only INSPECT actions assigned to the signed-in user pull in the asset and model; REPAIR and other types do not | `actions_technician` | `stream`, `assignee_id` |
| Replication stops with `42501 permission denied` on a new table | PowerSync copies a table with `SELECT *`, so a column-only grant to `powersync_repl` fails; grant the table and limit columns with the publication column list | migration 0670 | `PSYNC_S1120` |
| A role sees rows the stream was meant to hide after a change of assignee | The row only leaves at the next sync checkpoint; the token lifetime bounds it (CUR-033) | `actions_warehouse`, `actions_technician` | `user_id` |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/sdk test
TZ=Pacific/Kiritimati pnpm --filter @gearlivo/sdk test
pnpm turbo run build typecheck lint test --filter=@gearlivo/sdk --filter=@gearlivo/api --filter=@gearlivo/i18n
```

In a test, `createHarness()` in `packages/sdk/test/support/harness.ts` gives a fake adapter, a scripted HTTP transport and a fixed clock. Script the server answers (`respond(503)`, `batchSynced()`), call `h.uploader.drain()`, then read `h.http.requests`, `h.sleeps` and `h.adapter.queue.list()`.

Copy keys: `packages/sdk/test/core/i18n-keys.test.ts` reads `packages/i18n/locales/en-IN/*.json` from disk and checks every key a selector returns.

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| React `useSyncExternalStore` | 19.3.0 | https://react.dev/reference/react/useSyncExternalStore | `getSnapshot` must return a cached value until the store changes; so selectors memoize |
| RFC 9562 (UUIDv7) | n/a | https://www.rfc-editor.org/rfc/rfc9562 | 48-bit millisecond timestamp, then random bits; ordering is by millisecond only, ids made in the same millisecond have no order |
| RFC 9110 `Retry-After` | n/a | https://www.rfc-editor.org/rfc/rfc9110#field.retry-after | value is seconds or an HTTP-date |
| MDN `Access-Control-Expose-Headers` | n/a | https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Expose-Headers | a browser reads a response header only if it is safelisted or listed; `Date` and `Retry-After` are not safelisted |
| `AbortController` / fetch `signal` | React Native 0.89.0 | https://reactnative.dev/docs/network | **[read from the installed package, docs not fetched]** `Libraries/Core/setUpXHR.js` registers `AbortController` as a global, and its XHR-based `fetch` aborts the request on the signal |
| Testing Library React | 16.3.3 | https://testing-library.com/docs/react-testing-library/intro/ | `renderHook` and `act` for the hook test **[unverified: API read from the package, not re-fetched]** |
| jsdom (hook test only) | 31.2.0 | https://github.com/jsdom/jsdom | browser-like DOM for the one hook test file |
| Vitest | 5.1.2 | https://vitest.dev/guide/environment | `// @vitest-environment jsdom` docblock sets the environment per file |

## 8. Web adapter (T7, `packages/sdk/src/web`)

The web adapter is the browser's copy of the post-office back room: the same `SyncAdapter` door, but behind it sits `@powersync/web` and a SQLite file in the browser's private disk area (OPFS).

- **Files:** `adapter.ts` (`createWebAdapter`), `schema.ts` (replica tables from `sync-config.yaml` plus local-only `command_queue`), `credentials.ts` (`createWebConnector`, `createWebCredentialPort`), `connectivity.ts`, `opfs.ts`.
- **Storage:** wa-sqlite with `WASQLiteVFS.OPFSCoopSyncVFS`, file `gearlivo.db` (CMD-029). Every open runs `PRAGMA secure_delete = ON` on the write connection and reads it back; if it is not 1 the adapter refuses to open (founder decision 2026-12-10).
- **Credential (CMD-055):** the session is the HttpOnly cookie `gearlivo_session`. `fetchCredentials` posts `/auth/token` with `credentials: 'include'` and hands the short JWT to PowerSync. Nothing is written to the database, localStorage, sessionStorage or IndexedDB; the web `CredentialPort` stores nothing.
- **Sign-out (CMD-029, CMD-056):** `signOut()` posts `/auth/sign-out` (5 s timeout, a failure is ignored, the server session then expires by inactivity) and wipes the device at the same time; the wipe never waits for the network. The wipe is best effort: `disconnect`, a fresh `PRAGMA secure_delete = ON`, `disconnectAndClear` and `close` each sit in their own try/catch, and `deleteLocalFiles` always runs. Errors are thrown only after the files were deleted. A database that was never opened is not opened to be deleted, the files are removed directly. The deleted entries are `gearlivo.db`, its `-wal`, `-shm` and `-journal` files and the VFS directory `.ahp-<random>` (empty temp-file handles). After the wipe every in-memory store (queue rows, watched rows, status) is reset. `disconnect({ wipe: true })` does the same without the server call. The caller shows the unsynced-commands warning (CMD-050) first.
- **One database per origin:** `opfs.ts` deletes every `.ahp-*` entry at the OPFS root, because the pool name is random per VFS instance and cannot be derived from the database name. Do not host another OPFS database on the same origin.
- **Several tabs:** with `enableMultiTabs` a shared worker keeps the file handles until every tab has let go. Before it deletes, the signing-out tab posts `gearlivo:wiped` on a `BroadcastChannel`. Every other tab disconnects and closes its database, resets its stores and calls `onRemoteWipe` (the app shows the signed-out screen). The delete retries for 3 s, so it succeeds once the other tabs have closed.
- **Refused session (CMD-055):** a 401 or 403 from `/auth/token` sets `status().authRequired = true` and calls `disconnect()`, so PowerSync stops retrying with a dead cookie. `useSyncStatus()` turns the flag into the re-auth state (`sync-paused` indicator, re-auth banner). Only 5xx and network failures throw, so PowerSync retries those. The next `connect()` clears the flag.
- **`secure_delete` on every connection:** `@powersync/web` 2.7.2 has no hook that runs a statement when it opens a connection (`options.d.ts` only offers `additionalInitializationFunctions`, which need a custom wasm build; `RawSqliteConnection` hard-codes `temp_store`, `cache_size`, `key` and `journal_mode`). The adapter therefore sets and reads back the pragma on open, and sets it again before every `queue.remove` and before the wipe. Known limit: a statement PowerSync runs itself on a connection opened after our `open()` (for example a worker restart) is not covered until the next `remove` or wipe.
- **Connectivity (CMD-047):** `navigator.onLine` and the `online` / `offline` events. `status().connected` is true only when the browser is online and PowerSync is connected. `adapter.connectivity` is the raw store.
- **`command_queue`:** `id` = `command_id`; `seq` is `MAX(seq) + 1` in the same INSERT statement, serialised by PowerSync's write lock. It orders rows and is not unique (CMD-018).

Tests: unit `packages/sdk/test/web/*.test.ts` (fake database, node). Real browser: `pnpm --filter @gearlivo/sdk run test:browser` (Playwright, chromium headless, a Vite page in `test/browser/`; not part of turbo `test`). First time: `pnpm --filter @gearlivo/sdk exec playwright install chromium`. The browser tests write a marker, scan the raw OPFS bytes (positive control), sign out, then scan again (CMT-029, CMT-055). A negative control deletes a row with `secure_delete = OFF` and expects the marker to stay in the raw bytes, and a two-tab test checks the multi-tab wipe. `test/web/schema-drift.test.ts` parses `sync-config.yaml` and compares it to `webSchema`.

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| Open throws "secure_delete did not turn on" | the VFS opened a connection that ignores the pragma | `open()` in `adapter.ts` | n/a |
| Sign-out throws `NoModificationAllowedError` after 3 s | a worker or another tab still holds a file handle (the broadcast did not reach it, or the tab is frozen) | `opfs.ts` retry loop, `closeAfterRemoteWipe` in `adapter.ts` | n/a |
| Sync stops and the re-auth banner shows | `/auth/token` answered 401 or 403; the adapter stopped PowerSync on purpose | `markAuthRequired` in `adapter.ts`, `credentials.ts` | status code |
| Sync keeps retrying on a dead session | a 5xx or network error, which is meant to be retried | `credentials.ts` | status code |
| Another tab shows the signed-out screen by itself | that tab heard `gearlivo:wiped` from the tab that signed out | `closeAfterRemoteWipe` | n/a |
| Another OPFS database on the origin disappears at sign-out | `.ahp-*` entries are deleted for the whole origin (one database per origin) | `matches()` in `opfs.ts` | n/a |
| Sign-out rejects but the files are gone | a wipe step threw; the delete ran anyway and the error was reported afterwards | `teardownLocal` in `adapter.ts` | n/a |
| A leftover `.ahp-*` entry after sign-out | the VFS pool directory was not matched | `matches()` in `opfs.ts` | n/a |

Docs: PowerSync web SDK https://docs.powersync.com/client-sdk-references/javascript-web **[unverified: page not fetched; VFS names and open options read from `@powersync/web` 2.7.2 `lib/db/adapters/options.d.ts` and `wa-sqlite/vfs.d.ts`]**. Vite settings (`optimizeDeps.exclude`, ES workers) follow the package README's Vite pointer. Versions: `@powersync/web` 2.7.2, `@powersync/common` 2.5.1, `@journeyapps/wa-sqlite` 2.0.11 (npm `latest` on 2026-12-12), `@playwright/test` 1.66.0, `vite` 8.4.0.

## 9. Client-sync harness, asset search and replica indexes (T9)

`tests/client-sync` runs the SDK core against the real stack with no browser: Testcontainers start Postgres, Valkey, Mailpit and the PowerSync service; the API runs in the test process; a node adapter (`@powersync/node`, test-only, never in `packages/`) implements `SyncAdapter` over the shipping replica schema. Every simulated device gets its own SQLite file, because PowerSync locks sync per file name inside one process. Details and the test table are in `tests/client-sync/README.md`.

- **Search (CAT-033):** `assetListQuery` matches the business ID by prefix, the serial by prefix, the serial by suffix only when the trimmed search is 3 or more characters, and the model name and make by substring. Tags are not searched here; scan input resolves them (CTT-029). SQLite `LIKE` is case-insensitive. `%`, `_` and `\` in the text are escaped.
- **Replica indexes** (`packages/sdk/src/web/schema.ts`: model, business ID, state, public code, serial key, tag key, event by subject and seq, movement by asset and seq): they speed up equality filters, scan lookups and the "latest movement" custody sub-query. They do not speed up search: `LIKE` with a leading `%`, or on a case-insensitive match, cannot use a BINARY index, so search is a scan of the replica.
- **Timing:** the p95 assertions (scan under 300 ms, first page under 100 ms) run only with `PERF=1`; without it the results are still checked and only the two timing assertions are skipped.

### Slice-2 sync streams (S2-T12, migration 0670, FOUNDER REVIEW REQUIRED)

Analogy: a hotel key card system. The card (token claims org, role, user) opens only the doors the stream lists name; the stream list is the card programming, the leak test is the night auditor trying every card on every door.

Every stream filters on `org_id = auth.parameter('org_id')` plus a role claim, and the assigned ones also on `assignee_id = auth.user_id()`. PowerSync cannot replicate a Postgres view, so column filtering is done by the select list of each stream, and by the publication column list on `rental.rental`, `contact_version`, `contact_event`, `action_event` and `evidence_item`. The ledger, charge and payment tables (RF-043), `secure_link` (`link.list` is an online query, LNK-022), `link_otp`, `link_grant`, `link_audit`, `verification_code`, `command_log` and `outbox` are not published.

| Stream | Roles | Local tables | Column exclusions | Leak test (`tests/sync-leak/test/slice2-streams.test.ts`) |
|---|---|---|---|---|
| `customers_staff` | owner, operations | customer, customer_address, recipient, contact_version, contact_event | contact command id; no verification code table | `receives exactly the rows of the role`, `CUR-025 ... in full` |
| `customers_warehouse` | warehouse | recipient (5 columns: id, org_id, delivery_address_id, display_name, status), customer_address | no mail, phone, employee id, GSTIN, billing, customer id; `contact_version` and `contact_event` are not read at all, because PowerSync cannot filter them to the current row and a device would receive every superseded name; the name is `recipient.display_name`; only recipients on actions assigned to the user | `only the name and delivery address of the recipient on its own assigned action` |
| technician | none | none | no customer, recipient or contact table (CUR-030) | `exactly the rows of the role` (zero customer tables) |
| `rentals_staff` | owner, operations | rental, rental_line, reservation | rental price check value | `in full`, `no secret` |
| `rentals_warehouse` | warehouse | rental (8 columns), rental_line (12 columns), reservation | no `rate_paise`, `expected_deposit_paise`, `billable_periods`, `late_fee_bp`, `policy_id`, `rate_basis`, schedule columns; no customer id | `hold no money column at all, not even as null` |
| `actions_staff` | owner, operations | smart_action, smart_action_line, action_event, action_note | none | `exactly the rows of the role` |
| `actions_warehouse` | warehouse | same four | only actions assigned to the user (a deliberate choice, narrower than smart-actions A.1 `action.read`: founder question); no `effect_ref` on events; free-text `action_note.body` reaches every role that sees the action | `only actions assigned to it and no effect amounts`, `reassigned away` |
| `actions_technician` | technician | same four, plus asset_unit and model of those actions | only INSPECT actions assigned to the user; no `effect_ref`; no asset cost; free-text `action_note.body` reaches the assigned technician | `only INSPECT actions assigned to it` |
| `evidence` | owner, operations (all); warehouse, technician (their assigned actions) | evidence_item | no `storage_key`, sizes declared, checksums, upload deadline, command id | `metadata only, never the storage key or a checksum` |

Run: `pnpm --filter @gearlivo/sync-leak-tests test`. Also asserted: every stream select list is free of secret, hash, code and storage-key column names, and a token with a partial claim set (no org, no role, or the unknown role `viewer`) syncs none of the slice-2 tables (CMD-027).

Known limit (STD-DOC-10): PowerSync copies a published table with `SELECT *` on the first sync and its storage keeps the snapshot row (0402 precedent), so every column a publication list omits still reaches the service, not a device: `rental.preview_hash`; `evidence_item.storage_key`, `sha256_declared`, `sha256_computed`, `size_bytes_declared`, `upload_expires_at`, `command_id`; `contact_version.command_id`; `contact_event.command_id`; `action_event.command_id`. `storage_key` is a deterministic path, not a credential. `preview_hash` is a quote hash and a low risk (founder to confirm). The 0402 storage-scan test was not repeated for slice 2 (follow-up). The publication column lists keep these out of every later change record and the stream select lists keep them off every device.

Known limit (not yet synced): tables merged after the T12 list are not in the 0670 publication or the sync config, so devices do not receive them yet: `rental.handover_scan`, `rental.handover_accessory`, `rental.handover_ack` (0620-0622), `finance.deposit_adjustment*` and the deposit decision tables (0640), and `rental.return_scan` if present. Adding them is a later lane with its own stream, leak test and publication migration; the db test that no slice-2 table is published outside the T12 list guards this.

## 10. Slice-2 hooks and command wrappers (S2-T14)

Analogy: the counter has three windows. Window one (commands) takes a stamped letter. Window two (replica hooks) reads the shelf on the wall, the device's own copy of the rows. Window three (server reads) phones head office for a fact the shelf does not hold, and says "no line" when the phone is dead.

**Command wrappers** (`packages/sdk/src/core/commands/slice2-commands.ts`, hook `useSlice2Commands()`): one typed function per slice-2 command (`rental.*`, `handover.*`, `deposit.*`). Each parses the payload with the contract schema first (`invalid` result, nothing sent or queued), then calls the one command client. An online-only command offline answers `OFFLINE_REQUIRED` and is never queued (CMD-005). A retry passes back the `commandId` of the first outcome (CMD-010). `handover.scanOut`, `handover.recordAccessories` and `handover.acknowledgeOnDevice` are offline-capable and answer `queued`. Return and inspection wrappers are not here yet (S2-T8 adds its own block).

**Hooks** (`packages/sdk/src/react/slice2-hooks.ts`). A hook never checks a role. Data is cut by the sync streams (section 9); `useSlice2Abilities()` returns `can()` results to hide a button.

| Hook | Source | Roles that get data |
|---|---|---|
| `useRentals(filter)` | replica: `rental`, `customer`, `rental_line` | owner, operations in full; warehouse gets rentals with no customer name and no money |
| `useRental(id)` | replica: `rental`, `rental_line`, `asset_unit`, `model`, `recipient`, `reservation` | same; line money columns are null on warehouse |
| `useRentalDue()` | replica: `rental_line` (status `out`), `org_basics.timezone` | owner, operations, warehouse. Computed at read time (GP-051), works offline |
| `useAssignedActions(kind)` | replica: `smart_action`, `smart_action_line` | owner and operations (all, narrowed to the signed-in assignee); warehouse and technician only their own (streams) |
| `useAction(id)` | replica: `smart_action`, `smart_action_line`, `action_event`, `action_note`, `evidence_item`, recipient name | same as above; `effect_ref` is null for warehouse and technician (SA-051) |
| `useHandoverLine(lineId)` | replica: `rental_line`, `evidence_item`, plus this device's `command_queue` | owner, operations, warehouse |
| `useProposals()` | server read `GET /v1/deposits/pending-adjustments` plus replica `smart_action` in state `proposed` | owner, operations (deposit read is 403 for warehouse and technician) |
| `usePendingDeposits()` | server read `GET /v1/deposits/pending-adjustments` | owner, operations; others read `forbidden` |
| `useContractUrl(rentalId)` | server read `GET /v1/rentals/{id}/contract` (signed URL, never cached) | owner, operations (`contract.read`); others `forbidden`; no document yet reads `missing` |

Server reads answer `ok`, `offline`, `forbidden`, `missing`, `unauthenticated` or `unavailable` (`packages/sdk/src/core/read/read-api.ts`), so a screen can show each state (STD-WEB-09). They reload on mount, when the connection returns, and on `refresh()`.

Choices to know:
- **Due list is a replica read, not `GET /v1/rentals/due`.** `/rentals/due` in the spec is the web screen route; no API route exists, and GP-051 says the list is computed at read time from lines and the org calendar.
- **`useHandoverLine` reads no handover table.** Migration 0670 does not publish `handover_scan`, `handover_accessory` or `handover_ack`, and no read route exists. The hook shows the synced line (dispatched means handed over), stored evidence of the line, and this device's own queued handover commands as "waiting", never as confirmed (CMD-016).
- **Recipient name** is `recipient.display_name` on every device, staff and warehouse (CUR-029; migration 0671 backfills it). The SDK never falls back to the newest `contact_version.name`: that row can be a pending, unverified change (CUR-013). Until `display_name` has synced the name is null.
- **Rental cancellations are not in `useProposals()`**: no table or route exposes cancellation proposals yet.
- **Rental status label keys** (`gp.rental.status.<status>`) are returned by `rentalStatusLabelKey`; the catalogue entries belong to the rental screens (S2-T16).

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| A screen shows no recipient name | The recipient row has no `display_name` yet (not synced, or null in Postgres); the SDK does not read `contact_version` for it (CUR-013) | `rentalLinesQuery` in `queries/rentals.sql.ts` | `recipient_id` |
| `OFFLINE_REQUIRED` on a button that should work | The replica is not connected; online-only commands need the connection | `canSubmit` in `client.ts` | n/a |
| Handover line stays "queued" after the commit | The synced `rental_line` has no `dispatched_at` yet (handover not complete) | `selectHandoverLine` | `rental_line_id` |
| Contract read is `missing` after reserve | The worker has not rendered the PDF yet (GP-035) | `contract-route.ts` | `rental_id` |

Tests: `test/core/slice2-commands.test.ts`, `slice2-selectors.test.ts`, `read-api.test.ts`, `test/react/slice2-hooks.test.ts`, and `tests/client-sync/test/slice2-hooks.test.ts` (real PowerSync, owner and warehouse).
