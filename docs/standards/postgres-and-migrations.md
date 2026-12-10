# Standard: PostgreSQL and migrations

- **Status:** Draft (founder review)
- **Date:** 2026-10-29
- **Applies to:** `packages/db` (Drizzle schema and raw SQL migrations), DB access from `apps/api` and `apps/worker`
- **Source research:** [`../research/code-standards.md`](../research/code-standards.md) (HB-7..HB-11, X-4, X-5, §5)
- **Related:** [README](README.md) · [hono-backend](hono-backend.md) · [testing](testing.md) · [security](security.md) · [shared-conventions](shared-conventions.md)

Levels: **MUST** is a blocker, **SHOULD** needs a reason to skip, **AVOID** needs a reason to do. `(default, pending STD-OQ-nn)` means the research default applies until the founder answers. **[unverified]** means the research did not confirm it in an opened source.

Restates ADR-0002 (Accepted) and ADR-0006 (Accepted); the invariants table is in `docs/architecture/ARCHITECTURE.md` §5. ADR-0001 (reservation exclusion constraint) is **Proposed**, not Accepted.

## 1. Rules

### 1.1 Tenant isolation (the RLS checklist)

Every new tenant table does all of this **in one migration**:

1. `org_id` column, `NOT NULL`, first column, typed as the branded org id in code.
2. `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`.
3. `ALTER TABLE ... FORCE ROW LEVEL SECURITY`.
4. `CREATE POLICY` with both `USING` and `WITH CHECK` on `org_id = nullif(current_setting('app.org_id', true), '')::uuid`. The bare `current_setting('app.org_id')::uuid` raises an error when the setting is unset; this form fails closed with zero rows (walking-skeleton spike, founder 2026-12-03).
5. Grants to `app_user` (and nothing to `PUBLIC`).
6. Access from code only through `withOrgTx` (`SET LOCAL`).

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-DB-01 | MUST | Tables use `snake_case`, plural names, one Postgres schema per module (`rental`, `finance`, ...), and `org_id` as the first column. | ARCHITECTURE §4; X-1. | review, migration lint |
| STD-DB-02 | MUST | Every tenant table has `org_id`, `ENABLE` and `FORCE ROW LEVEL SECURITY`, and a `CREATE POLICY`, all in the same migration. **Exception (ADR-0019, accepted 2026-12-01):** a table on the closed P2 list of platform tables in ADR-0019 §3 may have no `org_id`; it still has `ENABLE` + `FORCE ROW LEVEL SECURITY` and explicit policies (a missing policy denies), is read only by `platform_ops`, is audited, and is in the registry `packages/db/src/platform-tables.ts`. **Exception 2 (founder, 2026-12-03, walking-skeleton spike):** the closed list of Better Auth tables may have no `org_id`: `user`, `session`, `account`, `verification`, `jwks` only (amended 2026-12-10, founder: the organization-plugin tables `organization`, `member`, `invitation` are dropped, because orgs, members and invites live in our own org-scoped tables, ADR-0006; names confirmed against Better Auth 1.7.29 at build; the list is closed, a new table needs an amendment). They are read and written only by the auth layer, never exposed through sync rules or business queries, and are in the registry `packages/db/src/auth-tables.ts`. The policy gates auth-layer access on the `app.auth_layer` setting. Same closed-list style as ADR-0019. | Without a policy RLS is default-deny; without FORCE the owner bypasses it. | migration lint script, catalog test on `pg_class`/`pg_policies` |
| STD-DB-03 | MUST | Write `USING` and `WITH CHECK` explicitly, even when equal. Policies avoid subqueries on other tables and non-leakproof functions. | A USING-only policy silently reuses it; subqueries can race in READ COMMITTED. | review, RLS test |
| STD-DB-04 | MUST | Unique keys that a tenant can probe include `org_id`. | FK and unique checks bypass RLS and can reveal that another tenant's row exists. | review, migration lint |
| STD-DB-05 | MUST | Tenant context is set with `SET LOCAL app.org_id` and `app.user_id` (or `set_config(..., true)` **[unverified]**) inside a transaction, via `withOrgTx`. Plain `SET` is banned. | `SET LOCAL` ends with the transaction, so it is safe with PgBouncer transaction mode. | lint, test (setting empty after commit on a reused connection) |
| STD-DB-06 | MUST | RLS covers tenant isolation only. Role logic stays in `can()`. | ADR-0006. | review |

### 1.2 Roles and connections

| Role | Rules |
|---|---|
| `migrator` | Owns all tables; runs DDL; used by CI migrations only. |
| `app_user` | DML under RLS. Must not own tables, must not have `BYPASSRLS`. No `UPDATE`/`DELETE` on append-only tables. Used by api and worker. |
| `powersync_repl` | `REPLICATION` and `SELECT` on published tables. |
| `backup` | Backup only. |

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-DB-10 | MUST | The app connects as `app_user` only, and the admin API instance (`API_MODE=admin`) connects as `platform_ops` (ADR-0019, accepted 2026-12-01). No superuser or `BYPASSRLS` role in app config; `platform_ops` has no `BYPASSRLS`, owns nothing and has no grant on any tenant schema. | Superusers and BYPASSRLS always skip RLS. | catalog test, CI config check |
| STD-DB-11 | MUST | `apps/api` connects through PgBouncer (transaction mode). `apps/worker` and pg-boss use a direct connection. | pg-boss needs `LISTEN/NOTIFY` and session locks. | config test, review |
| STD-DB-12 | SHOULD | Raw SQL files hold constraints, RLS, grants and publications; Drizzle holds the table shapes (ADR-0002). | Make security-critical DDL explicit and reviewable. | review |

