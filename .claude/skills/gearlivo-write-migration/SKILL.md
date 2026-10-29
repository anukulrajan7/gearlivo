---
name: gearlivo-write-migration
description: Write or review a Gearlivo PostgreSQL migration or RLS policy. Use for new tables, columns, indexes, grants, constraints, renames, backfills, and PowerSync publication changes. Covers the phase header, the RLS checklist, lock safety, the mobile version window, and forward-fix rollback.
---

# Write a Gearlivo migration

Standard: `docs/standards/postgres-and-migrations.md` (STD-DB-01..38). Architecture: `docs/architecture/ARCHITECTURE.md` §5.

If the session is in coach mode, use this skill as a checklist to coach the founder; don't write the solution.

## Steps

1. **Gate.** Confirm the owning spec is `Approved` and its ADRs `Accepted`. ADR-0001 (reservation exclusion constraint) is still Proposed: do not ship it until Accepted. Otherwise stop, unless this is a spike in `spikes/`.
2. **Phase header.** First line: `-- phase: expand|migrate|contract`, plus the requirement IDs. A `contract` migration also records the minimum supported mobile app version that no longer uses the old shape (STD-DB-33).
3. **Pick the shape.** Additive (expand) by default. Breaking change: expand now, migrate later, contract only after the mobile version window. No `DROP COLUMN`, `RENAME` or bare `SET NOT NULL` outside contract.
4. **RLS checklist** for each new tenant table, same migration:
   - `org_id NOT NULL`, first column; unique keys include `org_id`.
   - `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`.
   - `CREATE POLICY` with explicit `USING` and `WITH CHECK`.
   - Grants to `app_user` only; `app_user` does not own the table and has no `BYPASSRLS`.
5. **Append-only tables.** Money and custody: grant INSERT + SELECT only, revoke UPDATE/DELETE. Corrections are reversal rows.
6. **Types.** Money `bigint` paise with `CHECK` (default, pending STD-OQ-03); instants `timestamptz`; calendar dates `date`.
7. **Lock safety.** `CREATE INDEX CONCURRENTLY` in its own migration, outside a transaction block. Short `lock_timeout` for `ACCESS EXCLUSIVE` DDL [unverified]. Backfills in batches.
8. **Sync.** If the table replicates, update the publication and sync rules, and add or extend the leak test per role (STD-DB-37).
9. **Tests first.** Use `gearlivo-write-tests`: the two-org RLS loop, FORCE RLS catalog check, grants test, then run and see red.
10. **Rollback = forward fix.** No down migration. Write in the PR how a forward migration would undo this; disaster recovery is restore from pgBackRest (default, pending STD-OQ-08).
11. **After deploy.** Check `pg_index.indisvalid` for invalid indexes.

## Stop and ask when

- The change needs a role other than `migrator`, `app_user`, `powersync_repl`, `backup`.
- A table has no clear `org_id` owner.
- A contract step is wanted but the mobile minimum version is unknown.
