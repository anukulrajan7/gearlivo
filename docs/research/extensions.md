# Research: extensions (extend, shorten, amend dates)

- **Spec:** [extensions](../specs/extensions/spec.md)
- **Date:** 2026-10-28
- **Non-overlap verdict:** **CLEAR.** A date change is a typed rental operation: a calendar date and a set of rental lines, decided by an approval policy with a price delta, and committed as a reservation change that the database checks. The customer's request is a typed request with one status, not a message or ticket. There is no free text, assignee, inbox, priority or thread. No employer material was read or used.

## Job to be done

A small laptop-rental operator gets "can we keep these two more weeks?" on WhatsApp, edits a sheet, and finds out later that the unit was promised to someone else. They need to see the new price, know the unit is free, get a second person's approval when the policy says so, and tell the customer in their own language (PRD §4.4 RNT-06, §5.1, §5.2 #9).

## Public sources consulted

Sources are public documentation and standards. Pages were not re-fetched for this draft; each item should be re-checked before the spec moves to Approved.

| Source | Used for |
|---|---|
| PostgreSQL documentation: exclusion constraints, range types (`daterange`, `[)` bounds), `btree_gist`, error class 23 (`23P01 exclusion_violation`) | The database refuses an extension that overlaps the next renter. We map `23P01` to `409 RESERVATION_CONFLICT` (ADR-0001) and do not add a second code. Adjacent ranges with `[)` bounds do not overlap. |
| PostgreSQL documentation: explicit locking (`SELECT ... FOR UPDATE`), transaction isolation | Locking the rental lines inside the approval transaction so a return or cancel racing an extension has one winner (EXN-020). |
| Unicode CLDR and ICU MessageFormat documentation (plural rules for `hi`, `te`, `ta`, `kn`, `mr`, `bn`; date patterns) and ECMAScript `Intl.DateTimeFormat` (`timeZone`, `-u-nu-latn`) | Calendar dates shown in the org timezone with Latin digits in all 7 locales, plural strings without concatenation (EXN-032; ADR-0016). |
| IANA time zone database (`Asia/Kolkata`, no DST) | The org day boundary: "today" and "not in the past" are evaluated in the org timezone, never the device's (EXN-002). |
| W3C TAG, "Good Practices for Capability URLs" | The request page exposes only the recipient's own devices and gives no hint about other renters or availability (EXN-016, EXN-027); revoked links save nothing (EXN-026). |
| WCAG 2.1 SC 1.4.1 (use of colour), 3.3.1 (error identification), 4.1.3 (status messages) and WAI-ARIA Authoring Practices (dialog, live regions) | Icon plus text for conflict and signed amounts; field-associated errors; polite announcements (§6.6). |
| Competitor positioning from PRD §2.4 (Booqable, EZRentOut, Rentman, Kivotex, SPURGE), official public pages only | Contrast only. Rental tools in this class let staff edit a booking's dates and see an availability warning; we take the lesson that conflict must be shown before confirming, and not any workflow. We do not copy a design. |
| PRD §3.3, §4.4 RNT-06, RNT-08, §5.1, §5.2 #9; scope-and-guardrails §2 and §5; decisions H-17, H-18, H-24 | Owned IDs, invariants, banned list, whole-period pricing, estimated late charges and seven languages |

## Findings that shaped the spec

1. **The exclusion constraint is the arbiter.** A pre-check in application code is a hint only. Two writers (an extension and a new reservation) are resolved by whichever commits first, and the loser gets the same `RESERVATION_CONFLICT` that booking already uses (EXN-016, EXN-020). One code keeps the SDK's "rejected + alternatives" behaviour.
2. **Approve and effect are one transaction.** If the date change was a later step, the system could show "approved" with dates that never moved, or move dates that were never approved. Running the effect inside `action.approve` removes both states. This confirms smart-actions SA-OQ-03 (EXN-004).
3. **Delta, not total.** The approver decides on the change, so the preview shows the delta computed by the same pricing function twice (new period and current period). That keeps whole-period rounding consistent (H-17) and avoids an extension that looks free or negative by rounding error (EXN-011).
4. **Threshold on the absolute delta.** A shorten that lowers the price is a money effect with the same abuse risk as an extension that raises it, so both are tested against the same threshold (EXN-008).
5. **A customer request must not leak.** The recipient page may not show prices, other renters, or a "latest possible date", because that date would reveal the next booking. Conflict is checked only on the staff side (EXN-027, EXN-OQ-07).
6. **Per-line alternatives, never silent partial changes.** An operator who loses one unit of twenty gets two clear choices and nothing happens until they pick one. A swap is a REPLACE, owned elsewhere, so this spec hands off instead of reimplementing it (EXN-018).
7. **Overdue is a pricing question, not a date question.** Extending an overdue rental turns late days into ordinary periods and removes their estimated late charge. Posted charges are never edited; money is append-only (EXN-013, EXN-014).

## Reshapes (first shape to final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| A request with a reason message and a reply from staff | Payload is lines and one date. Decisions are a fixed typed notice. No reply path | EXN-027, EXN-030, EXN-035 |
| An extension-requests inbox with assign and priority | A panel of `requested` actions on the rental and a count on Home. Review and decline only | EXN-040 |
| Counter-offers and negotiation | One decision per request; an operator's different proposal supersedes it | EXN-029 |
| Auto-extend when nothing blocks it | None. Every date change has a human proposer or a policy that is on; the database checks the clash | EXN-007, EXN-035 |
| A second approval step after `action.approve` | One step. `rental.amendDates.approve` is an alias | EXN-004, EXN-006 |

## Answer to SA-OQ-03

Confirmed. EXTEND is system-executed inside `action.approve` (and inside creation when auto-approved). There is no separate user step. `rental.amendDates.approve` remains as the permission key and as a thin alias command, so existing role matrices and the reserved name keep meaning. Two corrections for smart-actions are listed in the spec §5.z: Appendix C must include `partially_returned` rentals, and `requested → proposed` must let the operator narrow lines and change the date.

## Open items carried into the spec

Pre-dispatch (`reserved`) amendments, maximum extension length, overdue treatment, contract PDF revision after a date change, and a readiness buffer: EXN-OQ-01..EXN-OQ-10.
