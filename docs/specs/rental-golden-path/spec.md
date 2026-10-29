# Rental golden path: rent → handover → return — spec

- **Kind:** Full
- **Status:** Draft
- **Date:** 2026-10-27
- **Amended:** 2026-10-29 (Wave 7, [ux-review](../../strategy/ux-review.md) recommendations 1, 2, 3 and 9): web counter handover GP-S12, "Hand over now", quick mode for GP-S02, continuous scan, capture preflight. Changed requirements are marked "(amended 2026-10-29, Wave 7)"; new ones (GP-062…068) carry a tag `v1` or `v1.x`. No PRD §5.1 invariant is weakened (see §4.15). Also 2026-10-29 (Wave 7 integration): the solo-owner approval exception of [workspace-and-team](../workspace-and-team/spec.md) WSP-053..055 on `deposit.adjust.approve` (GP-031, GP-055; default, pending D-1), and the rent-posting wording aligned with [rental-finance](../rental-finance/spec.md) RF-018 and RF-058 and [recurring-billing-and-swaps](../recurring-billing-and-swaps/spec.md) (GP-007, GP-061). New test GPT-080.
- **PRD IDs owned:** RNT-01, RNT-02, RNT-04, RNT-05, RNT-07, RNT-08, RNT-09, AST-05, AST-06, AST-08, HND-01, HND-02, HND-03, HND-04, HND-05, HND-06, FIN-03
- **PRD IDs contributed:** RNT-03 (owned by [rental-finance](../rental-finance/spec.md), *Planned*: this spec shows the preview), ACT-01..05 ([smart-actions](../smart-actions/spec.md): DELIVER/COLLECT/RETURN/INSPECT behaviour), CUS-02 ([customers](../customers/spec.md): recipients on lines), CUS-04 ([secure-links](../secure-links/spec.md): acknowledgement link), COM-01 ([notifications](../notifications/spec.md), *Planned*: the three transactional notices), AST-04 ([asset-catalog](../asset-catalog/spec.md): scan and manual fallback in handover), FIN-01 (rental-finance: integer paise)
- **§5.2 scenarios tested:** #1 (two staff reserve the same device), #2 (offline handover submitted twice: handover-level test; the command-level test is CMT-012), #3 (wrong serial scanned on pickup), #4 (laptop returned without charger), #10 (deposit refund repeated), #11 (acknowledgement link forwarded)
- **Research:** [`docs/research/rental-golden-path.md`](../../research/rental-golden-path.md), non-overlap verdict **CLEAR**. DELIVER/COLLECT/RETURN/INSPECT are typed actions tied to assets and rentals (guardrails §2.2).
- **ADRs:** [0001 reservation concurrency](../../architecture/adr/0001-reservation-concurrency.md) (**must be Accepted before approval**) · [0002 Postgres](../../architecture/adr/0002-database-postgresql-self-hosted.md) · [0006 identity/links](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0010 outbox/notices](../../architecture/adr/0010-jobs-outbox-email.md) · [0013 resumable evidence upload](../../architecture/adr/0013-video-evidence-multipart-upload.md) · [0015 UI stack](../../architecture/adr/0015-ui-stack-and-tokens.md) (Proposed) · [0016 i18n](../../architecture/adr/0016-i18n-and-content.md) (Proposed)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md) · [workspace-and-team](../workspace-and-team/spec.md) (role matrix, approval policy) · [asset-catalog](../asset-catalog/spec.md) · [customers](../customers/spec.md) · [smart-actions](../smart-actions/spec.md) · [secure-links](../secure-links/spec.md) · [evidence-video-ai](../evidence-video-ai/spec.md) · [design-system](../design-system/spec.md) · [app-shell](../app-shell/spec.md)
- **Platforms:**
  - Web admin: draft, reserve, deposits, due list, contract PDF, inspection review, and (new, Wave 7) the **counter handover** GP-S12 for an owner or operations user at a desk (photos only in v1).
  - Mobile: read-only rentals; scan, handover, return, inspection.
  - External link page: recipient acknowledgement.
- **Prefixes:** requirements `GP-` · tests `GPT-` · screens `GP-S` · open questions `GP-OQ-` · copy namespace `gp.`
- **Design system version:** design-system 0.1 (Draft 2026-10-27)

Vocabulary (states, roles, composites, command names): [_vocabulary.md](../_vocabulary.md). No new enum values are introduced here.

**Terms used in this spec (Wave 7).** The **counter handover** is the same handover as GP-S07, done on the web by the person who is at the desk with the customer. It has no new rule of its own.

**Terms used in this spec.** A **handover** is one rental line (one unit) given to one recipient. A DELIVER action for 20 lines therefore holds 20 handovers, each with its own acknowledgement and (when used) its own link. A **line** is one specific serialized unit on a rental.

## 1. Job to be done

A company rents 20 laptops for new joiners. The operator needs to:
- pick 20 real, ready laptops without double-booking them
- send them out with chargers, with proof of condition, and have each employee confirm receipt
- see what's due back
- take laptops back (sometimes one at a time, sometimes without the charger)
- keep each one out of stock until it's checked
- settle the deposit correctly

The operator does this from a web screen (booking, money) while the warehouse lead does the field work from a phone, often with no signal.

Today this is done in spreadsheets, calls and photos in a phone gallery.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Draft rental, price preview, reserve (all-or-nothing) | Recurring billing, proration → later finance spec (RNT-10, FIN-06) |
| DELIVER action: outbound scan, accessories, condition evidence, recipient acknowledgement | **Swap/replace**, REPAIR, vendor jobs → next spec "Service & replacement" |
| Custody movement events and current custody | EXTEND / amend dates → next spec "Extensions" (RNT-06; §5.2 extension conflict). This spec only routes to it from the due list (GP-050). |
| Due and overdue list with COLLECT shortcut | Invoices/PDF bills → finance spec (FIN-04) |
| COLLECT/RETURN: inbound scan, accessory reconciliation, partial return | Home dashboard counts → "Home" spec (RPT-01) |
| Inspection quarantine, readiness, mark ready | AI condition comparison → [Evidence spec](../evidence-video-ai/spec.md) |
| Deposit held / released / adjusted (ledger events) with approval | Payment gateway → P1 (FIN-07) |
| Cancel before dispatch | Price policy authoring and the pricing engine → rental-finance |
| Transactional notices for reserve, acknowledgement, return (system email) | Notice templates, retries, delivery log → [notifications](../notifications/spec.md) (*Planned*) |
| Contract PDF from a versioned terms template; terms acceptance recorded (RNT-09) | Editing the terms template text per organisation → policies-templates-and-custom-roles (CFG-02, P1); see GP-OQ-11 |
| All screens in §6 for rent → handover → return | Link mechanism (issue, resolve, OTP, revoke) → [secure-links](../secure-links/spec.md); this spec owns only the acknowledgement action and page content |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | No. Every object is a rental, a rental line, a typed Smart Action on lines, a custody movement, a ledger entry, a discrepancy or an inspection of a specific unit. Nothing can be created without a unit or a rental. |
| Can people send free-form messages to each other here? | No. A discrepancy is typed (`accessory_missing`, `custody_fact_rejected`, `wrong_unit_returned`, `serial_mismatch_override`) and has no comment thread. The rental history is an event log with no comments. A waiver or adjustment reason is a single required text on the record, not a conversation. The acknowledgement link page has a name field and one button, no message box. The three notices are fixed system emails (COM-01). |
| Would this look at home in a generic project or helpdesk tool? | Status lists and due dates exist in every task tool. What is different here: the due list is **derived** from rental lines and the org calendar (GP-051), not an inbox. Nobody assigns, snoozes, dismisses or comments on a row. The only way a row goes away is that the unit comes back. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| Discrepancy list grows "notes", replies or @mentions | A discrepancy has type, status, resolution (`found`, `charged_via_deposit`, `written_off`, `data_corrected`), linked line and actor. Resolution is a typed command. No text thread. |
| Rental history becomes a feed with comments | History is `ActionTimeline`: typed events only, read-only, no composer (DS-020). |
| Due list becomes an inbox (assign, snooze, mark read, "follow up" notes) | Rows are computed at read time. The only row actions are "Create COLLECT" and "Extend", each starting a typed Smart Action. |
| Inspection findings become tickets | A finding is `undecided`, `confirmed` or `dismissed`, linked to a unit and an inspection. A repair path is a typed REPAIR action (Service spec). |
| Acknowledgement page becomes a customer portal | One handover, one confirm. Anything else is secure-links' recipient device page. |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) | Cannot |
|---|---|---|
| `owner` | All below + `deposit.adjust.approve` | Approve their own proposal (separation of duties), except the flagged solo-owner exception (WSP-053; default, pending D-1) |
| `operations` | `rental.read`, `rental.createDraft`, `rental.reserve`, `rental.cancel`, `contract.render`, `action.propose`, `action.assign`, `deposit.record`, `deposit.release`, `deposit.adjust.propose`, `link.issue`, `link.revoke`, `inspection.markReady`, `accessory.waiveAtDispatch`, `handover.scanOut`, `handover.recordCondition`, `handover.complete`, `return.scanIn`, `return.recordAccessories`, `inspection.record`, `action.start` (Appendix A.3, A.4) | Approve deposit adjustments; see full ledger |
| `warehouse` | `rental.read` (read-only, no money), `handover.scanOut`, `handover.recordCondition`, `handover.complete`, `return.scanIn`, `return.recordAccessories`, `action.start`, `evidence.capture` | Reserve, create or cancel rentals, any money, contract PDF, mark ready, waive an accessory |
| `technician` | `inspection.record`; `inspection.markReady` **only for assets on INSPECT actions assigned to them** | Rentals (no Rentals tab), money, handover |
| Recipient (via link) | `handover.acknowledge` for exactly one handover | Anything else; any other record |

Wave 7: the counter handover (GP-S12) uses exactly these `handover.*`, `evidence.capture`, `action.propose`, `action.assign` and `action.start` keys. No permission key is new, and no role gains or loses a right: `warehouse` can run GP-S12 only for an action assigned to them and cannot waive an accessory; `technician` cannot see it.

