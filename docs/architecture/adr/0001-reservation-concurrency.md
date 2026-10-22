# ADR-0001: Reservation concurrency

- **Status:** Proposed. Waiting on the author's review question below.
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
