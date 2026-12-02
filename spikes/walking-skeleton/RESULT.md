# RESULT: Walking skeleton

- **Date:** 2026-12-02
- **Time spent:** about 45 minutes of agent run time, plus review. Not a measure of human effort.
- **Overall:** NOT YET DECIDED (device evidence incomplete). W-6, W-7 and W-8 have not run on any device, and nothing has run on a real phone. The brief allows PARTIAL only when the emulator passes, so it is not PARTIAL yet. No blocking criterion has failed and no leak was found.
- **Done by:** Claude Code agents. The main session re-ran the suite from clean databases on 2026-12-02: **80 of 80 tests pass**, typecheck passes.

How to read the evidence: **[re-run]** = the main session ran it again. **[checked]** = the main session read the evidence files. **[agent]** = reported by the agent that did it, not repeated. The code and evidence files are in `app/`, which is gitignored, so they exist only on the Mac that ran this.

## Versions

| Package / tool | Version |
|---|---|
| Node / pnpm / Turborepo | 24.15.0 / 12.11.2 / 2.11.13 |
| PostgreSQL | 17.12 (`wal_level=logical`) |
| PowerSync Service / client SDKs | 1.29.1 / node 1.3.1, react-native 2.4.1, web 2.7.0, common 2.5.0 |
| Hono / zod-openapi | 4.13.23 / 1.6.3 (zod 4.6.7) |
| Better Auth | 1.7.29 (`organization` and `jwt` plugins) |
| Drizzle | 0.45.4 |
| React Native / Hermes / New Architecture | 0.88.1 / on / on (Fabric and Bridgeless true at runtime) |
| SQLite adapter | op-sqlite 18.2.5 without SQLCipher (RN); better-sqlite3 13.2.0 (Node); wa-sqlite 2.0.10 (web) |
| React / Vite | 19.3.1 web, 19.3.0 mobile / 8.4.0 |
| Docker | server 29.9.2, about 3 GB |
| Android build / emulator | Gradle 9.4.1, compileSdk 37 / Pixel_9_Pro_XL, Android 16 (API 36), arm64 |
| Real phone | none used |

## Criteria

| ID | Pass / fail | Emulator | Real phone | Evidence |
|---|---|---|---|---|
| W-1 | Pass | n/a | n/a | Boundary tests catch planted violations [re-run]; build 7/7 [agent], typecheck 7/7 (cached) [re-run] |
| W-2 | Pass (sim ok) | n/a | n/a | RLS tests [re-run]; loosened policy made 8 tests fail [agent] |
| W-3 | Pass (sim ok) | n/a | n/a | Failure injected after each step leaves nothing behind [re-run] |
| W-4 | Pass (sim ok) | n/a | n/a | Replay, different payload and parallel tests [re-run]. Removing the lock failed the parallel-batch test; the single-route parallel test passed without it, so only the batch test proves the lock [agent] |
| W-5 | Not yet | Pass | Not tested | Server unreachable from the device before the offline add; label and row counts before and after reconnect [checked] |
| W-6 | Not yet | Not tested | Not tested | Desktop client: rejected first, synced second, batch 200 [re-run] |
| W-7 | Not yet | Not tested | Not tested | API cross-org and desktop sync leak tests [re-run]; web leak test [re-run, checked]; removing the org filter made the leak test fail [agent] |
| W-8 | Not yet | Not tested | Not tested | Desktop: wrong-key and expired tokens get 401 and no data [re-run] |
| W-9 | Pass, one gap | n/a | n/a | Web list through the SDK in headless Chrome [re-run]. The row came from the Node SDK client standing in for mobile; a row made on mobile has not been shown on web |
| W-10 | Not yet | Pass | Not tested | App shows Hermes, Fabric and Bridgeless true [checked]. `TurboModules false` is shown; the agent's reason is that Bridgeless has no `__turboModuleProxy` |
| W-11 | Recorded | see item 8 | n/a | No swapping measurement was taken; free memory stayed around 43% [agent] |
| W-12 | Recorded | 2.58 s and 3.27 s | Not tested | Timing logs [checked]. Emulator, not Wi-Fi |

## "Verify in spike" answers

