# Spike: Walking skeleton (offline command to synced row, with a two-org leak test)

- **Status:** PARTIAL (2026-12-03). W-1 to W-10 pass on desktop, web and an Android emulator; the real-phone step is still to run (see [RESULT.md](RESULT.md)).
- **Date written:** 2026-10-30
- **Time box:** 3 working days. Stop at the end of day 3 and record whatever was learned.
- **Blocks:** the S0 slice in [cto-review §5](../../docs/strategy/cto-review.md) (gates + walking skeleton), the 2026-11-20 checkpoint in §8.6, and the "Accepted" status that [ADR-0004](../../docs/architecture/adr/0004-sync-powersync-and-write-paths.md) and [ADR-0006](../../docs/architecture/adr/0006-identity-authorization-tenancy.md) rely on in practice. No feature work (S1 and later) starts before this has a verdict.
- **Rule:** per [AGENTS.md](../../AGENTS.md), this is a throwaway spike. Its code is never promoted into `apps/` or `packages/`. The only deliverable that survives is `RESULT.md`. Real code is written later, from the Approved specs, with the standards in [docs/standards](../../docs/standards/README.md).

## Question to answer

On this Mac (Docker Desktop for Postgres 17 and the PowerSync service; an Android emulator or a USB phone), does the **thinnest end-to-end path** work?

1. A Turborepo with `packages/domain`, `contracts`, `db`, `sdk` and `apps/api` (Hono), `apps/mobile` (React Native CLI, New Architecture), `apps/web` (React 19). Spike copies only; never promoted.
2. One table, for example `asset_unit`, with `org_id`, `ENABLE` + `FORCE ROW LEVEL SECURITY` and a policy, all in **one migration**, applied as the `migrator` role. The app connects as `app_user` and runs `SET LOCAL app.org_id` in every transaction.
3. One command, for example `asset.create`, with a client-made `command_id`. The handler order is `can()` → validate → transaction (`SET LOCAL` → rules → write → outbox → `command_log`). Replaying the same `command_id` commits once.
4. PowerSync sync rules scoped by org. The mobile app creates a unit **offline**, shows "Saved on this phone", reconnects, and shows "Synced". A server rejection shows "Not accepted: reason" and does **not** block the rest of the queue (the batch endpoint returns 2xx with a result per command).
5. **Two-org leak test:** org B's device never receives org A's row through sync, and the API refuses cross-org reads.
6. The web app reads the same row through the SDK only.

## Why it matters

This is the riskiest integration in the plan: Better Auth, a PowerSync JWT, RLS, the command pipeline and the offline queue all meet here. cto-review §5 says to do it first, before any feature. If it fails, ADR-0004 or ADR-0006 needs a rethink, and the 2026-12-29 launch date is off (§8.6). Finding that out in 3 days is cheap. Finding it after S3 is not.

## Setup rules

- Work in a scratch directory under `spikes/walking-skeleton/app/` (do not commit `node_modules`, build output, `.env` files or keys).
- Record exact versions of every package and tool at the top of `RESULT.md`. Use the latest stable at spike time; do not pin to what this brief remembers. For Postgres use the major that PowerSync supports (ADR-0002); the target is 17.
- Keep the layout and dependency direction from [ADR-0003](../../docs/architecture/adr/0003-modular-monolith-turborepo.md): `domain` imports no framework, `sdk` never imports `db`, apps never import each other, UI uses `packages/sdk` only (ADR-0007). Use pnpm.
- Use the stack as decided: Hono with `@hono/zod-openapi` from `contracts` (ADR-0005), Better Auth inside the API (ADR-0006), Drizzle for table shapes with raw SQL for RLS and grants (STD-DB-12). Do not add Express, tRPC, MongoDB or a second realtime channel.
- Docker runs **one** Postgres and **one** PowerSync service (with its own storage database), as on the one-VPS launch layout ([ADR-0011](../../docs/architecture/adr/0011-hosting-and-operations.md), Amendment 1). Postgres and PowerSync stay on the Docker network; no public ports except what the phone needs on the local network.
- Roles: `migrator` owns tables and runs DDL. `app_user` has DML only, no `BYPASSRLS`, not the owner. `powersync_repl` has `REPLICATION` and `SELECT` on the published table (STD-DB-10, STD-DB-12).
- No real secrets. Use throwaway local passwords and a throwaway signing key.
- **Machine notes (16 GB RAM):**
  - Do not run the Android emulator and heavy Docker builds at the same time. Build images first, then start the emulator.
  - Prefer the USB phone for day 2 and 3. It saves about 3 to 4 GB of RAM.
  - Limit Docker Desktop to about 4 GB. Close the browser tabs and IDE windows you do not need.
  - Stop all containers when you finish each day (`docker compose down`). Remove the emulator image if disk is low.
