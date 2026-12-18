# Return and inspection: how it works

- **Status:** Current
- **Last updated:** 2026-12-18
- **Owner area:** `apps/api/src/modules/returns/`, `apps/api/src/modules/inspection/`, `apps/api/src/modules/discrepancy/`, `apps/api/src/modules/actions/completion.ts`, `packages/contracts/src/return-commands.ts`, `packages/domain/src/return-rules.ts`, `packages/db/migrations/0630` to `0634`

## 1. What it does, in simple English

A return is the moment a laptop comes back over the counter. Think of a library return desk: the clerk scans the book, the book goes onto the "to check" trolley (inspection), and only after someone looks at it does it go back on the shelf. Unlike a library, the desk records the exact return date for billing, and one slip is enough: scanning twice never makes a second record.

`return.scanIn` takes one laptop back: custody moves from the recipient to the stock location, the laptop goes to `inspection`, and its line is marked `returned` with the calendar date of the return. `return.recordAccessories` notes what did not come back; each missing item becomes a typed discrepancy and nothing is charged. `inspection.record` stores the checklist, grade and typed findings and never moves the laptop: it stays in `inspection`. `inspection.markReady` is the only command that sends it to `available`, and only when nothing blocks it (section 3). The due list shows what is due or late. It is worked out each time it is asked for; nothing is stored.

This task is the server only. The screens (GP-S08, GP-S09, GP-S14, the Due tab) come later. The deposit decisions on a discrepancy belong to the deposit task (S2-T9).

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| GP-022, GP-024 | One scan returns one line only; wrong serial is `SERIAL_MISMATCH`; the rental is `partially_returned` until the last line | `apps/api/test/returns.test.ts` |
| GP-021, SA-020, B21 | The last returned line completes the COLLECT or RETURN with outcome `returned` | `apps/api/test/returns.test.ts` |
| GP-081, GP-OQ-25, GPT-099, GPT-102 | `returned_on` is the org date of the device time, capped at the commit time, set once | `apps/api/test/returns.test.ts`, `packages/db/test/slice2-tables.test.ts` |
| GP-OQ-04, RF-013 | Late periods are whole periods after the inclusive end date, no cut-off hour, computed at read time | `packages/domain/test/return-rules.test.ts`, `apps/api/test/returns.test.ts` |
| GP-023, GP-072 | A missing accessory is one `accessory_missing` discrepancy with no charge | `apps/api/test/returns.test.ts` |
| GP-043, GP-OQ-09, CMD-022 | Same facts twice is the original result; other facts are `INVALID_TRANSITION` plus a `custody_fact_rejected` discrepancy; late arrivals write nothing | `apps/api/test/returns.test.ts`, `apps/api/test/handover.test.ts` |
| GP-026, GP-028, CAT-018 | Inspection stores closed checklist answers and typed findings, needs the unit in `inspection`, never changes its state, and completes the INSPECT (`inspection_passed` or `inspection_failed`) | `apps/api/test/returns.test.ts` |
| GP-027, GP-054, GP-059, CAT-018 | `inspection.markReady` moves `inspection` to `available` only with a passed inspection since the last return, no open discrepancy, no undecided finding and no open REPAIR or REPLACE; a refusal lists the blockers | `apps/api/test/returns.test.ts` |
| CAT-024 | `return.scanIn` takes only a unit that is `out`; a lost unit is `INVALID_TRANSITION` (it comes back through `asset.markFound`) | `apps/api/test/returns.test.ts` |
| GP-030 | `deposit.release` is refused while the line has an open discrepancy | `apps/api/test/deposits.test.ts` |
| GP-020, GP-051 | The due list is a read, groups lines overdue and soon, drops a returned line, hides money from warehouse | `apps/api/test/returns.test.ts` |
| SA-OQ-11 | `action.complete` is closed for DELIVER, COLLECT, RETURN and INSPECT | `apps/api/test/actions.test.ts`, `apps/api/test/returns.test.ts` |
| STD-TEST-12, STD-TEST-26, GP-OQ-17 | Insert-only records; 401, 403 per role, assigned scope, 429, two orgs, replay, parallel | `apps/api/test/returns.test.ts` |

## 3. The step-by-step flow

Commands (`apps/api/src/modules/returns/commands/`, `apps/api/src/modules/inspection/commands/`):

| Command | Path | Permission key | What it writes |
|---|---|---|---|
| `return.scanIn` | offline-capable | `return.scanIn` | one `rental.return_scan` row, one movement, state changes below |
| `return.recordAccessories` | offline-capable | `return.recordAccessories` | one `rental.discrepancy` row per missing item |
| `inspection.record` | offline-capable | `inspection.record` | one `rental.inspection` with its checks and findings, an `inspection_recorded` `asset_event`, the new grade; no state change |
| `inspection.markReady` | online-only | `inspection.markReady` | the unit to `available` and a `marked_ready` `asset_event`; or nothing and a blocker list |
| `GET /v1/rentals/due` | staff read | `rental.read` | nothing |

