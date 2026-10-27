# Research: service and replacement

- **Spec:** [service-and-replacement](../specs/service-and-replacement/spec.md)
- **Date:** 2026-10-28
- **Non-overlap verdict:** **RESHAPE → CLEAR.** A fault report with a category, free text, photos, a status and a repair job is the core of helpdesk and ticket software, so the first shape of this feature overlaps. After the reshapes below, an issue report is typed intake bound to one asset, it has no status of its own, no reply thread and no inbox, and every follow-up is a typed Smart Action (REPAIR or REPLACE). Any conversation belongs to the IP-gated `rental-messaging` spec (H-23). No employer material was read or used.

## Job to be done

A small IT-rental operator hears "the charger light is dead" from a user who is not the person who signed the contract. They need to know which unit it is, whether the reporter is who they say, whether to repair or swap, and, once a swap is under way, which laptop is with the customer and which one still has to come back (PRD §3.2 steps 5–7, §5.2 #5 and #6).

## Public sources consulted

Fetched on 2026-10-28 (public pages, no login). Claims below are only what the page text said.

| Source | What it said (paraphrased) | Used for |
|---|---|---|
| SPURGE Rentals, "Inside SPURGE Rentals" <https://spurge.rentals/inside-spurge-rentals/> | Each device carries a QR code and each client a dedicated link. The employee raises a support or replacement request without going through HR or admin; the panel logs the request and any device movement it causes. A separate service form asks for laptop, issue, city, urgency and warranty context. The page does not say how the old unit is collected or how a swap is scheduled. | Confirms QR-led requests by the end user are a real workflow, not unique. The gap (old-unit collection is not described) is exactly the open chain we model (#6). The "urgency" field is not copied: urgency is a due time on a typed action, not a priority field (SA-016). |
| Kivotex pricing and features <https://kivotex.com/pricing> | "Warranty & repair history" in every tier; "Replacement tracking" in the inventory tier; "Booking lifecycle + unit swaps" only in higher tiers. | Repair history per unit and unit swaps are table stakes. Our difference is the verified two-chain swap with approval and no promised date, not the existence of a swap. |
| Rentman pricing and features <https://rentman.io/pricing> | Lists flagging repairs, repair management, damage claims, scheduled inspections, "swap alternative equipment", and a history log of who sent items for repair and who completed the repair. Names only; no mechanics. | Repair-to-inspection-to-ready belongs inside the rental flow; history names the person. We keep the actor on every event (SVC-045). |
| EZRentOut features page <https://ezo.io/ezrentout/features/> | The fetched text was truncated and had no usable content. | Not relied on. Earlier research ([smart-actions](smart-actions.md)) cites the PRD's reading that work orders exist as a record type inside a rental ERP; we use that only as contrast. |
| PRD §2.4, §3.2, §4.7, §5.2; scope-and-guardrails §2, §2.4, §5 | Owned IDs, golden path steps 5–7, the two scenarios, the banned list, the language rule | Scope, invariants, languages |
| OWASP guidance on file upload and rate limiting (public cheat sheets) | Validate type by content, re-encode images, limit size and count, rate-limit unauthenticated writes | Anonymous report page controls (SVC-012, SVC-013) |
| PostgreSQL docs: exclusion constraints with `btree_gist`, partial unique indexes | One reservation per unit and window; one open report-target action per group | Replacement reservation (SVC-029), duplicate attach (SVC-009) |
| WCAG 2.1 SC 1.4.1, 3.1.1, 3.1.2 and WAI-ARIA live regions | Icon plus text for state; declare page and passage language; polite announcements | Link page in seven locales (SVC-006, SVC-056) |

## Findings that shaped the spec

1. **The QR report is table stakes; the swap's second chain is the gap.** The competitor pages describe the request and replacement log but not how the faulty unit comes back. We model the swap as two linked chains (new unit delivered and acknowledged; old unit collected) with a derived swap progress that stays open until both finish (SVC-033 to SVC-036, scenario #6).
2. **An unverified reporter must never reach customer data.** The page shows the organization name and model name already printed on the label, and nothing else. A report from a stranger can be filed (H-13) but cannot change stock: a human must triage before a unit leaves the pool (SVC-016, SVC-023).
3. **A report has no status.** Giving it one is the first step toward a ticket. Its fate is the state of the action it is attached to; the reporter sees one fixed label from that state (SVC-014, SVC-015).
4. **No date before confirmation.** A delivery date appears to a customer only after stock is reserved and a DELIVER has an assignee and a due time (SVC-031).
5. **Repair is a record of facts, not a conversation.** Diagnosis, cost lines and result are typed, insert-only records on one REPAIR. The only free text is the single capped note SA-043 already allows (SVC-039 to SVC-042).
6. **Language lives at the edges.** The category picker and all labels are language-neutral and translated in seven locales. Free text is kept as written, tagged with `language_detection.kind`, and the AI view is optional and labelled "Possible …" (SVC-006, SVC-007, SVC-008).

## Reshapes (mandatory)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| Customer "ticket" with status, priority, reply thread and a list of open tickets | Issue report is immutable intake attached to one asset and one action. No status, priority, thread or list screen. Triage uses the existing Actions table filter | SVC-001, SVC-014, SVC-052 |
| Reporter can ask follow-up questions in the page | Not built. One submit, then a fixed-label status page. A conversation, if ever, is `rental-messaging` (IP-gated) | SVC-052 |
| Customizable fault categories and forms | Eight fixed codes in code | SVC-004 |
| Repair "work order" with checklist builder, SLA and priority | Typed diagnosis, typed cost lines, typed result; no SLA, no priority | SVC-039 to SVC-043 |
| Swap as a free "exchange" record | Typed REPLACE with approval, a reservation under the exclusion constraint, and two linked Smart Actions | SVC-026 to SVC-036 |
| Promise "arriving tomorrow" to the customer | No date before reservation plus an assigned DELIVER | SVC-031 |

## Non-overlap verdict

**RESHAPE → CLEAR.** The three questions from guardrails §2.3 all pass: every object here needs an asset (a report, repair or swap cannot exist without one); there is no free-form messaging (the only free text is the reporter's single submission and one capped note per event, no replies); and the shape would not look at home in a helpdesk tool (no queue, no status set, no categories you can configure, no SLA). The risk to watch is the "Needs triage" filter growing into an inbox; SVC-052 forbids a dedicated list, assignment queue or unread count.