- Out of scope: iOS, UI polish, real email, Valkey, PgBouncer, pgBackRest, CI, video, AI, secure links, i18n. Use a fixed test OTP or password sign-in if Better Auth email is not wired.

## Steps

### Day 1: database, command pipeline, leak test on the API

| # | Step | Notes |
|---|---|---|
| 1 | Scaffold the Turborepo: `packages/domain`, `contracts`, `db`, `sdk`; `apps/api`, `apps/web`. Add `apps/mobile` later (day 2) | Record Node, pnpm, Turborepo versions |
| 2 | Docker Compose: Postgres 17 with `wal_level=logical`. Create roles `migrator`, `app_user`, `powersync_repl`. Check `app_user` is not the owner and has no `BYPASSRLS` | Matches ADR-0002 |
| 3 | One migration, run as `migrator`: create `asset_unit` (`org_id` first, `NOT NULL`), `ENABLE` + `FORCE` RLS, a policy with `USING` and `WITH CHECK` on `current_setting('app.org_id')::uuid`, grants to `app_user`. Also create `platform.command_log` (`PRIMARY KEY (org_id, command_id)`, `payload_hash`, result) and `platform.outbox`, with the same RLS rules | STD-DB-01..05, STD-DB-24. All in the same migration |
| 4 | RLS sanity from `psql` as `app_user`: without `SET LOCAL` you see zero rows; with org A you see only A; an insert with org B's id while in org A fails; `SET LOCAL` is empty again after commit on a reused connection | Proves FORCE and the `WITH CHECK` |
| 5 | A `withOrgTx` helper in `packages/db` that opens a transaction and runs `SET LOCAL app.org_id` (and `app.user_id`) | STD-DB-05 |
| 6 | Auth: Better Auth in `apps/api` with two users in two orgs. Serve a JWKS. Mint a short-lived asymmetric-signed PowerSync JWT carrying `org_id` | ADR-0006. Record any Better Auth limits found |
| 7 | `can(actor, permission, resource)` in `packages/domain` with one permission, `asset.create`. No role names in the handler | Same function can run in the SDK later |
| 8 | Command `asset.create` as `POST /v1/commands/batch` (and a single-command route for the online case). Envelope: `command_id`, `org_id`, `actor_id`, `device_id`, `type`, `schema_version`, `payload`, `payload_hash`, `client_created_at`. Handler order: authenticate → check `org_id` → idempotency lookup → `can()` → validate → transaction (`SET LOCAL` → rules → insert → outbox row → `command_log` row). Batch returns **2xx** with one result per command | CMD-001, CMD-008, ADR-0004 |
| 9 | Idempotency tests: same `command_id` and same payload returns the stored result and creates one row; same id with a different payload returns `422 IDEMPOTENCY_KEY_REUSED`; two parallel requests with the same id commit once. Also a command that fails inside the transaction leaves no row, no outbox row, no `command_log` row | CMD-009..012 |
| 10 | API cross-org read test: user B asks for org A's unit by id and by list. Expect not found or empty, never the row. Also: user B sends a command with org A's `org_id`. Expect refusal | Part of criterion W-7 |

