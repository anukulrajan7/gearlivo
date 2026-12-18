# Slice 2 schema: how it works

- **Status:** Current
- **Last updated:** 2026-12-18
- **Owner area:** `packages/db/migrations` 0500 to 0634 (and 0103)

## 1. What it does, in simple English

Slice 2 adds the tables for customers, rentals, actions, money, secure links and evidence. The database itself enforces the rules that must never break: two staff cannot hold one laptop for overlapping dates, a price window cannot overlap another, a ledger row is never edited, a link stores only a token hash. The API still checks these rules to give a friendly message, but the database is the last word. Nothing is published to devices yet; sync streams come with S2-T12.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| ADR-0001 | Reservation exclusion constraint, race, back-to-back, extension, two orgs | `packages/db/test/slice2-tables.test.ts` |
| RF-003, RF-005 | Price-policy windows never overlap; one allowed update (`effective_to`) | `packages/db/test/slice2-tables.test.ts` |
| RF-017, RF-028, GP-033 | Ledger `bigint` paise, `UPDATE` and `DELETE` refused, one reversal per entry | `packages/db/test/slice2-tables.test.ts` |
| GP-029, GP-031 | Deposit entries name a line; one decision per adjustment; solo reason 10 to 200 chars | `packages/db/test/slice2-tables.test.ts` |
| CUR-002, CUR-006, CUR-007, CUR-013, CUR-048 | Customer rules; contact versions and events are insert-only | `packages/db/test/slice2-tables.test.ts` |
| SA-015, SA-016, SA-043, SA-005 | Seven action types; no free-text fields; one note per event; no duplicate event per command | `packages/db/test/slice2-tables.test.ts` |
| LNK-001, LNK-008, LNK-013, LNK-024 | Hash only; one live link per purpose and resource; no state column; narrow UPDATE grant | `packages/db/test/slice2-tables.test.ts` |
| EVD-010, EVD-012, EVD-013, EVD-016 | Key under the org prefix; stored records immutable; only matching hashes become `stored` | `packages/db/test/slice2-tables.test.ts` |
| GP-043, GP-078, GP-019 | One acknowledgement per line; scans and removals insert-only (S2-T7) | `apps/api/test/handover.test.ts` |
| GP-081, GP-022, GP-026, GP-023 | `returned_on` set once; one return scan per line; closed inspection checks and findings; typed discrepancies and their resolutions, all insert-only (S2-T8, 0630 to 0634) | `packages/db/test/slice2-tables.test.ts`, `apps/api/test/returns.test.ts` |
| STD-TEST-11, STD-TEST-12, STD-DB-02 | Two-org loop, append-only grants, FORCE RLS catalog over the new schemas | `packages/db/test/slice2-tables.test.ts` |

## 3. The step-by-step flow

Screen and SDK: n/a here (tables only). API: commands arrive in W1 and W2 and write through `withOrgTx`. DB: every table has `org_id` first, `ENABLE` and `FORCE ROW LEVEL SECURITY`, and one `tenant_isolation` policy. Outbox: unchanged (`platform.outbox`, relayed by the worker, see [`worker.md`](worker.md)).

## 4. Where the data lives

ER sketch (arrows are composite foreign keys `(org_id, id)`):

