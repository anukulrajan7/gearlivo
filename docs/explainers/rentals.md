# Rentals: draft, reserve and cancel

- **Status:** Current
- **Last updated:** 2026-12-18
- **Owner area:** `apps/api/src/modules/rentals/`, `packages/domain/src/rental-rules.ts`, `packages/db/migrations/0610` to `0612`

## 1. What it does, in simple English

A rental is a booking of specific laptops for a date range. It starts as a **draft**, which holds nothing: it is a priced plan. **Reserve** is the moment the units are really held. Think of a cinema seat map: a draft is looking at the map, a reserve is the seat being marked taken. The database itself refuses two bookings of one unit for overlapping dates, so two staff clicking at once cannot double-book. **Cancel** frees the units again. If the organization turned on "Cancel after reserve" in Settings, a cancel of a reserved rental becomes a request that a second person approves.

This task builds draft, reserve, cancel and the cancel approval. Handover is in [`handover.md`](handover.md) (S2-T7): the first acknowledged line turns a `reserved` rental `active`, and a dispatched line blocks cancel. Return and deposits come in later tasks.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| GP-001, GP-002, GP-003 | A draft shows a preview in integer paise and holds no inventory | `apps/api/test/rentals.test.ts` |
| GP-004, GP-005 | Reserve holds every line or none; a taken unit answers `RESERVATION_CONFLICT` with alternatives | `apps/api/test/rentals.test.ts` |
| GP-006 | A retired, lost, repair or inspection unit, or an out unit that is overdue, cannot be booked | `apps/api/test/rentals.test.ts` |
| CAT-021 | `asset.retire` is refused with `ASSET_HAS_RESERVATIONS` while the unit has held or active reservations | `apps/api/test/rentals.test.ts` |
| GP-007, RF-018 | Cancel releases reservations and reverses posted rent | `apps/api/test/rentals.test.ts` |
| GP-008, GP-042 | Status moves are held in SQL too; there is no `rental.confirm` | `apps/api/test/rentals.test.ts`, `packages/domain/test/rental-rules.test.ts` |
| GP-036 | The platform terms version is pinned at reserve | `apps/api/test/rentals.test.ts` |
| GP-038 | Staff only: owner and operations; warehouse and technician are refused and audited | `apps/api/test/rentals-approval.test.ts` |
| GP-056, RF-015, RF-016 | `preview_hash` is compared again at reserve (`PRICE_CHANGED`); the snapshot is stored on the lines | `apps/api/test/rentals.test.ts` |
| GP-061 | Rent is posted at reserve only when the start date is today or earlier | `apps/api/test/rentals.test.ts` |
| GP-OQ-03 | One deposit amount splits equally, leftover paise to the first line | `packages/domain/test/rental-rules.test.ts`, `apps/api/test/rentals.test.ts` |
| GP-OQ-08, WSP-024, WSP-053..055 | Cancel after reserve needs approval when the point is on; solo-owner rule | `apps/api/test/rentals-approval.test.ts` |
| ADR-0001, PRD 5.2 #1 | Parallel reserves: exactly one wins, no deadlock | `apps/api/test/rentals.test.ts` |

## 3. The step-by-step flow

```
GP-S02 form -> pricing.preview (read) -> rental.createDraft -> rental (draft) + lines
                                                      |
rental.reserve {rental_id, preview_hash}              v
  lock rental row (FOR UPDATE)
  price again -> hash differs?  -> 409 PRICE_CHANGED {preview, delta_paise}
  lock each unit row FOR SHARE, then by advisory lock (both sorted by unit id)
  read unit states (after the locks), refuse an overdue out unit
  SAVEPOINT -> INSERT reservation per line, sorted by unit id
      23P01 reservation_no_overlap -> ROLLBACK TO SAVEPOINT
                                   -> 409 RESERVATION_CONFLICT {conflicts[], alternatives[<=5]}
  write snapshot on lines, status reserved, terms_version
  start date <= org today? -> postRentCharges (rent already owed only)
  outbox rental.reserved

rental.cancel
  draft -> cancelled
  reserved + approval point on -> 403 APPROVAL_REQUIRED {proposal_id}  (proposal saved by onRejected)
                                 -> rental.cancel.approve -> same cancellation
  reserved + point off -> release reservations, release lines, reverseRentCharges, cancelled
```