### Day 2: sync and the mobile app (emulator or USB phone)

| # | Step | Notes |
|---|---|---|
| 11 | Add PowerSync Service to Compose, with its storage database separate from the app database. Publication on `asset_unit`; connect as `powersync_repl`. Configure the JWKS URL | ADR-0004, ADR-0011. Record memory use |
| 12 | Sync rules: one bucket per org, parameter taken from the JWT. Only `asset_unit` is synced. Treat the file as security code | AGENTS.md rule |
| 13 | `packages/sdk`: PowerSync client wrapper, a `command_queue` local table (the only local write target, CMD-002), a `useCommand` hook that makes the `command_id` and exposes one status, a `useAssetUnits` query hook. UI imports the SDK only; no `fetch` and no SQL in app code | ADR-0007 |
| 14 | Create `apps/mobile` with RN CLI and the New Architecture on (Android `newArchEnabled=true`, Hermes on). Add the PowerSync RN SDK and an SQLite adapter. Build debug for Android | Stop heavy Docker builds before starting the emulator. Record RN version |
| 15 | Mobile screen: sign in, list units, "Add unit" button. Plain styling is fine | No design system in this spike |
| 16 | **Online test:** add a unit with the network on. It appears in the list and ends as "Synced" | `synced` only after the row is in the local replica (CMD-014) |
| 17 | **Offline test (emulator or USB phone):** turn the network off, add a unit. Label reads "Saved on this phone". Kill and reopen the app; the command is still queued. Turn the network on. Label becomes "Synced". Check the row in Postgres | CMD-007, CMD-016 |

### Day 3: rejection, leak test, web, the real phone

| # | Step | Notes |
|---|---|---|
| 18 | **Rejection test:** queue two offline commands. Make the first fail on purpose (for example, a rule such as a duplicate serial, or a user without `asset.create`). The batch returns 2xx with `rejected` for the first and `ok` for the second. UI shows "Not accepted: reason" for the first, and the second still syncs | Queue is not blocked (CMD-015, CMD-018, ADR-0004) |
| 19 | **Replay test from the device:** force a retry of an already-committed batch (drop the response in the middle, or resend by hand). One row only | CMD-010 |
| 20 | **Sync leak test (the key test):** sign in org B on a second device or a second app install and sync. Org A's rows never reach org B's local SQLite. Check the local database file, not only the UI. Also try: a hand-made JWT with org A's id signed by a wrong key, and an expired JWT. Both must get no data | ADR-0006 "must test"; AGENTS.md rule. Write it as an automated test where you can |
| 21 | Break it on purpose: change the sync rule to remove the org parameter, run the leak test, confirm it **fails**, then restore it. This proves the test can catch a leak | A test that cannot fail is not a test |
| 22 | `apps/web` (React 19 + Vite): sign in, list units via the SDK web adapter (wa-sqlite) or the SDK's query hook. No `fetch` or SQL in web code. The unit created on mobile appears | ADR-0007 |
| 23 | **Real Android phone, founder step (see below)** | Needs the founder's own hands |
| 24 | Write `RESULT.md`. Stop containers: `docker compose down` | |

## Real Android phone step (founder)

The 2026-11-20 checkpoint needs a **real phone**, not only the emulator. The founder does this once the emulator run passes:

1. Install the debug build over USB (or a release APK if the debug build cannot reach the Mac). Put the phone and the Mac on the same Wi-Fi, or use `adb reverse` for the API and PowerSync ports.
2. Sign in as the org A user. Confirm the list loads.
3. Turn on **airplane mode**. Add a unit. The label must say "Saved on this phone". Close the app fully and open it again; the unit is still there with the same label.
4. Turn airplane mode **off**. Within a short time the label must change to "Synced". Check the row in Postgres (as `migrator`, because `app_user` is forced to a single org).
5. Repeat steps 3 and 4 with one command that will be rejected. Check "Not accepted: reason" shows and the next command still syncs.
6. Sign in as the org B user on the same phone (log out first). Org A's unit must not appear.
7. Write down the phone model, Android version, and anything that felt slow or odd.

