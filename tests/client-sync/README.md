# client-sync tests: How it works

The SDK core, running for real against the real stack, with no browser or phone in the middle.

Analogy: a crash-test dummy that sits in the same seat as the app. It signs in, syncs, sends commands and reads its own local database. We then open that database file and look at its bytes.

```
globalSetup (test/global-setup.ts, src/stack.ts)
  Postgres 17 (wal_level=logical) + migrations + the offline fixture table
  Valkey 8, Mailpit            (Testcontainers)
  the API in this process      (apps/api buildServerApp on a random port; staff commands + catalog + test.effect.offline)
  PowerSync service 1.29.1     (packages/db/sync/sync-config.yaml, the API's own /auth/jwks keys inlined)
test (src/client.ts)
  sign in with a code read from Mailpit -> session -> @powersync/node adapter -> command client + uploader
```

- `src/node-adapter.ts`: the SDK `SyncAdapter` on `@powersync/node` 1.4.1. It lives only here, never in `packages/`. It uses the shipping replica schema (`packages/sdk/src/web/schema.ts`) and opens every connection with `PRAGMA secure_delete=ON` (and checks it). `secureDelete: false` exists only for the positive-control tests.
- `src/client.ts`: one "device": session, adapter, status book, uploader, command client. `send()` is a setup shortcut that posts one real envelope without needing a sync connection.
- `src/proxy.ts`: a tiny HTTP proxy in front of the API. It answers scripted statuses (503 with `Retry-After`, 422, 403, 401) for `POST /v1/commands/batch`, or holds a real answer back for a while.
- `src/world.ts`, `src/fleet.ts`: create orgs, invite and join members through the real commands; seed 5,000 units straight into Postgres.
- `src/scan.ts`, `src/measure.ts`: raw-bytes scan helper, p95 and a reporter (stderr and `$TMPDIR/client-sync-measurements.log`).

The harness imports `apps/api/src` and `packages/sdk/src/web/schema.ts` by relative path, because the API is not a package and the replica schema must be the shipping one; a refactor that moves or renames those files must update `src/stack.ts` and `src/node-adapter.ts`.

Every client gets its own SQLite file name. `@powersync/node` locks sync per file name inside one process, so two devices with the same name never finish their first sync.

## Tests

| File | IDs | What it proves |
|---|---|---|
| `envelope-and-status` | CMT-001, CMT-014 | The server accepts the SDK envelope and its `payload_hash` equals `domain.payloadHash`; a wrong hash is refused; a replay with another payload is `IDEMPOTENCY_KEY_REUSED`. A command stays `pending` while the answer is held back even though the replica already has the row, and becomes `synced` only after the answer. |
| `offline-queue` | CMT-018 | Three queued `test.effect.offline` commands go through two 503s in creation order, with growing backoff and `Retry-After` as a floor. 422 and 403 are not retried. A 401 refreshes once and retries once. A second 401 pauses with `reauth-required` and keeps the queue. |
| `role-scope` | CMT-027, CMT-028, CMT-055 | Each role's replica holds exactly its scope and zero rows of another org. A downgrade (owner demotes a warehouse member) empties the replica, and a raw scan of the file and `-wal` finds no marker (the `secure_delete=OFF` control finds it). A removed member gets no credential and receives nothing more. The session credential and the access token are never in the files (a planted marker is found). |
| `fleet-queries` | CTT-029, CTT-033, CTT-034 | 5,000 units: every scan input opens the right unit offline; the list query uses indexes; filters, searches and sorts equal a Postgres ground truth. |
| `catalog-small-org` | CTT-030, SHT-008, CTT-036, CTT-037 | Foreign, unknown and out-of-scope codes give one identical `not-found`; custody type and state reach both roles; history events and movements come newest first and no command can add one. |
| `slice2-hooks` | GP-008, GP-014, GP-020, GP-051, SA-050, SA-051, GP-077, GP-079, CUR-029 | The slice-2 read hooks' queries and selectors on a real owner replica and a real warehouse replica: rentals and detail (customer and money for the owner, neither for the warehouse), the due list, assigned actions, action detail, the handover line, proposals, and the pending-adjustments server read (owner `ok`, warehouse `forbidden`). |

Not covered here, on purpose: the label texts "With a customer" and "Last known" (screen copy; no recipient name is synced to any role yet), a history selector (the SDK has none yet; the test reads `asset_event` and `movement` in SQL), and "Show retired" (the caller passes the `states` list).

## Run it

Docker must be running. The first run pulls the images.

```
pnpm turbo run test --filter=@gearlivo/client-sync-tests
PERF=1 pnpm --filter @gearlivo/client-sync-tests test     # also asserts the p95 budgets
```

If Docker is not up, `globalSetup` prints one line and every test is skipped. `PERF=1` is off by default so a CI machine without the budget hardware skips the two timing assertions (the results are still checked).

## Measured numbers

Apple Silicon laptop, Node 24, release of `@powersync/node` 1.4.1, SQLite file on local SSD, 5,000 units with 5,000 events and 5,000+ movements, PERF=1:

| ID | What | Budget | Measured |
|---|---|---|---|
| CTT-029 | 240 scan resolutions (6 inputs x 40), query + selector | p95 < 300 ms | p95 0.6 ms (p50 0.5 ms) |
| CTT-033 | 120 first pages (state, category, model, sort, limit 50) | p95 < 100 ms | p95 2.3 ms (p50 2.0 ms) |
| CMT-014 | 2xx to `synced` once the replica row is there | none | about 40 ms (3 ms when the row came first) |

Before the replica schema had indexes, the same first page scanned `asset_unit` and `movement` for every row (the custody sub-queries), and 120 pages did not finish in 90 seconds. That is why `packages/sdk/src/web/schema.ts` now declares indexes.
