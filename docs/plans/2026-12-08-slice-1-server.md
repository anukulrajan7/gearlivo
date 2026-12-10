# Plan: first build slice, server side (Approved specs only)

- **Date:** 2026-12-08
- **Status:** Working plan. Written by a planning agent (opus) and saved by the main session. It is not a spec: requirement text lives in the specs.
- **Specs in scope (Approved):** [commands-and-sync](../specs/commands-and-sync/spec.md), [workspace-and-team](../specs/workspace-and-team/spec.md), [asset-catalog](../specs/asset-catalog/spec.md).
- **Out of scope:** every UI screen and `packages/sdk`. Their consumers are the apps, and app-shell and design-system are Draft. Anything that needs ADR-0001 (reservations) or a Draft spec is also out.
- **Spike rule:** lessons from [walking-skeleton RESULT](../../spikes/walking-skeleton/RESULT.md) are designed in. Spike code is re-implemented, never copied.

## 1. Requirement IDs

### commands-and-sync
- **In:**
  - CMD-001 (server side, pure-JS hash), 003, 004, 008–012
  - CMD-013 (schema only: the payload column is nullable)
  - CMD-017, 021
  - CMD-023 (generic expiry check, proved with a test-only fixture command)
  - CMD-024–027
  - CMD-028 (server and token side)
  - CMD-031, 032
  - CMD-051 (registry part)
  - CMD-056 (server half)
- **Deferred:**
  - 002, 005–007, 014–016, 018–020, 029, 030, 033–050, 052–055: SDK and UI.
  - 020, 042, 046: also cut by cto-review §8.6 cut 3.
  - 022, 053: they need the rental-golden-path discrepancy table.
  - The CMD-013 retention job: owned by LGL-021.
  - The webhook half of 051.

### workspace-and-team
- **In:**
  - WSP-001–007, 009–016, 019, 021, 023–025, 028–032, 038–041, 043, 057, 059, 064, 065
  - WSP-020 and 022: working hours only
  - WSP-026: `profile.update`
  - WSP-045, 046: behind a limits port whose default adapter has no limit
  - WSP-047: checkbox check and 428 only
  - WSP-053, 055: pure predicate only
  - WSP-058: stores the choice
- **Deferred:**
  - Holidays in 020/022: launch-scope §7.1.
  - 008, 027: v1.x (H-31).
  - 017 display, 018: they need Draft specs.
  - 033–037, 042, 056, 061–063: UI.
  - 044, 048–052, 060: LGL, which is Draft.

### asset-catalog
- **In:**
  - CAT-001–006 (004 is storage only), 008–010, 012–015, 017, 018, 024, 026, 027, 037, 039–041, 043, 051
  - CAT-020: without the 021 reservation check
  - CAT-025: transition enforcement only
- **Blocked:** CAT-007, 011, 022, 023 (see §4).
- **Deferred:**
  - 016: evidence-video-ai.
  - 019, 021: reservations, which need ADR-0001.
  - 028–030, 032–036, 038, 042, 044–046, 049, 052: replica selectors and UI.
  - 047: vendors.
  - 050: MKT; queue #104 is open.
  - 031, 048, 053: v1.x.

## 2. Rules for every task

- **Migrations:**
  - A phase header and the requirement IDs (STD-DB-31).
  - Tenant policy `org_id = nullif(current_setting('app.org_id', true), '')::uuid`, in both USING and WITH CHECK (RESULT problem 1).
  - ENABLE + FORCE RLS.
  - Every published table gets a `powersync_repl` SELECT policy in the same migration (problem 2).
- **Migration number blocks:** `01xx` platform, `02xx` identity, `03xx` catalog. Parallel lanes never share a file.
- **Tests:**
  - Testcontainers Postgres 17, running as `app_user`.
  - Named `"<ID>: …"`.
  - Written first and seen to fail.
- **Handler order:** CMD-008. See founder point 2 for the conflict with the order in AGENTS.md.
- **Docs:** every package has a "How it works" README (H-30).

## 3. Tasks

### T0: shared scaffold (one agent, runs first)

- **Files:**
  - `pnpm-workspace.yaml` and `turbo.json`.
  - `packages/config`.
  - Skeletons for `packages/{domain,contracts,db}`: `Result`, `Clock`, `IdGenerator`, `RandomSource`, and stub signatures for `can()` and the hash.
  - `packages/db`: migration runner; migration `0001` with the roles `migrator`, `app_user`, `powersync_repl` and the schemas `identity`, `catalog`, `platform`.
  - `apps/api`: `createApp`, `env.ts`, and an `onError` that returns problem+json.
  - `infra/docker-compose.yml`: PG17 with `wal_level=logical`, Valkey, PowerSync 1.29.1.
  - Test harness with a two-org fixture.
  - ESLint boundaries and dependency-cruiser.
  - Migration lint: header, RLS checklist, the nullif form.
- **Versions:** the RESULT.md table (Node 24.15, pnpm 12.11, Turbo 2.11, Hono 4.13, zod 4.6, Better Auth 1.7.29, Drizzle 0.45).
- **Tests first:**
  - Boundary tests with planted violations.
  - Catalog test: every table has FORCE RLS and a policy.
  - STD-DB-05: the setting is empty after commit on a reused connection.
  - CMT-004: registry exhaustiveness, at type level.
- **Done when:** `turbo build typecheck lint test` is green.

### Wave 1 (parallel, after T0)