```
customers.customer ◄── customer_address
        ▲  ◄── recipient ◄── contact_version(owner_kind, owner_id, no FK) ◄── contact_event
        │
rental.rental ◄── rental_line ──► catalog.asset_unit
        ▲             ▲  ▲
        │             │  └── reservation   EXCLUDE (org_id, asset_id, daterange(start_on,end_on,'[]')) WHERE held|active
        │             └───── actions.smart_action_line ──► actions.smart_action ◄── action_event ◄── action_note
        │                                                      │ (rental_id or asset_id)
finance.ledger_entry ──► customer, rental, rental_line, reverses_entry_id (self)
finance.deposit_adjustment ◄── deposit_adjustment_decision (one per adjustment)
finance.price_policy ──► catalog.model   EXCLUDE (org_id, model_id, rate_basis, daterange(effective_from,effective_to,'[]'))
rental.handover_scan ◄── handover_scan_removal      (S2-T7, insert-only)
rental_line ◄── handover_accessory, handover_waiver, handover_ack (one ack per line) ──► catalog.movement
rental_line ◄── return_scan (one per line) ──► catalog.movement       (S2-T8, insert-only)
smart_action (INSPECT) ◄── inspection ◄── inspection_check ◄── inspection_finding   (S2-T8, insert-only)
rental_line, asset_unit ◄── discrepancy                                (S2-T8, insert-only; deposits point at it by foreign key since 0634; `discrepancy_resolution` points back at it)
links.secure_link   (token_hash, purpose, resource_key, scope, expiry, revoked_at, use_count)
evidence.evidence_item ──► rental / rental_line / smart_action / asset_unit, supersedes_id (self)
```

Append-only (app_user has `SELECT` and `INSERT` only): `rental.handover_scan`, `rental.handover_scan_removal`, `rental.handover_accessory`, `rental.handover_waiver`, `rental.handover_ack` (migrations 0620 to 0622, S2-T7), `rental.return_scan`, `rental.inspection`, `rental.inspection_check`, `rental.inspection_finding`, `rental.discrepancy`, `rental.discrepancy_resolution` (migrations 0631 to 0634, S2-T8), `customers.contact_version`, `customers.contact_event`, `actions.action_event`, `actions.action_note`, `finance.ledger_entry` (also a trigger that blocks `UPDATE` and `DELETE` for every role), `finance.deposit_adjustment`, `finance.deposit_adjustment_decision`.

Narrow `UPDATE` (column grants, no `DELETE`): `finance.price_policy(effective_to)` plus a trigger; `links.secure_link(use_count, revoked_at, revoke_reason)`; `evidence.evidence_item(status, size_bytes_stored, sha256_computed, updated_at)` plus an immutability trigger; `actions.smart_action_line(removed_at)`.

Choices where the specs have no table list (founder review):