Server-side checks: every command row in §5 is checked by `can()` (CMD-008). A hidden button is not a permission check. The full default matrix is [workspace-and-team Appendix A](../workspace-and-team/spec.md#appendix-a-default-role--permission-matrix).

## 4. Requirements (EARS)

### 4.1 Draft and pricing

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-001 | When an operator creates a draft rental with a customer, recipients, start/end dates (org timezone), a rate basis (daily/weekly/monthly) and lines (specific asset units), the system shall show a price preview with per-line rationale (rate × billable periods) and the expected deposit, using the price policy effective on the start date. | event | RNT-01, RNT-03, RNT-04 | v1 |
| GP-002 | The system shall store and compute all amounts as integer paise. | ubiquitous | FIN-01, §5.1 #8 | v1 |
| GP-003 | While a rental is in `draft`, the system shall not hold any inventory for it. | state | RNT-02 | v1 |

### 4.2 Reserve

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-004 | When `rental.reserve` is submitted, the system shall create one reservation per line in a single transaction, and move the rental to `reserved` only if **all** lines reserve. | event | RNT-02, RNT-07 | v1 |
| GP-005 | If any line overlaps an existing `held`/`active` reservation of the same unit, then the system shall reject the whole command with `409 RESERVATION_CONFLICT`. The response lists the conflicting lines and up to 5 alternative eligible units of the same model for the same dates. | unwanted | §5.1 #1, §5.2 | v1 |
| GP-006 | The system shall treat a unit as eligible for a date window only if its state is not `retired`, `lost` or `repair`, its readiness check has passed, and it has no overlapping reservation. | ubiquitous | AST-08, §5.1 #2 | v1 |
| GP-007 | If `rental.cancel` is submitted while the rental is `draft` or `reserved`, then the system shall cancel it and release all its reservations, and call rental-finance `reverseRentCharges` in the same transaction (RF-018: before the start date nothing is posted or reversed and the billing periods are superseded; after it, each live rent charge is reversed in full). If any line has been dispatched, then the system shall reject the cancel with `INVALID_TRANSITION`. If a charge it would reverse is on a tax invoice, then the system shall cancel nothing and return `CHARGE_ALREADY_INVOICED` ("Issue a credit note first", RF-058). (amended 2026-10-29, Wave 7) | unwanted | RNT-07 | v1 |

### 4.3 Rental status

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-008 | The system shall derive rental status only from line milestones: `reserved` → `active` (first line dispatched) → `partially_returned` (at least one line returned and at least one still out) → `completed` (all lines returned). `cancelled` is reachable only per GP-007. | ubiquitous | RNT-07, §5.1 #6 | v1 |

### 4.4 Delivery and handover

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-009 | When an operator proposes a DELIVER action for one or more reserved lines with an assignee and due time, the system shall create it as `approved` (the reservation is its authorization), then `assigned`. Where the proposer assigns the action to themself ("Hand over now", GP-063), the same rule applies, and the web counter handover (GP-S12) opens once the action is started. (amended 2026-10-29, Wave 7) | event | ACT-01, ACT-02, ACT-03 | v1 |
| GP-010 | When `handover.scanOut` records a serial, the SDK shall validate it immediately against the local replica, and the server shall re-validate it. If the serial is not the reserved unit of a line on that action, then the command shall be rejected with `SERIAL_MISMATCH`. The same check applies to a serial scanned, typed or read from the webcam in the counter handover (GP-S12). (amended 2026-10-29, Wave 7) | event | HND-01, §5.2 wrong serial | v1 |
| GP-011 | Where the label cannot be scanned, the system shall allow manual serial selection with the reason "label unreadable", recorded on the movement. On the web the manual path is typing or picking the serial in `ScanField` with the same reason. (amended 2026-10-29, Wave 7) | optional | AST-04 | v1 |
| GP-012 | When outbound items are recorded, the system shall compare them with the model's required accessories. If a required accessory is not issued, then the system shall require `accessory.waiveAtDispatch` with a reason before completion. | event | AST-05, HND-01 | v1 |
| GP-013 | If `handover.complete` is submitted without the condition checklist and the org's mandated evidence (photos/video count per policy), then the system shall reject it with `EVIDENCE_MISSING`. The rule is the same on every client. A client that cannot capture a mandated kind (web in v1: video) shall not complete, and shall say why (GP-064). (amended 2026-10-29, Wave 7) | unwanted | HND-02 | v1 |
| GP-014 | While a queued command references local evidence not yet uploaded, the SDK shall upload that evidence before uploading the command. The web client does not queue (GP-064): it shall wait until the evidence is `stored` before it sends `handover.complete`. (amended 2026-10-29, Wave 7) | state | HND-02, §9.2 | v1 |
| GP-015 | When `handover.complete` succeeds, the system shall record a custody movement from the warehouse to the delivering staff member, and set the asset state to `out`. The delivering staff member is the signed-in user who completes the handover, on whichever client. (amended 2026-10-29, Wave 7) | event | AST-06, §5.1 #3 | v1 |
| GP-016 | When the recipient acknowledges (on-device signature with typed name, or a secure link per org setting), the system shall record a custody movement from the delivering staff member to the recipient, including signer name, method and server timestamp. On the web, the on-device signature is drawn or typed on the counter screen and produces the same output (GP-047). (amended 2026-10-29, Wave 7) | event | HND-03, CUS-02 | v1 |
| GP-017 | The system shall issue acknowledgement links as single-use capability tokens scoped to one handover, expiring after GP-OQ-01, revocable, and showing only that handover's device, accessories and terms version. | ubiquitous | CUS-04, §5.1 #10, RNT-09 | v1 |
| GP-018 | If an acknowledgement link is expired, revoked or already used, then the link page shall show "This link is no longer valid" and expose no rental data. | unwanted | §5.1 #10, §5.2 link forwarded | v1 |

### 4.5 Custody

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-019 | The system shall record every custody change as an insert-only movement event (asset, from, to, actor, method, server time, client time, evidence refs), and update the current-custody projection in the same transaction. | ubiquitous | AST-06, §5.1 #3 | v1 |

### 4.6 Due list and return

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-020 | The system shall list lines due within 7 days and overdue lines (end date before today in org timezone, not returned). Each row offers "Create COLLECT". | ubiquitous | RNT-08, CFG-01 | v1 |
| GP-021 | When an operator proposes a COLLECT or RETURN action for any subset of a rental's active lines, the system shall create it as `approved` and `assigned`, leaving other lines unchanged. | event | RNT-05, ACT-01 | v1 |
| GP-022 | When `return.scanIn` records a serial that is an active line of that action's rental, the system shall record the return time and a custody movement back to the warehouse, and set the asset state to `inspection`. Otherwise it shall reject with `SERIAL_MISMATCH`. | event | HND-04, HND-06 | v1 |
| GP-023 | When received accessories are recorded, the system shall compare them with the items issued at dispatch, and create an **accessory discrepancy** on the line for each missing item. It shall make no automatic charge or deposit change. | event | HND-04, §5.2 missing charger | v1 |
| GP-024 | When a line is returned, the system shall mark only that line `returned`, and shall not release the deposit allocated to any unreturned line. | event | RNT-05, §5.1 #6 | v1 |

### 4.7 Inspection and readiness

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-025 | While an asset is in `inspection`, the system shall exclude it from availability and reservation. | state | HND-06, §5.1 #2 | v1 |
| GP-026 | When `inspection.record` is submitted, the system shall store checklist results, condition grade, evidence refs and any damage findings as findings awaiting a human decision. | event | HND-05, AST-07 | v1 |
| GP-027 | When `inspection.markReady` is submitted, the system shall set the asset to `available` only if the latest inspection passed and the asset has no open discrepancy or undecided finding. Otherwise it shall reject with `INVALID_TRANSITION` and list the blockers. | event | HND-06, §5.1 #2 | v1 |
| GP-028 | If an inspection fails, then the system shall keep the asset unavailable in `inspection` until a repair path is chosen (Service & replacement spec). | unwanted | SRV-03 | v1 |

### 4.8 Deposit

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-029 | When `deposit.record` is submitted, the system shall insert a `deposit_held` ledger entry (amount, payment reference, per-line allocation). | event | RNT-04, FIN-03 | v1 |
| GP-030 | When `deposit.release` is submitted for a line, the system shall insert a `deposit_released` entry only if that line is returned, it has no open discrepancy or undecided finding, and the release amount ≤ the line's held amount minus released and adjusted amounts. | event | FIN-03, §5.1 #6 | v1 |
| GP-031 | When `deposit.adjust.propose` is submitted with an amount, reason and linked discrepancy or finding, the system shall create a pending adjustment. A user with `deposit.adjust.approve` **other than the proposer** may approve it; approval inserts a `deposit_adjusted` entry. The only exception is the solo-owner approval of WSP-053..055: an `owner` who is the only active member able to approve it may approve their own proposal when the command carries `soloApproval { reason, confirmed: true }` (reason 10 to 200 characters), evaluated inside the transaction with the memberships locked; without it the answer is `FORBIDDEN` with `solo_eligible: true`, and a solo approval is flagged `self_approved` (WSP-054). (amended 2026-10-29, Wave 7; default, pending D-1) | event | ACT-04, FIN-03, HND-05 | v1 |
| GP-032 | If deposit commands for the same rental run concurrently, then the system shall serialize them so that released + adjusted never exceeds held. | unwanted | §5.2 refund repeated, §5.1 #7 | v1 |
| GP-033 | The system shall never update or delete a ledger entry. Corrections are reversal entries with a reason. | ubiquitous | §5.1 #9 | v1 |

### 4.9 Notices

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-034 | When a rental is reserved, a handover is acknowledged, or a line is returned, the system shall enqueue (via outbox) a transactional system email to the customer's verified billing contact, stating only verified facts. | event | COM-01, CUS-03 | v1 |

### 4.10 Contract and terms

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-035 | When a user with `contract.render` submits `contract.render` for a rental in `reserved` or a later status, the system shall render a PDF from the organization's active terms template version and store it as an immutable document linked to the rental. The PDF shall state the rental, customer, lines, dates, rate basis, expected deposit, the **terms version**, and either "Not accepted yet" or **who accepted** (signer name and method from the acknowledgement of GP-016) and **when** (server timestamp). | event | RNT-09, RNT-04 | v1 |
| GP-036 | The system shall pin the active terms version to a rental when it is reserved. A later terms-template version shall apply only to rentals reserved after it becomes active, and shall never change, re-render or invalidate an already accepted contract document. | ubiquitous | RNT-09, §5.1 #9 | v1 |
| GP-037 | The system shall treat `contract.render` as an online-only command. When it is replayed with the same `command_id`, or called again for the same rental, terms version and acceptance state, it shall return the existing document and create no duplicate. A change of acceptance state shall create a new revision and keep the earlier ones. If rendering fails or no template is active (`TERMS_TEMPLATE_MISSING`), then reserve, handover and return shall continue unaffected. | ubiquitous | RNT-09, CMD-004 | v1 |

### 4.11 Web-only booking, picker, preview and conflict

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-038 | The system shall offer rental creation, reservation and cancellation on the web admin only (H-10). The mobile app shall show no control that invokes `rental.createDraft`, `rental.reserve` or `rental.cancel` for any role. The Rentals list and detail on mobile shall be read-only for `owner`, `operations` and `warehouse`, and `warehouse` shall not see money on them. A `technician` shall have no Rentals tab or route. | ubiquitous | RNT-01, RNT-02, H-10 | v1 |
| GP-039 | When an operator picks units, the system shall list every unit of the selected model, including ineligible ones (GP-006), shall make only eligible units selectable, and shall show for each ineligible unit its reason: `inspection`, `repair`, `retired`, `lost`, readiness not passed, or reserved for overlapping dates (with the rental ID and the dates). | event | AST-08, RNT-01 | v1 |
| GP-040 | When the start date, end date, rate basis or set of selected lines changes, the system shall recalculate the price preview and expected deposit. While recalculating it shall mark the previous figures as out of date, and shall keep "Reserve" disabled until the preview matches the current inputs. | event | RNT-01, RNT-03 | v1 |
| GP-041 | When `rental.reserve` is rejected with `RESERVATION_CONFLICT`, the web UI shall keep everything the operator entered, show a persistent alert that **no unit was reserved**, mark each conflicting line with its reason, and show the alternatives (`ConflictAlternatives`, up to the number in GP-OQ-05). Choosing an alternative shall replace only that line, refresh the preview (GP-040) and allow a new reserve with a new `command_id`. | event | RNT-02, §5.1 #1 | v1 |
| GP-042 | The system shall provide no separate "confirm" step between `draft` and `reserved`: `rental.reserve` is the only command that moves a draft to `reserved`, and the command registry shall contain no `rental.confirm`. | ubiquitous | RNT-02 | v1 |

### 4.12 Handover on a phone

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-043 | When the same handover is completed twice, whether by replay of one `command_id` or by two devices sending different `command_id`s for the same line, the system shall produce **exactly one** custody movement and one asset transition to `out`. A replay of the same `command_id` shall return the original result. A second command for the same line with identical facts (same unit, same actor) shall return the original result and create no discrepancy. A second command with different facts shall be rejected with `INVALID_TRANSITION` and create a `custody_fact_rejected` discrepancy (CMD-022). It applies equally when the two commands come from the web counter handover and from the app for the same line (GP-065). (amended 2026-10-29, Wave 7) | unwanted | HND-01, AST-06, §5.2 #2 | v1 |
| GP-044 | While a batch of units (up to 100, tested at 20) is being scanned, the SDK shall persist each accepted scan to the local queue before it gives feedback. If the app is killed or the phone restarts, then on reopening the stepper shall resume on the same action and step with every accepted scan restored, and shall not ask for any unit to be scanned again. When the same action is opened on another client (GP-065), the stepper shall resume from the scans, accessories and `stored` evidence that have already synced. (amended 2026-10-29, Wave 7) | state | HND-01, AST-04, §9.2 | v1 |
| GP-045 | When a DELIVER covers several lines, the SDK shall submit `handover.complete` as one command per line. If one line is rejected, then the other lines shall still commit, the rejected line shall show its reason and a "Review" action, and the DELIVER action shall stay `executing` until every line is acknowledged or released. When the last line's handover completes, the DELIVER completes (SA-063). | unwanted | HND-01, RNT-05, ACT-01 | v1 |
| GP-046 | When a scan is checked, the scan UI shall report the result by text **and** by haptic (mobile) **and** by sound where enabled, and shall never rely on colour alone. A mismatch shall use a distinct haptic pattern and tone, and its text shall name the scanned and expected unit. | event | HND-01, §5.2 #3 | v1 |
| GP-047 | The acknowledgement step shall offer a drawn signature and a typed-name alternative as equal methods, reachable without drawing, both producing the signer's full name and the movement method `signature`. | ubiquitous | HND-03, §3.4 | v1 |
| GP-048 | While a handover or acknowledgement command is `queued`, the UI shall show the unit's last server-confirmed custody and state plus the marker "Handover queued: saved on this device" (CMD-016), and shall not show it as handed over, `out`, or acknowledged until `synced`. | state | HND-03, CMD-016 | v1 |
| GP-049 | When a DELIVER, COLLECT or RETURN is created as `approved` (GP-009, GP-021), the system shall record approver `system` and the reason code defined in SA-023: `reserved_rental` for DELIVER on a reserved rental and `active_rental` for COLLECT or RETURN on an active or partially returned rental. | event | ACT-02, ACT-04 | v1 |

### 4.13 Due list, acknowledgement page and review screens

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-050 | Where the extensions spec has registered its route, each due and overdue row shall offer "Extend" to users with `rental.amendDates.propose`, opening that flow with the rental and line preselected. This spec owns only the entry point and its visibility; the behaviour belongs to the extensions spec (RNT-06). Where the route is not registered, the control shall not be shown. | optional | RNT-08, RNT-06 | v1 |
| GP-051 | The system shall compute the due and overdue list at read time from rental lines and the organization calendar. It shall store no due-list records and offer no way to assign, comment on, snooze or dismiss a row. A row shall disappear only when its line is returned or its end date moves. | ubiquitous | RNT-08, CFG-01 | v1 |
| GP-052 | When a recipient opens an active acknowledgement link, the page shall show the device model, serial, issued accessories and terms version (with a way to read that version's terms), a required full-name field, and one primary "I received this". On success it shall show a confirmation and no other data. The submit shall be the purpose action of LNK-022 (`handover.acknowledge`, purpose `handover_ack`), shall consume the use (LNK-024), and shall not consume it if validation fails (LNK-025). | event | HND-03, CUS-04, §5.1 #10 | v1 |
| GP-053 | The new-rental wizard and the handover stepper shall tell users where they are ("Step n of N: name"), move focus to the new step's heading on each change, announce step changes and results in a polite live region, and keep every step reachable by keyboard (web) and by screen reader gestures (mobile). The counter handover (GP-S12) and the quick mode of GP-S02 (GP-066) follow the same rule. (amended 2026-10-29, Wave 7) | ubiquitous | §3.4, §9.4 | v1 |
| GP-054 | While an asset is in `inspection`, "Mark ready" shall be disabled with a visible list of blockers (failed or missing inspection, open discrepancies, undecided findings). Any AI-generated flag shall appear only in the separate "AI suggestion" panel (DS-023) and shall never count as a decision. | state | HND-05, HND-06, AI-guardrail | v1 |
| GP-055 | The deposit panel shall show held, released and adjusted amounts per line with `MoneyAmount`. While an adjustment is pending, it shall show an `ApprovalBanner` "Waiting for approval by another user", and the proposer shall see no approve control, with the reason visible as text. A solo owner (WSP-053) shall instead see Approve, which opens `ConfirmDangerous` with `wsp.approvals.soloConfirm` and a required reason of 10 to 200 characters, and the approved entry shows "Self-approved (only approver)" with icon and text. (amended 2026-10-29, Wave 7; default, pending D-1) | state | FIN-03, ACT-04 | v1 |

### 4.14 Wave 5 additions

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-056 | Where the web preview was shown to the operator, `rental.reserve` shall carry its `preview_hash` (RF-015). If the hash no longer matches a fresh computation, then the system shall reserve nothing, respond `409 PRICE_CHANGED` with the new preview and delta, keep everything the operator entered, show a persistent alert that nothing was reserved (`rf.error.priceChanged`) and let the operator re-send with the new hash and a new `command_id`. On success the command shall store the price snapshot and ask rental-finance to post rent charges for the contract start date (RF-016, RF-018). | unwanted | RNT-01, RNT-03, FIN-01 | v1 |
| GP-057 | The system shall accept an optional `swap_id` on a custody movement, set only by the service-and-replacement swap flow, so the old and new units of one swap can be linked (SVC-035). The movement stays insert-only (GP-019). | optional | AST-06, SRV-03 | v1 |
| GP-058 | The system shall expose a domain function that adds a replacement rental line (`replaces_line_id`) to an `active` or `partially_returned` rental, using the same reservation insert and exclusion constraint as `rental.reserve` (GP-004, GP-005). If the unit overlaps another reservation, then it shall respond `409 RESERVATION_CONFLICT` and change nothing. | event | RNT-02, SRV-03 | v1 |
| GP-059 | While an open REPAIR or REPLACE exists for an asset, `inspection.markReady` shall reject with `INVALID_TRANSITION` and list the blocker "open service action" with the others of GP-027. "Mark ready" shall show the same blocker as text (GP-054). | unwanted | HND-06, SRV-03 | v1 |
| GP-060 | Where a rental, line, reservation or movement is flagged `voided` by `import.revert` (ONB-040), the system shall exclude it from lists, search, availability, the due list (GP-020), status derivation (GP-008) and counts, shall free its reservation, shall never reuse its business ID and shall delete nothing. Voiding appends compensating events. | state | RNT-02, FND-04 | v1.x |
| GP-061 | The system shall post no rent at `rental.reserve` for a future start date, and none at `handover.complete`. Rent is owed from the contract start date and is posted by rental-finance from that date (RF-016, RF-018, RF-056, H-25). When the start date is today or earlier, `rental.reserve` posts in its own transaction, through rental-finance `postRentCharges`, only the rent already owed: the billing periods of a `monthly` line that have started (RBS-013) and the single rent charge of a `daily` or `weekly` line. `rental.reserve` also generates the billing schedule of each `monthly` line in the same transaction (RBS-002). (amended 2026-10-29, Wave 7) Cancelling a `reserved` rental before its start date therefore posts nothing and needs no reversal. A handover earlier or later than the start date does not move rent. | ubiquitous | FIN-01, RNT-04, H-25 | v1 |

### 4.15 Wave 7 additions (2026-10-29)

These requirements add a web client for an existing flow and a quick mode for an existing wizard. They add no command, no state, no permission key and no error code, and they weaken none of the PRD §5.1 invariants: custody still moves only through `handover.complete` and the acknowledgement (#3), retries still produce one outcome (#7, GP-043), reservation still uses the exclusion constraint (#1), and the evidence and accessory rules are the same on every client.

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-062 | The web admin shall provide a counter handover screen (GP-S12) for a `DELIVER` action in `executing`, for users who hold `handover.scanOut`, `handover.recordCondition` and `handover.complete` on that action. It shall run the same rules, commands and invariants as the mobile stepper: scan or typed serial against the action's expected units (GP-010, GP-011), accessories and waiver (GP-012), mandated condition evidence (GP-013), one `handover.complete` per line (GP-045), then the recipient's acknowledgement by drawn signature, typed name or link (GP-016, GP-047). It shall introduce no new command, shall relax no check, and shall leave the mobile stepper unchanged. Rental creation and reservation stay web-only and unaffected (GP-038, H-10). `v1`. | ubiquitous | HND-01, HND-02, HND-03, ACT-01 | v1 |
| GP-063 | When a user who holds `action.propose`, `action.assign` and `action.start` chooses "Hand over now" on a `reserved` rental (GP-S05), the web admin shall, for the lines that have no open DELIVER, send `action.propose` (DELIVER, auto-approved with reason `reserved_rental`, GP-049), then `action.assign` to that user with the due time of SA-035, then `action.start`, each with its own `command_id`, and then open GP-S12. If a step is rejected, the screen shall say which step failed, keep the results of the earlier steps, and resend only the failed step on retry. If a line already has an open DELIVER assigned to someone else, "Hand over now" shall not take it over: the row shows `DisabledReason` naming the assignee, and reassignment stays an explicit `action.assign` (SA-036). `v1`. | event | ACT-01, ACT-02, ACT-03 | v1 |
| GP-064 | While the counter handover runs on the web in v1, the system shall treat it as online-only: the web client shall not queue `handover.*` commands or evidence, shall upload each photo (EVD-031) and wait until it is `stored` before it sends `handover.complete` (GP-014, EVD-016), and while offline shall disable the screen's actions with "Needs connection" and offer "Use my phone" (GP-065). The web client shall capture photos only. If the organization's mandated evidence for DELIVER includes a kind the web cannot capture (video), then `handover.complete` shall stay unavailable on the web with the visible reason `gp.counter.needsVideo` and "Use my phone". The server rule `EVIDENCE_MISSING` is unchanged (GP-013). `v1`. | state | HND-02, §9.2 | v1 |
| GP-065 | When a user opens "Use my phone" in GP-S12, the screen shall show a QR code and a copyable link for `https://<domain>/open/action/<actionId>` (SHL-055). The link shall carry no token and no data. It shall open the same action in the staff app for a user who is signed in and may act on it, run sign-in first when needed, and show the neutral page of SHL-S14 in a browser without the app. The scans, accessories, `stored` evidence and completed lines recorded on the web shall appear in the app after sync, and the stepper shall open on the first incomplete step (GP-044). The web screen shall show a line completed on another device as done ("Handed over on another device"), and a repeated completion shall return the original result with one custody movement (GP-043). `v1`. | event | HND-01, HND-03, §5.1 #7 | v1 |
| GP-066 | Where GP-S02 is opened from the first-rental quick start (ONB-S10, ONB-048), the wizard shall run in **quick mode**: the five steps are the sections of one page; the unit picker defaults to the lowest-numbered eligible units of the chosen model and keeps its "Change units" control (GP-S03); and the sections call the same commands in the same order as the normal flow (`customer.create`, `recipient.create`, `pricePolicy.create`, `rental.createDraft`, then `rental.reserve` with its `preview_hash`). Quick mode shall skip no rule: eligibility and ineligible reasons (GP-006, GP-039), recalculation and the stale-price block (GP-040), conflict alternatives (GP-041), `PRICE_CHANGED` (GP-056), no hold before reserve (GP-003) and web-only creation (GP-038). It adds no command and no state. `v1`. | optional | RNT-01, RNT-02, RNT-03 | v1 |
| GP-067 | When the handover scan step starts (GP-S07 step 1 and the scan section of GP-S12), the system shall open the scan control in its `continuous` variant by default, so a batch needs no tap between scans. Each accepted scan shall still be persisted before feedback (GP-044), each result shall still give text, haptic (mobile) and sound where enabled (GP-046), a wrong unit shall not close the control, and after the last expected unit the control shall close itself and announce "{n} of {n} scanned". The lookup scan opened from a header or a Scan button stays `single`. `v1`. | event | HND-01, AST-04 | v1 |
| GP-068 | Before step 1 of the handover stepper (GP-S07) and of the counter handover (GP-S12), the screen shall show the capture preflight of EVD-030: the evidence the organization requires per laptop, how long it usually takes, and the result of the storage check (EVD-020). The preflight shall block nothing the rules allow, and shall not appear again once the first unit has been scanned. `v1`. | event | HND-02 | v1 |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md). The **Path** column uses its terms.

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `rental.createDraft` | online-only | `rental.createDraft` | Draft + preview | `VALIDATION_FAILED` | GP-001..003, GP-038 |
| `rental.reserve` | online-only | `rental.reserve` | Reservations held, rental `reserved`, terms version pinned; billing schedule of each monthly line generated, rent already owed posted (GP-061; Wave 7) | `RESERVATION_CONFLICT`, `PRICE_CHANGED`, `INVALID_TRANSITION`, `VALIDATION_FAILED` | GP-004..006, GP-036, GP-041, GP-042, GP-056, GP-061 |
| `rental.cancel` | online-only | `rental.cancel` | Rental `cancelled`, reservations released. Posted rent (only after the start date) is reversed by rental-finance; unposted billing periods superseded | `INVALID_TRANSITION`, `CHARGE_ALREADY_INVOICED` (Wave 7, RF-058) | GP-007, GP-061 |
| `contract.render` | online-only | `contract.render` | Immutable PDF revision stored on the rental | `INVALID_TRANSITION` (rental still `draft`), `TERMS_TEMPLATE_MISSING`, `FORBIDDEN` | GP-035..037 |
| `action.propose` (DELIVER/COLLECT/RETURN) | online-only | `action.propose` | Action `approved` (approver `system`) | `INVALID_TRANSITION` | GP-009, GP-021, GP-049 |
| `action.assign` | online-only | `action.assign` | Action `assigned` | `FORBIDDEN` | GP-009, GP-021 |
| `action.start` | offline-capable | `action.start` | Action `executing` (all action types) | `INVALID_TRANSITION` | GP-009 |
| `handover.scanOut` | offline-capable | `handover.scanOut` | Line item scanned | `SERIAL_MISMATCH` | GP-010, GP-011, GP-044, GP-046 |
| `handover.recordCondition` | offline-capable | `handover.recordCondition` | Checklist + evidence refs | `VALIDATION_FAILED` | GP-013 |
| `handover.complete` (one per line) | offline-capable | `handover.complete` | Custody → delivering staff, asset `out` | `EVIDENCE_MISSING`, `ACCESSORY_UNRESOLVED`, `STALE_STATE`, `INVALID_TRANSITION` | GP-012..015, GP-043, GP-045, GP-048 |
| `handover.acknowledgeOnDevice` *(proposed)* | offline-capable | `handover.complete` | Custody → recipient, method `signature`, signer name | `STALE_STATE`, `INVALID_TRANSITION`, `VALIDATION_FAILED` | GP-016, GP-047, GP-048 |
| `handover.acknowledge` | link-api (purpose `handover_ack`) | link token scope | Custody → recipient, method `link_ack` | `LINK_INVALID`, `VALIDATION_FAILED` | GP-016..018, GP-052 |
| `link.issue` / `link.revoke` | online-only | `link.issue` / `link.revoke` | Token created / revoked | `FORBIDDEN` | GP-017, GP-018 |
| `return.scanIn` | offline-capable | `return.scanIn` | Custody → warehouse, asset `inspection` | `SERIAL_MISMATCH`, `INVALID_TRANSITION` | GP-022, GP-024 |
| `return.recordAccessories` | offline-capable | `return.recordAccessories` | Discrepancies created | `VALIDATION_FAILED` | GP-023 |
| `inspection.record` | offline-capable | `inspection.record` | Inspection + findings | `VALIDATION_FAILED` | GP-026 |
| `inspection.markReady` | online-only | `inspection.markReady` | Asset `available` | `INVALID_TRANSITION` | GP-027, GP-054 |
| `deposit.record` | online-only | `deposit.record` | `deposit_held` entry | `VALIDATION_FAILED` | GP-029 |
| `deposit.release` | online-only | `deposit.release` | `deposit_released` entry | `INVALID_TRANSITION`, `VALIDATION_FAILED` | GP-030, GP-032 |
| `deposit.adjust.propose` / `.approve` (`.approve` takes optional `soloApproval`, Wave 7) | online-only | `deposit.adjust.propose` / `.approve` (not proposer, or solo-owner exception WSP-053) | Pending → `deposit_adjusted`; a solo approval is flagged `self_approved` | `APPROVAL_REQUIRED`, `FORBIDDEN` (detail `solo_eligible`), `VALIDATION_FAILED` (solo reason) | GP-031, GP-032, GP-055 |

Notes:
- `rental.confirm` does **not** exist in any registry or spec (checked 2026-10-27). `rental.reserve` is the only draft → reserved transition (GP-042).
- On the server, `handover.*`, `return.*` and `inspection.record` require their Smart Action to be `executing` and call the completion rule of [smart-actions](../smart-actions/spec.md) (SA-013, SA-040).
- Reads used by the screens (`useRentals`, `useRental`, `useDueLines`, `useEligibleUnits`, `useHandoverLines`, `useInspection`, `useDeposit`) come from the local replica. `pricing.preview` is an online read owned by rental-finance.

New codes registered in the Commands & sync registry earlier: `SERIAL_MISMATCH`, `EVIDENCE_MISSING`, `APPROVAL_REQUIRED`, `LINK_INVALID`. New in this revision: see §5.x.

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, online-only | `contract.render` (already a reserved name in [_vocabulary §13](../_vocabulary.md); it needs to be registered here, because it renders and stores a document) |
| CMD §5.1, offline-capable | `handover.acknowledgeOnDevice` *(proposed name)*: the on-device signature path of GP-016. The registry today lists `handover.acknowledge` only as link-api, so an offline signature has no command. Permission reuses `handover.complete`. |
| CMD §5.2 errors | `422 TERMS_TEMPLATE_MISSING` (`gp.error.termsMissing`): no active terms template when rendering a contract · `422 ACCESSORY_UNRESOLVED` (`gp.error.accessoryUnresolved`): a required accessory is neither issued nor waived at `handover.complete` (GP-012). No other new codes. |
| `rental.confirm` | **Confirmed absent.** No registry, spec, PRD line or prototype screen uses it. |
| Permission keys | None new. `contract.render` is already in [Appendix A.3](../workspace-and-team/spec.md#a3-rentals-handover-return-inspection) (owner yes, operations yes, warehouse no, technician no). |
| Appendix A.3 | Add the row `handover.acknowledgeOnDevice` → "uses `handover.complete`" (no new key). |
| Wave 7 (2026-10-29) | **None.** GP-S12 and "Hand over now" use `action.propose`, `action.assign`, `action.start`, `handover.scanOut`, `handover.recordCondition`, `handover.complete`, `handover.acknowledgeOnDevice`, `link.issue`, `evidence.capture` and the evidence upload commands as registered. No new command, error code or permission key. The `/open/action/:actionId` link is a route owned by app-shell (SHL-055), not a command. `handover.acknowledgeOnDevice` is also sent by the web client (a web browser is a device); the registry may keep the name. |

### 5.y Design-system requests

- `ScanSheet` handover and return modes: an expected-units list with per-unit progress ("14 of 20"), a wrong-unit state with Re-scan, duplicate-scan feedback and a batch-resume state. The existing lookup mode (CAT-028) records nothing. These modes record a movement through the command. If the DS prefers one composite with a `purpose` prop, this is the purpose set: `lookup`, `handover`, `return`.
- `AssetCard` variant `selectable` with `ineligibleReason` slot: for the unit picker (GP-039). The reason is text, not a tooltip.
- `StepHeader`: "Step n of N: name" with `aria-current="step"` (web) and an accessibility announcement (mobile), used by the wizard and the stepper (GP-053). Built from existing primitives.
- `AccessoryChecklist` waiver variant: a missing required item shows `DisabledReason` "Needs operations to waive" for warehouse, or a reason field for operations.

- `ScanField` `continuous` variant with a results list on the web (USB keyboard-wedge scanner, webcam, typed serial) and the default-`continuous` setting for handover (GP-067).
- A QR display on the web: a `Dialog` with an image generated in the browser from the link and a read-only copy field. No new composite; if the design system prefers, a `QrCode` primitive in Appendix D.
- `EvidenceCapture` web mode (webcam photo, file picker, photos only) and the preflight slot (EVD-030, EVD-031).

### 5.z Cross-spec asks

| # | Ask | To |
|---|---|---|
| 1 | Register `contract.render` and `handover.acknowledgeOnDevice`, and the two new error codes, as in §5.x | commands-and-sync |
| 2 | State that DELIVER completes when the **last line** is acknowledged or released, not on the first acknowledgement (GP-045 leaves the action `executing` while any line is open). *Done in Wave 5 (#8): SA-063.* `rental.cancel` calls the system-cancel with reason `rental_cancelled` for open DELIVER actions of released lines | smart-actions |
| 3 | Confirm `handover_ack` links are one per handover (= per line) and that the page content in GP-052 is the purpose page for LNK-022. Answer LNK-OQ-03 as "No" (consistent with Appendix A) | secure-links |
| 4 | Provide the route and the `rental.amendDates.propose` entry that GP-050 links to | extensions (*Planned*) |
| 5 | Provide `pricing.preview` as an online read returning per-line rationale and the expected deposit in paise (RNT-03, FIN-01) | rental-finance (*Planned*) |
| 6 | Use the fixed notice types `rental_reserved`, `handover_acknowledged`, `line_returned` (GP-034); no new type is needed | notifications (*Planned*) |
| 7 | Answer GP-OQ-08: does "cancellation after reservation" (WSP-023) apply to `rental.cancel` of a `reserved` rental? | workspace-and-team |
| 8 | Add `gp.*` state aliases only if the state map needs them. All rental, line, action, asset, discrepancy and ledger values already map in Appendix B | design-system |
| 9 | Provide `ScanSheet` handover/return modes and the per-unit capture checklists for DELIVER, RETURN and INSPECT | asset-catalog, evidence-video-ai |
| 10 | No `_vocabulary.md` change is needed. | integrator |
| 11 | Add the route `/open/action/:actionId` (SHL-055) and the screen SHL-S14, and the web route `/actions/:actionId/handover` for GP-S12 (SHL-056) | app-shell |
| 12 | Add EVD-030 (capture preflight), EVD-031 (web photo capture) and the amended EVD-020, EVD-023 | evidence-video-ai |
| 13 | On web, SA-S02's "Open step" for an `executing` DELIVER should open GP-S12 (the mobile deep link is unchanged); "Hand over now" relies on SA-023 and SA-035 as written. Not edited in Wave 7, because only SA-S01's Scan button was in scope | smart-actions |
| 14 | ONB-S10 and ONB-048…052 drive GP-S02 quick mode (GP-066); the `first_rental` checklist action opens ONB-S10 or GP-S05 | onboarding-and-import |
| 15 | Confirm that `NO_PRICE_POLICY` (RF-011) is still returned by `pricing.preview` unchanged and that `pricePolicy.create` (RF-002) is the command quick mode sends. rental-finance is not edited | rental-finance |
| 16 | Add GP-S12 to the Home queue "Open step" for DELIVER on web, if the integrator wants it (HOM-S04) | home-and-reports |

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. **No unmapped custom UI.**

**Where the screens live.**
- **Web sidebar → Rentals** (`rental.read`): list, new-rental wizard, detail, due list, deposit panel. Owner and operations have full access. Warehouse sees the list and detail read-only (no money).
- **Mobile → Rentals tab** (`rental.read`): list, detail and the due segment, all read-only. No role sees a create or reserve entry (H-10). A technician has no Rentals tab (app-shell).
- **Mobile → Actions tab → My actions**: the assigned DELIVER, COLLECT/RETURN and INSPECT actions open the handover stepper, the return screen and the inspection screen.
- **External link**: `/l/:token` with purpose `handover_ack` (app-shell SHL-S05 shell).

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| GP-S01 | Rental list | W, M (read-only) | `/rentals`; Rentals tab | owner, operations, warehouse (read-only) | New rental (W only) | Sidebar, tab, Home exception rows | GP-008, GP-038 |
| GP-S02 | New rental wizard | W | `/rentals/new` | owner, operations | Next; on step 5 "Reserve N units" | S01 "New rental"; customer detail; onboarding checklist | GP-001..005, GP-040..042, GP-053, GP-066 |
| GP-S03 | Unit picker | W | Step 4 of S02 (`/rentals/new?step=units`) | owner, operations | Next: preview | S02 step 3 | GP-006, GP-025, GP-039 |
| GP-S04 | Conflict state | W | Same URL as S02, after `RESERVATION_CONFLICT` | owner, operations | Reserve with the alternative | S02 "Reserve" | GP-004, GP-005, GP-041 |
| GP-S05 | Rental detail | W, M (read-only) | `/rentals/:rentalId`; Rentals tab → row | owner, operations, warehouse (read-only, no money) | State-dependent: Create DELIVER, or Create COLLECT | S01, S06, S11, Home, notices | GP-007, GP-008, GP-035..037, GP-038, GP-048, GP-063 |
| GP-S06 | Due and overdue list | W, M (read-only) | `/rentals/due`; Rentals tab → "Due" segment | owner, operations, warehouse (read-only) | Create COLLECT | Sidebar, Home count tiles, S05 | GP-020, GP-021, GP-050, GP-051 |
| GP-S07 | Handover stepper | M | Actions → DELIVER action → "Start handover" | owner, operations, warehouse (assigned) | Next; on step 5 "Complete" | My actions | GP-009..016, GP-043..049, GP-053, GP-067, GP-068 |
| GP-S08 | Return | M | Actions → COLLECT/RETURN action → "Start return" | owner, operations, warehouse (assigned) | Scan; "Done" | My actions | GP-021..024 |
| GP-S09 | Inspection | M, W | M: Actions → INSPECT. W: `/assets/:assetId/inspection` | owner, operations, technician (assigned) | Mark ready | My actions, asset detail | GP-025..028, GP-054 |
| GP-S10 | Acknowledgement link page | L | `/l/:token` (purpose `handover_ack`) | recipient | I received this | Link sent by email or shown as QR on the handover | GP-016..018, GP-052 |
| GP-S11 | Deposit panel | W | Section of S05; `/rentals/:rentalId/deposit` | owner (full), operations (rental-level, cannot approve) | Record deposit / Release | S05 | GP-029..033, GP-055 |
| GP-S12 | Counter handover (web) | W | `/actions/:actionId/handover` (opened from S05 "Hand over now", SA-S02 "Open step" on web, the Actions table) | owner, operations, warehouse (assigned action) | Next; on the last step "Complete N handovers" | S05, SA-S02, Home queue | GP-009..016, GP-043..049, GP-053, GP-062..065, GP-067, GP-068 |

### 6.2 Per-screen spec

The five operator questions: **what we own · who has it · what's next · what changed · what to collect**.

#### GP-S01 Rental list

- **Purpose:** what's next, who has it.
- **Content priority:**
  1. Rental ID and customer
  2. `StatusChip` (`rental.status`)
  3. Dates and unit count
  4. Overdue marker (derived)
  5. Deposit state (hidden for warehouse)
- **Layout:** web `DataTable` (server-side sort, filter by status, customer, date range). Mobile `RecordList`, one card per rental.
- **Actions:** primary "New rental" (W, `rental.createDraft`). Row opens S05. Mobile has no create control. While the organization has no rental, a secondary link "Quick start" opens the first-rental quick start (ONB-S10, ONB-OQ-15). (amended 2026-10-29, Wave 7)
- **Data:** `useRentals({status, customerId, q, page})`.

#### GP-S02 New rental wizard (with S03 and S04)

- **Purpose:** what's next (reserve real stock without double-booking).
- **Steps:**
  1. **Customer**: search or pick; link to create a customer (customers spec).
  2. **Recipients**: one or more recipients from this customer. Each unit is later assigned a recipient.
  3. **Dates and rate**: start and end date (org timezone, `DateRangeField`) and rate basis (`daily`, `weekly`, `monthly`).
  4. **Units**: model and count, then the picker (S03).
  5. **Preview and reserve**: per-line rationale, expected deposit, terms version that will apply, "Reserve N units".
- **Quick mode (Wave 7, GP-066):** when opened from ONB-S10, the five steps are sections of one page, units default to the lowest-numbered eligible units with a "Change units" control (S03), and every rule below still applies. The wizard is unchanged in normal mode.
- **Rules:** Back keeps entered data. Nothing is held until Reserve (GP-003). A draft is created by `rental.createDraft` at step 5 entry, so the preview is computed on the server. Changing any input re-runs the preview (GP-040).
- **Actions:** primary Next / "Reserve N units". Secondary Back, Cancel (leaves the wizard, with `ConfirmDangerous` if data was entered).
- **Data:** `useCustomers`, `useRecipients(customerId)`, `useEligibleUnits`, `pricing.preview`. Commands: `rental.createDraft`, `rental.reserve`.

```
Web S02 · step 4 of 5 (xl)
┌ Rentals / New ────────────────────────────────────────────────────────────┐
│ New rental · Northwind Tech                                                │
│ ✓ Customer ─ ✓ Recipients ─ ✓ Dates ─ ● Units ─ ○ Preview and reserve       │
│ Step 4 of 5: Units                                                         │
│ ┌ Pick units · 1 Nov – 31 Jan (Asia/Kolkata) ──┐ ┌ Price preview ─────────┐ │
│ │ Model [Dell Latitude 5440 ▾]   Selected 3/3  │ │ 3 × Dell Latitude 5440 │ │
│ │ [x] GL-000231  Available · Grade A           │ │ ₹1,500 × 3 months      │ │
│ │ [x] GL-000232  Available · Grade A           │ │            ₹13,500     │ │
│ │ [x] GL-000234  Available · Grade B           │ │ Expected deposit       │ │
│ │ [ ] GL-000118  In inspection, not ready      │ │            ₹15,000     │ │
│ │ [ ] GL-000233  Reserved 15 Nov to 30 Dec     │ │ Monthly policy from    │ │
│ │                (R-1044)                      │ │ 1 Nov. Whole periods.  │ │
│ └──────────────────────────────────────────────┘ └────────────────────────┘ │
│ [ Back ]                                              [ Next: preview ]     │
└────────────────────────────────────────────────────────────────────────────┘
```

#### GP-S03 Unit picker

- **Purpose:** what we own (which units are really free for these dates).
- **Content priority:**
  1. Model selector and "Selected x of N"
  2. Eligible units (checkbox, business ID, grade, location)
  3. Ineligible units, disabled, each with its reason as text (GP-039)
- **Layout:** list of `AssetCard` (selectable variant), eligible first, ineligible below under "Not available for these dates". Filter by grade and location.
- **Data:** `useEligibleUnits({modelId, from, to})` from the replica; the server re-checks on reserve (GP-005, GP-006).

#### GP-S04 Conflict state

- **Purpose:** what's next after a lost race.
- **Content priority:**
  1. Alert: "Couldn't reserve. No units were reserved."
  2. Conflicting lines, each with its reason (rental ID, dates)
  3. `ConflictAlternatives` per conflicting line (same model, same dates, up to GP-OQ-05)
  4. "Change dates" when no alternatives exist
- **Actions:** primary "Reserve with {unit}" after choosing alternatives. Alternatives replace only the conflicting line (GP-041).
- **Data:** the `RESERVATION_CONFLICT` problem body (lines, alternatives).

#### GP-S05 Rental detail

- **Purpose:** who has it, what's next, what changed.
- **Content priority:**
  1. `RecordHeader`: ID, customer, dates, rate basis, `StatusChip`
  2. Contract line: "Contract: terms version N, accepted by X on D" or "Not accepted yet", and the PDF button
  3. Lines `DataTable`: unit, recipient, `rental_line.status`, custody, `asset.state` (with derived "awaiting acknowledgement" and "overdue" labels)
  4. Next valid actions (Create DELIVER / COLLECT / Cancel)
  5. Queued markers (CMD-016)
  6. Deposit summary (S11), hidden for warehouse
  7. Links panel (secure-links LNK-S05)
  8. History `ActionTimeline` (typed events only)
- **Actions:** primary depends on status: `reserved` → "Create DELIVER"; `active`/`partially_returned` → "Create COLLECT". Secondary: Hand over now (web, `reserved` rental, GP-063), Contract PDF, Cancel rental (`ConfirmDangerous`; disabled with reason once any line is dispatched). Dangerous: Cancel rental.
- **Data:** `useRental(id)`, `useRentalHistory(id)`, `useLinks({rentalId})`. Commands: `action.propose`, `rental.cancel`, `contract.render`.

```
Web S05 (xl)
┌ Rentals / R-1042 ─────────────────────────────────────────────────────────┐
│ R-1042 · Northwind Tech                       [Active] [ Contract PDF ]    │
│ 1 Nov – 31 Jan · monthly · 4 units · Contract: terms v3, accepted by       │
│ Riya Sharma, 2 Nov 11:42                                                   │
│ ┌ Units ─────────────────────────────────────────┐ ┌ Next ───────────────┐ │
│ │ Unit       Recipient     Line       Custody    │ │ [Create DELIVER (1)]│ │
│ │ GL-000123  Riya Sharma   ● Out      Awaiting   │ │ [Create COLLECT   ] │ │
│ │                                     acknowl.   │ │ [Cancel rental    ] │ │
│ │ GL-000124  Kabir Mehta   ● Out      With       │ │   disabled: a unit  │ │
│ │                                     recipient  │ │   was dispatched    │ │
│ │ GL-000126  not set       ○ Reserved Available  │ ├ Deposit ────────────┤ │
│ │            Handover queued: saved on this device│ │ Held      ₹10,000   │ │
│ └────────────────────────────────────────────────┘ │ Released  ₹0        │ │
│ ┌ History ──────────────────────────────────────┐  │ ⏳ ₹1,200 waiting   │ │
│ │ 2 Nov 11:42  Handover acknowledged · GL-000123│  │ for approval        │ │
│ │ 2 Nov 10:05  Handover completed · GL-000123   │  │ [Open deposit]      │ │
│ │ 1 Nov 09:10  Reserved · 4 units               │  └─────────────────────┘ │
│ └───────────────────────────────────────────────┘                          │
└────────────────────────────────────────────────────────────────────────────┘
```

#### GP-S06 Due and overdue list

- **Purpose:** what to collect.
- **Content priority:**
  1. Overdue section (days late, oldest first)
  2. Due in the next 7 days
  3. Each row: unit, rental, customer, recipient, due date (`OrgDate`), `StatusChip`
- **Actions:** primary per row "Create COLLECT" (W, `action.propose`). Secondary "Extend" (GP-050, only where the extensions route exists). Rows are derived (GP-051); no snooze, assign or comment.
- **Data:** `useDueLines({withinDays: 7})`.

#### GP-S07 Handover stepper

- **Purpose:** who has it (move custody, with proof).
- **Steps (one DELIVER action, many units):**
  0. **Preflight** (before step 1, GP-068): the capture time cost and the storage check of EVD-030.
  1. **Scan**: scan every unit of the action (batch). The scan opens in the `continuous` variant by default (GP-067). A list shows each unit as Waiting or Scanned. Wrong unit → `SERIAL_MISMATCH` with text, haptic and sound (GP-046) and "Re-scan". Manual entry with reason "Label unreadable" is always available (GP-011).
  2. **Accessories** (per unit): `AccessoryChecklist` against the model's required items. A missing required item blocks completion until operations waives it (GP-012).
  3. **Condition** (per unit): checklist and `EvidenceCapture` for the org's mandated count (GP-013).
  4. **Acknowledge** (per unit): `SignaturePad` (drawn or typed name), or "Send acknowledgement link" to the recipient's verified email.
  5. **Done**: summary, "18 handed over · 1 queued · 1 needs attention". Units that failed show the reason and "Review" (GP-045).
- **Resume:** reopening after an app kill returns to the same step with all scans restored (GP-044).
- **Queued:** while offline, steps 2 to 4 save locally and the unit shows "Handover queued: saved on this device" (GP-048). It is never shown as handed over until `synced`.
- **Actions:** primary one per step ("Next", "Complete handover"). Secondary "Enter serial instead", "Skip to next unit". No dangerous action; leaving the flow keeps progress.
- **Data:** `useHandoverLines(actionId)`, `useAssetBySerial` (local). Commands: `action.start`, `handover.scanOut`, `handover.recordCondition`, `handover.complete` (per line), `handover.acknowledgeOnDevice`, `link.issue`.

```
Mobile S07 step 1 (scan)                    Mobile S07 step 4 (acknowledge)
┌────────────────────────────────┐          ┌────────────────────────────────┐
│ ← Hand over · R-1042           │          │ ← Hand over · R-1042           │
│ Step 1 of 5: Scan              │          │ Step 4 of 5: Acknowledge       │
│ ●━━○━━○━━○━━○                  │          │ ○━━○━━○━━●━━○  GL-000126 (3/4) │
│ ┌ camera ───────────────────┐  │          │ Riya Sharma confirms she       │
│ │      [  scanning…  ]      │  │          │ received GL-000126 and:        │
│ └───────────────────────────┘  │          │ ✓ Charger 65W  ✓ Laptop bag    │
│ ✓ GL-000125 matched. 3 of 4    │          │ ┌ sign here ────────────────┐  │
│ ✗ Wrong unit. GL-000140 is not │          │ │                           │  │
│   on this handover. Scan       │          │ └───────────────────────────┘  │
│   GL-000126.      [ Re-scan ]  │          │ [ Type full name instead ]     │
│ GL-000123  ✓ Scanned           │          │ [ Send acknowledgement link ]  │
│ GL-000124  ✓ Scanned           │          │ ───────────────────────────    │
│ GL-000125  ✓ Scanned           │          │ ⏳ Handover queued: saved on    │
│ GL-000126  ○ Waiting           │          │    this device                 │
│ [ Enter serial instead ]       │          │ [      Confirm handover     ]  │
│ [      Next: accessories     ] │          └────────────────────────────────┘
└────────────────────────────────┘
```

#### GP-S08 Return

- **Purpose:** what to collect; who has it (custody back to stock).
- **Steps:** 1. **Scan in** each returned unit (wrong unit → `SERIAL_MISMATCH`). 2. **Accessories received** against what was issued; each missing item becomes an `accessory_missing` discrepancy (no charge, GP-023). 3. **Moved to inspection**: the unit shows "{unit} moved to inspection".
- **Partial returns:** the footer shows "2 of 3 units returned. 1 still out." Other lines stay untouched (GP-024).
- **Actions:** primary "Done" once at least one unit is scanned. Offline-capable.
- **Data:** `useHandoverLines`-style `useReturnLines(actionId)`. Commands: `action.start`, `return.scanIn`, `return.recordAccessories`.

#### GP-S09 Inspection

- **Purpose:** what we own (is the unit ready to rent again).
- **Content priority:**
  1. `AssetCard` with state `inspection` and the return context
  2. Checklist and condition grade (A to D)
  3. Findings (each `undecided`, `confirmed` or `dismissed`)
  4. AI suggestions in a separate panel (evidence spec; `AISuggestionPanel`)
  5. Blockers list: failed inspection, open discrepancies (`DiscrepancyList`), undecided findings
- **Actions:** primary "Mark ready" (online-only; disabled with the blocker list, GP-054). Secondary "Record inspection" (offline-capable), "Add finding". A failed inspection leaves the unit in `inspection` (GP-028).
- **Data:** `useInspection(assetId)`. Commands: `inspection.record`, `inspection.markReady`.

#### GP-S10 Acknowledgement link page

- **Purpose:** who has it (the recipient confirms).
- **Content priority:**
  1. Device model and serial
  2. Issued accessories
  3. Terms version, and "Read the terms"
  4. Full-name field (required)
  5. Primary "I received this"
- **Done state:** "Thank you. Your receipt is recorded." and nothing else.
- **Invalid, expired, revoked or used:** the neutral page from secure-links (LNK-S03): "This link is no longer valid", no organization name, no data (GP-018).
- **Frame:** `LinkPageShell`, one column 360 to 480 px, no app navigation.
- **Data:** `link.resolve` (read, secure-links). Command: `handover.acknowledge`.

#### GP-S11 Deposit panel

- **Purpose:** what we own (money held for this rental).
- **Content priority:**
  1. Held, released, adjusted, remaining per line (`MoneyAmount`)
  2. Pending adjustment `ApprovalBanner`
  3. Ledger entries list (read-only, insert-only; reversals shown as entries)
- **Actions:** primary "Record deposit" (when none held) or "Release" (per returned, clean line). Secondary "Propose deduction" (needs reason and linked discrepancy or finding), "Approve" (owner, not the proposer). Dangerous: reversal (`ConfirmDangerous`).
- **Rules:** release is disabled with a visible reason for a line that is not returned or has an open discrepancy or finding (GP-030). Amounts are paise underneath.
- **Data:** `useDeposit(rentalId)`. Commands: `deposit.record`, `deposit.release`, `deposit.adjust.propose`, `deposit.adjust.approve`.

#### GP-S12 Counter handover (web)

- **Purpose:** who has it (move custody, with proof), for an owner or operations user at a desk with the customer. Same questions, rules and evidence as GP-S07; only the device differs.
- **Steps (one DELIVER action, many units; three steps on a desk screen):**
  0. **Preflight** (GP-068): "Each laptop needs {n} photos. About {m} minutes each." and the storage check result (EVD-030).
  1. **Units and accessories** (Step 1 of 3): scan with a USB scanner (keyboard wedge into `ScanField`), the webcam, or a typed serial with the reason "Label unreadable" (GP-010, GP-011, GP-067). Each scanned unit shows its `AccessoryChecklist` beside it; a missing required item blocks that unit until operations waives it with a reason (GP-012).
  2. **Photos and acknowledgement** (Step 2 of 3), per unit: condition checklist and photos by webcam, by file ("From file", where the organization allows gallery import, EVD-019), or "Use my phone" (GP-065); the counter shows "{count} of {required} photos stored" (GP-013, EVD-031). Then the recipient's acknowledgement: `SignaturePad` (drawn or typed name, equal methods, GP-047) or "Send acknowledgement link".
  3. **Done** (Step 3 of 3): "{done} handed over · {failed} need attention", with the reason and "Review" for any line that failed (GP-045).
- **Commands:** one `handover.scanOut` per accepted scan, `handover.recordCondition`, one `handover.complete` per ready line, `handover.acknowledgeOnDevice` or `link.issue`. All are the commands of GP-S07; none is new.
- **Online-only in v1 (GP-064):** nothing is queued on the web. Offline shows `OfflineBanner` and disables the actions with "Needs connection", and offers "Use my phone".
- **Actions:** primary one per step ("Next", "Complete N handovers"). Secondary "Use my phone", "Enter serial instead", "Send acknowledgement link". No dangerous action; leaving keeps progress, because every accepted scan and stored photo is already on the server.
- **Data:** `useHandoverLines(actionId)`, `useAssetBySerial` (local replica); the evidence upload commands of evidence-video-ai. Commands: `action.start` (if not started), `handover.scanOut`, `handover.recordCondition`, `handover.complete`, `handover.acknowledgeOnDevice`, `link.issue`.

```
Web S12 · step 1 of 3 (xl)
┌ Rentals / R-1042 / Hand over ──────────────────────────────────────────────┐
│ Hand over R-1042 · Northwind Tech                       [ Use my phone ]    │
│ ● Units and accessories ─ ○ Photos and acknowledgement ─ ○ Done             │
│ Step 1 of 3: Units and accessories                                          │
│ ⏱ Each laptop needs 4 photos. About 2 minutes each. Storage is fine.        │
│ ┌ Scan ────────────────────────────────┐ ┌ Units ────────────────────────┐ │
│ │ [ Scan or type a serial ........ ]   │ │ GL-000123  ✓ Scanned           │ │
│ │ ✓ GL-000125 matched. 3 of 4 scanned  │ │   ✓ Charger 65W  ✓ Laptop bag  │ │
│ │ ✗ Wrong unit. GL-000140 is not on    │ │ GL-000126  ○ Waiting           │ │
│ │   this handover. Scan GL-000126.     │ │   ✗ Charger 65W is required    │ │
│ │ [ Use the webcam ] [ Enter serial    │ │     and not issued. Needs      │ │
│ │   instead ]                          │ │     operations to waive        │ │
│ └──────────────────────────────────────┘ └────────────────────────────────┘ │
│ [ Cancel ]                                  [ Next: photos and acknowledge ]│
└─────────────────────────────────────────────────────────────────────────────┘
Web S12 · step 2 of 3
│ GL-000123 · Riya Sharma                                                     │
│ Photos 4 of 4 stored  [ Use the webcam ] [ Choose photo files ]             │
│ ┌ photo ┐ ┌ photo ┐ ┌ photo ┐ ┌ photo ┐                                     │
│ Riya Sharma confirms she received GL-000123 and: ✓ Charger 65W              │
│ ┌ sign here ─────────────────┐  [ Type full name instead ]                 │
│ [ Send acknowledgement link ]            [ Complete 2 handovers ]           │
```

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| GP-S01 table / list | TanStack Table + `Table` | `FlatList` rows | `DataTable` (W), `RecordList` (M) | Server-side sort and filter (DS-021) |
| GP-S01 status and filters | `Badge`, `Select`, `Input` | `Badge`, picker sheet | `StatusChip` / `StateBadge` | Text + icon, not colour alone |
| GP-S02 stepper header | — | — | `StepHeader` (DS request §5.y) | `aria-current="step"` |
| GP-S02 customer and recipient fields | `Command` + `Popover` combobox, `Checkbox` | n/a (web only) | — | Recipients from customers spec |
| GP-S02 dates | `Calendar` in `Popover`, `Input` | n/a | `DateRangeField`, `OrgDate` | Org timezone, typed entry allowed |
| GP-S02 rate basis | `RadioGroup` | n/a | — | `daily`, `weekly`, `monthly` |
| GP-S02 preview | `Card`, `Table` | n/a | `PriceBreakdown`, `MoneyAmount` | Integer paise, en-IN grouping |
| GP-S02 reserve | `Button` | n/a | `PrimaryActionBar` | One primary |
| GP-S03 unit rows | `Checkbox` + row | n/a | `AssetCard` (selectable, `ineligibleReason`) | Reason as text |
| GP-S04 alert and alternatives | `Alert` | n/a | `ConflictAlternatives`, `DiscrepancyList`-style line reasons | `role="alert"` |
| GP-S05 header | — | `Header` | `RecordHeader`, `DetailLayout` | — |
| GP-S05 lines | TanStack Table + `Table` | `RecordList` | `DataTable`, `RecordList`, `StatusChip`, `AssetCard` (M) | Derived labels shown |
| GP-S05 actions | `Button`, `AlertDialog` | n/a (read-only) | `PrimaryActionBar`, `ConfirmDangerous`, `DisabledReason` | Cancel is dangerous |
| GP-S05 history | `ScrollArea` | `FlatList` | `ActionTimeline` | Read-only, no composer |
| GP-S05 contract | `Button`, `Tooltip` | `Button` (open PDF) | `DisabledReason` | Needs connection to render |
| GP-S06 table / list | TanStack Table + `Table` | `FlatList` rows | `DataTable`, `RecordList`, `OrgDate`, `StatusChip` | Derived at read time |
| GP-S06 row actions | `Button`, `DropdownMenu` | n/a (read-only) | `DisabledReason` | Create COLLECT, Extend |
| GP-S07 stepper | — | `Progress` | `StepHeader` | Step n of 5 |
| GP-S07 scan | n/a | `Dialog`/full-screen sheet | `ScanSheet` (handover mode), `AssetCard` | Manual path always visible |
| GP-S07 accessories | n/a | `Checkbox`, `Switch` | `AccessoryChecklist`, `DisabledReason` | Waiver variant |
| GP-S07 condition | n/a | `Checkbox`, camera | `EvidenceCapture`, `EvidenceGrid` | Per evidence spec |
| GP-S07 acknowledge | n/a | `Input`, `Tabs` (draw / type) | `SignaturePad` | Typed-name equal method |
| GP-S07 status | `Toast` | `Toast`, `Badge` | `StatusChip` (Queued/Synced), `OfflineBanner` | CMD-016 marker |
| GP-S08 scan, accessories | n/a | as S07 | `ScanSheet` (return mode), `AccessoryChecklist`, `DiscrepancyList` | Missing item = discrepancy |
| GP-S09 checklist and grade | `Checkbox`, `RadioGroup` | `Checkbox`, `RadioGroup` | `EvidenceCapture`, `StateBadge` | — |
| GP-S09 findings and AI | `Card`, `Dialog` | `Card`, sheet | `DiscrepancyList`, `AISuggestionPanel` | AI never decides |
| GP-S09 mark ready | `Button` | `Button` | `PrimaryActionBar`, `DisabledReason` | Blockers as visible text |
| GP-S10 frame | link kit `Card` | n/a (link pages are web) | `LinkPageShell` | 360 to 480 px |
| GP-S10 name and confirm | `Input`, `Button` | n/a | `DisabledReason` | Error tied to field |
| GP-S10 invalid | — | n/a | `LinkPageShell.Neutral` | Same for every failure |
| GP-S11 amounts | `Table` | n/a | `MoneyAmount`, `PriceBreakdown` | Paise underneath |
| GP-S11 approval | `Alert`, `Button` | n/a | `ApprovalBanner`, `ConfirmDangerous`, `DisabledReason` | Proposer sees reason text |
| GP-S12 stepper header | `StepHeader` | n/a | `StepHeader` | "Step n of 3: name", `aria-current="step"` (GP-053) |
| GP-S12 preflight | `Alert` | n/a | `EvidenceCapture` preflight slot (EVD-030), `DisabledReason` | Time cost and storage as text |
| GP-S12 scan | `Input` + `Button` | n/a | `ScanField` (`continuous`), `AssetCard` | USB wedge, webcam or typed; manual with reason |
| GP-S12 accessories | `Checkbox`, `Switch` | n/a | `AccessoryChecklist`, `DisabledReason` | Waiver variant, operations only |
| GP-S12 photos | `Button`, file `Input` | n/a | `EvidenceCapture` (web, photos), `EvidenceUploader`, `EvidenceGrid` | Webcam or file; status per item |
| GP-S12 acknowledge | `Input`, `Tabs` (draw / type) | n/a | `SignaturePad` | Typed name is an equal method |
| GP-S12 use my phone | `Dialog`, `Button`, read-only `Input` | n/a | `DisabledReason` | QR image from the link, plus copy field |
| GP-S12 status | `Toast`, `Alert` | n/a | `StatusChip`, `OfflineBanner`, `StaleLabel` | Online-only: no Queued state |
| GP-S05 "Hand over now" | `Button` | n/a | `PrimaryActionBar`, `DisabledReason` | Secondary action on a `reserved` rental |
| All screens: loading, empty, error | — | — | `LoadingSkeleton`, `EmptyState`, `ErrorState`, `OfflineBanner`, `StaleLabel` | — |

Screen coverage: GP-S01 ✓ GP-S02 ✓ GP-S03 ✓ GP-S04 ✓ GP-S05 ✓ GP-S06 ✓ GP-S07 ✓ GP-S08 ✓ GP-S09 ✓ GP-S10 ✓ GP-S11 ✓ GP-S12 ✓.

### 6.4 States matrix

`n/a` = not applicable. Copy keys are in §6.5. Reserve, contract, mark-ready and deposit commands are online-only, so `Queued` is `n/a` for web screens. Mobile field screens (S07, S08, S09) are offline-capable.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| GP-S01 | skeleton rows | `gp.list.emptyFirst` | `gp.list.emptyFiltered` | list | `StaleLabel` | readable from replica; `OfflineBanner` | n/a | n/a | n/a | n/a | n/a | New rental hidden on M and for warehouse; no route for technician | n/a | `ErrorState` |
| GP-S02 | step skeleton | step 1 `gp.wizard.noCustomer` | n/a | wizard | preview marked `gp.preview.stale` | steps 1 to 4 usable from replica; Reserve disabled `common.needsConnection` | `gp.reserve.pending` | n/a | → S05, toast `gp.reserve.success` | `VALIDATION_FAILED` per field; `INVALID_TRANSITION` → `cmd.error.invalidTransition` | `RESERVATION_CONFLICT` → S04 | `NotAvailable` page for warehouse, technician | Next until step valid; Reserve while preview stale (`gp.preview.stale`) | `ErrorState` |
| GP-S03 | row skeleton | `gp.picker.empty` | `gp.picker.noMatch` | list | `StaleLabel` | readable from replica | n/a | n/a | n/a | n/a | row becomes ineligible live with its reason | as S02 | ineligible rows with `gp.picker.reason.*` | `ErrorState` |
| GP-S04 | n/a | n/a | n/a | alert + alternatives | n/a | alternatives shown; Reserve disabled `common.needsConnection` | `gp.reserve.pending` | n/a | → S05 | `RESERVATION_CONFLICT` → `cmd.error.reservationConflict` | this state | as S02 | no alternatives: `gp.conflict.noAlt` + Change dates | `ErrorState` |
| GP-S05 | `LoadingSkeleton` | n/a | n/a | detail | `StaleLabel` | readable from replica; Contract, Cancel disabled `common.needsConnection` | `gp.detail.cancelPending`, `gp.contract.rendering` | per-line marker `gp.queued.handover` | `Synced` chip | `INVALID_TRANSITION` → `cmd.error.invalidTransition`; `TERMS_TEMPLATE_MISSING` → `gp.error.termsMissing` | `STALE_STATE` → `cmd.error.staleState` | deposit hidden for warehouse; no route for technician | Cancel disabled once dispatched `gp.detail.cancelBlocked`; DELIVER when no reserved lines | `ErrorState` |
| GP-S06 | skeleton rows | `gp.due.empty` | `gp.due.emptyFiltered` | two sections | `StaleLabel` | readable from replica; Create COLLECT disabled `common.needsConnection` | "Creating…" | n/a | toast `gp.due.collectCreated` | `INVALID_TRANSITION` (line already on an open action) → `cmd.error.invalidTransition` | n/a | Create COLLECT, Extend hidden for warehouse and on M; Extend hidden if no extensions route | Create COLLECT disabled while an open COLLECT exists for the line | `ErrorState` |
| GP-S07 | scan: camera starting | no DELIVER: n/a (opened from an action) | n/a | stepper | n/a | works fully offline; `OfflineBanner` | step saving "Saving…" | `gp.queued.handover` | `Synced` chip | `SERIAL_MISMATCH` → `gp.handover.scanMismatch`; `EVIDENCE_MISSING` → `gp.handover.condMissing`; `ACCESSORY_UNRESOLVED` → `gp.error.accessoryUnresolved`; `STALE_STATE` → `gp.handover.lineFailed` | line failed, others continue (`gp.handover.lineFailed`) | n/a | Complete until evidence and accessories satisfied (`gp.handover.condMissing`); waiver for warehouse `gp.handover.accWaiveReason` | `ErrorState` with "Your scans are saved" |
| GP-S08 | camera starting | n/a | n/a | scan list | n/a | works fully offline | "Saving…" | `gp.queued.return` | `Synced` chip | `SERIAL_MISMATCH` → `gp.return.mismatch`; `INVALID_TRANSITION` → `cmd.error.invalidTransition` | line already returned: `gp.return.alreadyIn` | n/a | Done until one scan | `ErrorState` |
| GP-S09 | skeleton | n/a | n/a | inspection | `StaleLabel` | record works; Mark ready disabled `common.needsConnection` | "Saving…" | `gp.queued.inspection` | `Synced` chip | `INVALID_TRANSITION` → `gp.inspect.blockers` list | n/a | technician sees only assigned INSPECT; Mark ready hidden for warehouse | Mark ready disabled with `gp.inspect.blocker*` | `ErrorState` |
| GP-S10 | `LoadingSkeleton` | n/a | n/a | device card + form | n/a | `common.needsConnection` message; confirm disabled | `gp.ack.pending` | n/a | `gp.ack.done` | `VALIDATION_FAILED` → `gp.ack.nameRequired`; `LINK_INVALID` → `gp.ack.invalid` | double submit: first wins, second → `gp.ack.invalid` | n/a | confirm disabled until name entered | `ErrorState` (no data) |
| GP-S11 | skeleton | `gp.deposit.empty` | n/a | per-line table | `StaleLabel` | readable from replica; actions disabled `common.needsConnection` | "Saving…" | n/a | toast `gp.deposit.saved` | `VALIDATION_FAILED` → `gp.deposit.releaseOverRemaining`; `FORBIDDEN` → `gp.deposit.approveOwnReason`; `APPROVAL_REQUIRED` → `cmd.error.approvalRequired` | concurrent release: second → `cmd.error.invalidTransition` | hidden for warehouse and technician; operations cannot approve | Release disabled `gp.deposit.releaseBlocked*`; Approve disabled for proposer, except a solo owner (WSP-053, Wave 7: Approve until the reason is 10 to 200 characters) | `ErrorState` |
| GP-S12 | skeleton; scan field ready | n/a (opened from an action) | n/a | stepper | `StaleLabel` | `OfflineBanner`; actions disabled `common.needsConnection`; "Use my phone" stays enabled `gp.counter.offline` | "Saving…", `gp.counter.completing` | n/a (online-only on web, GP-064) | line `Handed over`; `Synced` chip | `SERIAL_MISMATCH` → `gp.handover.scanMismatch`; `EVIDENCE_MISSING` → `gp.handover.condMissing`; `ACCESSORY_UNRESOLVED` → `gp.error.accessoryUnresolved`; `STALE_STATE`, `INVALID_TRANSITION` → `gp.handover.lineFailed`; `MEDIA_LIMIT_EXCEEDED` → `cmd.error.mediaLimitExceeded` | line done on another device → `gp.counter.doneElsewhere` | `NotAvailable` page for technician and for warehouse on an action not assigned to them | Complete until evidence and accessories satisfied (`gp.handover.condMissing`); video mandated (`gp.counter.needsVideo`); waiver needs operations (`gp.handover.accWaiveNeeds`) | `ErrorState` with "Your scans are saved" |

### 6.5 Copy

Rules: sentence case; state only verified facts; AI wording is "Possible …, needs your review"; no string concatenation; plan for 40% text expansion (Indian languages, H-24). Error copy reuses the CMD error-code copy keys (`cmd.error.*`) except the two new codes.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `gp.list.title` | Rentals | S01 heading | 15 | — |
| `gp.list.new` | New rental | Primary, web | 15 | — |
| `gp.list.emptyFirst` | No rentals yet. Create a rental to reserve laptops for a customer. | First run | 80 | — |
| `gp.list.quickStart` | Quick start | Secondary link on the first-run empty state (opens ONB-S10) | 14 | — |
| `gp.list.emptyFiltered` | No rentals match these filters | Filtered empty | 40 | — |
| `gp.list.readOnlyNote` | You can view rentals here. Operations create them on the web. | Mobile note | 70 | — |
| `gp.wizard.title` | New rental | S02 | 15 | — |
| `gp.wizard.step` | Step {n} of {total}: {name} | Step header (GP-053) | 40 | `n`, `total`, `name` |
| `gp.wizard.stepCustomer` | Customer | Step name | 15 | — |
| `gp.wizard.stepRecipients` | Recipients | Step name | 15 | — |
| `gp.wizard.stepDates` | Dates and rate | Step name | 20 | — |
| `gp.wizard.stepUnits` | Units | Step name | 10 | — |
| `gp.wizard.stepPreview` | Preview and reserve | Step name | 25 | — |
| `gp.wizard.next` | Next | Button | 10 | — |
| `gp.wizard.back` | Back | Button | 10 | — |
| `gp.wizard.noCustomer` | No customers yet. Add the customer first. | Step 1 first run | 60 | — |
| `gp.wizard.recipientsHelp` | Who will receive the laptops? Each recipient confirms their own device. | Step 2 helper | 80 | — |
| `gp.wizard.recipientsNone` | Add at least one recipient | Validation | 40 | — |
| `gp.wizard.datesHelp` | Dates use {tz} time. | Step 3 helper | 40 | `tz` |
| `gp.wizard.endBeforeStart` | The end date must be after the start date | Field error | 50 | — |
| `gp.wizard.rate.daily` | Daily | Rate basis | 10 | — |
| `gp.wizard.rate.weekly` | Weekly | Rate basis | 10 | — |
| `gp.wizard.rate.monthly` | Monthly | Rate basis | 10 | — |
| `gp.wizard.leaveConfirm` | Leave this rental? Your entries won't be saved. | `ConfirmDangerous` | 60 | — |
| `gp.picker.title` | Pick units: {model} | S03 | 40 | `model` |
| `gp.picker.selected` | {count, plural, one {# unit} other {# units}} selected of {needed} | Counter | 40 | `count`, `needed` |
| `gp.picker.notAvailable` | Not available for these dates | Section heading | 40 | — |
| `gp.picker.empty` | No units of this model are free for these dates. Change the dates or the model. | Empty | 90 | — |
| `gp.picker.noMatch` | No units match these filters | Filtered empty | 40 | — |
| `gp.picker.reason.inspection` | In inspection, not ready | Ineligible reason | 35 | — |
| `gp.picker.reason.repair` | In repair | Ineligible reason | 20 | — |
| `gp.picker.reason.retired` | Retired | Ineligible reason | 20 | — |
| `gp.picker.reason.lost` | Marked lost | Ineligible reason | 20 | — |
| `gp.picker.reason.notReady` | Readiness check not passed | Ineligible reason | 35 | — |
| `gp.picker.reason.reserved` | Reserved {from} to {to} ({rental}) | Ineligible reason | 50 | `from`, `to`, `rental` |
| `gp.preview.title` | Price preview | S02 step 5 | 20 | — |
| `gp.preview.line` | {count, plural, one {# unit} other {# units}} × {model}: {rate} × {periods, plural, one {# period} other {# periods}} | Per-line rationale (GP-001) | 90 | `count`, `model`, `rate`, `periods` |
| `gp.preview.deposit` | Expected deposit | Label | 25 | — |
| `gp.preview.policy` | {basis} price policy from {date}. Whole billable periods. | Footnote | 70 | `basis`, `date` |
| `gp.preview.terms` | Terms version {version} will apply | Footnote | 45 | `version` |
| `gp.preview.updating` | Updating price… | Live region | 25 | — |
| `gp.preview.stale` | The price is out of date. Wait for the update before reserving. | `DisabledReason` | 70 | — |
| `gp.reserve.submit` | Reserve {count, plural, one {# unit} other {# units}} | Primary | 30 | `count` |
| `gp.reserve.pending` | Reserving… | Pending verb | 15 | — |
| `gp.reserve.success` | Reserved. {rental} is ready for delivery. | Toast | 50 | `rental` |
| `gp.conflict.title` | Couldn't reserve. No units were reserved. | S04 alert | 50 | — |
| `gp.conflict.line` | {unit} is already reserved for {rental}, {from} to {to}. | Per line | 70 | `unit`, `rental`, `from`, `to` |
| `gp.conflict.altTitle` | Other available units for {from} to {to} | Heading | 50 | `from`, `to` |
| `gp.conflict.useAlt` | Use this unit | Button | 20 | — |
| `gp.conflict.noAlt` | No other unit of this model is free for these dates. | Empty alternatives | 60 | — |
| `gp.conflict.changeDates` | Change dates | Button | 20 | — |
| `gp.conflict.reserveWith` | Reserve with {unit} | Primary | 30 | `unit` |
| `gp.detail.title` | {rental} · {customer} | S05 heading | 60 | `rental`, `customer` |
| `gp.detail.meta` | {start} to {end} · {basis} · {count, plural, one {# unit} other {# units}} | Header meta | 60 | `start`, `end`, `basis`, `count` |
| `gp.detail.units` | Units | Section | 10 | — |
| `gp.detail.next` | Next steps | Section | 15 | — |
| `gp.detail.noNext` | Nothing to do right now | Empty next | 30 | — |
| `gp.detail.createDeliver` | Create DELIVER for {count, plural, one {# unit} other {# units}} | Primary | 40 | `count` |
| `gp.detail.createCollect` | Create COLLECT | Secondary | 20 | — |
| `gp.detail.cancel` | Cancel rental | Danger | 20 | — |
| `gp.detail.cancelConfirm` | Cancel {rental}? Its {count, plural, one {# reservation is} other {# reservations are}} released and open DELIVER actions are cancelled. This can't be undone. | `ConfirmDangerous` | 160 | `rental`, `count` |
| `gp.detail.cancelBlocked` | A unit was already dispatched, so the rental can't be cancelled. Collect it instead. | `DisabledReason` | 90 | — |
| `gp.detail.cancelPending` | Cancelling… | Pending verb | 15 | — |
| `gp.detail.history` | History | Section | 10 | — |
| `gp.detail.historyEmpty` | No events yet | Empty | 20 | — |
| `gp.queued.handover` | Handover queued: saved on this device | CMD-016 marker | 45 | — |
| `gp.queued.return` | Return queued: saved on this device | CMD-016 marker | 45 | — |
| `gp.queued.inspection` | Inspection queued: saved on this device | CMD-016 marker | 45 | — |
| `gp.contract.render` | Contract PDF | Button | 20 | — |
| `gp.contract.rendering` | Generating… | Pending verb | 15 | — |
| `gp.contract.accepted` | Terms version {version}, accepted by {name} on {date} | Contract line (GP-035) | 80 | `version`, `name`, `date` |
| `gp.contract.notAccepted` | Terms version {version}, not accepted yet | Contract line | 50 | `version` |
| `gp.error.termsMissing` | No terms template is active. Ask an owner to set one up. | New code | 70 | — |
| `gp.error.accessoryUnresolved` | A required accessory isn't issued. Operations must waive it first. | New code | 80 | — |
| `gp.due.title` | Due and overdue | S06 | 25 | — |
| `gp.due.overdue` | Overdue ({count}) | Section | 25 | `count` |
| `gp.due.soon` | Due in the next 7 days ({count}) | Section | 35 | `count` |
| `gp.due.daysLate` | {days, plural, one {# day late} other {# days late}} | Row | 25 | `days` |
| `gp.due.dueOn` | Due {date} | Row | 20 | `date` |
| `gp.due.createCollect` | Create COLLECT | Row action | 20 | — |
| `gp.due.extend` | Extend | Row action (GP-050) | 10 | — |
| `gp.due.empty` | Nothing is overdue and nothing is due in the next 7 days. | Empty | 70 | — |
| `gp.due.emptyFiltered` | No due items match these filters | Filtered empty | 40 | — |
| `gp.due.collectCreated` | COLLECT created for {unit} | Toast | 40 | `unit` |
| `gp.handover.title` | Hand over: {rental} | S07 | 40 | `rental` |
| `gp.handover.step` | Step {n} of 5: {name} | Step header | 40 | `n`, `name` |
| `gp.handover.stepScan` | Scan | Step name | 10 | — |
| `gp.handover.stepAccessories` | Accessories | Step name | 15 | — |
| `gp.handover.stepCondition` | Condition | Step name | 15 | — |
| `gp.handover.stepAck` | Acknowledge | Step name | 15 | — |
| `gp.handover.stepDone` | Done | Step name | 10 | — |
| `gp.handover.unitOf` | {unit} ({n} of {total}) | Per-unit steps | 40 | `unit`, `n`, `total` |
| `gp.handover.scanProgress` | {scanned} of {total} scanned | Live region | 30 | `scanned`, `total` |
| `gp.handover.scanOk` | {unit} matched. | Success text (with haptic and sound) | 30 | `unit` |
| `gp.handover.scanMismatch` | Wrong unit. {scanned} is not on this handover. Scan {expected}. | Mismatch (GP-046) | 80 | `scanned`, `expected` |
| `gp.handover.scanNotFound` | No unit found for this code | Same for unknown or other-org codes (CAT-029) | 40 | — |
| `gp.handover.scanDuplicate` | {unit} is already scanned. | Duplicate | 40 | `unit` |
| `gp.handover.rescan` | Re-scan | Button | 12 | — |
| `gp.handover.manual` | Enter serial instead | Link | 25 | — |
| `gp.handover.manualReason` | Label unreadable | Recorded reason (GP-011) | 25 | — |
| `gp.handover.resumed` | Picked up where you left off: {scanned} of {total} scanned. | After app kill (GP-044) | 70 | `scanned`, `total` |
| `gp.handover.accessoriesTitle` | Accessories issued | Step 2 | 25 | — |
| `gp.handover.accMissing` | {item} is required and not issued. | Inline | 50 | `item` |
| `gp.handover.accWaiveNeeds` | Needs operations to waive | `DisabledReason` for warehouse | 35 | — |
| `gp.handover.accWaiveReason` | Reason for waiving {item} | Operations field | 40 | `item` |
| `gp.handover.condEvidence` | {count} of {required} photos taken | Counter | 35 | `count`, `required` |
| `gp.handover.condMissing` | Add {n, plural, one {# more photo} other {# more photos}} to continue | `EVIDENCE_MISSING` | 50 | `n` |
| `gp.handover.ackTitle` | Recipient acknowledgement | Step 4 | 30 | — |
| `gp.handover.ackStatement` | {name} confirms they received {unit} and the items listed. | Statement | 80 | `name`, `unit` |
| `gp.handover.ackSign` | Sign here | Signature area label | 15 | — |
| `gp.handover.ackTyped` | Type full name instead | Equal alternative (GP-047) | 30 | — |
| `gp.handover.ackName` | Full name | Field | 15 | — |
| `gp.handover.ackSendLink` | Send acknowledgement link | Secondary | 30 | — |
| `gp.handover.ackLinkSent` | Link sent to {email}. Custody moves to the recipient when they confirm. | Confirmation | 90 | `email` |
| `gp.handover.complete` | Complete handover | Primary | 25 | — |
| `gp.handover.next` | Next | Primary | 10 | — |
| `gp.handover.doneSummary` | {done} handed over · {queued} queued · {failed} need attention | Done step | 60 | `done`, `queued`, `failed` |
| `gp.handover.lineFailed` | {unit} needs attention: {reason}. The other units were handed over. | Per-line failure (GP-045) | 90 | `unit`, `reason` |
| `gp.handover.review` | Review | Button | 10 | — |
| `gp.return.title` | Return: {rental} | S08 | 40 | `rental` |
| `gp.return.scanProgress` | {scanned} of {total} returned | Live region | 30 | `scanned`, `total` |
| `gp.return.scanOk` | {unit} received. | Success | 30 | `unit` |
| `gp.return.mismatch` | Wrong unit. {scanned} isn't on this return. | Mismatch | 55 | `scanned` |
| `gp.return.alreadyIn` | {unit} is already returned. | Duplicate | 40 | `unit` |
| `gp.return.accessoriesTitle` | Accessories received | Step 2 | 25 | — |
| `gp.return.accMissing` | {item} is missing. This is recorded for review. Nothing is charged. | GP-023 | 80 | `item` |
| `gp.return.moved` | {unit} moved to inspection | Step 3 | 40 | `unit` |
| `gp.return.partial` | {returned} of {total} units returned. {remaining} still out. | Footer | 60 | `returned`, `total`, `remaining` |
| `gp.return.done` | Done | Primary | 10 | — |
| `gp.inspect.title` | Inspect: {unit} | S09 | 40 | `unit` |
| `gp.inspect.grade` | Condition grade | Field | 20 | — |
| `gp.inspect.addFinding` | Add finding | Button | 20 | — |
| `gp.inspect.markReady` | Mark ready | Primary | 15 | — |
| `gp.inspect.blockers` | Can't mark ready yet | `DisabledReason` heading | 30 | — |
| `gp.inspect.blockerNotPassed` | The latest inspection has not passed | Blocker | 50 | — |
| `gp.inspect.blockerDiscrepancy` | {count, plural, one {# open discrepancy} other {# open discrepancies}} | Blocker | 40 | `count` |
| `gp.inspect.blockerFinding` | {count, plural, one {# undecided finding} other {# undecided findings}} | Blocker | 40 | `count` |
| `gp.inspect.failedHold` | Inspection failed. This unit stays out of stock until a repair path is chosen. | GP-028 | 90 | — |
| `gp.inspect.readyDone` | {unit} is available | Toast | 30 | `unit` |
| `gp.ack.title` | Confirm you received this device | S10 heading | 45 | — |
| `gp.ack.device` | {model} | Device line | 50 | `model` |
| `gp.ack.serial` | Serial {serial} | Device line | 35 | `serial` |
| `gp.ack.accessories` | Included: {items} | Accessories | 70 | `items` |
| `gp.ack.terms` | Terms version {version} | Terms line | 30 | `version` |
| `gp.ack.readTerms` | Read the terms | Link | 20 | — |
| `gp.ack.name` | Your full name | Field | 20 | — |
| `gp.ack.nameRequired` | Enter your full name to continue | Field error | 40 | — |
| `gp.ack.statement` | By confirming, you say you received this device and the items listed. | Above button | 80 | — |
| `gp.ack.confirm` | I received this | Primary | 20 | — |
| `gp.ack.pending` | Confirming… | Pending | 15 | — |
| `gp.ack.done` | Thank you. Your receipt is recorded. | Done state | 45 | — |
| `gp.ack.invalid` | This link is no longer valid | Neutral page (GP-018) | 40 | — |
| `gp.deposit.title` | Deposit | S11 | 15 | — |
| `gp.deposit.held` | Held | Column | 10 | — |
| `gp.deposit.released` | Released | Column | 12 | — |
| `gp.deposit.adjusted` | Adjusted | Column | 12 | — |
| `gp.deposit.remaining` | Remaining | Column | 12 | — |
| `gp.deposit.empty` | No deposit recorded yet | Empty | 30 | — |
| `gp.deposit.record` | Record deposit | Primary | 20 | — |
| `gp.deposit.reference` | Payment reference | Field | 20 | — |
| `gp.deposit.allocation` | Allocated {allocated} of {total} | Split helper | 40 | `allocated`, `total` |
| `gp.deposit.release` | Release | Button | 10 | — |
| `gp.deposit.releaseBlockedNotReturned` | Release after this unit is returned | `DisabledReason` | 45 | — |
| `gp.deposit.releaseBlockedOpen` | Resolve {count, plural, one {# open item} other {# open items}} first | `DisabledReason` | 45 | `count` |
| `gp.deposit.releaseOverRemaining` | The release can't be more than {remaining} | Field error | 50 | `remaining` |
| `gp.deposit.propose` | Propose deduction | Secondary | 25 | — |
| `gp.deposit.reason` | Reason | Field | 10 | — |
| `gp.deposit.linkedTo` | Linked to {item} | Field | 40 | `item` |
| `gp.deposit.pending` | {amount} deduction is waiting for approval by another user | `ApprovalBanner` (GP-055) | 70 | `amount` |
| `gp.deposit.approve` | Approve deduction | Button | 20 | — |
| `gp.deposit.approveOwnReason` | You proposed this. Another user must approve it. | `DisabledReason` | 55 | — |
| `gp.deposit.reverse` | Reverse entry | Danger | 15 | — |
| `gp.deposit.reverseConfirm` | Reverse this entry? A reversal is added. The original stays in the ledger. | `ConfirmDangerous` | 90 | — |
| `gp.deposit.saved` | Deposit updated | Toast | 20 | — |
| `gp.counter.stepUnits` | Units and accessories | GP-S12 step name | 28 | — |
| `gp.counter.stepProof` | Photos and acknowledgement | GP-S12 step name | 32 | — |
| `gp.counter.scanPlaceholder` | Scan or type a serial | Field placeholder | 28 | — |
| `gp.counter.add` | Add | Button next to the scan field | 8 | — |
| `gp.counter.webcam` | Use the webcam | Button | 20 | — |
| `gp.counter.chooseFiles` | Choose photo files | Button | 24 | — |
| `gp.counter.fromFile` | From file | Label on an item (EVD-019) | 12 | — |
| `gp.counter.photoCount` | {count} of {required} photos stored | Counter (GP-013) | 40 | `count`, `required` |
| `gp.counter.completeN` | Complete {count, plural, one {# handover} other {# handovers}} | Primary | 40 | `count` |
| `gp.counter.completing` | Completing… | Pending verb | 15 | — |
| `gp.counter.needsVideo` | This workspace asks for a video, and the web takes photos only. Use your phone to finish. | `DisabledReason` (GP-064) | 100 | — |
| `gp.counter.offline` | Photos and handover need a connection on the web. Use your phone to work offline. | Offline note | 90 | — |
| `gp.counter.usePhone` | Use my phone | Button | 16 | — |
| `gp.counter.phoneTitle` | Continue on your phone | Dialog heading | 30 | — |
| `gp.counter.phoneBody` | Scan this code with your phone camera, or open the link on your phone. Sign in to the Gearlivo app if asked. Your progress here is saved. | Dialog body | 150 | — |
| `gp.counter.phoneCopy` | Copy link | Button | 12 | — |
| `gp.counter.doneElsewhere` | {unit} was handed over on another device. | Conflict note (GP-065) | 60 | `unit` |
| `gp.counter.handNow` | Hand over now | S05 secondary (GP-063) | 16 | — |
| `gp.counter.stepFailed` | The step "{step}" didn't work: {reason}. The earlier steps are saved. | GP-063 failure | 90 | `step`, `reason` |
| `gp.counter.stepPropose` | Create the delivery | Step name | 24 | — |
| `gp.counter.stepAssign` | Assign it to you | Step name | 24 | — |
| `gp.counter.stepStart` | Start the handover | Step name | 24 | — |
| `gp.counter.takenBy` | This delivery is assigned to {name}. Reassign it first. | `DisabledReason` (GP-063) | 70 | `name` |

### 6.6 Accessibility checklist

| Check | GP-S01 | GP-S02 | GP-S03 | GP-S04 | GP-S05 | GP-S06 | GP-S07 | GP-S08 | GP-S09 | GP-S10 | GP-S11 | GP-S12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Focus order defined | ✓ heading → New rental → table | ✓ focus moves to the step heading on change | ✓ model select → list → Next | ✓ alert first, then alternatives | ✓ header → next steps → lines | ✓ heading → sections | ✓ step heading each step | ✓ | ✓ checklist → findings → Mark ready | ✓ title → name field → confirm | ✓ | ✓ heading → preflight → scan field → units → Next |
| Keyboard path (web) | ✓ row Enter opens | ✓ all steps by keyboard | ✓ Space toggles unit | ✓ | ✓ | ✓ row actions in menu | n/a (mobile) | n/a | ✓ (web variant) | ✓ | ✓ | ✓ every step, QR dialog and typed-name path by keyboard; the scanner is a keyboard wedge |
| Accessible names / labels | ✓ | ✓ `aria-current="step"` | ✓ "GL-000233, not available: reserved 15 Nov to 30 Dec" | ✓ `role="alert"` | ✓ | ✓ | ✓ `accessibilityLabel` per control | ✓ | ✓ | ✓ | ✓ amounts read in full | ✓ "GL-000126, waiting, charger required, needs operations to waive" |
| Status changes announced (polite live region) | ✓ | ✓ preview updating / updated | ✓ selected count | ✓ | ✓ cancel, render | ✓ | ✓ scan result, queued, synced | ✓ | ✓ | ✓ done | ✓ | ✓ scan result, photo count, step change, line done elsewhere |
| Touch targets ≥ 48dp / ≥ 24px web, 44px primary | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 48dp, primary 56dp | ✓ | ✓ | ✓ 44px | ✓ | ✓ 44px primary, 24px minimum |
| Tokens only; contrast passes | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| State never by colour alone (icon + text) | ✓ status chips | ✓ | ✓ ineligible has text | ✓ | ✓ | ✓ overdue has text | ✓ ✓/✗ plus text; haptic; sound | ✓ | ✓ | ✓ | ✓ pending has text | ✓ ✓/✗ plus text; sound where enabled |
| Reduced motion respected | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ no scan laser animation; static frame | ✓ | ✓ | ✓ | ✓ | ✓ no scan animation |
| Text scales to 200% without clipping | ✓ | ✓ | ✓ | ✓ | ✓ table scrolls | ✓ | ✓ unit list wraps | ✓ | ✓ | ✓ | ✓ | ✓ unit list wraps; photo grid reflows |
| Errors associated with fields | n/a | ✓ | n/a | n/a | n/a | n/a | ✓ evidence count, name | n/a | ✓ | ✓ `aria-describedby` | ✓ | ✓ evidence count, name field |
| Scanning has a manual alternative | n/a | n/a | n/a | n/a | n/a | n/a | ✓ "Enter serial instead" | ✓ | n/a | n/a | n/a | ✓ typed serial with reason |
| A signature has a typed-name alternative | n/a | n/a | n/a | n/a | n/a | n/a | ✓ GP-047 | n/a | n/a | ✓ typed name is the only method | n/a | ✓ typed name is an equal method (GP-047) |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| GP-S01 | Table, all columns | hides "Dates" detail | hides customer column (under ID) | card list | n/a | card list, one column | card list |
| GP-S02 | Wizard 960px with preview side panel | same | preview below the list | single column, sticky "Next" | n/a | n/a (web only) | n/a |
| GP-S03 | Two columns with preview | list + preview below | list only; preview in step 5 | list only | n/a | n/a | n/a |
| GP-S04 | Alert + two columns | same | one column | one column | n/a | n/a | n/a |
| GP-S05 | Two columns (lines · next/deposit) | same | one column | one column, lines as cards | n/a | one column, lines as cards | one column |
| GP-S06 | Table | table without customer column | card rows | card rows | n/a | card rows | card rows |
| GP-S07 | n/a (mobile only) | n/a | n/a | n/a | n/a | one column; camera 40% height; list scrolls | camera 45% height; list below |
| GP-S08 | n/a | n/a | n/a | n/a | n/a | one column | one column |
| GP-S09 | Two columns (checklist · findings) | same | one column | one column | n/a | one column | one column |
| GP-S10 | n/a | n/a | n/a | n/a | one column, 44px controls | n/a | n/a |
| GP-S11 | Table with ledger beside | table + ledger below | one column | cards | n/a | n/a | n/a |
| GP-S12 | Two columns (scan · units; photos · acknowledgement) | same | one column | one column, sticky primary | n/a | n/a (mobile uses S07) | n/a |

### 6.8 Offline and permission variants

For each role cell: `full` · `read-only` · `disabled (reason)` · `hidden`.

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| GP-S01 | Read (synced copy) | New rental | full | full | read-only | hidden |
| GP-S02 | Steps 1 to 4 from the replica; no reserve | Reserve, price preview | full | full | hidden | hidden |
| GP-S03 | Read (replica) | Reserve (on S02) | full | full | hidden | hidden |
| GP-S04 | No (server result) | Reserve with alternative | full | full | hidden | hidden |
| GP-S05 | Read (synced copy) | Create DELIVER/COLLECT, Cancel, Contract PDF | full | full | read-only, no money | hidden |
| GP-S06 | Read (synced copy) | Create COLLECT, Extend | full | full | read-only | hidden |
| GP-S07 | **Yes**, all steps; commands queue (CMD-016) | Send acknowledgement link | full | full | full for assigned actions; waiver disabled (needs operations) | hidden |
| GP-S08 | **Yes**, all steps; commands queue | none | full | full | full for assigned actions | hidden |
| GP-S09 | Record: yes. Mark ready: no | Mark ready | full | full | hidden | full for assigned INSPECT only |
| GP-S10 | No | I received this | n/a (recipient) | n/a | n/a | n/a |
| GP-S11 | Read (synced copy) | Record, Release, Propose, Approve | full (approve if not proposer) | rental-level, no approve | hidden | hidden |
| GP-S12 | **No** on the web in v1 (GP-064); "Use my phone" still shows | Scan, Add, photos, Complete, Send acknowledgement link | full | full | full for assigned actions; waiver disabled (needs operations) | hidden |

A revoked permission while commands are queued: the queued item is rejected with `FORBIDDEN` on upload (CMD-021), stays visible in the outbox, and the physical fact is kept as a discrepancy where CMD-022 applies.

### 6.9 Instrumentation

`rental_reserved`, `reserve_conflict` (alternatives shown, alternative chosen), `contract_rendered`, `handover_started`, `handover_completed` (time from first scan, queued or not; device `web` or `mobile`), `counter_handover_started`, `use_my_phone_opened`, `hand_over_now_clicked`, `quick_mode_reserved`, `handover_line_failed`, `acknowledgement_received` (method: `signature` or `link_ack`), `return_scanned`, `unit_marked_ready`, `deposit_released`. These feed activation and the north-star metric (PRD §8.1). No names, emails, serials or amounts in events.

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| GPT-001 | unit | **Given** a monthly policy of ₹1,500/unit effective from 1 Nov **when** a 2-line draft runs 1 Nov–31 Dec **then** the preview shows ₹3,000 per line (₹1,500 × 2 months) with that rationale, and the expected deposit. | GP-001, GP-002 |
| GPT-002 | integration | **Given** a draft containing unit U **when** another rental reserves U for overlapping dates **then** that reservation succeeds (drafts hold nothing). | GP-003 |
| GPT-003 | integration | **Given** a 3-line draft whose line 2 overlaps an existing reservation **when** it is reserved **then** `409 RESERVATION_CONFLICT` names line 2, lists ≤5 alternatives, and **no** reservation exists for lines 1 or 3. | GP-004, GP-005 |
| GPT-004 | integration | **Given** two operators **when** they reserve the same unit for overlapping dates concurrently **then** exactly one succeeds and the other gets `RESERVATION_CONFLICT`. | GP-005, §5.2 |
| GPT-005 | integration | **Given** units in `inspection`, `repair`, `retired`, or with readiness not passed **when** units are picked **then** they are not selectable, and a direct reserve command is rejected. | GP-006 |
| GPT-006 | integration | **Given** a reserved rental **when** it is cancelled **then** the status is `cancelled` and the units are reservable again. **Given** one line was dispatched **when** cancel is sent **then** `INVALID_TRANSITION` is returned. **Amended 2026-10-29, Wave 7:** **given** a `monthly` line reserved with a future start **when** cancelled **then** its billing periods are superseded `cancelled` and no ledger entry exists; **given** the start date passed, period 1 posted and on an issued tax invoice **when** cancel is sent **then** `CHARGE_ALREADY_INVOICED`, the rental stays `reserved` and no reversal is written. | GP-007 |
| GPT-007 | integration | **Given** a 3-line rental **when** line 1 is dispatched, then lines 1 and 2 are returned **then** the status goes `active` → `partially_returned` → (line 3 returned) `completed`. | GP-008 |
| GPT-008 | integration | **Given** a reserved rental **when** DELIVER is proposed with an assignee **then** the action is `approved` and `assigned` and appears in that user's "My actions". | GP-009 |
| GPT-009 | e2e-mobile | **Given** a DELIVER for unit A **when** unit B's label is scanned (offline) **then** the SDK shows `SERIAL_MISMATCH` instantly, and the server also rejects it if forced. | GP-010 |
| GPT-010 | e2e-mobile | **Given** an unreadable label **when** the serial is selected manually with the reason **then** the movement records method "manual" and the reason. | GP-011 |
| GPT-011 | integration | **Given** a model requiring a charger **when** handover completes without the charger issued and with no waiver **then** completion is blocked. With `accessory.waiveAtDispatch` and a reason, it completes. | GP-012 |
| GPT-012 | integration | **Given** an org policy of 4 photos **when** `handover.complete` is sent with 2 **then** `EVIDENCE_MISSING` is returned. | GP-013 |
| GPT-013 | e2e-mobile | **Given** an offline handover with 4 captured photos **when** the network returns **then** the photos upload before `handover.complete`, which is then accepted. | GP-014 |
| GPT-014 | integration | **Given** a completed handover **when** custody is queried **then** the custodian is the delivering staff member, the asset is `out`, and one movement row exists. | GP-015, GP-019 |
| GPT-015 | e2e-mobile | **Given** a handover awaiting acknowledgement **when** the recipient signs on device **then** custody moves to the recipient with name, method and server time recorded. | GP-016 |
| GPT-016 | e2e-web | **Given** an issued acknowledgement link **when** it is opened **then** only that handover's device, accessories and terms version are visible. **When** it is used once **then** a second use shows "no longer valid". | GP-017, GP-018 |
| GPT-017 | e2e-web | **Given** an expired or revoked link, or one forwarded after use **when** it is opened **then** a neutral invalid page shows, with zero rental data in the HTML or API responses. | GP-018, §5.2 link forwarded |
| GPT-018 | integration | **Given** any custody change in this spec **when** the DB is inspected **then** a movement row exists, the projection matches the latest movement, and an `UPDATE`/`DELETE` on movements fails for `app_user`. | GP-019 |
| GPT-019 | integration | **Given** org timezone Asia/Kolkata and a line ending yesterday local time **when** the due list loads **then** the line is shown as overdue with "Create COLLECT". | GP-020 |
| GPT-020 | integration | **Given** a 3-line active rental **when** COLLECT is created for line 2 only **then** only line 2 is on the action, and lines 1 and 3 stay active. | GP-021 |
| GPT-021 | e2e-mobile | **Given** a COLLECT for unit A **when** A is scanned in **then** custody returns to the warehouse, the return time is recorded, and A's state is `inspection`. Scanning unit C (not on the rental) → `SERIAL_MISMATCH`. | GP-022 |
| GPT-022 | e2e-mobile | **Given** a laptop issued with a charger **when** it is returned without the charger **then** an accessory discrepancy exists on the line, the asset is in `inspection`, and **no** ledger entry was created. | GP-023, §5.2 missing charger |
| GPT-023 | integration | **Given** a 2-line rental with a deposit allocated per line **when** only line 1 is returned **then** releasing line 2's deposit is rejected. | GP-024, GP-030 |
| GPT-024 | integration | **Given** an asset in `inspection` **when** a reserve is attempted for it **then** it is rejected as ineligible. | GP-025 |
| GPT-025 | integration | **Given** an inspection with a damage finding **when** it is recorded **then** the finding is stored as undecided with evidence refs. | GP-026 |
| GPT-026 | integration | **Given** an open accessory discrepancy **when** "Mark ready" is attempted **then** `INVALID_TRANSITION` lists the discrepancy. After it is resolved and the inspection passes, the asset becomes `available`. | GP-027 |
| GPT-027 | integration | **Given** a failed inspection **when** the asset is queried **then** it stays `inspection` and is unavailable. | GP-028 |
| GPT-028 | integration | **Given** a ₹10,000 deposit across 2 lines **when** it is recorded **then** one `deposit_held` entry exists with the per-line allocation. | GP-029 |
| GPT-029 | integration | **Given** line 1 returned and clean **when** a release above its remaining held amount is sent **then** it is rejected. An exact amount is accepted. | GP-030 |
| GPT-030 | integration | **Given** an operator proposes a ₹1,200 charger deduction **when** the same operator tries to approve it **then** the result is `FORBIDDEN`. **When** the owner approves it **then** a `deposit_adjusted` entry is created. **Amended 2026-10-29, Wave 7:** (default, pending D-1) with the owner able to approve, the operator's `FORBIDDEN` carries no `solo_eligible`; the solo-owner exception is GPT-080. | GP-031 |
| GPT-031 | integration | **Given** a ₹5,000 remaining line deposit **when** two different release commands of ₹5,000 run concurrently **then** exactly one succeeds. **When** the same release command is resent **then** there is no second entry. | GP-032, §5.2 refund repeated |
| GPT-032 | integration | **Given** a wrong adjustment **when** it is corrected **then** a reversal entry exists, the original is unchanged, and `UPDATE`/`DELETE` on the ledger fails for `app_user`. | GP-033 |
| GPT-033 | integration | **Given** a reserve, an acknowledgement and a return **when** the outbox is relayed **then** 3 system emails are queued to the verified billing contact, and a rolled-back reserve produces none. | GP-034 |
| GPT-034 | integration | **Given** each role in §3 **when** it sends each command outside its permissions **then** `FORBIDDEN` is returned and audited. A technician may mark ready only on their assigned INSPECT. | §3 (all GP commands), GP-027 |
| GPT-035 | integration | **Given** org A's rental IDs **when** a user from org B sends any command in this spec with those IDs **then** the record is not found or forbidden, and no data is leaked. | GP-004, GP-019, GP-030 |
| GPT-036 | integration | **Given** a reserved rental under terms v3 with one acknowledged handover (signer Riya Sharma, method `signature`) **when** `contract.render` runs **then** the stored PDF states the terms version "3", the customer, lines, dates, rate basis, expected deposit, "accepted by Riya Sharma" and the server timestamp of the acknowledgement. **Given** no acknowledgement yet **then** it states "not accepted yet". **Given** a `draft` rental **then** `INVALID_TRANSITION`. | GP-035 |
| GPT-037 | integration | **Given** rental A reserved and accepted under terms v3 **when** v4 becomes the active template, then rental B is reserved, and A's contract is rendered again **then** A's documents are byte-identical to before (same SHA-256) and still say v3, B is pinned to v4, and no earlier revision of A changed. | GP-036 |
| GPT-038 | integration | **Given** a `contract.render` command **when** it is replayed with the same `command_id`, and again for the same rental, version and acceptance state **then** one document exists. **When** acceptance state changes **then** a new revision is added and the old one remains. A warehouse user gets `FORBIDDEN` (audited). A user of org B gets not-found. **Given** no active template **then** `TERMS_TEMPLATE_MISSING`. | GP-037, GP-035 |
| GPT-039 | e2e-web | **Given** the device is offline **when** S05 loads **then** "Contract PDF" is disabled with `common.needsConnection`. **Given** `TERMS_TEMPLATE_MISSING` **then** the error shows `gp.error.termsMissing`, and reserve, handover and return still succeed. | GP-037 |
| GPT-040 | e2e-mobile | **Given** each role on the mobile app **when** its Rentals screens are opened **then** no control for create, reserve or cancel exists for any role; owner and operations see list, detail and due read-only; warehouse sees the same with no money; a technician has no Rentals tab and a deep link shows "Not available". | GP-038 |
| GPT-041 | e2e-web | **Given** operations on web **when** they open `/rentals/new` **then** the wizard loads. **Given** warehouse and technician **when** they open `/rentals/new` **then** the Not available page shows, and a direct `rental.createDraft` call returns `FORBIDDEN`. | GP-038 |
| GPT-042 | e2e-web | **Given** a model with units in `available`, `inspection`, `repair`, `retired`, `lost`, readiness not passed, and one reserved 15 Nov to 30 Dec **when** the picker opens for 1 Nov to 31 Jan **then** all units are listed, only the available ones are selectable, and each other unit shows its reason as text, including the rental ID and dates for the reserved one. | GP-039 |
| GPT-043 | e2e-web | **Given** a preview for 1 Nov to 31 Dec at ₹1,500/month **when** the end date changes to 31 Jan **then** the previous figures are marked out of date, "Reserve" is disabled with `gp.preview.stale` until the new preview (₹4,500 per line) arrives, and a polite live region announces "Updating price…" then the result. | GP-040 |
| GPT-044 | e2e-web | **Given** operator A's reserve loses a race on line 2 **when** `RESERVATION_CONFLICT` returns **then** the alert "No units were reserved" stays, line 2 shows its reason, alternatives are listed, entered data is kept, choosing an alternative replaces only line 2 and re-runs the preview, and the retried reserve (new `command_id`) succeeds. | GP-041, GP-004 |
| GPT-045 | unit | **Given** the command registry, the permission matrix and the spec set **when** they are searched for `rental.confirm` **then** there is no match, and `rental.reserve` is the only command whose success sets `reserved` from `draft`. | GP-042 |
| GPT-046 | integration | **Given** scenario #2 at handover level: warehouse user W completes handover H (unit U) offline, and the same `handover.complete` is uploaded **twice** **when** the second upload carries the same `command_id` **then** the original result is returned. **When** a second device uploads it with a different `command_id` and identical facts **then** the original result is returned without a discrepancy. **When** the facts differ (another actor or unit) **then** `INVALID_TRANSITION` and one `custody_fact_rejected` discrepancy. In all cases exactly **one** custody movement and one `out` transition exist for U. | GP-043, GP-015, GP-019 |
| GPT-047 | e2e-mobile | **Given** a DELIVER for 20 laptops **when** 12 are scanned and the app process is killed, then reopened **then** the stepper opens on the same action at Scan with 12 restored ("Picked up where you left off"), no unit is asked for again, and scanning the remaining 8 enables Next. Repeat with the phone offline for the whole run. | GP-044 |
| GPT-048 | integration | **Given** a DELIVER with 3 lines whose per-line `handover.complete` commands upload together and line 2 is rejected `STALE_STATE` **when** the server processes them **then** lines 1 and 3 have custody movements and `out`, line 2 has none and a `custody_fact_rejected` discrepancy, the action stays `executing`, and the device shows `gp.handover.lineFailed` for line 2 only. | GP-045, GP-015 |
| GPT-049 | e2e-mobile | **Given** the scan step **when** a correct serial and then a wrong one are scanned **then** each result is reported by text, a haptic call and a sound call (distinct patterns for mismatch); with sound off, text and haptic remain; in a greyscale screenshot the mismatch is still identifiable by text and icon; the mismatch text names both the scanned and expected unit. | GP-046, GP-010 |
| GPT-050 | e2e-mobile | **Given** the acknowledgement step **when** the recipient chooses "Type full name instead" and types "Riya Sharma" **then** the movement records method `signature` with signer name and kind `typed`, identical to the drawn path's output shape; the whole step is completed with a screen reader and no drawing. | GP-047, GP-016 |
| GPT-051 | e2e-mobile | **Given** the phone is offline **when** a handover is completed **then** the unit shows its last server-confirmed custody and state plus "Handover queued: saved on this device", is not shown as `out` or acknowledged, and changes to "Synced" and the new state only after upload. | GP-048 |
| GPT-052 | integration | **Given** a reserved rental **when** DELIVER is proposed **then** the action is `approved` with approver `system`, reason `reserved_rental` and an `auto_approved` event with the policy version. **Given** an active rental **when** COLLECT or RETURN is proposed **then** the reason is `active_rental`. | GP-049, GP-009, GP-021 |
| GPT-053 | e2e-web | **Given** the extensions route is registered **when** operations open the due list **then** each row offers "Extend" opening that flow with the rental and line preselected; warehouse sees no "Extend". **Given** the route is not registered **then** "Extend" is not shown. | GP-050 |
| GPT-054 | integration | **Given** an overdue line **when** its unit is scanned in **then** the row leaves the due list with no other action. **Given** the database and API **when** inspected **then** no due-list table exists and no endpoint exists to assign, comment on, snooze or dismiss a row. | GP-051, GP-020 |
| GPT-055 | e2e-web | **Given** an active acknowledgement link **when** it is opened at 360 px **then** the page shows model, serial, accessories, terms version and a way to read the terms; "I received this" is disabled until a full name is entered; after confirming, only "Thank you. Your receipt is recorded." shows and no other data; reopening shows `gp.ack.invalid`. | GP-052, GP-016, GP-018 |
| GPT-056 | integration | **Given** a `handover_ack` link **when** `handover.acknowledge` is submitted with an empty name **then** `VALIDATION_FAILED` and the use is not consumed (LNK-025). **When** two submissions with names race **then** exactly one commits (LNK-024), and one custody movement exists. **Given** a link for handover H **when** it is used on handover H2 **then** `LINK_INVALID`. | GP-052, GP-017 |
| GPT-057 | a11y | **Given** the wizard (S02 to S04) on web, and the stepper (S07) on iOS and Android with screen readers **when** the user moves between steps **then** focus lands on the new step's heading, "Step n of N: name" is announced, scan and preview results are announced in a polite live region, all steps are reachable by keyboard (web), and axe reports no violations at 200% text. | GP-053 |
| GPT-058 | e2e-mobile | **Given** a unit in `inspection` with one open `accessory_missing` discrepancy and one undecided finding **when** S09 opens **then** "Mark ready" is disabled and the blockers are listed as visible text. **Given** an AI flag **then** it appears only in the "AI suggestion" panel and does not clear any blocker. A technician sees "Mark ready" only on their assigned INSPECT. | GP-054, GP-027 |
| GPT-059 | e2e-web | **Given** a pending ₹1,200 adjustment proposed by operations **when** the proposer opens S11 **then** `gp.deposit.pending` shows with no Approve control and the reason is visible text. **When** the owner opens it **then** Approve is enabled. Amounts read in full by a screen reader; warehouse cannot see the panel. **Amended 2026-10-29, Wave 7:** **given** a solo owner who proposed the adjustment **then** Approve is shown and opens `ConfirmDangerous` with a required reason and counter. | GP-055, GP-031 |
| GPT-060 | visual | **Given** each screen in §6.4 **when** snapshots are taken for loading, empty, populated, offline, queued, rejected, conflict and disabled-with-reason states (web xl/md/sm; mobile compact/regular; link 360) **then** they match the approved baselines. | GP-038, GP-041, GP-048, GP-054, GP-055 |
| GPT-061 | e2e-mobile | **Given** a warehouse user with a handover completed offline **when** an owner changes their role to technician before upload **then** the queued commands are rejected `FORBIDDEN` (CMD-021), remain visible in the outbox, and a discrepancy is kept where CMD-022 applies. **Given** the same user offline with the role unchanged **then** scan, accessories, condition and signature all work, and Reserve does not exist anywhere. | GP-015, GP-048 |
| GPT-062 | e2e-mobile | **Given** a COLLECT for 2 of a rental's 3 lines, one unit without its charger **when** the units are scanned in and accessories recorded **then** each unit shows "moved to inspection", the missing charger shows as an `accessory_missing` discrepancy with "Nothing is charged", the footer shows "2 of 2 returned" for this action, line 3 is untouched, and no ledger entry exists. | GP-022, GP-023, GP-024 |
| GPT-063 | integration | **Given** a draft preview with hash H **when** a policy changes and `rental.reserve` is sent with H **then** `409 PRICE_CHANGED` with the new preview and delta, no reservation, no ledger entry. Re-sent with the new hash it reserves and stores the snapshot. | GP-056 |
| GPT-064 | integration | **Given** a movement written with `swap_id` **when** the movement log is read **then** both swap movements carry it and no earlier movement is changed. **Given** an `active` rental **when** the add-replacement-line function runs for a free unit **then** a line with `replaces_line_id` and a reservation exist, and for a reserved unit it returns `RESERVATION_CONFLICT` and adds nothing. | GP-057, GP-058 |
| GPT-065 | integration | **Given** an asset with an open REPAIR **when** `inspection.markReady` is sent after a passing inspection **then** `INVALID_TRANSITION` lists "open service action". After the REPAIR completes it succeeds. | GP-059, GP-027 |
| GPT-066 | integration | **Given** records flagged `voided` by an import revert **when** lists, availability, the due list, status derivation and counts run **then** none include them, the reservation is free, and a new rental never reuses their IDs. | GP-060 |
| GPT-067 | integration | **Given** a rental with start date 10 days ahead **when** it is reserved and a handover is completed early **then** no rent ledger entry exists. **When** it is cancelled before the start date **then** the ledger still has no entry and no reversal. **Amended 2026-10-29, Wave 7:** **given** a rental with a `monthly` line and a `weekly` line reserved with start date today **then** period 1 of the monthly line and the weekly line's rent post in the reserve transaction and nothing posts at the later handover. | GP-061 |
| GPT-068 | e2e-web | **Given** a reserved rental of 2 laptops with 4 required photos and an operations user at the web **when** they run the counter handover (scan with a keyboard-wedge burst, accessories, 4 webcam photos each, typed name "Riya Sharma", Complete) **then** the commands sent are exactly `handover.scanOut`, `handover.recordCondition`, `handover.complete` (one per line) and `handover.acknowledgeOnDevice`, each unit has one custody movement to the delivering user and then to the recipient with method `signature` and kind `typed`, both assets are `out`, the DELIVER completes (SA-063), and the organization is activated (ONB-004). | GP-062, GP-015, GP-016 |
| GPT-069 | integration | **Given** the web counter handover **when** a wrong serial is scanned, a typed serial has no reason, a required charger is not issued, a warehouse user tries to waive it, and `handover.complete` is forced with 3 of 4 photos **then** the results equal GPT-009, GPT-010, GPT-011 and GPT-012: `SERIAL_MISMATCH` naming both units, a reason is required, completion is blocked until operations waives with a reason, and `EVIDENCE_MISSING`; the web client shows each as text. | GP-062, GP-010, GP-011, GP-012, GP-013 |
| GPT-070 | e2e-web | **Given** a `reserved` rental **when** an owner chooses "Hand over now" **then** three commands are sent with distinct `command_id`s (`action.propose` auto-approved with reason `reserved_rental`, `action.assign` to the owner with the SA-035 due time, `action.start`) and GP-S12 opens. **Given** `action.assign` is rejected **then** `gp.counter.stepFailed` names the step, the proposed action is kept, and Retry sends only the assign. **Given** a line with an open DELIVER assigned to Meera **then** "Hand over now" is disabled with `gp.counter.takenBy` and no takeover happens. | GP-063, GP-009 |
| GPT-071 | e2e-web | **Given** the web counter handover **when** the network is cut **then** actions are disabled with "Needs connection", nothing is queued, and "Use my phone" is offered. **Given** 3 of 4 photos `stored` and the 4th uploading **then** "Complete" waits and `handover.complete` is not sent until the 4th is `stored`. **Given** the organization mandates a video **then** Complete is unavailable with `gp.counter.needsVideo`, and a forced `handover.complete` returns `EVIDENCE_MISSING`. | GP-064, GP-013, GP-014 |
| GPT-072 | e2e-web | **Given** a handover on the web with 2 of 3 units scanned and 2 photos `stored` **when** "Use my phone" opens **then** the QR and link are exactly `https://<domain>/open/action/<actionId>` with no token or personal data. **When** a signed-in user with permission opens it on the phone **then** the app opens the stepper with the synced scans and photos and resumes at the first incomplete step; **when** the phone completes line 1 **then** the web shows "Handed over on another device"; a repeated completion from the web returns the original result with one custody movement. **Given** a signed-out phone **then** sign-in runs first; **given** a user without permission **then** SHL-S09 (403) shows; **given** a browser without the app **then** the neutral page shows no data. | GP-065, GP-043, GP-044 |
| GPT-073 | e2e-web | **Given** quick mode opened from ONB-S10 **when** the operator completes it **then** the commands go in the order `customer.create`, `recipient.create`, `pricePolicy.create`, `rental.createDraft`, `rental.reserve` (with `preview_hash`), no hold exists before reserve, units default to the lowest-numbered eligible ones with a working "Change units", an ineligible unit shows its reason, a changed date marks the price out of date and disables Reserve, a lost race shows GP-S04 alternatives, a changed policy returns `PRICE_CHANGED`, and the mobile app has no entry to it. | GP-066, GP-003, GP-040, GP-041, GP-056 |
| GPT-074 | e2e-mobile | **Given** a DELIVER of 20 laptops **when** the handover scan starts **then** the scan opens `continuous`, 20 scans need no tap between them, each is persisted before feedback, a wrong unit gives the mismatch result and the control stays open, killing the app at scan 12 restores 12 (GPT-047), and after the 20th the control closes and announces "20 of 20 scanned". **Given** the header Scan control **then** it opens `single`. | GP-067, GP-044, GP-046 |
| GPT-075 | e2e-mobile | **Given** the handover stepper and the web counter handover **when** they open **then** the preflight of EVD-030 (time cost and storage result) shows before step 1, blocks nothing the rules allow, and does not show again after the first unit is scanned. | GP-068, EVD-030 |
| GPT-076 | a11y | **Given** GP-S12 **when** it is walked with the keyboard only (typed serial, typed name, QR dialog), with a screen reader, and at 200% text **then** focus lands on each step's heading, "Step n of 3: name" is announced, scan results, photo counts and line completion are announced politely, axe reports no violations, and the whole handover completes without a pointer or a camera. | GP-053, GP-062 |
| GPT-077 | integration | **Given** owner, operations, warehouse (assigned and not assigned), technician, a revoked permission mid-run, and a user of org B **when** each opens GP-S12 or sends its commands **then** owner and operations succeed, warehouse succeeds only for an assigned action and cannot waive, technician and the unassigned warehouse user get `NotAvailable` / `FORBIDDEN` (audited), the revoked user's next command is `FORBIDDEN`, and org B finds nothing. | GP-062, GP-064 |
| GPT-078 | e2e-web | **Given** a web handover completed on a desk **and** a duplicate `handover.complete` for the same line sent by the app with another `command_id` **when** the server processes both **then** exactly one custody movement exists with the signed-in web user as delivering staff, the second returns the original result with no discrepancy, and the contract PDF (GP-035) shows "accepted by" the typed name and its server time. | GP-015, GP-016, GP-043 |
| GPT-079 | visual | **Given** GP-S12 in loading, populated, offline, rejected (mismatch, evidence, accessory), conflict (done elsewhere) and disabled-with-reason (`needsVideo`, waiver) states **when** snapshots are taken at web xl/md/sm and in `en-IN` and `ta-IN` **then** they match the baselines and nothing is clipped. | GP-062, GP-064, GP-065 |
| GPT-080 | integration | **Given** an org with one owner and one warehouse user and a ₹1,200 deposit adjustment proposed by the owner **when** the owner approves without `soloApproval` **then** `FORBIDDEN` with `separation_of_duties` and `solo_eligible: true`; **with** a 9-character reason **then** `VALIDATION_FAILED`; **with** a valid reason and `confirmed` **then** one `deposit_adjusted` entry exists and the approval is flagged `self_approved` with the reason and eligible count 1. **Given** a second active owner **then** `FORBIDDEN` without `solo_eligible`. (Wave 7; default, pending D-1) | GP-031 |

Coverage notes:
- Happy paths and failure paths: GPT-001…035 (domain), GPT-036…062 (contract, UI, handover robustness).
- Offline behaviour: GPT-009, GPT-013, GPT-047, GPT-051, GPT-061.
- Revoked permission: GPT-034, GPT-061.
- Tenant isolation: GPT-035, GPT-038, GPT-056.
- §5.2 scenarios: #1 GPT-004; #2 GPT-046 (with CMT-012); #3 GPT-009, GPT-021, GPT-049; #4 GPT-022, GPT-062; #10 GPT-031; #11 GPT-016, GPT-017, GPT-055, GPT-056.
- UI states from §6.4: GPT-039, GPT-040, GPT-042…044, GPT-050, GPT-051, GPT-055, GPT-058, GPT-059, GPT-060, and for GP-S12 GPT-079.
- Wave 7 (GP-062…068 and the amended GP-009, 010, 011, 013, 014, 015, 016, 043, 044, 053): GPT-068…079. Offline: GPT-071, GPT-072. Revoked permission and tenant isolation: GPT-077.

Tools: Vitest, Testcontainers, Playwright (web), Maestro (mobile), axe (a11y), Playwright screenshots (visual).

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| GP-OQ-01 | Acknowledgement link lifetime | 72 hours | |
| GP-OQ-02 | Default acknowledgement method per org | On-device signature; link as fallback | |
| GP-OQ-03 | Deposit allocation across lines when entered as one amount | Equal split, editable before recording | |
| GP-OQ-04 | Is the return day billable when returned after a cut-off hour? | Billable if returned after 18:00 org time (configurable) | |
| GP-OQ-05 | Number of alternatives shown on conflict | 5 | |
| GP-OQ-06 | ADR-0001 review question (founder): explain why the exclusion constraint is safe at `READ COMMITTED` | — | |
| GP-OQ-07 | Who "accepts" the terms: the first recipient who acknowledges (as in the prototype, "accepted by Riya Sharma"), or an authorised contact of the customer before dispatch? | The first handover acknowledgement of the rental records acceptance (GP-035). A pre-dispatch customer sign-off is a later option. | |
| GP-OQ-08 | Does the approval point "cancellation after reservation" (WSP-023) apply to `rental.cancel` of a `reserved` rental? GP-007 says it cancels directly. | Yes when the point is on: cancel becomes a proposal needing a second user. Needs a change to GP-007 once decided. Wave 7 note (default, pending D-1): if it becomes a proposal, its approval is one more `*.approve` and follows WSP-053..055, so a solo owner can still cancel with a reason and the `self_approved` flag instead of being blocked. | |
| GP-OQ-09 | A second `handover.complete` for the same line with different `command_id` and identical facts: silent success, or also a discrepancy? | Silent success, no discrepancy (GP-043). Different facts always create one. | |
| GP-OQ-10 | A warehouse user at the customer's door finds the charger missing. Can they request a waiver (offline), or must operations waive before the trip? | Operations waives online beforehand or the line waits; warehouse sees "Needs operations to waive". Revisit after field feedback. | |
| GP-OQ-11 | Who writes and versions the terms template text in P0? | One platform default template (with org name and address) seeded in code, versioned by release. Per-org editing is CFG-02 (P1). | |
| GP-OQ-12 | One acknowledgement link per handover (= per line), or one per recipient covering their units? | Per handover (matches GP-017 and LNK-008). A "send all links" button sends one per recipient email. | |
| GP-OQ-13 | Maximum units in one batch scan | 100 per action (tested at 20, GP-044) | |
| GP-OQ-14 | Contract PDF language | English only in P0; Hindi when ADR-0016 ships it | |
| GP-OQ-15 | May operations create COLLECT from the due list on mobile? | No in P0: the mobile due list is read-only; creating is on web (online-only command) | |
| GP-OQ-16 | Is `continuous` also the default for the return scan (GP-S08)? | Yes, same reasoning for a batch of returns; decide after field feedback. GP-067 applies to handover only | |
| GP-OQ-17 | May a `warehouse` user run GP-S12 on the web for an assigned DELIVER? | Yes, with the same limits as mobile (no waiver, no money) | |
| GP-OQ-18 | Which signature method is selected first on the web, where drawing with a mouse is poor? | Typed name first when the device has no touch input; both stay reachable (GP-047) | |
| GP-OQ-19 | Video capture on the web counter handover | Not in v1 (photos only, GP-064). A video-mandating organization uses "Use my phone". Revisit in v1.x with the browser multipart spike | |
| GP-OQ-20 | The QR link `/open/action/:actionId`: is the action id enough, or should it be an opaque code like `/q/<public_code>` (H-12)? | The id is not a secret and the link grants nothing: the server checks `can()` and scope on every call. Keep the id. Revisit if the id format leaks anything | |

## 9. Traceability

All 68 requirements (GP-001…068) are proven by at least one test (GPT-001…080). Wave 7 integration: the amended GP-007 by GPT-006; GP-031 by GPT-030 and GPT-080; GP-055 by GPT-059; GP-061 by GPT-067. The amended GP-009, GP-010, GP-011, GP-013, GP-014, GP-015, GP-016, GP-043, GP-044 and GP-053 are proven by GPT-070, GPT-069, GPT-069, GPT-071, GPT-071, GPT-068/078, GPT-068/078, GPT-072/078, GPT-072 and GPT-076; GP-062 by GPT-068, GPT-069, GPT-076, GPT-077, GPT-079; GP-063 by GPT-070; GP-064 by GPT-071, GPT-077; GP-065 by GPT-072; GP-066 by GPT-073; GP-067 by GPT-074; GP-068 by GPT-075. The §3 permission table is proven by GPT-034, GPT-041 and GPT-061. Tenant isolation is proven by GPT-035, GPT-038 and GPT-056. UI states in §6.4 are covered by the tests listed under §7. Every test proves at least one requirement; no orphan tests. Every screen (GP-S01…S12) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8.

Requirements verified by design review: none. GP-053 is proven by an a11y test (GPT-057).