### 1.3 Invariants in the database

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-DB-20 | MUST | Money and custody tables (`finance.ledger_entry`, `custody.movement`, transition tables, `audit_log`) are append-only: `app_user` gets `INSERT` and `SELECT` only; `UPDATE`/`DELETE` are revoked. A trigger may back this up. | PRD §5.1 #3, #9; a convention is not enough. | catalog test on `information_schema.role_table_grants`; test that `UPDATE` fails as `app_user` |
| STD-DB-21 | MUST | Corrections are new reversal rows, never updates. A reversal links to the original and cannot be applied twice (`ALREADY_REVERSED`). | Money is never silently rewritten. | test, review |
| STD-DB-22 | MUST | Money columns are `bigint` paise with a `CHECK`. No `numeric` or float. `(default, pending STD-OQ-03)` | X-4; ARCHITECTURE §5.1. | migration lint, property test |
| STD-DB-23 | MUST | Instants are `timestamptz` (UTC). Calendar dates (rental start/end) are `date`. Day boundaries use the org IANA timezone in `packages/domain`, never `now()` in SQL for business dates. | ADR-0016; ADR-0001 range semantics. | review, TZ tests |
| STD-DB-24 | MUST | `platform.command_log` has `PRIMARY KEY (org_id, command_id)` and stores `payload_hash`, result, and `actor_id` (for Point to confirm 1). | Idempotency is a DB guarantee (CMD-010..012). | test (parallel same id commits once) |
| STD-DB-25 | MUST | No double booking uses an `EXCLUDE USING gist (asset_unit_id WITH =, period WITH &&) WHERE (status IN ('held','active'))` constraint on `rental.reservation` with `btree_gist`, `daterange` with `[)` bounds. **ADR-0001 is Proposed**; this rule is a placeholder until it is Accepted and the author's review question is answered. `23P01` maps to `RESERVATION_CONFLICT`. | App-level check-then-insert races at READ COMMITTED. | concurrency test (two parallel reserves; back-to-back rentals; extension into the next range) |
| STD-DB-26 | MUST | State transitions are validated in the DB (transition table plus trigger or check function) against the domain state machine. | AST-03, ACT-02. | test |

### 1.4 Migrations

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-DB-30 | MUST | Migrations are forward-only. A rollback is a new forward migration; disaster recovery is restore from pgBackRest. `(default, pending STD-OQ-08)` | Down migrations are rarely tested and can destroy data. | review, CI (no `down` files) |
| STD-DB-31 | MUST | Every migration starts with a header `-- phase: expand\|migrate\|contract` and names the requirement or ADR. | Each step stays releasable. | migration lint |
| STD-DB-32 | MUST | Breaking changes use expand / migrate / contract: add the new shape beside the old, move writers and readers, remove the old only when unused. | Fowler ParallelChange. | review, migration lint |
| STD-DB-33 | MUST | A `contract` migration waits until the minimum supported mobile app version no longer reads or writes the old shape. Old builds live for weeks (no OTA, ADR-0007), and `schema_version` accepts current and previous only (CMD-024). Record the minimum version in the migration header. `(default, pending STD-OQ-08)` | Offline queues and old sync rules still use the old columns. | review, migration lint (header field) |
| STD-DB-34 | MUST | `CREATE INDEX` on a non-empty table uses `CONCURRENTLY`, in its own migration outside a transaction block. A failed run can leave an `INVALID` index; check `pg_index.indisvalid` after deploy. | Plain `CREATE INDEX` blocks writes. | migration lint, post-deploy check |
| STD-DB-35 | MUST | DDL that takes `ACCESS EXCLUSIVE` runs with a short `lock_timeout` and is retried. **[unverified]** (common practice, not on the opened page). | A queued lock request stalls every query behind it. | migration lint, review |
| STD-DB-36 | AVOID | `DROP COLUMN`, `RENAME`, and `SET NOT NULL` without a backfill note, outside a `contract` migration. | Breaks old clients and running replicas. | migration lint |
| STD-DB-37 | MUST | PowerSync publications and sync rules change in the same PR as the schema change, with a matching leak test (AGENTS.md). | Sync rules are security code. | CODEOWNERS, CI `sync-leak` |
| STD-DB-38 | SHOULD | Migrations run as `migrator` in CI before the rolling API deploy; a restore drill covers the rollback story monthly (ADR-0002). | Rollback is restore, so it must be rehearsed. | CI, ops |

## 2. Scripts that enforce this (stay as specs until code exists)

| Script | Checks |
|---|---|
| `scripts/check-migrations.ts` | Phase header; tenant table has `org_id` + ENABLE + FORCE + POLICY; no forbidden DDL; `CONCURRENTLY` on indexes |
| `scripts/check-rls-catalog.ts` | Every tenant table has forced RLS and a policy; `app_user` has no `BYPASSRLS`; append-only grants |
| post-deploy | No `INVALID` indexes |

Per STD-OQ-10 (default): each script is written as a task in the first approved spec that needs it.

## 3. Review checklist for migration PRs

- Phase header present; contract step waits for the mobile version window.
- New table: all six items in section 1.1.
- Index is concurrent; lock-heavy DDL has `lock_timeout`.
- Money and custody tables: grants are insert/select only.
- Sync rules and leak test updated if the table is replicated.
- No rollback script; the forward fix is described in the PR.