- The specs describe fields in requirements but give no data-model tables, so names follow the requirement text and the existing `catalog` conventions (`org_id` first, `(org_id, id)` primary key, `row_version`, `gen_random_uuid()`, `clock_timestamp()`).
- Reservation columns are `asset_id`, `start_on`, `end_on`, as the task states, not the ADR's `asset_unit_id`; the constraint is the same shape.
- Contact versions use `owner_kind` and `owner_id` without a foreign key (a column cannot reference two tables); the command checks the pair. Contact verification codes (hash, attempts) are mutable and land with S2-T1.
- A deposit adjustment is two insert-only tables (proposal, decision) so approval never rewrites a row; its state is derived.
- The charge table (RF-022) is left to S2-T2; `ledger_entry.charge_id` is a plain uuid until then.
- `secure_link.token_hash` is unique across organizations, because a link is resolved before the organization is known (LNK-037). S2-T3 must add the narrow lookup function for that.
- The `pgboss` schema is owned by `app_user` so the worker can run pg-boss without database-level `CREATE`. It holds queue rows only.
- Added by S2-T5 (`0600`, `0601`; detail in [smart-actions.md](smart-actions.md)): `smart_action` gains `outcome_code` and `reason_code` (typed, no free text), checks that tie the outcome to the type and require an assignee and due time from `assigned` on, the `smart_action_guard` transition trigger and the deferred `smart_action_requires_lines` rule (0600); `smart_action_line` gains `conflict_group` and `is_open`, set by a `BEFORE INSERT` guard and cleared by the `SECURITY DEFINER` trigger `close_action_lines` (app_user has no UPDATE grant on the line), plus two partial unique indexes for Appendix D (0601).
- Added by S2-T6 (`0610` to `0612`; detail in [rentals.md](rentals.md)): the `rental_guard` and `reservation_guard` triggers with `rental.is_valid_rental_transition` (status moves held in SQL, compared with `packages/domain` by a test); `terms_version`, `total_paise`, `expected_deposit_paise`, `reserved_*`, `cancelled_*` on `rental`, `line_no` on `rental_line`, an availability index; and the insert-only `rental.cancellation_proposal` and `cancellation_decision` tables for amendment A1.
- Added by S2-T9 (`0640`; detail in [deposits.md](deposits.md)): `deposit_adjustment.detail` (jsonb, no longer written: S2-T8 made the discrepancy and finding references real foreign keys in 0634) and `deposit_adjustment_decision.reason_code` (required for a rejection, amendment A2). Both tables stay insert-only.
- Added by S2-T8 (`0630` to `0634`; detail in [return-inspection.md](return-inspection.md)): once-only `returned_on`, `return_scan`, `inspection`, `inspection_check`, `inspection_finding`, `discrepancy` and `discrepancy_resolution`, plus the composite foreign keys from `finance.deposit_adjustment` (added `NOT VALID`, then validated).
- Left to their tasks: OTP code and grant tables (S2-T3), charge workflow (S2-T2).

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| `23P01` exclusion violation on insert into `rental.reservation` | Overlapping `held` or `active` dates for the unit (this is the intended guard). Command maps it to `RESERVATION_CONFLICT` | constraint `reservation_no_overlap` | `request_id`, `org_id`, `command_id` |
| `INVALID_TRANSITION: rental X to Y` on `rental.rental` or `rental.reservation` | A write skipped the handler and asked for a move the guard forbids (0610) | triggers `rental_guard`, `reservation_guard`; see rentals.md | same |
| `23P01` on `finance.price_policy` | Window overlaps another for the model and basis | constraint `price_policy_no_window_overlap` | same |
| `permission denied for table …` on UPDATE or DELETE | Table is append-only, or column not granted | migration header comment | same |
| `ledger_entry … is not allowed: the table is append-only` | Someone with extra rights tried to change the ledger | trigger `ledger_entry_append_only` | same |
| `new row violates row-level security policy` | `app.org_id` unset or another org's id | `withOrgTx` | same |
| `INVALID_TRANSITION` or `23514` on an `actions.smart_action` write | The transition trigger (0600) or the lines rule refused a statement that skipped the handler | `smart_action_guard`, `require_action_lines`; see smart-actions.md | same |
| `23505` on `smart_action_line_one_open_per_group` or `smart_action_one_open_per_asset_type` | A second open action in the same conflict group (Appendix D); the command maps it to `DUPLICATE_OPEN_ACTION` | migration 0601 | same |
| `CREATE EXTENSION btree_gist` fails in migration | Role lacks `CREATE` on the database | 0500; test "btree_gist installs as a non-superuser" | n/a |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/db test            # Testcontainers Postgres, real migrations
pnpm --filter @gearlivo/db exec vitest run test/slice2-tables.test.ts -t "ADR-0001"
```

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| PostgreSQL exclusion constraints | 17 | https://www.postgresql.org/docs/17/sql-createtable.html#SQL-CREATETABLE-EXCLUDE | Checked by the index at insert time; a concurrent insert waits for the other transaction, then fails `23P01` if it committed; `WHERE` makes it partial |
| btree_gist | 17 | https://www.postgresql.org/docs/17/btree-gist.html | Trusted extension: a non-superuser with `CREATE` on the database can install it (verified in a test against `pg_available_extension_versions.trusted`) |
| PostgreSQL range types | 17 | https://www.postgresql.org/docs/17/rangetypes.html | `daterange(a, b, '[]')` canonicalises to `[a, b+1)`; a NULL upper bound is unbounded |
| ADR-0001 and its 2026-12-18 review | n/a | `docs/architecture/adr/0001-reservation-concurrency.md` | Five build points; constraint name; savepoint and sorted inserts are the command's job (S2-T6) |