## Pass / fail criteria

A criterion passes only if it works on the **real Android phone**, unless marked (sim ok).

| ID | Criterion | Blocking? |
|---|---|---|
| W-1 | Turborepo builds; dependency direction holds (`domain` has no framework imports, `sdk` does not import `db`, apps do not import each other) | Yes |
| W-2 | `asset_unit` has `org_id`, ENABLE + FORCE RLS and a policy in one migration, applied as `migrator`. App runs as `app_user` with `SET LOCAL app.org_id`; RLS checks from step 4 pass (sim ok) | Yes |
| W-3 | `asset.create` runs the handler order `can()` → validate → tx → outbox → `command_log`. A failure inside the tx leaves nothing behind (sim ok) | Yes |
| W-4 | Replaying the same `command_id` commits once, also under parallel requests. A different payload returns `422 IDEMPOTENCY_KEY_REUSED` (sim ok) | Yes |
| W-5 | Offline create shows "Saved on this phone", survives an app restart, and shows "Synced" after reconnect, with the row in Postgres | Yes |
| W-6 | A rejected command shows "Not accepted: reason", the batch endpoint returned 2xx, and the next queued command still syncs | Yes |
| W-7 | Two-org leak test: org B's device never receives org A's row (checked in the local SQLite file), and the API refuses cross-org reads and writes. The deliberately broken sync rule makes the test fail | Yes |
| W-8 | Better Auth session produces a short-lived asymmetric PowerSync JWT verified through JWKS; wrong-key and expired tokens get no data | Yes |
| W-9 | The web app shows the same row through the SDK only | Yes |
| W-10 | App runs with New Architecture and Hermes on Android | Yes |
| W-11 | Everything above fits on this 16 GB Mac without swapping; record peak memory | No (record) |
| W-12 | Time from reconnect to "Synced" is under a few seconds on local Wi-Fi | No (record) |

**Overall:** PASS = W-1 to W-10 pass on the real phone. PARTIAL = one blocking item fails but has a workaround under one day, or only the "real phone" part fails while the emulator passes. FAIL = otherwise, or **any** leak (W-7) with no fix inside the time box.

## Outcomes

This is the first half of the **2026-11-20 checkpoint** from cto-review §8.6, which reads: *"walking skeleton passes on a real Android phone (offline command → sync → server state, two-org leak test). `rn-reusables-cli` has a written verdict. If either fails, 2026-12-29 is off. Re-plan for mid-January."*

| Result | Action |
|---|---|
| PASS | Write `RESULT.md`. S0 continues (infra, CI, enforcement scripts, restore drill). Keep the 2026-12-29 target if `rn-reusables-cli` also has a verdict by 2026-11-20 |
| PARTIAL | Record the workaround and time cost. Name the ADR to revisit (table below). Decide with the founder before S1 whether the workaround is acceptable. The date is at risk; re-check on 2026-11-20 |
| FAIL | The 2026-12-29 launch is off. Re-plan for mid-January (§8.6). Revisit the ADR named below, in a new, separate time-boxed spike. Do not start S1 feature work |

**Which ADR to revisit:**

| Symptom | ADR |
|---|---|
| Offline queue, upload, results not syncing back, PowerSync service or sync rules problems, leak through sync | [ADR-0004](../../docs/architecture/adr/0004-sync-powersync-and-write-paths.md) |
| JWT, JWKS, Better Auth, `can()`, RLS or `SET LOCAL` problems | [ADR-0006](../../docs/architecture/adr/0006-identity-authorization-tenancy.md) |
| Logical replication, roles, Postgres version fit with PowerSync | [ADR-0002](../../docs/architecture/adr/0002-database-postgresql-self-hosted.md) |
| Hono RPC types, zod-openapi, batch route shape | [ADR-0005](../../docs/architecture/adr/0005-api-hono-rpc-openapi.md) |
| RN CLI build, op-sqlite or SDK adapter problems, web adapter | [ADR-0007](../../docs/architecture/adr/0007-clients-and-sdk.md) |
| Monorepo layout or boundary rules awkward | [ADR-0003](../../docs/architecture/adr/0003-modular-monolith-turborepo.md) |
| Outbox write in the transaction, or relay design | [ADR-0010](../../docs/architecture/adr/0010-jobs-outbox-email.md) |
| Memory or services do not fit on one VPS | [ADR-0011](../../docs/architecture/adr/0011-hosting-and-operations.md) (Amendment 1) |

