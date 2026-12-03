# RESULT: Walking skeleton

- **Date:** 2026-12-02 to 2026-12-03
- **Time spent:** not measured. Agent run time was under an hour for desktop, web and the first emulator run, and much longer for the second emulator run because the Mac was swapping.
- **Overall:** PARTIAL. W-1 to W-10 pass on desktop, web and an Android emulator; the real-phone step has not run yet, and the brief needs it for PASS. No blocking criterion failed and no readable leak was found. One finding needs a fix before launch: org A's deleted data stays as dead bytes in the SQLite WAL file after sign-out on the same install (problem 7).
- **Done by:** Claude Code agents. The main session re-ran the suite from clean databases on 2026-12-02 (**80 of 80 pass**, typecheck passes) and read the device evidence. The final agent run reports 80 passed and 1 skipped (a device-only test that needs a seeded device unit).
- **Emulator:** the founder chose the AVD Pixel_9_Pro (Android 17, API 37) for the device run. It also holds an employer app, which was not opened or read; logs were read only from the spike app's process.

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
| Android build / emulator | Gradle 9.4.1, compileSdk 37 / Pixel_9_Pro_XL, Android 16 (API 36) for steps 14 to 17; Pixel_9_Pro, Android 17 (API 37) for steps 18 to 20; both arm64 |
| Real phone | none used |

## Criteria

| ID | Pass / fail | Emulator | Real phone | Evidence |
|---|---|---|---|---|
| W-1 | Pass | n/a | n/a | Boundary tests catch planted violations [re-run]; build 7/7 [agent], typecheck 7/7 (cached) [re-run] |
| W-2 | Pass (sim ok) | n/a | n/a | RLS tests [re-run]; loosened policy made 8 tests fail [agent] |
| W-3 | Pass (sim ok) | n/a | n/a | Failure injected after each step leaves nothing behind [re-run] |
| W-4 | Pass (sim ok) | n/a | n/a | Replay, different payload and parallel tests [re-run]. Removing the lock failed the parallel-batch test; the single-route parallel test passed without it, so only the batch test proves the lock [agent] |
| W-5 | Emulator pass | Pass (two AVDs) | Not tested | Server unreachable from the device before the offline add; label and row counts before and after reconnect; survives force-stop [checked] |
| W-6 | Emulator pass | Pass (twice) | Not tested | Offline proof, then "Not accepted: serial TAKEN-1 already exists" and "Synced"; batch 200; `command_log` holds rejected and ok; the rejection survives force-stop [agent; offline proof checked]. Desktop test [re-run] |
| W-7 | Emulator pass | Pass | Not tested | Same install after sign-out and clean install: 0 readable rows of org A; positive controls on A and B [checked]. Dead WAL bytes remain, see problem 7. API, desktop and web leak tests [re-run]; removing the org filter made the desktop test fail [agent]. The broken-rule step was not repeated on the device |
| W-8 | Emulator pass | Pass | Not tested | Wrong-key and expired tokens claiming org A leave the device not connected with an empty local database; a normal token then brings B's unit [agent]. Desktop tests [re-run] |
| W-9 | Pass | n/a | n/a | Web list through the SDK in headless Chrome [re-run]; a unit made on the emulator shows as Synced on web [agent] |
| W-10 | Emulator pass | Pass (two AVDs) | Not tested | App shows Hermes, Fabric and Bridgeless true [checked]. `TurboModules false` is shown; the agent's reason is that Bridgeless has no `__turboModuleProxy` |
| W-11 | Fail (non-blocking) | see item 8 | n/a | The first run kept about 43% free memory; the second run swapped heavily (about 4 GB) with Docker, the emulator and Gradle together [agent] |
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

- **Checked:** API read and write; sync with real desktop clients (every table, the raw SQLite file and WAL); web (local tables and raw OPFS bytes); Android emulator (database, WAL and SHM files pulled from the app, every table and raw bytes, same install after sign-out and a clean install while org A kept adding units); wrong-key, expired and no-claim tokens; client-supplied org parameters.
- **Result:** no readable leak. Each file scan has a positive control. On the same install, org A's ids and serials remain as dead bytes in the WAL after sign-out (problem 7); a clean install has none.
- **Broken-rule check:** yes on desktop, the test failed when the org filter was removed [agent]. A rule that also accepted `connection.parameter('org_id')` was caught only by the widening test, so both tests are needed. Not repeated on the device.
- **Not checked:** a real phone; more than one role (STD-TEST-13).

## Problems found and workarounds