`return.scanIn`, in one transaction (`returns/commands/scan-in.ts`):

1. **Screen / SDK:** n/a here. The client makes the `command_id`; one command per laptop. `occurred_at` is the device scan time, already corrected by the device-to-server offset.
2. **API gate:** `lockActionInScope` takes the COLLECT or RETURN row `FOR UPDATE` after checking scope (a warehouse user must be the assignee). Lock order is action, rental, line, unit.
3. **Same facts?** A line already returned by the same actor and the same unit answers with the original result and no discrepancy. Another actor is `INVALID_TRANSITION`; `onRejected` then writes `custody_fact_rejected` in its own transaction.
4. **Checks:** the line is in the action, the serial is the line's unit (`SERIAL_MISMATCH`), the action is `executing`, the line is `out`, the rental is `active` or `partially_returned`, and the unit is `out`. A unit in any other state is `INVALID_TRANSITION`; a lost one is found first (`asset.markFound`, CAT-024).
5. **Time:** the return time is `returnTime(occurred_at, commit time)`: the device time, never later than the commit time. `returned_on` is its date in the org timezone (`orgDateOf`).
6. **Writes:** movement (recipient to stock location, `occurred_at` = return time), `return_scan` (also keeps `committed_at`), unit to `inspection`, reservation `active` to `ended`, line `returned` with `returned_at` and `returned_on`, rental to `partially_returned` or `completed` (no line left `reserved` or `out`), an `effect_recorded` event.
7. **Completion:** when no line of the action is still open, `completeReturn` moves it to `completed` with `returned` (B21).
8. **Outbox:** `notice.return_received.email` through `enqueueNotice` (one per rental, deduped by the outbox key) and `action.state_changed` on completion.

`inspection.record` (`inspection/commands/record.ts`): `lockActionInScope` with `inspection.record` (a technician only on an INSPECT assigned to them), then the unit is locked and must be in `inspection` (otherwise `INVALID_TRANSITION`, nothing written). The inspection, its six checks and its findings are inserted, the unit gets the new grade (`grade_source` `inspection`), an `inspection_recorded` asset event is written (state unchanged), and `completeInspect` completes the INSPECT as `inspection_passed` or `inspection_failed`. A `needs_repair` unit stays in `inspection` until a repair path is chosen in the service spec (GP-028).

`inspection.markReady` (`inspection/commands/mark-ready.ts`), online-only, input `{ asset_id }`:

1. **Scope:** the assignee of the unit's latest INSPECT is passed to `requireScope`; a technician acts only on their own. Owner and operations always.
2. **State:** the unit is locked and must be in `inspection`.
3. **Blockers**, all counted, then listed together in `extensions.blockers` of an `INVALID_TRANSITION` (codes `not_passed`, `undecided_finding`, `open_discrepancy`, `open_service_action`, copy keys `gp.inspect.blocker*`):
   - the latest inspection recorded after the unit's latest return scan is not `ready` or does not exist (`not_passed`);
   - that inspection has findings (`undecided_finding`; a finding has no decision record yet, so any finding blocks);
   - the returned line has a `rental.discrepancy` with no `rental.discrepancy_resolution` row (`open_discrepancy`);
   - a REPAIR or REPLACE on the unit is not `completed` or `cancelled` (`open_service_action`).
4. **Writes:** only when the list is empty: unit to `available` (CAT-018) and a `marked_ready` asset event.

The due list exposes `customer_id` and `recipient_id` (opaque ids) to every role that may read it, warehouse included. Names (`customer.read`) and money (`finance.read`) are gated.

The due list (`returns/due-read.ts`) reads lines with status `out` whose end date is on or before today plus 7 days. A line whose end date is before today in the org timezone is `overdue` with `days_late` and `late_periods` (`latePeriods`); the others are `soon`. Money columns need `finance.read` (owner, operations); `customer_name` needs `customer.read`.

## 4. Where the data lives

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| `rental.return_scan` | one accepted return of a line: unit, method, return time, `returned_on`, commit time, movement | `tenant_isolation` by `org_id` | yes (`UNIQUE (org_id, rental_line_id)`) |
| `rental.inspection` | one inspection per INSPECT action: grade, outcome | `tenant_isolation` | yes |
| `rental.inspection_check` | one answer (`pass` or `fail`) per closed check key | `tenant_isolation` | yes |
| `rental.inspection_finding` | a typed fault on a failed check | `tenant_isolation` | yes |
| `rental.discrepancy` | typed record (`accessory_missing`, `custody_fact_rejected`, `wrong_unit_returned`, `serial_mismatch_override`) on a line and unit | `tenant_isolation` | yes |
| `rental.discrepancy_resolution` | one closed resolution (`found`, `charged_via_deposit`, `written_off`, `data_corrected`) per discrepancy (migration 0634) | `tenant_isolation` | yes |
| `rental.rental_line` | gains `returned_on`; `returned_on` and `returned_at` change once (trigger `rental_line_returned_guard`) | `tenant_isolation` | no |
| `catalog.movement` | the custody chain (reused) | `tenant_isolation` | yes |