| Lane | Task | Files | Tests |
|---|---|---|---|
| 1 | **T1 command pipeline** | `packages/db/migrations/01xx` (`platform.command_log` PK `(org_id, command_id)`, `outbox`, append-only `audit_log`); `packages/contracts/{envelope,errors,registry}`; `apps/api/src/pipeline/*` (`defineCommand`, `withOrgTx`, idempotency with `pg_advisory_xact_lock`, `POST /v1/commands/batch`, Valkey rate limit, pino) | CMT-001, 003, 008–012, 017, 021, 023–026, 031, 032; STD-TEST-11, 12 |
| 2 | **T2 pure domain** | `packages/domain` only: Appendix A matrix + `can()`, WSP-040 gate table, CAT-018 transitions, NFKC serials, Crockford `public_code` (injected CSPRNG), `GL-` IDs, spec-attribute validators, solo-owner predicate, canonical JSON + pure-JS SHA-256 | WST-020, 042, 080; CTT-003, 009, 011, 016, 019, 027; fast-check hash = `node:crypto` |
| 3 | **T3 authentication** | `apps/api/src/modules/identity/auth/*`; `migrations/02xx` (Better Auth tables) | WST-001–005; CMT-056 server half; WSP-029 inactivity; JWT wrong key / expired / missing claim |

Lane 1 design rules:
- A rule rejection rolls back, then is written to `command_log` in a second transaction.
- A denied `can()` writes `audit_log` in its own transaction (problem 8).
- A failed auth answers 401 for the whole batch and is never stored as a rejection.

Lane 3 setup:
- Better Auth: email OTP and magic link; `jwt()` with ES256, JWKS, a 300 s lifetime and `org_id` + `role` claims; `generateId: "uuid"`.
- Valkey session cache.
- An `EmailPort` with a capture adapter.

### Wave 2 (after Wave 1 is merged)

| Lane | Task | Notes |
|---|---|---|
| 3 | **T4 workspace commands** | `org.create`, the seven `member.*`, `org.settings.update`, `approvalPolicy.update`, `profile.update`, `session.revoke`, the lifecycle transition function. Our own RLS tables, not the Better Auth org plugin (founder point 4). Invite acceptance needs a narrow SECURITY DEFINER function, which needs founder review. Tests: WST-006, 007, 009–017, 021, 024, 026, 029, 031–033, 040, 041, 043, 048–050, 064, 066, 069, 079 |
| 2 | **T5 catalog commands** | `model`, `asset_unit` (H-6 state check, `row_version`, partial-unique serial and tag keys, global-unique `public_code`, per-org business-ID counter), `asset_financial`, append-only `asset_event`, transition trigger. Commands: `model.create`, `model.update`, `asset.update`, `asset.retire`, `asset.markFound`, `label.generate`. Tests: CTT-001, 002, 004, 006, 008, 010, 013, 014, 018, 021, 040–042, 044, 056 |
| 1 | **T6 sync streams + leak tests** | Sync Streams edition 3 in `packages/db/sync/*`; real `@powersync/node` clients in `tests/sync-leak/*`. Scopes: owner and operations see all of the catalog; warehouse sees assets but not `asset_financial`; technician sees nothing yet (fails closed). Tests: CMT-027, 028; CTT-038; WST-014, 046 sync halves; widening, wrong-key, expired and no-claim tokens; raw SQLite and WAL scans with a positive control |

**`packages/sdk` waits for app-shell.** When it is built, it must include:
- its own uploader (problem 3)
- the credential in OS secure storage (problem 6)
- a `signOut()` that warns, counts unsynced commands, asks for a second confirmation and deletes the database together with its WAL (problem 7)
- opens the local database with `PRAGMA secure_delete=ON` so data that leaves the sync scope (role downgrade, removal, sign-out) is overwritten in freed pages, not just deleted (founder decision 2026-12-10; proved by the WSP-036 downgrade leak test)

## 4. Blockers

- **`asset.create` and `asset.markLost`** (CAT-007, 011, 022, 023) needed the custody movement writer from rental-golden-path (GP-019), which is Draft. Writing a unit without a movement breaks PRD §5.1 #3. **Resolved 2026-12-10 (founder):** CAT-011 is amended so asset-catalog writes the first `system` movement itself. CAT-007, 011, 022 and 023 move into T5 scope. GP-019 later reuses the same movement table and writer.
- **WSP-047/048 acceptance records** belong to LGL (Draft). `org.create` can ship with only the checkbox check, but it cannot go public that way.

## 5. Founder points

1. **Review** of RLS, sync and idempotency code in each task (cto-review §8.6).
2. **Idempotency order (resolved 2026-12-10, founder).** CMD-008 runs the replay lookup before `can()`; AGENTS.md lists `can()` first. The plan follows CMD-008 and rejects a replay by a different actor. Also to confirm: STD-OQ-04 and 05 (batch always answers 2xx) and STD-OQ-01 (zod only in contracts). AGENTS.md and the standards now follow CMD-008; STD-OQ-04 is resolved.
3. **CMD-OQ-09:** offline sign-out ends the server session at inactivity expiry? This also needs WSP-OQ-03 (30 days mobile, 7 days web).
4. **ADR-0006 amendment (resolved 2026-12-10, founder, Accepted):** orgs, members and invites in our own RLS tables instead of the Better Auth organization plugin. Invite writes must share a transaction with the outbox and the audit log, and the team list must sync.
5. **Queue #108** (gate class for `org.create` and `member.resendInvite`) is open. #84, #102 and #103 still say "pending" although H-34 applied them. WSP-OQ-08 and 09 still read "Pending D-1/D-3".
6. **Warehouse scope.** cto-review cut 4 limits warehouse users to assigned assets, but Appendix A gives them `asset.read`. The plan builds to the Approved spec.
7. **Who owns the default stock location ("Main store")?** No spec owns the table.
8. **Credentials:** Resend, R2 and the VPS. Email goes to a capture adapter until the notifications spec is Approved.
9. **Risks:**
   - WSP-001 wants one email with both the code and the link, which may need a custom token in Better Auth 1.7.
   - The PgBouncer path is untested.