- Screen and SDK: the web screens are in `apps/web/src/app/rentals/` and `apps/web/src/app/rates/` (see `rentals-web.md`); the SDK hooks are in `packages/sdk/src/react/slice2-hooks.ts`.
- API: `modules/rentals/commands/{create-draft,reserve,cancel}.ts`, wired in `server.ts`. All four commands are `online-only`.
- DB: migrations `0610` (status guard triggers), `0611` (snapshot columns, index), `0612` (cancellation proposal and decision tables, insert-only). Every table has FORCE RLS.
- Outbox: `rental.draft_created`, `rental.reserved`, `rental.cancelled`. Nothing consumes them yet.
- The rejection carries typed facts in `problem.extensions` (new, see below), stored with the rejection so a replay returns them.

## 4. Where the data lives

```
rental.rental            status, dates, terms_version, total_paise, expected_deposit_paise, preview_hash, reserved_*, cancelled_*
rental.rental_line       line_no (order), snapshot: policy_id, rate_basis, rate_paise, billable_periods, late_fee_bp, expected_deposit_paise
rental.reservation       one per line, held | active | ended | released, never deleted, EXCLUDE (org, unit, daterange)
rental.cancellation_proposal / cancellation_decision   insert-only; pending = no decision row
```

Choices where the spec was not exact (founder review):