## Items to resolve ("verify in spike")

Answer each in `RESULT.md`:
1. Which PowerSync Service version and Postgres 17 combination worked, and what config was needed (publication, slot, `wal_level`).
2. Whether the PowerSync RN SDK works with the New Architecture and which SQLite adapter (op-sqlite, with or without SQLCipher) was used.
3. How the sync-rule bucket parameter reads `org_id` from the JWT, and how the rule is tested in an automated way.
4. Better Auth: which plugin gave orgs and memberships, how the PowerSync JWT is minted, and how long it lives.
5. How `synced` is detected (row present in the local replica) and how long it takes after reconnect.
6. Whether `SET LOCAL` works with the pool used (and note it for PgBouncer transaction mode later).
7. How the SDK web adapter (wa-sqlite) behaved, if used.
8. Memory use of Postgres + PowerSync + emulator on 16 GB.

## `RESULT.md` template

Copy this into `spikes/walking-skeleton/RESULT.md` and fill it in.

```markdown
# RESULT: Walking skeleton

- **Date:**
- **Time spent:** (hours)
- **Overall:** PASS | PARTIAL | FAIL
- **Done by:**

## Versions

| Package / tool | Version |
|---|---|
| Node / pnpm / Turborepo | |
| PostgreSQL | |
| PowerSync Service / client SDKs | |
| Hono / zod-openapi | |
| Better Auth | |
| Drizzle | |
| React Native / Hermes / New Architecture | |
| SQLite adapter (op-sqlite etc.) | |
| React / Vite | |
| Docker Desktop | |
| Android Studio / emulator image | |
| Real phone (model, Android version) | |

## Criteria

| ID | Pass / fail | Emulator | Real phone | Evidence (log, screenshot, note) |
|---|---|---|---|---|
| W-1 | | | | |
| W-2 | | | | |
| W-3 | | | | |
| W-4 | | | | |
| W-5 | | | | |
| W-6 | | | | |
| W-7 | | | | |
| W-8 | | | | |
| W-9 | | | | |
| W-10 | | | | |
| W-11 | | | | |
| W-12 | | | | |

## "Verify in spike" answers

| # | Question | Answer |
|---|---|---|
| 1 | PowerSync + Postgres 17 setup | |
| 2 | RN SDK on New Architecture; SQLite adapter | |
| 3 | Sync-rule parameter from JWT; automated test | |
| 4 | Better Auth orgs and PowerSync JWT | |
| 5 | How "Synced" is detected; delay | |
| 6 | `SET LOCAL` with the pool | |
| 7 | Web adapter | |
| 8 | Memory use on 16 GB | |

## Two-org leak test

- What was checked (API read, API write, sync, local SQLite file, wrong-key JWT, expired JWT):
- Result:
- Broken-rule check (test failed when the rule was broken): yes | no

## Problems found and workarounds

(For each: symptom, cause if known, workaround, time it took.)

## Recommendation

- 2026-11-20 checkpoint (walking-skeleton half): met | not met
- ADRs to revisit (0002 / 0003 / 0004 / 0005 / 0006 / 0007 / 0010 / 0011), with the reason:
- Changes needed to the commands-and-sync spec or the standards:
- Follow-up spikes:

## Cleanup

- [ ] Spike code is not copied into `apps/` or `packages/`
- [ ] `node_modules`, build outputs, `.env` files and keys are not committed
- [ ] Containers stopped (`docker compose down`)
```