A discrepancy is open until a `rental.discrepancy_resolution` row points at it; the discrepancy row is never edited. No command writes that table yet (GP-OQ-33), so every discrepancy is open, which holds `inspection.markReady` and `deposit.release` for its line. `finance.deposit_adjustment.discrepancy_id` and `finding_id` are composite foreign keys to `rental.discrepancy` and `rental.inspection_finding` (migration 0634). Late periods have no column anywhere: the due list and the `return.scanIn` result compute them from `end_on`, the basis and `returned_on`.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| 409 `SERIAL_MISMATCH` | The serial is not the line's unit; detail names the expected business id | `returns/commands/scan-in.ts`, `catalog.asset_unit.serial_key` | `request_id`, `org_id`, `command_id` |
| 409 `INVALID_TRANSITION` "already returned with different facts" | Another person scanned a line that is already back; a `custody_fact_rejected` discrepancy was written | `rental.discrepancy`, `rental.return_scan` | same |
| 409 `INVALID_TRANSITION` on a late-arriving scan or inspection (CMD-022) | The action was cancelled, the unit retired or lost its path in CAT-018, or the line is no longer `out`. Nothing moves | `actions.smart_action`, `catalog.asset_unit.state` | `command_id`, `actor_id` |
| 409 `INVALID_TRANSITION` on `inspection.markReady` with `extensions.blockers` | A blocker is open: failed or missing inspection, finding, open discrepancy, open service action. Detail lists the codes | `rental.inspection`, `rental.discrepancy`, `actions.smart_action` | `command_id`, `asset_id` |
| 409 `INVALID_TRANSITION` "not waiting to be marked ready" | The unit is not in `inspection` (already available, out, repair, lost) | `catalog.asset_unit.state` | same |
| 409 `INVALID_TRANSITION` on `return.scanIn` for a lost unit | The unit is `lost`; mark it found first (CAT-024), then scan | `catalog.asset_unit.state` | same |
| 409 `INVALID_TRANSITION` on `deposit.release` "open discrepancy" | The line has a discrepancy with no resolution row (GP-030) | `rental.discrepancy_resolution` | same |
| 403 `FORBIDDEN` after reassignment | The action now belongs to someone else (`scope_denied` audit row) | `platform.audit_log` | `actor_id` |
| 422 `VALIDATION_FAILED` on `inspection.record` | A check is missing or repeated, a finding is not on a failed check, or `ready` came with a failed check or a finding | `packages/contracts/src/return-commands.ts` | same |
| 422 `VALIDATION_FAILED` with `occurred_at` | The device clock is more than 7 days from server time | `checkClientTime` | same |
| `returned_on` is a day off | The org timezone differs from the device's, or the device offset was not applied before sending | `identity.organization.timezone`, `rental.return_scan.returned_at` | same |
| `returned_at … is set once` / `returned_on … set once` | Someone tried to change a recorded return date; correct with a new record | trigger `rental_line_returned_guard` | same |
| `action.complete` is `VALIDATION_FAILED` for a COLLECT, RETURN or INSPECT | Intended: they complete through `return.scanIn` or `inspection.record` | `actions/commands/complete.ts` | same |
| Accessory answer refused `INVALID_TRANSITION` | The line is not returned yet (scan first), or the action is cancelled | `returns/commands/record-accessories.ts` | same |
| Due list empty although units are late | The line is not `out`, or its rental is not `active` or `partially_returned` | `rental.rental_line.status`, `rental.rental.status` | `request_id` |

## 6. How to debug it locally

```sh
docker ps                                    # Docker must be up for the Postgres container
pnpm --filter @gearlivo/api exec vitest run test/returns.test.ts
pnpm --filter @gearlivo/domain test          # runs under TZ=UTC and TZ=Pacific/Kiritimati
psql "$DATABASE_URL" -c "SELECT l.id, l.status, l.end_on, l.returned_on, s.returned_at, s.committed_at FROM rental.rental_line l LEFT JOIN rental.return_scan s ON s.rental_line_id = l.id WHERE l.rental_id = '<rental id>'"
```

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| PostgreSQL | 17 | https://www.postgresql.org/docs/17/explicit-locking.html | `SELECT ... FOR UPDATE` makes a second transaction wait and then read the committed row; two scans of one line queue on the action row |
| PostgreSQL | 17 | https://www.postgresql.org/docs/17/sql-createtrigger.html | A `BEFORE UPDATE` row trigger can refuse a change to one column and let the others through (`returned_on` set once) |
| PostgreSQL | 17 | https://www.postgresql.org/docs/17/sql-insert.html#SQL-ON-CONFLICT | `ON CONFLICT DO NOTHING` with no target skips a row that breaks any unique index (the discrepancy writer) |
| MDN Intl.DateTimeFormat | n/a | https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat | `timeZone` formats an instant as a date in that zone; used by `orgDateOf` so the result does not depend on the host zone |