- **Command names:** the spec §5 lists `rental.createDraft`, `rental.reserve`, `rental.cancel`. There is no `rental.update` or line add and remove in v1: to change a draft, cancel it and create a new one (the draft holds nothing, so this costs nothing). `rental.amendDates` is not built: the extensions spec is Planned.
- **`rental.cancel.approve`** is a new permission key with the same matrix cell as `rental.amendDates.approve`. Operations cannot approve: the matrix cell waits for a per-point role switch in the approval policy, which does not exist yet, so only an owner who is not the proposer (or a solo owner) can.
- **Reserve does not propose the DELIVER action.** GP-063 and GPT-070 say the web sends `action.propose`, `action.assign`, `action.start` itself, for lines with no open DELIVER; an automatic DELIVER at reserve would make that first call `DUPLICATE_OPEN_ACTION`.
- **Draft lines** carry the status `reserved` (the only default of the line table); the rental status `draft` and the absence of reservation rows are what mean "nothing held".
- **Deposit:** each line keeps its model's policy deposit (RF-016). Only when the operator sends `deposit_total_paise` is it split equally (GP-OQ-03). That override is one total for the whole rental, never a per-line amount, and it replaces the policy deposits of all lines.
- **Eligible unit:** state `available` or `out` (an `out` unit may be booked for dates after its current rental). `inspection`, `repair`, `lost`, `retired` are refused with `VALIDATION_FAILED`.
- **Overdue unit (GP-006):** an `out` unit whose live rental ended before the new start date, is already past its end date today (org time zone) and has no return recorded is refused with `VALIDATION_FAILED` ("Unit X is still out, overdue since DATE"): nobody knows when it comes back. A unit that is out on time can still be booked for dates after its end date.
- **Retire guard (CAT-021):** `asset.retire` answers `ASSET_HAS_RESERVATIONS` (409, with the reservation list in `extensions.reservations`) while the unit has a held or active reservation. `asset.markLost` is not guarded: CAT-023 says a lost unit with held reservations is still allowed and flags the rentals.
- **Approval threshold:** "Cancel after reserve" applies when the rental total is at least the point's threshold (no threshold means always).
- **`CHARGE_ALREADY_INVOICED`** (RF-058) is not built: tax invoices do not exist yet. Cancel reverses posted rent without that check; the check is added later, when the invoice task ships.
- **Concurrency:** the unit rows are locked `FOR SHARE` in sorted id order before their state is read (so a parallel `asset.retire`, which locks `FOR UPDATE`, queues behind the reserve and then sees the reservation, or goes first and the reserve sees `retired`). A per-unit advisory lock in the same order is taken before the inserts so two multi-unit reserves queue instead of deadlocking. The exclusion constraint stays the guarantee (ADR-0001 point 5).

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| 409 `RESERVATION_CONFLICT` | Another held or active reservation overlaps (the intended guard) | `problem.extensions.conflicts` and `alternatives`; constraint `reservation_no_overlap` | `request_id`, `org_id`, `command_id` |
| 409 `PRICE_CHANGED` | A policy changed between preview and reserve | `problem.extensions.preview` and `delta_paise`; re-send with `preview.preview_hash` and a new `command_id` | same |
| 403 `APPROVAL_REQUIRED` | "Cancel after reserve" is on | `extensions.proposal_id`; `rental.cancellation_proposal` | same |
| 403 `FORBIDDEN`, detail `solo_eligible: true` | The proposer is the only owner who can approve | resend `rental.cancel.approve` with `soloApproval` | same |
| `INVALID_TRANSITION: rental X to Y` raised by Postgres (500) | A raw UPDATE skipped the handler | trigger `rental_guard` (0610) | same |
| `INVALID_TRANSITION` on cancel | A line was dispatched (`handover.acknowledgeOnDevice` or the link set it `out`), or the rental is not draft or reserved | `rental.rental_line.status`, `dispatched_at` | same |
| 40P01 deadlock | Reservations inserted outside the command, not in unit order | `reserve.ts` locks and inserts sorted by unit id | same |
| `VALIDATION_FAILED` naming a unit and a state | The unit is inspection, repair, lost or retired, or is out and overdue | `catalog.asset_unit.state`, active `rental.reservation` | same |
| 409 `ASSET_HAS_RESERVATIONS` on retire | The unit still has a held or active reservation | `extensions.reservations`; release or cancel those rentals first | same |
| `NO_PRICE_POLICY` on createDraft | No policy covers the start date for a model | `finance.price_policy` | same |
| Rent missing after reserve | Start date is in the future: rent posts from the start date (RF-056) | `postRentCharges` | same |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/api exec vitest run test/rentals.test.ts test/rentals-approval.test.ts
```

See what holds a unit: `SELECT rental_id, start_on, end_on, status FROM rental.reservation WHERE asset_id = '...' ORDER BY start_on;`. Replay the SQL status rule: `SELECT rental.is_valid_rental_transition('reserved', 'cancelled');`. To set a fixture into a state the guard forbids, use `SET session_replication_role = replica` on an admin connection for that statement only.

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| PostgreSQL exclusion constraints | 17 | https://www.postgresql.org/docs/17/sql-createtable.html#SQL-CREATETABLE-EXCLUDE | A concurrent insert waits, then fails `23P01`; partial `WHERE` ignores released rows |
| PostgreSQL savepoints | 17 | https://www.postgresql.org/docs/17/sql-savepoint.html | `ROLLBACK TO SAVEPOINT` makes the transaction usable after an error |
| PostgreSQL advisory locks | 17 | https://www.postgresql.org/docs/17/explicit-locking.html#ADVISORY-LOCKS | `pg_advisory_xact_lock` releases at commit; the same lock order prevents deadlock |
| ADR-0001 and its 2026-12-18 review | n/a | `docs/architecture/adr/0001-reservation-concurrency.md` | Five build points; the constraint is the guarantee |
| Spec rental-golden-path | Approved | `docs/specs/rental-golden-path/spec.md` | GP-001..008, 036, 038..042, 056, 061; GP-OQ-03, 08 |
