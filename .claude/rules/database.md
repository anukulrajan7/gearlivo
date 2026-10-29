---
paths:
  - "packages/db/**"
  - "**/migrations/**/*.sql"
---

# Database and migration rules

Spec gate first: no migrations until the spec is Approved and its ADRs Accepted. ADR-0001 (reservation exclusion constraint) is still **Proposed**.

Top MUST rules (full list in `docs/standards/postgres-and-migrations.md`):

- **STD-DB-02** New tenant table: `org_id`, `ENABLE` + `FORCE ROW LEVEL SECURITY`, and `CREATE POLICY`, all in the same migration.
- **STD-DB-03** Write `USING` and `WITH CHECK` explicitly. No cross-table subqueries in policies.
- **STD-DB-04** Unique keys include `org_id`.
- **STD-DB-05** Tenant context only via `SET LOCAL` inside a transaction (`withOrgTx`). Never plain `SET`.
- **STD-DB-10** App connects as `app_user`: not owner, no `BYPASSRLS`. Roles: `migrator`, `app_user`, `powersync_repl`, `backup`.
- **STD-DB-11** API goes through PgBouncer; worker and pg-boss use a direct connection.
- **STD-DB-20** Money and custody tables are append-only: `app_user` gets INSERT + SELECT only.
- **STD-DB-21** Corrections are reversal rows, never updates.
- **STD-DB-22** Money is `bigint` paise with a `CHECK` (default, pending STD-OQ-03).
- **STD-DB-23** Instants are `timestamptz`; calendar dates are `date`; day boundaries use the org timezone.
- **STD-DB-24** `platform.command_log` primary key is `(org_id, command_id)`.
- **STD-DB-25** Reservation overlap uses an `EXCLUDE USING gist` constraint (ADR-0001, Proposed).
- **STD-DB-30** Forward-only migrations. Rollback is a forward fix (default, pending STD-OQ-08).
- **STD-DB-31** Header `-- phase: expand|migrate|contract` on every migration.
- **STD-DB-33** A `contract` step waits for the minimum supported mobile app version (old builds live for weeks).
- **STD-DB-34** `CREATE INDEX CONCURRENTLY` on non-empty tables, in its own migration.
- **STD-DB-35** `ACCESS EXCLUSIVE` DDL runs with a short `lock_timeout` [unverified].
- **STD-DB-37** Schema changes to replicated tables update sync rules and the leak test in the same PR.

AVOID: `DROP COLUMN`, `RENAME`, or `SET NOT NULL` without a backfill, outside a contract migration.

Use the `gearlivo-write-migration` skill for the step-by-step.

Full standard: [`docs/standards/postgres-and-migrations.md`](../../docs/standards/postgres-and-migrations.md)
