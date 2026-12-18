# Rental golden path: rent → handover → return — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-27
- **Amended:** 2026-10-29 (Wave 7, [ux-review](../../strategy/ux-review.md) recommendations 1, 2, 3 and 9): web counter handover GP-S12, "Hand over now", quick mode for GP-S02, continuous scan, capture preflight. Changed requirements are marked "(amended 2026-10-29, Wave 7)"; new ones (GP-062…068) carry a tag `v1` or `v1.x`. No PRD §5.1 invariant is weakened (see §4.15). Also 2026-10-29 (Wave 7 integration): the solo-owner approval exception of [workspace-and-team](../workspace-and-team/spec.md) WSP-053..055 on `deposit.adjust.approve` (GP-031, GP-055; D-1, H-31), and the rent-posting wording aligned with [rental-finance](../rental-finance/spec.md) RF-018 and RF-058 and [recurring-billing-and-swaps](../recurring-billing-and-swaps/spec.md) (GP-007, GP-061). New test GPT-080.
- **Amended:** 2026-10-30 (design, [spec-change-list](../../design/spec-change-list.md) §3 SC-GP-01…11 and §9 GP-C1…C12, with the founder's rulings of 2026-10-30 and H-33): one-page new rental at `md` and above (wizard as the narrow fallback), conflict inline, action types as words, "Hand over" / "Receive return" as context primaries, the web counter return **GP-S14**, the mobile deposit-approval sheet **GP-S13**, one confirmation per recipient with one acknowledgement and one custody movement per laptop, one-way link sharing, scan carry (same session, under 2 minutes), honest receipts, context accessory words, one-tap manual reason, and the undo of a wrong committed scan on the web counter (GP-078, new command `handover.removeScan`, §5.x). Changed requirements are marked "(amended 2026-10-30, design)"; new ones are GP-069…078 and GPT-081…096. No PRD §5.1 invariant is weakened (see §4.16).
- **Amended:** 2026-12-01 (integration, queue #74, #103, #105, #110, #113 and [design README](../../design/README.md) open item 5): the read `deposits.pendingAdjustments` with the solo-eligible flag for Home (GP-079, D-1, H-31); records made before a removed scan no longer count toward the next completion, which closes open item 5 with GP-078 (GP-080); `returned_on` per returned line for the billing job (GP-081); RBS-S06 hosted in GP-S02 (GP-082); GP-OQ-25 (offline return clock) and GP-OQ-26 (correcting a wrong return scan) for the founder; stale "default, pending D-1" tags reworded to "(D-1, H-31)". The §6.4 GP-S08 row was checked: it has 15 cells (#74 was fixed in Wave 7 I2). Changed requirements are marked "(amended 2026-12-01, integration)"; new requirements GP-079…082 and tests GPT-097…100. No new command, error code or permission key; one new read (§5.x). No PRD §5.1 invariant is weakened (see §4.17). Status stays Draft.
- **Amended:** 2026-12-01 (founder decision on SRH-OQ-11, queue #120): GP-083 and GPT-101 add the business-ID search on the Rentals list GP-S01. Status stays Draft.
- **Amended:** 2026-12-10 (founder decision, asset-catalog CAT-011): asset-catalog writes a unit's first `system` custody movement itself, in the same transaction as `asset.create`. GP-019 reuses the same movement table and writer for every later custody change and no longer owns the first movement. No requirement ID changes. Status stays Draft.
- **PRD IDs owned:** RNT-01, RNT-02, RNT-04, RNT-05, RNT-07, RNT-08, RNT-09, AST-05, AST-06, AST-08, HND-01, HND-02, HND-03, HND-04, HND-05, HND-06, FIN-03
- **PRD IDs contributed:** RNT-03 (owned by [rental-finance](../rental-finance/spec.md), *Planned*: this spec shows the preview), ACT-01..05 ([smart-actions](../smart-actions/spec.md): DELIVER/COLLECT/RETURN/INSPECT behaviour), CUS-02 ([customers](../customers/spec.md): recipients on lines), CUS-04 ([secure-links](../secure-links/spec.md): acknowledgement link), COM-01 ([notifications](../notifications/spec.md), *Planned*: the three transactional notices), AST-04 ([asset-catalog](../asset-catalog/spec.md): scan and manual fallback in handover), FIN-01 (rental-finance: integer paise)
- **§5.2 scenarios tested:** #1 (two staff reserve the same device), #2 (offline handover submitted twice: handover-level test; the command-level test is CMT-012), #3 (wrong serial scanned on pickup), #4 (laptop returned without charger), #10 (deposit refund repeated), #11 (acknowledgement link forwarded)
- **Research:** [`docs/research/rental-golden-path.md`](../../research/rental-golden-path.md), non-overlap verdict **CLEAR**. DELIVER/COLLECT/RETURN/INSPECT are typed actions tied to assets and rentals (guardrails §2.2).
- **ADRs:** [0001 reservation concurrency](../../architecture/adr/0001-reservation-concurrency.md) (**must be Accepted before approval**) · [0002 Postgres](../../architecture/adr/0002-database-postgresql-self-hosted.md) · [0006 identity/links](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0010 outbox/notices](../../architecture/adr/0010-jobs-outbox-email.md) · [0013 resumable evidence upload](../../architecture/adr/0013-video-evidence-multipart-upload.md) · [0015 UI stack](../../architecture/adr/0015-ui-stack-and-tokens.md) (Proposed) · [0016 i18n](../../architecture/adr/0016-i18n-and-content.md) (Proposed)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md) · [workspace-and-team](../workspace-and-team/spec.md) (role matrix, approval policy) · [asset-catalog](../asset-catalog/spec.md) · [customers](../customers/spec.md) · [smart-actions](../smart-actions/spec.md) · [secure-links](../secure-links/spec.md) · [evidence-video-ai](../evidence-video-ai/spec.md) · [design-system](../design-system/spec.md) · [app-shell](../app-shell/spec.md)
- **Platforms:**
  - Web admin: draft, reserve, deposits, due list, contract PDF, inspection review, and (new, Wave 7) the **counter handover** GP-S12 for an owner or operations user at a desk (photos only in v1).
  - Mobile: scan, handover, return, inspection; the read-only Due tab; and (2026-10-30, design) the owner's deposit-approval sheet GP-S13. The read-only mobile Rentals list and detail move to v1.x (GP-038).
  - Web admin (2026-10-30, design): the **counter return** GP-S14 for a customer who brings laptops back to the desk.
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
| Due list becomes an inbox (assign, snooze, mark read, "follow up" notes) | Rows are computed at read time. The only row actions are "Schedule pickup" (a COLLECT) and "Extend", each starting a typed Smart Action. |
| Inspection findings become tickets | A finding is `undecided`, `confirmed` or `dismissed`, linked to a unit and an inspection. A repair path is a typed REPAIR action (Service spec). |
| Acknowledgement page becomes a customer portal | One handover, one confirm. Anything else is secure-links' recipient device page. |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) | Cannot |
|---|---|---|
| `owner` | All below + `deposit.adjust.approve` | Approve their own proposal (separation of duties), except the flagged solo-owner exception (WSP-053; D-1, H-31) |
| `operations` | `rental.read`, `rental.createDraft`, `rental.reserve`, `rental.cancel`, `contract.render`, `action.propose`, `action.assign`, `deposit.record`, `deposit.release`, `deposit.adjust.propose`, `link.issue`, `link.revoke`, `inspection.markReady`, `accessory.waiveAtDispatch`, `handover.scanOut`, `handover.recordCondition`, `handover.complete`, `return.scanIn`, `return.recordAccessories`, `inspection.record`, `action.start` (Appendix A.3, A.4) | Approve deposit adjustments; see full ledger |
| `warehouse` | `rental.read` (read-only, no money), `handover.scanOut`, `handover.recordCondition`, `handover.complete`, `return.scanIn`, `return.recordAccessories`, `action.start`, `evidence.capture` | Reserve, create or cancel rentals, any money, contract PDF, mark ready, waive an accessory |
| `technician` | `inspection.record`; `inspection.markReady` **only for assets on INSPECT actions assigned to them** | Rentals (no Rentals tab), money, handover |
| Recipient (via link) | `handover.acknowledge` for exactly one handover | Anything else; any other record |

Wave 7: the counter handover (GP-S12) uses exactly these `handover.*`, `evidence.capture`, `action.propose`, `action.assign` and `action.start` keys. No permission key is new, and no role gains or loses a right: `warehouse` can run GP-S12 only for an action assigned to them and cannot waive an accessory; `technician` cannot see it.

2026-10-30 (design): no permission key is new and no role gains or loses a right. The counter return GP-S14 uses `action.propose`, `action.assign`, `action.start`, `return.scanIn` and `return.recordAccessories` (warehouse only for an assigned action). The mobile deposit-approval sheet GP-S13 uses `deposit.adjust.approve` (owner, not the proposer, or the solo-owner exception of GP-031). The scan removal of GP-078 (`handover.removeScan`, a proposed registry addition, §5.x) reuses `handover.scanOut`: whoever may scan a laptop onto a handover may remove that scan, under GP-078's conditions.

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
| GP-011 | Where the label cannot be scanned, the system shall allow manual serial selection with the reason "label unreadable", recorded on the movement. On the web the manual path is typing or picking the serial in `ScanField` with the same reason. (amended 2026-10-29, Wave 7) In a handover or return batch, the manual path shall offer only the action's **expected** units that are not yet scanned, and the reason shall be **one tap from a fixed list**, with nothing chosen for the user and no free text: the confirm control itself names the reason and the unit ("Label can't be scanned · use GL-000126") and records the reason `label unreadable` and method `manual`. In v1 the fixed list holds only `label unreadable`; adding a reason is a vocabulary change (GP-OQ-24). Same on mobile and web. (amended 2026-10-30, design) | optional | AST-04 | v1 |
| GP-012 | When outbound items are recorded, the system shall compare them with the model's required accessories. If a required accessory is not issued, then the system shall require `accessory.waiveAtDispatch` with a reason before completion. | event | AST-05, HND-01 | v1 |
| GP-013 | If `handover.complete` is submitted without the condition checklist and the org's mandated evidence (photos/video count per policy), then the system shall reject it with `EVIDENCE_MISSING`. The rule is the same on every client. A client that cannot capture a mandated kind (web in v1: video) shall not complete, and shall say why (GP-064). (amended 2026-10-29, Wave 7) | unwanted | HND-02 | v1 |
| GP-014 | While a queued command references local evidence not yet uploaded, the SDK shall upload that evidence before uploading the command. The web client does not queue (GP-064): it shall wait until the evidence is `stored` before it sends `handover.complete`. (amended 2026-10-29, Wave 7) | state | HND-02, §9.2 | v1 |
| GP-015 | When `handover.complete` succeeds, the system shall record a custody movement from the warehouse to the delivering staff member, and set the asset state to `out`. The delivering staff member is the signed-in user who completes the handover, on whichever client. (amended 2026-10-29, Wave 7) | event | AST-06, §5.1 #3 | v1 |
| GP-016 | When the recipient acknowledges (on-device signature with typed name, or a secure link per org setting), the system shall record a custody movement from the delivering staff member to the recipient, including signer name, method and server timestamp. On the web, the on-device signature is drawn or typed on the counter screen and produces the same output (GP-047). (amended 2026-10-29, Wave 7) A recipient may confirm once for all of their laptops in one handover action (GP-073), but the system shall still record **one acknowledgement and one custody movement per line**; no record shall stand for several lines. (amended 2026-10-30, design) | event | HND-03, CUS-02 | v1 |
| GP-017 | The system shall issue acknowledgement links as single-use capability tokens scoped to one handover, expiring after GP-OQ-01, revocable, and showing only that handover's device, accessories and terms version. | ubiquitous | CUS-04, §5.1 #10, RNT-09 | v1 |
| GP-018 | If an acknowledgement link is expired, revoked or already used, then the link page shall show "This link is no longer valid" and expose no rental data. | unwanted | §5.1 #10, §5.2 link forwarded | v1 |

### 4.5 Custody

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-019 | The system shall record every custody change as an insert-only movement event (asset, from, to, actor, method, server time, client time, evidence refs), and update the current-custody projection in the same transaction. | ubiquitous | AST-06, §5.1 #3 | v1 |

### 4.6 Due list and return

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-020 | The system shall list lines due within 7 days and overdue lines (end date before today in org timezone, not returned). Each row offers "Schedule pickup", which proposes a COLLECT (GP-021). (amended 2026-10-30, design: the label names the action in words, GP-070) | ubiquitous | RNT-08, CFG-01 | v1 |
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
| GP-031 | When `deposit.adjust.propose` is submitted with an amount, reason and linked discrepancy or finding, the system shall create a pending adjustment. A user with `deposit.adjust.approve` **other than the proposer** may approve it; approval inserts a `deposit_adjusted` entry. The only exception is the solo-owner approval of WSP-053..055: an `owner` who is the only active member able to approve it may approve their own proposal when the command carries `soloApproval { reason, confirmed: true }` (reason 10 to 200 characters), evaluated inside the transaction with the memberships locked; without it the answer is `FORBIDDEN` with `solo_eligible: true`, and a solo approval is flagged `self_approved` (WSP-054). (amended 2026-10-29, Wave 7; D-1, H-31) | event | ACT-04, FIN-03, HND-05 | v1 |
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
| GP-038 | The system shall offer rental creation, reservation and cancellation on the web admin only (H-10). The mobile app shall show no control that invokes `rental.createDraft`, `rental.reserve` or `rental.cancel` for any role. The Rentals list and detail on mobile shall be read-only for `owner`, `operations` and `warehouse`, and `warehouse` shall not see money on them. A `technician` shall have no Rentals tab or route. In v1 the mobile app shall show the due and overdue list (GP-S06) as the read-only **Due** tab for `owner`, `operations` and `warehouse` (hidden for `technician`), and the mobile Rentals list and detail (GP-S01, GP-S05) move to v1.x with the rules above unchanged. The only money control on mobile is the deposit-approval sheet GP-S13 (GP-077), opened from Today, never from a Rentals screen. (amended 2026-10-30, design) | ubiquitous | RNT-01, RNT-02, H-10 | v1 |
| GP-039 | When an operator picks units, the system shall list every unit of the selected model, including ineligible ones (GP-006), shall make only eligible units selectable, and shall show for each ineligible unit its reason: `inspection`, `repair`, `retired`, `lost`, readiness not passed, or reserved for overlapping dates (with the rental ID and the dates). | event | AST-08, RNT-01 | v1 |
| GP-040 | When the start date, end date, rate basis or set of selected lines changes, the system shall recalculate the price preview and expected deposit. While recalculating it shall mark the previous figures as out of date, and shall keep "Reserve" disabled until the preview matches the current inputs. | event | RNT-01, RNT-03 | v1 |
| GP-041 | When `rental.reserve` is rejected with `RESERVATION_CONFLICT`, the web UI shall keep everything the operator entered, show a persistent alert that **no unit was reserved**, mark each conflicting line with its reason, and show the alternatives (`ConflictAlternatives`, up to the number in GP-OQ-05). Choosing an alternative shall replace only that line, refresh the preview (GP-040) and allow a new reserve with a new `command_id`. The conflict shall be a **state of the same page**, not a navigation: the conflicting line shows its reason inline with up to 3 of the server's alternatives, each with "Use this one"; when there is none, it shows "No other {model} is free for these dates" and the nearest free dates computed from the local replica as a suggestion (choosing it changes the dates and re-runs the preview; the server re-checks on reserve, GP-005). The price card shows the figures as out of date and Reserve stays disabled until every conflicting line is resolved (GP-040). (amended 2026-10-30, design) | event | RNT-02, §5.1 #1 | v1 |
| GP-042 | The system shall provide no separate "confirm" step between `draft` and `reserved`: `rental.reserve` is the only command that moves a draft to `reserved`, and the command registry shall contain no `rental.confirm`. | ubiquitous | RNT-02 | v1 |

### 4.12 Handover on a phone

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-043 | When the same handover is completed twice, whether by replay of one `command_id` or by two devices sending different `command_id`s for the same line, the system shall produce **exactly one** custody movement and one asset transition to `out`. A replay of the same `command_id` shall return the original result. A second command for the same line with identical facts (same unit, same actor) shall return the original result and create no discrepancy. A second command with different facts shall be rejected with `INVALID_TRANSITION` and create a `custody_fact_rejected` discrepancy (CMD-022). It applies equally when the two commands come from the web counter handover and from the app for the same line (GP-065). (amended 2026-10-29, Wave 7) | unwanted | HND-01, AST-06, §5.2 #2 | v1 |
| GP-044 | While a batch of units (up to 100, tested at 20) is being scanned, the SDK shall persist each accepted scan to the local queue before it gives feedback. If the app is killed or the phone restarts, then on reopening the stepper shall resume on the same action and step with every accepted scan restored, and shall not ask for any unit to be scanned again. When the same action is opened on another client (GP-065), the stepper shall resume from the scans, accessories and `stored` evidence that have already synced. (amended 2026-10-29, Wave 7) A scan removed under GP-078 is not restored as scanned on any client: a line counts as scanned only while its latest scan is later than its latest removal. (amended 2026-10-30, design) | state | HND-01, AST-04, §9.2 | v1 |
| GP-045 | When a DELIVER covers several lines, the SDK shall submit `handover.complete` as one command per line. If one line is rejected, then the other lines shall still commit, the rejected line shall show its reason and a "Review" action, and the DELIVER action shall stay `executing` until every line is acknowledged or released. When the last line's handover completes, the DELIVER completes (SA-063). | unwanted | HND-01, RNT-05, ACT-01 | v1 |
| GP-046 | When a scan is checked, the scan UI shall report the result by text **and** by haptic (mobile) **and** by sound where enabled, and shall never rely on colour alone. A mismatch shall use a distinct haptic pattern and tone, and its text shall name the scanned and expected unit. | event | HND-01, §5.2 #3 | v1 |
| GP-047 | The acknowledgement step shall offer a drawn signature and a typed-name alternative as equal methods, reachable without drawing, both producing the signer's full name and the movement method `signature`. The typed path shall keep an unticked "I confirm this is my signature" checkbox on every client, including the staff phone, and shall not submit until it is ticked; the name is typed by the recipient and never pre-filled. The submit button may name what is confirmed ("I received these 4 laptops"). (amended 2026-10-30, design; founder ruling #2: GP-C4 not accepted) | ubiquitous | HND-03, §3.4 | v1 |
| GP-048 | While a handover or acknowledgement command is `queued`, the UI shall show the unit's last server-confirmed custody and state plus the marker "Saved on this phone" (CMD-016; the single queued wording of DSC-22), and shall not show it as handed over, `out`, or acknowledged until `synced`. A rejected command shows "Not accepted: {reason}". (amended 2026-10-30, design) | state | HND-03, CMD-016 | v1 |
| GP-049 | When a DELIVER, COLLECT or RETURN is created as `approved` (GP-009, GP-021), the system shall record approver `system` and the reason code defined in SA-023: `reserved_rental` for DELIVER on a reserved rental and `active_rental` for COLLECT or RETURN on an active or partially returned rental. | event | ACT-02, ACT-04 | v1 |

### 4.13 Due list, acknowledgement page and review screens

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| GP-050 | Where the extensions spec has registered its route, each due and overdue row shall offer "Extend" to users with `rental.amendDates.propose`, opening that flow with the rental and line preselected. This spec owns only the entry point and its visibility; the behaviour belongs to the extensions spec (RNT-06). Where the route is not registered, the control shall not be shown. | optional | RNT-08, RNT-06 | v1 |
| GP-051 | The system shall compute the due and overdue list at read time from rental lines and the organization calendar. It shall store no due-list records and offer no way to assign, comment on, snooze or dismiss a row. A row shall disappear only when its line is returned or its end date moves. | ubiquitous | RNT-08, CFG-01 | v1 |
| GP-052 | When a recipient opens an active acknowledgement link, the page shall show the device model, serial, issued accessories and terms version (with a way to read that version's terms), a required full-name field, and one primary "I received this". On success it shall show a confirmation and no other data. The submit shall be the purpose action of LNK-022 (`handover.acknowledge`, purpose `handover_ack`), shall consume the use (LNK-024), and shall not consume it if validation fails (LNK-025). | event | HND-03, CUS-04, §5.1 #10 | v1 |
| GP-053 | The new-rental wizard and the handover stepper shall tell users where they are ("Step n of N: name"), move focus to the new step's heading on each change, announce step changes and results in a polite live region, and keep every step reachable by keyboard (web) and by screen reader gestures (mobile). The counter handover (GP-S12) and the quick mode of GP-S02 (GP-066) follow the same rule. (amended 2026-10-29, Wave 7) | ubiquitous | §3.4, §9.4 | v1 |
| GP-054 | While an asset is in `inspection`, "Mark ready" shall be disabled with a visible list of blockers (failed or missing inspection, open discrepancies, undecided findings). Any AI-generated flag shall appear only in the separate "AI suggestion" panel (DS-023) and shall never count as a decision. Each blocker shall link to the item that clears it (the discrepancy, the finding, the repair path). On the web, after a return, the inspection page shall offer a pager over the laptops received in that return ("Laptop 1 of 2 · Next"). (amended 2026-10-30, design) | state | HND-05, HND-06, AI-guardrail | v1 |
| GP-055 | The deposit panel shall show held, released and adjusted amounts per line with `MoneyAmount`. While an adjustment is pending, it shall show an `ApprovalBanner` "Waiting for approval by another user", and the proposer shall see no approve control, with the reason visible as text. A solo owner (WSP-053) shall instead see Approve, which opens `ConfirmDangerous` with `wsp.approvals.soloConfirm` and a required reason of 10 to 200 characters, and the approved entry shows "Self-approved (only approver)" with icon and text. (amended 2026-10-29, Wave 7; D-1, H-31) | state | FIN-03, ACT-04 | v1 |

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
| GP-062 | The web admin shall provide a counter handover screen (GP-S12) for a `DELIVER` action in `executing`, for users who hold `handover.scanOut`, `handover.recordCondition` and `handover.complete` on that action. It shall run the same rules, commands and invariants as the mobile stepper: scan or typed serial against the action's expected units (GP-010, GP-011), accessories and waiver (GP-012), mandated condition evidence (GP-013), one `handover.complete` per line (GP-045), then the recipient's acknowledgement by drawn signature, typed name or link (GP-016, GP-047). It shall introduce no new command, shall relax no check, and shall leave the mobile stepper unchanged. Rental creation and reservation stay web-only and unaffected (GP-038, H-10). `v1`. (amended 2026-10-30, design) Its steps are "Check laptops", "Photos and signature" and "Receipt" (GP-076); the acknowledgement is one confirmation per recipient with one record per line (GP-073); a wrongly accepted scan is undone only by the append-only removal of GP-078 (`handover.removeScan`, the one command this amendment adds, §5.x), and no other check is relaxed. | ubiquitous | HND-01, HND-02, HND-03, ACT-01 | v1 |
| GP-063 | When a user who holds `action.propose`, `action.assign` and `action.start` chooses "Hand over now" on a `reserved` rental (GP-S05), the web admin shall, for the lines that have no open DELIVER, send `action.propose` (DELIVER, auto-approved with reason `reserved_rental`, GP-049), then `action.assign` to that user with the due time of SA-035, then `action.start`, each with its own `command_id`, and then open GP-S12. If a step is rejected, the screen shall say which step failed, keep the results of the earlier steps, and resend only the failed step on retry. If a line already has an open DELIVER assigned to someone else, "Hand over now" shall not take it over: the row shows `DisabledReason` naming the assignee, and reassignment stays an explicit `action.assign` (SA-036). `v1`. (amended 2026-10-30, design) The control is labelled **"Hand over"** and is the primary or a secondary per GP-070; its behaviour is unchanged. | event | ACT-01, ACT-02, ACT-03 | v1 |
| GP-064 | While the counter handover runs on the web in v1, the system shall treat it as online-only: the web client shall not queue `handover.*` commands or evidence, shall upload each photo (EVD-031) and wait until it is `stored` before it sends `handover.complete` (GP-014, EVD-016), and while offline shall disable the screen's actions with "Needs connection" and offer "Use my phone" (GP-065). The web client shall capture photos only. If the organization's mandated evidence for DELIVER includes a kind the web cannot capture (video), then `handover.complete` shall stay unavailable on the web with the visible reason `gp.counter.needsVideo` and "Use my phone". The server rule `EVIDENCE_MISSING` is unchanged (GP-013). `v1`. | state | HND-02, §9.2 | v1 |
| GP-065 | When a user opens "Use my phone" in GP-S12, the screen shall show a QR code and a copyable link for `https://<domain>/open/action/<actionId>` (SHL-055). The link shall carry no token and no data. It shall open the same action in the staff app for a user who is signed in and may act on it, run sign-in first when needed, and show the neutral page of SHL-S14 in a browser without the app. The scans, accessories, `stored` evidence and completed lines recorded on the web shall appear in the app after sync, and the stepper shall open on the first incomplete step (GP-044). The web screen shall show a line completed on another device as done ("Handed over on another device"), and a repeated completion shall return the original result with one custody movement (GP-043). `v1`. | event | HND-01, HND-03, §5.1 #7 | v1 |
| GP-066 | Where GP-S02 is opened from the first-rental quick start (ONB-S10, ONB-048), the wizard shall run in **quick mode**: the five steps are the sections of one page; the unit picker defaults to the lowest-numbered eligible units of the chosen model and keeps its "Change units" control (GP-S03); and the sections call the same commands in the same order as the normal flow (`customer.create`, `recipient.create`, `pricePolicy.create`, `rental.createDraft`, then `rental.reserve` with its `preview_hash`). Quick mode shall skip no rule: eligibility and ineligible reasons (GP-006, GP-039), recalculation and the stale-price block (GP-040), conflict alternatives (GP-041), `PRICE_CHANGED` (GP-056), no hold before reserve (GP-003) and web-only creation (GP-038). It adds no command and no state. `v1`. | optional | RNT-01, RNT-02, RNT-03 | v1 |
| GP-067 | When the handover scan step starts (GP-S07 step 1 and the scan section of GP-S12), the system shall open the scan control in its `continuous` variant by default, so a batch needs no tap between scans. Each accepted scan shall still be persisted before feedback (GP-044), each result shall still give text, haptic (mobile) and sound where enabled (GP-046), a wrong unit shall not close the control, and after the last expected unit the control shall close itself and announce "{n} of {n} scanned". The lookup scan opened from a header or a Scan button stays `single`. `v1`. (amended 2026-10-30, design) The same default applies to the return scan step (GP-S08 step 1, the scan section of GP-S14) with `return.scanIn`, under the same rules (answers GP-OQ-16). | event | HND-01, AST-04 | v1 |
| GP-068 | Before step 1 of the handover stepper (GP-S07) and of the counter handover (GP-S12), the screen shall show the capture preflight of EVD-030: the evidence the organization requires per laptop, how long it usually takes, and the result of the storage check (EVD-020). The preflight shall block nothing the rules allow, and shall not appear again once the first unit has been scanned. `v1`. (amended 2026-10-30, design) The preflight is **one line** at the top of the first step, shown before the first scan, and is not a separate screen or tap (GP-S07, GP-S08, GP-S12; EVD-030). | event | HND-02 | v1 |

### 4.16 Design additions (2026-10-30)

From the [spec-change-list](../../design/spec-change-list.md) (§3 and §9) and the founder's rulings of 2026-10-30. Invariant check: custody still moves only through `handover.complete`, the acknowledgement and `return.scanIn`, **one event per laptop** with actor, custodians, time and proof (§5.1 #3; GP-073 keeps one acknowledgement and one movement per line); corrections are new records, never updates or deletes (§5.1 #9; GP-078 appends a removal record and is refused once custody has moved); a partial return releases no deposit (§5.1 #6, GP-071); approvals keep separation of duties (GP-077); shared links keep every secure-link rule (§5.1 #10, GP-074); every query stays in one organization. The only registry addition is `handover.removeScan` (GP-078, §5.x).

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| GP-069 | At the `md` breakpoint and above, the new rental (GP-S02) shall be **one page** with the sections Customer, Who receives, Dates and rate basis, and Laptops, beside a sticky `PriceBreakdown` whose primary is **"Reserve for {total}"**, where the total is the rent of the current preview with its GST status beside it ("excl. GST") and the deposit shown apart. The Laptops section shall pre-pick the lowest-numbered eligible units of the chosen model and count, and open the unit picker (GP-S03) as a "Change laptops" side sheet over the page. Who receives defaults to one recipient for every laptop; "Different people receive different laptops" opens a per-laptop assignment. Below `md`, the five-step wizard shall stay as the fallback and end on a review step with a "Change" link per section. Both layouts shall send the same commands in the same order as GP-066 (`rental.createDraft`, then `rental.reserve` with the shown preview's `preview_hash`) and keep every rule: nothing held before Reserve (GP-003), eligibility and reasons (GP-006, GP-039), recalculation with the primary disabled as "Updating price…" (GP-040), the conflict state on the same page (GP-041), `PRICE_CHANGED` (GP-056) and web-only creation (GP-038). No separate review page shall be added before Reserve at `md` and above. It adds no command and no state. | ubiquitous | RNT-01, RNT-02, RNT-03 | v1 |
| GP-070 | The rental detail (GP-S05) shall show **one primary** chosen from the rental and the user's rights: on a `reserved` rental, **"Hand over"** (GP-063) when the earliest reserved line starts today or tomorrow in the org timezone and the user holds `action.propose`, `action.assign`, `action.start`, `handover.scanOut`, `handover.recordCondition` and `handover.complete`, otherwise **"Schedule delivery"** (`action.propose` DELIVER); on an `active` or `partially_returned` rental, **"Receive return"** (GP-071) when an `out` line is due within 7 days or overdue and the user holds `action.propose`, `action.assign`, `action.start`, `return.scanIn` and `return.recordAccessories`, otherwise **"Schedule pickup"** (`action.propose` COLLECT). The other control of each pair stays as a secondary when the user may use it; on an `active` or `partially_returned` rental that still has `reserved` lines, "Schedule delivery" stays a secondary for those lines. Every `gp.*` string shall name action types as words (Delivery, Pickup, Return, Inspection) and never as the codes `DELIVER`, `COLLECT`, `RETURN`, `INSPECT`; the codes stay in data. Commands and auto-approval reasons are unchanged (GP-049). | ubiquitous | ACT-01, RNT-05 | v1 |
| GP-071 | When a user who holds `action.propose`, `action.assign`, `action.start`, `return.scanIn` and `return.recordAccessories` chooses **"Receive return"** on an `active` or `partially_returned` rental (GP-S05), the web admin shall, for the `out` lines that have no open COLLECT or RETURN, send `action.propose` (RETURN, auto-approved with reason `active_rental`, GP-021, GP-049), `action.assign` to that user with the due time of SA-035, and `action.start`, each with its own `command_id`, with the same failure and no-takeover rules as GP-063, and then open the **counter return** GP-S14 (`/actions/:actionId/return`). GP-S14 shall serve a COLLECT or RETURN in `executing` for users who hold `return.scanIn` and `return.recordAccessories` on that action, and run the same rules and commands as the mobile return (GP-S08): scan, webcam or typed serial with the reason of GP-011 against the action's lines (`continuous`, GP-067; `SERIAL_MISMATCH`, GP-022); one `return.scanIn` per received laptop (custody back to the warehouse, asset `inspection`); accessories received against those issued at dispatch (GP-072), each missing item an `accessory_missing` discrepancy with no charge (GP-023); then the receipt (GP-076) with "{received} of {total} received. {remaining} still out." and **"Inspect now"**, which opens GP-S09 for the first received laptop with the pager of GP-054. A partial return shall complete nothing else and release no deposit (GP-024): lines not received stay `out` and the RETURN stays `executing` until its last line is returned (smart-actions Appendix C). GP-S14 shall be online-only like GP-064 (no queue; offline, actions disabled with "Needs connection" and "Use my phone", GP-065), shall capture no photos in v1, and adds no command. | event | HND-04, HND-06, RNT-05, ACT-01 | v1 |
| GP-072 | The accessory step of a handover (GP-S07, GP-S12) and of a return (GP-S08, GP-S14) shall show each item with a two-option control in **context words**, "Packed" / "Missing" at a handover and "Came back" / "Missing" at a return, with **nothing selected at start** and **no "all present" shortcut**. A laptop's accessories shall be sent by the existing commands (outbound items and waiver, GP-012; `return.recordAccessories`, GP-023) only when every item of that laptop has an answer; the progress "{n} of {total} checked" is announced politely. The server rules of GP-012 and GP-023 are unchanged. | ubiquitous | AST-05, HND-01, HND-04 | v1 |
| GP-073 | Where a handover action has several lines for the same recipient, the acknowledgement step (GP-S07 step 3, GP-S12 step 2) shall let that recipient **confirm once** for all of their lines in this action that are ready to acknowledge. The screen shall list every laptop of the group (business ID and last 4 serial characters) with the accessories issued with it; the recipient types (or draws, and types) their own full name, never pre-filled, and on the typed path ticks the confirmation of GP-047. On confirmation the client shall send **one `handover.acknowledgeOnDevice` per line**, each with its own `command_id`, the same signer name, method, kind and client time. The server shall process each line on its own: each line gets **its own acknowledgement and its own custody movement** (delivering staff → recipient, GP-016, GP-019) with its own server time, its own idempotency (GP-043) and its own result; if one line is rejected, the others still commit and the rejected line shows "Not accepted: {reason}" with "Review" (GP-045). A group shall never span two recipients or two actions; no single record shall stand for several lines; a line whose acknowledgement was rejected is acknowledged again only by a new command. | event | HND-03, CUS-02, §5.1 #3 | v1 |
| GP-074 | Where a recipient is not present, the acknowledgement step (GP-S07, GP-S12) shall offer **"Share link"** and **"Copy link"** for that recipient, with the existing email as the third option ("Email it"). "Share link" shall issue the recipient's `handover_ack` links with `link.issue` (online-only), **one per line** as GP-017 requires (unless already issued), and open the operating system's or browser's share sheet with them in one share text; where the browser has none, it copies them. A line under the buttons shall name the recipient and the expiry ("Works once, until {date}. Share it only with {name}."). The share is **one-way**: Gearlivo sends nothing through another app, reads no replies, shows no conversation, stores no share target and adds no message field. The links keep every rule of GP-017, GP-018 and secure-links (single purpose, single use, scoped to one handover, expiring, revocable, OTP step-up where required). Offline, issuing is disabled with "Needs connection"; a link whose URL the screen still holds can still be shared or copied. A revoked or used link shows its state instead of the buttons. The laptop then shows "Waiting for {name} to confirm" (derived `awaiting acknowledgement`). | event | CUS-04, HND-03, §5.1 #10 | v1 |
| GP-075 | When a user taps "Hand over this laptop" or "Receive this laptop" on the mobile lookup result (CAT-S07), the app shall **carry** that lookup scan into the flow only if it was a camera scan (not a typed lookup) made **in the same app session** by the same signed-in user and is **less than 2 minutes old** at the tap (device monotonic clock). It shall then send `action.start` if the action is not started, and record that laptop as the flow's first scan with `handover.scanOut` or `return.scanIn` (method `scan`, client time = the tap), persisted before feedback (GP-044) and checked locally and on the server (GP-010, GP-022). Otherwise the flow shall open on its scan step with that laptop not scanned and ask for it to be scanned again (or entered with the reason of GP-011). The lookup itself records nothing (CAT-030); the record is made only by the explicit tap. The web does not carry a lookup into GP-S12 or GP-S14. | event | HND-01, AST-04, §5.1 #3 | v1 |
| GP-076 | The last step of a handover (GP-S07, GP-S12) and of a return (GP-S08, GP-S14) shall be a **receipt** that states only server-confirmed facts, per line and, for a handover, per recipient: the laptops, the number of `stored` photos, the acknowledgement method and time (or "Waiting for {name} to confirm"), and a link to the contract (GP-035). On mobile it shall show "{waiting} waiting · {synced} synced · {notAccepted} not accepted" and each laptop's own status, and shall never say "handed over", "with {recipient}" or "received" for a line whose commands are not `synced` (GP-048, CMD-016). A rejected line shows "Not accepted: {reason}" with "Review" (GP-045). A return receipt lists each missing item under "Problems to check" with "No charge is made" (GP-023) and the partial count (GP-024). A receipt shows no plan or upgrade UI (DS-052); after the workspace's first handover it may add "You're set up" with three quiet next-step links. | ubiquitous | HND-03, HND-04, CMD-016 | v1 |
| GP-077 | Where a user may approve a pending deposit adjustment (`deposit.adjust.approve`, not the proposer, or the solo-owner exception of GP-031), the mobile app shall open the **deposit-approval sheet GP-S13** from Today's "Needs your approval" row. The sheet shall show the amount, the deposit held (shown apart), the reason, the linked discrepancy or finding, and the proposer and time, with the primary **"Approve {amount}"**. It sends `deposit.adjust.approve` online-only; offline the action is disabled with "Needs connection" and nothing is queued. The proposer who is not a solo owner sees no approve control and the reason as text; a solo owner's Approve opens `ConfirmDangerous` with the required reason of 10 to 200 characters (GP-055). Separation of duties and concurrency (GP-031, GP-032) are unchanged. In v1 the sheet offers no Reject, because no reject command is registered (GP-OQ-22). | event | FIN-03, ACT-04 | v1 |
| GP-078 | While a DELIVER is `executing` and one of its lines has an accepted scan but **no committed `handover.complete` and no acknowledgement**, a user who holds `handover.scanOut` on that action may **remove that scan** in the web counter handover (GP-S12) with `handover.removeScan` (online-only; payload: action, line, and the id of the scan it removes). Under the line lock, the server shall **insert** a removal record ("Removed from this handover") with actor, server time and the removed scan's id, and append an `action_event` of kind `scan_removed`. It shall **update and delete nothing**, and scan and removal records shall be insert-only like movements (GP-019): the scan record, any accessory and condition records and the evidence of the line stay on record unchanged, and the line's scanned state is derived (scanned only while its latest scan is later than its latest removal, GP-044). The removal moves no custody and changes no asset state, because none moved before `handover.complete` (GP-015). Afterwards the line shows "Waiting", may be scanned again under GP-010, and a `handover.complete` or `handover.acknowledgeOnDevice` for it shall be rejected with `INVALID_TRANSITION` until a new accepted scan exists (an offline command rejected this way keeps its fact as a CMD-022 discrepancy). If the line's `handover.complete` has committed on any client, or the line is acknowledged, then the server shall reject the removal with `INVALID_TRANSITION` and change nothing; the correction then goes through the normal discrepancy and return path (CMD-022, GP-022, GP-023). A scan id that is not a scan of that line on that action shall be rejected with `VALIDATION_FAILED`. A repeat for a scan already removed (same `command_id`, or the same scan id with a new `command_id`, also after the line was scanned again) shall return the original result and add no record. The screen shall offer "Remove" as a quiet inline action on each scanned row that may still be removed, with no confirm dialog; if the recipient has already entered a signature on the screen for a group that contains the line, the screen shall clear it and ask again, because the list they confirm changed; "Remove" is disabled while that line's completion is pending. Mobile v1 does not offer it (GP-OQ-21). | event | HND-01, §5.1 #3, §5.1 #9 | v1 |

### 4.17 Integration additions (2026-12-01)

From [INTEGRATION-QUEUE](../INTEGRATION-QUEUE.md) #103 and #105 and [design README](../../design/README.md) open item 5 (SC-GP-11). Invariant check: no requirement here moves custody or money; `returned_on` is written once with the return movement (§5.1 #3, #8); a removed scan's records stay on record and are not reused as proof (§5.1 #3, #9); the solo-eligible flag is a display hint and the server still decides every approval under lock (§5.1 #5, WSP-055); every read is scoped to one organization.

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| GP-079 | The system shall provide the online read `deposits.pendingAdjustments` for Home X02 and mobile Today's "Needs your approval" (HOM-013, HOM-055, GP-077). It shall return the pending deposit adjustments the viewer may approve under `deposit.adjust.approve` and did not propose, **plus** those the viewer proposed while they are an `owner` and the only active member who can approve them (WSP-053, pending invites not counted; D-1, H-31), as `{adjustment_id, rental_id, since, solo_eligible}`, with `solo_eligible = true` only on the second kind, and the amount only where the viewer holds `finance.read`. It has no side effects and is online-only like the ledger (RF-043). `solo_eligible` is a hint: `deposit.adjust.approve` re-evaluates eligibility inside the decision transaction with the memberships locked (GP-031, WSP-055). (amended 2026-12-01, integration) | ubiquitous | FIN-03, ACT-04, RPT-02 | v1 |
| GP-080 | When a line's scan has been removed (GP-078), the condition records, accessory answers, waiver and evidence captured for that line **before** the removal shall not count toward that line's next `handover.complete` or `handover.acknowledgeOnDevice`: the server shall evaluate `EVIDENCE_MISSING` (GP-013, GP-014) and `ACCESSORY_UNRESOLVED` (GP-012) only against records made after the line's latest accepted scan, and GP-S12 shall show that line's accessory and condition steps as not done after the new scan. The earlier records stay on record unchanged, linked to the removed scan (GP-019, §5.1 #9), and may be shown in the line's history but are never reused as proof. This closes design open item 5 together with GP-078. (amended 2026-12-01, integration) | event | HND-01, HND-02, §5.1 #3 | v1 |
| GP-081 | When `return.scanIn` for a line commits, the system shall store on that line `returned_on`, the calendar date of the return time of GP-022 in the organization timezone, in the same transaction as the custody movement. It shall be set once: a database check shall allow it only to go from empty to a date. Only the returned line gets it (GP-024); a line not returned has none. The billing job reads it as the return date r of RBS-021 (RF-056), and the export column `returned_at` (HOM Appendix B.1) carries the same instant. A wrong return is corrected by a new record, never by changing `returned_on` (GP-OQ-26). For a return scanned offline, the return time shall be the phone's scan time corrected by the measured device-to-server clock offset (the CMD-038 offset), and shall never be later than the server commit time; the server commit time shall be stored beside it on the movement. (amended 2026-12-01, integration; clock decided by the founder 2026-12-01, GP-OQ-25) | event | RNT-05, RNT-13, §5.1 #8 | v1 |
| GP-082 | Where the draft has at least one `monthly` line and the viewer holds `finance.read`, the new rental (GP-S02) shall host the schedule preview RBS-S06 (recurring-billing-and-swaps RBS-036): at `md` and above as a "Billing schedule" section under the sticky `PriceBreakdown`, collapsed by default to one line ("{n} monthly bills, first on {date}"), and below `md` on the wizard's review step. It shall list the periods and post dates from the same `pricing.preview` response as the price (`schedule[]`), be read-only, become stale and update with the preview (GP-040), and add no command and no separate page before Reserve (GP-069). Without `finance.read` it is hidden; with no `monthly` line it is absent. (amended 2026-12-01, integration) | state | RNT-01, RNT-13 | v1 |
| GP-083 | The Rentals list (GP-S01) shall offer a text search that matches, case-insensitively, the prefix of a rental ID (for example `R-10`) and the prefix of the business ID of a unit on any line of the rental (for example `GL-0002`). It shall combine with the status, customer and date-range filters, run on the server with the filter and sort (DS-021), and return only rentals of the signed-in organization (added 2026-12-01, founder decision on SRH-OQ-11: v1 search is the list searches; the global ⌘K palette is v1.x). | ubiquitous | RNT-01, FND-05 | v1 |
| GP-084 | When a recipient presses "Request return" on the device page link (secure-links LNK-041, purpose `recipient_device_page`) and the unit is an active `out` line of a rental of that recipient, the system shall run `return.request` (link-api, no session, `command_id` from the link call) and create one COLLECT or RETURN action in `requested` with origin `link_request` and the typed fields only, and shall post nothing to custody, money or asset state. It shall reject with `LINK_INVALID` for an inactive link and with `DUPLICATE_OPEN_ACTION` while a COLLECT or RETURN is already open for that line. Staff approve or decline through the normal smart-actions flow; the system shall write an `action.state_changed` record only. Ownership: queue #51, LNK-OQ-09 (founder, 2026-12-01). (added 2026-12-01, integration; founder-accepted) | event | RNT-05, §5.1 #10 | v1.x |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md). The **Path** column uses its terms.

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `rental.createDraft` | online-only | `rental.createDraft` | Draft + preview | `VALIDATION_FAILED` | GP-001..003, GP-038, GP-069 |
| `rental.reserve` | online-only | `rental.reserve` | Reservations held, rental `reserved`, terms version pinned; billing schedule of each monthly line generated, rent already owed posted (GP-061; Wave 7) | `RESERVATION_CONFLICT`, `PRICE_CHANGED`, `INVALID_TRANSITION`, `VALIDATION_FAILED` | GP-004..006, GP-036, GP-041, GP-042, GP-056, GP-061, GP-069 |
| `rental.cancel` | online-only | `rental.cancel` | Rental `cancelled`, reservations released. Posted rent (only after the start date) is reversed by rental-finance; unposted billing periods superseded | `INVALID_TRANSITION`, `CHARGE_ALREADY_INVOICED` (Wave 7, RF-058) | GP-007, GP-061 |
| `contract.render` | online-only | `contract.render` | Immutable PDF revision stored on the rental | `INVALID_TRANSITION` (rental still `draft`), `TERMS_TEMPLATE_MISSING`, `FORBIDDEN` | GP-035..037 |
| `action.propose` (DELIVER/COLLECT/RETURN) | online-only | `action.propose` | Action `approved` (approver `system`) | `INVALID_TRANSITION` | GP-009, GP-021, GP-049, GP-070, GP-071 |
| `action.assign` | online-only | `action.assign` | Action `assigned` | `FORBIDDEN` | GP-009, GP-021, GP-071 |
| `action.start` | offline-capable | `action.start` | Action `executing` (all action types) | `INVALID_TRANSITION` | GP-009, GP-071, GP-075 |
| `handover.scanOut` | offline-capable | `handover.scanOut` | Line item scanned | `SERIAL_MISMATCH` | GP-010, GP-011, GP-044, GP-046, GP-075 |
| `handover.removeScan` *(proposed, 2026-10-30)* | online-only | `handover.scanOut` | Insert-only removal record and `scan_removed` event; the line is "Waiting" again. No custody movement, no asset change, nothing updated or deleted | `INVALID_TRANSITION` (line completed or acknowledged, action not `executing`), `VALIDATION_FAILED` (scan not of this line), `FORBIDDEN` | GP-078, GP-044 |
| `handover.recordCondition` | offline-capable | `handover.recordCondition` | Checklist + evidence refs | `VALIDATION_FAILED` | GP-013 |
| `handover.recordAccessories` *(proposed, S2-T7, 2026-12-18)* | offline-capable | `handover.recordCondition` | One answer (`packed` or `missing`) per required accessory of one scanned line, insert-only (GP-012, GP-072) | `VALIDATION_FAILED`, `INVALID_TRANSITION` | GP-012, GP-072, GP-080 |
| `handover.waive` *(proposed, S2-T7, 2026-12-18)* | online-only | `accessory.waiveAtDispatch` | Waiver of one required accessory with a reason of 10 to 200 characters; owner and operations only (GP-OQ-10) | `FORBIDDEN`, `VALIDATION_FAILED`, `INVALID_TRANSITION` | GP-012, GP-OQ-10 |
| `handover.complete` (one per line) | offline-capable | `handover.complete` | Custody → delivering staff, asset `out` | `EVIDENCE_MISSING`, `ACCESSORY_UNRESOLVED`, `STALE_STATE`, `INVALID_TRANSITION` (also: the line's scan was removed, GP-078) | GP-012..015, GP-043, GP-045, GP-048, GP-078 |
| `handover.acknowledgeOnDevice` *(proposed)* | offline-capable | `handover.complete` | Custody → recipient, method `signature`, signer name; one command and one movement per line, also when one recipient confirms several lines (GP-073) | `STALE_STATE`, `INVALID_TRANSITION`, `VALIDATION_FAILED` | GP-016, GP-047, GP-048, GP-073 |
| `handover.acknowledge` | link-api (purpose `handover_ack`) | link token scope | Custody → recipient, method `link_ack` | `LINK_INVALID`, `VALIDATION_FAILED` | GP-016..018, GP-052 |
| `link.issue` / `link.revoke` | online-only | `link.issue` / `link.revoke` | Token created / revoked; one `handover_ack` link per line, also when shared through the share sheet (GP-074) | `FORBIDDEN` | GP-017, GP-018, GP-074 |
| `return.scanIn` | offline-capable | `return.scanIn` | Custody → warehouse, asset `inspection` | `SERIAL_MISMATCH`, `INVALID_TRANSITION` | GP-022, GP-024, GP-071, GP-075 |
| `return.recordAccessories` | offline-capable | `return.recordAccessories` | Discrepancies created | `VALIDATION_FAILED` | GP-023, GP-071, GP-072 |
| `inspection.record` | offline-capable | `inspection.record` | Inspection, checks and findings; the unit stays in `inspection` (S2-T8 review, 2026-12-18) | `VALIDATION_FAILED`, `INVALID_TRANSITION` (unit not in `inspection`) | GP-026, GP-028 |
| `inspection.markReady` | online-only | `inspection.markReady` (owner, operations; technician only on a unit whose latest INSPECT is assigned to them) | Asset `available` and a `marked_ready` asset event; input `{ asset_id }`. A refusal lists the blockers in `extensions.blockers` (`not_passed`, `undecided_finding`, `open_discrepancy`, `open_service_action`) | `INVALID_TRANSITION`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_FAILED` | GP-027, GP-054, GP-059 |
| `deposit.record` | online-only | `deposit.record` | `deposit_held` entry | `VALIDATION_FAILED` | GP-029 |
| `deposit.release` | online-only | `deposit.release` | `deposit_released` entry; no amount means the whole remaining balance of the line | `INVALID_TRANSITION`, `VALIDATION_FAILED`, `DEPOSIT_ALREADY_RELEASED` (2026-12-18, S2-T9) | GP-030, GP-032 |
| `deposit.adjust.reject` *(A2, GP-OQ-22, S2-T9, 2026-12-18)* | online-only | `deposit.adjust.reject` (owner; operations only for their own proposal) | Appends a rejection record with a typed reason code (`wrong_amount`, `not_justified`, `duplicate`, `withdrawn`); never touches the ledger | `FORBIDDEN`, `STALE_STATE`, `VALIDATION_FAILED` | GP-OQ-22, GP-031 |
| `deposit.adjust.propose` / `.approve` (`.approve` takes optional `soloApproval`, Wave 7) | online-only | `deposit.adjust.propose` / `.approve` (not proposer, or solo-owner exception WSP-053) | Pending → `deposit_adjusted`; a solo approval is flagged `self_approved` | `APPROVAL_REQUIRED`, `FORBIDDEN` (detail `solo_eligible`), `VALIDATION_FAILED` (solo reason) | GP-031, GP-032, GP-055, GP-077 |

Notes:
- `rental.confirm` does **not** exist in any registry or spec (checked 2026-10-27). `rental.reserve` is the only draft → reserved transition (GP-042).
- On the server, `handover.*`, `return.*` and `inspection.record` require their Smart Action to be `executing` and call the completion rule of [smart-actions](../smart-actions/spec.md) (SA-013, SA-040).
- Reads used by the screens (`useRentals`, `useRental`, `useDueLines`, `useEligibleUnits`, `useHandoverLines`, `useInspection`, `useDeposit`) come from the local replica. `pricing.preview` is an online read owned by rental-finance. `deposits.pendingAdjustments` (GP-079, 2026-12-01) is an online read with no side effects.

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
| 2026-10-30 (design), CMD §5.1 | **Required addition: `handover.removeScan`**, path `online-only`, owner rental-golden-path, IP-gated no, `plan_gate` none, gate class `custody`. Note: "Removes a wrongly accepted scan from an open handover by appending a removal record; never deletes or updates; refused with `INVALID_TRANSITION` once the line's `handover.complete` has committed or the line is acknowledged (GP-078)". Online-only because the server must decide against the line's current state (a phone may complete the same line, GP-065). |
| 2026-10-30, CMD §5.2 errors | **None new.** `handover.removeScan` uses `INVALID_TRANSITION`, `FORBIDDEN` and `VALIDATION_FAILED` as registered. |
| 2026-10-30, permission keys | **None new.** Appendix A.3: add the row `handover.removeScan` → "uses `handover.scanOut`". |
| 2026-10-30, `_vocabulary.md` | Add `scan_removed` to `action_event.kind` (owner rental-golden-path): the removal record of GP-078, shown on the action timeline as "Removed from this handover". No other enum value; the manual-scan reason list stays `label unreadable` (GP-011, GP-OQ-24). |
| 2026-12-01 (integration), CMD §5.1 reads | Add the online read `deposits.pendingAdjustments` (permission `deposit.adjust.approve`, viewer-filtered, returns `solo_eligible`; GP-079). No new command, error code or permission key. GP-080 changes no command contract (it narrows which records `handover.complete` counts); GP-081 adds the line column `returned_on` (set once) |
| 2026-12-18 (S2-T7), CMD §5.1 | `handover.recordAccessories` (offline-capable, key `handover.recordCondition`) and `handover.waive` (online-only, key `accessory.waiveAtDispatch`): the accessory step and waiver of GP-012 had no named command. `handover.scanOut`, `handover.removeScan`, `handover.acknowledgeOnDevice` and link-api `handover.acknowledge` are registered as named above. No new permission key. §5.2 codes `SERIAL_MISMATCH` and `ACCESSORY_UNRESOLVED` are registered in code (rows already in commands-and-sync §5.2). Choices: one acknowledgement command per line (GP-073); the custody movement is one hop, stock location to recipient, because `handover.complete` (the staff hop of GP-015) is not built; the `custody_fact_rejected` discrepancy of GP-043 waits for the discrepancy table (S2-T8). |
| 2026-12-18 (S2-T9), CMD §5.1 / §5.2 / Appendix A.5 | `deposit.adjust.reject` (amendment A2, GP-OQ-22) is registered, with permission key `deposit.adjust.reject` (owner yes, operations scoped: own proposal, warehouse and technician no). §5.2 gains `409 DEPOSIT_ALREADY_RELEASED` (`gp.error.depositReleased`) for a repeated release of a paid-out line. The online read `deposits.pendingAdjustments` is `GET /v1/deposits/pending-adjustments`. Choices: the spec names the commands `deposit.record` and `deposit.release` and the ledger types `deposit_held` and `deposit_released` (not collect/refund); a pending deduction holds back its amount from release and from a second proposal; a discrepancy or finding id is verified only once `rental.discrepancy` exists (S2-T8), until then the proposal records `discrepancy_ref_unverified`; the open-discrepancy check of GP-030 waits for S2-T8 too. |
| 2026-12-18 (S2-T8), CMD §5.1 | `return.scanIn`, `return.recordAccessories` (offline-capable) and `inspection.record` (offline-capable) are registered as named in §5; the due list is the staff read `GET /v1/rentals/due` (key `rental.read`, no money columns without `finance.read`, GP-020, GP-051). No new permission key, error code or role right. Choices: (1) `return.scanIn` records one hop, recipient to the stock location (CAT-018: out to inspection), sets `rental_line.returned_at` and `returned_on` once (migration 0630 trigger), and completes the COLLECT or RETURN with `returned` when no line of it is still out (B21); the return time is the device time given as `occurred_at`, already offset-corrected, capped at the server commit time, which is kept as `return_scan.committed_at` (GP-OQ-25). (2) `return.recordAccessories` is accepted while the action is `executing` or `completed`, because the last scan completes the RETURN before the accessory step of that laptop (GP-S08 order); it writes one `accessory_missing` discrepancy per missing item and nothing else (GP-023). (3) `inspection.record` takes the closed checklist (`powers_on`, `display`, `keyboard_trackpad`, `ports`, `battery`, `body`), a grade A to D, typed findings (`screen_damage`, `keyboard_trackpad_fault`, `port_damage`, `battery_fault`, `body_damage`, `wont_power_on`, `liquid_damage`, each on a failed check) and the outcome `ready` or `needs_repair`; `ready` needs every check passed and no finding. It moves the unit by CAT-018 (`inspection` to `available`, or to `repair`) and completes the INSPECT, so the separate `inspection.markReady` and its blockers (GP-027, GP-054, GP-059) are not built in S2-T8 and still apply to a later command. (4) Discrepancy types are the four of `_vocabulary` (`accessory_missing`, `custody_fact_rejected`, `wrong_unit_returned`, `serial_mismatch_override`); open or resolved is derived from a later append-only resolution record. Late returns are never stored (GP-OQ-04, RF-013). §5.2: no new codes. |
| 2026-12-18 (S2-T8 review), CMD §5.1 / data | `inspection.markReady` (online-only, key `inspection.markReady`, already in Appendix A.3) is built; `inspection.record` no longer changes the asset state (GP-027 gives that move to `markReady` alone, CAT-018). New table `rental.discrepancy_resolution` (one insert-only row per resolved discrepancy, resolution from `_vocabulary` §9) makes a discrepancy open until it has a row; no command writes it yet (GP-OQ-33). `return.scanIn` accepts only a unit that is `out` (a lost unit comes back through `asset.markFound`, CAT-024). `deposit.release` is refused with `INVALID_TRANSITION` while the line has an open discrepancy (GP-030; no dedicated code). No new permission key or error code. |
| 2026-10-30, everything else | GP-S13 uses `deposit.adjust.approve`; GP-S14 and "Receive return" use `action.propose`, `action.assign`, `action.start`, `return.scanIn`, `return.recordAccessories`; the share link uses `link.issue`; grouped confirmation uses one `handover.acknowledgeOnDevice` per line; scan carry uses `handover.scanOut` / `return.scanIn`. All as registered. |

### 5.y Design-system requests

- `ScanSheet` handover and return modes: an expected-units list with per-unit progress ("14 of 20"), a wrong-unit state with Re-scan, duplicate-scan feedback and a batch-resume state. The existing lookup mode (CAT-028) records nothing. These modes record a movement through the command. If the DS prefers one composite with a `purpose` prop, this is the purpose set: `lookup`, `handover`, `return`.
- `AssetCard` variant `selectable` with `ineligibleReason` slot: for the unit picker (GP-039). The reason is text, not a tooltip.
- `WizardSteps` (was requested here as `StepHeader`; renamed 2026-10-30, DSC-26, no new composite): "Step n of N: name" with `aria-current="step"` (web) and an accessibility announcement (mobile), used by the narrow-screen wizard and the stepper (GP-053). Built from existing primitives.
- `AccessoryChecklist` waiver variant: a missing required item shows `DisabledReason` "Needs operations to waive" for warehouse, or a reason field for operations.

- `ScanField` `continuous` variant with a results list on the web (USB keyboard-wedge scanner, webcam, typed serial) and the default-`continuous` setting for handover (GP-067).
- A QR display on the web: a `Dialog` with an image generated in the browser from the link and a read-only copy field. No new composite; if the design system prefers, a `QrCode` primitive in Appendix D.
- `EvidenceCapture` web mode (webcam photo, file picker, photos only) and the preflight slot (EVD-030, EVD-031).
- 2026-10-30 (design): `SignaturePad.Units` slot listing every laptop one recipient confirms (GP-073), with the typed-path "I confirm this is my signature" checkbox kept on every platform (GP-047); `AccessoryChecklist` variants `handover` ("Packed / Missing") and `return` ("Came back / Missing"), nothing pre-selected, no "all present" (GP-072); `ScanField` row action "Remove" (quiet, no confirm) for a committed web scan that GP-078 allows; the share-link pattern (components §16) for GP-074; `ConflictAlternatives` inline under the line, up to 3 options (GP-041).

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
| 17 | 2026-10-30: register `handover.removeScan` (online-only, custody, permission `handover.scanOut`) as in §5.x | commands-and-sync |
| 18 | 2026-10-30: add `scan_removed` to `action_event.kind` | integrator (`_vocabulary.md`) |
| 19 | 2026-10-30: add the web route `/actions/:actionId/return` for GP-S14 (guard `action.read` and `return.scanIn`, 403 variant of SHL-S09, breadcrumb Home > Actions > {action} > Receive return), the twin of SHL-056 | app-shell |
| 20 | 2026-10-30: add GP-S14 (counter return, including its receipt step) to the plan-surface denylist, and state that the GP-S12 receipt step is on it (DS-052, DSC-33) | design-system |
| 21 | 2026-10-30: on web, SA-S02's "Open step" for an `executing` COLLECT or RETURN should open GP-S14 (as ask #13 for DELIVER) | smart-actions |
| 22 | 2026-10-30: confirm that the mobile lookup result (CAT-C1) passes the decode time, the method (camera or typed) and the session to the flow, so GP-075 can decide whether to carry the scan; lookup itself still records nothing (CAT-030) | asset-catalog |
| 23 | 2026-10-30: Today's "Needs your approval" row for a deposit adjustment opens GP-S13 (GP-077, HOM-C4) | home-and-reports |
| 24 | 2026-10-30: GP-074 shares **one `handover_ack` link per line** in one share text. A single link covering all of one recipient's laptops would change GP-017 and LNK-008 and is not proposed (GP-OQ-12) | secure-links |
| 25 | 2026-12-01: register the read `deposits.pendingAdjustments` (GP-079) | commands-and-sync |
| 26 | 2026-12-01: `returned_on` (GP-081) is the r of RBS-021; RBS-S06 is hosted in GP-S02 as GP-082 describes (one-page layout: under the price summary; narrow wizard: review step). Reword RBS-036 "in the new-rental review step" to "in the new-rental price summary (GP-082)" | recurring-billing-and-swaps |

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. **No unmapped custom UI.**

**Where the screens live.**
- **Web sidebar → Rentals** (`rental.read`): list, new rental (one page at `md`+, wizard below), detail, due list, deposit panel. Owner and operations have full access. Warehouse sees the list and detail read-only (no money).
- **Web → Actions**: the counter handover GP-S12 (`/actions/:actionId/handover`) and, 2026-10-30, the counter return GP-S14 (`/actions/:actionId/return`), both opened from the rental detail ("Hand over", "Receive return").
- **Mobile (v1, 2026-10-30, design) → Today and Due tabs**: Today's Next job card, job list and the scan result open the handover stepper, the return and the inspection directly (SA-C3, CAT-C1); "Needs your approval" opens GP-S13 for a deposit deduction. The **Due** tab is GP-S06, read-only (hidden for technician). The mobile Rentals list and detail (GP-S01, GP-S05) are v1.x, read-only (GP-038). No role sees a create or reserve entry (H-10).
- **External link**: `/l/:token` with purpose `handover_ack` (app-shell SHL-S05 shell).

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| GP-S01 | Rental list | W; M read-only (v1.x) | `/rentals`; mobile Rentals tab (v1.x) | owner, operations, warehouse (read-only) | New rental (W only) | Sidebar, Home exception rows | GP-008, GP-038, GP-083 |
| GP-S02 | New rental (one page at `md`+; wizard below `md`) | W | `/rentals/new` | owner, operations | "Reserve for {total}"; in the narrow wizard Next, then "Reserve for {total}" on the review step | S01 "New rental"; customer detail; onboarding checklist | GP-001..005, GP-040..042, GP-053, GP-066, GP-069 |
| GP-S03 | Unit picker ("Change laptops" side sheet) | W | Side sheet over S02 (`/rentals/new?sheet=laptops`); step 4 of the narrow wizard | owner, operations | Done (keeps the choice) | S02 Laptops section "Change laptops" | GP-006, GP-025, GP-039, GP-069 |
| GP-S04 | Conflict state (a state of S02) | W | Same URL as S02, after `RESERVATION_CONFLICT` | owner, operations | "Reserve for {total}" once every conflicting line is resolved | S02 "Reserve" | GP-004, GP-005, GP-041 |
| GP-S05 | Rental detail | W; M read-only (v1.x) | `/rentals/:rentalId`; mobile Rentals tab → row (v1.x) | owner, operations, warehouse (read-only, no money) | One of "Hand over", "Schedule delivery", "Receive return", "Schedule pickup" (GP-070) | S01, S06, S11, Home, notices | GP-007, GP-008, GP-035..037, GP-038, GP-048, GP-063, GP-070, GP-071 |
| GP-S06 | Due and overdue list | W; M read-only as the **Due** tab (v1) | `/rentals/due`; mobile Due tab | owner, operations, warehouse (read-only) | Schedule pickup (W) | Sidebar, Home count tiles, S05 | GP-020, GP-021, GP-038, GP-050, GP-051 |
| GP-S07 | Handover stepper (4 steps) | M | Today → Next job or job row → "Start"; scan result "Hand over this laptop" | owner, operations, warehouse (assigned) | Next; on step 3 "I received these {n} laptops"; on the receipt "Back to Today" | Today, scan result (CAT-S07) | GP-009..016, GP-043..049, GP-053, GP-067, GP-068, GP-072..076 |
| GP-S08 | Return (3 steps) | M | Today → job → "Start"; scan result "Receive this laptop" | owner, operations, warehouse (assigned) | Next; on the receipt "Back to Today" | Today, scan result (CAT-S07) | GP-021..024, GP-067, GP-068, GP-072, GP-075, GP-076 |
| GP-S09 | Inspection | M, W | M: Today → INSPECT job (short wizard). W: `/assets/:assetId/inspection` (pager after a return) | owner, operations, technician (assigned) | M: "Save inspection", then "Mark ready to rent". W: Mark ready | Today, asset detail, GP-S14 "Inspect now" | GP-025..028, GP-054 |
| GP-S10 | Acknowledgement link page | L | `/l/:token` (purpose `handover_ack`) | recipient | I received this | Link sent by email, shared through the share sheet or copied (GP-074) | GP-016..018, GP-052, GP-074 |
| GP-S11 | Deposit panel | W | Section of S05; `/rentals/:rentalId/deposit` | owner (full), operations (rental-level, cannot approve) | Record deposit / Release | S05 | GP-029..033, GP-055 |
| GP-S12 | Counter handover (web) | W | `/actions/:actionId/handover` (opened from S05 "Hand over", SA-S02 "Open step" on web, the Actions table) | owner, operations, warehouse (assigned action) | Next; on step 2 "Complete {n} handovers"; on the receipt "Back to {rental}" | S05, SA-S02, Home queue | GP-009..016, GP-043..049, GP-053, GP-062..065, GP-067, GP-068, GP-072..074, GP-076, GP-078 |
| GP-S13 | Approve deposit deduction (mobile sheet) | M | Today → "Needs your approval" row → sheet | owner (not the proposer, or the solo-owner exception) | "Approve {amount}" | Today "Needs your approval" | GP-031, GP-055, GP-077 |
| GP-S14 | Counter return (web) | W | `/actions/:actionId/return` (opened from S05 "Receive return", SA-S02 "Open step" on web) | owner, operations, warehouse (assigned action) | "Receive {n} laptops"; on the receipt "Inspect now" | S05, SA-S02 | GP-021..024, GP-067, GP-071, GP-072, GP-076 |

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
- **Layout:** web `DataTable` (server-side sort, filter by status, customer, date range, and a search box for rental ID or unit business ID, GP-083). Mobile `RecordList`, one card per rental.
- **Actions:** primary "New rental" (W, `rental.createDraft`). Row opens S05. Mobile has no create control. While the organization has no rental, a secondary link "Quick start" opens the first-rental quick start (ONB-S10, ONB-OQ-15). (amended 2026-10-29, Wave 7)
- **Data:** `useRentals({status, customerId, q, page})`; `q` is the GP-083 business-ID search. (amended 2026-12-01, founder-accepted)

#### GP-S02 New rental (with S03 and S04)

- **Purpose:** what's next (reserve real stock without double-booking).
- **Layout at `md` and above (2026-10-30, design, GP-069):** one page, form left and a sticky price column right. Sections:
  1. **Customer**: search or pick; link to create a customer (customers spec).
  2. **Who receives**: one recipient of this customer for every laptop by default; "Different people receive different laptops" opens a small per-laptop assignment table.
  3. **Dates and rate basis**: start and end date (org timezone, `DateRangeField`) and rate basis (`daily`, `weekly`, `monthly`).
  4. **Laptops**: model and count; the lowest-numbered eligible units are pre-picked and listed, with "Change laptops" (S03 side sheet).
  - **Price column**: `PriceBreakdown` with per-line rationale, the total with "excl. GST" beside it, the expected deposit shown apart, and the terms version that will apply. The primary is "Reserve for {total}".
- **Narrow fallback below `md`:** the five-step wizard (Customer, Recipients, Dates and rate, Units, Review) with `WizardSteps` `compact`; the review step shows each section with a "Change" link and the same "Reserve for {total}".
- **Quick mode (Wave 7, GP-066):** when opened from ONB-S10, the page is prefilled by onboarding; every rule below still applies.
- **Rules:** Nothing is held until Reserve (GP-003). Any change re-runs the preview (`pricing.preview`); while it runs the figures are marked out of date and the primary reads "Updating price…" and is disabled (GP-040). Reserve sends `rental.createDraft` and then `rental.reserve` with the shown preview's `preview_hash`, as GP-066 (GP-056). No separate review page at `md`+ (GP-069).
- **Actions:** primary "Reserve for {total}". Secondary Cancel (leaves the page, with `ConfirmDangerous` "Leave without reserving? Nothing is held." if data was entered); in the narrow wizard also Back and Next.
- **Data:** `useCustomers`, `useRecipients(customerId)`, `useEligibleUnits`, `pricing.preview`. Commands: `rental.createDraft`, `rental.reserve`.

```
Web S02 · one page (xl), conflict state shown (S04)
┌ Rentals / New rental ─────────────────────────────────────────────────────────────────────────┐
│ New rental                                                                                     │
│ ┌ Form ──────────────────────────────────────────────────┐ ┌ Price ──────────────────────────┐ │
│ │ 1 Customer   [ Northwind Tech                    ▾ ]   │ │ 3 × Dell Latitude 5440           │ │
│ │ 2 Who receives (•) Riya Sharma                         │ │ ₹1,500 a month × 3 × 3 ₹13,500.00│ │
│ │                ( ) Different people receive laptops    │ │ excl. GST                        │ │
│ │ 3 Dates [ 1 Nov 2026 ] to [ 31 Jan 2027 ] [Monthly ▾]  │ │ Deposit (held apart) ₹15,000.00  │ │
│ │ 4 Laptops [ Dell Latitude 5440 ▾ ] × [ 3 ]             │ │ Terms version 3 will apply       │ │
│ │ ✓ GL-000231  Grade A · Shelf B2                        │ │ ⚠ Price out of date: one laptop  │ │
│ │ ✓ GL-000232  Grade A · Shelf B2                        │ │   changed. Choose a replacement. │ │
│ │ ✗ GL-000233  Taken: reserved by R-1051 a moment ago    │ └──────────────────────────────────┘ │
│ │              (15 Feb – 30 Mar). Nothing was reserved.  │                                      │
│ │   Use instead: GL-000244 Grade A [ Use this one ]      │                                      │
│ │                GL-000250 Grade B [ Use this one ]      │                                      │
│ │   [ Change laptops ]                                   │                                      │
│ └────────────────────────────────────────────────────────┘                                      │
│ ⓘ Choose a replacement for GL-000233 to continue.                                              │
│ [ Cancel ]                                                         [ ■ Reserve for ₹13,500 ]   │
└────────────────────────────────────────────────────────────────────────────────────────────────┘
```

#### GP-S03 Unit picker

- **Purpose:** what we own (which units are really free for these dates).
- **Placement (2026-10-30, design):** a "Change laptops" side sheet over S02 at `md`+ (step 4 of the narrow wizard). It opens with the pre-picked units selected; "Done" keeps the choice and re-runs the preview (GP-040).
- **Content priority:**
  1. Model selector and "Selected x of N"
  2. Eligible units (checkbox, business ID, grade, location)
  3. Ineligible units, disabled, each with its reason as text (GP-039)
- **Layout:** list of `AssetCard` (selectable variant), eligible first, ineligible below under "Not available for these dates". Filter by grade and location.
- **Data:** `useEligibleUnits({modelId, from, to})` from the replica; the server re-checks on reserve (GP-005, GP-006).

#### GP-S04 Conflict state

- **Purpose:** what's next after a lost race.
- **Placement (2026-10-30, design, GP-041):** a state of S02, not a page; drawn in the S02 wireframe.
- **Content priority:**
  1. Alert: "Couldn't reserve. No units were reserved."
  2. Each conflicting line, inline, with its reason (rental ID, dates); focus moves to the first one (`role="alert"`)
  3. `ConflictAlternatives` under the line: up to 3 units of the same model for the same dates, each "Use this one"
  4. No alternative: "No other {model} is free for these dates." with the nearest free dates as a suggestion and "Change model"
  5. The price card marked out of date until every conflicting line is resolved
- **Actions:** primary "Reserve for {total}" once resolved (new `command_id`). Alternatives replace only the conflicting line (GP-041).
- **Data:** the `RESERVATION_CONFLICT` problem body (lines, alternatives); nearest free dates from the local replica.

#### GP-S05 Rental detail

- **Purpose:** who has it, what's next, what changed.
- **Content priority:**
  1. `RecordHeader`: ID, customer, dates, rate basis, `StatusChip`
  2. Contract line: "Contract: terms version N, accepted by X on D" or "Not accepted yet", and the PDF button
  3. Lines `DataTable`: unit, recipient, `rental_line.status`, custody, `asset.state` (with derived "awaiting acknowledgement" and "overdue" labels)
  4. Next valid actions (Hand over or Schedule delivery; Receive return or Schedule pickup; Cancel), in words (GP-070)
  5. Queued markers (CMD-016)
  6. Deposit summary (S11), hidden for warehouse
  7. Links panel (secure-links LNK-S05)
  8. History `ActionTimeline` (typed events only)
- **Actions (amended 2026-10-30, design, GP-070):** one primary chosen by GP-070: on a `reserved` rental "Hand over" (starts today or tomorrow, user can hand over; GP-063) or "Schedule delivery"; on an `active`/`partially_returned` rental "Receive return" (a line due within 7 days or overdue; GP-071) or "Schedule pickup". The other of each pair is secondary. Also secondary: Contract PDF, Cancel rental (`ConfirmDangerous`; disabled with reason once any line is dispatched). Dangerous: Cancel rental.
- **Data:** `useRental(id)`, `useRentalHistory(id)`, `useLinks({rentalId})`. Commands: `action.propose`, `action.assign`, `action.start` (Hand over, Receive return), `rental.cancel`, `contract.render`.

```
Web S05 (xl)
┌ Rentals / R-1042 ─────────────────────────────────────────────────────────┐
│ R-1042 · Northwind Tech                       [Active] [ Contract PDF ]    │
│ 1 Nov – 31 Jan · monthly · 4 units · Contract: terms v3, accepted by       │
│ Riya Sharma, 2 Nov 11:42                                                   │
│ ┌ Units ─────────────────────────────────────────┐ ┌ Next ───────────────┐ │
│ │ Unit       Recipient     Line       Custody    │ │ [■ Schedule pickup ]│ │
│ │ GL-000123  Riya Sharma   ● Out      Awaiting   │ │ [Schedule delivery ]│ │
│ │                                     acknowl.   │ │ [Cancel rental    ] │ │
│ │ GL-000124  Kabir Mehta   ● Out      With       │ │   disabled: a unit  │ │
│ │                                     recipient  │ │   was dispatched    │ │
│ │ GL-000126  not set       ○ Reserved Available  │ ├ Deposit ────────────┤ │
│ │            Saved on this phone (handover)      │ │ Held      ₹10,000   │ │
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
- **Actions:** primary per row "Schedule pickup" (W, `action.propose` COLLECT; GP-020, GP-070). Secondary "Extend" (GP-050, only where the extensions route exists). Rows are derived (GP-051); no snooze, assign or comment. On mobile (v1) this list is the read-only **Due** tab, with no row actions (GP-038).
- **Data:** `useDueLines({withinDays: 7})`.

#### GP-S07 Handover stepper

- **Purpose:** who has it (move custody, with proof).
- **Steps (amended 2026-10-30, design, GP-C1; one DELIVER action, many units; four steps, same commands and order of facts):**
  1. **Scan**: the preflight is one line at the top, before the first scan (GP-068, EVD-030). The scan opens in the `continuous` variant by default (GP-067); each result shows the last 4 serial characters in large mono, the model and the count ("3 of 4"). A list shows each unit as Waiting or Scanned, waiting first. Wrong unit → `SERIAL_MISMATCH` with text, haptic and sound (GP-046) and the sheet stays open. Manual entry ("Type serial instead") offers only the expected units, and the confirm control is the one-tap reason "Label can't be scanned · use {unit}" (GP-011). From a scan result, the carried scan of GP-075 is already in the list.
  2. **Check each laptop** (per laptop, three short screens): accessories with "Packed / Missing", nothing pre-selected (GP-072; a missing required item blocks that laptop until operations waives it, GP-012); the guided photo session (EVD-032); the condition grade in words. The org's condition checklist (GP-013) is the grade plus the guided photos.
  3. **Customer confirms** (once per recipient, GP-073): "Hand the phone to {name}." Lists every laptop of that recipient (last 4 serial characters) and the accessories; the recipient types their full name (never pre-filled) and ticks "I confirm this is my signature" (GP-047), or draws; the button names what is confirmed ("I received these {n} laptops"). "Customer not here?" offers "Share link" / "Copy link" (GP-074).
  4. **Receipt** (GP-076): "◷ {waiting} waiting · ✓✓ {synced} synced · ⚠ {notAccepted} not accepted" and each laptop's own status. A failed line shows "Not accepted: {reason}" and "Review" (GP-045).
- **Resume:** reopening after an app kill returns to the same step with all scans restored (GP-044); Today shows "Continue: Delivery {rental} · Laptop {n} of {total}".
- **Queued:** while offline, steps 1 to 3 save locally and each unit shows "Saved on this phone" (GP-048). It is never shown as handed over until `synced`.
- **Actions:** primary one per step ("Next: check {n} laptops", "Next: laptop {n} of {total}", "I received these {n} laptops", "Back to Today"). Secondary "Type serial instead", "Share link", "Copy link", "Job details" (SA-S02). No dangerous action; leaving the flow keeps progress.
- **Data:** `useHandoverLines(actionId)`, `useAssetBySerial` (local). Commands: `action.start`, `handover.scanOut`, `handover.recordCondition`, `evidence.capture`, `handover.complete` (per line), `handover.acknowledgeOnDevice` (per line), `link.issue`.

```
Mobile S07 step 1 (scan)                    Mobile S07 step 3 (customer confirms)
┌────────────────────────────────┐          ┌────────────────────────────────┐
│ ← Delivery R-1042  ◷ 2 waiting │          │ ← Delivery R-1042            ? │
│ Step 1 of 4: Scan laptops      │          │ Step 3 of 4: Customer confirms │
│ ⏱ 4 photos each · about 1 min  │          │ Hand the phone to Riya Sharma. │
│   each · storage OK            │          │ I received these 2 laptops:    │
│ ┌ camera ───────────────────┐  │          │ …3192 · …0871                  │
│ │      [  scanning…  ]      │  │          │ with: ✓ Charger 65W ✓ Bag      │
│ └───────────────────────────┘  │          │ Your full name                 │
│ ✓ …3192 · Latitude 5440 · 3/4  │          │ [                          ]   │
│ ✗ Wrong laptop. GL-000140 is   │          │ [ ] I confirm this is my       │
│   not on this delivery. Scan   │          │     signature                  │
│   GL-000126.                   │          │ [ Draw signature instead ]     │
│ ○ GL-000126  Waiting           │          │ Customer not here?             │
│ ✓ GL-000123  Scanned           │          │ [ Share link ] [ Copy link ]   │
│ ✓ GL-000124  Scanned           │          │ Works once, until 6 Nov. Share │
│ ✓ GL-000125  Scanned           │          │ it only with Riya.             │
│ [ Type serial instead ]        │          ├────────────────────────────────┤
├────────────────────────────────┤          │ [ I received these 2 laptops ] │
│ [  Next: check 4 laptops   › ] │          └────────────────────────────────┘
└────────────────────────────────┘
```

#### GP-S08 Return

- **Purpose:** what to collect; who has it (custody back to stock).
- **Steps (amended 2026-10-30, design, GP-C8):** 1. **Scan in**, `continuous` by default (GP-067), preflight as one line (GP-068); wrong unit → `SERIAL_MISMATCH`; already returned → "{unit} is already back". 2. **Check each laptop**: accessories received against what was issued, "Came back / Missing", nothing pre-selected (GP-072); each missing item becomes an `accessory_missing` discrepancy (no charge, GP-023); then the guided return photos per the organization's policy (EVD-001, EVD-032). 3. **Receipt** (GP-076): each laptop's status, "Problems to check" with "No charge is made", the partial count.
- **Partial returns:** the receipt shows "{returned} of {total} laptops back · {remaining} still out." Other lines stay untouched (GP-024).
- **Offline:** every step works and queues; the receipt says "Problems to check (sent with the return)" and the laptop shows "With customer · Saved on this phone" until synced (CMD-016), not "In inspection".
- **Actions:** primary one per step; "Back to Today" on the receipt. Offline-capable.
- **Data:** `useHandoverLines`-style `useReturnLines(actionId)`. Commands: `action.start`, `return.scanIn`, `return.recordAccessories`, `evidence.capture`.

#### GP-S09 Inspection

- **Purpose:** what we own (is the unit ready to rent again).
- **Content priority:**
  1. `AssetCard` with state `inspection` and the return context ("Back from {rental} · received {time} by {name}")
  2. Checklist and condition grade (A to D, in words)
  3. Findings (each `undecided`, `confirmed` or `dismissed`)
  4. AI suggestions in a separate panel after the human findings (evidence spec; `AISuggestionPanel`; GP-054)
  5. Blockers list: failed inspection, open discrepancies (`DiscrepancyList`), undecided findings, each with a link to the item that clears it (GP-054)
- **Web layout (2026-10-30, design, SC-GP-08):** checks, grade and the human findings on the left; handover-vs-return photos (`EvidenceGrid` compare) on the right with the AI panel below them; the blockers above the action bar; after a return a pager "Laptop {n} of {total} · Next" (GP-054, GP-071).
- **Mobile (2026-10-30, design, GP-C9):** a short wizard: 1 Checks (Pass / Fail each, nothing pre-filled); 2 What's wrong? (only for failed checks; a choice list, no free text; each answer an `undecided` finding, GP-026); 3 guided photos (EVD-032); 4 Grade and "Save inspection" (`inspection.record`, offline-capable); 5 Result with "Mark ready to rent" (online-only; blockers as text, GP-054; offline disabled with "Needs connection").
- **Actions:** primary "Mark ready" (online-only; disabled with the blocker list, GP-054). Secondary "Save inspection" (`inspection.record`; offline-capable on mobile, online on web), "Add finding". A failed inspection leaves the unit in `inspection` (GP-028) and offers "Start repair".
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
- **Steps (amended 2026-10-30, design, SC-GP-05; one DELIVER action, many units; three steps on a desk screen):**
  - **Preflight** (GP-068): one line above the steps, "Each laptop needs {n} photos. About {m} minutes each." and the result of EVD-030; not a step.
  1. **Check laptops** (Step 1 of 3): scan field left, laptops list right. Scan with a USB scanner (keyboard wedge into `ScanField`), the webcam, or "Enter serial instead" (expected units only, one-tap reason, GP-011) (GP-010, GP-067). Each scanned laptop opens its `AccessoryChecklist` in place with "Packed / Missing" (GP-072); a missing required item blocks that laptop until operations waives it with a reason (GP-012). Each scanned row that GP-078 still allows has a quiet **"Remove"** (no confirm dialog): it sends `handover.removeScan`, the row goes back to "Waiting", and the timeline shows "Removed from this handover".
  2. **Photos and signature** (Step 2 of 3): photos per laptop by webcam, by file ("From file", where gallery import is allowed, EVD-019), or "Use my phone" (GP-065); "{count} of {required} photos stored" per laptop (GP-013, EVD-031). Then **one confirmation per recipient** (GP-073): a card per recipient listing each of their laptops and accessories, `SignaturePad` (Draw or Type name, equal methods, GP-047; the typed path keeps "I confirm this is my signature"), and "Share link" / "Copy link" / "Email it" (GP-074). Removing a scan of a laptop in a card clears that card's signature (GP-078).
  3. **Receipt** (Step 3 of 3, GP-076): per recipient, the laptops, photos stored, the signature method and time (or "Waiting for {name} to confirm"), the contract link; "{done} handed over · {notAccepted} not accepted" with "Review" for any line that failed (GP-045). After the workspace's first handover: "You're set up" and three quiet next-step links; no plan UI (DS-052).
- **Commands:** one `handover.scanOut` per accepted scan, `handover.removeScan` per removal (GP-078), `handover.recordCondition`, one `handover.complete` per ready line, one `handover.acknowledgeOnDevice` per line (GP-073) or `link.issue`.
- **Online-only in v1 (GP-064):** nothing is queued on the web. Offline shows `OfflineBanner`, disables the actions (including Remove) with "Needs connection", and offers "Use my phone".
- **Actions:** primary one per step ("Next: photos and signature", "Complete {n} handovers", "Back to {rental}"). Secondary "Use my phone", "Enter serial instead", "Remove", "Share link", "Copy link". No dangerous action; leaving keeps progress, because every accepted scan, removal and stored photo is already on the server.
- **Data:** `useHandoverLines(actionId)`, `useAssetBySerial` (local replica); the evidence upload commands of evidence-video-ai. Commands: `action.start` (if not started), `handover.scanOut`, `handover.removeScan`, `handover.recordCondition`, `handover.complete`, `handover.acknowledgeOnDevice`, `link.issue`.

```
Web S12 · step 1 of 3 (xl)
┌ Rentals / R-1042 / Hand over ────────────────────────────────────────────────────────────┐
│ Hand over R-1042 · Northwind Tech                                     [ Use my phone ]    │
│ ● Check laptops ─── ○ Photos and signature ─── ○ Receipt                                  │
│ 4 photos per laptop, about 2 minutes each. Storage is fine.                               │
│ ┌ Scan ─────────────────────────────────────┐ ┌ Laptops (3 of 4 scanned) ──────────────┐ │
│ │ Scan or type a serial                     │ │ ✓ GL-000231  Riya Sharma      [Remove] │ │
│ │ [ ⌖ │                         │ Webcam ]  │ │    Charger 65W (•) Packed ( ) Missing  │ │
│ │ ✓ Dell Latitude 5440 · …0236 matched.     │ │ ✓ GL-000232  Riya Sharma      [Remove] │ │
│ │   3 of 4 scanned.                         │ │ ✓ GL-000236  Kabir Mehta      [Remove] │ │
│ │ Can't scan? Enter serial instead          │ │    Charger 65W ( ) Packed ( ) Missing  │ │
│ │                                           │ │ ○ GL-000234  Kabir Mehta  waiting      │ │
│ └───────────────────────────────────────────┘ └────────────────────────────────────────┘ │
│ ⓘ Scan GL-000234 and check accessories for GL-000236 to continue.                         │
│ [ Exit ]                                               [ ■ Next: photos and signature ]   │
└───────────────────────────────────────────────────────────────────────────────────────────┘
Web S12 · step 2 of 3
│ ┌ GL-000231 · Riya Sharma ─────────────────────────────── 4 of 4 photos stored ✓ ┐      │
│ │ [front] [back] [lid] [serial label]                     Webcam · Choose files   │      │
│ ┌ Riya Sharma confirms she received ──────────────────────────────────────────────┐      │
│ │ GL-000231 Dell Latitude 5440 · Charger 65W · Laptop bag                         │      │
│ │ GL-000232 Dell Latitude 5440 · Charger 65W · Laptop bag                         │      │
│ │ [ Draw ] [ Type name ]                                                          │      │
│ │ Full name [ Riya Sharma         ]  [x] I confirm this is my signature           │      │
│ │ Or let her confirm on her own phone: [ Share link ] [ Copy link ] Email it      │      │
│ │ Works once, until 6 Nov. Share it only with Riya.                               │      │
│ └─────────────────────────────────────────────────────────────────────────────────┘      │
│ ┌ Kabir Mehta confirms he received ─ … ───────────────────────────────────────────┐      │
│ [ Back ]                                                   [ ■ Complete 4 handovers ]     │
```

#### GP-S13 Approve deposit deduction (mobile sheet, new 2026-10-30)

- **Purpose:** what we own (money held); lets the owner approve on the phone (H-33 #7, GP-077).
- **Content priority:**
  1. Rental and customer
  2. "Deduct {amount} from deposit" (`MoneyAmount`)
  3. Deposit held, shown apart
  4. Reason and the linked discrepancy or finding
  5. Proposed by {name} · {time}
- **Actions:** primary "Approve {amount}" (`deposit.adjust.approve`, online-only). No Reject in v1 (GP-OQ-22). The proposer who is not a solo owner sees `DisabledReason` "Another person must approve" instead of Approve; a solo owner's Approve opens `ConfirmDangerous` with the required reason (GP-055).
- **Offline:** Approve disabled with "Needs connection"; nothing is queued. Today leaves the row out offline and lists approvals under "Some items need a connection" (HOM-030).
- **Data:** `useDeposit(rentalId)`, the pending adjustment. Command: `deposit.adjust.approve`.

```
Mobile S13
┌────────────────────────────────────┐
│ ← Deposit deduction              ? │
│ R-1031 · Zephyr Labs               │
│ Deduct ₹1,200.00 from deposit      │
│ Deposit held ₹10,000.00            │
│ Reason: Charger 65W missing        │
│ Linked: problem to check (return)  │
│ Proposed by Meera · 30 Oct 11 am   │
├────────────────────────────────────┤
│ [     Approve ₹1,200.00         ]  │
└────────────────────────────────────┘
```

#### GP-S14 Counter return (web, new 2026-10-30)

- **Purpose:** what to collect; who has it (custody back to stock) when the customer brings laptops to the desk (GP-071).
- **Entry:** S05 "Receive return" (proposes, assigns and starts a RETURN for the `out` lines with no open COLLECT or RETURN, GP-071) or SA-S02 "Open step" on web for an `executing` COLLECT or RETURN.
- **Steps:**
  1. **Check laptops** (Step 1 of 2): scan field left (`continuous`, GP-067; wedge, webcam, or "Enter serial instead" with the one-tap reason, GP-011); laptops list right with "received" or "still out". Each received laptop shows its accessories as "Came back / Missing", nothing pre-selected (GP-072). Wrong laptop: "{unit} is not on this return." (`SERIAL_MISMATCH`, GP-022). Primary "Receive {n} laptops" sends `return.recordAccessories` for the received laptops whose accessories are all answered.
  2. **Receipt** (Step 2 of 2, GP-076): "{received} of {total} received. {remaining} still out." Missing items under "Problems to check" with "Recorded for review. No charge is made." (GP-023). Primary "Inspect now" opens GP-S09 for the first received laptop with the pager (GP-054).
- **Rules:** each scan is one `return.scanIn` (custody back to the warehouse, asset `inspection`). A partial return completes nothing else and releases no deposit (GP-024); the RETURN stays `executing` for the laptops still out.
- **Online-only in v1:** nothing is queued; offline, actions are disabled with "Needs connection" and "Use my phone" (GP-065) is offered. No photos are captured here in v1.
- **Data:** `useReturnLines(actionId)`, `useAssetBySerial` (local replica). Commands: `action.start` (if not started), `return.scanIn`, `return.recordAccessories`.

```
Web S14 · step 1 of 2 (xl)
┌ Rentals / R-1031 / Receive return ───────────────────────────────────────────────────────┐
│ Receive return R-1031 · Northwind Tech · 4 laptops out · ▲ 3 days overdue [Use my phone] │
│ ● Check laptops ─── ○ Receipt                                                            │
│ ┌ Scan ─────────────────────────────────┐ ┌ Laptops (2 of 4 received) ─────────────────┐ │
│ │ [ ⌖ │                       │ Webcam ]│ │ ✓ GL-000123 Charger (•) Came back ( ) Missing│ │
│ │ ✓ GL-000124 received. 2 of 4.         │ │ ✓ GL-000124 Charger ( ) Came back (•) Missing│ │
│ │ Can't scan? Enter serial instead      │ │     → Recorded as a problem to check.      │ │
│ │                                       │ │       No charge is made.                   │ │
│ │                                       │ │ ○ GL-000125 still out                      │ │
│ │                                       │ │ ○ GL-000126 still out                      │ │
│ └───────────────────────────────────────┘ └────────────────────────────────────────────┘ │
│ [ Exit ]                                                       [ ■ Receive 2 laptops ]   │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| GP-S01 table / list | TanStack Table + `Table` | `FlatList` rows | `DataTable` (W), `RecordList` (M) | Server-side sort and filter (DS-021) |
| GP-S01 status and filters | `Badge`, `Select`, `Input` | `Badge`, picker sheet | `StatusChip` / `StateBadge` | Text + icon, not colour alone |
| GP-S02 narrow-wizard header (below `md`) | — | — | `WizardSteps` (`compact`; was `StepHeader`, DSC-26) | `aria-current="step"` |
| GP-S02 one-page layout (`md`+) | `Card` sections, sticky column | n/a | `PriceBreakdown`, `MoneyAmount`, `PrimaryActionBar` | Sticky price; primary "Reserve for {total}" with "excl. GST" (GP-069) |
| GP-S02 customer and recipient fields | `Command` + `Popover` combobox, `Checkbox` | n/a (web only) | — | Recipients from customers spec |
| GP-S02 dates | `Calendar` in `Popover`, `Input` | n/a | `DateRangeField`, `OrgDate` | Org timezone, typed entry allowed |
| GP-S02 rate basis | `RadioGroup` | n/a | — | `daily`, `weekly`, `monthly` |
| GP-S02 preview | `Card`, `Table` | n/a | `PriceBreakdown`, `MoneyAmount` | Integer paise, en-IN grouping |
| GP-S02 reserve | `Button` | n/a | `PrimaryActionBar` | One primary |
| GP-S02 billing schedule (GP-082) | `Collapsible` section under the sticky `PriceBreakdown` (`md`+) | n/a (web only) | RBS-S06 (recurring-billing-and-swaps), `StaleLabel` | Hosted here, not a new screen; read-only, from the same `pricing.preview` `schedule[]`; hidden without `finance.read` or with no `monthly` line (amended 2026-12-01, integration) |
| GP-S03 unit rows | `Checkbox` + row in `Sheet` | n/a | `AssetCard` (selectable, `ineligibleReason`) | Side sheet "Change laptops"; reason as text |
| GP-S04 alert and alternatives | `Alert` | n/a | `ConflictAlternatives` (inline under the line, up to 3), `DiscrepancyList`-style line reasons | `role="alert"`; state of S02 |
| GP-S05 header | — | `Header` | `RecordHeader`, `DetailLayout` | — |
| GP-S05 lines | TanStack Table + `Table` | `RecordList` | `DataTable`, `RecordList`, `StatusChip`, `AssetCard` (M) | Derived labels shown |
| GP-S05 actions | `Button`, `AlertDialog` | n/a (read-only) | `PrimaryActionBar`, `ConfirmDangerous`, `DisabledReason` | Cancel is dangerous |
| GP-S05 history | `ScrollArea` | `FlatList` | `ActionTimeline` | Read-only, no composer |
| GP-S05 contract | `Button`, `Tooltip` | `Button` (open PDF) | `DisabledReason` | Needs connection to render |
| GP-S06 table / list | TanStack Table + `Table` | `FlatList` rows | `DataTable`, `RecordList`, `OrgDate`, `StatusChip` | Derived at read time |
| GP-S06 row actions | `Button`, `DropdownMenu` | n/a (read-only Due tab) | `DisabledReason` | Schedule pickup, Extend |
| GP-S07 stepper | — | `Progress` | `WizardSteps` (`compact`) | Step n of 4 |
| GP-S07 scan | n/a | `Dialog`/full-screen sheet | `ScanSheet` (handover mode), `AssetCard` | Manual path always visible |
| GP-S07 accessories | n/a | segmented control | `AccessoryChecklist` (`handover`: Packed / Missing), `DisabledReason` | Nothing pre-selected; waiver variant (GP-072) |
| GP-S07 condition | n/a | camera, choice list | `EvidenceCapture` (guided session, EVD-032), `EvidenceGrid` | Grade in words |
| GP-S07 acknowledge | n/a | `Input`, `Checkbox`, `Tabs` (draw / type) | `SignaturePad` (`.Units`), share-link pattern | One confirmation per recipient (GP-073); checkbox kept (GP-047); Share / Copy link (GP-074) |
| GP-S07 receipt | n/a | `Card` | `StatusChip`, `RecordList` | Waiting · synced · not accepted (GP-076) |
| GP-S07 status | `Toast` | `Toast`, `Badge` | `StatusChip` (Queued/Synced), `OfflineBanner` | CMD-016 marker |
| GP-S08 scan, accessories | n/a | as S07 | `ScanSheet` (return mode, `continuous`), `AccessoryChecklist` (`return`: Came back / Missing), `DiscrepancyList` | Missing item = discrepancy |
| GP-S08 photos, receipt | n/a | camera, `Card` | `EvidenceCapture` (guided session), `StatusChip`, `DiscrepancyList` | "Problems to check" (GP-076) |
| GP-S09 checklist and grade | `Checkbox`, `RadioGroup` | `Checkbox`, `RadioGroup` | `EvidenceCapture`, `StateBadge` | — |
| GP-S09 findings and AI | `Card`, `Dialog` | `Card`, sheet | `DiscrepancyList`, `AISuggestionPanel` | AI never decides |
| GP-S09 mark ready | `Button` | `Button` | `PrimaryActionBar`, `DisabledReason` | Blockers as visible text, each linked (GP-054) |
| GP-S09 pager and compare (web) | `Pagination`-style links | n/a | `EvidenceGrid` (`compare`) | "Laptop n of N · Next" after a return |
| GP-S10 frame | link kit `Card` | n/a (link pages are web) | `LinkPageShell` | 360 to 480 px |
| GP-S10 name and confirm | `Input`, `Button` | n/a | `DisabledReason` | Error tied to field |
| GP-S10 invalid | — | n/a | `LinkPageShell.Neutral` | Same for every failure |
| GP-S11 amounts | `Table` | n/a | `MoneyAmount`, `PriceBreakdown` | Paise underneath |
| GP-S11 approval | `Alert`, `Button` | n/a | `ApprovalBanner`, `ConfirmDangerous`, `DisabledReason` | Proposer sees reason text |
| GP-S12 stepper header | `WizardSteps` | n/a | `WizardSteps` | "Step n of 3: name", `aria-current="step"` (GP-053) |
| GP-S12 preflight | `Alert` | n/a | `EvidenceCapture` preflight slot (EVD-030), `DisabledReason` | Time cost and storage as text |
| GP-S12 scan | `Input` + `Button` | n/a | `ScanField` (`continuous`), `AssetCard` | USB wedge, webcam or typed; manual with one-tap reason |
| GP-S12 remove a scan | quiet `Button` in the row | n/a | `ScanField.Remove` (DS-086), `DisabledReason` | No confirm dialog; append-only (GP-078); online-only, so offline it shows "Needs connection" (amended 2026-12-01, integration) |
| GP-S12 accessories | `ToggleGroup` | n/a | `AccessoryChecklist` (`handover`), `DisabledReason` | Packed / Missing; waiver variant, operations only |
| GP-S12 photos | `Button`, file `Input` | n/a | `EvidenceCapture` (web, photos), `EvidenceUploader`, `EvidenceGrid` | Webcam or file; status per item |
| GP-S12 acknowledge | `Input`, `Checkbox`, `Tabs` (draw / type) | n/a | `SignaturePad` (`.Units`), share-link pattern | One card per recipient (GP-073); typed name equal; Share / Copy link (GP-074) |
| GP-S12 receipt | `Card` | n/a | `StatusChip`, `DataTable` (compact) | Per recipient (GP-076) |
| GP-S12 use my phone | `Dialog`, `Button`, read-only `Input` | n/a | `DisabledReason` | QR image from the link, plus copy field |
| GP-S12 status | `Toast`, `Alert` | n/a | `StatusChip`, `OfflineBanner`, `StaleLabel` | Online-only: no Queued state |
| GP-S05 "Hand over", "Receive return" | `Button` | n/a | `PrimaryActionBar`, `DisabledReason` | Primary or secondary per GP-070 |
| GP-S13 sheet | n/a | bottom sheet, `Button` | `MoneyAmount`, `ApprovalBanner`, `PrimaryActionBar`, `ConfirmDangerous` (solo owner), `DisabledReason` | Online-only; no Reject in v1 |
| GP-S14 scan | `Input` + `Button` | n/a | `ScanField` (`continuous`), `AssetCard` | Wedge, webcam or typed with one-tap reason |
| GP-S14 accessories | `ToggleGroup` | n/a | `AccessoryChecklist` (`return`), `DiscrepancyList` | Came back / Missing |
| GP-S14 stepper, receipt | `WizardSteps`, `Card` | n/a | `WizardSteps`, `StatusChip`, `DiscrepancyList`, `PrimaryActionBar` | "Inspect now" |
| GP-S14 status | `Toast`, `Alert` | n/a | `StatusChip`, `OfflineBanner` | Online-only: no Queued state |
| All screens: loading, empty, error | — | — | `LoadingSkeleton`, `EmptyState`, `ErrorState`, `OfflineBanner`, `StaleLabel` | — |

Screen coverage: GP-S01 ✓ GP-S02 ✓ GP-S03 ✓ GP-S04 ✓ GP-S05 ✓ GP-S06 ✓ GP-S07 ✓ GP-S08 ✓ GP-S09 ✓ GP-S10 ✓ GP-S11 ✓ GP-S12 ✓ GP-S13 ✓ GP-S14 ✓.

### 6.4 States matrix

`n/a` = not applicable. Copy keys are in §6.5. Reserve, contract, mark-ready and deposit commands are online-only, so `Queued` is `n/a` for web screens. Mobile field screens (S07, S08, S09) are offline-capable.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| GP-S01 | skeleton rows | `gp.list.emptyFirst` | `gp.list.emptyFiltered` | list | `StaleLabel` | readable from replica; `OfflineBanner` | n/a | n/a | n/a | n/a | n/a | New rental hidden on M and for warehouse; no route for technician | n/a | `ErrorState` |
| GP-S02 | section skeleton (step skeleton below `md`) | Customer section `gp.wizard.noCustomer` | n/a | one page at `md`+; wizard below | preview marked `gp.preview.stale`; primary `gp.preview.updating` | sections usable from replica; Reserve disabled `common.needsConnection` | `gp.reserve.pending` | n/a | → S05, toast `gp.reserve.success` | `VALIDATION_FAILED` per field; `INVALID_TRANSITION` → `cmd.error.invalidTransition` | `RESERVATION_CONFLICT` → S04 | `NotAvailable` page for warehouse, technician | Next until step valid; Reserve while preview stale (`gp.preview.stale`) | `ErrorState` |
| GP-S02 billing schedule (GP-082) | skeleton rows | n/a | n/a | collapsed line, period list on open | `StaleLabel` while the preview updates (GP-040) | `rbs.offline.unavailable` | n/a | n/a | n/a | `NO_PRICE_POLICY` → `rf.error.noPolicy` | n/a | hidden without `finance.read`; absent with no `monthly` line | n/a | `ErrorState` (amended 2026-12-01, integration) |
| GP-S03 | row skeleton | `gp.picker.empty` | `gp.picker.noMatch` | list | `StaleLabel` | readable from replica | n/a | n/a | n/a | n/a | row becomes ineligible live with its reason | as S02 | ineligible rows with `gp.picker.reason.*` | `ErrorState` |
| GP-S04 | n/a | n/a | n/a | alert + alternatives | n/a | alternatives shown; Reserve disabled `common.needsConnection` | `gp.reserve.pending` | n/a | → S05 | `RESERVATION_CONFLICT` → `cmd.error.reservationConflict` | this state | as S02 | no alternatives: `gp.conflict.noAlt` + Change dates | `ErrorState` |
| GP-S05 | `LoadingSkeleton` | n/a | n/a | detail | `StaleLabel` | readable from replica; Contract, Cancel disabled `common.needsConnection` | `gp.detail.cancelPending`, `gp.contract.rendering` | per-line marker `gp.queued.handover` | `Synced` chip | `INVALID_TRANSITION` → `cmd.error.invalidTransition`; `TERMS_TEMPLATE_MISSING` → `gp.error.termsMissing` | `STALE_STATE` → `cmd.error.staleState` | deposit hidden for warehouse; no route for technician | Cancel disabled once dispatched `gp.detail.cancelBlocked`; DELIVER when no reserved lines | `ErrorState` |
| GP-S06 | skeleton rows | `gp.due.empty` | `gp.due.emptyFiltered` | two sections | `StaleLabel` | readable from replica; Schedule pickup disabled `common.needsConnection` | "Creating…" | n/a | toast `gp.due.collectCreated` | `INVALID_TRANSITION` (line already on an open action) → `cmd.error.invalidTransition` | n/a | Schedule pickup, Extend hidden for warehouse and on the mobile Due tab; Extend hidden if no extensions route; Due tab hidden for technician | Schedule pickup disabled while an open COLLECT exists for the line | `ErrorState` |
| GP-S07 | scan: camera starting | no DELIVER: n/a (opened from an action) | n/a | stepper | n/a | works fully offline; `OfflineBanner`; Share link issuing disabled `common.needsConnection` | step saving "Saving…" | `gp.queued.handover`; receipt `gp.receipt.counts` | `Synced` chip | `SERIAL_MISMATCH` → `gp.handover.scanMismatch`; `EVIDENCE_MISSING` → `gp.handover.condMissing`; `ACCESSORY_UNRESOLVED` → `gp.error.accessoryUnresolved`; `STALE_STATE` → `gp.handover.lineFailed` | line failed, others continue (`gp.handover.lineFailed`) | n/a | Complete until evidence and accessories satisfied (`gp.handover.condMissing`); waiver for warehouse `gp.handover.accWaiveReason` | `ErrorState` with "Your scans are saved" |
| GP-S08 | camera starting | n/a | n/a | scan list | n/a | works fully offline; receipt `gp.return.problemsQueued` | "Saving…" | `gp.queued.return` | `Synced` chip | `SERIAL_MISMATCH` → `gp.return.mismatch`; `INVALID_TRANSITION` → `cmd.error.invalidTransition` | line already returned: `gp.return.alreadyIn` | n/a | Done until one scan | `ErrorState` |
| GP-S09 | skeleton | n/a | n/a | inspection | `StaleLabel` | record works; Mark ready disabled `common.needsConnection` | "Saving…" | `gp.queued.inspection` | `Synced` chip | `INVALID_TRANSITION` → `gp.inspect.blockers` list | n/a | technician sees only assigned INSPECT; Mark ready hidden for warehouse | Mark ready disabled with `gp.inspect.blocker*` | `ErrorState` |
| GP-S10 | `LoadingSkeleton` | n/a | n/a | device card + form | n/a | `common.needsConnection` message; confirm disabled | `gp.ack.pending` | n/a | `gp.ack.done` | `VALIDATION_FAILED` → `gp.ack.nameRequired`; `LINK_INVALID` → `gp.ack.invalid` | double submit: first wins, second → `gp.ack.invalid` | n/a | confirm disabled until name entered | `ErrorState` (no data) |
| GP-S11 | skeleton | `gp.deposit.empty` | n/a | per-line table | `StaleLabel` | readable from replica; actions disabled `common.needsConnection` | "Saving…" | n/a | toast `gp.deposit.saved` | `VALIDATION_FAILED` → `gp.deposit.releaseOverRemaining`; `FORBIDDEN` → `gp.deposit.approveOwnReason`; `APPROVAL_REQUIRED` → `cmd.error.approvalRequired` | concurrent release: second → `cmd.error.invalidTransition` | hidden for warehouse and technician; operations cannot approve | Release disabled `gp.deposit.releaseBlocked*`; Approve disabled for proposer, except a solo owner (WSP-053, Wave 7: Approve until the reason is 10 to 200 characters) | `ErrorState` |
| GP-S12 | skeleton; scan field ready | n/a (opened from an action) | n/a | stepper | `StaleLabel` | `OfflineBanner`; actions (including Remove) disabled `common.needsConnection`; "Use my phone" stays enabled `gp.counter.offline` | "Saving…", `gp.counter.completing`, `gp.counter.removing` | n/a (online-only on web, GP-064) | line `Handed over`; `Synced` chip; removed row `gp.counter.removed` | `SERIAL_MISMATCH` → `gp.handover.scanMismatch`; `EVIDENCE_MISSING` → `gp.handover.condMissing`; `ACCESSORY_UNRESOLVED` → `gp.error.accessoryUnresolved`; `STALE_STATE`, `INVALID_TRANSITION` → `gp.handover.lineFailed`; `MEDIA_LIMIT_EXCEEDED` → `cmd.error.mediaLimitExceeded`; removal refused `INVALID_TRANSITION` → `gp.counter.removeTooLate`, `VALIDATION_FAILED` → `cmd.error.validationFailed` | line done on another device → `gp.counter.doneElsewhere` (its Remove is withdrawn) | `NotAvailable` page for technician and for warehouse on an action not assigned to them | Complete until evidence and accessories satisfied (`gp.handover.condMissing`); video mandated (`gp.counter.needsVideo`); waiver needs operations (`gp.handover.accWaiveNeeds`); a recipient's confirm until name and checkbox are set; Remove absent once the line is completed (`gp.counter.removeTooLate`) | `ErrorState` with "Your scans are saved" |
| GP-S13 | sheet skeleton | n/a (opened from a row) | n/a | amount, deposit held, reason, proposer | `StaleLabel` | Approve disabled `common.needsConnection`; nothing queued | `gp.deposit.approving` | n/a (online-only) | closes; toast `gp.deposit.approved` | `FORBIDDEN` → `gp.deposit.approveOwnReason`; `VALIDATION_FAILED` (solo reason) → `wsp.approvals.soloConfirm` field error; `INVALID_TRANSITION` (already decided) → `cmd.error.invalidTransition` | approved elsewhere → `gp.deposit.alreadyDecided` | owner only; hidden for others | Approve hidden for the proposer (`gp.deposit.approveOwnReason`) except a solo owner | `ErrorState` |
| GP-S14 | skeleton; scan field ready | n/a (opened from an action) | n/a | scan + laptops list | `StaleLabel` | `OfflineBanner`; actions disabled `common.needsConnection`; "Use my phone" stays enabled `gp.counter.offline` | "Saving…", `gp.return.receiving` | n/a (online-only on web) | laptop "received"; receipt | `SERIAL_MISMATCH` → `gp.return.mismatch`; `INVALID_TRANSITION` → `cmd.error.invalidTransition`; `VALIDATION_FAILED` → `cmd.error.validationFailed` | line already returned (other device) → `gp.return.alreadyIn` | `NotAvailable` page for technician and for warehouse on an action not assigned to them | "Receive {n} laptops" until each received laptop's accessories are answered (`gp.return.answerAll`) | `ErrorState` with "Received laptops are saved" |

### 6.5 Copy

Rules: sentence case; state only verified facts; AI wording is "Possible …, needs your review"; no string concatenation; plan for 40% text expansion (Indian languages, H-24). Error copy reuses the CMD error-code copy keys (`cmd.error.*`) except the two new codes.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `gp.list.title` | Rentals | S01 heading | 15 | — |
| `gp.list.new` | New rental | Primary, web | 15 | — |
| `gp.list.emptyFirst` | No rentals yet. Create a rental to reserve laptops for a customer. | First run | 80 | — |
| `gp.list.quickStart` | Quick start | Secondary link on the first-run empty state (opens ONB-S10) | 14 | — |
| `gp.list.emptyFiltered` | No rentals match these filters | Filtered empty | 40 | — |
| `gp.list.search` | Search by rental ID or laptop ID | Placeholder of the GP-S01 search box (GP-083) | 40 | — |
| `gp.list.readOnlyNote` | You can view rentals here. Operations create them on the web. | Mobile note | 70 | — |
| `gp.wizard.title` | New rental | S02 | 15 | — |
| `gp.wizard.step` | Step {n} of {total}: {name} | Step header (GP-053) | 40 | `n`, `total`, `name` |
| `gp.wizard.stepCustomer` | Customer | Step name | 15 | — |
| `gp.wizard.stepRecipients` | Recipients | Step name | 15 | — |
| `gp.wizard.stepDates` | Dates and rate | Step name | 20 | — |
| `gp.wizard.stepUnits` | Units | Step name | 10 | — |
| `gp.wizard.stepPreview` | Review | Narrow-wizard step name (GP-069) | 25 | — |
| `gp.wizard.sectionReceives` | Who receives | One-page section (GP-069) | 25 | — |
| `gp.wizard.differentRecipients` | Different people receive different laptops | Option | 50 | — |
| `gp.wizard.changeLaptops` | Change laptops | Opens S03 side sheet | 20 | — |
| `gp.wizard.change` | Change | Link on the narrow review step | 10 | — |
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
| `gp.wizard.leaveConfirm` | Leave without reserving? Nothing is held. | `ConfirmDangerous` | 60 | — |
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
| `gp.reserve.submit` | Reserve for {total} | Primary (GP-069); `total` is a `MoneyAmount` | 30 | `total` |
| `gp.reserve.exclGst` | excl. GST | Beside every total (SC-RF-05) | 12 | — |
| `gp.reserve.pending` | Reserving… | Pending verb | 15 | — |
| `gp.reserve.success` | Reserved. {rental} is ready for delivery. | Toast | 50 | `rental` |
| `gp.conflict.title` | Couldn't reserve. No units were reserved. | S04 alert | 50 | — |
| `gp.conflict.line` | {unit} is already reserved for {rental}, {from} to {to}. | Per line | 70 | `unit`, `rental`, `from`, `to` |
| `gp.conflict.altTitle` | Other available units for {from} to {to} | Heading | 50 | `from`, `to` |
| `gp.conflict.useAlt` | Use this one | Button | 20 | — |
| `gp.conflict.noAlt` | No other {model} is free for these dates. | Empty alternatives | 60 | `model` |
| `gp.conflict.freeFrom` | Free from {date} | Nearest free dates suggestion (GP-041) | 25 | `date` |
| `gp.conflict.changeModel` | Change model | Button | 20 | — |
| `gp.conflict.resolveFirst` | Choose a replacement for {unit} to continue. | `DisabledReason` on Reserve | 60 | `unit` |
| `gp.conflict.changeDates` | Change dates | Button | 20 | — |
| `gp.detail.title` | {rental} · {customer} | S05 heading | 60 | `rental`, `customer` |
| `gp.detail.meta` | {start} to {end} · {basis} · {count, plural, one {# unit} other {# units}} | Header meta | 60 | `start`, `end`, `basis`, `count` |
| `gp.detail.units` | Units | Section | 10 | — |
| `gp.detail.next` | Next steps | Section | 15 | — |
| `gp.detail.noNext` | Nothing to do right now | Empty next | 30 | — |
| `gp.detail.createDeliver` | Schedule delivery | Primary or secondary (GP-070) | 25 | — |
| `gp.detail.createCollect` | Schedule pickup | Primary or secondary (GP-070) | 20 | — |
| `gp.detail.receiveReturn` | Receive return | Primary or secondary (GP-070, GP-071) | 20 | — |
| `gp.detail.cancel` | Cancel rental | Danger | 20 | — |
| `gp.detail.cancelConfirm` | Cancel {rental}? Its {count, plural, one {# reservation is} other {# reservations are}} released and open DELIVER actions are cancelled. This can't be undone. | `ConfirmDangerous` | 160 | `rental`, `count` |
| `gp.detail.cancelBlocked` | A unit was already dispatched, so the rental can't be cancelled. Collect it instead. | `DisabledReason` | 90 | — |
| `gp.detail.cancelPending` | Cancelling… | Pending verb | 15 | — |
| `gp.detail.history` | History | Section | 10 | — |
| `gp.detail.historyEmpty` | No events yet | Empty | 20 | — |
| `gp.queued.handover` | Saved on this phone | CMD-016 marker on a handover line; the one queued wording (DSC-22) | 30 | — |
| `gp.queued.return` | Saved on this phone | CMD-016 marker on a return line | 30 | — |
| `gp.queued.inspection` | Saved on this phone | CMD-016 marker on an inspection | 30 | — |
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
| `gp.due.createCollect` | Schedule pickup | Row action (GP-020) | 20 | — |
| `gp.due.extend` | Extend | Row action (GP-050) | 10 | — |
| `gp.due.empty` | Nothing is overdue and nothing is due in the next 7 days. | Empty | 70 | — |
| `gp.due.emptyFiltered` | No due items match these filters | Filtered empty | 40 | — |
| `gp.due.collectCreated` | Pickup scheduled for {unit} | Toast | 40 | `unit` |
| `gp.handover.title` | Hand over: {rental} | S07 | 40 | `rental` |
| `gp.handover.step` | Step {n} of 4: {name} | Step header | 40 | `n`, `name` |
| `gp.handover.stepScan` | Scan laptops | Step name | 15 | — |
| `gp.handover.stepCheck` | Check each laptop | Step name (accessories, photos, grade) | 20 | — |
| `gp.handover.stepConfirm` | Customer confirms | Step name | 20 | — |
| `gp.handover.stepReceipt` | Receipt | Step name | 10 | — |
| `gp.handover.laptopOf` | Laptop {n} of {total} | Per-laptop header | 25 | `n`, `total` |
| `gp.handover.unitOf` | {unit} ({n} of {total}) | Per-unit steps | 40 | `unit`, `n`, `total` |
| `gp.handover.scanProgress` | {scanned} of {total} scanned | Live region | 30 | `scanned`, `total` |
| `gp.handover.scanOk` | {unit} matched. | Success text (with haptic and sound) | 30 | `unit` |
| `gp.handover.scanMismatch` | Wrong unit. {scanned} is not on this handover. Scan {expected}. | Mismatch (GP-046) | 80 | `scanned`, `expected` |
| `gp.handover.scanNotFound` | No unit found for this code | Same for unknown or other-org codes (CAT-029) | 40 | — |
| `gp.handover.scanDuplicate` | {unit} is already scanned. | Duplicate | 40 | `unit` |
| `gp.handover.rescan` | Re-scan | Button | 12 | — |
| `gp.handover.manual` | Enter serial instead | Link | 25 | — |
| `gp.handover.manualReason` | Label unreadable | Recorded reason (GP-011) | 25 | — |
| `gp.handover.manualConfirm` | Label can't be scanned · use {unit} | One-tap reason and confirm (GP-011) | 45 | `unit` |
| `gp.handover.carryRescan` | Scan {unit} again to start. | Scan not carried (GP-075) | 40 | `unit` |
| `gp.handover.resumed` | Picked up where you left off: {scanned} of {total} scanned. | After app kill (GP-044) | 70 | `scanned`, `total` |
| `gp.handover.accessoriesTitle` | Is each item packed? | Step 2 accessories | 30 | — |
| `gp.acc.packed` | Packed | Handover option (GP-072) | 12 | — |
| `gp.acc.cameBack` | Came back | Return option (GP-072) | 12 | — |
| `gp.acc.missing` | Missing | Both contexts | 12 | — |
| `gp.acc.progress` | {n} of {total} checked | Polite live region | 25 | `n`, `total` |
| `gp.handover.accMissing` | {item} is required and not issued. | Inline | 50 | `item` |
| `gp.handover.accWaiveNeeds` | Needs operations to waive | `DisabledReason` for warehouse | 35 | — |
| `gp.handover.accWaiveReason` | Reason for waiving {item} | Operations field | 40 | `item` |
| `gp.handover.condEvidence` | {count} of {required} photos taken | Counter | 35 | `count`, `required` |
| `gp.handover.condMissing` | Add {n, plural, one {# more photo} other {# more photos}} to continue | `EVIDENCE_MISSING` | 50 | `n` |
| `gp.handover.ackTitle` | Hand the phone to {name}. | Step 3 heading (mobile); web card heading uses `gp.handover.ackCardTitle` | 40 | `name` |
| `gp.handover.ackCardTitle` | {name} confirms they received | Web card heading per recipient | 50 | `name` |
| `gp.handover.ackStatement` | I received {count, plural, one {this laptop} other {these # laptops}}: | Above the list of units (GP-073) | 50 | `count` |
| `gp.handover.ackConfirmBox` | I confirm this is my signature | Typed-path checkbox, kept on every platform (GP-047) | 40 | — |
| `gp.handover.ackSubmit` | I received {count, plural, one {this laptop} other {these # laptops}} | Confirm button (GP-047, GP-073) | 40 | `count` |
| `gp.handover.ackNotHere` | Customer not here? | Above the share-link pattern (GP-074) | 25 | — |
| `gp.handover.ackEmail` | Email it to {email} | Third option (GP-074) | 60 | `email` |
| `gp.handover.ackWaiting` | Waiting for {name} to confirm | Line after a link is shared or sent | 45 | `name` |
| `gp.handover.ackSign` | Sign here | Signature area label | 15 | — |
| `gp.handover.ackTyped` | Type full name instead | Equal alternative (GP-047) | 30 | — |
| `gp.handover.ackName` | Full name | Field | 15 | — |
| `gp.handover.ackLinkSent` | Link sent to {email}. Custody moves to the recipient when they confirm. | Confirmation | 90 | `email` |
| `gp.handover.complete` | Complete handover | Primary | 25 | — |
| `gp.handover.next` | Next | Primary | 10 | — |
| `gp.receipt.counts` | {waiting} waiting · {synced} synced · {notAccepted} not accepted | Mobile receipt header (GP-076); icons beside each number | 70 | `waiting`, `synced`, `notAccepted` |
| `gp.receipt.title` | Receipt | Receipt heading | 15 | — |
| `gp.receipt.toRecipient` | To {name} | Receipt row | 40 | `name` |
| `gp.receipt.photos` | {count, plural, one {# photo stored} other {# photos stored}} | Receipt row | 25 | `count` |
| `gp.receipt.signed` | {method, select, typed {Signed (typed)} drawn {Signed (drawn)} other {Confirmed by link}} {time} | Receipt row | 40 | `method`, `time` |
| `gp.receipt.setUp` | You're set up. | First handover only; no plan UI (DS-052) | 20 | — |
| `gp.receipt.backToToday` | Back to Today | Mobile primary | 20 | — |
| `gp.handover.lineFailed` | {unit} · Not accepted: {reason} | Per-line failure (GP-045, DSC-22) | 90 | `unit`, `reason` |
| `gp.handover.review` | Review | Button | 10 | — |
| `gp.return.title` | Return: {rental} | S08 | 40 | `rental` |
| `gp.return.scanProgress` | {scanned} of {total} returned | Live region | 30 | `scanned`, `total` |
| `gp.return.scanOk` | {unit} received. | Success | 30 | `unit` |
| `gp.return.mismatch` | Wrong unit. {scanned} isn't on this return. | Mismatch | 55 | `scanned` |
| `gp.return.alreadyIn` | {unit} is already returned. | Duplicate | 40 | `unit` |
| `gp.return.accessoriesTitle` | Did these come back? | Step 2 accessories | 30 | — |
| `gp.return.accMissing` | {item} is missing. This is recorded for review. Nothing is charged. | GP-023 | 80 | `item` |
| `gp.return.moved` | {unit} moved to inspection | Step 3 | 40 | `unit` |
| `gp.return.partial` | {returned} of {total} units returned. {remaining} still out. | Footer | 60 | `returned`, `total`, `remaining` |
| `gp.return.done` | Back to Today | Mobile receipt primary | 20 | — |
| `gp.return.problems` | Problems to check | Receipt section (GP-076) | 25 | — |
| `gp.return.noCharge` | No charge is made. | Under each problem (GP-023) | 25 | — |
| `gp.return.problemsQueued` | Problems to check (sent with the return) | Offline receipt | 45 | — |
| `gp.return.receiveN` | Receive {count, plural, one {# laptop} other {# laptops}} | GP-S14 primary | 30 | `count` |
| `gp.return.receiving` | Receiving… | Pending verb | 15 | — |
| `gp.return.receiptPartial` | {received} of {total} received. {remaining} still out. | GP-S14 receipt (GP-071) | 60 | `received`, `total`, `remaining` |
| `gp.return.inspectNow` | Inspect now | GP-S14 receipt primary | 15 | — |
| `gp.return.answerAll` | Answer every accessory to continue | `DisabledReason` (GP-072) | 45 | — |
| `gp.return.stepCheck` | Check laptops | GP-S14 step name | 20 | — |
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
| `gp.inspect.pager` | Laptop {n} of {total} | Web pager after a return (GP-054) | 25 | `n`, `total` |
| `gp.inspect.next` | Next | Pager link | 10 | — |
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
| `gp.deposit.sheetTitle` | Deposit deduction | GP-S13 heading | 25 | — |
| `gp.deposit.deductLine` | Deduct {amount} from deposit | GP-S13 | 40 | `amount` |
| `gp.deposit.heldApart` | Deposit held {amount} | GP-S13, shown apart | 35 | `amount` |
| `gp.deposit.proposedBy` | Proposed by {name} · {time} | GP-S13 | 50 | `name`, `time` |
| `gp.deposit.approveAmount` | Approve {amount} | GP-S13 primary (GP-077) | 30 | `amount` |
| `gp.deposit.approving` | Approving… | Pending verb | 15 | — |
| `gp.deposit.approved` | Deduction approved | Toast | 25 | — |
| `gp.deposit.alreadyDecided` | This deduction was already decided. | Conflict | 45 | — |
| `gp.error.depositReleased` | There is no deposit left to release on this line. | New code (S2-T9) | 55 | — |
| `gp.counter.stepUnits` | Check laptops | GP-S12 step name | 28 | — |
| `gp.counter.stepProof` | Photos and signature | GP-S12 step name | 32 | — |
| `gp.counter.stepReceipt` | Receipt | GP-S12 step name | 12 | — |
| `gp.counter.receiptSummary` | {done} handed over · {notAccepted} not accepted | Web receipt (GP-076) | 60 | `done`, `notAccepted` |
| `gp.counter.remove` | Remove | Quiet row action (GP-078) | 10 | — |
| `gp.counter.removing` | Removing… | Pending verb | 15 | — |
| `gp.counter.removed` | {unit} removed from this handover. Scan it again if it goes out. | Polite live region; timeline "Removed from this handover" | 80 | `unit` |
| `gp.counter.removeTooLate` | {unit} is already handed over. To correct it, record a return or a problem to check. | `INVALID_TRANSITION` on removal (GP-078) | 100 | `unit` |
| `gp.counter.signAgain` | The list changed. {name} needs to confirm again. | Signature cleared after a removal (GP-078) | 60 | `name` |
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
| `gp.counter.handNow` | Hand over | S05 primary or secondary (GP-063, GP-070) | 16 | — |
| `gp.counter.stepFailed` | The step "{step}" didn't work: {reason}. The earlier steps are saved. | GP-063 failure | 90 | `step`, `reason` |
| `gp.counter.stepPropose` | Create the delivery | Step name | 24 | — |
| `gp.counter.stepAssign` | Assign it to you | Step name | 24 | — |
| `gp.counter.stepStart` | Start the handover | Step name | 24 | — |
| `gp.counter.takenBy` | This delivery is assigned to {name}. Reassign it first. | `DisabledReason` (GP-063) | 70 | `name` |

### 6.6 Accessibility checklist

| Check | GP-S01 | GP-S02 | GP-S03 | GP-S04 | GP-S05 | GP-S06 | GP-S07 | GP-S08 | GP-S09 | GP-S10 | GP-S11 | GP-S12 | GP-S13 | GP-S14 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Focus order defined | ✓ heading → New rental → table | ✓ focus moves to the step heading on change | ✓ model select → list → Next | ✓ alert first, then alternatives | ✓ header → next steps → lines | ✓ heading → sections | ✓ step heading each step | ✓ | ✓ checklist → findings → Mark ready | ✓ title → name field → confirm | ✓ | ✓ heading → preflight → scan field → units → Next | ✓ heading → amount → reason → Approve | ✓ heading → scan field → laptops → primary |
| Keyboard path (web) | ✓ row Enter opens | ✓ all steps by keyboard | ✓ Space toggles unit | ✓ | ✓ | ✓ row actions in menu | n/a (mobile) | n/a | ✓ (web variant) | ✓ | ✓ | ✓ every step, QR dialog and typed-name path by keyboard; the scanner is a keyboard wedge | n/a (mobile) | ✓ every step by keyboard; the scanner is a keyboard wedge |
| Accessible names / labels | ✓ | ✓ `aria-current="step"` | ✓ "GL-000233, not available: reserved 15 Nov to 30 Dec" | ✓ `role="alert"` | ✓ | ✓ | ✓ `accessibilityLabel` per control | ✓ | ✓ | ✓ | ✓ amounts read in full | ✓ "GL-000126, waiting, charger required, needs operations to waive"; "Remove GL-000236 from this handover" | ✓ amounts read in full | ✓ "GL-000124, received, charger missing" |
| Status changes announced (polite live region) | ✓ | ✓ preview updating / updated | ✓ selected count | ✓ | ✓ cancel, render | ✓ | ✓ scan result, queued, synced | ✓ | ✓ | ✓ done | ✓ | ✓ scan result, photo count, step change, line done elsewhere, scan removed | ✓ approved | ✓ scan result, received count |
| Touch targets ≥ 48dp (primary 56dp) / web ≥ 32px, primary 48px (DS-035 as amended 2026-10-30, DSC-06) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 48dp, primary 56dp | ✓ | ✓ | ✓ 48px primary | ✓ | ✓ 48px primary, 32px minimum | ✓ 48dp, primary 56dp | ✓ 32px minimum, 48px primary |
| Tokens only; contrast passes | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| State never by colour alone (icon + text) | ✓ status chips | ✓ | ✓ ineligible has text | ✓ | ✓ | ✓ overdue has text | ✓ ✓/✗ plus text; haptic; sound | ✓ | ✓ | ✓ | ✓ pending has text | ✓ ✓/✗ plus text; sound where enabled | ✓ | ✓ ✓/○ plus text |
| Reduced motion respected | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ no scan laser animation; static frame | ✓ | ✓ | ✓ | ✓ | ✓ no scan animation | ✓ | ✓ no scan animation |
| Text scales to 200% without clipping | ✓ | ✓ | ✓ | ✓ | ✓ table scrolls | ✓ | ✓ unit list wraps | ✓ | ✓ | ✓ | ✓ | ✓ unit list wraps; photo grid reflows | ✓ | ✓ list wraps |
| Errors associated with fields | n/a | ✓ | n/a | n/a | n/a | n/a | ✓ evidence count, name | n/a | ✓ | ✓ `aria-describedby` | ✓ | ✓ evidence count, name field | ✓ solo reason field | n/a |
| Scanning has a manual alternative | n/a | n/a | n/a | n/a | n/a | n/a | ✓ "Enter serial instead" | ✓ | n/a | n/a | n/a | ✓ typed serial with reason | n/a | ✓ typed serial with one-tap reason |
| A signature has a typed-name alternative | n/a | n/a | n/a | n/a | n/a | n/a | ✓ GP-047 | n/a | n/a | ✓ typed name is the only method | n/a | ✓ typed name is an equal method (GP-047) | n/a | n/a |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| GP-S01 | Table, all columns | hides "Dates" detail | hides customer column (under ID) | card list | n/a | v1.x: card list, one column | v1.x: card list |
| GP-S02 | One page: form (`form-max`) and sticky price column | same | one page, price column narrower | five-step wizard, single column, sticky primary, review step with "Change" links | n/a | n/a (web only) | n/a |
| GP-S03 | Side sheet over S02 | same | side sheet, full height | wizard step 4, list only | n/a | n/a | n/a |
| GP-S04 | Inline at the line; price column marked out of date | same | same | inline in the Units step; review step blocked | n/a | n/a | n/a |
| GP-S05 | Two columns (lines · next/deposit) | same | one column | one column, lines as cards | n/a | v1.x: one column, lines as cards | v1.x: one column |
| GP-S06 | Table | table without customer column | card rows | card rows | n/a | Due tab, card rows | Due tab, card rows |
| GP-S07 | n/a (mobile only) | n/a | n/a | n/a | n/a | one column; camera 40% height; list scrolls | camera 45% height; list below |
| GP-S08 | n/a | n/a | n/a | n/a | n/a | one column | one column |
| GP-S09 | Two columns (checks and findings · photos and AI panel); pager top right | same | one column, AI panel below findings | one column | n/a | short wizard, one question per screen | same |
| GP-S10 | n/a | n/a | n/a | n/a | one column, 44px controls | n/a | n/a |
| GP-S11 | Table with ledger beside | table + ledger below | one column | cards | n/a | n/a | n/a |
| GP-S12 | Two columns (scan · laptops; photos · one card per recipient) | same | one column | one column, sticky primary | n/a | n/a (mobile uses S07) | n/a |
| GP-S13 | n/a | n/a | n/a | n/a | n/a | bottom sheet, primary pinned | same |
| GP-S14 | Two columns (scan · laptops) | same | one column | one column, sticky primary | n/a | n/a (mobile uses S08) | n/a |

### 6.8 Offline and permission variants

For each role cell: `full` · `read-only` · `disabled (reason)` · `hidden`.

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| GP-S01 | Read (synced copy) | New rental | full | full | read-only | hidden |
| GP-S02 | Steps 1 to 4 from the replica; no reserve | Reserve, price preview | full | full | hidden | hidden |
| GP-S03 | Read (replica) | Reserve (on S02) | full | full | hidden | hidden |
| GP-S04 | No (server result) | Reserve with alternative | full | full | hidden | hidden |
| GP-S05 | Read (synced copy) | Hand over, Schedule delivery, Receive return, Schedule pickup, Cancel, Contract PDF | full | full | read-only, no money | hidden |
| GP-S06 | Read (synced copy) | Schedule pickup, Extend | full | full | read-only | hidden |
| GP-S07 | **Yes**, all steps; commands queue (CMD-016) | Share link (issuing a new link) | full | full | full for assigned actions; waiver disabled (needs operations) | hidden |
| GP-S08 | **Yes**, all steps; commands queue | none | full | full | full for assigned actions | hidden |
| GP-S09 | Record: yes. Mark ready: no | Mark ready | full | full | hidden | full for assigned INSPECT only |
| GP-S10 | No | I received this | n/a (recipient) | n/a | n/a | n/a |
| GP-S11 | Read (synced copy) | Record, Release, Propose, Approve | full (approve if not proposer) | rental-level, no approve | hidden | hidden |
| GP-S12 | **No** on the web in v1 (GP-064); "Use my phone" still shows | Scan, Add, Remove, photos, Complete, Share link, Copy link, Email it | full | full | full for assigned actions; waiver disabled (needs operations) | hidden |
| GP-S13 | **No** (online-only approval) | Approve | full (not the proposer, or solo owner) | hidden (cannot approve) | hidden | hidden |
| GP-S14 | **No** on the web in v1; "Use my phone" still shows | Scan, Receive, Inspect now | full | full | full for assigned actions | hidden |

A revoked permission while commands are queued: the queued item is rejected with `FORBIDDEN` on upload (CMD-021), stays visible in the outbox, and the physical fact is kept as a discrepancy where CMD-022 applies.

### 6.9 Instrumentation

`rental_reserved`, `reserve_conflict` (alternatives shown, alternative chosen), `contract_rendered`, `handover_started`, `handover_completed` (time from first scan, queued or not; device `web` or `mobile`), `counter_handover_started`, `use_my_phone_opened`, `hand_over_now_clicked`, `counter_scan_removed`, `counter_return_started`, `receive_return_clicked`, `ack_link_shared` (method: `share` or `copy`), `scan_carried` (carried or re-scan asked), `deposit_approved_mobile`, `new_rental_layout` (`one_page` or `wizard`), `quick_mode_reserved`, `handover_line_failed`, `acknowledgement_received` (method: `signature` or `link_ack`), `return_scanned`, `unit_marked_ready`, `deposit_released`. These feed activation and the north-star metric (PRD §8.1). No names, emails, serials or amounts in events.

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
| GPT-019 | integration | **Given** org timezone Asia/Kolkata and a line ending yesterday local time **when** the due list loads **then** the line is shown as overdue with "Schedule pickup" (amended 2026-10-30, design), which proposes a COLLECT. | GP-020 |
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
| GPT-030 | integration | **Given** an operator proposes a ₹1,200 charger deduction **when** the same operator tries to approve it **then** the result is `FORBIDDEN`. **When** the owner approves it **then** a `deposit_adjusted` entry is created. **Amended 2026-10-29, Wave 7:** (D-1, H-31) with the owner able to approve, the operator's `FORBIDDEN` carries no `solo_eligible`; the solo-owner exception is GPT-080. | GP-031 |
| GPT-031 | integration | **Given** a ₹5,000 remaining line deposit **when** two different release commands of ₹5,000 run concurrently **then** exactly one succeeds. **When** the same release command is resent **then** there is no second entry. | GP-032, §5.2 refund repeated |
| GPT-032 | integration | **Given** a wrong adjustment **when** it is corrected **then** a reversal entry exists, the original is unchanged, and `UPDATE`/`DELETE` on the ledger fails for `app_user`. | GP-033 |
| GPT-033 | integration | **Given** a reserve, an acknowledgement and a return **when** the outbox is relayed **then** 3 system emails are queued to the verified billing contact, and a rolled-back reserve produces none. | GP-034 |
| GPT-034 | integration | **Given** each role in §3 **when** it sends each command outside its permissions **then** `FORBIDDEN` is returned and audited. A technician may mark ready only on their assigned INSPECT. | §3 (all GP commands), GP-027 |
| GPT-035 | integration | **Given** org A's rental IDs **when** a user from org B sends any command in this spec with those IDs **then** the record is not found or forbidden, and no data is leaked. | GP-004, GP-019, GP-030 |
| GPT-036 | integration | **Given** a reserved rental under terms v3 with one acknowledged handover (signer Riya Sharma, method `signature`) **when** `contract.render` runs **then** the stored PDF states the terms version "3", the customer, lines, dates, rate basis, expected deposit, "accepted by Riya Sharma" and the server timestamp of the acknowledgement. **Given** no acknowledgement yet **then** it states "not accepted yet". **Given** a `draft` rental **then** `INVALID_TRANSITION`. | GP-035 |
| GPT-037 | integration | **Given** rental A reserved and accepted under terms v3 **when** v4 becomes the active template, then rental B is reserved, and A's contract is rendered again **then** A's documents are byte-identical to before (same SHA-256) and still say v3, B is pinned to v4, and no earlier revision of A changed. | GP-036 |
| GPT-038 | integration | **Given** a `contract.render` command **when** it is replayed with the same `command_id`, and again for the same rental, version and acceptance state **then** one document exists. **When** acceptance state changes **then** a new revision is added and the old one remains. A warehouse user gets `FORBIDDEN` (audited). A user of org B gets not-found. **Given** no active template **then** `TERMS_TEMPLATE_MISSING`. | GP-037, GP-035 |
| GPT-039 | e2e-web | **Given** the device is offline **when** S05 loads **then** "Contract PDF" is disabled with `common.needsConnection`. **Given** `TERMS_TEMPLATE_MISSING` **then** the error shows `gp.error.termsMissing`, and reserve, handover and return still succeed. | GP-037 |
| GPT-040 | e2e-mobile | **Given** each role on the mobile app **when** its Rentals screens are opened **then** no control for create, reserve or cancel exists for any role; owner and operations see list, detail and due read-only; warehouse sees the same with no money; a technician has no Rentals tab and a deep link shows "Not available". **Amended 2026-10-30, design:** in the v1 build, owner, operations and warehouse see the **Due** tab (GP-S06, read-only, no row actions; warehouse without money), the technician has no Due tab, the Rentals list and detail are not in the v1 navigation, and the only money control on mobile is GP-S13 opened from Today. | GP-038 |
| GPT-041 | e2e-web | **Given** operations on web **when** they open `/rentals/new` **then** the wizard loads. **Given** warehouse and technician **when** they open `/rentals/new` **then** the Not available page shows, and a direct `rental.createDraft` call returns `FORBIDDEN`. | GP-038 |
| GPT-042 | e2e-web | **Given** a model with units in `available`, `inspection`, `repair`, `retired`, `lost`, readiness not passed, and one reserved 15 Nov to 30 Dec **when** the picker opens for 1 Nov to 31 Jan **then** all units are listed, only the available ones are selectable, and each other unit shows its reason as text, including the rental ID and dates for the reserved one. | GP-039 |
| GPT-043 | e2e-web | **Given** a preview for 1 Nov to 31 Dec at ₹1,500/month **when** the end date changes to 31 Jan **then** the previous figures are marked out of date, "Reserve" is disabled with `gp.preview.stale` until the new preview (₹4,500 per line) arrives, and a polite live region announces "Updating price…" then the result. | GP-040 |
| GPT-044 | e2e-web | **Given** operator A's reserve loses a race on line 2 **when** `RESERVATION_CONFLICT` returns **then** the alert "No units were reserved" stays, line 2 shows its reason, alternatives are listed, entered data is kept, choosing an alternative replaces only line 2 and re-runs the preview, and the retried reserve (new `command_id`) succeeds. **Amended 2026-10-30, design:** the conflict is shown on the same page (no navigation) at line 2 with at most 3 alternatives labelled "Use this one" and `role="alert"`; the price card is marked out of date and Reserve is disabled with `gp.conflict.resolveFirst` until line 2 is resolved; **given** no alternative **then** `gp.conflict.noAlt` and a "Free from {date}" suggestion computed from the replica show, and choosing it changes the dates and re-runs the preview. | GP-041, GP-004 |
| GPT-045 | unit | **Given** the command registry, the permission matrix and the spec set **when** they are searched for `rental.confirm` **then** there is no match, and `rental.reserve` is the only command whose success sets `reserved` from `draft`. | GP-042 |
| GPT-046 | integration | **Given** scenario #2 at handover level: warehouse user W completes handover H (unit U) offline, and the same `handover.complete` is uploaded **twice** **when** the second upload carries the same `command_id` **then** the original result is returned. **When** a second device uploads it with a different `command_id` and identical facts **then** the original result is returned without a discrepancy. **When** the facts differ (another actor or unit) **then** `INVALID_TRANSITION` and one `custody_fact_rejected` discrepancy. In all cases exactly **one** custody movement and one `out` transition exist for U. | GP-043, GP-015, GP-019 |
| GPT-047 | e2e-mobile | **Given** a DELIVER for 20 laptops **when** 12 are scanned and the app process is killed, then reopened **then** the stepper opens on the same action at Scan with 12 restored ("Picked up where you left off"), no unit is asked for again, and scanning the remaining 8 enables Next. Repeat with the phone offline for the whole run. | GP-044 |
| GPT-048 | integration | **Given** a DELIVER with 3 lines whose per-line `handover.complete` commands upload together and line 2 is rejected `STALE_STATE` **when** the server processes them **then** lines 1 and 3 have custody movements and `out`, line 2 has none and a `custody_fact_rejected` discrepancy, the action stays `executing`, and the device shows `gp.handover.lineFailed` for line 2 only. | GP-045, GP-015 |
| GPT-049 | e2e-mobile | **Given** the scan step **when** a correct serial and then a wrong one are scanned **then** each result is reported by text, a haptic call and a sound call (distinct patterns for mismatch); with sound off, text and haptic remain; in a greyscale screenshot the mismatch is still identifiable by text and icon; the mismatch text names both the scanned and expected unit. | GP-046, GP-010 |
| GPT-050 | e2e-mobile | **Given** the acknowledgement step **when** the recipient chooses "Type full name instead" and types "Riya Sharma" **then** the movement records method `signature` with signer name and kind `typed`, identical to the drawn path's output shape; the whole step is completed with a screen reader and no drawing. **Amended 2026-10-30, design:** on the staff phone and on the web the typed path shows the unticked "I confirm this is my signature" checkbox and the confirm button stays disabled until it is ticked; the name field is empty on open (never pre-filled); the button reads "I received these 2 laptops" for a recipient with 2 laptops. | GP-047, GP-016 |
| GPT-051 | e2e-mobile | **Given** the phone is offline **when** a handover is completed **then** the unit shows its last server-confirmed custody and state plus "Saved on this phone" (amended 2026-10-30, design; a copy test finds no other queued wording in `gp.*`), is not shown as `out` or acknowledged, and changes to "Synced" and the new state only after upload; a rejected line shows "Not accepted: {reason}". | GP-048 |
| GPT-052 | integration | **Given** a reserved rental **when** DELIVER is proposed **then** the action is `approved` with approver `system`, reason `reserved_rental` and an `auto_approved` event with the policy version. **Given** an active rental **when** COLLECT or RETURN is proposed **then** the reason is `active_rental`. | GP-049, GP-009, GP-021 |
| GPT-053 | e2e-web | **Given** the extensions route is registered **when** operations open the due list **then** each row offers "Extend" opening that flow with the rental and line preselected; warehouse sees no "Extend". **Given** the route is not registered **then** "Extend" is not shown. | GP-050 |
| GPT-054 | integration | **Given** an overdue line **when** its unit is scanned in **then** the row leaves the due list with no other action. **Given** the database and API **when** inspected **then** no due-list table exists and no endpoint exists to assign, comment on, snooze or dismiss a row. | GP-051, GP-020 |
| GPT-055 | e2e-web | **Given** an active acknowledgement link **when** it is opened at 360 px **then** the page shows model, serial, accessories, terms version and a way to read the terms; "I received this" is disabled until a full name is entered; after confirming, only "Thank you. Your receipt is recorded." shows and no other data; reopening shows `gp.ack.invalid`. | GP-052, GP-016, GP-018 |
| GPT-056 | integration | **Given** a `handover_ack` link **when** `handover.acknowledge` is submitted with an empty name **then** `VALIDATION_FAILED` and the use is not consumed (LNK-025). **When** two submissions with names race **then** exactly one commits (LNK-024), and one custody movement exists. **Given** a link for handover H **when** it is used on handover H2 **then** `LINK_INVALID`. | GP-052, GP-017 |
| GPT-057 | a11y | **Given** the wizard (S02 to S04) on web, and the stepper (S07) on iOS and Android with screen readers **when** the user moves between steps **then** focus lands on the new step's heading, "Step n of N: name" is announced, scan and preview results are announced in a polite live region, all steps are reachable by keyboard (web), and axe reports no violations at 200% text. | GP-053 |
| GPT-058 | e2e-mobile | **Given** a unit in `inspection` with one open `accessory_missing` discrepancy and one undecided finding **when** S09 opens **then** "Mark ready" is disabled and the blockers are listed as visible text, each linking to the discrepancy or finding that clears it (amended 2026-10-30, design). **Given** an AI flag **then** it appears only in the "AI suggestion" panel and does not clear any blocker. A technician sees "Mark ready" only on their assigned INSPECT. | GP-054, GP-027 |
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
| GPT-070 | e2e-web | **Given** a `reserved` rental **when** an owner chooses "Hand over" (labelled "Hand over now" before 2026-10-30) **then** three commands are sent with distinct `command_id`s (`action.propose` auto-approved with reason `reserved_rental`, `action.assign` to the owner with the SA-035 due time, `action.start`) and GP-S12 opens. **Given** `action.assign` is rejected **then** `gp.counter.stepFailed` names the step, the proposed action is kept, and Retry sends only the assign. **Given** a line with an open DELIVER assigned to Meera **then** "Hand over now" is disabled with `gp.counter.takenBy` and no takeover happens. | GP-063, GP-009 |
| GPT-071 | e2e-web | **Given** the web counter handover **when** the network is cut **then** actions are disabled with "Needs connection", nothing is queued, and "Use my phone" is offered. **Given** 3 of 4 photos `stored` and the 4th uploading **then** "Complete" waits and `handover.complete` is not sent until the 4th is `stored`. **Given** the organization mandates a video **then** Complete is unavailable with `gp.counter.needsVideo`, and a forced `handover.complete` returns `EVIDENCE_MISSING`. | GP-064, GP-013, GP-014 |
| GPT-072 | e2e-web | **Given** a handover on the web with 2 of 3 units scanned and 2 photos `stored` **when** "Use my phone" opens **then** the QR and link are exactly `https://<domain>/open/action/<actionId>` with no token or personal data. **When** a signed-in user with permission opens it on the phone **then** the app opens the stepper with the synced scans and photos and resumes at the first incomplete step; **when** the phone completes line 1 **then** the web shows "Handed over on another device"; a repeated completion from the web returns the original result with one custody movement. **Given** a signed-out phone **then** sign-in runs first; **given** a user without permission **then** SHL-S09 (403) shows; **given** a browser without the app **then** the neutral page shows no data. | GP-065, GP-043, GP-044 |
| GPT-073 | e2e-web | **Given** quick mode opened from ONB-S10 **when** the operator completes it **then** the commands go in the order `customer.create`, `recipient.create`, `pricePolicy.create`, `rental.createDraft`, `rental.reserve` (with `preview_hash`), no hold exists before reserve, units default to the lowest-numbered eligible ones with a working "Change units", an ineligible unit shows its reason, a changed date marks the price out of date and disables Reserve, a lost race shows GP-S04 alternatives, a changed policy returns `PRICE_CHANGED`, and the mobile app has no entry to it. | GP-066, GP-003, GP-040, GP-041, GP-056 |
| GPT-074 | e2e-mobile | **Given** a DELIVER of 20 laptops **when** the handover scan starts **then** the scan opens `continuous`, 20 scans need no tap between them, each is persisted before feedback, a wrong unit gives the mismatch result and the control stays open, killing the app at scan 12 restores 12 (GPT-047), and after the 20th the control closes and announces "20 of 20 scanned". **Given** the header Scan control **then** it opens `single`. **Amended 2026-10-30, design:** **given** a COLLECT of 3 laptops **when** the return scan starts **then** it opens `continuous`, records `return.scanIn` per scan with no tap between, and closes after the 3rd with "3 of 3 scanned". | GP-067, GP-044, GP-046 |
| GPT-075 | e2e-mobile | **Given** the handover stepper and the web counter handover **when** they open **then** the preflight of EVD-030 (time cost and storage result) shows before step 1, blocks nothing the rules allow, and does not show again after the first unit is scanned. **Amended 2026-10-30, design:** the preflight is one line at the top of the first step (handover, return and counter handover), and reaching the first scan needs no tap on it. | GP-068, EVD-030 |
| GPT-076 | a11y | **Given** GP-S12 **when** it is walked with the keyboard only (typed serial, typed name, QR dialog), with a screen reader, and at 200% text **then** focus lands on each step's heading, "Step n of 3: name" is announced, scan results, photo counts and line completion are announced politely, axe reports no violations, and the whole handover completes without a pointer or a camera. | GP-053, GP-062 |
| GPT-077 | integration | **Given** owner, operations, warehouse (assigned and not assigned), technician, a revoked permission mid-run, and a user of org B **when** each opens GP-S12 or sends its commands **then** owner and operations succeed, warehouse succeeds only for an assigned action and cannot waive, technician and the unassigned warehouse user get `NotAvailable` / `FORBIDDEN` (audited), the revoked user's next command is `FORBIDDEN`, and org B finds nothing. | GP-062, GP-064 |
| GPT-078 | e2e-web | **Given** a web handover completed on a desk **and** a duplicate `handover.complete` for the same line sent by the app with another `command_id` **when** the server processes both **then** exactly one custody movement exists with the signed-in web user as delivering staff, the second returns the original result with no discrepancy, and the contract PDF (GP-035) shows "accepted by" the typed name and its server time. | GP-015, GP-016, GP-043 |
| GPT-079 | visual | **Given** GP-S12 in loading, populated, offline, rejected (mismatch, evidence, accessory), conflict (done elsewhere) and disabled-with-reason (`needsVideo`, waiver) states **when** snapshots are taken at web xl/md/sm and in `en-IN` and `ta-IN` **then** they match the baselines and nothing is clipped. | GP-062, GP-064, GP-065 |
| GPT-080 | integration | **Given** an org with one owner and one warehouse user and a ₹1,200 deposit adjustment proposed by the owner **when** the owner approves without `soloApproval` **then** `FORBIDDEN` with `separation_of_duties` and `solo_eligible: true`; **with** a 9-character reason **then** `VALIDATION_FAILED`; **with** a valid reason and `confirmed` **then** one `deposit_adjusted` entry exists and the approval is flagged `self_approved` with the reason and eligible count 1. **Given** a second active owner **then** `FORBIDDEN` without `solo_eligible`. (Wave 7; D-1, H-31) | GP-031 |
| GPT-081 | e2e-web | **Given** operations at 1280 px **when** `/rentals/new` opens **then** one page shows the sections Customer, Who receives, Dates and rate basis and Laptops beside a sticky price column whose primary reads "Reserve for ₹13,500.00" with "excl. GST" beside it and the deposit shown apart; 3 laptops chosen by model and count are the 3 lowest-numbered eligible units; "Change laptops" opens the S03 side sheet with them selected; changing the end date marks the figures out of date and the primary reads "Updating price…" and is disabled until the new preview arrives; Reserve sends `rental.createDraft` then `rental.reserve` with the shown `preview_hash`; no reservation exists before Reserve; no review page is shown. **Given** 600 px **then** the five-step wizard shows, ends on a review step with a "Change" link per section, and sends the same commands in the same order. | GP-069, GP-003, GP-040, GP-056 |
| GPT-082 | e2e-web | **Given** an owner **when** S05 opens for a `reserved` rental starting tomorrow **then** the primary is "Hand over" and "Schedule delivery" is secondary; starting in 5 days **then** "Schedule delivery" is primary. **Given** an `active` rental with an overdue `out` line **then** "Receive return" is primary and "Schedule pickup" secondary; with every line due in 20 days **then** "Schedule pickup" is primary; for a user without `return.scanIn` **then** "Receive return" is absent. **Given** an active rental with one line still `reserved` **then** "Schedule delivery" stays a secondary. Warehouse sees none of them. **Given** the `gp.*` catalog **when** a copy lint runs **then** no string contains `DELIVER`, `COLLECT`, `RETURN` or `INSPECT`. | GP-070, GP-020 |
| GPT-083 | e2e-web | **Given** an `active` rental with 4 overdue `out` lines (GL-000123…126) **when** operations chooses "Receive return" **then** `action.propose` (RETURN, `active_rental`), `action.assign` to that user with the SA-035 due time and `action.start` are sent with distinct `command_id`s and GP-S14 opens. **When** GL-000123 and GL-000124 are scanned (no tap between, `continuous`) **then** two `return.scanIn` commit, each laptop's custody moves to the warehouse and its state is `inspection`; scanning GL-000140 shows "Wrong unit. GL-000140 isn't on this return." and records nothing; "Receive 2 laptops" stays disabled until both laptops' accessories are answered; marking GL-000124's charger "Missing" creates one `accessory_missing` discrepancy and no ledger entry. **Then** the receipt reads "2 of 4 received. 2 still out.", GL-000125 and GL-000126 stay `out`, the RETURN stays `executing`, no deposit entry exists, and "Inspect now" opens GP-S09 for GL-000123 with "Laptop 1 of 2". **Given** a line with an open COLLECT assigned to Meera **then** it is not taken over. **Given** the network is cut **then** actions are disabled with "Needs connection", nothing is queued and "Use my phone" is offered. **Given** a technician, a warehouse user on an action not assigned to them, and a user of org B **then** `NotAvailable` / `FORBIDDEN` (audited) and not-found. | GP-071, GP-022, GP-023, GP-024, GP-067 |
| GPT-084 | integration | **Given** a DELIVER with lines L1, L2 (recipient Riya Sharma) and L3, L4 (Kabir Mehta), each with `handover.complete` committed **when** Riya confirms once on the typed path **then** two `handover.acknowledgeOnDevice` commands arrive with distinct `command_id`s and identical signer name, method `signature`, kind `typed` and client time; exactly two acknowledgements and two custody movements (delivering staff → Riya) exist, one per line, each with its own server time; no acknowledgement or movement row references two lines. **When** one of them is replayed **then** the original result returns and no third row exists. **When** Kabir confirms and his L4 command is rejected `STALE_STATE` **then** L3's acknowledgement and movement commit, L4 has none and a `custody_fact_rejected` discrepancy (CMD-022), and the screen shows L4 "Not accepted: {reason}" with "Review". | GP-073, GP-016, GP-043, GP-045 |
| GPT-085 | e2e-web | **Given** Kabir Mehta (2 laptops) is not at the desk **when** "Share link" is chosen **then** `link.issue` issues two `handover_ack` links, one per line, the browser share sheet opens with both in one text (where unsupported, both are copied and "Copied" is announced), and the line "Works once, until {date}. Share it only with Kabir Mehta." shows; no message field exists; no share target is stored (API and DB assertion); each link opens only its own handover (GPT-016); a used or revoked link shows its state instead of the buttons; both laptops show "Waiting for Kabir Mehta to confirm". **Given** the mobile app offline **then** issuing is disabled with "Needs connection", and a link issued earlier in the same step can still be shared. | GP-074, GP-017, GP-018 |
| GPT-086 | e2e-mobile | **Given** a handover batch with 2 of 4 laptops scanned **when** "Type serial instead" opens **then** only the 2 expected, unscanned laptops are offered, no reason is pre-selected, there is no free-text field, and the confirm control reads "Label can't be scanned · use GL-000126"; tapping it records reason `label unreadable` and method `manual`. A laptop not on the action is not offered. The same holds on the web counter handover's "Enter serial instead". | GP-011 |
| GPT-087 | e2e-mobile | **Given** a handover **when** a laptop's accessories open **then** each item shows "Packed" and "Missing", nothing selected, no "all present" control, and Next stays disabled until every item is answered; **given** a return **then** the words are "Came back" and "Missing" with the same rules; "2 of 3 checked" is announced politely. The same holds on GP-S12 and GP-S14 (e2e-web). | GP-072 |
| GPT-088 | e2e-mobile | **Given** a warehouse user with an assigned DELIVER for GL-000126 **when** they scan GL-000126 from Today by camera and tap "Hand over this laptop" 30 s later **then** `action.start` (if needed) and one `handover.scanOut` (method `scan`, client time = the tap) are queued, the stepper opens with GL-000126 "Scanned", and the scan is persisted before feedback; before the tap no command exists (lookup records nothing). **When** the tap comes 121 s after the scan, or after the app was restarted, or the lookup was typed, or another user signed in meanwhile **then** nothing is carried and the stepper asks "Scan GL-000126 again to start." **Given** "Receive this laptop" on a COLLECT **then** the same rules apply with `return.scanIn`. A carried serial still gets the local and server checks (GP-010). | GP-075, GP-010, GP-044 |
| GPT-089 | e2e-mobile | **Given** an offline handover of 4 laptops **when** the receipt shows **then** it reads "4 waiting · 0 synced · 0 not accepted" and no line says "handed over" or "With Riya Sharma"; **after** sync with one line rejected **then** "3 synced · 1 not accepted" and that line shows "Not accepted: {reason}" with "Review". **Given** the web counter handover **then** the receipt shows per recipient the laptops, photos stored, "Signed (typed) {time}" or "Waiting for Kabir Mehta to confirm", and the contract link. **Given** a return with a missing charger **then** "Problems to check", "No charge is made." and the partial count show. **Given** any receipt **then** no `PlanBanner` or `UpgradeSheet` is rendered (DS-052); the workspace's first handover adds "You're set up." | GP-076, GP-048 |
| GPT-090 | e2e-web | **Given** a return of 2 laptops and GL-000124 with an open discrepancy, an undecided AI finding and a failed check **when** its inspection page opens **then** "Mark ready" is disabled, each blocker is a link to the discrepancy, to the finding in the AI panel and to "Start repair", the AI finding sits only in the AI panel after the human findings, and the pager reads "Laptop 1 of 2 · Next" and opens GL-000123. | GP-054 |
| GPT-091 | e2e-mobile | **Given** a ₹1,200 deposit deduction proposed by operations **when** the owner opens Today **then** "Needs your approval" lists it and GP-S13 shows the amount, the ₹10,000 held apart, the reason, the linked problem, the proposer and time, and "Approve ₹1,200.00"; tapping it creates exactly one `deposit_adjusted` entry; no Reject control exists. **Given** the phone offline **then** Approve is disabled with "Needs connection" and nothing is queued. **Given** a solo owner who proposed it **then** Approve opens `ConfirmDangerous` with the 10 to 200 character reason. **Given** the same approval sent from the web and the phone at once **then** one entry exists (GP-032). Warehouse has no row; org B finds nothing. | GP-077, GP-031, GP-032, GP-055 |
| GPT-092 | integration | **Given** an `executing` DELIVER whose line L has an accepted scan S1 and no `handover.complete` **when** `handover.removeScan` (S1) commits **then** exactly one removal record and one `scan_removed` action event exist, S1 is unchanged, no custody movement row was added, the asset state is unchanged, and L is derived "waiting"; `UPDATE` and `DELETE` on scan and removal records fail for `app_user`. **When** the same command is replayed, or a new command removes S1 again **then** the original result returns and no record is added. **When** `handover.complete` for L is sent **then** `INVALID_TRANSITION`. **When** L is scanned again (S2) and S1's removal is sent again with a new `command_id` **then** the original result returns and S2 stays scanned; a removal naming a scan of another line returns `VALIDATION_FAILED`. **When** L's `handover.complete` commits **then** removing S2 returns `INVALID_TRANSITION` and nothing changes; the same after the acknowledgement, and on a `completed` DELIVER. A technician and a warehouse user not assigned get `FORBIDDEN` (audited); a user of org B gets not-found. | GP-078, GP-019 |
| GPT-093 | integration | **Given** line L scanned on the web and the same line's `handover.complete` queued offline on a phone (GP-065) **when** the web removal commits first and the phone uploads afterwards **then** the phone's command is rejected `INVALID_TRANSITION` with one `custody_fact_rejected` discrepancy and no custody movement for L. **When** the order is reversed **then** the removal returns `INVALID_TRANSITION` and L has exactly one custody movement. **Given** a removal on the web **when** the phone opens the action **then** L shows "Waiting" and is not restored as scanned. | GP-078, GP-044, GP-043 |
| GPT-094 | e2e-web | **Given** GP-S12 with 3 laptops scanned **when** "Remove" is pressed on GL-000236 **then** no confirm dialog opens, the row returns to "Waiting", "GL-000236 removed from this handover. Scan it again if it goes out." is announced politely and the action timeline shows "Removed from this handover" with the user and time. **Given** Kabir Mehta had already typed his name and ticked the checkbox in his card **then** the card is cleared and shows "The list changed. Kabir Mehta needs to confirm again." **Given** a completed line, or the network is cut **then** Remove is absent or disabled with "Needs connection". | GP-078 |
| GPT-095 | e2e-web | **Walk-through (one delivery, 4 laptops, 2 recipients, one wrong scan undone before signing).** **Given** a `reserved` rental with L1 GL-000231 and L2 GL-000232 for Riya Sharma, L3 GL-000234 and L4 GL-000236 for Kabir Mehta, and a 4-photo policy **when** operations chooses "Hand over", wedge-scans GL-000231 and GL-000232, the wedge then reads the box label of GL-000236 while GL-000234 is in hand (accepted, L4 is on the action), presses "Remove" on GL-000236, scans GL-000234 and then GL-000236, answers every accessory "Packed", stores 16 photos, Riya and Kabir each confirm once on the typed path with the checkbox, and "Complete 4 handovers" is pressed **then** the server holds exactly: 5 accepted `handover.scanOut` records, **1 removal record** (`scan_removed`, for L4's first scan), 4 lines scanned, 4 `handover.complete`, **4 acknowledgements** (2 signed Riya Sharma, 2 signed Kabir Mehta, one per line), and custody movements of exactly one per laptop per step: 4 warehouse → delivering staff (GP-015) and **4 delivering staff → recipient** (GP-016), 8 movement rows in total and none for the removed scan; the row counts of the scan, removal, acknowledgement and movement records only grew and **no row was deleted or updated** (statement audit; `UPDATE`/`DELETE` fail for `app_user`); all 4 assets are `out` with their recipients; the DELIVER is `completed` (SA-063); and a later removal on any line returns `INVALID_TRANSITION`. | GP-078, GP-073, GP-062, GP-015, GP-016, GP-019 |
| GPT-096 | a11y | **Given** GP-S02 at `md`+ (one page) and below `md` (wizard), GP-S14 on the web, and GP-S13 on Android with TalkBack **when** each is walked by keyboard (web) or screen reader and at 200% text **then** focus order matches §6.6, the price update and the conflict are announced, GP-S14 scan results and the received count are announced, GP-S13's amounts are read in full, targets meet DS-035, axe reports no violations, and GP-S13 renders in `en-IN` and `hi-IN` without clipping. | GP-069, GP-071, GP-077, GP-053 |
| GPT-097 | integration | **Given** an org with one owner and one warehouse user and a deposit adjustment proposed by the owner **when** the owner calls `deposits.pendingAdjustments` **then** it is returned once with `solo_eligible: true`; the warehouse user gets nothing. **Given** an operations proposer and the owner **then** the owner gets it with `solo_eligible: false` and the proposer does not. **Given** a second owner accepts an invite after the read **when** the first owner sends `deposit.adjust.approve` with `soloApproval` **then** `FORBIDDEN` without `solo_eligible` and no `deposit_adjusted` entry exists. Amounts are absent for a viewer without `finance.read`; org B gets nothing; the read writes no row. (amended 2026-12-01, integration) | GP-079, GP-031 |
| GPT-098 | integration | **Given** line L with an accepted scan S1, its accessories answered "Packed", 4 stored photos and a condition record **when** `handover.removeScan` (S1) commits and L is scanned again (S2) **then** `handover.complete` for L is rejected `EVIDENCE_MISSING` (or `ACCESSORY_UNRESOLVED` when the policy needs no photos) until new accessory answers, condition record and photos are made after S2; the records made before the removal are unchanged, linked to S1 and not counted; after the new records `handover.complete` commits once. **Given** GP-S12 after S2 **then** L's accessory and condition steps show as not done. (amended 2026-12-01, integration) | GP-080, GP-078 |
| GPT-099 | integration | **Given** org timezone Asia/Kolkata **when** `return.scanIn` commits for L1 with return time 2026-12-31T18:00Z (23:30 IST) and for L2 at 2026-12-31T19:00Z (00:30 IST, 1 Jan) **then** L1's `returned_on` is 31 Dec and L2's is 1 Jan, each set in the movement's transaction; an unreturned L3 has none; an `UPDATE` that changes a set `returned_on` fails; a replayed `return.scanIn` leaves it unchanged; `billing.postDuePeriods` uses it as r (RBT-022). (amended 2026-12-01, integration) | GP-081, GP-024 |
| GPT-100 | e2e-web | **Given** an owner drafting a rental with one `monthly` line of 3 periods at `md`+ **when** the preview returns **then** a collapsed "Billing schedule" line "3 monthly bills, first on {date}" shows under the price summary and expands to the 3 periods and post dates of the same preview; changing dates marks it stale with the price and updates both; no extra page appears before Reserve. **Given** the narrow wizard **then** it shows on the review step. **Given** only weekly lines **then** it is absent; **given** an operations user without `finance.read` **then** it is hidden. (amended 2026-12-01, integration) | GP-082, GP-069 |
| GPT-101 | integration | **Given** two organizations with rentals R-1042 and R-1051 and a unit `GL-000233` on R-1051 **when** an operator of org A searches `R-10`, then `gl-0002`, then `R-10` with the status filter `active`, then a term matching nothing **then** the results are R-1042; R-1051; R-1042 only when active; and the `gp.list.emptyFiltered` state; org B's rentals never appear, and the call is a server read with paging. | GP-083 |
| GPT-102 | integration | **Given** org timezone Asia/Kolkata and a device clock 20 minutes ahead of the server **when** a return is scanned offline at phone time 2026-12-31T18:25Z (server-corrected 18:05Z, 23:35 IST) and syncs at 2027-01-01T01:00Z **then** `returned_on` is 2026-12-31 and the movement also holds the server commit time; **given** a phone clock 3 hours ahead that corrects to a time after the commit time **then** the stored return time equals the commit time and never exceeds it; **given** an unknown offset **then** the same cap applies. | GP-081 |
| GPT-103 | integration | *(v1.x)* **Given** an active link of purpose `recipient_device_page` for a unit out on rental R-1042 **when** the recipient sends `return.request` twice with the same `command_id` **then** exactly one COLLECT or RETURN exists in `requested` with origin `link_request`, no custody movement, charge or asset-state change exists, and a second request with a new `command_id` returns `DUPLICATE_OPEN_ACTION`; **given** a revoked link **then** `LINK_INVALID`. | GP-084 |

Coverage notes:
- Happy paths and failure paths: GPT-001…035 (domain), GPT-036…062 (contract, UI, handover robustness).
- Offline behaviour: GPT-009, GPT-013, GPT-047, GPT-051, GPT-061.
- Revoked permission: GPT-034, GPT-061.
- Tenant isolation: GPT-035, GPT-038, GPT-056.
- §5.2 scenarios: #1 GPT-004; #2 GPT-046 (with CMT-012); #3 GPT-009, GPT-021, GPT-049; #4 GPT-022, GPT-062; #10 GPT-031; #11 GPT-016, GPT-017, GPT-055, GPT-056.
- UI states from §6.4: GPT-039, GPT-040, GPT-042…044, GPT-050, GPT-051, GPT-055, GPT-058, GPT-059, GPT-060, and for GP-S12 GPT-079.
- Wave 7 (GP-062…068 and the amended GP-009, 010, 011, 013, 014, 015, 016, 043, 044, 053): GPT-068…079. Offline: GPT-071, GPT-072. Revoked permission and tenant isolation: GPT-077.
- Design 2026-10-30 (GP-069…078 and the amended GP-011, 016, 020, 038, 041, 044, 047, 048, 054, 062, 063, 067, 068): GPT-081…096 plus the adjusted GPT-019, 040, 044, 050, 051, 058, 070, 074, 075. Offline: GPT-083, GPT-085, GPT-089, GPT-091, GPT-093, GPT-094. Permission and tenant isolation: GPT-083, GPT-091, GPT-092. Custody append-only: GPT-084, GPT-092, GPT-093, GPT-095 (the walk-through).

Tools: Vitest, Testcontainers, Playwright (web), Maestro (mobile), axe (a11y), Playwright screenshots (visual).

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| GP-OQ-01 | Acknowledgement link lifetime | 72 hours | |
| GP-OQ-02 | Default acknowledgement method per org | On-device signature; link as fallback | |
| GP-OQ-03 | Deposit allocation across lines when entered as one amount | Equal split, editable before recording | |
| GP-OQ-04 | Is the return day billable when returned after a cut-off hour? | Billable if returned after 18:00 org time (configurable) | |
| GP-OQ-05 | Number of alternatives shown on conflict | 5 | 2026-10-30 (design, SC-GP-03): the server returns up to 5 (GP-005); the page shows up to 3 inline (GP-041) |
| GP-OQ-06 | ADR-0001 review question (founder): explain why the exclusion constraint is safe at `READ COMMITTED` | — | |
| GP-OQ-07 | Who "accepts" the terms: the first recipient who acknowledges (as in the prototype, "accepted by Riya Sharma"), or an authorised contact of the customer before dispatch? | The first handover acknowledgement of the rental records acceptance (GP-035). A pre-dispatch customer sign-off is a later option. | |
| GP-OQ-08 | Does the approval point "cancellation after reservation" (WSP-023) apply to `rental.cancel` of a `reserved` rental? GP-007 says it cancels directly. | Yes when the point is on: cancel becomes a proposal needing a second user. Needs a change to GP-007 once decided. Wave 7 note (D-1, H-31): if it becomes a proposal, its approval is one more `*.approve` and follows WSP-053..055, so a solo owner can still cancel with a reason and the `self_approved` flag instead of being blocked. | |
| GP-OQ-09 | A second `handover.complete` for the same line with different `command_id` and identical facts: silent success, or also a discrepancy? | Silent success, no discrepancy (GP-043). Different facts always create one. | |
| GP-OQ-10 | A warehouse user at the customer's door finds the charger missing. Can they request a waiver (offline), or must operations waive before the trip? | Operations waives online beforehand or the line waits; warehouse sees "Needs operations to waive". Revisit after field feedback. | |
| GP-OQ-11 | Who writes and versions the terms template text in P0? | One platform default template (with org name and address) seeded in code, versioned by release. Per-org editing is CFG-02 (P1). | |
| GP-OQ-12 | One acknowledgement link per handover (= per line), or one per recipient covering their units? | Per handover (matches GP-017 and LNK-008). A "send all links" button sends one per recipient email. | 2026-10-30: kept per line. The on-device confirmation is once per recipient (GP-073) and "Share link" shares that recipient's per-line links in one share text (GP-074); a single link per recipient would change GP-017 and LNK-008 and is not proposed |
| GP-OQ-13 | Maximum units in one batch scan | 100 per action (tested at 20, GP-044) | |
| GP-OQ-14 | Contract PDF language | English only in P0; Hindi when ADR-0016 ships it | |
| GP-OQ-15 | May operations create COLLECT from the due list on mobile? | No in P0: the mobile due list is read-only; creating is on web (online-only command) | |
| GP-OQ-16 | Is `continuous` also the default for the return scan (GP-S08)? | Yes, same reasoning for a batch of returns; decide after field feedback. GP-067 applies to handover only | Yes (2026-10-30, design, GP-C8): GP-067 amended for GP-S08 and GP-S14 |
| GP-OQ-17 | May a `warehouse` user run GP-S12 on the web for an assigned DELIVER? | Yes, with the same limits as mobile (no waiver, no money) | |
| GP-OQ-18 | Which signature method is selected first on the web, where drawing with a mouse is poor? | Typed name first when the device has no touch input; both stay reachable (GP-047) | |
| GP-OQ-19 | Video capture on the web counter handover | Not in v1 (photos only, GP-064). A video-mandating organization uses "Use my phone". Revisit in v1.x with the browser multipart spike | |
| GP-OQ-20 | The QR link `/open/action/:actionId`: is the action id enough, or should it be an opaque code like `/q/<public_code>` (H-12)? | The id is not a secret and the link grants nothing: the server checks `can()` and scope on every call. Keep the id. Revisit if the id format leaks anything | |
| GP-OQ-21 | May the mobile stepper also remove a scan that has synced (GP-078)? | Not in v1. On mobile a scan still `queued` is local; a synced one stays until the line completes or the job is reassigned. Revisit with field feedback | |
| GP-OQ-22 | How is a pending deposit adjustment rejected? No `deposit.adjust.reject` is registered, so GP-S11 and GP-S13 offer no Reject (GP-C12 asked for one) | Founder and rental-finance to decide; if added it is an online-only money command with a reason code and `ConfirmDangerous` (SA-058 pattern) | |
| GP-OQ-23 | Should a scan removal (GP-078) carry a reason code? | No in v1: the removal record names actor, time and the removed scan; the window closes at `handover.complete`, before any custody moves | |
| GP-OQ-24 | Should the manual-scan reason list grow beyond `label unreadable` (components §14 draws "Label missing" and "Label damaged")? | Not in v1; each new value is a vocabulary addition (movement method `manual` with reason) | |
| GP-OQ-25 | Which clock gives an **offline** return its return time and so its `returned_on` (GP-022, GP-081): the phone's scan time or the server's commit time? The two differ when a return syncs after midnight, and the date decides whether a monthly period is billed (RBS-021) | An offline return's `returned_on` is the phone's scan time corrected by the measured device-to-server clock offset (as CMD-038 does for ages), and never later than the server commit time (GP-081, GPT-102). The server commit time is kept beside it on the movement | Decided (founder, 2026-12-01) |
| GP-OQ-26 | How is a wrongly accepted **return** scan corrected on the web counter (GP-S14)? GP-078 covers handover only; a `return.scanIn` has already moved custody and set `returned_on`, so it cannot be removed the same way | No undo in v1: the scan path needs the physical label and the typed path needs the reason of GP-011, so the case is rare; the laptop stays `inspection` and cannot pass GP-S09 if it is not on the bench. A v1.x online-only `return.correct` command (custody gate, reason required, owner or operations) would append a reversing movement and a correction record, never edit the original. Founder to decide whether v1 needs it | Decided (founder, 2026-12-01): proposed default |
| GP-OQ-27 | Who reads the platform terms template `TERMS_V1` (`terms-2026-12`) before the first real contract, and does a real organization wait for that read? | A lawyer reads it before any real contract; test and demo organizations may use it earlier. Release gate recorded as PLAN H-40; the wording changes only as a new terms version (GP-036). | |
| GP-OQ-28 | What is the rental business ID (GP-083, style `R-1042`) and how do notices use it? The reservation, handover and return notices carry an interim reference, `R-` plus the first 8 characters of the rental uuid (`rentalRefInterim`), which staff do not see anywhere | Switch the notice payload to the rental business ID when it lands; until then the interim value is documented in `docs/explainers/notices.md` §5 and §8 | |
| GP-OQ-29 | Make the `handover.*` warehouse cells `assigned` in Appendix A? Today `handover.scanOut`, `handover.recordCondition` and `handover.complete` are checked for a warehouse user through the `action.start` assigned scope (GP-OQ-17), borrowed in `lockExecutingDeliver` | Open. Until decided, the matrix is unchanged and the borrow stays; the cells become `assigned` so the check reads the permission it guards | |
| GP-OQ-30 | Rejection reason-code vocabulary (agent-proposed, founder to confirm): is `wrong_amount`, `not_justified`, `duplicate`, `withdrawn` the right closed list for `deposit.adjust.reject` (GP-OQ-22)? | Keep the four values; a new value is a new migration of the CHECK on `finance.deposit_adjustment_decision.reason_code` and a contract change | |
| GP-OQ-31 | Closed lists for the inspection checklist and finding types (agent-proposed, founder to confirm). Check keys: `powers_on`, `display`, `keyboard_trackpad`, `ports`, `battery`, `body`. Finding types: `screen_damage`, `keyboard_trackpad_fault`, `port_damage`, `battery_fault`, `body_damage`, `wont_power_on`, `liquid_damage`. GP-026 names no list | Keep both lists (appended to `_vocabulary` §9a); a new value is a migration of the CHECK on `rental.inspection_check` or `rental.inspection_finding` and a contract change | |
| GP-OQ-32 | Does a return or an inspection need stored evidence to complete? SA-013 and Appendix C say each completion needs its mandated evidence, but GP-S14 captures no photos in v1 and the web inspection photos wait for amendment A3 | Not applied in v1: `return.scanIn` and `inspection.record` complete their action without evidence (see the SA-013 amendment line in smart-actions). Decide whether SA-013 is narrowed for COLLECT, RETURN and INSPECT, or GP-S14 gains photos | |
| GP-OQ-33 | Which command resolves a discrepancy, and which decides a finding? GP-027 and GP-030 need "open discrepancy" and "undecided finding", `_vocabulary` §9 lists the resolutions, but §5 names no command. Migration 0634 adds the resolution table only | Until decided, every discrepancy stays open and every finding blocks, so `inspection.markReady` and `deposit.release` hold for a line that has either. Proposal: `discrepancy.resolve` (owner, operations) with the four resolutions, and `deposit.adjust.approve` writing `charged_via_deposit` for its linked discrepancy | |
| GP-OQ-34 | Which evidence kind stores a drawn signature on the web counter (GP-047)? `evidence.createUpload` accepts kind `photo` only, so a canvas drawing cannot be stored | Until decided, the web counter accepts the typed name only and says so (`gp.counter.drawnNeedsUpload`). Proposal: add kind `signature`, which `handover.acknowledgeOnDevice` already checks via `signature_evidence_id` | |
| GP-OQ-35 | The pinned terms version of a new rental is `PLATFORM_TERMS_VERSION` (`platform-terms-2026-12-18`), but the only template in `termsTemplateFor` is keyed `terms-2026-12` (`TERMS_V1.version`). The link page's "Read the terms" page (`/l/terms/<version>`) and the contract renderer therefore find no text for a freshly reserved rental | The terms page says the text is printed on the contract when the version is unknown. Proposal: key the template by `PLATFORM_TERMS_VERSION` (one constant), then the page and the contract agree | |

### 8.1 Decided defaults 2026-12-18 (wave 2 approval packet)

Added 2026-12-18 from the [wave 2 approval packet](../../plans/2026-12-18-wave-2-approval-packet.md) §2.4. Founder decision 2026-12-18: every proposed default below is accepted (Decided). Decision cells above are unchanged.

| OQ | Proposed default | Reason |
|---|---|---|
| GP-OQ-01 | Decided 2026-12-18 (founder: all defaults accepted): Keep: 72 hours | Covers a weekend; shorter than the 30-day link maximum (LNK-OQ-11) |
| GP-OQ-02 | Decided 2026-12-18 (founder: all defaults accepted): Keep: on-device signature by default, link as fallback | The person is usually present; the link covers absent recipients |
| GP-OQ-03 | Decided 2026-12-18 (founder: all defaults accepted): Keep: equal split, editable before recording; the leftover paise go to the first line so the lines add up exactly | Integer paise (GP-002) cannot always split evenly |
| GP-OQ-04 | Decided 2026-12-18 (founder: all defaults accepted): **Changed:** no cut-off hour in v1. The end date is inclusive (RF-OQ-01), so any return on the end date is on time; a later return is late by whole periods (RF-013). A cut-off hour becomes an org setting in v1.x | One rule, matching the reservation range of ADR-0001; no hour logic until hourly rentals |
| GP-OQ-06 | Decided 2026-12-18 (founder: all defaults accepted): Accept ADR-0001 as reviewed in its "Review 2026-12-18" section | The exclusion constraint was shown safe at `READ COMMITTED` on Postgres 17 |
| GP-OQ-07 | Decided 2026-12-18 (founder: all defaults accepted): Keep: the first handover acknowledgement records acceptance of the terms | No extra pre-dispatch step; the terms version is pinned at reserve (GP-036) |
| GP-OQ-08 | Decided 2026-12-18 (founder: all defaults accepted): Keep "yes", made concrete as amendment A1: with the point on, `rental.cancel` of a `reserved` rental returns `APPROVAL_REQUIRED` and creates a pending cancellation; `rental.cancel.approve` (thin alias of the shared approval function, like `rental.amendDates.approve`) executes it; the solo-owner rule applies (WSP-053) | The setting already shows on Settings > Approvals ("Cancel after reserve"); it must not be silently ignored |
| GP-OQ-09 | Decided 2026-12-18 (founder: all defaults accepted): Keep: silent success, no discrepancy | Same facts twice is a retry, not a disagreement (PRD §5.1 #7) |
| GP-OQ-10 | Decided 2026-12-18 (founder: all defaults accepted): Keep: operations waives online before the trip; warehouse sees "Needs operations to waive" | A waiver is a decision with a reason; it stays online |
| GP-OQ-11 | Decided 2026-12-18 (founder: all defaults accepted): Keep: one platform terms template seeded in code, versioned by release | Per-org editing is CFG-02 (P1) |
| GP-OQ-13 | Decided 2026-12-18 (founder: all defaults accepted): Keep: 100 units per action, tested at 20 | Above any v1 delivery size |
| GP-OQ-14 | Decided 2026-12-18 (founder: all defaults accepted): Keep: contract PDF in English only in v1 | English app at launch (D-4, H-31) |
| GP-OQ-15 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no COLLECT creation on mobile | Creating is online and on web; the mobile Due tab is read-only |
| GP-OQ-17 | Decided 2026-12-18 (founder: all defaults accepted): Keep: yes, a warehouse user may run GP-S12 for an assigned DELIVER, with the mobile limits (no waiver, no money) | This is the field path while Android is parked |
| GP-OQ-18 | Decided 2026-12-18 (founder: all defaults accepted): Keep: typed name first when the device has no touch input | Drawing with a mouse is poor; both stay reachable (GP-047) |
| GP-OQ-19 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no video on the web in v1 | Video is v1.x everywhere (launch-scope §7.1) |
| GP-OQ-20 | Decided 2026-12-18 (founder: all defaults accepted): Keep: `/open/action/:actionId` with the plain id | The link grants nothing; the server checks `can()` on every call |
| GP-OQ-21 | Decided 2026-12-18 (founder: all defaults accepted): Keep: the mobile stepper does not remove a synced scan in v1 | Web has the removal (GP-078); mobile waits for field feedback |
| GP-OQ-22 | Decided 2026-12-18 (founder: all defaults accepted): Add `deposit.adjust.reject` (amendment A2): online-only, gate class money, reason code required, `ConfirmDangerous`; any holder of `deposit.adjust.approve` may reject, and the proposer may withdraw their own; it appends a rejection record and never touches the ledger | Without it a wrong proposal can only sit pending forever on the deposit panel |
| GP-OQ-23 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no reason code on a scan removal | The removal record names actor, time and scan; it closes before custody moves |
| GP-OQ-24 | Decided 2026-12-18 (founder: all defaults accepted): Keep: only `label unreadable` in v1 | GP-011 already fixes the list; each new value is a vocabulary change |

## 9. Traceability

All 84 requirements (GP-001…084) are proven by at least one test (GPT-001…103; GP-084 by GPT-103). Founder 2026-12-01: GP-083 by GPT-101. Integration 2026-12-01: GP-079 by GPT-097; GP-080 by GPT-098; GP-081 by GPT-099 and GPT-102; GP-082 by GPT-100. Wave 7 integration: the amended GP-007 by GPT-006; GP-031 by GPT-030 and GPT-080; GP-055 by GPT-059; GP-061 by GPT-067. The amended GP-009, GP-010, GP-011, GP-013, GP-014, GP-015, GP-016, GP-043, GP-044 and GP-053 are proven by GPT-070, GPT-069, GPT-069, GPT-071, GPT-071, GPT-068/078, GPT-068/078, GPT-072/078, GPT-072 and GPT-076; GP-062 by GPT-068, GPT-069, GPT-076, GPT-077, GPT-079; GP-063 by GPT-070; GP-064 by GPT-071, GPT-077; GP-065 by GPT-072; GP-066 by GPT-073; GP-067 by GPT-074; GP-068 by GPT-075. The §3 permission table is proven by GPT-034, GPT-041 and GPT-061. Tenant isolation is proven by GPT-035, GPT-038 and GPT-056. UI states in §6.4 are covered by the tests listed under §7. Design 2026-10-30: the amended GP-011 by GPT-086; GP-016 by GPT-015, GPT-084, GPT-095; GP-020 by GPT-019, GPT-082; GP-038 by GPT-040; GP-041 by GPT-044; GP-044 by GPT-093; GP-047 by GPT-050; GP-048 by GPT-051, GPT-089; GP-054 by GPT-058, GPT-090; GP-062 by GPT-095; GP-063 by GPT-070; GP-067 by GPT-074, GPT-083; GP-068 by GPT-075. New: GP-069 by GPT-081, GPT-096; GP-070 by GPT-082; GP-071 by GPT-083, GPT-096; GP-072 by GPT-087; GP-073 by GPT-084, GPT-095; GP-074 by GPT-085; GP-075 by GPT-088; GP-076 by GPT-089; GP-077 by GPT-091, GPT-096; GP-078 by GPT-092, GPT-093, GPT-094, GPT-095. Every test proves at least one requirement; no orphan tests. Every screen (GP-S01…S14) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8.

Requirements verified by design review: none. GP-053 is proven by an a11y test (GPT-057).