| # | Question | Answer |
|---|---|---|
| 1 | PowerSync + Postgres 17 setup | Service 1.29.1 with Postgres 17. Bucket storage in a separate Postgres database and role, no MongoDB. Publication on `inventory.asset_unit`; the service makes the slot |
| 2 | RN SDK on New Architecture; SQLite adapter | Works with op-sqlite 18.2.5. 19.x is outside the SDK's peer range. SQLCipher not tested |
| 3 | Sync-rule parameter from JWT; automated test | Sync Streams edition 3: `WHERE org_id = auth.parameter('org_id')`. Real-client tests: leak, widening, wrong key, expired, missing claim |
| 4 | Better Auth orgs and PowerSync JWT | `organization()` for orgs, `jwt()` for ES256 and JWKS; `definePayload` adds `org_id`; lives 300 s. `generateId: "uuid"` is needed |
| 5 | How "Synced" is detected; delay | Command accepted and the unit's id is in the local replica. 64 ms online and 2.6 to 3.3 s after reconnect on the emulator |
| 6 | `SET LOCAL` with the pool | `set_config(..., true)` per transaction works with `pg` Pool. PgBouncer not tested |
| 7 | Web adapter | `@powersync/web` with OPFS storage; survives a reload with the network blocked |
| 8 | Memory use on 16 GB | Test peak: Postgres 88 MiB, PowerSync 293 MiB. Emulator about 0.94 GB RSS, app 118 MB PSS |

## Two-org leak test

- **Checked:** API read and write; sync with real desktop clients (every table, the raw SQLite file and WAL); web (local tables and raw OPFS bytes); wrong-key, expired and no-claim tokens; client-supplied org parameters.
- **Result:** no leak. Each file scan has a positive control.
- **Broken-rule check:** yes, the test failed when the org filter was removed [agent]. A rule that also accepted `connection.parameter('org_id')` was caught only by the widening test, so both tests are needed.
- **Not checked:** any Android device or emulator; more than one role (STD-TEST-13).

## Problems found and workarounds

1. `current_setting('app.org_id')::uuid` raises an error when the org is unset, so "zero rows" cannot hold. Fails closed either way. Used `nullif(current_setting('app.org_id', true), '')::uuid`.
2. Under FORCE RLS the PowerSync role copied 0 of 39 rows in its first snapshot, with no error, until it had its own SELECT policy. PowerSync still warns (PSYNC_S1145) to use `BYPASSRLS`, which our rules ban.
3. PowerSync does not upload local-only tables, so `command_queue` needs our own uploader.
4. `node:crypto` is not in React Native. The payload hash is now pure JS and matches in Node, Hermes and Chrome.
5. Zod would not bundle for the phone; the hash was split out of `contracts`.
6. The session cookie is in clear text in a second local table (`session_store`).
7. Sign-out clears the local database without a warning (from reading the code; not tested) and never ends the session on the server, on web or mobile.
8. Denied commands are not written to the audit log (CMD-021).
9. `avdmanager` is missing and an existing emulator has an employer app, so the device half of steps 18 to 20 did not run.

## Recommendation

- **2026-11-20 checkpoint (walking-skeleton half):** not met. The date has passed, so cto-review §8.6 says to re-plan for mid-January.
- **ADRs to revisit:** 0004 (uploader is ours; Sync Streams replace sync rules; the replication SELECT policy) and 0007 (SQLCipher build untested). No change of approach is indicated so far.
- **Changes to decide (founder; nothing edited yet):**
  - `postgres-and-migrations.md` line 22: the `nullif` policy form.
  - STD-DB-02: how Better Auth's tables, which have no `org_id`, are allowed.
  - CMD-008: a rule rejection is stored in `command_log` in a second transaction, so a replay is stable.
  - CMD-018: 401 retries after a token refresh instead of counting as a rejection.
  - CMD-002: where the session is kept on the device.
- **Must build, already specified:** the sign-out warning (CMD-029, CMD-050) and the denied-command audit (CMD-021). Ending the session on the server at sign-out must be checked against the specs.
- **Follow-up:** device half of steps 18 to 20, then the real-phone step; a mobile-made row on web; SQLCipher; PgBouncer; key rotation.

## Remaining to reach a verdict

1. A clean emulator (`Gearlivo_Spike`) or a personal Android phone; then steps 18 to 20 on it.
2. The README's "Real Android phone step". Not run yet; the agent's instructions are:
   - In `app/docker-compose.yml`, change PowerSync's port to `"55080:8080"`. This opens it to the local network, so use a trusted Wi-Fi and change it back afterwards. Postgres stays on 127.0.0.1.
   - `pnpm db:up && pnpm sync:up`
   - `PORT=18788 HOST=0.0.0.0 TRUSTED_ORIGINS=http://<MAC_LAN_IP>:18788 pnpm tsx apps/api/src/server.ts`, then `pnpm tsx scripts/seed-mobile.ts` once.
   - Set `HOST` in `apps/mobile/src/config.ts` to the Mac's LAN IP, then `cd apps/mobile/android && ./gradlew installDebug`.
   - Do not use `adb reverse`: it can keep the server reachable in airplane mode and fake the offline test.

## Cleanup

- [x] Spike code is not copied into `apps/` or `packages/` (neither folder exists at the repo root)
- [x] `node_modules`, build outputs, `.env` files and keys are not committed (`app/` is gitignored)
- [x] Containers stopped (`docker compose down`, volume kept for the device run)
