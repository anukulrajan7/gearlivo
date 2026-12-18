# Service and replacement — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-28
- **Amended:** Wave 7 integration 2026-10-29: reporter delivery attempts pseudonymised with the reporter email (conflict C3): SVC-054 amended.
- **Amended:** 2026-12-01 (integration, queue #102, #107): one neutral-page text, "Nothing to show for this label", for unknown, unbound pool, `retired` and `lost` codes (SVC-003, SVT-003); `repair.recordDiagnosis` and `repair.recordResult` are online-only in v1 and their offline path stays v1.x (new SVC-062, SVT-068). `action.addObservation` is online-only in v1 (smart-actions SA-073) (amended 2026-12-01, review). Changed requirements are marked "(amended 2026-12-01, integration)". No new command, error code or permission key. Status stays Draft.
- **PRD IDs owned:** SRV-01, SRV-02, SRV-03, SRV-04, SRV-05, SRV-06
- **PRD IDs contributed:** AST-03 (the service-driven asset transitions: quarantine, repair, back to inspection), ACT-01 (REPAIR and REPLACE inputs, outcomes and effects, [smart-actions Appendix C](../smart-actions/spec.md#appendix-c-per-type-definitions)), HND-06 (a repaired or collected unit stays quarantined until inspection passes), AI-01 (the report-to-proposal handoff for repair and replacement intent; the extraction itself is owned by [ai-intake](../ai-intake/spec.md))
- **§5.2 scenarios tested:** #5 fault discovered during an active rental (SVT-044) and #6 replacement dispatched, faulty unit not collected (SVT-045, SVT-046)
- **Research:** [`docs/research/service-and-replacement.md`](../../research/service-and-replacement.md), non-overlap verdict RESHAPE → CLEAR
- **ADRs:** [0001 reservation concurrency](../../architecture/adr/0001-reservation-concurrency.md) · [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md) · [0014 AI condition comparison](../../architecture/adr/0014-ai-condition-comparison.md) · [0016 i18n](../../architecture/adr/0016-i18n-and-content.md) · [0018 multilingual AI](../../architecture/adr/0018-multilingual-ai-speech-and-text.md)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md), [workspace-and-team](../workspace-and-team/spec.md), [asset-catalog](../asset-catalog/spec.md), [customers](../customers/spec.md), [secure-links](../secure-links/spec.md), [smart-actions](../smart-actions/spec.md), [rental-golden-path](../rental-golden-path/spec.md), [evidence-video-ai](../evidence-video-ai/spec.md). Planned neighbours: [ai-intake](../ai-intake/spec.md), [vendors](../vendors/spec.md), [notifications](../notifications/spec.md), [home-and-reports](../home-and-reports/spec.md), [rental-finance](../rental-finance/spec.md), [rental-messaging](../rental-messaging/spec.md) (IP-gated)
- **Platforms:**
  - External link page (L): report a problem (QR or link), report status.
  - Mobile (RN CLI): triage, replacement planner, repair record, service history. Diagnosis and result are online-only in v1 (SVC-062); recording them offline is v1.x (SVC-040, SVC-055; amended 2026-12-01, integration).
  - Web admin: triage, replacement planner, repair record (including cost), service history.
- **Prefixes:** requirements `SVC-` · tests `SVT-` · screens `SVC-S` · open questions `SVC-OQ-` · copy namespace `svc.`
- **Design system version:** design-system Draft 0.1 (2026-10-27)

Vocabulary (states, roles, composites, command names, languages, conversations): [_vocabulary.md](../_vocabulary.md). Do not invent new enum values; this spec proposes the ones it needs in §5.z.

## 1. Job to be done

Asha is an employee at a client company. The charger light on her rented laptop is dead. She scans the sticker on the lid with her phone camera. No app, no login: a page opens in Telugu, she taps "Won't charge", types two lines in Telugu and English mixed together, adds a photo and sends. She gets a reference and nothing more. She was never promised a date.

Ravi in operations opens the Actions table, filters "Needs triage" and sees a REPAIR request on unit GL-000207, flagged "Unverified reporter" because the phone number and email did not match the recipient on the contract. He calls the recipient, ticks "Confirmed with the recipient" and chooses **Replace**. Priya, the owner, approves. The system reserves a unit that is free for the dates; Arjun delivers it and collects the old one on one visit. If Arjun cannot get the old laptop that day, both laptops stay visible on the rental, the swap stays open, and Home keeps showing it until the old one is scanned in. Later the old unit is inspected, repaired in-house with a diagnosis, parts and labour cost and a result, inspected again, and only then goes back into the rentable pool.

Today this runs on WhatsApp messages, a phone call and a spreadsheet column called "status". Done means: every fault is tied to one unit, every swap shows both custody chains, and no customer is promised a date nobody confirmed.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| The public report page behind `/q/<public_code>` and the report action on the recipient device page and `issue_report` links: category, text, photos (SRV-01) | The `/q/<public_code>` route frame, deep links and app resolution → [app-shell](../app-shell/spec.md) (SHL-006…009); the code format → [asset-catalog](../asset-catalog/spec.md) (CAT-010); the link mechanism, OTP and rate-limit core → [secure-links](../secure-links/spec.md) |
| `issue.report` (link-api), the "Unverified reporter" flag, duplicate attach, reporter status page | Any reply, question or message to the reporter → [rental-messaging](../rental-messaging/spec.md) (IP-gated, H-23). Not built here |
| Triage of a report into REPAIR or REPLACE, collect-first, or dismiss (SRV-02) | The generic action lifecycle, approval engine and assignment → [smart-actions](../smart-actions/spec.md); AI extraction and proposal acceptance → [ai-intake](../ai-intake/spec.md) |
| Taking the unit out of the rentable pool when appropriate (SRV-03) | The asset state table → [asset-catalog](../asset-catalog/spec.md) (CAT-018); reservation eligibility → [rental-golden-path](../rental-golden-path/spec.md) (GP-006) |
| In-house REPAIR: diagnosis, parts and labour cost, result, then INSPECT (SRV-04) | **Vendor repair execution** (assignment, link, promised date, vendor cost) → [vendors](../vendors/spec.md); inspection itself → rental-golden-path (GP-026…028) |
| REPLACE: approval, replacement reservation, linked DELIVER and COLLECT, no promised date (SRV-05) | DELIVER and COLLECT execution, acknowledgement, custody movements → rental-golden-path (GP-009…022); voluntary upgrade or downshift with price change → outline `recurring-billing-and-swaps` (RNT-11, P1) |
| Custody swap, two-chain view and reconciliation of both unit histories and the rental device list (SRV-06) | Billing effect of a swap (continuity, proration) → [rental-finance](../rental-finance/spec.md) and outline `recurring-billing-and-swaps`; deposit effects → rental-golden-path (GP-029…033) |
| Service history per unit (reports, repairs, swaps) | Failure-pattern insights (SRV-07, P1) → outline `insights-and-analytics`; warranty integrations and parts stock (SRV-08, P2) → outline `parts-and-purchasing` |
| Notices to the reporter or recipient about status (fixed labels only, produced by this spec's label map) | Delivery, preferences, retry → [notifications](../notifications/spec.md) |
| A "Needs triage" view | A list screen. It is a filter on the Actions table (SA-048). No separate inbox, queue or counter (SVC-052) |

### 2.1 Non-overlap check

This spec sits next to customer-support software, so the reshapes below are mandatory. Full reasoning is in the [research note](../../research/service-and-replacement.md).

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | No. An issue report always belongs to exactly one asset (resolved server-side from the QR code or link) and to exactly one Smart Action. A diagnosis, cost line, result and swap belong to one REPAIR or REPLACE, which belong to an asset or rental line (SVC-001, SVC-017). |
| Can people send free-form messages to each other here? | No. The reporter submits once and sees a fixed-label status. Staff never reply from here. The only free text is the reporter's single submission (at most 1,000 characters) and one capped note of at most 500 characters per event (SA-043). A conversation, if ever built, is `rental-messaging` and is IP-gated (SVC-052). |
| Would this look at home in a generic project or helpdesk tool? | The words "report", "triage" and "repair" would. The shape would not: eight fixed fault categories, no status on the report, no priority, no SLA, no queue, no reply box, and every follow-up is one of two fixed Smart Action types tied to a serial. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| The report becomes a ticket with a status and a thread | The report is immutable intake with no status. The reporter sees one fixed label derived from the attached action. No thread, no reply, no "add a comment" (SVC-001, SVC-014, SVC-052) |
| "Needs triage" grows into an inbox with unread counts and assignment | It is a filter on the existing Actions table. No counter on a tab, no unread state, no "assign to me" outside `action.assign` (SVC-052) |
| Clarifying questions to the reporter | At most 2 fixed, optional in-form questions inside the report form (ITK-006, Appendix A of ai-intake); none after submit. Other ambiguity is flagged to the operator, who phones the recipient. Written two-way messaging is `rental-messaging` (IP-gated) |
| Custom categories, forms and priority | Eight fixed fault codes in code; no priority field. Urgency is a due time on a typed action (SA-016) |
| Repair "work order" with checklists, SLA and escalation | Typed diagnosis, typed cost lines, typed result. No SLA timers (SA-055) |
| Swap as a free-form exchange record | Typed REPLACE with approval, a reservation under the exclusion constraint, and two normal Smart Actions (DELIVER, COLLECT) (SVC-026…036) |
| Email intake of faults | Banned. Reports arrive only from the report page or a staff action. System email is outbound only |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| `owner` | `service.quarantine`, `replacement.reserve`, `replacement.complete`, `repair.recordDiagnosis`, `repair.recordResult`, `repair.recordCost`, `repair.verify`; with existing `action.*` (propose, approve not own, assign, cancel, block, unblock, start), `asset.retire`, `asset.markLost`, `customer.read` | Approve a replacement they proposed (WSP-024) |
| `operations` | Same keys as owner except `asset.retire` (owner only, CAT-OQ-04); `action.approve` scoped by approval policy | Retire a unit; approve own proposal; change the approval policy |
| `warehouse` | `service.quarantine` (safe direction: removes stock from the pool, cannot restore it); `action.start` and `action.block` on actions assigned to them (the DELIVER and COLLECT of a swap); `customer.read` scoped to name and delivery address on their actions | Propose, approve, reserve a replacement, record repair or cost, see reporter email |
| `technician` | `repair.recordDiagnosis`, `repair.recordResult` scoped to REPAIR actions assigned to them; `service.quarantine` scoped to assets on actions assigned to them; `action.start`, `action.addObservation` on those actions | Cost fields and `repair.recordCost`; reporter contact; rentals and customers; actions not assigned to them |
| Reporter at the public page (not a user) | `issue.report` for the one asset behind the `public_code`; status of their own report through the OTP-protected `issue_report` reporter link | Anything else. Sees the organization name and model name from the printed label and nothing about customers, rentals or other assets (H-13) |
| Recipient (via link) | `issue.report` for a device in their own current custody; status of their own reports on the device page | Any other device or record |

Notes:
- Defaults and the request to workspace-and-team are in [Appendix A](#appendix-a-permission-defaults). Server-side checks are listed per command in §5. A hidden button is not a permission check (CMD-008).
- Cost amounts follow `finance.read`: owner full, operations rental-level, others see the field as hidden, not zero (SA-054).
- The reporter's email and any name are customer data. They are shown only to users with `customer.read` and masked otherwise (SVC-054).

## 4. Requirements (EARS)

### 4.1 Reporting (link page and `issue.report`)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SVC-001 | The system shall store an issue report as an immutable, typed record bound to exactly one asset and attached to exactly one open Smart Action. It shall carry no status, priority, assignee, reply or comment, and the database shall reject `UPDATE` and `DELETE` on it. | ubiquitous | SRV-01, SRV-02 | v1.x |
| SVC-002 | When anyone opens `https://<domain>/q/<public_code>` in a browser without the staff app, the system shall serve the report page without sign-in, resolve the code to a unit only on the server, and show the organization name, the model name and the report form. It shall show no serial, business ID, customer, recipient, rental, date or state. | event | SRV-01, H-12, H-13 | v1.x |
| SVC-003 | If the code is unknown, is a pool code not bound to a unit (unclaimed, or in a claimed batch but unbound; asset-catalog CAT-031, marketing-site MKT-019), or belongs to a unit that is `retired` or `lost`, then the system shall show **one** neutral page, titled "Nothing to show for this label" (`svc.report.invalid.title`) with the line "Check the label or ask the person who gave you the device." (`svc.report.invalid.body`), with the same body, status and timing class in all four cases, and shall not reveal which case applies, whether the code exists, or whether it exists in another organization. The page shows no organization name, no Gearlivo sign-up prompt and no form. (amended 2026-12-01, integration: one text for all four cases, queue #102) | unwanted | SRV-01, §9.2, BIZ-29 | v1.x |
| SVC-004 | The system shall offer exactly these fault categories (`fault.category`): `wont_charge`, `wont_turn_on`, `screen`, `keyboard_trackpad`, `damage`, `slow_or_software`, `accessory_problem`, `other`. The reporter shall choose one; the category code is language-neutral. | ubiquitous | SRV-01 | v1.x |
| SVC-005 | When `issue.report` is submitted, the system shall require a category, accept optional free text of at most 1,000 characters, up to 3 photos (SVC-012) and an optional reporter email, and shall return a report reference (10 characters, Crockford base32) without any customer or rental data. | event | SRV-01 | v1.x |
| SVC-006 | The system shall render the report page and the report status page in all seven locales (`en-IN`, `hi-IN`, `te-IN`, `ta-IN`, `kn-IN`, `mr-IN`, `bn-IN`) with a language switch, choosing the first match of the page's saved choice, the browser's `Accept-Language`, the organization default, then `en-IN`. It shall declare the page and each passage language, use fonts that cover each script, and show serials, references and numbers in Latin digits. | ubiquitous | SRV-01, H-24 | v1.x |
| SVC-007 | When free text is submitted, the system shall store it exactly as typed in any of the seven scripts, romanised or code-mixed, together with `language_detection.kind` (`native_script`, `romanised`, `code_mixed`) and the reporter's page locale. It shall never replace, rewrite or truncate it by translation, and every staff view shall show the original. | event | SRV-01, H-24 | v1.x |
| SVC-008 | While a date, serial or amount appears in a report's text or in an AI-extracted field, the system shall treat it as unconfirmed and shall not copy it into any record until a human confirms it in the triage sheet. | state | AI-01, H-24 | v1.x |
| SVC-009 | When a report arrives for an asset that already has an open REPAIR or REPLACE (state not `completed` or `cancelled`) that covers it, the system shall attach the new report to that action, append a `report_attached` event, create no second action, and return the reporter the same confirmation shape with its own reference. A race between two reports shall be resolved by the conflict-group index (SA-019), not by application code. | event | SRV-01, SRV-02, ACT-01 | v1.x |
| SVC-010 | When a report arrives and the asset has no open action of those types, the system shall create one REPAIR in `requested` with origin `link_request` through the smart-actions lifecycle service (transition B1), linked to the asset and, when the unit is `out`, the rental, and shall attach the report. REPAIR is the default type because it needs only an asset. | event | SRV-01, SRV-02, ACT-01 | v1.x |
| SVC-011 | The system shall record how the reporter was identified as `recipient_link` (opened from the recipient device page or a staff-issued `issue_report` link, with OTP passed) or `public_qr`. For `public_qr` it shall flag the report "Unverified reporter" and, only after the reporter's email passes the OTP of SVC-015, shall compare it on the server with the verified contact of the unit's current recipient and record `email_matches_recipient` or leave `unverified`. The comparison result shall be visible to staff only. | ubiquitous | SRV-01, H-13, CUS-03 | v1.x |
| SVC-012 | If a submitted photo is not a JPEG, PNG, WebP or HEIC image by content, is over 3 MB after the page's resize to a 1,600 px long edge, or makes more than 3, then the system shall reject the report with `VALIDATION_FAILED` or `MEDIA_LIMIT_EXCEEDED` stating the limits. Accepted photos shall be re-encoded on the server, stripped of location and device metadata, stored as evidence step `issue_report` (status flow per EVD) under the organization's prefix, and shown to staff as `stored` only after the server check. Video is not accepted on this page in P0. | unwanted | SRV-01, EVD-003 | v1.x |
| SVC-013 | The system shall rate-limit `issue.report` on the public path in Valkey: at most 10 reports per `public_code` per hour, 5 per IP per hour, 3 per email address per day, plus the secure-links per-IP limits (LNK-036), and shall include a hidden honeypot field. Over a limit it shall return `429 RATE_LIMITED` with `Retry-After` and no hint that a code exists. If Valkey is unavailable the endpoint shall fail closed. | unwanted | SRV-01, §9.3 | v1.x |
| SVC-014 | The system shall give a report no stored status. It shall derive one fixed label for the reporter from the attached action (Appendix C), in the reporter's locale, and shall use the same label map for the recipient device page (LNK-042) and for `action_status_changed` notices about the report. | ubiquitous | SRV-01, COM-01 | v1.x |
| SVC-015 | When a public report includes an email, the system shall, by an internal call and not by `link.issue`, issue an `issue_report` reporter link (LNK-006) with `requires_otp = true` whose scope is that one report's status, and send it as one system email in the reporter's locale. The link shall show only the fixed label of SVC-014 and the reference, never customer, rental, asset, date or staff data. | event | SRV-01, H-13 | v1.x |
| SVC-016 | The system shall let no report, however it arrives, change an asset's state, a reservation, custody or money. A report only creates or feeds a `requested` action; a human decision (SVC-018, SVC-023) is the only path to a state change. | ubiquitous | SRV-03, §6 AI never commits | v1.x |

### 4.2 Triage and the rentable pool

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SVC-017 | When a user with `action.read` opens a `requested` REPAIR that came from a report, the triage sheet shall show every attached report (original text with language label, category, photos, reporter flag, time in the organization timezone), the unit and, for users who may read them, the rental and current recipient. A report is never shown without its asset. | event | SRV-02 | v1.x |
| SVC-018 | The system shall offer exactly four triage outcomes: **Repair**, **Replace**, **Collect first, then repair**, **Dismiss**. It shall offer each only when the shared eligibility function (SA-017) allows it for the unit's state and rental: Replace needs an `out` line on an `active` or `partially_returned` rental; Collect first needs an `out` unit; Repair needs a unit that is not `retired` or `lost`. | ubiquitous | SRV-02, ACT-01 | v1.x |
| SVC-019 | When a user with `action.propose` chooses Repair, the system shall call `action.propose` on the `requested` REPAIR with route (`in_house` or `vendor`), the confirmed `fault.category`, and an optional estimated cost; auto-approval follows SA-023. For the vendor route, vendor assignment continues in [vendors](../vendors/spec.md). | event | SRV-02, ACT-01 | v1.x |
| SVC-020 | When a user chooses Replace on a `requested` REPAIR, the system shall call `action.propose` for a REPLACE with `supersedes_action_id`, and in the same transaction cancel the REPAIR with reason `superseded` and re-point its reports to the REPLACE with a `report_attached` event. If any part fails, nothing shall change. | event | SRV-02, ACT-01 | v1.x |
| SVC-021 | While any attached report is flagged "Unverified reporter" and has not matched the recipient (SVC-011), the system shall require the proposer to tick "Confirmed with the recipient" (a typed attestation stored on the proposal) before Replace or Collect first can be proposed, and shall reject the command with `VALIDATION_FAILED` if it is missing. | state | SRV-02, H-13 | v1.x |
| SVC-022 | When a user with `action.cancel` chooses Dismiss with a cancel reason (`no_longer_needed`), the system shall cancel the `requested` action. The reports remain attached for history and show the label "Closed" to their reporters. | event | SRV-02 | v1.x |
| SVC-023 | When a user with `service.quarantine` confirms a fault on an `available` unit, the system shall move it to `inspection` with the typed reason `fault_reported` or `fault_found`, linked to the action, preselected in the triage sheet as "Take out of the rental pool now". For other states it shall apply Appendix B and shall reject `service.quarantine` on a unit that is not `available` with `INVALID_TRANSITION`. | event | SRV-03, AST-03 | v1 |
| SVC-024 | While a quarantined, repaired or faulty unit has `held` future reservations, the system shall list them (rental number, window) to users who may read rentals, mark them "At risk", and release or move none of them. Choosing a different unit for such a rental is a rental-golden-path action. | state | SRV-03, §5.1 #1 | v1 |
| SVC-025 | While a unit is `out` and has an open REPAIR or REPLACE, the system shall keep its state `out` (it is already outside the rentable pool), and when it is later scanned in (GP-022) it shall land in `inspection`. The system shall report to rental-golden-path an "open service action" blocker so that `inspection.markReady` rejects until the action is `completed` or `cancelled`. | state | SRV-03, HND-06, §5.2 #5 | v1 |

### 4.3 Replacement

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SVC-026 | When a REPLACE is proposed, the system shall require the rental line that is `out`, the faulty `asset_id` on it, a reason (`fault`, `damage`, `customer_request`) and optionally a suggested replacement unit, and shall evaluate the "replacement" approval point (WSP-023) with the shared policy function (SA-022). Without approval no reservation, line, custody or state change shall exist (SA-024). | event | SRV-05, ACT-04 | v1 |
| SVC-027 | When a REPLACE with a suggested unit is approved, the system shall reserve that unit inside the approval transaction (SA-024). If the reservation fails the action shall stay `proposed` and the approver shall see `ConflictAlternatives`. When there is no suggested unit, approval shall allocate nothing and the action shall continue to `replacement.reserve`. | event | SRV-05, §5.1 #5 | v1 |
| SVC-028 | When a user with `replacement.reserve` submits it for a REPLACE that is `approved`, `assigned`, or `blocked` with reason `awaiting_stock`, the system shall add one replacement line to the same rental (status `reserved`, `replaces_line_id` set) and one `held` reservation for the chosen unit. In any other state it shall reject with `INVALID_TRANSITION`. | event | SRV-05 | v1 |
| SVC-029 | The system shall create the replacement reservation for the period from today to the old line's end date (`[)` bounds, organization timezone; if the end date is not after today, to tomorrow) under the exclusion constraint of ADR-0001, apply the eligibility rule GP-006, and on overlap respond `409 RESERVATION_CONFLICT` with up to 5 eligible alternatives of the same model (GP-005). | unwanted | SRV-05, §5.1 #1 | v1 |
| SVC-030 | If no unit passes eligibility for the window, then the system shall respond `409 NO_REPLACEMENT_AVAILABLE` and the planner shall offer `action.block` with reason `awaiting_stock`. While the action is blocked for that reason the planner shall show, from current data and without sending anything, whether an eligible unit now exists, and offer to try again after `action.unblock`. | unwanted | SRV-05, §3.4 | v1 |
| SVC-031 | The system shall show or send a delivery date to a customer only when the replacement reservation is `held` **and** the linked DELIVER is `assigned` or later with a due time. Before that, every customer-facing surface and notice shall say that a replacement is being arranged and that the date will be confirmed, with no date, time window or estimate. | ubiquitous | SRV-05 | v1 |
| SVC-032 | The system shall create the replacement line like-for-like: it copies the old line's rate basis, rate and deposit allocation, creates no price change, and flags a different model on the planner. A paid upgrade or downshift is out of scope (outline `recurring-billing-and-swaps`). Billing continuity is owned by rental-finance. | ubiquitous | SRV-05, FIN-02 | v1 |

### 4.4 Swap and custody

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SVC-033 | When the replacement is reserved, the planner shall let a user with `action.propose` create the linked DELIVER for the new line and COLLECT for the old line with `action.propose` (GP-009, GP-021), default to the same assignee and due time ("same visit"), and store a swap record linking the REPLACE, both lines, both assets and both actions. Neither action is created without the user's confirmation. | event | SRV-06, ACT-01 | v1 |
| SVC-034 | The system shall compute a derived swap progress: `awaiting_delivery` (new unit not yet acknowledged), `awaiting_collection` (new unit acknowledged, old unit not scanned in), `closed` (both done), `closed_unrecovered` (old unit marked `lost`). It shall show both custody chains on the planner, each with the unit, its `asset.state`, its current custodian and the linked action, until the progress is `closed` or `closed_unrecovered`. | state | SRV-06, §5.2 #6 | v1 |
| SVC-035 | When either unit's custody changes, the system shall tag the movement with the swap id so that each unit's history shows "replaced by" or "replacement for" the other, the old line becomes `returned` only through `return.scanIn`, and the recipient device page (LNK-044) and rental device list show the new unit as soon as it is acknowledged and the old unit until it is scanned in. The rental status shall not become `partially_returned` only because of the swap lines. | ubiquitous | SRV-06, AST-06 | v1 |
| SVC-036 | When a user with `replacement.complete` submits it, the system shall require the linked DELIVER to be `completed` (recipient acknowledgement recorded) and the REPLACE to be `executing`, then complete it with outcome `replacement_delivered`. Otherwise it shall reject with `REPLACEMENT_NOT_ACKNOWLEDGED` or `INVALID_TRANSITION`. Completing shall not require the old unit to be collected and shall not close the swap (SVC-034). | event | SRV-06, ACT-02 | v1 |
| SVC-037 | While the progress is `awaiting_collection`, the system shall keep the COLLECT open and visible, show it as Overdue past its due time (SA-038), expose it as a Home exception to [home-and-reports](../home-and-reports/spec.md), and make no charge or deposit change. If the old unit is never returned, an authorized user may use `asset.markLost` (CAT-022); the swap shall then become `closed_unrecovered` and the loss is handled by rental-golden-path (CAT-023). | state | SRV-06, §5.2 #6 | v1 |
| SVC-038 | When a REPLACE is cancelled with reason `customer_changed_mind` or rejected, before the new unit leaves stock, the system shall in the same transaction release the replacement reservation, set the replacement line `released`, and cancel the linked DELIVER and COLLECT if neither is `executing`. If a linked action is `executing`, the cancel shall be rejected with `INVALID_TRANSITION`. After a cancel for `customer_changed_mind` or a rejection with attached reports, the system shall open a new `requested` REPAIR (origin `system`) carrying the reports, so the fault returns to triage. | event | SRV-05, SRV-06 | v1 |

### 4.5 Repair

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SVC-039 | When a REPAIR on the `in_house` route is `executing`, the system shall let its assignee, or a user with `repair.recordDiagnosis`, record a diagnosis: a cause code (Appendix B), an optional component, and an optional note of at most 500 characters. Diagnoses are insert-only and a later diagnosis never edits an earlier one. | event | SRV-04 | v1 |
| SVC-040 | When `repair.recordDiagnosis` is queued offline and reaches the server, the system shall accept it only if the action is `executing`, the caller was the assignee at the recorded device time, and the unit is not `retired` or `lost`. Otherwise it shall reject it with `INVALID_TRANSITION` or `FORBIDDEN`, show the reason in the outbox, and keep the typed content for resubmit (CMD-042). | unwanted | SRV-04, §5.1 #7 | v1.x |
| SVC-041 | If a diagnosis or result is recorded while the unit is `out`, then the system shall reject it with `REPAIR_ASSET_OUT` (copy: collect the device first). When the first accepted diagnosis arrives for a unit in `available` or `inspection`, the system shall move the unit to `repair` in the same transaction. | unwanted | SRV-04, SRV-03 | v1 |
| SVC-042 | When a user with `repair.recordCost` records a cost line on a REPAIR, the system shall store it insert-only with kind (`part` or `labour`), optional part type, quantity and an amount in integer paise, correct mistakes only by a reversal line with a reason, and show amounts only to users with the matching `finance.read` scope. The costs belong to the repair and unit, not to the customer's ledger. | event | SRV-04, FIN-01 | v1 |
| SVC-043 | When `repair.recordResult` is submitted for an in-house REPAIR with at least one diagnosis, a result (`repaired`, `not_repairable`, `no_fault_found`) and the repair evidence `stored`, the system shall complete the action with that outcome, and for `repaired` or `no_fault_found` move the unit `repair → inspection` (or leave `inspection`) and show the INSPECT suggestion with reason `post_repair`. Missing evidence shall be rejected with `EVIDENCE_MISSING`. | event | SRV-04, HND-06 | v1 |
| SVC-044 | When the result is `not_repairable`, the system shall complete the REPAIR, keep the unit in `repair`, and show "Retire this unit" to users with `asset.retire` together with any future reservations that block it (`ASSET_HAS_RESERVATIONS`). It shall retire nothing automatically. | event | SRV-04, AST-03 | v1 |
| SVC-045 | The system shall record each report, quarantine, approval link, reservation, diagnosis, cost line, result and swap step as an insert-only event with actor (or `reporter` or `system`), server time, device time where offline, `command_id` and the unit and action ids, so a unit's service history can be rebuilt without gaps. | ubiquitous | SRV-04, FND-06 | v1 |
| SVC-046 | Where a REPAIR is on the `vendor` route, the system shall let a user with `repair.verify` move it `executing → verified` only with stored evidence and a recorded inspection, and shall accept `repair.recordResult` for it only from `verified` (SA-011, SA-012). `vendor.reportDone` alone shall never verify. | optional | SRV-04, VND-05 | v1.x |
| SVC-047 | While a unit that has been repaired or collected is in `inspection`, the system shall keep it out of availability and reservation (CAT-025, GP-025) until `inspection.markReady` passes (GP-027); a failed inspection shall suggest a new REPAIR and shall not mark it ready (GP-028). | state | HND-06, SRV-03 | v1 |
| SVC-048 | Where a diagnosis cause is `user_damage` or `liquid_damage`, the system shall offer the operator a link to `deposit.adjust.propose` (GP-031) carrying the diagnosis as the linked finding, and shall make no charge, deposit change or liability statement itself. | optional | SRV-04, ACT-04 | v1 |

### 4.6 AI and language

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SVC-049 | Where ai-intake is available for the reporter's locale, the system shall show its proposal (suggested type, `fault.category`, device match, missing facts) on the triage sheet as a "Possible …, needs your review" `AIProposalCard`, and a human shall accept, edit or reject it through `ai.proposal.accept` / `ai.proposal.reject`. No code path shall take an AI result to `approved`, reserve a unit, promise a date or write liability (SA-021). | optional | AI-01, §6 | v1.x |
| SVC-050 | If the locale's AI status is `below_threshold`, or the AI service is down, then the system shall show "Not available in this language yet" or the manual path, and triage shall work in full from the category, the original text and the photos. Ambiguity shall be shown to the operator as "Needs confirmation". The report form may carry up to 2 fixed, optional in-form clarifier questions from the ai-intake catalogue (ITK-006, ITK-049), each skippable with "Not sure" and never blocking submit. This spec sends no question or message to the reporter after submit. | unwanted | AI-01, H-24 | v1.x |

### 4.7 Authorization, isolation, offline

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SVC-051 | The system shall check each command's permission and scope on the server before anything else (CMD-008). A technician or warehouse user shall act only on actions assigned to them, and shall be rejected with `FORBIDDEN` otherwise. | ubiquitous | §9.2 | v1 |
| SVC-052 | The system shall provide no report list, inbox, queue, unread count, saved view, assignment-to-me, reply, comment or message in any report, triage or repair surface. "Needs triage" shall be the Actions-table filter for `requested` REPAIR actions (SA-048) and nothing else. | ubiquitous | guardrails §2, §4.13 | v1 |
| SVC-053 | The system shall derive the organization for a public report only from the `public_code` row, run every query under that organization with forced row-level security, and return `404`-class neutral responses for another organization's ids. A staff request for another organization's report, repair or swap shall return `404 NOT_FOUND`. A technician's sync scope shall hold only the reports, repairs and swaps of actions assigned to them. | ubiquitous | §9.2, ADR-0006 | v1.x |
| SVC-054 | The system shall show a reporter's email and any name only to users with `customer.read` (masked for others), shall exclude the column from the sync scope of roles without it, and shall erase the reporter's email 90 days after the last attached action closes while keeping the report, category, text and photos (SVC-OQ-05). At the same moment the notice delivery attempts addressed to that reporter, including OTP notices, shall be pseudonymised (notifications NTF-044; LGL Appendix A row R09, conflict C3). (amended 2026-10-29, Wave 7) | ubiquitous | CUS-03, §9.2 | v1.x |
| SVC-055 | While the device is offline, the system shall allow `repair.recordDiagnosis`, `repair.recordResult` and `action.addObservation` to be queued with the states `queued`, `synced` or `rejected` (CMD-034), and shall disable triage, quarantine, reserve, complete, cost and verify with `common.offline.needsConnection`. | state | §3.4, ADR-0004 | v1.x |

### 4.8 UI behaviour

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SVC-056 | The report page shall use `LinkPageShell` and `OtpStep` and exactly its four states (form, OTP, done/invalid), designed at 360 to 480 px, with 44 px targets, one `h1` per state, focus moved to the `h1` on change, a polite live region for errors, a language switch at the top, no third-party script, and a JavaScript bundle within the link budget (SHL-035). It shall hold the draft only in memory and show "No connection" with a retry instead of queueing (SHL-040). | ubiquitous | SRV-01, §9.4 | v1.x |
| SVC-057 | Each triage, planner and repair screen shall show exactly one primary next step in `PrimaryActionBar` chosen by state and role (§6.2), and `DisabledReason` with who and why when the next step belongs to someone else. | ubiquitous | SRV-02, §3.4 | v1 |
| SVC-058 | The replacement planner shall show the new-unit chain and the old-unit chain side by side (stacked on narrow screens), each with unit, `StateBadge` for the asset state, custodian, linked action and its state, using icon plus text for every state, and keep both visible while the swap is open. | ubiquitous | SRV-06, §5.2 #6 | v1 |
| SVC-059 | Dismiss, cancel a swap, record `not_repairable` and mark the old unit lost shall use `ConfirmDangerous` with the consequence text in §6.5 and a reason code. | event | §3.4 | v1 |
| SVC-060 | The service history section on asset detail shall list, newest first, the unit's reports, repairs (diagnosis, cost for permitted roles, result) and swaps as typed rows linked to their actions, with no note composer. | ubiquitous | SRV-04, SRV-06 | v1 |
| SVC-061 | While a unit is at a repair vendor, the system shall hold it in state `repair` with custodian type `vendor`, never `out`. `out` means with a customer, a recipient or delivering staff only (H-26). A vendor hand-off moves `available`/`inspection → repair`, and receipt moves `repair → inspection`, through the vendors commands. A diagnosis or result recorded on a unit still `out` stays rejected with `REPAIR_ASSET_OUT` (SVC-041). | state | SRV-03, SRV-04, H-26 | v1 |
| SVC-062 | In v1, the system shall send `repair.recordDiagnosis` and `repair.recordResult` online-only: while the device is offline, the diagnosis and result controls of SVC-S05 shall be disabled with `common.offline.needsConnection` and nothing shall be put in `command_queue`. The offline path (queueing, the assignee-at-device-time check, the rejection shown in the outbox) is SVC-040 and SVC-055, tagged v1.x. Reason: the v1 cut allows offline only for scan, handover, return, inspection and photo ([cto-review §8.6](../../strategy/cto-review.md) item 2; queue #107). (amended 2026-12-01, integration) | state | SRV-03, §3.4, ADR-0004 | v1 |

## 5. Commands

All commands follow [commands-and-sync](../commands-and-sync/spec.md) (`CMD-`): envelope with `command_id`, server pipeline `can()` → validate → transaction → outbox → command log. State-changing commands on an action carry `expected_version` (SA-006). This spec cites, and does not redefine, `action.propose`, `action.approve`, `action.reject`, `action.assign`, `action.cancel`, `action.block`, `action.unblock`, `action.start`, `action.addObservation` ([smart-actions](../smart-actions/spec.md)), `handover.*`, `return.scanIn`, `inspection.*` ([rental-golden-path](../rental-golden-path/spec.md)), `asset.retire`, `asset.markLost` ([asset-catalog](../asset-catalog/spec.md)), `ai.proposal.accept` / `.reject` ([ai-intake](../ai-intake/spec.md)) and `link.otp.*` ([secure-links](../secure-links/spec.md)).

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `issue.report` | link-api | Capability link scope (`issue_report` or `recipient_device_page` with OTP) or the public `public_code` path (rate-limited, no login) | Report stored; attached to the open action or a new `requested` REPAIR; reference returned; reporter link emailed if an email was given | `LINK_INVALID`, `VALIDATION_FAILED`, `MEDIA_LIMIT_EXCEEDED`, `RATE_LIMITED`, `NOT_FOUND` | SVC-001…016, SVC-053 |
| `service.quarantine` | online-only | `service.quarantine` | Unit `available → inspection`, event with reason and action id | `INVALID_TRANSITION`, `STALE_STATE`, `FORBIDDEN`, `NOT_FOUND` | SVC-023, SVC-016 |
| `replacement.reserve` | online-only | `replacement.reserve` | Replacement line (`reserved`) and `held` reservation for the chosen unit | `RESERVATION_CONFLICT`, `NO_REPLACEMENT_AVAILABLE`, `REPLACEMENT_UNIT_INELIGIBLE`, `INVALID_TRANSITION`, `STALE_STATE`, `FORBIDDEN` | SVC-028…032 |
| `replacement.complete` | online-only | `replacement.complete` | REPLACE `executing → completed`, outcome `replacement_delivered`; swap stays open if the old unit is not collected | `REPLACEMENT_NOT_ACKNOWLEDGED`, `INVALID_TRANSITION`, `STALE_STATE`, `FORBIDDEN` | SVC-036, SVC-034 |
| `repair.recordDiagnosis` | online-only in v1 (SVC-062); offline-capable in v1.x (SVC-040, SVC-055) | `repair.recordDiagnosis` (technician: assigned REPAIR) | Insert-only diagnosis; first one moves the unit to `repair` | `REPAIR_ASSET_OUT`, `INVALID_TRANSITION`, `FORBIDDEN`, `VALIDATION_FAILED` | SVC-039…041, SVC-055, SVC-062 |
| `repair.recordCost` | online-only | `repair.recordCost` (+ `finance.read` scope to see amounts) | Insert-only cost line or reversal line | `VALIDATION_FAILED`, `INVALID_TRANSITION`, `FORBIDDEN`, `STALE_STATE` | SVC-042 |
| `repair.recordResult` | online-only in v1 (SVC-062); offline-capable in v1.x (SVC-055) | `repair.recordResult` (technician: assigned REPAIR) | Result stored; in-house REPAIR `executing → completed` (vendor route from `verified`); unit `repair → inspection` for `repaired` / `no_fault_found` | `EVIDENCE_MISSING`, `REPAIR_ASSET_OUT`, `INVALID_TRANSITION`, `FORBIDDEN`, `VALIDATION_FAILED` | SVC-043, SVC-044, SVC-046, SVC-055, SVC-062 |
| `repair.verify` | online-only | `repair.verify` | Vendor-route REPAIR `executing → verified` | `EVIDENCE_MISSING`, `INVALID_TRANSITION`, `STALE_STATE`, `FORBIDDEN` | SVC-046 |

**Confirming the names smart-actions proposed** ([smart-actions §5](../smart-actions/spec.md)):

| Proposed there | Decision here |
|---|---|
| `service.repair.complete` | **Renamed `repair.recordResult`.** One command records the result and completes the in-house REPAIR (and the vendor-route REPAIR from `verified`), so there is no second completion step |
| `service.repair.verify` | **Renamed `repair.verify`** for naming consistency with the other `repair.*` commands. Semantics unchanged |
| `service.replacement.complete` | **Renamed `replacement.complete`**, same semantics, explicit precondition that the new unit is acknowledged |

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, link API | `issue.report`. Credentials: a capability token (`issue_report` purpose, or `recipient_device_page` after OTP) **or** the public `public_code` path with the rate limits of SVC-013; it never returns customer data |
| CMD §5.1, online-only | `service.quarantine`, `replacement.reserve`, `replacement.complete`, `repair.recordCost`, `repair.verify` |
| CMD §5.1, offline-capable | `repair.recordDiagnosis`, `repair.recordResult`. **Amended 2026-12-01 (integration, queue #107):** online-only in v1 (SVC-062); the offline-capable path is v1.x. Ask: the registry note of both rows reads "online-only in v1; offline-capable from v1.x (cto-review §8.6 item 2)" |
| CMD §5.2 errors | `409 NO_REPLACEMENT_AVAILABLE` (`svc.error.noReplacement`) · `409 REPLACEMENT_UNIT_INELIGIBLE` (`svc.error.unitIneligible`) · `409 REPAIR_ASSET_OUT` (`svc.error.repairAssetOut`) · `409 REPLACEMENT_NOT_ACKNOWLEDGED` (`svc.error.notAcknowledged`). Used as registered: `LINK_INVALID`, `RATE_LIMITED`, `VALIDATION_FAILED`, `MEDIA_LIMIT_EXCEEDED`, `NOT_FOUND`, `FORBIDDEN`, `STALE_STATE`, `INVALID_TRANSITION`, `RESERVATION_CONFLICT`, `EVIDENCE_MISSING` |
| Permission keys | `service.quarantine`, `replacement.reserve`, `replacement.complete`, `repair.recordDiagnosis`, `repair.recordResult`, `repair.recordCost`, `repair.verify`. Role defaults in [Appendix A](#appendix-a-permission-defaults) |
| Copy keys (error codes) | `svc.error.noReplacement`, `svc.error.unitIneligible`, `svc.error.repairAssetOut`, `svc.error.notAcknowledged` (English in §6.5) |

### 5.y Design-system requests

- `LinkPageShell`: a **language switch** slot in the header (SVC-006). All link pages need it (H-24); this spec only consumes it. If not present, requested as a slot `localeSwitch`.
- `OtpStep`: nothing new.
- A two-column **chain view** is a documented pattern of `ActionTimeline` plus `AssetCard` in two `DetailLayout` panes, not a new composite (SVC-058). If the design system prefers a named composite, the requirement is the side-by-side layout with icon plus text.
- `StateBadge` mappings for the new derived labels and values in §5.z (swap progress, reporter flag). Requested under DS-013.

### 5.z Cross-spec asks

- **_vocabulary.md (integrator):**
  - `fault.category`: `wont_charge` · `wont_turn_on` · `screen` · `keyboard_trackpad` · `damage` · `slow_or_software` · `accessory_problem` · `other`.
  - `diagnosis.cause`: Appendix B. `repair.cost_kind`: `part` · `labour`. `repair.part_type`: Appendix B.
  - `action.outcome_code` (REPAIR): add `no_fault_found`. `action.cancel_reason`: no addition (uses `superseded`, `no_longer_needed`, `customer_changed_mind`, `rejected`).
  - `replace.reason`: `fault` · `damage` · `customer_request`.
  - `service.quarantine_reason`: `fault_reported` · `fault_found`.
  - `issue_report.reporter_kind`: `recipient_link` · `public_qr`. Derived: `reporter_match` (`unverified`, `email_matches_recipient`) and `swap.progress` (`awaiting_delivery`, `awaiting_collection`, `closed`, `closed_unrecovered`).
  - `action_event.kind`: add `report_attached`, `quarantined`, `replacement_reserved`, `replacement_released`, `diagnosis_recorded`, `cost_recorded`, `swap_closed`.
  - Design-system state map entries for all of the above.
- **smart-actions:** (1) Adopt the three renames above in Appendix C and the completion table. (2) Let `action.propose` accept `supersedes_action_id` for a `requested` action of a different type, cancelling it with `superseded` and re-pointing links in one transaction (SVC-020). (3) Add a REPLACE start guard "replacement reserved" and a block-resume hook for `awaiting_stock` (SVC-030). (4) Let the owning spec's cancel hook release a REPLACE's reservation in the cancel transaction (SVC-038). (5) Add the `report_attached` and related event kinds. (6) Confirm in SA-OQ-02 that in-house REPAIR does not need `verified` (this spec assumes so).
- **rental-golden-path:** (1) Expose a domain function to add a replacement rental line (`replaces_line_id`) to an active rental, using the same reservation insert and exclusion constraint as `rental.reserve` (SVC-028). (2) Tag custody movements with an optional `swap_id` (SVC-035). (3) `inspection.markReady` shall return the blocker "open service action" while an open REPAIR or REPLACE exists for the asset (SVC-025). (4) Rental status derivation (GP-008) shall ignore the old and new line of one swap so a swap does not show `partially_returned` (SVC-035). (5) Offer a "different unit for this reserved rental" flow for the "At risk" list (SVC-024). (6) `handover.complete` and `return.scanIn` on swap lines are unchanged; they must call the lifecycle completion rule (SA-040).
- **asset-catalog:** host the SVC-S06 section on asset detail; accept the quarantine transition `available → inspection` and `inspection/available → repair` through the shared table with the reasons here (CAT-018, CAT-025).
- **customers:** add `preferred_locale` per recipient (one of the seven locales) so notices and the device page open in it; expose a server-side "verified contact email matches" check for SVC-011 without returning the email.
- **secure-links:** (1) Show `issue.report` on the device page and use the `svc.status.*` label map for LNK-042. (2) Allow `issue.report` through the public `public_code` path in addition to a token, with the limits of SVC-013. (3) Show a "To be returned" fixed label on the old unit of an open swap (LNK-044). (4) Add a language switch slot (§5.y).
- **evidence-video-ai:** accept direct photo ingestion for `issue_report` from the link API (up to 3, server re-encode, metadata strip) with `evidence.step = issue_report`; no video in P0 (SVC-012).
- **ai-intake:** *(Wave 5, #38: SVC-050 now allows up to 2 fixed in-form clarifier questions.)* consume the report as input (original text, locale, category, photos) and return a proposal with suggested type, `fault.category` and device match; mark `below_threshold` locales; ask the reporter nothing after submit (SVC-049, SVC-050).
- **vendors:** vendor-route REPAIR: `vendor.reportDone` only adds an event; `repair.verify` then `repair.recordResult` complete it (SVC-046).
- **notifications:** send `action_status_changed` for report-related actions using the fixed label map, in the reporter's or recipient's locale, never a date before SVC-031; remind on an overdue swap COLLECT.
- **home-and-reports:** consume the "swap awaiting collection" and "At risk reservations" selectors from this spec.
- **rental-finance:** billing continuity for a replacement line (no double charge) and cost summaries by unit, gated by `finance.read`.
- **rental-messaging (IP-gated):** any written reply to a reporter would live there, bound to the rental, asset or action. This spec adds no hook.
- **prototype (integrator):** screen `report` currently shows the business ID and "rented by Zephyr Labs". Under H-13 and SVC-002 it should show only the organization name and model name.
- **sync (CMD §3 / PowerSync):** reporter email and name are excluded from sync for roles without `customer.read`; needs a leak test (SVC-054).

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. Triage, planner, repair and history have no tab of their own: they are reached from the Actions table and action detail (SA-S02 "Open step"), and from asset detail. The report pages are link pages in the external link shell. **No unmapped custom UI.**

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| SVC-S01 | Report a problem (public page, device page action) | L | `/q/:public_code` (browser, no app); same form inside the recipient device page and `issue_report` links `/l/:token` | anyone with the code; recipient via link | Send report | Sticker QR; device page "Report a problem"; staff-issued link | SVC-002…013, SVC-056 |
| SVC-S02 | Report status | L | `/l/:token` (purpose `issue_report`, reporter link, OTP) | reporter (link) | Check status (OTP, then view) | Email from SVC-015; device page request list | SVC-014, SVC-015, SVC-031, SVC-056 |
| SVC-S03 | Triage | M, W | M: `Actions/:actionId/triage`. W: `/actions/:actionId/triage` (a `requested` REPAIR) | owner, operations (act); warehouse, technician (read, scoped) | Choose outcome (Repair, Replace, Collect first, Dismiss) | Actions table filter "Needs triage"; SA-S02 "Open step"; asset detail; accepted AI proposal | SVC-016…025, SVC-049, SVC-050 |
| SVC-S04 | Replacement planner | M, W | M: `Actions/:actionId/swap`. W: `/actions/:actionId/swap` (a REPLACE) | owner, operations (act); warehouse (read, own DELIVER and COLLECT) | Next step of the swap (Approve → Reserve → Create DELIVER and COLLECT → Start → Complete) | SA-S02 "Open step"; rental detail; Home exception | SVC-026…038, SVC-057, SVC-058, SVC-059 |
| SVC-S05 | Repair record | M, W | M: `Actions/:actionId/repair`. W: `/actions/:actionId/repair` (a REPAIR in `executing`) | owner, operations, technician (assigned) | Record result | SA-S02 "Open step"; My actions | SVC-039…048, SVC-055, SVC-059 |
| SVC-S06 | Service history (section) | M, W | Section inside asset detail | by `asset.read` | Open the linked action | Asset detail | SVC-045, SVC-060 |

### 6.2 Per-screen spec

#### SVC-S01 Report a problem (link page)

- **Purpose:** the reporter says what is wrong with one device. Answers *what changed* for staff later.
- **Content priority:**
  1. Header from `LinkPageShell`: organization name, "Report a problem", language switch
  2. Model name (from the label) and the question "What's wrong?"
  3. Eight category buttons (single select, icon plus text)
  4. Optional text (up to 1,000 characters; any of the seven scripts, romanised or mixed)
  5. Add photo (up to 3)
  6. Optional email: "Add your email to check progress later"
  7. **Send report**
- **Actions:** one primary: Send report. Secondary: change language, remove a photo. No attachments other than photos, no chat, no "contact us" box.
- **States:** form → OTP is not part of submit (report goes first); done page shows the reference and, if an email was given, "We sent a link to check progress. It needs a code." Invalid page is the neutral shell page.
- **Layout:** link 360–480 px single column.
- **Data:** link-api `issue.report` only (no SDK sync, no local database).

```
Link S01 (360 px)
┌────────────────────────────┐
│ Acme Rentals    [తెలుగు ▾] │
│ Report a problem           │
│ Dell Latitude 5440         │
│ What's wrong?              │
│ [✓ Won't charge ]          │
│ [  Won't turn on]          │
│ [  Screen       ]          │
│ [  Keyboard / trackpad]    │
│ [  Damage       ]          │
│ [  Slow or software]       │
│ [  Accessory problem]      │
│ [  Something else]         │
│ Tell us more (optional)    │
│ ┌────────────────────────┐ │
│ │charger light on nahi   │ │
│ │ఉంది, 2 din se         │ │
│ └────────────────────────┘ │
│ [📷 Add photo]  (0 of 3)   │
│ Email for updates (opt.)   │
│ [Send report]              │
│ Privacy · Powered by       │
│ Gearlivo                   │
└────────────────────────────┘
```

#### SVC-S02 Report status (link page)

- **Purpose:** the reporter sees how their report is going, without any customer data.
- **Content priority:** 1. Reference and the page title. 2. One fixed status label with an icon (Appendix C). 3. For a recipient link only: planned delivery date, once SVC-031 allows it. 4. Language switch.
- **Actions:** one primary: "Enter code" (the `OtpStep`), then read-only. No reply, no "contact us".
- **Data:** link-api `link.resolve`, `link.otp.request`, `link.otp.verify` (secure-links); the label is computed on the server from the attached action.

```
Link S02 after OTP
┌────────────────────────────┐
│ Acme Rentals    [English ▾]│
│ Report 7K3M9QX2PD          │
│ ◔ A replacement is being   │
│   arranged. We will        │
│   confirm the date.        │
└────────────────────────────┘
```

#### SVC-S03 Triage

- **Purpose:** *What's next* for a reported fault; *who has it* (unit and recipient).
- **Content priority:**
  1. `RecordHeader`: unit, model, `StateBadge` of the asset, the rental and recipient (if `customer.read`)
  2. Reporter flag: "Unverified reporter" (icon plus text) or "Recipient (verified)" or "Email matches the recipient"
  3. The original text(s) with a language label (native, romanised, mixed), category, photos in `EvidenceGrid`
  4. Optional `AIProposalCard` ("Possible …, needs your review") with the "Not available in this language yet" fallback
  5. Triage outcome picker (only eligible outcomes); the "Confirmed with the recipient" tick when required (SVC-021)
  6. "Take out of the rental pool now" (preselected for `available` units) and the "At risk" reservations list
  7. `ActionTimeline` (events only)
- **Primary next step by state and role:**

| Action state | Operations / owner | Warehouse / technician |
|---|---|---|
| `requested` | "Choose an outcome" (this screen) | none (read only) |
| `proposed` (REPLACE awaiting approval) | If not the proposer: "Review approval" (SA-S04). If proposer: `DisabledReason` "Another person must approve" | none |
| any later state | "Open step" to S04 or S05 | none |

- **Actions:** primary: **Propose** (the chosen outcome). Secondary: Quarantine toggle, Dismiss (`ConfirmDangerous`, reason `no_longer_needed`).
- **Data:** `useAction(id)`, `useIssueReports(actionId)`, `useAssetServiceContext(assetId)`; commands `service.quarantine`, `action.propose` (REPAIR with route and confirmed fault; REPLACE with `supersedes_action_id`; COLLECT), `action.cancel`, `ai.proposal.accept`.

```
Web S03 (lg+)
┌ Actions / REPAIR · GL-000207 · MacBook Air M2 ── [Requested] ────────┐
│ Reports (2)                         │ Unit and rental                 │
│ ⚠ Unverified reporter · 09:14       │ GL-000207 · Out                 │
│   Won't charge · Telugu + English   │ R-1042 · Zephyr Labs            │
│   "charger light on nahi ఉంది..."   │ Recipient Kabir Mehta           │
│   [photo][photo]                    │ Held later: R-1056 (at risk)    │
│ ✓ Recipient · 11:02                 │                                 │
│   Won't charge · English            │ ✨ Possible: charging fault,    │
│                                     │   replacement. Needs your review│
│ Outcome  (•) Replace ( ) Repair     │                                 │
│          ( ) Collect first          │                                 │
│ [✓] Confirmed with the recipient    │                                 │
│ [✓] Take out of pool now (n/a: out) │                                 │
│ Timeline: Requested 09:14 (report)  │ [Propose replacement]           │
└─────────────────────────────────────────────────────────────────────┘
```

#### SVC-S04 Replacement planner

- **Purpose:** *Who has it* (both chains), *what's next*, *what to collect*.
- **Content priority:**
  1. `RecordHeader`: REPLACE, rental, recipient, `StateBadge`, blocked reason `awaiting_stock` if any
  2. `ApprovalBanner` when `proposed`
  3. Swap progress label (`awaiting_delivery`, `awaiting_collection`, `closed`, `closed_unrecovered`) with icon plus text
  4. **Two chains side by side:** New unit (chosen unit, reservation window, DELIVER state, custodian, acknowledged by) and Old unit (faulty unit, state, custodian, COLLECT state and due, "Not collected yet" flag)
  5. Replacement picker with `ConflictAlternatives` and the no-stock state
  6. Customer-facing line: "Date not confirmed" until SVC-031 is met
  7. `ActionTimeline`
- **Primary next step by state:**

| REPLACE state / swap | Operations / owner |
|---|---|
| `proposed` | Approve (if not the proposer, SA-S04) |
| `approved`, no reservation | "Reserve a replacement" |
| `approved`, reserved, no DELIVER and COLLECT | "Create DELIVER and COLLECT" |
| `blocked(awaiting_stock)` | "Try again" after Unblock |
| `assigned` | "Start swap" (`action.start`) |
| `executing`, new unit not acknowledged | none; `DisabledReason` "Waiting for the new unit to be acknowledged" |
| `executing`, acknowledged | "Complete replacement" |
| `completed`, `awaiting_collection` | "Open COLLECT" (stays visible) |

- **Secondary:** Block, Cancel swap (`ConfirmDangerous`: releases the reservation), Mark old unit lost (`ConfirmDangerous`, owner or operations, `asset.markLost`).
- **Data:** `useAction`, `useSwap(actionId)`, `useReplacementCandidates(lineId, window)`; commands `action.approve`, `replacement.reserve`, `action.propose` (DELIVER, COLLECT), `action.assign`, `action.start`, `replacement.complete`, `action.block`, `action.unblock`, `action.cancel`.

```
Web S04 (xl)
┌ Actions / REPLACE A-5521 · R-1042 · Zephyr Labs ── [Executing] ─────┐
│ Swap: ◔ Awaiting collection                                         │
│ ┌ New unit ─────────────────┐ ┌ Old unit ─────────────────────────┐ │
│ │ GL-000240 · Out           │ │ GL-000207 · Out                   │ │
│ │ Reserved 28 Oct → 28 Feb  │ │ With Kabir Mehta                  │ │
│ │ DELIVER  ✓ Completed      │ │ COLLECT  ◔ Assigned · due 18:00   │ │
│ │ Acknowledged by Kabir 14:20│ │ ⚠ Not collected yet              │ │
│ └───────────────────────────┘ └───────────────────────────────────┘ │
│ Delivery date: confirmed (DELIVER assigned) · Same rate, no change  │
│ [Complete replacement]    Cancel swap · Mark old unit lost          │
└─────────────────────────────────────────────────────────────────────┘
```

#### SVC-S05 Repair record

- **Purpose:** *What changed* on the unit: diagnosis, cost, result.
- **Content priority:** 1. `RecordHeader` (unit, `StateBadge`, route). 2. Latest diagnosis and count. 3. Cost lines and total (only with `finance.read` scope; otherwise "Hidden"). 4. Result form. 5. Evidence (`EvidenceCapture`, `EvidenceGrid`). 6. Next steps after the result (INSPECT, or Retire). 7. `ActionTimeline`.
- **Primary next step:** `assigned` → Start; `executing` with no diagnosis → "Record diagnosis"; with a diagnosis → "Record result"; `verified` (vendor route) → "Record result"; unit `out` → `DisabledReason` "Collect the device first".
- **Secondary:** Add cost line (operations, owner; online), Verify (vendor route), Add note.
- **Data:** `useAction`, `useRepair(actionId)`; commands `repair.recordDiagnosis`, `repair.recordCost`, `repair.recordResult`, `repair.verify`, `evidence.capture`.

```
Mobile S05 (executing)
┌──────────────────────────┐
│ ← Repair · GL-000207     │
│ [Executing] In house     │
│ Diagnosis (1)            │
│  Charger/adapter faulty  │
│  Note: "DC jack loose"   │
│ + Record diagnosis       │
│ Cost  (hidden for you)   │
│ Result                   │
│ (•) Repaired             │
│ ( ) Not repairable       │
│ ( ) No fault found       │
│ Evidence 2 stored        │
│ [Record result]          │
└──────────────────────────┘
```

#### SVC-S06 Service history (section)

- **Purpose:** *What changed* on this unit over time.
- **Content priority:** 1. Open service action (if any) with its state. 2. Rows newest first: report (category, reporter flag), quarantine, repair (cause, result, cost for permitted roles), swap ("replaced by GL-000240" / "replacement for GL-000207"). 3. "Show older".
- **Actions:** tap a row opens the linked action. No composer.
- **Data:** `useServiceHistory(assetId)` over the local replica; `history.fetchOlder` for older rows (search-and-history).

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| SVC-S01 page frame, language switch | `Card`, `Select` | n/a (link pages are web) | `LinkPageShell` (+ `localeSwitch`, §5.y) | Four states only (SHL-038) |
| SVC-S01 category picker | `RadioGroup` styled as buttons | n/a | none (form field) | Icon plus text; one selection |
| SVC-S01 text, email, photos | `Textarea`, `Input`, file input | n/a | none | Photos resized in page; 3 max |
| SVC-S01 done, invalid | `Alert` | n/a | `LinkPageShell` states | Neutral page for invalid |
| SVC-S02 status, code | `Card`, `InputOTP` | n/a | `LinkPageShell`, `OtpStep`, `StatusChip` | One fixed label |
| SVC-S03 header and flags | `Card`, `Badge` | `Card` | `RecordHeader`, `DetailLayout`, `StateBadge`, `StatusChip` | Flag uses icon plus text |
| SVC-S03 reports and photos | `Card` | `Card` | `EvidenceGrid` | Only `stored` shown as proof |
| SVC-S03 AI card | `Card`, `Alert` | `Card`, `Alert` | `AIProposalCard`, `AISuggestionPanel` | "Possible …, needs your review" |
| SVC-S03 outcome picker, tick | `RadioGroup`, `Checkbox` | `RadioGroup`, `Checkbox` | `PrimaryActionBar`, `DisabledReason` | One primary |
| SVC-S03 dismiss | `AlertDialog` | `AlertDialog` | `ConfirmDangerous` | Reason code required |
| SVC-S03 timeline | none | none | `ActionTimeline` | No input slot |
| SVC-S04 header, banner | `Card`, `Alert` | `Card`, `Alert` | `RecordHeader`, `ApprovalBanner`, `StateBadge` | |
| SVC-S04 two chains | `Card` x2 in two panes | `Card` stacked | `AssetCard`, `ActionTimeline`, `StateBadge`, `OrgDate` | Pattern, not a new composite (§5.y) |
| SVC-S04 picker and conflict | `Select`, `Table` | `RecordList` | `ConflictAlternatives`, `AssetCard`, `DateRangeField` | No-stock uses `EmptyState` |
| SVC-S04 swap dangerous actions | `AlertDialog` | `AlertDialog` | `ConfirmDangerous` | Cancel swap; mark lost |
| SVC-S05 header, result form | `Card`, `RadioGroup`, `Textarea` (note) | `Card`, `RadioGroup` | `RecordHeader`, `PrimaryActionBar` | Note max 500 |
| SVC-S05 cost lines | `Table`, `Input` | `RecordList` | `MoneyAmount`, `DataTable` (web), `RecordList` (mobile) | Hidden without scope |
| SVC-S05 evidence | n/a | camera | `EvidenceCapture`, `EvidenceUploader`, `EvidenceGrid` | Offline capture |
| SVC-S06 history | `Table` | `FlashList` | `RecordList`, `DataTable`, `StateBadge`, `OrgDate`, `ActionTimeline` | Read only |

### 6.4 States matrix

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| SVC-S01 | Skeleton form `svc.report.loading` | n/a | n/a | Form | n/a | `common.noConnection` with retry; draft kept in memory | "Sending…" `svc.report.sending` | n/a (never queued) | Done page `svc.report.done.title` | `VALIDATION_FAILED` per field; `MEDIA_LIMIT_EXCEEDED` → `cmd.error.mediaLimitExceeded`; `RATE_LIMITED` → `cmd.error.rateLimited`; `LINK_INVALID` → `common.notAvailable` | n/a | n/a | Send disabled until a category is chosen `svc.report.needCategory` | `ErrorState` `svc.report.error` |
| SVC-S02 | Skeleton `svc.status.loading` | n/a | n/a | Fixed label | `StaleLabel` | `common.noConnection` | n/a | n/a | n/a | `OTP_INVALID` → `lnk.error.otpInvalid`; `LINK_INVALID` → `common.notAvailable` | n/a | n/a | Enter code step `svc.status.needCode` | `ErrorState` |
| SVC-S03 | `LoadingSkeleton` | n/a (reached from an action) | `svc.triage.noReports` (action created by staff) | Reports and outcome picker | `StaleLabel` | Outcome controls disabled `common.offline.needsConnection`; reading works | "Proposing…" | n/a | n/a | `DUPLICATE_OPEN_ACTION` → `sa.error.duplicateOpen`; `ACTION_TARGET_INELIGIBLE` → `sa.error.targetIneligible`; `INVALID_TRANSITION` → `cmd.error.invalidTransition`; `VALIDATION_FAILED` (tick missing) → `svc.triage.needConfirm` | `STALE_STATE` → `cmd.error.staleState`, reload | Actions hidden for roles without `action.propose` | Outcomes not eligible show reason `svc.triage.outcomeDisabled.*` | `ErrorState` |
| SVC-S04 | `LoadingSkeleton` | n/a | n/a | Two chains | `StaleLabel` | Reserve, complete, cancel disabled `common.offline.needsConnection`; chains readable | "Reserving…" `svc.swap.reserving` | n/a | n/a | `RESERVATION_CONFLICT` → `cmd.error.reservationConflict` + alternatives; `NO_REPLACEMENT_AVAILABLE` → `svc.error.noReplacement`; `REPLACEMENT_UNIT_INELIGIBLE` → `svc.error.unitIneligible`; `REPLACEMENT_NOT_ACKNOWLEDGED` → `svc.error.notAcknowledged`; `FORBIDDEN` (`separation_of_duties`) → `sa.error.selfApproval` | `ConflictAlternatives` (RESERVATION_CONFLICT) | Money impact row hidden without `finance.read` | "Waiting for the new unit to be acknowledged" `svc.swap.waitAck`; Complete disabled until then | `ErrorState` |
| SVC-S05 | `LoadingSkeleton` | "No diagnosis yet" `svc.repair.noDiagnosis` | n/a | Diagnosis, cost, result | `StaleLabel` | v1: diagnosis, result, cost and verify disabled `common.offline.needsConnection`, nothing queued (SVC-062); v1.x: diagnosis and result work and show `queued` | "Saving…" | "Queued: saved on this device" `common.queued` | "Synced" `common.synced` | `REPAIR_ASSET_OUT` → `svc.error.repairAssetOut`; `EVIDENCE_MISSING` → `cmd.error.evidenceMissing`; `INVALID_TRANSITION`; `FORBIDDEN` → `cmd.error.forbidden` | `STALE_STATE` → `cmd.error.staleState` | Cost block shows "Hidden" `svc.repair.costHidden` for roles without scope | "Collect the device first" `svc.repair.collectFirst` | `ErrorState` |
| SVC-S06 | `LoadingSkeleton` | "No service history for this unit" `svc.history.empty` | n/a | Typed rows | `StaleLabel` | Reads from replica; "Show older" disabled `common.offline.needsConnection` | n/a | n/a | n/a | n/a | n/a | Cost column hidden without scope | n/a | `ErrorState` |

### 6.5 Copy

Rules: sentence case; verified facts only; AI wording is "Possible …, needs your review"; no string concatenation; plan for 40% text expansion (Hindi and Dravidian scripts). Error copy reuses the CMD error-code copy keys. **Keys under `svc.report.*`, `svc.status.*` and `svc.notice.*` are customer-facing and are shipped in all seven locales (`en-IN`, `hi-IN`, `te-IN`, `ta-IN`, `kn-IN`, `mr-IN`, `bn-IN`); the table gives English.** Staff keys are also translated (H-24), but English is the review baseline.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `svc.report.title` | Report a problem | Page title (h1) | 30 | none |
| `svc.report.loading` | Loading… | Skeleton label | 20 | none |
| `svc.report.question` | What's wrong? | Above categories | 30 | none |
| `svc.report.category.wont_charge` | Won't charge | Laptop does not charge | 28 | none |
| `svc.report.category.wont_turn_on` | Won't turn on | | 28 | none |
| `svc.report.category.screen` | Screen problem | | 28 | none |
| `svc.report.category.keyboard_trackpad` | Keyboard or trackpad | | 28 | none |
| `svc.report.category.damage` | Damage | Physical damage | 28 | none |
| `svc.report.category.slow_or_software` | Slow or software problem | | 32 | none |
| `svc.report.category.accessory_problem` | Charger or accessory problem | | 36 | none |
| `svc.report.category.other` | Something else | | 28 | none |
| `svc.report.textLabel` | Tell us more (optional) | Any language is fine | 40 | none |
| `svc.report.textHelp` | You can write in your own language. | | 60 | none |
| `svc.report.textCount` | {count, number} of {max, number} characters | Latin digits | 40 | `count`, `max` |
| `svc.report.photoAdd` | Add photo | | 20 | none |
| `svc.report.photoCount` | {count, plural, =0 {No photos} one {# photo} other {# photos}} of 3 | | 30 | `count` |
| `svc.report.emailLabel` | Email for updates (optional) | Used only to check progress | 40 | none |
| `svc.report.emailHelp` | We use it only to send a link to check progress. | | 70 | none |
| `svc.report.submit` | Send report | Primary | 20 | none |
| `svc.report.sending` | Sending… | | 20 | none |
| `svc.report.needCategory` | Choose what's wrong to continue | `DisabledReason` | 50 | none |
| `svc.report.done.title` | Report sent | h1 after submit | 24 | none |
| `svc.report.done.body` | Thank you. We will look at it. We can't promise a date yet. | No date, no promise | 90 | none |
| `svc.report.done.reference` | Your reference: {ref} | Reference is Latin | 40 | `ref` |
| `svc.report.done.emailSent` | We sent a link to check progress. It asks for a code. | Only if an email was given | 80 | none |
| `svc.report.invalid.title` | Nothing to show for this label | Neutral page for unknown, unbound pool, `retired` and `lost` codes (SVC-003); the only text for these cases, also used by asset-catalog and marketing-site (amended 2026-12-01, integration) | 40 | none |
| `svc.report.invalid.body` | Check the label or ask the person who gave you the device. | No organization name here; same page as the title (SVC-003) | 80 | none |
| `svc.report.error` | We couldn't send your report. Try again. | | 60 | none |
| `svc.report.language` | Language | Switch label | 16 | none |
| `svc.status.title` | Your report | h1 | 24 | none |
| `svc.status.needCode` | Enter the code we sent to your email | OTP step | 50 | none |
| `svc.status.loading` | Loading… | | 20 | none |
| `svc.status.label.received` | We have your report | Fixed label | 40 | none |
| `svc.status.label.underReview` | We are looking at your report | `requested`, `proposed` | 48 | none |
| `svc.status.label.repairArranged` | A repair is being arranged | REPAIR approved to executing | 48 | none |
| `svc.status.label.replacementArranging` | A replacement is being arranged. We will confirm the date. | No date (SVC-031) | 70 | none |
| `svc.status.label.replacementPlanned` | Replacement planned for {date} | Only on recipient link after SVC-031 | 50 | `date` (org date) |
| `svc.status.label.collectOld` | Please keep the old device ready to return | Old unit awaiting collection | 60 | none |
| `svc.status.label.resolved` | This is resolved | Completed | 30 | none |
| `svc.status.label.closed` | This report is closed | Cancelled or dismissed | 30 | none |
| `svc.notice.statusChanged` | Update on your report {ref}: {label} | Template for `action_status_changed`; label from the map above | 90 | `ref`, `label` |
| `svc.triage.title` | Triage | h1 | 20 | none |
| `svc.triage.noReports` | No customer report on this fault. It was recorded by staff. | | 70 | none |
| `svc.triage.flag.unverified` | Unverified reporter | Icon plus text | 24 | none |
| `svc.triage.flag.recipient` | Recipient (verified) | | 24 | none |
| `svc.triage.flag.emailMatches` | Email matches the recipient | | 32 | none |
| `svc.triage.language.native` | Written in {language} | Language label of original text | 32 | `language` |
| `svc.triage.language.romanised` | Written in {language} with English letters | | 48 | `language` |
| `svc.triage.language.mixed` | Mixed languages | Code-mixed | 24 | none |
| `svc.triage.ai.notAvailable` | Not available in this language yet | AI below threshold | 40 | none |
| `svc.triage.ai.possible` | Possible {intent}, needs your review | AI card title | 60 | `intent` |
| `svc.triage.needsConfirmation` | Needs confirmation: {fact} | Ambiguity; no question is sent to the reporter | 60 | `fact` |
| `svc.triage.outcome.repair` | Repair | | 16 | none |
| `svc.triage.outcome.replace` | Replace | | 16 | none |
| `svc.triage.outcome.collectFirst` | Collect first, then repair | | 30 | none |
| `svc.triage.outcome.dismiss` | Dismiss | | 16 | none |
| `svc.triage.outcomeDisabled.notOut` | Only for a device that is with the customer | `DisabledReason` | 60 | none |
| `svc.triage.needConfirm` | Confirm with the recipient first | Required tick | 50 | none |
| `svc.triage.confirmedRecipient` | Confirmed with the recipient | The tick | 40 | none |
| `svc.triage.quarantine` | Take out of the rental pool now | Preselected for available units | 48 | none |
| `svc.triage.atRisk` | {count, plural, one {# future rental is at risk} other {# future rentals are at risk}} | | 60 | `count` |
| `svc.triage.dismiss.title` | Dismiss this report? | `ConfirmDangerous` | 36 | none |
| `svc.triage.dismiss.body` | The unit stays as it is. The reporter will see "This report is closed". | | 90 | none |
| `svc.swap.title` | Replacement | | 20 | none |
| `svc.swap.progress.awaiting_delivery` | Waiting for the new unit | Derived label | 32 | none |
| `svc.swap.progress.awaiting_collection` | Waiting for the old unit to come back | | 44 | none |
| `svc.swap.progress.closed` | Swap complete | | 24 | none |
| `svc.swap.progress.closed_unrecovered` | Swap closed, old unit not recovered | | 44 | none |
| `svc.swap.newUnit` | New unit | Chain heading | 16 | none |
| `svc.swap.oldUnit` | Old unit | Chain heading | 16 | none |
| `svc.swap.notCollected` | Not collected yet | Icon plus text | 24 | none |
| `svc.swap.dateNotConfirmed` | Date not confirmed | Staff view before SVC-031 | 24 | none |
| `svc.swap.reserve` | Reserve a replacement | Primary | 30 | none |
| `svc.swap.reserving` | Reserving… | | 20 | none |
| `svc.swap.createActions` | Create DELIVER and COLLECT | Primary | 30 | none |
| `svc.swap.waitAck` | Waiting for the new unit to be acknowledged | `DisabledReason` | 50 | none |
| `svc.swap.complete` | Complete replacement | Primary | 30 | none |
| `svc.swap.noStock` | No unit is available for these dates | `EmptyState` | 50 | none |
| `svc.swap.noStock.block` | Wait for stock | Runs `action.block` with `awaiting_stock` | 24 | none |
| `svc.swap.sameRate` | Same rate. No price change. | | 30 | none |
| `svc.swap.differentModel` | Different model from the old unit | Flag | 40 | none |
| `svc.swap.cancel.title` | Cancel this replacement? | `ConfirmDangerous` | 36 | none |
| `svc.swap.cancel.body` | The reserved unit is released and open delivery and collection are cancelled. The fault goes back to triage. | | 120 | none |
| `svc.swap.markLost.title` | Mark the old unit lost? | `ConfirmDangerous` | 36 | none |
| `svc.swap.markLost.body` | The swap closes without the old unit. Charges are decided separately. | | 90 | none |
| `svc.repair.title` | Repair | | 16 | none |
| `svc.repair.noDiagnosis` | No diagnosis yet | | 28 | none |
| `svc.repair.recordDiagnosis` | Record diagnosis | | 24 | none |
| `svc.repair.recordResult` | Record result | Primary | 24 | none |
| `svc.repair.collectFirst` | Collect the device first | `DisabledReason` | 30 | none |
| `svc.repair.costHidden` | Hidden | Cost without scope | 12 | none |
| `svc.repair.result.repaired` | Repaired | | 20 | none |
| `svc.repair.result.not_repairable` | Not repairable | | 24 | none |
| `svc.repair.result.no_fault_found` | No fault found | | 24 | none |
| `svc.repair.notRepairable.title` | Record as not repairable? | `ConfirmDangerous` | 36 | none |
| `svc.repair.notRepairable.body` | The repair closes. The unit stays out of rental until you retire it or start a new repair. | | 110 | none |
| `svc.repair.retire` | Retire this unit | Owner only | 24 | none |
| `svc.repair.inspectNext` | Next: inspect before it can be rented | | 50 | none |
| `svc.history.title` | Service history | Section title | 24 | none |
| `svc.history.empty` | No service history for this unit | | 40 | none |
| `svc.history.replacedBy` | Replaced by {unit} | | 36 | `unit` |
| `svc.history.replacementFor` | Replacement for {unit} | | 36 | `unit` |
| `svc.error.noReplacement` | No unit is available for these dates. | `NO_REPLACEMENT_AVAILABLE` | 60 | none |
| `svc.error.unitIneligible` | That unit can't be reserved. Choose another. | `REPLACEMENT_UNIT_INELIGIBLE` | 60 | none |
| `svc.error.repairAssetOut` | This device is still with the customer. Collect it first. | `REPAIR_ASSET_OUT` | 70 | none |
| `svc.error.notAcknowledged` | The new unit hasn't been acknowledged yet. | `REPLACEMENT_NOT_ACKNOWLEDGED` | 60 | none |

### 6.6 Accessibility checklist

For SVC-S01 (link page):
- [ ] Focus order: language switch, category group, text, photos, email, Send. Focus moves to the `h1` on each state change.
- [ ] Every action is reachable by keyboard; category buttons are a radio group with arrow keys.
- [ ] Accessible names: each category has an `aria-label` equal to its text; the language switch states the current language.
- [ ] Errors and "Report sent" are announced in a polite live region.
- [ ] Touch targets 44px for category buttons and Send; ≥ 24px otherwise.
- [ ] Colours from tokens only; contrast passes in light and dark.
- [ ] No state by colour alone; the selected category shows a check icon and text.
- [ ] Reduced motion respected.
- [ ] Text scales to 200% without clipping in every script (Telugu, Tamil, Kannada, Bengali, Devanagari line heights tuned).
- [ ] Errors are tied to fields (`aria-describedby`); each passage declares its `lang`.
- [ ] Photo attach has a camera and a file route; no scanning is needed.
- [ ] No signature involved.

For SVC-S02 (link page): the same list; focus lands on the `h1` after the code; the status label is in a live region; OTP input uses `autocomplete="one-time-code"` and a visible resend wait.

For SVC-S03 (triage):
- [ ] Focus order: header, reports, AI card, outcome picker, tick, quarantine toggle, primary.
- [ ] Every action reachable by keyboard (web); the dismiss dialog traps and returns focus.
- [ ] `aria-label` on the flag chip; each photo has an alt text "Photo 1 of 3 from the reporter".
- [ ] Status changes announced in a polite live region.
- [ ] Touch targets ≥ 48dp (mobile); 44px for the primary (web).
- [ ] Colours from tokens; the flag uses icon plus text.
- [ ] Reduced motion respected; text scales to 200%.
- [ ] Errors tied to fields; the missing tick error is tied to the checkbox.
- [ ] A manual alternative to the picker exists: all outcomes are plain radio buttons.

For SVC-S04 (planner):
- [ ] Focus order: header, swap progress, new unit chain, old unit chain, picker, primary.
- [ ] Both chains are navigable by keyboard in the same order on every breakpoint.
- [ ] Each chain is a labelled region ("New unit", "Old unit"); `StateBadge` carries text.
- [ ] Reservation and swap changes are announced politely.
- [ ] Touch targets ≥ 48dp (mobile); 44px for the primary (web).
- [ ] The "Not collected yet" flag has an icon and text.
- [ ] Reduced motion, 200% text, token colours.
- [ ] Errors tied to the picker; `ConflictAlternatives` is a keyboard-operable list.
- [ ] Unit selection works by typing a business ID (`ScanField`) as well as scanning where scanning is offered.

For SVC-S05 (repair record):
- [ ] Focus order: header, diagnosis, cost, result, evidence, primary.
- [ ] Keyboard access on web; result is a radio group.
- [ ] Accessible names for evidence thumbnails and cost lines.
- [ ] Queued/synced/rejected states announced politely.
- [ ] Touch targets ≥ 48dp; capture button ≥ 48dp.
- [ ] Token colours; state never by colour alone.
- [ ] Reduced motion; text 200%.
- [ ] Field errors tied to inputs; note counter announced.
- [ ] Camera capture has a gallery alternative.

For SVC-S06 (history section):
- [ ] Focus order follows rows newest first; each row is a link with a full accessible name ("Repair, repaired, 20 Oct").
- [ ] Keyboard reachable; section heading level follows the page.
- [ ] Row state has icon plus text; token colours; 200% text; reduced motion; touch targets ≥ 48dp.

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| SVC-S01 | Centered 480px column | Same | Same | Full width | Single column, 44px targets | n/a | n/a |
| SVC-S02 | Centered 480px | Same | Same | Full width | Single column | n/a | n/a |
| SVC-S03 | Two panes: reports left, unit and AI right | Two panes | Stacked | Stacked | n/a | Single column, `PrimaryActionBar` pinned | Same, photos in a grid of 2 |
| SVC-S04 | Two chains side by side plus side timeline | Two chains side by side | Chains stacked | Stacked | n/a | Chains stacked, new unit first | Chains stacked |
| SVC-S05 | Two panes: record left, evidence right | Two panes | Stacked | Stacked | n/a | Single column, result pinned | Same |
| SVC-S06 | Table section | Table section | Cards | Cards | n/a | Cards | Cards |

### 6.8 Offline and permission variants

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| SVC-S01 | No (link page never queues; "No connection" with retry) | Send report | n/a (external) | n/a | n/a | n/a |
| SVC-S02 | No | Enter code, refresh | n/a (external) | n/a | n/a | n/a |
| SVC-S03 | Read only from the replica | Propose, Quarantine, Dismiss | full | full | read-only | read-only (assigned only) |
| SVC-S04 | Read only | Approve, Reserve, Create DELIVER and COLLECT, Complete, Cancel swap, Mark lost | full | full | read-only (own DELIVER and COLLECT through SA) | hidden |
| SVC-S05 | v1: read only (SVC-062). v1.x: yes for diagnosis and result (`queued`) | v1: Diagnosis, Result, Cost, Verify. v1.x: Cost, Verify | full | full | hidden | full (assigned REPAIR; cost hidden) |
| SVC-S06 | Yes (replica) | Show older | full | full (cost per scope) | read-only (no cost) | read-only (assigned units, no cost) |

### 6.9 Instrumentation (optional)

Funnel events, no personal data and no free text: `report_page_opened`, `report_category_chosen`, `report_submitted` (with `language_detection.kind`, locale, photo count, reporter kind), `triage_outcome_chosen`, `swap_reserved`, `swap_closed` (with elapsed hours), `repair_result_recorded`. Used for the north-star metric "time from report to ready unit" (PRD §8.1).

## 7. Acceptance tests

Tools: Vitest, Testcontainers, Playwright (web), Maestro (mobile), axe (a11y).

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| SVT-001 | integration | **Given** a report is stored **when** an `UPDATE` or `DELETE` is attempted, or a status, priority, assignee or comment column is looked for **then** the database rejects the write and the schema has none of those columns; a report row always has an `asset_id` and an action link. | SVC-001 |
| SVT-002 | e2e-web | **Given** a signed-out browser with no app **when** `/q/<public_code>` of a rented unit opens **then** the form shows the org name and model name only; the response and DOM contain no serial, business ID, customer, recipient, rental, date or state. | SVC-002, SVC-053 |
| SVT-003 | integration | **Given** an unknown code, an unclaimed pool code, a pool code in a claimed batch but not bound to a unit, a `retired` unit, a `lost` unit, and a code of another organization's `lost` unit **when** each page loads in a signed-out browser **then** the response body, status and timing class are byte-identical (apart from the request id), the page reads "Nothing to show for this label" and "Check the label or ask the person who gave you the device.", and none names an organization, shows a form or offers sign-up. **Amended 2026-12-01, integration:** the unbound pool cases and the single text. | SVC-003 |
| SVT-004 | unit | **Given** the category list **when** validated **then** exactly the eight codes are accepted and any other value is `VALIDATION_FAILED`. | SVC-004 |
| SVT-005 | integration | **Given** a valid category, 3 photos and an email **when** `issue.report` runs **then** a report, a 10-character reference and an emailed reporter link exist, and the response contains no customer or rental field; a missing category is `VALIDATION_FAILED`; text of 1,001 characters is rejected. | SVC-005 |
| SVT-006 | e2e-web | **Given** the report page **when** opened with each of the seven locales (query, saved choice, browser header) **then** all strings render in that locale, `lang` is set, the fallback chain is saved choice → browser → org default → `en-IN`, serials and the reference show Latin digits, and the language switch works. | SVC-006 |
| SVT-007 | integration | **Given** Telugu text, romanised Hindi and a Telugu–English mix **when** submitted **then** each is stored byte-for-byte with the right `language_detection.kind` and page locale, a staff view shows the original, and no translation overwrites it. | SVC-007 |
| SVT-008 | unit | **Given** a report whose text contains "28/10", "5CD123" and "₹4,500" and an AI result extracting them **when** the triage sheet loads **then** none is copied into any record until a human confirms it; the confirm step writes the confirmed value with the confirming user. | SVC-008 |
| SVT-009 | integration | **Given** an open REPAIR on a unit **when** two reports arrive concurrently **then** exactly one action exists, both reports attach with `report_attached` events, each reporter gets a distinct reference and an identical response shape, and the partial unique index (not application code) prevented a second action. | SVC-009 |
| SVT-010 | integration | **Given** a unit with no open action **when** a report arrives **then** one REPAIR in `requested` with origin `link_request` exists (via B1), linked to the rental if the unit is `out`, with the report attached. | SVC-010 |
| SVT-011 | integration | **Given** a public report with an email that passes OTP and matches the unit's current recipient's verified contact **when** staff open it **then** it shows "Email matches the recipient"; with a non-matching email it stays "Unverified reporter"; the reporter and the response never learn the result; a report from the recipient device page after OTP shows "Recipient (verified)". | SVC-011 |
| SVT-012 | integration | **Given** a PNG renamed `.jpg`, an executable renamed `.jpg`, a 4 MB photo, a 4th photo, and a JPEG with GPS EXIF **when** submitted **then** the fake image and executable are rejected (`VALIDATION_FAILED`), the large and extra files `MEDIA_LIMIT_EXCEEDED` with limits, and the accepted JPEG is re-encoded with no EXIF, stored as step `issue_report` under the org prefix; video is rejected. | SVC-012 |
| SVT-013 | integration | **Given** the limits **when** 11 reports hit one code in an hour, 6 come from one IP, 4 use one email in a day, and the honeypot is filled **then** the extra ones get `429 RATE_LIMITED` with `Retry-After` and no code-existence hint, the honeypot report is dropped silently; with Valkey down the endpoint fails closed. | SVC-013 |
| SVT-014 | unit | **Given** each attached-action state (Appendix C) **when** the label is computed **then** it matches the table, is not stored, and the same map feeds the reporter page, the device page and the notice. | SVC-014 |
| SVT-015 | integration | **Given** a public report with an email **when** accepted **then** an `issue_report` link with `requires_otp = true`, scope of that one report and no customer data in the view exists, issued by the internal call (a staff `link.issue` cannot create it); before the OTP the page shows no label. | SVC-015 |
| SVT-016 | integration | **Given** an unverified public report on an `available` unit **when** it is stored **then** the unit stays `available`, no reservation, custody or money row changes; only a human `service.quarantine` can move it. | SVC-016, SVC-023 |
| SVT-017 | e2e-web | **Given** two reports (one Telugu–English, one English) on one action **when** staff open the triage sheet **then** both show original text with language labels, categories, photos and flags; the unit appears with the rental and recipient for `customer.read` roles and without them for others. | SVC-017 |
| SVT-018 | unit | **Given** unit states and rental states **when** eligibility runs **then** Replace is offered only for an `out` line on an `active` or `partially_returned` rental, Collect first only for `out`, Repair not for `retired` or `lost`, Dismiss always; the UI and server agree. | SVC-018 |
| SVT-019 | integration | **Given** a `requested` REPAIR **when** Repair with route `in_house`, fault and estimate is proposed **then** it becomes `approved` (auto, `no_approval_point`) with the confirmed fault; with route `vendor` it is handed to vendors. | SVC-019 |
| SVT-020 | integration | **Given** a `requested` REPAIR with two reports **when** Replace is proposed with `supersedes_action_id` and the REPLACE insert fails **then** nothing changes; when it succeeds the REPAIR is `cancelled` (`superseded`), the REPLACE exists, both reports point to it, in one transaction. | SVC-020 |
| SVT-021 | integration | **Given** only an unverified report **when** Replace is proposed without the tick **then** the server rejects with `VALIDATION_FAILED`; with the tick it succeeds and the attestation is stored; with a recipient-verified report no tick is required. | SVC-021 |
| SVT-022 | integration | **Given** a `requested` REPAIR **when** Dismiss with `no_longer_needed` runs **then** it is `cancelled`, the reports stay, and the reporter label is "This report is closed". | SVC-022, SVC-059 |
| SVT-023 | integration | **Given** units in each state **when** `service.quarantine` runs **then** `available → inspection` succeeds with reason and action id (by owner, operations, warehouse and a technician on an assigned action), every other state is `INVALID_TRANSITION`, and the unit then fails availability checks. | SVC-023, SVC-047 |
| SVT-024 | integration | **Given** a unit with a `held` reservation next month **when** it is quarantined **then** the reservation is listed "At risk" for rental readers and is not released or changed. | SVC-024 |
| SVT-025 | integration | **Given** an `out` unit with an open REPAIR **when** it is scanned in **then** it lands in `inspection` (GP-022) and `inspection.markReady` rejects with the blocker "open service action" until the action is closed. | SVC-025, SVC-047 |
| SVT-026 | integration | **Given** a REPLACE proposal under policy v3 with "replacement" on **when** proposed **then** it is `proposed`, nothing is reserved and no line exists; with the point off it is auto-approved with reason `point_off`; input missing the reason code is `VALIDATION_FAILED`. | SVC-026 |
| SVT-027 | integration | **Given** a proposal with a suggested unit **when** approved and the unit is free **then** the reservation is made in the approval transaction; **when** it was taken meanwhile **then** approve returns `RESERVATION_CONFLICT`, the action stays `proposed` and alternatives show; **when** there is no suggested unit **then** approval allocates nothing. | SVC-027 |
| SVT-028 | integration | **Given** a REPLACE in `approved`, `assigned`, `blocked(awaiting_stock)`, `proposed` and `completed` **when** `replacement.reserve` runs **then** it works in the first three and is `INVALID_TRANSITION` otherwise; success adds one replacement line (`reserved`, `replaces_line_id`) and one `held` reservation. | SVC-028 |
| SVT-029 | integration | **Given** two operators reserving the same replacement unit concurrently **when** both run **then** exactly one wins, the loser gets `RESERVATION_CONFLICT` with up to 5 alternatives of the same model, the window is `[today, old end)`, and a same-day end date gives `[today, tomorrow)`; a unit in `repair` gives `REPLACEMENT_UNIT_INELIGIBLE`. | SVC-029 |
| SVT-030 | e2e-web | **Given** no eligible unit **when** Reserve runs **then** `NO_REPLACEMENT_AVAILABLE` shows the no-stock state; Wait for stock blocks with `awaiting_stock`; after a unit is returned to `available` the planner shows an eligible unit without sending anything; Unblock then Reserve succeeds. | SVC-030 |
| SVT-031 | integration | **Given** a reserved replacement with no DELIVER **when** the recipient page, reporter page and notice are produced **then** none contains a date, time window or estimate; **when** a DELIVER is `assigned` with a due time **then** the recipient page shows "Replacement planned for {date}" and the reporter (unverified) page still shows no date. | SVC-031 |
| SVT-032 | integration | **Given** a replacement with a different model **when** the line is created **then** rate basis, rate and deposit allocation equal the old line's, no price change row exists, and the planner flags "Different model". | SVC-032 |
| SVT-033 | e2e-web | **Given** a reserved replacement **when** the user confirms "Create DELIVER and COLLECT" **then** a DELIVER (new line) and a COLLECT (old line) are proposed with the same assignee and due time, a swap record links all four items, and neither is created without the confirmation. | SVC-033 |
| SVT-034 | unit | **Given** the combinations of DELIVER, acknowledgement, COLLECT and `markLost` **when** swap progress is computed **then** it is `awaiting_delivery`, `awaiting_collection`, `closed` or `closed_unrecovered` per Appendix D, and both chains render until the last two. | SVC-034 |
| SVT-035 | integration | **Given** a swap in flight **when** custody changes on either unit **then** each movement carries the swap id, each unit's history shows "replaced by" or "replacement for", the recipient device list shows the new unit once acknowledged and the old until scanned in, and the rental status is not `partially_returned` because of the swap lines. | SVC-035 |
| SVT-036 | integration | **Given** a REPLACE `executing` **when** `replacement.complete` runs before acknowledgement **then** `REPLACEMENT_NOT_ACKNOWLEDGED`; after acknowledgement it completes with `replacement_delivered` while the COLLECT is still open and the swap progress remains `awaiting_collection`; from `assigned` it is `INVALID_TRANSITION`. | SVC-036 |
| SVT-037 | e2e-web | **Given** the new unit acknowledged and the old unit not collected past the COLLECT due time **when** Home selectors and the planner load **then** the COLLECT shows Overdue, the swap shows `awaiting_collection`, the Home exception selector returns it, no charge or deposit row changed; **when** the old unit is marked lost **then** progress is `closed_unrecovered`. | SVC-037, SVC-059 |
| SVT-038 | integration | **Given** a REPLACE with a held reservation, an assigned DELIVER and an assigned COLLECT **when** it is cancelled with `customer_changed_mind` **then** the reservation is released, the replacement line is `released`, both linked actions are cancelled and a new `requested` REPAIR with the reports exists; if the DELIVER is `executing` the cancel is `INVALID_TRANSITION`. | SVC-038 |
| SVT-039 | integration | **Given** an `executing` in-house REPAIR **when** two diagnoses are recorded **then** both exist insert-only with cause codes, the second does not edit the first, a note over 500 characters is `VALIDATION_FAILED`, and a vendor-route REPAIR rejects `repair.recordDiagnosis`. | SVC-039 |
| SVT-040 | e2e-mobile | **Given** a technician offline **when** a diagnosis is recorded **then** it shows `queued`; **when** the action was reassigned meanwhile **then** sync rejects it with `FORBIDDEN`, the outbox shows the reason and offers the typed content for resubmit; **when** still assigned **then** it syncs once, even if submitted twice. | SVC-040, SVC-055 |
| SVT-041 | integration | **Given** a REPAIR whose unit is `out` **when** a diagnosis or result is recorded **then** `REPAIR_ASSET_OUT`; for a unit in `inspection`, the first diagnosis moves it to `repair` in the same transaction, and a unit in `available` also moves to `repair`. | SVC-041 |
| SVT-042 | integration | **Given** a REPAIR **when** parts and labour lines are recorded and one is reversed with a reason **then** both lines and the reversal exist, nothing is updated or deleted, an operations user sees rental-level amounts, a technician sees "Hidden", and no row appears in the customer ledger. | SVC-042 |
| SVT-043 | integration | **Given** an in-house REPAIR with one diagnosis and stored evidence **when** `repair.recordResult` `repaired` runs **then** the action is `completed`, the unit goes `repair → inspection`, and INSPECT (`post_repair`) is suggested; missing evidence is `EVIDENCE_MISSING`; no diagnosis is `VALIDATION_FAILED`; `no_fault_found` also goes to inspection. | SVC-043 |
| SVT-044 | e2e-web | **Scenario #5.** **Given** a laptop `out` on an active rental **when** a recipient reports a charging fault **then** a `requested` REPAIR exists with the report; the unit stays `out` (unavailable to every availability check); triage offers Replace and Collect first but not "quarantine"; after the unit is scanned in it lands in `inspection` and cannot be marked ready while the REPAIR or REPLACE is open; a proposed REPLACE follows the approval policy. | SVC-010, SVC-025, SVC-018 |
| SVT-045 | e2e-web | **Scenario #6.** **Given** an approved REPLACE with a reserved unit, DELIVER completed and acknowledged, COLLECT assigned and not done **when** the planner opens **then** both chains show, the old unit still shows the recipient as custodian, the swap is `awaiting_collection`, the device list shows both units, Home lists the exception, and the follow-up stays open until `return.scanIn` for the old unit closes the swap. | SVC-034, SVC-035, SVC-037, SVC-058 |
| SVT-046 | integration | **Scenario #6, history reconcile.** **Given** the swap closes **when** both unit histories and the rental lines are read **then** the old line is `returned` by `return.scanIn` only, the new line is `out`, each unit's movement list tags the swap id, and no custody row was updated in place. | SVC-035, SVC-045 |
| SVT-047 | integration | **Given** a vendor-route REPAIR **when** `vendor.reportDone` arrives **then** the action stays `executing` with an event; `repair.recordResult` is `INVALID_TRANSITION`; after `repair.verify` with stored evidence and a passing inspection it is accepted. | SVC-046 |
| SVT-048 | integration | **Given** a repaired or collected unit in `inspection` **when** availability is queried **then** it is excluded; a failed inspection keeps it out and suggests REPAIR; `inspection.markReady` after a pass makes it `available`. | SVC-047 |
| SVT-049 | integration | **Given** a result `not_repairable` **when** recorded **then** the REPAIR is `completed`, the unit stays `repair`, the owner sees "Retire this unit" with future reservations listed (`ASSET_HAS_RESERVATIONS` when attempted), operations cannot retire, and nothing retires automatically. | SVC-044 |
| SVT-050 | integration | **Given** a diagnosis `user_damage` **when** the operator opens the offer **then** `deposit.adjust.propose` opens with the diagnosis linked and no ledger row exists until that command runs. | SVC-048 |
| SVT-051 | integration | **Given** the actions above **when** the event stream of a unit is read **then** every report, quarantine, reservation, diagnosis, cost line, result and swap step has actor (or `reporter` or `system`), server time, device time if offline, `command_id`, and the table rejects update and delete. | SVC-045 |
| SVT-052 | integration | **Given** ai-intake available (stub) **when** a proposal is shown **then** it reads "Possible …, needs your review", accept goes through `ai.proposal.accept` by a human, and no code path from the AI result reaches `approved`, a reservation or a date. | SVC-049 |
| SVT-053 | e2e-web | **Given** a locale with AI status `below_threshold`, and the AI service down **when** triage opens **then** it shows "Not available in this language yet" or the manual path, triage works from category, original text and photos, ambiguity shows "Needs confirmation", and no message is sent to the reporter. | SVC-050 |
| SVT-054 | integration | **Given** each role **when** each §5 command is called **then** permission is checked before anything else; a technician or warehouse user on an action not assigned to them gets `FORBIDDEN`; an owner whose `repair.recordCost` is revoked mid-session is rejected on the next call. | SVC-051 |
| SVT-055 | e2e-web | **Given** the report, triage, planner and repair surfaces **when** scanned **then** there is no report list, inbox, queue, unread count, saved view, reply, comment or message box; "Needs triage" is only the Actions-table filter. A lint over the component tree fails if such a component is added. | SVC-052 |
| SVT-056 | integration | **Given** org A's `public_code` and org B's staff session **when** B reads A's report, repair, swap or diagnosis ids **then** `404 NOT_FOUND`; forced row-level security rejects a cross-org write; a public report resolves its organization only from the code; a technician's sync scope contains only reports and repairs of actions assigned to them. | SVC-053, SVC-051 |
| SVT-057 | integration | **Given** a report with a reporter email **when** read by a warehouse user, an operations user and a technician **then** the email is masked or absent for those without `customer.read`, excluded from their sync (leak test), and erased 90 days after the last attached action closes while the report text and photos stay. **Amended 2026-10-29, Wave 7:** at the 90-day erasure, the delivery attempts to that reporter (report notice and OTP notice) show the pseudonym. | SVC-054 |
| SVT-058 | e2e-mobile | **Given** offline **when** triage, quarantine, reserve, complete, cost and verify are tried **then** each is disabled with "Needs connection"; diagnosis, result and observation work and show queued then synced or rejected. | SVC-055 |
| SVT-059 | a11y | **Given** the report page in en-IN, hi-IN, te-IN, ta-IN, kn-IN, mr-IN and bn-IN, 360 to 480 px and 200% text **when** axe and manual checks run **then** there is one `h1` per state, focus moves to it on change, errors are tied to fields, targets are 44px, no horizontal scroll, no third-party request, and the bundle is within the link budget; offline shows "No connection" with a retry and never queues. | SVC-056, SVC-006 |
| SVT-060 | visual | **Given** each screen in §6.4 **when** rendered per state in light and dark **then** each cell has the specified copy or behaviour, and the primary action is single (S03, S04, S05). | SVC-057 |
| SVT-061 | visual | **Given** the planner at xl, lg, md and mobile compact **when** rendered with both chains in all swap progress values **then** both chains are visible together or stacked in the same order, with icon plus text for every state. | SVC-058 |
| SVT-062 | e2e-web | **Given** Dismiss, Cancel swap, Not repairable and Mark old unit lost **when** triggered **then** each opens `ConfirmDangerous` with the §6.5 consequence text and requires a reason; Escape cancels without effect. | SVC-059 |
| SVT-063 | e2e-mobile | **Given** an asset with a report, a repair and a swap **when** the service history section opens offline **then** rows are newest first, cost is shown only with scope, rows open their actions, there is no composer, and Show older is disabled. | SVC-060 |
| SVT-064 | integration | **Given** a revoked permission (an operations user loses `replacement.reserve` during the session) **when** a queued or live call arrives **then** it is rejected with `FORBIDDEN` and audited; the UI disables the control with `DisabledReason`. | SVC-051, SVC-057 |
| SVT-065 | e2e-web | **Given** a customer-visible page and notice for a REPLACE **when** read in all seven locales **then** every customer-facing key under `svc.report.*`, `svc.status.*` and `svc.notice.*` exists in all seven files, none contains a date before SVC-031, and the original reporter text is never shown translated in place of the original. | SVC-006, SVC-007, SVC-031 |
| SVT-066 | e2e-web | **Given** the report form with the clarifier group (at most 2 fields) **when** the reporter skips both, or answers one, or answers "Not sure" **then** submit succeeds in each case, answers are stored as structured facts on the report, no free-text answer is accepted, and no question or message is sent after submit. | SVC-050 |
| SVT-067 | integration | **Given** a vendor-route REPAIR **when** the unit is handed to the vendor **then** the asset state is `repair` and the custodian type is `vendor`, never `out`; on receipt it becomes `inspection`. A diagnosis on a unit that is `out` returns `REPAIR_ASSET_OUT`. | SVC-061, SVC-041 |
| SVT-068 | e2e-mobile | **Given** a v1 build and a technician with an assigned `executing` REPAIR **when** the phone goes offline and SVC-S05 opens **then** the diagnosis and result controls are disabled with "Needs connection", no `repair.recordDiagnosis` or `repair.recordResult` row is written to `command_queue` (queue inspected), and the outbox stays empty; **when** back online **then** a diagnosis commits once with one `command_id`. **Given** the v1 command registry snapshot **then** both commands are classified online-only for v1. (amended 2026-12-01, integration) | SVC-062 |

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| SVC-OQ-01 | Should a lost unit's QR code offer "I found this device" and a finder contact path? | No in P0. The page says "Nothing to show for this label" for `lost` units, as for every other neutral case (SVC-003, amended 2026-12-01). Revisit with a typed finder action after launch | |
| SVC-OQ-02 | May technicians enter parts and labour cost (write-only, without seeing totals)? | No. Operations or owner enters cost lines (SVC-042); technicians list parts through the single note | |
| SVC-OQ-03 | The replacement reservation end date when the old line is already overdue or ends today | `[today, tomorrow)` and prompt for an EXTEND (extensions) if the swap will run longer (SVC-029) | |
| SVC-OQ-04 | Should a repaired original unit go back to the same customer ("loaner" model)? | No in P0. The replacement is permanent for the rental; the repaired unit returns to stock after inspection (SVC-043, SVC-047) | |
| SVC-OQ-05 | Retention of the reporter's email: 90 days after the last attached action closes | 90 days, then erase the email and keep the report (SVC-054). Confirm against the DPDP review | |
| SVC-OQ-06 | Is a captcha needed on the public page? | No in P0 (no third-party script, SHL-037). Rate limits and a honeypot only; add a self-hosted proof-of-work if abused (SVC-013) | |
| SVC-OQ-07 | The "replacement" approval threshold compares what amount? | The price impact of the swap (zero for like-for-like). A model change above the threshold needs approval; owned jointly with rental-finance | |
| SVC-OQ-08 | Should the unit be pulled from the pool automatically when a verified recipient (not a public reporter) reports a fault on an `available` unit? | No. A human always decides (SVC-016); a verified report can preselect the quarantine tick | |
| SVC-OQ-09 | Should a fault report be accepted from a unit in `inspection` or `repair` without attaching a new action? | Yes. It attaches to the open action; if none is open, it creates a `requested` REPAIR (SVC-009, SVC-010) | |
| SVC-OQ-10 | Text limit of 1,000 characters counts what in Indic scripts? | Unicode code points, the same function on page and server; revisit if conjunct-heavy text is cut early (SVC-005) | |

## 9. Traceability

Every requirement has a test, or is marked *verified by review* / *verified by design review*. Integration 2026-12-01: SVC-062 by SVT-068; the amended SVC-003 by SVT-003. Every test proves at least one requirement. Every screen ID appears in §6.3, §6.4, §6.6, §6.7 and §6.8.

Requirements verified by design review (no separate automated test): none beyond those covered by SVT-059 to SVT-063; the visual and a11y suites are the review evidence for SVC-056 to SVC-060.

Coverage of the template's required areas: happy path (SVT-005, SVT-010, SVT-019, SVT-043); failure paths (SVT-003, SVT-012, SVT-013, SVT-029, SVT-036, SVT-041); offline (SVT-040, SVT-058, SVT-063); revoked permission (SVT-054, SVT-064); tenant isolation (SVT-002, SVT-056, SVT-057); §5.2 scenarios #5 (SVT-044) and #6 (SVT-045, SVT-046); UI states (SVT-060, SVT-061).

## Appendix A: Permission defaults

The workspace-and-team [Appendix A](../workspace-and-team/spec.md#appendix-a-default-role--permission-matrix) is the single source (WSP-019). This table is this spec's request to it. All rows are **new**.

| Permission | owner | operations | warehouse | technician | Notes |
|---|---|---|---|---|---|
| `service.quarantine` | yes | yes | yes | scoped: assets on actions assigned to them | Safe direction: only removes stock from the pool |
| `replacement.reserve` | yes | yes | no | no | An allocation; needs an approved REPLACE |
| `replacement.complete` | yes | yes | no | no | Needs the new unit acknowledged |
| `repair.recordDiagnosis` | yes | yes | no | scoped: REPAIR assigned to them | Online-only in v1; offline-capable in v1.x (SVC-062) |
| `repair.recordResult` | yes | yes | no | scoped: REPAIR assigned to them | Online-only in v1; offline-capable in v1.x (SVC-062) |
| `repair.recordCost` | yes | yes | no | no | Amounts follow `finance.read` (SVC-OQ-02) |
| `repair.verify` | yes | yes | no | no | Vendor route only; an internal user |

`issue.report` has no role: it is authorized by a capability link or the public code path. "Assigned to them" is evaluated at the recorded event time for offline commands (as smart-actions Appendix A).

## Appendix B: Codes

**Fault category** (`fault.category`, SVC-004): `wont_charge`, `wont_turn_on`, `screen`, `keyboard_trackpad`, `damage`, `slow_or_software`, `accessory_problem`, `other`.

**Diagnosis cause** (`diagnosis.cause`, SVC-039): `battery_worn`, `charger_adapter_faulty`, `dc_jack_or_port`, `screen_damaged`, `keyboard_trackpad_damaged`, `storage_failed`, `memory_failed`, `board_failed`, `liquid_damage`, `user_damage`, `software_issue`, `no_fault_found`, `other`.

**Part type** (`repair.part_type`, SVC-042): `battery`, `charger_adapter`, `screen`, `keyboard`, `trackpad`, `storage`, `memory`, `board`, `casing`, `other_part`.

**Pool rules by asset state** (SVC-023, SVC-025, SVC-041):

| Asset state when the fault is confirmed | Effect on the rentable pool | Command and transition |
|---|---|---|
| `available` | Removed on confirmation (preselected) | `service.quarantine`: `available → inspection`; first diagnosis later: `inspection → repair` |
| `out` | Already outside the pool. No state change | On `return.scanIn`: `out → inspection`; `inspection.markReady` blocked while an open service action exists |
| `inspection` | Already outside the pool | First diagnosis: `inspection → repair` |
| `repair` | Already outside the pool, including while the unit is at a vendor (custodian `vendor`, SVC-061) | Report attaches to the open REPAIR |
| `retired`, `lost` | Reports refused with the neutral page; staff proposals rejected (SA-018) | none |

## Appendix C: Reporter status labels

Derived from the attached action; never stored (SVC-014). Copy keys are in §6.5 and are customer-facing in all seven locales.

| Attached action | Label key | Date shown? |
|---|---|---|
| any, report just stored | `svc.status.label.received` | no |
| REPAIR `requested`; REPLACE `proposed` | `svc.status.label.underReview` | no |
| REPAIR `approved`, `assigned`, `executing`, `blocked`, `verified` | `svc.status.label.repairArranged` | no |
| REPLACE `approved` to `executing`, DELIVER not assigned with a due time | `svc.status.label.replacementArranging` | no |
| REPLACE with reservation `held` and DELIVER `assigned` or later with due time (recipient link only) | `svc.status.label.replacementPlanned` | yes, recipient link only (SVC-031) |
| Swap `awaiting_collection` (recipient link only) | `svc.status.label.collectOld` | no |
| REPAIR or REPLACE `completed` | `svc.status.label.resolved` | no |
| `cancelled` (dismissed, superseded with no successor, rental cancelled) | `svc.status.label.closed` | no |

An unverified reporter sees only `received`, `underReview`, `repairArranged`, `replacementArranging`, `resolved` and `closed`, never `replacementPlanned` or `collectOld` (SVC-015, SVC-031).

## Appendix D: Swap progress (derived)

| New unit chain | Old unit chain | `swap.progress` |
|---|---|---|
| Reserved, or DELIVER open, or delivered but not acknowledged | any | `awaiting_delivery` |
| DELIVER `completed` (acknowledged) | COLLECT open, old unit still with the recipient | `awaiting_collection` |
| DELIVER `completed` | `return.scanIn` recorded for the old line | `closed` |
| any | Old unit `lost` (`asset.markLost`) | `closed_unrecovered` |
| REPLACE `cancelled` | n/a | no swap (reservation released, SVC-038) |

The old unit may be collected before the new one is acknowledged; progress stays `awaiting_delivery` until the acknowledgement, and the customer then has no unit, which the planner shows as a warning.

## Appendix E: REPAIR and REPLACE overlay on the action lifecycle

This spec adds guards and effects only; the state machine is [smart-actions Appendix B](../smart-actions/spec.md#appendix-b-transition-table).

| Type | State step | Effect owned here |
|---|---|---|
| REPAIR | B1 `∅ → requested` (`issue.report`) | Report attached, no state change (SVC-010, SVC-016) |
| REPAIR | B4/B5 `requested → proposed/approved` | Route, confirmed fault, optional estimate (SVC-019) |
| REPAIR | B18 `assigned → executing` | Eligible only if the unit is not `out` (SA Appendix C); else `blocked(awaiting_customer)` until collected |
| REPAIR | `executing`, `repair.recordDiagnosis` | First diagnosis moves unit to `repair` (SVC-041) |
| REPAIR | B19 `executing → verified` (vendor route) | `repair.verify` (SVC-046) |
| REPAIR | B20/B21 `→ completed` | `repair.recordResult`; `repaired` / `no_fault_found`: unit `→ inspection` (SVC-043) |
| REPLACE | B2/B3/B4 propose | Inputs per SVC-026; supersede REPAIR (SVC-020) |
| REPLACE | B6 `proposed → approved` | Reserve the suggested unit inside the transaction (SVC-027) |
| REPLACE | `approved`, `replacement.reserve` | Replacement line and reservation (SVC-028, SVC-029) |
| REPLACE | B12 `→ blocked(awaiting_stock)` | No eligible unit (SVC-030) |
| REPLACE | B10, B18 | Assign and start the swap |
| REPLACE | B20 `executing → completed` | `replacement.complete` after acknowledgement (SVC-036) |
| REPLACE | B8/B9 cancel | Release reservation and line; cancel unstarted DELIVER and COLLECT (SVC-038) |
