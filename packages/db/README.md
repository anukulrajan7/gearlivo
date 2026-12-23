# @gearlivo/db: How it works

Migrations, the migration runner, lint and the Postgres test harness.

- `migrations/*.sql`: forward-only SQL. Each starts with `-- phase:` and a `-- requirements:` line. `0001` creates the roles `migrator`, `app_user`, `powersync_repl` (all NOLOGIN, none with BYPASSRLS) and the schemas `identity`, `catalog`, `platform`.
- `src/migrate.ts`: `runMigrations` applies unapplied files in name order, one transaction each, under an advisory lock, and records them in `public.schema_migrations`. CLI: `pnpm --filter @gearlivo/db migrate` (needs `MIGRATOR_DATABASE_URL`, a role that can create roles for 0001).
- `src/lint/migration-lint.ts`: checks header, `org_id`, ENABLE and FORCE RLS, a policy, and the `nullif(current_setting(...))` form with explicit USING and WITH CHECK. Runs in `pnpm lint`.
- `src/catalog.ts`: `findRlsCatalogViolations` finds tables without FORCE RLS or a policy.
- `src/testing`: `startPostgres` (global setup) starts one Testcontainers Postgres 17, migrates a template database and gives `app_user` a test password. `createTestDatabase` copies that template per test file and connects as `app_user`. `withOrg(orgId, fn)` runs `fn` in a transaction with `set_config('app.org_id', ..., true)` (STD-DB-05). `seedTwoOrgs()` returns two org ids.

Run its tests (Docker must be running): `pnpm --filter @gearlivo/db test`.

Slice 2 (`0500` to `0650` so far, plus `0103`; `0620` to `0623` are the handover scan, accessory, waiver and acknowledgement tables and the `scan_removed` event kind; `0630` to `0634` are the once-only `returned_on`, the return scan, the inspection tables, the typed discrepancy table and its resolution table, with the foreign keys from deposit adjustments to discrepancies and findings): `btree_gist`, the schemas `customers`, `rental`, `actions`, `finance`, `links`, `evidence` and `pgboss`, the tenant tables (the RLS loop test lists them), the reservation and price-policy exclusion constraints, and `platform.pending_outbox_refs` for the worker. Not published to devices yet. See [`docs/explainers/slice-2-schema.md`](../../docs/explainers/slice-2-schema.md) and [`docs/explainers/worker.md`](../../docs/explainers/worker.md).

Notification tables (`0700`, `0701`): the `comms` schema holds notices, attempts, delivery events, the send queue, sender details, preference and hold events and daily counts, plus three `SECURITY DEFINER` lookups that return ids only (ADR-0022). Nothing in it is published to devices. See [`docs/explainers/comms-tables.md`](../../docs/explainers/comms-tables.md).

Platform tables of the command pipeline (`0100` to `0102`): `platform.command_log` (primary key `(org_id, command_id)`, append-only, `payload` nullable for the retention job), `platform.outbox` (side effects written in the business transaction) and `platform.audit_log` (append-only, holds denied commands). All three have FORCE RLS and are not published to devices.

Sync (`sync/sync-config.yaml`, migration `0400`): Sync Streams edition 3 for devices, and the `powersync` publication with a `powersync_repl` SELECT policy per published table. See `docs/explainers/sync-streams.md`. Leak tests live in `tests/sync-leak`.
