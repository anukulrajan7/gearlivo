# Extensions (extend, shorten, amend dates) — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-28 · amended 2026-10-29 (Wave 7: monthly billing periods from [recurring-billing-and-swaps](../recurring-billing-and-swaps/spec.md) §5.z.2; solo-owner approval from [workspace-and-team](../workspace-and-team/spec.md) WSP-053..055). Changed requirements are marked "(amended 2026-10-29, Wave 7)"; new tests are EXT-053 and EXT-054. No new requirement ID. · amended 2026-10-30 (design, [spec-change-list](../../design/spec-change-list.md) SC-EXN-01, SC-EXN-02): quick date choices, a primary that names the outcome, the conflict inline per line, and the sheet opened over Home from the "Extension requested" row. Changed requirements (EXN-012, EXN-036, EXN-037) are marked "(amended 2026-10-30, design)"; new tests are EXT-055 and EXT-056; no new requirement ID. The approval preview stays a preview; the server decides (EXN-008); separation of duties, conflicts and the deposit are unchanged.
- **Amended:** 2026-12-01 (integration, queue #110): stale "default, pending D-1" tags reworded to "(D-1, H-31)"; the decision is in force (H-31). No requirement changed. Status stays Draft.
- **Amended (slice audit):** 2026-12-01 (queue #109 follow-up): tags checked against the v1 cut ([launch-scope §7.1](../../strategy/launch-scope.md#71-what-is-in-what-is-manual-what-waits): staff-side extend and shorten with delta preview and conflict check in v1, EXTEND executed inside `action.approve`; the customer extension request and its link in v1.x). No requirement moves whole: the customer-request block (EXN-022…029, EXN-031, EXN-032, EXN-040, EXN-041) is already v1.x. EXN-005, EXN-010, EXN-030, EXN-033, EXN-036, EXN-037 and EXN-039 get clause-level v1.x notes for their customer-request parts; `extension.request`, `extension.decline` and EXN-S02…S04 are marked v1.x; tests noted; EXN-OQ-11 and EXN-OQ-12 added. Changed rows are marked "(amended 2026-12-01, slice audit)". No behaviour changed. Status stays Draft.
- **PRD IDs owned:** RNT-06
- **PRD IDs contributed:** ACT-01 (the EXTEND type: eligibility, input and effect), RNT-08 (the "Extend" entry point on the due list; the list is owned by rental-golden-path), FIN-02 (consumes the price preview owned by rental-finance), CUS-04 (the customer's extension request on the link page; the page is owned by secure-links)
- **§5.2 scenarios tested:** #9 (rent extended while unit reserved for next renter). EXT-020 to EXT-024 and EXT-049.
- **Research:** [`docs/research/extensions.md`](../../research/extensions.md), non-overlap verdict CLEAR
- **ADRs:** [0001 reservation concurrency](../../architecture/adr/0001-reservation-concurrency.md) · [0004 sync and write paths](../../architecture/adr/0004-sync-powersync-and-write-paths.md) · [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md) · [0015 UI stack](../../architecture/adr/0015-ui-stack-and-tokens.md) (Proposed) · [0016 i18n](../../architecture/adr/0016-i18n-and-content.md) (Proposed) · [0018 multilingual AI, speech and text](../../architecture/adr/0018-multilingual-ai-speech-and-text.md)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md), [workspace-and-team](../workspace-and-team/spec.md), [smart-actions](../smart-actions/spec.md), [rental-golden-path](../rental-golden-path/spec.md), [secure-links](../secure-links/spec.md), [customers](../customers/spec.md). Consumes `pricing.preview` from `rental-finance` (*Planned*).
- **Platforms:** Web admin (propose, review, decline). Mobile (RN CLI): view and propose, online only. External link page: customer request, 7 locales (v1.x; amended 2026-12-01, slice audit).
- **Prefixes:** requirements `EXN-` · tests `EXT-` · screens `EXN-S` · open questions `EXN-OQ-` · copy namespace `exn.` (link page strings under `exn.link.`)
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md). This spec adds no new enum values on its own; proposals are in §5.z. It owns the **business effect of the EXTEND action type**: the date change, its price delta, its conflict handling and its notices. The generic lifecycle (states, approval, separation of duties) is owned by [smart-actions](../smart-actions/spec.md) and is only cited here.

## 1. Job to be done

A customer's team is still working on a project. Riya taps "Request extension" on her device page, picks 28 Feb for her two laptops and sends it. Ravi in operations sees the request on the rental. He opens the extend sheet, sees "+₹28,500 (estimated), needs approval", and proposes it. Priya, the owner, approves, and the new dates take effect in the same moment. Riya gets an email in Hindi with the new date.

Another day one of the 20 laptops is promised to the next renter from 15 Feb. The system does not confirm both. Ravi sees which laptop clashes, and can extend the other 19 or swap the one unit at the next visit. Today this is a WhatsApp message and a sheet edit that nobody checks.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| The business effect of the EXTEND action: change a rental's end date later (extend) or earlier (shorten), per line or for all `out` lines | The generic action lifecycle, approval rules, separation of duties, the `proposed vs approved` comparison → [smart-actions](../smart-actions/spec.md) (SA-001..SA-032) |
| The customer's typed extension request (`extension.request`) and the operator's decline (`extension.decline`) | The link mechanism: issue, OTP, revoke, rate limits, device-page shell → [secure-links](../secure-links/spec.md) (LNK-022..LNK-027, LNK-039..LNK-044) |
| `rental.amendDates.propose` and `rental.amendDates.approve` and how they map onto the EXTEND lifecycle | Approval **settings** (the "extension" point, threshold) → [workspace-and-team](../workspace-and-team/spec.md) WSP-023..025 |
| The delta price preview: the display, the whole-period rule as it applies to a date change, the overdue split | The pricing function, price policies, late-charge rules, ledger and deposit → `rental-finance` (FIN-02). Deposit effects → rental-golden-path and `rental-finance` |
| Atomic change of reservation periods; conflict handling and per-line alternatives | The exclusion constraint itself → [ADR-0001](../../architecture/adr/0001-reservation-concurrency.md). Reservation creation and release → [rental-golden-path](../rental-golden-path/spec.md) |
| The "Extend" sheet, the customer request page, the open-requests panel, the decline dialog | The due list rows and the rental detail page (host the entry points) → rental-golden-path. The approval review screen → smart-actions SA-S04 (this spec supplies its EXTEND block) |
| Notice content for approved, changed and declined extensions (typed fields, 7 locales) | Delivery, retries, quiet hours, recipients → `notifications` |
| Swapping a unit on a conflicting line (hand-off only) | The REPLACE action and the replacement unit → `service-and-replacement` |
| Changing the **start** date, or dates of a rental not yet dispatched (`reserved`) | Not in P0. Cancel and re-create (GP-007). See EXN-OQ-01 |
| Customer shortening or early return | `return.request` (secure-links LNK-OQ-09). A customer cannot shorten by link |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | No. An extension is an EXTEND action (SA-015): a database check requires a `rental_id` and at least one `rental_line`. There is no stand-alone request. |
| Can people send free-form messages to each other here? | No. The customer sends a date and a line selection and nothing else. There is no message box, reason text, reply or thread (EXN-027, EXN-035). Decisions go back as a fixed typed notice (EXN-030). |
| Would this look at home in a generic project or helpdesk tool? | The word "request" would. The shape would not: a request carries a typed payload (lines and a calendar date), has one status from the fixed action states, is decided by an approval policy with a price delta, and ends in a reservation change checked by the database. It has no assignee, no inbox and no priority. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| Extension requests become a support ticket queue | Requests are `requested` EXTEND actions shown as a small panel on the rental and a count on Home (SA-049). No assign, snooze, priority or notes (EXN-040, SA-055). |
| The customer explains why they need more time | No reason field. The payload is lines and one date (EXN-027). |
| The notice grows into a chat | The notice is a fixed template with typed fields in the contact's language. The customer cannot reply in the product (EXN-030, LNK-043). |
| A negotiation loop of counter-proposals | One decision per request: approve as asked, decline with a fixed reason, or the operator proposes different lines or a date, which supersedes the request (EXN-029). No counter-offer thread. |
| Auto-extend rules ("extend if no one reserved it") | None. The conflict check is always the database's; an AI or rule never commits a date change (AGENTS.md hard rule). |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| `owner` | `rental.amendDates.propose`, `rental.amendDates.approve` (not own proposal), `action.read`, `rental.read`, `finance.read` | Approve own proposal (SA-025) |
| `operations` | `rental.amendDates.propose`, `rental.amendDates.approve` scoped: approval policy, not the proposer; `action.read`, `rental.read` | Approve own proposal. Change the approval policy. See amounts without `finance.read` (SA-054) |
| `warehouse` | `rental.read` (no money) | Propose, approve, decline. The Extend control is hidden |
| `technician` | none in this spec | Everything. No Rentals access (GP-038) |
| `recipient` (external, not a user) | `extension.request` through a capability link for lines in their own custody | Anything else. Cannot shorten, cannot see prices or other renters (LNK-040) |

Notes:
- All keys already exist in [workspace-and-team Appendix A](../workspace-and-team/spec.md) (`rental.amendDates.propose`, `rental.amendDates.approve`). `extension.decline` uses `rental.amendDates.propose`; this spec requests **no new keys**.
- Approving also needs `action.approve`'s separation-of-duties rule, which is part of the same check (EXN-010).
- A hidden button is not a permission check; every command runs `can()` first on the server (CMD-008, EXN-033).

## 4. Requirements (EARS)

### 4.1 Model and eligibility

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| EXN-001 | The system shall model a date change as one smart action of type `EXTEND` on one rental with a set of `out` lines and **one new end date**. The direction is derived: a later date than the current end of every selected line is an extension; an earlier date is a shorten. It shall not mix directions in one action. It shall store no title, reason text or free field. | ubiquitous | RNT-06, ACT-01 | v1 |
| EXN-002 | When a date change is proposed or requested, the system shall validate with the SA-017 eligibility function plus these rules, in the organization's timezone: the new end date is a calendar date that differs from the current end of every selected line, is not before today, and is after the start date; and an extension is at most 366 days past the current end (EXN-OQ-02). If any rule fails, then it shall reject with `VALIDATION_FAILED` and a field error. "Today" and the day boundary use the org timezone, never the device's. | unwanted | RNT-06, §5.1 #8 | v1 |
| EXN-003 | While a rental is `active` or `partially_returned`, the system shall let a date change select only lines with status `out`. Lines that are `returned` or `released` shall be shown read-only and never changed. | state | RNT-06 | v1 |

### 4.2 Mapping onto the smart-actions lifecycle

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| EXN-004 | The system shall execute the EXTEND effect **inside the approval transaction**: the date change commits in the same transaction as `action.approve` (or as the auto-approved creation) and never as a separate later step. This **confirms SA-OQ-03 and SA-031**. EXTEND has no assignee, no `assigned` or `executing` state and no `verified` state. Appendix B rows B22 and B23 apply. | ubiquitous | ACT-01, ACT-04, §5.1 #9 | v1 |
| EXN-005 | When `rental.amendDates.propose` is submitted, the system shall create the EXTEND action through the lifecycle service (B2..B5): from nothing, or from an existing `requested` action. `action.propose` shall not be a separate entry for type EXTEND; the type picker hands off to the extend sheet (§5.z). The entry from an existing `requested` action is v1.x: a `requested` EXTEND only comes from the customer request (EXN-022). (amended 2026-12-01, slice audit) | event | RNT-06, ACT-01 | v1 |
| EXN-006 | The system shall register `rental.amendDates.approve` as a thin online-only alias of `action.approve` for EXTEND actions. One call checks both `action.approve` and `rental.amendDates.approve`, runs the effect once, writes one `command_log` entry and returns the same result. For any other action type it shall return `INVALID_TRANSITION`. | ubiquitous | RNT-06, ACT-04 | v1 |
| EXN-007 | Where the approval evaluation says approval is not required, the system shall create the action `approved` with approver `system` and reason `point_off` or `below_threshold`, apply the date change in the same transaction, move it to `completed` with `outcome_code = dates_extended` (or `dates_shortened`), and append `auto_approved` and `effect_recorded` events. If the change fails, no action shall be created from nothing; an existing `requested` action stays `requested`. | optional | RNT-06, ACT-04 | v1 |
| EXN-008 | When a date change is proposed, the system shall evaluate the approval point "extension" (WSP-023) with the SA-022 function, using the **absolute value of the price delta** as the amount. Approval is required only if the point is on and, when a threshold is set, the absolute delta in paise is greater than or equal to it. Shortening is evaluated the same way, because a lower price is a money effect. The policy version shall be recorded on the revision. | event | RNT-06, ACT-04 | v1 |
| EXN-009 | When `action.approve` or `rental.amendDates.approve` runs, the system shall recompute the price delta in the transaction. If it differs from the snapshot the proposer and approver saw, then it shall reject with `STALE_STATE`, change nothing, and return the new delta. | unwanted | RNT-06, FIN-02 | v1 |
| EXN-010 | If the caller proposed the pending EXTEND, or converted the customer's `requested` action into the proposal, then the system shall reject approval with `FORBIDDEN` and reason `separation_of_duties` (SA-025). A customer request made through a link is not a user and does not count as the proposer. The only exception is the solo-owner approval of WSP-053..055: an `owner` who is the only active member able to approve this EXTEND may approve their own proposal when the command carries `soloApproval { reason, confirmed: true }` (reason 10 to 200 characters); without it they get `FORBIDDEN` with `solo_eligible: true`, and the approval is flagged `self_approved` (WSP-054). (amended 2026-10-29, Wave 7; D-1, H-31) The clauses on a converted customer request and on a link request are v1.x, with EXN-022 and EXN-029. (amended 2026-12-01, slice audit) | unwanted | ACT-04, WSP-024 | v1 |

### 4.3 Price delta

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| EXN-011 | When the user changes lines or the new end date, the system shall call `pricing.preview` (read) and show, per line and in total, the **delta** = price for the new period minus price for the current period, each computed in **whole billable periods** (H-17) under the price policy pinned at the rental start (GP-001). Amounts shall be integer paise, qualified `estimated`. A zero delta shall read "No price change". A shorten shall read as a reduction. Without `finance.read`, the amounts shall be hidden, not shown as zero (SA-054). For a `monthly` line the price panel shall also list the billing periods to be added or removed, with their dates and post dates, from `added[]` and `removed[]` of the preview (RF-012, RBS-036). (amended 2026-10-29, Wave 7) | event | RNT-06, FIN-02, H-17 | v1 |
| EXN-012 | While the preview is out of date for the current inputs, the system shall mark the figures as stale and keep "Propose" or "Apply" disabled until the preview matches (same rule as GP-040). (amended 2026-10-30, design) The rule applies to the primary whatever its label (EXN-037), and a quick date choice counts as an input change. | state | RNT-06, FIN-02 | v1 |
| EXN-013 | When a line is already overdue (its end date is before today), the system shall show the preview in two parts: the rental periods added, and the change to **estimated** late charges (H-18). The extension turns the days between the old end date and the new end date into ordinary rental periods and shall remove the estimated late charge for those days; late days after the new end date still accrue as estimated. A late charge already posted shall stay untouched and shall be shown as a note; its reversal belongs to `rental-finance` (EXN-OQ-03). For a `monthly` line, an added billing period whose start date has already passed is posted in the same approval transaction as the date change (the catch-up post of RBS-018), so the overdue days are billed as rent at once and not left as an estimate. (amended 2026-10-29, Wave 7) | event | RNT-06, H-18 | v1 |
| EXN-014 | The system shall keep the pinned terms version unchanged when dates change (GP-036), shall not ask the customer to accept again, shall post no ledger entry other than the postings of EXN-042 (amended 2026-10-29, Wave 7: for a `monthly` line these are the added period charges, RBS-018), and shall not change the deposit. It shall show a line "Deposit is not changed here" with a link to the rental's deposit. Deposit effects of a shorten are owned by rental-golden-path and `rental-finance`. | ubiquitous | RNT-06, RNT-09, FIN-02 | v1 |

### 4.4 Effect, conflict and concurrency

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| EXN-015 | When the effect runs, the system shall, in one transaction, lock the selected rental lines, set the new period on every selected line's `held` or `active` reservation, append an amendment record (EXN-021), change the billing schedule of each selected `monthly` line through `rescheduleLine` (RBS-018..020, RBS-026), and complete the action. It shall change **all selected lines or none**, including the schedule change. (amended 2026-10-29, Wave 7) | event | RNT-06, §5.1 #9 | v1 |
| EXN-016 | If the new period of any line overlaps another `held` or `active` reservation of the same unit, then the database exclusion constraint shall refuse it (`23P01`). The system shall roll back, change nothing, and return `409 RESERVATION_CONFLICT` listing each conflicting line and up to 5 alternative eligible units of the same model for the new window (GP-005). It shall give staff only the conflicting rental ID and dates (as GP-039 does) and shall give the customer no information about the other renter. | unwanted | RNT-06, §5.1 #9, §5.2 #9 | v1 |
| EXN-017 | If a conflict happens at approval, then the action shall stay `proposed` (SA-031). If it happens at an auto-approved propose, then no action shall be created from nothing and a `requested` action shall stay `requested`. In both cases the UI shall say plainly that **no dates were changed** and shall show the per-line alternatives. The system shall never confirm two overlapping reservations. | unwanted | RNT-06, §5.2 #9 | v1 |
| EXN-018 | When there is a conflict, the system shall offer per-line alternatives: (a) **Extend only the other lines**, which supersedes the proposal with a new one for the non-conflicting lines (the old action is cancelled with reason `superseded` in the same transaction); (b) **Swap the unit**, which opens a REPLACE proposal (owner: `service-and-replacement`) for that line with the chosen unit preset as the suggested replacement and the extension window as context. It shall never silently change the line set or the unit (EXN-OQ-05). | event | RNT-06, §5.2 #9 | v1 |
| EXN-019 | When a shorten is applied, the system shall shrink each selected line's reservation period in the same transaction and recalculate the price. The freed days shall count as free for eligibility (GP-006) from the moment of commit. A shorten shall fail `VALIDATION_FAILED` if the new end date is before today (EXN-002). | event | RNT-06 | v1 |
| EXN-020 | While a date change races with another write on the same unit or line (a new reservation, a return, a cancel), the system shall let the first commit win. A new reservation that commits first makes the extension fail with `RESERVATION_CONFLICT`; an extension that commits first makes the new reservation fail the same way (ADR-0001). If a selected line is no longer `out` at propose or approve (for example returned meanwhile), the system shall reject with `ACTION_TARGET_INELIGIBLE` and change nothing. | unwanted | RNT-06, §5.1 #9 | v1 |
| EXN-021 | When the effect commits, the system shall append an insert-only amendment record per line (previous end date, new end date, direction, price delta snapshot, action id, approver or `system`, policy version, server time, and for a `monthly` line the id of the schedule version the change created, or none when the period count did not change, RBS-019; amended 2026-10-29, Wave 7). The line's current dates shall be derived from the latest record and shall never be edited in place. The record shall also be an audit entry. | event | RNT-06, FND-06 | v1 |

### 4.5 Customer request

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| EXN-022 | When `extension.request` is submitted on a valid `extension_request` or `recipient_device_page` link, the system shall create an EXTEND action in `requested` with origin `link_request` (B1) for the chosen lines and date. It shall change no date, hold no unit and reserve nothing. The link layer owns the envelope (LNK-022..LNK-026). | event | RNT-06, CUS-04, ACT-01 | v1.x |
| EXN-023 | The customer shall be able to choose one or more devices in their own custody, or "all devices". When devices need different dates, the system shall create **one requested action per distinct date**, in one transaction, and consume at most one link use for the whole submit. | event | RNT-06, CUS-04 | v1.x |
| EXN-024 | If a request has a date not after the line's current end, a date beyond the allowed range, no device selected, or a device not in this link's custody, then the system shall reject with `VALIDATION_FAILED` (or `LINK_INVALID` for scope) and shall not consume a use (LNK-025). | unwanted | CUS-04, §5.1 #10 | v1.x |
| EXN-025 | If a selected line already has an open EXTEND (conflict group `term`), then the system shall reject the submit with `DUPLICATE_OPEN_ACTION`, mapped on the link page to "Already requested. See status below" (`lnk.action.alreadyRequested`), and shall not consume a use. | unwanted | CUS-04, SA-019 | v1.x |
| EXN-026 | If the link is revoked, expired or used, including while the page is open or a submit is in flight, then the system shall return `LINK_INVALID`, save nothing, create no action, and move the page to the neutral invalid state (LNK-031). | unwanted | CUS-04, §5.2 #11 | v1.x |
| EXN-027 | The request page shall show for each device only its model, the last four characters of its serial and the current due date in the org timezone, and shall offer a date field and a send control. It shall contain no price, no availability or latest-date hint, no other renter, no staff name, no message box or free-text field (LNK-040, LNK-043). | ubiquitous | CUS-04, scope-and-guardrails §2 | v1.x |
| EXN-028 | When `extension.decline` is submitted for a `requested` EXTEND with a customer-facing reason code (`unit_unavailable`, `not_approved`, `return_required`; §5.z), the system shall move it to `cancelled` with cancel reason `declined` and send the declined notice. `proposed` actions are declined with `action.reject` instead and the same notice is sent when the origin is `link_request`. | event | RNT-06, ACT-02 | v1.x |
| EXN-029 | When an operator opens a `requested` EXTEND, the system shall let them narrow the lines and change the end date before submitting `rental.amendDates.propose` for that action. The action id and `requested` origin stay, and the timeline records the change. A different date from the customer's shall be shown as "Different from the request". | event | RNT-06, ACT-01 | v1.x |

### 4.6 Notices and languages

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| EXN-030 | When an EXTEND completes (approved, or auto-approved) or is declined, the system shall write an `action.state_changed` outbox record carrying typed fields only: decision, rental, device model and last four serial characters, previous end date, new end date, decline reason code. `notifications` sends a fixed `action_status_changed` template; the content contains no free text. A date change the operator proposed without any customer request shall send the same notice. The decline clause and its reason code are v1.x, with EXN-028; in v1 the outbox record is written (one insert in the approval transaction) and **no email is sent**; the `action_status_changed` email is sent from v1.x, with EXN-031 and the other `action_status_changed` cases (SA-053, SVC-031), and until then staff tell the customer directly (EXN-OQ-11, decided 2026-12-01; notifications NTF-057). (amended 2026-12-01, slice audit; founder-accepted 2026-12-01) | event | RNT-06, COM-02 | v1 |
| EXN-031 | When the notice is sent, the system shall resolve the recipient at **send time** from the active verified contact version (CUR-020). If there is none, then it shall not send, and the open-requests panel and the rental shall show "No verified contact" so the operator can tell the customer another way. | unwanted | RNT-06, CUS-03 | v1.x |
| EXN-032 | The system shall render the request page and the notice in the contact's preferred locale, falling back to the org default and then `en-IN` (vocabulary §14), in all 7 locales. Dates shall be formatted from the calendar date in the **org timezone** with Latin digits and the locale's month names, and the page shall name the timezone. A change of locale shall change no data. | ubiquitous | RNT-06, H-24 | v1.x |

### 4.7 Authorization, isolation, scope

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| EXN-033 | The system shall check `can()` before anything else for `rental.amendDates.propose`, `rental.amendDates.approve` and `extension.decline`, and the link scope for `extension.request`. `warehouse` and `technician` shall get `FORBIDDEN`. A revoked permission shall take effect on the next request. The `extension.request` link-scope check and `extension.decline` are v1.x, with EXN-022 and EXN-028. (amended 2026-12-01, slice audit) | ubiquitous | RNT-06, §9.2 | v1 |
| EXN-034 | The system shall isolate extension data by `org_id` with forced row-level security. A request for another organization's action, rental or line shall return `404 NOT_FOUND`. A link shall only ever create actions in the organization and for the lines it was issued for (LNK-022). | ubiquitous | §9.2 | v1 |
| EXN-035 | The system shall expose no API or UI for extension notes, comments, counter-offers, auto-extend rules, priority, SLA timers or request categories. | ubiquitous | scope-and-guardrails §2 | v1 |

### 4.8 UI behaviour

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| EXN-036 | Where the extensions route is registered, the due list rows (GP-050), the rental detail page and the open-requests panel shall open the extend sheet (EXN-S01) with the rental and line preselected, for users with `rental.amendDates.propose`. (amended 2026-10-30, design) The Home "Needs you" row "Extension requested" (a `requested` EXTEND, HOM) shall open EXN-S01 **over Home**, preset with the request's lines and date; closing or finishing it returns to Home with its place kept. The open-requests panel entry and the Home "Extension requested" row are v1.x, with EXN-040 and EXN-022; in v1 the sheet opens from the due list and the rental detail. (amended 2026-12-01, slice audit) | optional | RNT-08, RNT-06 | v1 |
| EXN-037 | The extend sheet shall show the selectable `out` lines, one new end date, the price delta (EXN-011), the approval preview ("Will be applied now" or "Needs approval (policy version N)"), and the overdue split when it applies. It shall have one primary action. A shorten shall use `ConfirmDangerous` with the consequence text before it is submitted. On `RESERVATION_CONFLICT` it shall keep all inputs, state that no dates were changed and show `ConflictAlternatives` per line. (amended 2026-10-30, design) The primary shall name the outcome from the approval preview: "Extend to {date}" or "Ask approval to extend"; for a shorten "Shorten to {date}" or "Ask approval to shorten", each behind `ConfirmDangerous`. The label is a preview: the server decides (EXN-008) and the result states what happened ("Dates changed" or "Sent for approval"). The date field shall offer quick choices: "+1 week" and "+1 month" counted from the latest current end of the selected lines in the org timezone (a month later is the same day number in the next month, or that month's last day when it is shorter), the customer's requested date when the sheet came from a request, and "Pick a date…"; a choice outside EXN-002's range is not shown. The conflict is shown inline under each conflicting line ("{unit} is reserved from {date} ({rental}).") with its alternatives (EXN-018). The quick choice of the customer's requested date is v1.x, with EXN-022. (amended 2026-12-01, slice audit) | ubiquitous | RNT-06, §3.4 | v1 |
| EXN-038 | (Mobile part is v1.x, EXN-OQ-12; the web rule is v1.) While offline, the system shall disable propose, approve, decline and apply with `common.offline.needsConnection`; the mobile app still shows the rental's dates and the history. These commands are online-only (CMD-004) and are never queued. | state | §3.4, ADR-0004 | v1 |
| EXN-039 | The approval review (SA-S04) for an EXTEND shall show, with `FieldDiff`, the previous and new end date per line, the delta, the policy reason and, when present, the "Different from the request" marker. Changed fields are marked by icon and text. The "Different from the request" marker is v1.x, with EXN-029. (amended 2026-12-01, slice audit) | ubiquitous | RNT-06, ACT-04 | v1 |
| EXN-040 | The open-requests panel (EXN-S03) shall list only `requested` and `proposed` EXTEND actions of that rental (on Home, one row per open request, X03), computed from action state. It shall offer "Review" and "Decline" only; it shall have no assign, snooze, priority or notes. | ubiquitous | RNT-06, RNT-08 | v1.x |
| EXN-041 | The request page shall fit 360–480px in one column, with controls of at least 44px, a visible state for each request (EXN-S02), and the status labels "Extension requested, waiting for approval", "Extended to {date}" and "Not approved" (LNK-042). Every state change shall be announced in a polite live region. | ubiquitous | CUS-04, §9.4 | v1.x |
| EXN-042 | When the EXTEND effect runs (on `action.approve`, `rental.amendDates.approve` or an auto-approved creation), the system shall call rental-finance `postExtensionDelta` in the same transaction with the per-line delta of EXN-009. For a `daily` or `weekly` line, a positive delta posts a `charge_posted` entry of kind `extension`, and a negative delta (a shorten) posts a partial `reversal` of the rent entry and never edits it; the posting takes effect from the new period's start, that is the day after the old end date (H-25, RF-018). For a `monthly` line, `postExtensionDelta` calls `rescheduleLine` (RBS-018..020): a positive delta adds billing periods of kind `extension` from the schedule anchor, each taking effect from **the start of the first added period** onward (the same date as the day after the old end only when the old end is the last day of a period); an added period whose start date is today or earlier posts in this transaction, and later ones post on their own start dates (RF-056); a negative delta supersedes unposted periods and posts no partial reversal. A zero delta posts nothing. If the posting or the schedule change fails, the dates, the amendment record and the approval all roll back and the action stays `proposed`. (amended 2026-10-29, Wave 7) | event | RNT-06, FIN-02, H-25, RNT-13 | v1 |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md); this spec does not restate the envelope. State-changing commands carry `expected_version` (SA-006).

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `rental.amendDates.propose` | online-only | `rental.amendDates.propose` | Creates an EXTEND `proposed`; or `approved → completed` when no approval is needed (date change applied). Converts a `requested` action if given | `VALIDATION_FAILED`, `ACTION_TARGET_INELIGIBLE`, `DUPLICATE_OPEN_ACTION`, `RESERVATION_CONFLICT`, `STALE_STATE`, `FORBIDDEN`, `NOT_FOUND` | EXN-001..003, EXN-005, EXN-007, EXN-008, EXN-015..018, EXN-029 |
| `rental.amendDates.approve` (optional input `soloApproval`, Wave 7) | online-only | `rental.amendDates.approve` and `action.approve` (not proposer, or solo-owner exception WSP-053) | Alias of `action.approve` for EXTEND: `proposed → approved → completed`, dates and billing schedule changed in the same transaction | `FORBIDDEN` (`separation_of_duties`; detail `solo_eligible`), `VALIDATION_FAILED` (solo reason), `STALE_STATE`, `INVALID_TRANSITION`, `RESERVATION_CONFLICT`, `ACTION_TARGET_INELIGIBLE` | EXN-004, EXN-006, EXN-009, EXN-010, EXN-015, EXN-016, EXN-020 |
| `extension.request` (v1.x; amended 2026-12-01, slice audit) | link-api | link scope: purpose `extension_request` or `recipient_device_page` | Creates one `requested` EXTEND per distinct date; consumes one link use (EXN-023) | `LINK_INVALID`, `LINK_OTP_REQUIRED`, `VALIDATION_FAILED`, `DUPLICATE_OPEN_ACTION`, `RATE_LIMITED`, `IDEMPOTENCY_KEY_REUSED` | EXN-022..027 |
| `extension.decline` (v1.x; amended 2026-12-01, slice audit) | online-only | `rental.amendDates.propose` | `requested → cancelled` (reason `declined`); notice queued | `VALIDATION_FAILED`, `INVALID_TRANSITION`, `STALE_STATE`, `FORBIDDEN`, `NOT_FOUND` | EXN-028, EXN-030 |

Reads used: `pricing.preview` (rental-finance, online), `useAction`, `useRental`. `action.approve`, `action.reject`, `action.cancel` are used as registered by smart-actions.

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1 | `rental.amendDates.propose` (online-only), `rental.amendDates.approve` (online-only, alias of `action.approve` for EXTEND), `extension.request` (link-api), `extension.decline` (online-only). The first two and `extension.request` are already reserved names in vocabulary §13. |
| CMD §5.2 errors | **No new code.** `EXTENSION_CONFLICT` is deliberately not added: the exclusion violation is already `409 RESERVATION_CONFLICT` (ADR-0001, `cmd.error.reservationConflict`), which SA-031 and the SDK's "rejected + alternatives" behaviour depend on. The response carries `context: extension`, which selects the EXN copy `exn.error.conflict`. `STALE_STATE` is reused for a changed price delta (EXN-009). `DUPLICATE_OPEN_ACTION` and `ACTION_TARGET_INELIGIBLE` come from smart-actions. |
| Permission keys | None new. `rental.amendDates.propose` and `rental.amendDates.approve` exist in workspace-and-team Appendix A. |
| Copy | `exn.error.conflict`, `exn.error.dateInvalid`, `exn.error.notOut` (see §6.5) |
| `_vocabulary.md` | See §5.z |

### 5.y Design-system requests

- `ConflictAlternatives`: a per-line mode. Each row shows the conflicting line, the reason, and up to two actions ("Use this unit" opening REPLACE; "Leave out of this change"). Today it lists units for a whole reservation (GP-041). If the design system prefers, the per-line rows are a documented pattern; the requirement is the per-line choice.
- `DateRangeField`: single-date mode with a **minimum date** and a **maximum date** and a visible timezone note. Smart-actions already requests single-date mode; this adds `min`/`max`.
- `PriceBreakdown`: a "delta" variant with signed amounts (plus or minus, icon and text) and an `estimated` qualifier on every line. No new visual otherwise.
- `LinkPageShell`: no change, but the `exn.link.` strings must load in the link bundle (§5.z).

### 5.z Cross-spec asks

- **_vocabulary.md (integrator):**
  - Add `action.outcome_code` for EXTEND: `dates_shortened` (alongside `dates_extended`).
  - Add `action.cancel_reason`: `declined` (customer request declined by staff).
  - Add `extension.decline_reason` (customer-facing, translated per locale): `unit_unavailable`, `not_approved`, `return_required`.
  - Confirm `action_status_changed` is the `notice.type` used for extension decisions; no new notice type is needed.
- **smart-actions:**
  - Resolve **SA-OQ-03 as confirmed**: EXTEND is system-executed inside `action.approve`; `rental.amendDates.approve` is an alias and the effect, not a second step (EXN-004, EXN-006).
  - Appendix C, EXTEND eligibility: add rental `partially_returned` (today only `active`), and state that a shorten is the same type with an earlier date. The "no open COLLECT or RETURN on the line" rule stays.
  - SA-S03: the EXTEND option in the type picker opens EXN-S01 instead of the generic form; `action.propose` with type EXTEND is not a separate entry (EXN-005).
  - `requested → proposed` (B4, B5): allow narrowing the line set and changing the end date for EXTEND (EXN-029). SA-003 currently fixes the line set after creation.
  - For EXTEND with origin `link_request`, SA-025 must not treat the link as a proposer (EXN-010).
- **rental-golden-path:** GP-050 and GPT-053: the route to register is `/rentals/:rentalId/extend`. GP-020 rows for overdue lines should show a "Request pending" badge computed from open EXTEND actions. Confirm that a changed end date appears in the due list immediately (GP-051). Consider a new contract-PDF revision after a date change (EXN-OQ-09).
- **secure-links:** load the `exn.link.` namespace in the link bundle (today only `lnk.`, `shl.link.` and `common.`). Add `extension.request` payload (`line_ids[]`, `new_end_date` per group) to the purpose table. Show the extension status label "Extended to {date}" and "Not approved" as fixed statuses (LNK-042).
- **rental-finance:** *(Wave 5, #13: EXN-042 calls `postExtensionDelta` on approval; deltas post from the new period's start, H-25.)* `pricing.preview` must accept `{rental_id, line_ids, new_end_date}` and return per-line before and after, whole periods (H-17), the overdue split (H-18) and the `estimated` qualifier. Own the reversal of a posted late charge after an extension, and the deposit effect of a shorten.
- **service-and-replacement:** REPLACE accepts a preset replacement unit and an optional "reserve until" end date, so that a swap on an extension conflict can be proposed (EXN-018).
- **notifications:** add an `action_status_changed` template for extension decisions (typed fields, 7 locales); resolve recipient at send time (CUR-020).
- **customers:** the contact version must carry `preferred_locale` for notice language, or the notices spec resolves it (vocabulary §14).
- **workspace-and-team:** WSP-023 "extension" point text should say it also covers shortening, and that a threshold compares the absolute price delta.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites and the [app-shell](../app-shell/spec.md) navigation. The sheet opens over rental detail or the due list. The request page is a [secure-links](../secure-links/spec.md) `LinkPageShell`.

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| EXN-S01 | Change dates sheet (extend or shorten) | W (v1), M (v1.x, EXN-OQ-12) | W: `/rentals/:rentalId/extend` (dialog over the current page, including Home). M: sheet over `Rentals/:rentalId` | owner, operations | "Extend to {date}" or "Ask approval to extend" (shorten: "Shorten to {date}" or "Ask approval to shorten") | Due list "Extend" (GP-050); rental detail; EXN-S03 "Review"; Home "Extension requested" row; SA-S03 type picker | EXN-001..003, EXN-005, EXN-007, EXN-011..019, EXN-029, EXN-036..038 |
| EXN-S02 | Customer extension request | L | `/l/<token>` (extension flow inside the device page or an `extension_request` link) | recipient | "Send request" | Device page "Request extension"; `extension_request` link | EXN-022..027, EXN-032, EXN-041 |
| EXN-S03 | Open date requests (panel) | W, M | Section on rental detail; on Home one "Extension requested" row per request (SA-049, HOM) | owner, operations (act); warehouse (read, no actions) | "Review" | Rental detail; Home; due list badge | EXN-029, EXN-031, EXN-040 |
| EXN-S04 | Decline request (dialog) | W, M | Over EXN-S03 or SA-S04 | owner, operations | "Decline request" | EXN-S03 "Decline"; SA-S04 reject for link-origin EXTEND | EXN-028, EXN-030, EXN-038 |

The approval decision itself is [SA-S04](../smart-actions/spec.md); this spec supplies its EXTEND block (EXN-039).

Slice (amended 2026-12-01, slice audit): EXN-S01 is v1 on the web; EXN-S02, EXN-S03 and EXN-S04 are v1.x, with EXN-022…029, EXN-040 and EXN-041. The mobile EXN-S01 (propose on the phone) is v1.x (EXN-OQ-12, decided 2026-12-01); on the phone an owner approves a pending EXTEND through the smart-actions approval sheet (EXN-039).

### 6.2 Per-screen spec

#### EXN-S01 Change dates sheet

- **Purpose:** *What's next* and *what changed*: decide a new end date, see the money, and know it will not collide.
- **Content priority:**
  1. Header: rental, customer, current end date; overdue label if the line is overdue
  2. Lines (`out` only, checkboxes, current end date, unit): all selected by default; returned lines shown read-only
  3. New end date: quick choices "+1 week", "+1 month", the requested date (when from a request) and "Pick a date…" (EXN-037); one date for all selected lines ("Different date per line" is not offered, create a second change instead)
  4. Price delta (`PriceBreakdown` delta variant): periods added or removed, signed amount, `estimated`; overdue split when it applies; "Deposit is not changed here"
  5. Approval preview: "Will be applied now" or "Needs approval (policy version N)"
  6. If it came from a customer request: "Requested by the customer: {date}" and "Different from the request" when changed
  7. Conflict (only after a conflict): "No dates were changed", and under each conflicting line its reason and alternatives ("Extend the other laptops only", "Swap {unit} for {other}")
- **Primary (amended 2026-10-30, design, EXN-037):** "Extend to {date}" when the preview says no approval is needed; "Ask approval to extend" when it does; for a shorten "Shorten to {date}" or "Ask approval to shorten", behind `ConfirmDangerous`. Secondary: "Decline request" (when it came from a request, opens EXN-S04), Cancel. Opened from the Home row, the dialog sits over Home and closing it returns there (EXN-036).
- **Errors inline:** `VALIDATION_FAILED` per field; `RESERVATION_CONFLICT` with `ConflictAlternatives`; `ACTION_TARGET_INELIGIBLE` (line returned meanwhile) with the line; `DUPLICATE_OPEN_ACTION` with link to the open action; `STALE_STATE` banner.
- **Data:** `useRental(id)`, `usePricePreview(...)` (`pricing.preview`), `evaluateApproval(...)` (preview only; the server decides). Commands: `rental.amendDates.propose`, `extension.decline`.

```
Web EXN-S01 (dialog, lg+; over Home when opened from the "Extension requested" row)
┌ Change dates · R-1042 · Northwind Tech ─────────────────────────────────────────┐
│ Riya Sharma asked for 28 Feb 2027.                                               │
│ New end date  (+1 week) (+1 month) (Till 28 Feb ✓) (Pick a date…)                │
│               Dates are in India time                                            │
│ Laptops (out)                     Current end                                    │
│ [x] GL-000233 Dell Latitude 5440   31 Jan                                        │
│     ⚠ No dates were changed. GL-000233 is reserved from 15 Feb (R-1051).         │
│       [ Extend the other laptops only ]  [ Swap GL-000233 for GL-000244 ]        │
│ [x] GL-000241 Dell Latitude 5440   31 Jan                                        │
│ [ ] GL-000250 returned 20 Jan (read only)                                        │
│ ┌ Price change (estimated) ─────────────┐ ┌ Approval ───────────────────────────┐ │
│ │ 2 laptops × 1 more month   + ₹3,000.00│ │ ⚠ Needs approval (policy version 3) │ │
│ │ Deposit is not changed here           │ └─────────────────────────────────────┘ │
│ └───────────────────────────────────────┘                                          │
│ [ Decline request ]                    [ Cancel ]  [ ■ Ask approval to extend ]   │
└──────────────────────────────────────────────────────────────────────────────────┘
```

#### EXN-S02 Customer extension request

- **Purpose:** *What's next* for the customer: ask for more time with a date, nothing more.
- **Content priority:**
  1. Operator name and title "Request more time"
  2. Devices in custody: model, last four serial characters, current due date; "All devices" and per-device checkboxes
  3. One date field with the timezone name; if devices need different dates, the page offers "Add another date" (up to the number of devices)
  4. "Send request" (primary)
  5. Request status per device (fixed labels, LNK-042)
- **Done state:** "Your extension request was sent. {org} will confirm." The page shows no price and no promise.
- **Invalid state:** neutral page, no data (revoked, expired, used).
- **Data:** `link.resolve`, `extension.request`. The page never shows data outside the link scope.

```
Link EXN-S02 (360–480px)
┌──────────────────────────────┐
│ Northwind Rentals       हिन्दी ▾│
│ Request more time            │
│ Your devices                 │
│ [x] All devices              │
│ [x] Dell Latitude …4Q3       │
│     Due 31 Jan 2027          │
│ [x] Dell Latitude …7K2       │
│     Due 31 Jan 2027          │
│ New return date              │
│ [ 28 Feb 2027        ▾ ]     │
│ Dates are in India time (IST)│
│ [      Send request       ]  │
│ Extension requested, waiting │
│ for approval (other device)  │
└──────────────────────────────┘
```

#### EXN-S03 Open date requests (panel)

- **Purpose:** *What's next* and *what changed* on one rental.
- **Content priority:**
  1. Rows: lines (count and models), requested date, state (`requested` "Needs review" or `proposed` "Waiting for approval"), age, "No verified contact" flag (EXN-031)
  2. "Review" opens EXN-S01 with the request preset; for `proposed` rows by someone else, "Review approval" opens SA-S04
  3. "Decline" (EXN-S04)
- **Empty:** nothing is rendered on the rental page. On Home, the count tile follows SA-049.
- **Data:** `useActions({rentalId, type: EXTEND, states: [requested, proposed]})`.

#### EXN-S04 Decline request

- **Content:** a `Select` of the three customer-facing reasons (typed, translated), a read-only preview line "The customer will be told: {reason text} in {language}", and a primary "Decline request" under `ConfirmDangerous`. No free text.
- **Data:** `extension.decline`.

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| S01 container | `Dialog` | bottom sheet substitute (DS table) | `DetailLayout` | Sheet on mobile |
| S01 header, rental links | `Card` | `Card` | `RecordHeader` | Overdue label via `StateBadge` |
| S01 line list | `Checkbox` | `Checkbox` | `AssetCard` (compact), `RecordList` | Only `out` lines enabled |
| S01 new end date | `ToggleGroup` chips + `Calendar` in `Popover` | chips + native picker | `DateRangeField` (single-date, min/max), `OrgDate` | Quick choices (+1 week, +1 month, requested date, Pick a date…; EXN-037); org timezone note |
| S01 price delta | `Table` | `Card` rows | `PriceBreakdown` (delta), `MoneyAmount` | `estimated` qualifier; hidden without `finance.read` |
| S01 approval preview | `Alert` | `Alert` | `ApprovalBanner` | Preview only |
| S01 conflict alternatives | — | — | `ConflictAlternatives` (per line, inline under the line) | DS request §5.y |
| S01 primary and secondary | `Button` | `Button` | `PrimaryActionBar`, `DisabledReason` | One primary named for the outcome (EXN-037, DS-027) |
| S01 shorten confirm | `AlertDialog` | `AlertDialog` | `ConfirmDangerous` | Consequence text |
| S02 page | — (link app) | — | `LinkPageShell` | 7 locales |
| S02 device list and dates | `Checkbox`, `Input` date | native date | `AssetCard` (compact), `DateRangeField` (single-date), `OrgDate` | |
| S02 send | `Button` | — | `PrimaryActionBar` | |
| S02 request status | `Badge` | — | `StatusChip` | Icon plus text |
| S02 invalid, done, offline | — | — | `EmptyState`, `ErrorState`, `OfflineBanner` | Shared with LNK-S01 |
| S03 panel | `Card` | `Card` | `RecordList`, `StateBadge`, `CountTile` (Home) | No new composite |
| S03 flag "No verified contact" | `Badge` | `Badge` | `StatusChip` | Icon plus text |
| S04 dialog | `AlertDialog` | `AlertDialog` | `ConfirmDangerous` | |
| S04 reason | `Select` | `Select` | — | Typed codes only |
| Approval block in SA-S04 | `Table` | `Card` rows | `FieldDiff` (smart-actions request) | EXN-039 |
| Loading, empty, error, stale | — | — | `LoadingSkeleton`, `EmptyState`, `ErrorState`, `StaleLabel` | |

Screen coverage: EXN-S01 ✓ EXN-S02 ✓ EXN-S03 ✓ EXN-S04 ✓ (all use the rows above).

### 6.4 States matrix

`n/a` = not applicable. The commands in this spec are online-only or link-api, so **Queued** is `n/a` everywhere (CMD-004). Copy keys are in §6.5.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| EXN-S01 | `LoadingSkeleton` lines | n/a | n/a | form with lines, preview | preview marked stale `exn.sheet.previewStale` | read-only; Apply and Propose disabled `common.offline.needsConnection` | "Saving…" | n/a | toast `exn.sheet.applied` or `exn.sheet.proposed` → rental detail | `VALIDATION_FAILED` per field `exn.error.dateInvalid`; `ACTION_TARGET_INELIGIBLE` → `exn.error.notOut`; `DUPLICATE_OPEN_ACTION` → `sa.error.duplicateOpen`; `STALE_STATE` → `cmd.error.staleState` | `RESERVATION_CONFLICT` → `exn.error.conflict` + `ConflictAlternatives` | Extend hidden for warehouse, technician | Primary until lines, date and fresh preview are valid `exn.sheet.disabled.*` | `exn.error.generic` |
| EXN-S02 | `shl.link.loading` | n/a (device list from custody; empty uses `lnk.device.empty.title`) | n/a | device list, date field | n/a (fetched fresh on open) | `shl.link.offline`; Send disabled | "Sending…" `exn.link.sending` | n/a (link-api is never queued) | done page `exn.link.done.title` | `VALIDATION_FAILED` → `exn.link.error.date`; `DUPLICATE_OPEN_ACTION` → `lnk.action.alreadyRequested`; `RATE_LIMITED` → `lnk.error.rateLimited`; `LINK_OTP_REQUIRED` → code step | n/a | n/a (the page shows only own devices) | Send until a device and a valid date are chosen `exn.link.disabled.choose` | `LINK_INVALID` → neutral invalid page `shl.link.invalid.*` |
| EXN-S03 | `LoadingSkeleton` rows | renders nothing | n/a | request rows | `StaleLabel` | read from replica; Review and Decline disabled `common.offline.needsConnection` | n/a | n/a | row updates | `INVALID_TRANSITION` → `cmd.error.invalidTransition` | n/a | hidden without `action.read`; warehouse sees rows without actions | own proposal: Review approval disabled `sa.approval.proposerReason` | `ErrorState` |
| EXN-S04 | n/a | form, reason empty | n/a | form | n/a | Decline disabled `common.offline.needsConnection` | "Declining…" | n/a | toast `exn.decline.done` | `INVALID_TRANSITION` → `cmd.error.invalidTransition`; `STALE_STATE` → `cmd.error.staleState` | n/a | hidden without `rental.amendDates.propose` | Decline until a reason is chosen | `exn.error.generic` |

### 6.5 Copy

All keys sentence case. Hindi text may need 40% more room. Dates are `OrgDate` values in the org timezone; no string concatenation; plurals by ICU. Error copy reuses `cmd.error.*` where the code is not new. Link strings live under `exn.link.` and must be translated into all 7 locales (`en-IN`, `hi-IN`, `te-IN`, `ta-IN`, `kn-IN`, `mr-IN`, `bn-IN`) before release.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `exn.sheet.title` | Change dates | S01 heading | 24 | — |
| `exn.sheet.titleFor` | Extend {rental} to {date}? | Heading once a date is chosen | 40 | `rental`, `date` |
| `exn.sheet.lines` | Devices that are out | Section label | 30 | — |
| `exn.sheet.lineReadOnly` | Returned {date}. Not changed. | Returned line | 40 | `date` |
| `exn.sheet.currentEnd` | Current end {date} | Column | 24 | `date` |
| `exn.sheet.newEnd` | New end date | Field label | 20 | — |
| `exn.sheet.timezone` | Dates are in {timezone} | Under the date | 40 | `timezone` |
| `exn.sheet.requested` | Requested by the customer: {date} | Request context | 50 | `date` |
| `exn.sheet.differs` | Different from the request | Marker, with icon | 30 | — |
| `exn.sheet.delta.add` | {units, plural, one {# unit} other {# units}} × {periods, plural, one {# more period} other {# more periods}} | Price row | 60 | `units`, `periods` |
| `exn.sheet.delta.remove` | {units, plural, one {# unit} other {# units}} × {periods, plural, one {# period less} other {# periods less}} | Price row, shorten | 60 | `units`, `periods` |
| `exn.sheet.delta.none` | No price change | Zero delta | 20 | — |
| `exn.sheet.delta.estimated` | Estimated | Qualifier badge | 12 | — |
| `exn.sheet.delta.lateRemoved` | Estimated late charge reduced by {amount} | Overdue split | 50 | `amount` (MoneyAmount) |
| `exn.sheet.delta.lateKept` | Late charge already posted stays. Ask finance to review it. | Note | 70 | — |
| `exn.sheet.deposit` | Deposit is not changed here | Note with link | 35 | — |
| `exn.sheet.approval.now` | Will be applied now | Preview | 30 | — |
| `exn.sheet.approval.needed` | Needs approval (policy version {n}) | Preview | 40 | `n` |
| `exn.sheet.previewStale` | Price is out of date. Refreshing… | Stale | 40 | — |
| `exn.sheet.disabled.lines` | Choose at least one device | Disabled reason | 30 | — |
| `exn.sheet.disabled.date` | Choose a new end date | Disabled reason | 30 | — |
| `exn.sheet.disabled.preview` | Waiting for the price | Disabled reason | 30 | — |
| `exn.sheet.extendTo` | Extend to {date} | Primary, no approval needed (EXN-037) | 30 | `date` |
| `exn.sheet.askApprovalExtend` | Ask approval to extend | Primary, approval needed | 30 | — |
| `exn.sheet.shortenTo` | Shorten to {date} | Primary for a shorten, no approval needed | 30 | `date` |
| `exn.sheet.askApprovalShorten` | Ask approval to shorten | Primary for a shorten, approval needed | 30 | — |
| `exn.sheet.chip.week` | +1 week | Quick date choice | 12 | — |
| `exn.sheet.chip.month` | +1 month | Quick date choice | 12 | — |
| `exn.sheet.chip.requested` | Till {date} | Requested date choice (from a request) | 20 | `date` |
| `exn.sheet.chip.pick` | Pick a date… | Opens the calendar | 16 | — |
| `exn.sheet.askedFor` | {name} asked for {date}. | Request context line | 50 | `name`, `date` |
| `exn.sheet.applied` | Dates changed | Toast | 20 | — |
| `exn.sheet.proposed` | Sent for approval | Toast | 24 | — |
| `exn.sheet.shortenConfirm.title` | Shorten to {date}? | `ConfirmDangerous` | 30 | `date` |
| `exn.sheet.shortenConfirm.body` | The rental ends earlier and the estimated price goes down. Freed days can be booked by others at once. | Consequence | 120 | — |
| `exn.error.conflict` | No dates were changed. {count, plural, one {# device is} other {# devices are}} reserved for someone else in that period. | Conflict banner | 90 | `count` |
| `exn.error.conflictLine` | {unit} is reserved from {date} ({rental}). | Staff-only detail | 60 | `unit`, `date`, `rental` |
| `exn.error.dateInvalid` | Choose a date after the current end, not in the past, within one year. | Field error | 70 | — |
| `exn.error.notOut` | {unit} is no longer out. Nothing was changed. | Ineligible | 50 | `unit` |
| `exn.error.generic` | Something went wrong. Nothing was changed. | Fallback | 45 | — |
| `exn.alt.others` | Extend the other laptops only | Alternative button | 30 | — |
| `exn.alt.swap` | Swap {unit} for {other} | Alternative button | 40 | `unit`, `other` |
| `exn.alt.swapHint` | Opens a replacement for approval. | Hint | 40 | — |
| `exn.panel.title` | Date requests | S03 heading | 20 | — |
| `exn.panel.row.requested` | {count, plural, one {# device} other {# devices}} to {date}. Needs review. | Row | 60 | `count`, `date` |
| `exn.panel.row.proposed` | {count, plural, one {# device} other {# devices}} to {date}. Waiting for approval. | Row | 60 | `count`, `date` |
| `exn.panel.review` | Review | Button | 10 | — |
| `exn.panel.decline` | Decline | Button | 10 | — |
| `exn.panel.noContact` | No verified contact. Tell the customer another way. | Flag | 55 | — |
| `exn.decline.title` | Decline this request? | S04 | 30 | — |
| `exn.decline.reason` | Reason to tell the customer | Select label | 30 | — |
| `exn.decline.reason.unit_unavailable` | The device is booked for someone else | Reason | 50 | — |
| `exn.decline.reason.not_approved` | The request was not approved | Reason | 50 | — |
| `exn.decline.reason.return_required` | Please return the device by the current date | Reason | 55 | — |
| `exn.decline.preview` | The customer will be told: {text} | Preview, in the contact's language | 80 | `text` |
| `exn.decline.done` | Request declined | Toast | 20 | — |
| `exn.link.title` | Request more time | S02 heading | 24 | — |
| `exn.link.allDevices` | All devices | Checkbox | 16 | — |
| `exn.link.device` | {model}, ends in {serial4} | Device row | 40 | `model`, `serial4` |
| `exn.link.due` | Due {date} | Row | 20 | `date` |
| `exn.link.newDate` | New return date | Field label | 20 | — |
| `exn.link.timezone` | Dates are in {timezone} | Hint | 40 | `timezone` |
| `exn.link.addDate` | Add another date | Secondary | 24 | — |
| `exn.link.send` | Send request | Primary | 16 | — |
| `exn.link.sending` | Sending… | Pending | 12 | — |
| `exn.link.disabled.choose` | Choose a device and a date | Disabled reason | 35 | — |
| `exn.link.error.date` | Choose a date after the current due date. | Field error | 50 | — |
| `exn.link.done.title` | Your extension request was sent. {org} will confirm. | Done body | 70 | `org` |
| `exn.link.status.requested` | Extension requested, waiting for approval | Status label | 45 | — |
| `exn.link.status.extended` | Extended to {date} | Status label | 30 | `date` |
| `exn.link.status.declined` | Not approved | Status label | 20 | — |
| `exn.notice.approved.subject` | Your return date is now {date} | Email subject, per locale | 50 | `date` |
| `exn.notice.approved.body` | {org} has extended {model} (ends in {serial4}) to {date}. | Email body | 90 | `org`, `model`, `serial4`, `date` |
| `exn.notice.shortened.body` | {org} has changed the return date of {model} (ends in {serial4}) to {date}. | Email body, shorten | 90 | same |
| `exn.notice.declined.subject` | Your extension request | Email subject | 40 | — |
| `exn.notice.declined.body` | {org} could not extend {model} (ends in {serial4}). {reason} | `reason` is one of the three reason texts, in the contact's language | 140 | `org`, `model`, `serial4`, `reason` |

### 6.6 Accessibility checklist

Applies to each of EXN-S01, EXN-S02, EXN-S03 and EXN-S04.

- [ ] Focus order is defined: S01 lines, date, preview, approval, alternatives, primary. S02 devices, date, send. S03 rows, Review, Decline. S04 reason, confirm.
- [ ] Every action is reachable by keyboard (web); the date field accepts typed dates as well as the calendar.
- [ ] Accessible names: `aria-*` (web) / `accessibilityLabel` (mobile) for each checkbox ("Select {unit}"), the date field, and signed price amounts ("plus 3,000 rupees, estimated").
- [ ] Status changes (preview refreshed, conflict found, request sent, request declined) are announced in a polite live region.
- [ ] Touch targets ≥ 48dp (mobile); ≥ 24px on web, 44px for primary actions and all S02 controls.
- [ ] Colours come from tokens only; contrast passes in every locale font.
- [ ] State is never shown by colour alone: conflict, "Different from the request", and signed amounts carry icon and text.
- [ ] Reduced motion is respected.
- [ ] Text scales to 200% without clipping; Hindi (+40%) and Telugu, Tamil, Kannada, Bengali scripts do not clip.
- [ ] Errors are associated with their fields (`aria-describedby`); the conflict banner takes focus.
- [ ] Scanning has a manual alternative: not applicable, no scanning in this spec.
- [ ] A signature has a typed-name alternative: not applicable, no signature in this spec.

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| EXN-S01 | Dialog, two columns (price and approval side by side) | Dialog, two columns | Dialog, one column | Full-height sheet, one column | n/a | Full-height sheet, `PrimaryActionBar` pinned | Sheet, `PrimaryActionBar` pinned |
| EXN-S02 | n/a | n/a | n/a | n/a | One column, 44px controls, language picker in the header | n/a | n/a |
| EXN-S03 | Card on the right of rental detail | Card, full width | Card, full width | Card | n/a | Stacked rows | Stacked rows |
| EXN-S04 | Alert dialog | Alert dialog | Alert dialog | Full-width alert dialog | n/a | Bottom alert | Bottom alert |

### 6.8 Offline and permission variants

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| EXN-S01 | No (read-only view of dates) | The primary (Extend to / Ask approval to extend / Shorten to / Ask approval to shorten), Decline request | full | full (approval by someone else) | hidden | hidden |
| EXN-S02 | No (link page needs a connection; nothing is queued) | Send request (page shows `shl.link.offline`) | n/a (recipient) | n/a (recipient) | n/a (recipient) | n/a (recipient) |
| EXN-S03 | Read from the replica | Review, Decline | full | full | read-only | hidden |
| EXN-S04 | No | Decline request | full | full | hidden | hidden |

### 6.9 Instrumentation

Funnel events without personal data: `exn.request.sent`, `exn.sheet.opened`, `exn.proposal.sent`, `exn.applied`, `exn.conflict.shown`, `exn.alternative.chosen`, `exn.declined`. Properties: platform, direction, number of lines, whether approval was needed, locale. Used for the activation funnel and for the share of extensions that conflict (PRD §8.1).

## 7. Acceptance tests

Tools: Vitest, Testcontainers (Postgres with `btree_gist`), Playwright (web), Maestro (mobile), axe (a11y).

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| EXT-001 | unit | **Given** lines with current ends 31 Jan **when** the new date is 28 Feb, 15 Jan, or 31 Jan **then** the first is an extension, the second a shorten, the third is rejected with `VALIDATION_FAILED`. A mixed selection with different current ends and one date that is later for one line and earlier for another is rejected. | EXN-001, EXN-002 |
| EXT-002 | unit | **Given** org timezone `Asia/Kolkata` and a server clock of 23:30 UTC on 4 Nov (05:00 IST on 5 Nov) **when** a shorten to 4 Nov is validated **then** it is rejected as before today. **When** the new date is exactly org today **then** it is valid. **And** a date more than 366 days past the current end is rejected. | EXN-002 |
| EXT-003 | integration | **Given** a `partially_returned` rental with 2 `returned` and 3 `out` lines **when** the sheet data is loaded and a change is proposed with a returned line in the payload **then** only the 3 `out` lines are selectable and the proposal is rejected with `ACTION_TARGET_INELIGIBLE`. | EXN-003 |
| EXT-004 | integration | **Given** an EXTEND with approval required **when** `action.approve` runs **then** the action goes `proposed → approved → completed` with two events, no `assigned` or `executing` event exists, and the dates change in the same transaction (B22). | EXN-004 |
| EXT-005 | integration | **Given** a `requested` action and a new rental **when** `rental.amendDates.propose` is called (converting and creating) **then** it reaches `proposed` or `completed` per policy; **and** `action.propose` with type EXTEND is refused. (amended 2026-12-01, slice audit: the converting case is v1.x) | EXN-005 |
| EXT-006 | integration | **Given** a `proposed` EXTEND and a user holding both keys **when** `rental.amendDates.approve` is called **then** the result and `command_log` match `action.approve`; for a REPLACE action it returns `INVALID_TRANSITION`; a user with only `action.approve` gets `FORBIDDEN`. | EXN-006, EXN-033 |
| EXT-007 | integration | **Given** the extension point off **when** the operator applies a change **then** the action is created `approved` by `system` with reason `point_off`, dates change, state is `completed`, `outcome_code = dates_extended`. **Given** a conflict **then** no action exists. **Given** a `requested` action and a conflict **then** it stays `requested`. (amended 2026-12-01, slice audit: the clause on a `requested` action is v1.x) | EXN-007, EXN-017 |
| EXT-008 | unit | **Given** the point on with a threshold of ₹10,000 (1,000,000 paise) **when** the evaluation runs for deltas of +₹28,500, +₹9,999, exactly ₹10,000 and −₹28,500 **then** approval is required, not required, required, and required, and the policy version is recorded. | EXN-008 |
| EXT-009 | integration | **Given** a proposal with delta +₹3,000 **when** the price policy or line set changes before approval so the delta becomes +₹3,500 **then** approval returns `STALE_STATE` with the new delta and no dates change. | EXN-009 |
| EXT-010 | integration | **Given** Ravi proposed (or converted the customer request) **when** Ravi approves **then** `FORBIDDEN` with reason `separation_of_duties`. **When** Priya approves **then** it succeeds. **Given** the origin is `link_request` and no operator converted it, **then** no user is blocked as proposer. **Amended 2026-10-29, Wave 7:** (D-1, H-31) with two eligible approvers Ravi's `FORBIDDEN` carries no `solo_eligible`; the solo-owner exception is EXT-054. (amended 2026-12-01, slice audit: the converted-request and `link_request` clauses are v1.x) | EXN-010 |
| EXT-011 | unit | **Given** a weekly policy of ₹1,000 per unit per week, a rental of 2 units ending 31 Jan **when** extended to 4 Feb and then to 10 Feb **then** the deltas use whole periods as `pricing.preview` returns, in paise, qualified `estimated`; a zero delta shows `exn.sheet.delta.none`. **Given** a user without `finance.read` **then** amounts are hidden, not 0. **Amended 2026-10-29, Wave 7:** for a `monthly` line 1 Nov–31 Jan extended to 28 Feb, the panel lists the added period 1 Feb–28 Feb with its post date; a shorten to 20 Dec lists the removed period 1 Jan–31 Jan. | EXN-011 |
| EXT-012 | e2e-web | **Given** the sheet is open **when** the user changes the date **then** the old figures are marked stale and "Propose" is disabled until the new preview returns. **Amended 2026-10-30, design:** the same holds for the outcome-named primary ("Ask approval to extend") and when the date comes from a quick choice. | EXN-012 |
| EXT-013 | integration | **Given** a line overdue by 3 days with an estimated late charge **when** extended to a date after today **then** the preview shows rental periods added and the estimated late charge reduced for the 3 days; **and** an already posted late charge is untouched and no reversal of it is written; the only new ledger entry is the extension delta (EXN-042). | EXN-013, EXN-014 |
| EXT-014 | integration | **Given** a rental pinned to terms v3 while v4 is active **when** dates change **then** the pinned terms version is still v3, no acceptance is requested, no ledger entry other than the extension delta (EXN-042) and no deposit change occur. | EXN-014 |
| EXT-015 | integration | **Given** 3 selected lines where the third overlaps another reservation **when** the effect runs **then** no line changes (all or none) and the response is `RESERVATION_CONFLICT`. **Amended 2026-10-29, Wave 7:** when the lines are `monthly`, no new schedule version exists for any of them after the conflict. | EXN-015 |
| EXT-016 | integration | **Given** unit U is `held` for R-1051 from 15 Feb **when** R-1042's line on U is extended to 28 Feb **then** Postgres raises `23P01`, the API returns `409 RESERVATION_CONFLICT` with the conflicting line and up to 5 alternative units, and staff see the rental ID and dates but a customer-facing response contains no other-renter data. | EXN-016, §5.2 #9 |
| EXT-017 | integration | **Given** the same conflict at approval **when** `action.approve` runs **then** the action stays `proposed`, no dates changed, no ledger entry, and the UI shows "No dates were changed". | EXN-017 |
| EXT-018 | integration | **Given** a conflict on 1 of 20 lines **when** the operator chooses "Extend the other lines only" **then** a new proposal for 19 lines is created and the old action is cancelled `superseded` in one transaction. **When** "Swap" is chosen **then** a REPLACE proposal opens with the unit preset and no line or unit changed. | EXN-018 |
| EXT-019 | integration | **Given** a line with a reservation to 28 Feb and a pending reservation by another renter wanting the days after 10 Feb **when** the first line is shortened to 10 Feb **then** the period shrinks, the price is recalculated, and the other renter's reservation on the same unit now succeeds. | EXN-019 |
| EXT-020 | integration | **Given** two concurrent transactions: a new reservation of unit U for 15–20 Feb and an extension of U to 28 Feb **when** both commit **then** exactly one succeeds and the other gets `RESERVATION_CONFLICT`, in both orders (scenario #9). | EXN-020, §5.2 #9 |
| EXT-021 | integration | **Given** a proposal and a concurrent `return.scanIn` on the same line **when** the extension is approved after the return **then** `ACTION_TARGET_INELIGIBLE` and no dates change. | EXN-020 |
| EXT-022 | integration | **Given** a completed extension **when** the table is inspected **then** an insert-only amendment record exists per line with previous and new end, delta snapshot, action id, approver and policy version; `UPDATE` and `DELETE` on it are rejected; the line's current end equals the latest record. **Amended 2026-10-29, Wave 7:** for a `monthly` line whose period count rose, the record carries the id of the new schedule version; a change inside the last period carries none. | EXN-021 |
| EXT-023 | e2e-web | **Given** scenario #9 on the prototype data (19 units free, GL-000233 reserved from 15 Feb) **when** the operator proposes the extension to 28 Feb **then** the sheet shows "No dates were changed", marks GL-000233 as the conflict, lists GL-000241 as an alternative, and offers both alternatives. | EXN-017, EXN-037, §5.2 #9 |
| EXT-024 | integration | **Given** scenario #9 with the extension-point approval on **when** Priya approves while the other renter's reservation exists **then** the database refuses, the action stays `proposed`, and both reservations remain exactly as before. | EXN-016, EXN-017, §5.2 #9 |
| EXT-025 | integration | **Given** a valid `extension_request` link **when** `extension.request` is submitted for 2 lines and 28 Feb **then** a `requested` EXTEND with origin `link_request` exists, no date changed, no reservation held, and one use is consumed. (amended 2026-12-01, slice audit: v1.x) | EXN-022 |
| EXT-026 | integration | **Given** a device-page link with 3 devices **when** the customer submits device A and B to 28 Feb and device C to 15 Mar **then** two `requested` actions are created in one transaction and exactly one link use is consumed. (amended 2026-12-01, slice audit: v1.x) | EXN-023 |
| EXT-027 | integration | **Given** invalid payloads (date equal to current due date, date 400 days out, no device, a device of another recipient) **when** submitted **then** `VALIDATION_FAILED` or `LINK_INVALID`, no action, no use consumed. (amended 2026-12-01, slice audit: v1.x) | EXN-024 |
| EXT-028 | integration | **Given** device A already has an open EXTEND **when** a second request for A (even concurrently from two tabs) is submitted **then** exactly one action exists, the second gets `DUPLICATE_OPEN_ACTION`, the page shows `lnk.action.alreadyRequested`, and no extra use is consumed. (amended 2026-12-01, slice audit: v1.x) | EXN-025 |
| EXT-029 | e2e-web | **Given** the customer has the page open **when** staff revoke the link and the customer submits **then** `LINK_INVALID`, nothing saved, the page moves to the invalid state; and a revoked link opened fresh shows the neutral page. (amended 2026-12-01, slice audit: v1.x) | EXN-026 |
| EXT-030 | e2e-web | **Given** a device page with a request in progress **when** it is rendered **then** it shows no price, no latest-date hint, no other renter, no staff name and has no message box or free-text input (DOM assertion). (amended 2026-12-01, slice audit: v1.x) | EXN-027, EXN-035 |
| EXT-031 | integration | **Given** a `requested` EXTEND **when** `extension.decline` is submitted with `unit_unavailable` **then** the action is `cancelled` with reason `declined`, and a notice is queued; **when** a proposal from a customer request is rejected with `action.reject` **then** the same notice is queued. A non-permitted role gets `FORBIDDEN`. (amended 2026-12-01, slice audit: v1.x) | EXN-028, EXN-033 |
| EXT-032 | integration | **Given** a `requested` action for 3 lines and 28 Feb **when** the operator narrows to 2 lines and 25 Feb and proposes **then** the same action id advances, the timeline records the change, and the sheet showed "Different from the request". (amended 2026-12-01, slice audit: v1.x) | EXN-029 |
| EXT-033 | integration | **Given** an approved extension **when** the outbox is read **then** one `action.state_changed` record exists with typed fields only (decision, model, serial last 4, previous and new dates), and the same for an operator-initiated change and a decline. (amended 2026-12-01, slice audit: the decline case is v1.x) | EXN-030 |
| EXT-034 | integration | **Given** the recipient's contact was changed after the request and has no verified version **when** the notice is due **then** nothing is sent and the panel shows "No verified contact"; **given** a verified version **then** the notice goes to the current address. (amended 2026-12-01, slice audit: v1.x) | EXN-031 |
| EXT-035 | e2e-web | **Given** each of the 7 locales **when** the request page and the approved notice are rendered **then** all strings come from the locale (no English fallback), dates show the org-timezone calendar date with Latin digits, and the timezone is named. A pseudo-locale run shows no clipping. (amended 2026-12-01, slice audit: v1.x) | EXN-032, EXN-041 |
| EXT-036 | integration | **Given** a contact with locale `hi-IN`, an org default `te-IN`, and a contact with no preference **when** the notice renders **then** the languages are Hindi, then Telugu, then `en-IN` for a missing org default. (amended 2026-12-01, slice audit: v1.x) | EXN-032 |
| EXT-037 | integration | **Given** warehouse and technician users **when** they call `rental.amendDates.propose`, `rental.amendDates.approve` or `extension.decline` **then** `FORBIDDEN` before any validation; **given** a permission revoked between page load and submit **then** the next request is refused. | EXN-033 |
| EXT-038 | integration | **Given** org A and org B **when** org A's user requests org B's action, rental or line by id, **then** `404 NOT_FOUND`; **and** a link issued in org A can only create actions on its own lines. | EXN-034 |
| EXT-039 | unit | **Given** the API surface and the schema **when** scanned **then** there are no endpoints or columns for extension notes, comments, counter-offers, auto-extend rules, priority or SLA timers. | EXN-035 |
| EXT-040 | e2e-web | **Given** the due list with an overdue line **when** operations click "Extend" **then** EXN-S01 opens with the rental and line preselected; warehouse sees no Extend; with the route unregistered the control is absent. | EXN-036 |
| EXT-041 | e2e-web | **Given** the sheet **when** the primary is used for a no-approval change, an approval-needed change and a shorten **then** the labels are "Apply now", "Propose" and (with confirm) "Apply now"; on conflict all inputs are kept and alternatives per line appear. **Amended 2026-10-30, design:** the labels are "Extend to 28 Feb", "Ask approval to extend" and (with `ConfirmDangerous`) "Shorten to 10 Feb"; when the server requires approval although the preview said none, the action is `proposed` and the toast reads "Sent for approval"; on conflict the reason and both alternatives sit inline under GL-000233 and the other line is unchanged. | EXN-037 |
| EXT-042 | e2e-mobile | *(v1.x, EXN-OQ-12)* **Given** the phone is offline on rental detail **when** the user opens Change dates **then** dates and history are readable, Propose and Apply are disabled with `common.offline.needsConnection`, and nothing is queued. | EXN-038 |
| EXT-043 | e2e-web | **Given** a pending EXTEND proposed by Ravi **when** Ravi opens the review **then** the decision is replaced by `sa.approval.proposerReason`; **when** Priya opens it **then** she sees the per-line before and after dates, the delta, the policy reason and a "Different from the request" marker if applicable. (amended 2026-12-01, slice audit: the "Different from the request" clause is v1.x) | EXN-039, EXN-010 |
| EXT-044 | e2e-web | **Given** a rental with one `requested` and one `proposed` EXTEND **when** the rental page loads **then** the panel lists both with the right states and offers only Review and Decline; no assign, snooze or notes controls exist. (amended 2026-12-01, slice audit: v1.x) | EXN-040 |
| EXT-045 | a11y | **Given** each screen in its populated, conflict and error states **when** axe runs on web and the mobile checklist is applied **then** there are no violations; focus order, live-region announcements, field-error association, 44px targets and 200% text scale pass (§6.6), including Hindi and Telugu. (amended 2026-12-01, slice audit: the S02, S03 and S04 parts are v1.x) | EXN-041 |
| EXT-046 | visual | **Given** S01 and S02 in `en-IN` and `hi-IN` at 360, 768 and 1280 widths **when** compared with the baseline **then** no clipping or overlap. (amended 2026-12-01, slice audit: the S02 part is v1.x) | EXN-041 |
| EXT-047 | e2e-web | **Given** the §6.4 states for S01..S04 (loading, populated, stale, offline, pending, rejected, conflict, hidden, disabled, error) **when** each is forced **then** the right copy key or behaviour appears. (amended 2026-12-01, slice audit: the S02, S03 and S04 states are v1.x) | EXN-037, EXN-038, EXN-040 |
| EXT-048 | integration | **Given** a shorten where the new end is before today **when** proposed **then** `VALIDATION_FAILED`; **given** a valid shorten with approval required **when** approved **then** the period shrinks and the notice says "changed", not "extended". | EXN-019, EXN-030 |
| EXT-049 | integration | **Given** scenario #9 sequence: A extends line to 28 Feb at the same instant B reserves the same unit for 15 Feb **when** replayed 100 times with random ordering **then** never are two overlapping `held` or `active` reservations present afterwards. | EXN-016, EXN-020, §5.2 #9 |
| EXT-050 | integration | **Given** an extension command replayed with the same `command_id` **when** run twice **then** one effect, one amendment record, one notice; with a different payload **then** `IDEMPOTENCY_KEY_REUSED`. | EXN-004, EXN-021 |
| EXT-051 | integration | **Given** a `daily` rental line ending 31 Jan **when** an extension to 7 Feb is approved **then** in the same transaction `postExtensionDelta` posts one `charge_posted` kind `extension` per line with effect date 1 Feb (the new period's start, the day after the old end), equal to the delta of the approval snapshot. **Given** a `monthly` line 1 Nov–31 Jan **when** an extension to 28 Feb is approved on 15 Dec **then** `rescheduleLine` adds period 4 (1 Feb–28 Feb, kind `extension`) at the start of the first added period (1 Feb, the same date because 31 Jan ends a period) and nothing posts before 1 Feb; **given** a `monthly` line 1 Nov–15 Jan extended to 5 Feb **then** the added period also starts on 1 Feb, not 16 Jan. **Given** a zero delta **then** no entry. **Given** the posting or the reschedule fails **then** the dates do not change, no amendment record or schedule version exists and the action stays `proposed`. (Amended 2026-10-29, Wave 7.) | EXN-042, EXN-014, EXN-015 |
| EXT-052 | integration | **Given** a `daily` line shortened from 28 Feb to 10 Feb that is approved **when** it commits **then** a partial `reversal` of the rent entry is posted for the removed periods, the original entry is unchanged, and replaying the same `command_id` posts nothing new. **Given** a `monthly` line 1 Nov–31 Jan shortened on 5 Dec to 20 Dec **then** period 3 is superseded `shortened`, no reversal or other ledger entry is written, and periods 1 and 2 are unchanged. (Amended 2026-10-29, Wave 7.) | EXN-042, EXN-019 |
| EXT-053 | integration | **Given** a `monthly` line 1 Nov–31 Jan still `out` on 10 Feb with an estimated late charge **when** an extension to 28 Feb is approved on 10 Feb **then**, in the approval transaction, period 4 (1 Feb–28 Feb, kind `extension`) is added and posted with `effective_from` 1 Feb and `posted_on` 10 Feb, the estimated late charge for 1–10 Feb is gone, a late fee already posted is untouched, and a failure injected into that posting rolls back the dates and the approval. (Wave 7) | EXN-013, EXN-042 |
| EXT-054 | integration | **Given** an org with one owner and one warehouse user, and an EXTEND proposed by the owner with approval required **when** the owner approves without `soloApproval` **then** `FORBIDDEN` with `separation_of_duties` and `solo_eligible: true`; **with** a valid reason and `confirmed` **then** the dates change and the approval is flagged `self_approved` with the reason. **Given** a second active owner, or a proposer in `operations` **then** `FORBIDDEN` without `solo_eligible`. (Wave 7; D-1, H-31) | EXN-010 |
| EXT-055 | unit | **Given** org timezone `Asia/Kolkata` and selected lines ending 31 Jan and 24 Jan **when** the quick choices are computed **then** "+1 week" is 7 Feb and "+1 month" is 28 Feb (from the latest end, 31 Jan, clamped to the month's last day; 29 Feb in a leap year); **given** a customer request for 28 Feb **then** "Till 28 Feb" is offered; **given** an overdue line ending 1 Jan with org today 20 Jan **then** "+1 week" (8 Jan, before today, EXN-002) is not shown and "+1 month" (1 Feb) is. **When** a choice is taken **then** the preview is marked stale and the primary is disabled until it refreshes (EXN-012). (amended 2026-12-01, slice audit: the customer-request quick choice is v1.x) | EXN-037, EXN-012 |
| EXT-056 | e2e-web | **Given** a `requested` EXTEND from Riya Sharma to 28 Feb **when** the owner presses "Review" on the Home "Extension requested" row **then** EXN-S01 opens over Home preset with the request's lines and "Till 28 Feb" selected, the primary reads "Extend to 28 Feb" (or "Ask approval to extend" when the preview needs approval), and after it succeeds or is cancelled the owner is back on Home with the row gone or kept accordingly; warehouse has no such row; the operator who converts the request still cannot approve it (EXN-010). (amended 2026-12-01, slice audit: v1.x, with the customer request and the Home row) | EXN-036, EXN-037 |

Coverage of the required areas: the happy path (EXT-004, EXT-007, EXT-025), every failure path (EXT-002, EXT-009, EXT-010, EXT-016, EXT-021, EXT-027, EXT-028, EXT-029), offline (EXT-042), a revoked permission (EXT-037), tenant isolation (EXT-038), scenario #9 (EXT-016, EXT-020, EXT-023, EXT-024, EXT-049) and the UI states (EXT-047).

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| EXN-OQ-01 | Can dates of a `reserved` (not dispatched) rental be amended in P0? | No. Cancel and re-create (GP-007). Only `out` lines in this spec. | |
| EXN-OQ-02 | What is the maximum extension in one request? | 366 days past the current end, enforced for customers and operators alike. | |
| EXN-OQ-03 | When a line is overdue and extended, do the overdue days become ordinary rental periods, removing the estimated late charge for them? | Yes (EXN-013). Late charges already posted are not reversed here. | |
| EXN-OQ-04 | Does the return-day cut-off (GP-OQ-04, billable after 18:00) change the delta? | The delta follows the `rental-finance` pricing function whatever the answer to GP-OQ-04 is; this spec adds no rule. | |
| EXN-OQ-05 | Should "Swap" combine the REPLACE and the extension in one atomic action? | No in P0. It hands off to REPLACE; the extension for the new unit is a second change (EXN-018). | |
| EXN-OQ-06 | Is there a readiness buffer between the extended end and the next renter's start? | None in P0. The `[)` range decides (ADR-0001). A buffer needs an ADR change. | |
| EXN-OQ-07 | Should the request page tell the customer the latest possible date? | No. It would leak the next renter's booking (EXN-016, EXN-027). | |
| EXN-OQ-08 | Does a shorten need approval under the "extension" point? | Yes, by absolute price delta (EXN-008). | |
| EXN-OQ-09 | Should the contract PDF get a new revision after a date change? | The accepted contract is never changed (GP-036). A new revision showing amendments is a GP decision. | |
| EXN-OQ-10 | Should the customer get a "request received" email? | No. The done page is the confirmation; the next message is the decision. | |
| EXN-OQ-11 | (added 2026-12-01, slice audit) Is the customer email for a completed staff-side date change (EXN-030, `action_status_changed`) sent in v1? launch-scope §7.1 lists six fixed system emails for v1 and this is not one of them; notifications Appendix A gives no slice. | Write the typed `action.state_changed` outbox record in v1 (EXN-030 stays v1; it is one insert in the approval transaction) and send the email from v1.x, together with the other `action_status_changed` cases (SA-053, SVC-031). Until then staff tell the customer directly, as today. If the founder keeps the email in v1, the send-time clause of EXN-031 (CUR-020) moves to v1 with it. | Decided (founder, 2026-12-01): proposed default (record in v1, email from v1.x) |
| EXN-OQ-12 | (added 2026-12-01, slice audit) Is the mobile change-dates sheet (EXN-S01 on mobile; Platforms: "Mobile: view and propose, online only"; EXT-042) v1? cto-review §8.6 puts extend on the web (slice S4) and its cut 1 keeps rental and money screens off mobile; GP-038 already moved the mobile Rentals list and detail, which host the sheet, to v1.x. | v1.x for proposing on mobile, matching GP-038. An owner approves a pending EXTEND on the phone through the smart-actions approval sheet (H-33 #7), which EXN-039 already supplies. Tags stay until the founder decides. | Decided (founder, 2026-12-01): proposed default (mobile proposing is v1.x) |

## 9. Traceability

Every requirement below has at least one test (§7). Design 2026-10-30: the amended EXN-012, EXN-036 and EXN-037 are proven by the adjusted EXT-012 and EXT-041 and the new EXT-055 and EXT-056. Every test cites an existing requirement. Every screen ID EXN-S01..S04 appears in §6.3, §6.4, §6.6, §6.7 and §6.8.

| Requirement | Tests |
|---|---|
| EXN-001 | EXT-001 |
| EXN-002 | EXT-001, EXT-002 |
| EXN-003 | EXT-003 |
| EXN-004 | EXT-004, EXT-050 |
| EXN-005 | EXT-005 |
| EXN-006 | EXT-006 |
| EXN-007 | EXT-007 |
| EXN-008 | EXT-008 |
| EXN-009 | EXT-009 |
| EXN-010 | EXT-010, EXT-043, EXT-054 |
| EXN-011 | EXT-011 |
| EXN-012 | EXT-012, EXT-055 |
| EXN-013 | EXT-013, EXT-053 |
| EXN-014 | EXT-013, EXT-014, EXT-051 |
| EXN-015 | EXT-015, EXT-051 |
| EXN-016 | EXT-016, EXT-024, EXT-049 |
| EXN-017 | EXT-007, EXT-017, EXT-023, EXT-024 |
| EXN-018 | EXT-018 |
| EXN-019 | EXT-019, EXT-048, EXT-052 |
| EXN-020 | EXT-020, EXT-021, EXT-049 |
| EXN-021 | EXT-022, EXT-050 |
| EXN-022 | EXT-025 |
| EXN-023 | EXT-026 |
| EXN-024 | EXT-027 |
| EXN-025 | EXT-028 |
| EXN-026 | EXT-029 |
| EXN-027 | EXT-030 |
| EXN-028 | EXT-031 |
| EXN-029 | EXT-032 |
| EXN-030 | EXT-033, EXT-048 |
| EXN-031 | EXT-034 |
| EXN-032 | EXT-035, EXT-036 |
| EXN-033 | EXT-006, EXT-031, EXT-037 |
| EXN-034 | EXT-038 |
| EXN-035 | EXT-030, EXT-039 |
| EXN-036 | EXT-040, EXT-056 |
| EXN-037 | EXT-023, EXT-041, EXT-047, EXT-055, EXT-056 |
| EXN-038 | EXT-042, EXT-047 |
| EXN-039 | EXT-043 |
| EXN-040 | EXT-044, EXT-047 |
| EXN-041 | EXT-035, EXT-045, EXT-046 |
| EXN-042 | EXT-051, EXT-052, EXT-053 |