1. `current_setting('app.org_id')::uuid` raises an error when the org is unset, so "zero rows" cannot hold. Fails closed either way. Used `nullif(current_setting('app.org_id', true), '')::uuid`.
2. Under FORCE RLS the PowerSync role copied 0 of 39 rows in its first snapshot, with no error, until it had its own SELECT policy. PowerSync still warns (PSYNC_S1145) to use `BYPASSRLS`, which our rules ban.
3. PowerSync does not upload local-only tables, so `command_queue` needs our own uploader.
4. `node:crypto` is not in React Native. The payload hash is now pure JS and matches in Node, Hermes and Chrome.
5. Zod would not bundle for the phone; the hash was split out of `contracts`.
6. The session cookie is in clear text in a second local table (`session_store`).
7. **Sign-out (tested on the emulator):**
   - With two unsent commands there is no warning and no confirmation; they are wiped and never reach the server. CMD-029 and CMD-050 require a warning, a count and a second confirmation.
   - After sign-out, 0 readable rows remain, but org A's ids, serials and the old session cookie stay as dead bytes in the about 0.9 MB WAL file, because it is never checkpointed or deleted. Fix in the real app: encrypt the database (ADR-0007's SQLCipher) and delete the database files, WAL included, at sign-out.
   - The session is never ended on the server, on web or mobile (from reading the code).
8. Denied commands are not written to the audit log (CMD-021).
9. Android 17 has a runtime permission, `ACCESS_LOCAL_NETWORK`. When it is denied, sign-in to a LAN address hangs with no message. The spike granted it with `pm grant`. Real Android 17 users on a LAN server will see the prompt.
10. `avdmanager` is not installed, so no clean emulator could be made. Both existing AVDs hold an employer app; the founder chose Pixel_9_Pro.

## Recommendation

- **2026-11-20 checkpoint (walking-skeleton half):** not met. The date has passed, so cto-review §8.6 says to re-plan for mid-January.
- **ADRs to revisit:** 0004 (uploader is ours; Sync Streams replace sync rules; the replication SELECT policy) and 0007 (SQLCipher build untested). No change of approach is indicated so far.
- **Changes decided (founder, 2026-12-03: yes to all):**
  - `postgres-and-migrations.md` section 1.1 item 4: the `nullif` policy form. Now in the standard.
  - STD-DB-02: closed list of Better Auth tables without `org_id`. Now in `docs/standards/postgres-and-migrations.md`.
  - CMD-008: rule rejection stored in `command_log` in a second transaction. Now in `docs/specs/commands-and-sync/spec.md` (test CMT-008).
  - CMD-018: 401 refreshes once and is not a rejection. Now in the same spec (test CMT-018).
  - Session on the device: new CMD-055 (OS secure storage, never the local database; test CMT-055).
  - ADR-0004: own uploader, Sync Streams, replication SELECT policy, PSYNC_S1145 accepted. Now "Amendment 2026-12-03" in `docs/architecture/adr/0004-sync-powersync-and-write-paths.md`.
  - ADR-0012 is background only. Now shown so in the commands-and-sync header and CMD-033.
  - Sign-out: CMD-029, CMD-050, new CMD-056, app-shell SHL-032 and SHL-S11 (tests CMT-029, CMT-050, CMT-056).
- **Must build, already specified:** the sign-out warning (CMD-029, CMD-050) and the denied-command audit (CMD-021). Still to check against the specs: ending the session on the server at sign-out, and deleting the WAL with the database.
- **Follow-up:** the real-phone step; SQLCipher; PgBouncer; key rotation.

## Remaining to reach a verdict

1. The README's "Real Android phone step" on a personal Android phone. Not run yet; the agent's instructions are:
   - In `app/docker-compose.yml`, change PowerSync's port to `"55080:8080"`. This opens it to the local network, so use a trusted Wi-Fi and change it back afterwards. Postgres stays on 127.0.0.1.
   - `pnpm db:up && pnpm sync:up`
   - `PORT=18788 HOST=0.0.0.0 TRUSTED_ORIGINS=http://<MAC_LAN_IP>:18788 pnpm tsx apps/api/src/server.ts`, then `pnpm tsx scripts/seed-mobile.ts` once.
   - Set `HOST` in `apps/mobile/src/config.ts` to the Mac's LAN IP, then `cd apps/mobile/android && ./gradlew installDebug`.
   - Do not use `adb reverse`: it can keep the server reachable in airplane mode and fake the offline test.
   - Run `pnpm tsx scripts/seed-mobile.ts` again first; the last reset removed the seed data. On Android 17, allow the local network permission when asked.

## Cleanup

- [x] Spike code is not copied into `apps/` or `packages/` (neither folder exists at the repo root)
- [x] `node_modules`, build outputs, `.env` files and keys are not committed (`app/` is gitignored)
- [x] Containers stopped (`docker compose down`, volume kept for the device run)
