# ADR-0001: Reservation concurrency

- **Status:** Accepted (founder, 2026-12-18), Option C; see Review 2026-12-18
- **Date:** 2026-10-22
- **PRD drivers:** §5.1 #1, #2; §5.2 "Two staff reserve same device", "Rent extended while unit reserved for next renter"; RNT-02, AST-08

## Context

Two staff members can try to reserve the same serialized unit for overlapping dates at the same moment. Exactly one must succeed. The loser must see a conflict and alternatives. Extensions must not silently overlap the next renter's reservation.

## Options considered

### Option A: check-then-insert in application code

- **How it works:** `SELECT` overlapping reservations; if there are none, `INSERT`.
- **Pros:** simple to write.
- **Cons:** under `READ COMMITTED` (the Postgres default), two transactions can both pass the check before either inserts.
- **Failure mode:** a time-of-check to time-of-use (TOCTOU) race leads to double booking.

### Option B: application lock (`SELECT … FOR UPDATE` on the asset row, or a Redis lock)

- **How it works:** serialize writers per asset.
- **Pros:** works if every code path remembers to take the lock.
- **Cons:** one forgotten path breaks the invariant. A Redis lock can expire mid-transaction.
- **Failure mode:** a new feature (for example, a bulk import) skips the lock.

### Option C: exclusion constraint in Postgres

- **How it works:** `EXCLUDE USING gist (asset_unit_id WITH =, period WITH &&) WHERE (status IN ('held','active'))` on `rental.reservation`, with the `btree_gist` extension.
- **Pros:** the database rejects overlaps no matter which code path writes. Concurrent inserts conflict at commit time.
- **Cons:** needs `btree_gist`; date-range semantics (inclusive/exclusive bounds, timezone) must be defined carefully.
- **Failure mode:** wrong range bounds (`[)` vs `[]`) cause false conflicts on back-to-back rentals.

## Decision (proposed)

**Option C.** The API maps the exclusion violation (`23P01`) to `409 RESERVATION_CONFLICT` and returns alternative available units.

Range type is `daterange` with `[)` bounds, in the org's timezone (CFG-01). The return day is free for the next renter only after readiness passes; readiness is a separate check (AST-08, HND-06).

## Consequences

- **Easier:** every write path is protected, including future ones.
- **Harder:** availability queries must use the same range semantics.
- **Must test:** concurrent reservation, extension into the next renter's range, back-to-back rentals.
- **Revisit when:** hourly rentals are introduced (switch to `tstzrange`).

## Review question for the author (blocks Accepted)

> In Convex, check-then-insert inside one mutation is safe. In Postgres at default settings it is not. Explain, in your own words, what `READ COMMITTED` vs `SERIALIZABLE` allows a concurrent transaction to do between the check and the insert, and why Option C is safe at `READ COMMITTED`.

## Review 2026-12-18

Written for the founder by the wave 2 approval packet ([2026-12-18-wave-2-approval-packet](../../plans/2026-12-18-wave-2-approval-packet.md)). The founder accepted Option C on 2026-12-18; the review question above is answered here.

**Recommendation: accept Option C**, with the five precise points under "What to build" below. They tighten the Decision and change none of it.

### Answer to the review question

**What `READ COMMITTED` lets the other transaction do.** Each statement sees the data committed when that statement started. It never sees another transaction's uncommitted rows. A plain `SELECT` takes no lock, and Postgres has no "gap" lock for rows that do not exist yet. So:

| Time | Staff A (transaction 1) | Staff B (transaction 2) |
|---|---|---|
| t1 | `SELECT` overlaps for unit U, 1–3 Nov → 0 rows | |
| t2 | | `SELECT` overlaps for unit U, 2–4 Nov → 0 rows (A's row does not exist yet) |
| t3 | `INSERT` reservation, `COMMIT` | |
| t4 | | `INSERT` reservation, `COMMIT` → **double booking** |

Nothing stopped B, because B's check ran before A's row existed, and `SELECT … FOR UPDATE` cannot lock a row that is not there. This is the time-of-check to time-of-use race of Option A. (Convex avoids it because it runs each mutation as if alone and retries on conflict.)

**What `SERIALIZABLE` changes.** Postgres tracks what each transaction read (predicate locks). When A and B each read the range the other then writes, it sees a dangerous cycle and fails one of them at commit with `40001 serialization_failure`. That is safe, but only if **every** writer runs at `SERIALIZABLE` and **every** caller retries the whole transaction. One path left at the default level (a bulk import, a support fix, a future feature) silently bypasses it, and the predicate locks can fail transactions that did not really conflict.

**Why Option C is safe at `READ COMMITTED`.** The exclusion constraint is checked by the GiST index while the row is inserted, not by a separate read. When B inserts, the index finds A's overlapping row even though A has not committed, and B **waits** for A to finish. If A commits, B fails with `23P01 exclusion_violation`. If A rolls back, B's insert goes through. The check and the insert are one step inside the database, so there is no window between them, at any isolation level, from any code path. It also guards an `UPDATE` of the period, which is how an extension moves the end date (EXN-015, EXN-016).

### Evidence (run 2026-12-18)

A throwaway `postgres:17` container (the same image as `infra/docker-compose.yml`), two `psql` sessions, nothing kept:

| Check | Result |
|---|---|
| Option A at `READ COMMITTED`: both sessions `SELECT` (each saw 0 rows), then both `INSERT` | 2 overlapping rows committed (double booking) |
| Option C: session 1 inserts 1–3 Nov and holds the transaction open for 2 s; session 2 inserts 2–4 Nov | Session 2 blocked about 2 s, then `ERROR 23P01 conflicting key value violates exclusion constraint "reservation_no_overlap"` |
| Back to back: `[2026-11-01, 2026-11-04)` then `[2026-11-04, 2026-11-07)` | Accepted |
| Same-day turnaround: `[2026-11-03, 2026-11-04)` against `[2026-11-01, 2026-11-04)` | Rejected (expected with inclusive end dates) |
| A `released` row overlapping a `held` one | Accepted (the partial `WHERE` ignores it) |
| Extension: `UPDATE` of a `held` period into the next renter's | Rejected `23P01` |
| Same unit id and dates in another `org_id` | Accepted (tenant key in the constraint) |
| `CREATE EXTENSION btree_gist` as a non-superuser with `CREATE` on the database | Worked (btree_gist 1.7 is a trusted extension), so the `migrator` role can install it |

### What the code does today

- `apps/api/src/pipeline/db.ts` opens every command transaction with a plain `BEGIN` (Postgres default `READ COMMITTED`) and sets `app.org_id` with `set_config(…, true)` (`SET LOCAL`).
- `apps/api/src/pipeline/idempotency.ts` takes `pg_advisory_xact_lock` on `(org_id, command_id)` (CMD-012). That serialises retries of **one** command, not two different reservations of one unit.
- `apps/api/src/modules/catalog/shared.ts` uses `SELECT … FOR UPDATE` on an existing unit row (CAT-012). That works because the row exists; it cannot protect a reservation row that does not exist yet.
- No migration has `btree_gist` or an exclusion constraint yet (`packages/db/migrations/0001…0403`). Reservations were left out of slice 1 for this ADR.
- `apps/api/src/pipeline/process-command.ts` turns only a rule rejection into a stored rejection; any other database error is rethrown (a 500). So `23P01` must be caught in the handler (point 3).

### What to build (points for the Decision)

1. **Constraint:** `EXCLUDE USING gist (org_id WITH =, asset_unit_id WITH =, period WITH &&) WHERE (status IN ('held', 'active'))`, not deferrable, named `reservation_no_overlap`. `org_id` leads, as every other key does (STD-DB-04).
2. **Range:** `daterange(start_date, end_date + 1, '[)')`, both dates in the org timezone (CFG-01). The end date is inclusive for people and for price (RF-009, RF-OQ-01), so a rental of 1–3 Nov blocks 1, 2 and 3 Nov, and the next renter can start on 4 Nov. Same-day turnaround is a conflict until hourly rentals (`tstzrange`, already the "Revisit when"). Availability queries (GP-006, GP-039, CAT-019) use the same expression.
3. **Error mapping:** insert the lines inside a `SAVEPOINT`. On `23P01` with constraint `reservation_no_overlap`, `ROLLBACK TO SAVEPOINT`, then (still in the same transaction) list every conflicting line and up to 5 alternatives (GP-005), and return the rule rejection `409 RESERVATION_CONFLICT`. Without the savepoint the transaction is aborted and the alternatives cannot be read.
4. **Lock order:** insert a reservation's lines sorted by `asset_unit_id`. Two multi-line reserves that share units in a different order can otherwise wait on each other; Postgres then kills one with `40P01 deadlock_detected`. A `40P01` that still happens is a server error, which the SDK uploader already retries with the same `command_id` (slice-1 client plan, T3 rules).
5. **Pre-check is only for the message:** the screen may ask "is this free?" first (GP-039, GP-041), but the constraint is the guarantee. No path may treat the pre-check as the lock.

Keep `READ COMMITTED`; `SERIALIZABLE` is not needed. The same mechanism serves the price-policy windows of rental-finance (RF-003).

### Tests that prove it (from the Consequences, made concrete)

- Two real connections with a barrier: both pass the pre-check, both insert; exactly one reservation commits and the other gets `RESERVATION_CONFLICT` with alternatives (PRD §5.2 "Two staff reserve same device", GP-005).
- Extension into the next renter's range is refused and changes nothing (§5.2 "Rent extended while unit reserved", EXN-016).
- Back to back (end 3 Nov, start 4 Nov) passes; start 3 Nov fails.
- A `released` or `ended` reservation never blocks.
- Two multi-line reserves sharing two units in opposite order: one commits, the other gets a conflict, neither hangs.
- Two orgs with the same dates never block each other.
