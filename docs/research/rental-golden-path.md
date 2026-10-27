# Research: rental golden path (rent → handover → return)

- **Spec:** [rental-golden-path](../specs/rental-golden-path/spec.md)
- **Date:** 2026-10-27
- **Non-overlap verdict:** **CLEAR.** Every object is tied to a specific unit or rental: rentals and lines, typed Smart Actions (DELIVER, COLLECT, RETURN, INSPECT), custody movements, ledger entries, typed discrepancies, inspections. Discrepancies have no comments. The history is an event log with no composer. The due list is derived at read time, not an inbox. Notices are fixed system emails. Built from public sources and rental-domain needs; no employer material used.

## Job to be done

A company rents 20 laptops for new joiners. The operator picks 20 real, ready units without double-booking, sends them out with chargers and proof of condition, gets each employee to confirm receipt, watches what is due back, takes units back (sometimes without the charger), keeps each one quarantined until it is checked, and settles the deposit. Booking and money happen on a web screen. The warehouse lead does the field work on a phone, often without signal.

## Public sources consulted

The PRD competitor sources (PRD §10.1, checked 22 October 2026). Competitor sites are marketing material, so they show which lifecycle steps the category treats as standard, not how well each step works.

| # | Source | Used for |
|---|---|---|
| [1] | Kivotex official product and pricing, <https://kivotex.com/pricing> | Serialized units, mobile apps, deposits, swaps, repairs: confirms deposits and a swap/return lifecycle are standard in IT-rental software (GP-029..033) |
| [2] | Booqable official pricing and feature matrix, <https://booqable.com/pricing/> | Availability, rental orders, contracts, payments: contracts are a standard artifact of a rental order (GP-035..037) |
| [3] | EZRentOut feature overview, <https://ezo.io/ezrentout/features/> | Reservation to return, partial returns, inspections, maintenance: partial return and inspection are expected steps (GP-022..028, GP-044) |
| [4] | Rentman pricing and feature matrix, <https://rentman.io/pricing> | QR equipment tracking, inspections, handovers, equipment movements: scan-based custody changes are standard (GP-010..019) |
| [5] | SPURGE Rentals operator workflow, <https://spurge.rentals/inside-spurge-rentals/> | An Indian IT rental operator's QR-led device requests, replacements and monthly reconciliation: shows the real workflow and the due/overdue review |

General guidance for acknowledgement and e-signature screens:

| Source | Used for |
|---|---|
| W3C WCAG 2.1: SC 1.4.1 Use of Color; 1.4.4 Resize Text; 2.1.1 Keyboard; 2.4.3 Focus Order; 2.5.1 Pointer Gestures; 3.3.1 Error Identification; 3.3.4 Error Prevention (Legal, Financial, Data); 4.1.3 Status Messages | Text and icon beside colour for scan results and states (GP-046); a typed-name path that needs no drawn gesture (GP-047); a confirm step before a legal acknowledgement (GP-052); polite live regions for step and scan results (GP-053) |
| W3C WAI-ARIA Authoring Practices: step/progress patterns, `aria-current="step"`, live regions | Wizard and stepper announcements (GP-053) |
| Platform accessibility guidance (Apple Human Interface Guidelines on haptics and accessibility; Android accessibility feedback guidance) | Haptic and sound as extra channels alongside text, never the only one (GP-046); 48dp touch targets |
| RFC 9110 (HTTP safe methods); W3C TAG capability-URL practices | Already used in [secure-links](secure-links.md); the acknowledgement page relies on them (GP-052) |

Not assessed: the legal sufficiency of a typed-name or link acknowledgement as a signature under Indian law. The product records signer name, method and server time. Whether that satisfies a customer's contract is for counsel (see the spec's GP-OQ-07).

## Findings that shaped the spec

1. **All-or-nothing reservation is the one thing that must not be soft.** Competitors list availability and conflicts as basics; our edge is that the database decides (ADR-0001) and the UI shows a conflict as a recoverable state with alternatives, never as a partial booking (GP-004, GP-005, GP-041).
2. **Show ineligible units, with the reason.** Hiding unavailable units makes operators think stock is missing. Listing them disabled with a text reason (in inspection, reserved for R-1044 on these dates) answers "why can't I pick it" without a phone call (GP-039).
3. **A handover is per unit.** Each laptop has its own recipient, accessories, condition evidence and acknowledgement, so the unit is the right grain for custody, for links (one per handover, LNK-008) and for failure isolation. One bad line must not block the other nineteen (GP-045).
4. **Offline means the UI must stay honest.** A handover saved on the device is not yet a custody change. The screen shows the last server-confirmed state plus a "queued" marker (CMD-016, GP-048). Duplicate delivery of the same handover must collapse to one movement (GP-043), which is scenario #2 at the handover level.
5. **Batch scanning needs durable progress.** A warehouse lead scanning 20 laptops will be interrupted by calls and by the OS killing the app. Persisting each scan before giving feedback makes the stepper resumable (GP-044).
6. **Scan feedback must not depend on colour or sound.** Warehouses are loud, and some users cannot distinguish red from green. Text, haptic and sound together, with text always present, follow WCAG 1.4.1 and the design system's DS-025 (GP-046).
7. **Signature alternatives.** A drawn signature is a path-based gesture; a typed name is an equal, non-gesture method with the same output shape (DS-024, GP-047). The link page is typed-name only.
8. **A contract is evidence, so it is immutable.** Terms change over time. Pinning the terms version at reserve and storing each rendered revision as an immutable document means a later template never rewrites a signed agreement (GP-035..037). Rendering is online-only because it stores a document; failure to render must never block the field work.
9. **A due list is a query, not a queue.** Rows come from lines and the org calendar, and leave only when the unit returns or the end date moves (GP-051). This keeps it a report, not a task inbox.
10. **Rental creation belongs on the web.** Choosing 20 units against dates, a price preview and a deposit needs a large screen and a connection. The phone does field work (H-10, GP-038).

## Non-overlap verdict

**CLEAR.** Nothing here can exist without a specific asset or rental, and nothing carries free-form conversation.

- Discrepancies are typed (`accessory_missing`, `custody_fact_rejected`, `wrong_unit_returned`, `serial_mismatch_override`) with fixed resolutions. No comments or replies.
- The rental history is a read-only event log (`ActionTimeline`) with no composer.
- The due list is derived. It has no assign, snooze, dismiss or note. Its only row actions start typed Smart Actions (COLLECT, EXTEND).
- A waiver reason or deposit-adjustment reason is one required field on the record, not a thread.
- The acknowledgement page has a name field and one button.
- Notices (reserve, acknowledgement, return) are outbound system email from fixed templates. No inbox, intake or reply handling.

Drift risks (a "notes" box on a discrepancy, comments in the history, a snooze on the due list, a portal login on the link page) and their reshapes are listed in the spec's §2.1.
