# Architecture decision log

The PRD ([§9](../product/PRD.md#09-requirements-for-the-technical-architecture)) deliberately leaves the stack open. This page tracks every architecture decision: what's open, what's decided, and the ADR that explains why.

**Rule:** a decision moves to `DECIDED` only when its ADR exists in [`adr/`](adr/) with at least two options compared and the tradeoffs written down.

## Decision order

Decisions are ordered by what blocks what. The data and concurrency model comes first because it constrains the database, which constrains almost everything else.

| # | Decision | PRD driver | Status | ADR |
|---|---|---|---|---|
| 1 | Reservation concurrency — how two staff can never reserve the same unit for overlapping dates | §5.1 #1, §5.2, RNT-02, AST-08 | OPEN | — |
| 2 | Primary database & data model style (relational vs document; current-state vs event log for custody/money) | §5.1 #3, #9, FIN-03, FND-06 | OPEN | — |
| 3 | Bounded contexts / module boundaries (modular monolith vs services) | §9.2 growth path, §9.3 #2 | OPEN | — |
| 4 | Multi-tenancy & isolation model | §9.2 tenant isolation, FND-01, FND-05 | OPEN | — |
| 5 | Identity: internal roles vs external scoped links | FND-02, CUS-04, VND-03, §5.1 #10 | OPEN | — |
| 6 | Smart Action state machine design | ACT-01, ACT-02, ACT-04 | OPEN | — |
| 7 | Idempotency & outbox (retries never double-commit) | §5.1 #7, FIN-07, COM-05 | OPEN | — |
| 8 | Mobile strategy: offline-first vs online-first, sync & conflict rules | §3.4, §9.2 connectivity, §9.4 offline | OPEN | — |
| 9 | Client stack: mobile app vs PWA vs both; admin web | §1.3, §9.5 | OPEN | — |
| 10 | Background jobs, notifications & provider integrations | COM-01..05 | OPEN | — |
| 11 | AI orchestration: tool schema, review gates, redaction, eval, metering | AI-01..04, §6 | OPEN | — |
| 12 | File/photo evidence storage | AST-07, HND-02 | OPEN | — |
| 13 | Hosting, backups (RPO/RTO), monitoring, cost at 3 usage levels | §9.2 ops readiness, §9.4 | OPEN | — |
| 14 | MVP slice & P0 dependency graph | §8.2, §9.3 #9 | OPEN | — |

## Non-negotiable invariants (from PRD §5.1)

Any architecture must make these hard to violate, not just "handled in app code":

1. No serialized unit in two overlapping active rentals.
2. Availability = correct state ∧ no conflicting reservation ∧ readiness passed.
3. Every custody change is a recorded movement event (actor, asset, from/to, time, proof).
4. Unverified vendor updates cannot finalize repairs, charges or availability.
5. Approval ≠ execution — nothing is allocated before authorization.
6. Partial return never completes the rental or releases deposit for unreturned items.
7. Client retries never create duplicate committed outcomes.
8. Time-based charges are explicit about calendar dates, timezone, billing period and event time.
9. Money changes are new events or reversals — never silent overwrites.
10. External links are scoped, expiring, revocable and leak nothing else.

## Blocking questions (non-technical)

- [ ] Employment/IP agreement review — side-project clause, overlap with employer's task/ticketing product (PRD §8.3, risk #1).
- [ ] Trademark and domain check for "Gearlivo".
