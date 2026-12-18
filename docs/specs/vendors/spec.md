# Vendors — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-28 · amended 2026-10-29 (Wave 7: the solo-owner approval exception of [workspace-and-team](../workspace-and-team/spec.md) WSP-053..055 on `vendorAssignment.cost.approve`, VEN-040; D-1, H-31). New test VET-064.
- **Amended:** 2026-12-01 (integration, queue #103, #107, #110): `vendor.handoff` and `vendor.receiveBack` are marked v1.x only (the whole spec is v1.x; neither is in the v1 offline set); the VEN-046 cost-approval selector also returns a solo-eligible owner's own proposal (D-1, H-31; VET-048 amended); stale "default, pending D-1" tags reworded to "(D-1, H-31)". Changed text is marked "(amended 2026-12-01, integration)". No new command, error code or permission key. Status stays Draft.
- **PRD IDs owned:** VND-01, VND-02, VND-03, VND-04, VND-05, ACT-07
- **PRD IDs contributed:** §5.1 #4 (an unverified vendor update cannot finalize a repair, authorize charges or make an asset available), SRV-04 (vendor completion result and cost land on the unit's history; diagnostic notes and in-house costs are owned by `service-and-replacement`), HND-07 (courier proof, P1: mention only, see VEN-058)
- **§5.2 scenarios tested:** #7 (repair vendor marks complete but inspection fails) and #11, the vendor-specific part (owner of the generic mechanism: secure-links)
- **Research:** [`docs/research/vendors.md`](../../research/vendors.md), non-overlap verdict RESHAPE → CLEAR
- **ADRs:** [0004 sync and write paths](../../architecture/adr/0004-sync-powersync-and-write-paths.md) · [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md) · [0015 UI stack](../../architecture/adr/0015-ui-stack-and-tokens.md) (Proposed) · [0016 i18n](../../architecture/adr/0016-i18n-and-content.md) (Proposed)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md), [workspace-and-team](../workspace-and-team/spec.md), [smart-actions](../smart-actions/spec.md), [secure-links](../secure-links/spec.md), [evidence-video-ai](../evidence-video-ai/spec.md), [rental-golden-path](../rental-golden-path/spec.md), [asset-catalog](../asset-catalog/spec.md); `service-and-replacement` (being written in parallel; it owns in-house repair and `service.repair.verify` / `service.repair.complete`)
- **Platforms:**
  - Mobile (RN CLI): vendor directory (More tab), vendor detail, assign, job detail, hand off to vendor and receive back (offline-capable), verify, reopen.
  - Web admin: the same, plus the directory table and cost approval review.
  - External link page: the vendor's job page (accept, decline, promise date, upload proof, report done), in all seven locales.
- **Prefixes:** requirements `VEN-` · tests `VET-` · screens `VEN-S` · open questions `VEN-OQ-` · copy namespace `ven.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary (states, roles, composites, command names): [_vocabulary.md](../_vocabulary.md). Do not invent new enum values; propose them in §5.z. This spec owns **vendor execution**: who the vendors are, the one assignment that ties a vendor to an approved REPAIR action, the custody hand-off and return, the vendor's structured claims, and the internal checks before anything is final. The **action lifecycle** is owned by [smart-actions](../smart-actions/spec.md) and in-house repair by `service-and-replacement`.

## 1. Job to be done

Priya's laptop-rental business sends about 15 devices a month to two repair shops: a screen, a charging port, a dead battery. Today the device goes out on a bike, a WhatsApp message says "ready by Friday", and three weeks later nobody knows who holds it, what was promised, or whether the "done" laptop was ever checked. The shop's bill arrives at a number nobody agreed.

With Gearlivo, Ravi (operations) opens the approved REPAIR for laptop GL-000207, picks FixIt Services and taps "Assign and get link". The shop gets one link, enters a code sent to their registered email, accepts and promises 30 Oct. Arjun scans the laptop out to the shop's rider, with photos. The shop uploads the after-repair video from their phone browser and taps "Work done". That is only a claim: the laptop comes back, Arjun scans it in, the inspection runs, and only then does Ravi verify it and accept the cost. If the inspection fails, the job stays open and goes back to the shop.

"Done" looks like: every repair job has one shop, one promise, one custody trail and one verified outcome, and nobody ever sees a vendor-reported "done" asset back in the rentable pool.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Vendor directory: name, trades, contact, city, preferred language, internal note, active status (VND-01) | Any vendor login, portal, job list, rating, chat or message thread (never; [guardrails §2](../../product/scope-and-guardrails.md#2-employer-non-overlap-hard-rule)). **Exception:** the assigned vendor's conversation about its one subject (the action or asset it holds), owned by `rental-messaging` and valid only there, IP-gated (H-23, [guardrails §2.4](../../product/scope-and-guardrails.md#24-founder-decision-2026-10-28-h-23-un-parked-ip-gated); MSG-OQ-08, later phase). This spec itself adds no message field |
| Vendor assignment created only from an approved REPAIR action, with an FK to it (VND-02, ACT-07) | Proposing, approving and assigning the REPAIR action itself, the in-house route, fault reason codes → `service-and-replacement` and [smart-actions](../smart-actions/spec.md) |
| Hand-off of the device to the vendor and receipt back, offline-capable, with evidence and accessories | Evidence capture, upload and AI checks → [evidence-video-ai](../evidence-video-ai/spec.md). Generic custody model, inspection and readiness → [rental-golden-path](../rental-golden-path/spec.md) |
| The vendor's single link page: accept, decline, promise date, upload before/after proof, report done as a **claim** (VND-03) | Link issue, OTP, revoke, rate limits, neutral invalid page → [secure-links](../secure-links/spec.md) |
| Internal verification, reopen when the check fails, cost claimed vs estimate with approval (VND-04, VND-05) | The approval-policy settings (point and threshold) → [workspace-and-team](../workspace-and-team/spec.md) WSP-023. Posting any amount to the customer ledger or charging the renter → `rental-finance` |
| Promised vs actual dates, derived "vendor overdue", a small per-vendor summary | Automated vendor reminders and follow-up history (VND-06, P1) → `reminders-and-channels`. Full scorecard (VND-07, P1) → `insights-and-analytics`. Purchase orders, negotiated rates, payables (VND-08, P2) → `parts-and-purchasing` |
| Courier assignments | Courier or delivery-partner proof and pickup appointments (HND-07, P1) → outline spec; this spec only keeps `courier` as a directory trade (VEN-058) |

### 2.1 Non-overlap check

Vendor management is a classic helpdesk and procurement module (vendor portals, ticket queues, vendor chat). The reshapes below are mandatory. Full reasoning is in the [research note](../../research/vendors.md).

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | A **vendor** record can (it is a directory entry, like a customer), but it has no work items of its own. A **vendor assignment** cannot: it has a non-null FK to an approved REPAIR action, which has an `asset_id` (VEN-007, VEN-008). There is no standalone job, ticket or to-do for a vendor. |
| Can people send free-form messages to each other here? | No. The vendor page accepts only typed updates: accept, decline (reason code), a date, files, a cost number, "done". The only free text is one internal note of at most 500 characters on the vendor record, which the vendor never sees and nobody can reply to (VEN-001, VEN-032). |
| Would this look at home in a generic project or helpdesk tool? | "Vendor portal", "job list" and "ratings" would. The shape here would not: one link for one job, fixed statuses, a custody trail, claims that need internal verification, and no vendor-side list of jobs. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| Vendor link grows into a vendor portal with a job list | One link = one assignment (VEN-010, VEN-020). The page cannot list, search or open any other job. No vendor login exists (VEN-006, VEN-050) |
| Vendor updates become a chat thread | Structured updates only; reason codes, not text (VEN-032). No message box on the vendor page, and no staff-to-vendor message field in this spec's screens (the IP-gated subject conversation of rental-messaging is the only exception, VEN-059) |
| Directory "notes" become a conversation log | One internal note per vendor, 500 characters, plain text, no history of replies or mentions (VEN-001) |
| "Done" from the vendor closes the job | `reportDone` is a claim that appends an event and nothing else (VEN-025, VEN-026). Only an internal user can verify, and only after receipt and a passing inspection (VEN-033, VEN-034) |
| Vendor sets the price | The vendor claims a cost; staff accept an amount; an amount over the estimate needs approval by a second person (VEN-039, VEN-040) |
| Vendor ratings and scorecards | Only factual per-vendor counts and averages with denominators (VEN-045). The scorecard (VND-07) stays P1 |
| Automated chasing | None in P0. Overdue is a derived label and a Home row (VEN-044, VEN-046). Reminders (VND-06) stay P1 |
| Payables and purchase orders | The accepted cost is repair spend on the asset's history, not a payable and not a ledger entry (VEN-041). VND-08 stays P2 |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| `owner` | `vendor.read`, `vendor.manage`, `vendorAssignment.manage`, `vendorAssignment.verify`, `vendorAssignment.cost.approve` (not own proposal, except the solo-owner exception of WSP-053), `vendor.handoff`, `vendor.receiveBack`, plus `link.issue` / `link.revoke` (secure-links) | Approve a cost they proposed (VEN-040) |
| `operations` | Same keys as owner. `vendorAssignment.cost.approve` is scoped: approval policy, not the proposer | Approve their own cost proposal. Change the approval policy |
| `warehouse` | `vendor.handoff`, `vendor.receiveBack`, scoped to REPAIR actions assigned to them. Sees the vendor **name, trade and assignment status** on their action (scoped view), never contacts, notes, estimates or costs | See the Vendors screens or directory, create or change a vendor or assignment, verify, reopen, issue a link |
| `technician` | `vendor.handoff`, `vendor.receiveBack`, `vendorAssignment.verify`, all scoped to REPAIR actions assigned to them. Same scoped view as warehouse | See the Vendors screens or directory, approve a cost, create an assignment |

Notes:
- The defaults are in [Appendix A](#appendix-a-permission-defaults). `vendor.read` already exists in the workspace-and-team matrix (A.1) with owner and operations only; six new keys are requested in §5.x.
- External actors: the **vendor** is not a user. It acts only through the capability link (`link.purpose = vendor_assignment`), authorized by the token, not by roles (secure-links LNK-022).
- Server-side checks are listed in §4. A hidden button is not a permission check (CMD-008).

## 4. Requirements (EARS)

### 4.1 Vendor directory

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| VEN-001 | The system shall store a vendor with these typed fields only: name (1–100 characters), one or more trades from `vendor.trade` ([Appendix C](#appendix-c-typed-value-lists)), contact person name (≤ 80), email, phone (E.164), city (≤ 60), `preferred_locale` (one of the seven locales, default the org default), typical turnaround in days (optional, 0–365), one internal note (plain text, 0–500 characters, never shown to the vendor, no replies, mentions or history of replies), and `active`. It shall have no other free-text field. | ubiquitous | VND-01 | v1.x |
| VEN-002 | When a user with `vendor.manage` submits `vendor.create` or `vendor.update`, the system shall validate the fields, store the change with an audit entry, and keep the vendor's earlier values in the audit history. If another vendor in the organization already has the same name (case-insensitive), then it shall reject with `DUPLICATE_VENDOR`. | event | VND-01 | v1.x |
| VEN-003 | When a vendor's email is set or changed, the system shall hold it as a pending contact version and send a code to it using the contact verification flow of the [customers](../customers/spec.md) spec (CUR-016..018, extended to vendor contacts, §5.z). Until verified the previous verified email stays the active contact. When the verified email changes, the system shall invalidate all outstanding link grants and codes for that vendor's links (LNK-021). | event | VND-03, CUS-03 | v1.x |
| VEN-004 | When a user with `vendor.manage` submits `vendor.deactivate`, the system shall set `active = false`, keep every record and every open assignment unchanged, and reject any new `vendorAssignment.create` for that vendor with `VENDOR_INACTIVE`. `vendor.update` may set `active = true` again. A vendor shall never be deleted. | event | VND-01 | v1.x |
| VEN-005 | The system shall list vendors server-side with search by name, filters by trade and active status, and show for each the count of open assignments and a "device with vendor" count, paged. Inactive vendors shall be hidden by default. | ubiquitous | VND-01 | v1.x |
| VEN-006 | The system shall treat a vendor as a record, not a user: no vendor account, password, session, role or inbox exists, and the vendor's only access is a capability link for one assignment. | ubiquitous | VND-03, PRD §1.4 | v1.x |

### 4.2 Assignment

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| VEN-007 | When a user with `vendorAssignment.manage` submits `vendorAssignment.create`, the system shall accept it only for an action of type `REPAIR` with route `vendor` whose state is `approved`, `assigned` or `executing`, and shall store an assignment with `status = offered` and a non-null `action_id`. Otherwise it shall reject with `ACTION_TARGET_INELIGIBLE` and a reason key. It shall write no action state, custody or asset state. | event | VND-02, ACT-07 | v1.x |
| VEN-008 | The system shall enforce in the database that every assignment has a non-null foreign key to an action of the same `org_id`, that the action's type is `REPAIR`, and, with a partial unique index, that an action has at most one **open** assignment (status not `declined`, `withdrawn` or `verified`). A second open one shall be rejected with `DUPLICATE_OPEN_ASSIGNMENT` and name the existing one. | ubiquitous | VND-02, ACT-07 | v1.x |
| VEN-009 | If the chosen vendor is inactive, or has no currently verified email, or the estimate is missing, then the system shall reject `vendorAssignment.create` with `VENDOR_INACTIVE`, `CONTACT_UNVERIFIED` or `VALIDATION_FAILED`. The estimate (paise, 0 allowed for warranty) defaults from the action's estimated cost and is fixed once created. | unwanted | VND-02, VND-04 | v1.x |
| VEN-010 | When an assignment is created, the system shall let the user issue its link with `link.issue`: purpose `vendor_assignment`, scope exactly that one assignment, `requires_otp = true`, default expiry 14 days. Issuing again for the same assignment shall revoke the earlier link (LNK-008), so an assignment has at most one active link. | event | VND-03 | v1.x |
| VEN-011 | The system shall give every assignment exactly one `vendor_assignment.status` ([Appendix B](#appendix-b-assignment-status-transitions)) and let only the vendor service write it. A database trigger shall reject any change not in Appendix B, and a command that would make one shall be rejected with `INVALID_TRANSITION`, leave the record unchanged and audit the attempt. | ubiquitous | VND-02, VND-03 | v1.x |
| VEN-012 | When a user with `vendorAssignment.manage` submits `vendorAssignment.withdraw` with a reason code, the system shall set `withdrawn` only while the device is **not** in the vendor's custody; otherwise it shall reject with `INVALID_TRANSITION`. | event | VND-02 | v1.x |
| VEN-013 | When an assignment reaches `declined`, `withdrawn` or `verified`, the system shall revoke its active link in the same transaction with reason `resource_closed` (LNK-030). When its action is cancelled while the assignment is not yet handed off, the system shall set the assignment to `withdrawn` in the same transaction. | event | VND-03, §5.1 #10 | v1.x |

### 4.3 Hand-off and receipt (custody)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| VEN-014 | When a user with `vendor.handoff` submits `vendor.handoff` for an action that is `executing` (SA-040), the system shall require the assignment to be `offered`, `accepted` or `reopened`, the unit's custodian to be a `stock_location`, and the scanned serial to match; then in one transaction record a custody movement from the stock location to the vendor (method `scan`, `manual` with reason, or `signature`), the accessories issued, the evidence references, set the unit's state to `repair` and the assignment to `with_vendor`, and append `handed_to_vendor`. | event | VND-02, ACT-07, §5.1 #3 | v1.x |
| VEN-015 | If the serial does not match the action's unit, or the mandatory `vendor_pickup` checklist evidence is not `stored`, or the assignment is not in a handoff-allowed status, then the system shall reject `vendor.handoff` with `SERIAL_MISMATCH`, `EVIDENCE_MISSING` or `INVALID_TRANSITION` and record no movement. | unwanted | §5.1 #3 | v1.x |
| VEN-016 | While the device is offline, `vendor.handoff` and `vendor.receiveBack` shall be queued locally (CMD-004). When the same command is replayed it shall produce exactly one movement (CMD-011). If a queued command is rejected with `STALE_STATE` or `INVALID_TRANSITION` (for example the assignment was withdrawn or the vendor declined meanwhile), then the server shall create a `custody_fact_rejected` discrepancy (CMD-022) so the physical fact is not lost. | unwanted | §5.1 #3, #7 | v1.x |
| VEN-017 | When a user with `vendor.receiveBack` submits `vendor.receiveBack` for an `executing` action whose unit's custodian is that vendor, the system shall require a matching serial and a received-accessories check, record a custody movement from the vendor to the stock location, set the unit from `repair` to `inspection`, store the staff's `vendor_completion` evidence, and set the assignment to `received_back` (from `with_vendor` or `reported_done`). From `declined` or `reopened` the movement and unit state change the same way and the status stays. | event | VND-05, ACT-07, §5.1 #3 | v1.x |
| VEN-018 | If a different unit's serial is scanned on receipt, then the system shall reject with `SERIAL_MISMATCH` and offer the existing `wrong_unit_returned` discrepancy; if an issued accessory is not returned, then it shall record an `accessory_missing` discrepancy for the unit and still complete the receipt when the user confirms. | unwanted | §5.1 #3 | v1.x |
| VEN-019 | The system shall make `vendor.receiveBack` neither verify the repair, complete the action, release the unit to `available`, nor accept any cost. The unit stays quarantined in `inspection` until `inspection.markReady` (GP-027). | ubiquitous | §5.1 #4, VND-05 | v1.x |

### 4.4 Vendor link (link-api)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| VEN-020 | When the link resolves with a valid OTP grant, the system shall show the vendor only: organization name, device model and category, serial's last 4 characters, the fault reason label, the estimate, the current status, the promised date and history count, the evidence checklist for this job and its own uploaded files. It shall never show a customer, rental, recipient, address, other assignment, other vendor, staff name, internal note, condition grade, AI finding or any price other than this job's estimate and the vendor's own claim. | ubiquitous | VND-03, §5.1 #10 | v1.x |
| VEN-021 | When `vendor.accept` is submitted for an `offered` assignment, the system shall set `accepted` and `accepted_at` and append `vendor_accepted`. When the assignment is already `accepted` (or later with `accepted_at` empty because of an in-person hand-off), it shall set `accepted_at` only; a repeat shall return the stored result. | event | VND-03 | v1.x |
| VEN-022 | When `vendor.decline` is submitted in `offered`, `accepted`, `with_vendor` or `reopened`, with a decline reason code, the system shall set `declined`, append `vendor_declined` and revoke the link (VEN-013). If the device is in the vendor's custody, the assignment shall show the derived flag "Device still with vendor" until `vendor.receiveBack` is recorded, and the action shall stay `executing`. | event | VND-03 | v1.x |
| VEN-023 | When `vendor.updatePromise` is submitted with a date and, if a promise already exists, a promise reason code, the system shall store a new append-only promise record (date, reason, source `link`, server time) and make it current. The date shall be an organization calendar date from today to 90 days ahead; otherwise `VALIDATION_FAILED`. The command is valid in `offered`, `accepted`, `with_vendor` and `reopened`. | event | VND-04 | v1.x |
| VEN-024 | While an assignment has three or more promise records, the system shall derive the flag "Date moved {n} times" and show it to staff. It shall not escalate, notify, block or rate anyone because of it. | state | VND-04 | v1.x |
| VEN-025 | When `vendor.reportDone` is submitted for an assignment whose device is in that vendor's custody (`with_vendor`, or `reopened` with custody at the vendor), with an outcome claim (`repaired` or `not_repairable`) and a claimed cost in paise (0–10,00,00,000), the system shall require at least one `vendor_completion` evidence item uploaded for this assignment and `stored`; otherwise `EVIDENCE_MISSING`. It shall set `reported_done`, store the claim for the current round and append `vendor_reported`. | event | VND-03, VND-04, SRV-04 | v1.x |
| VEN-026 | The system shall make every vendor link write a claim or a request only. No vendor command shall change custody, asset state, action state, the accepted cost, the approval state, the ledger or readiness, or verify, complete or cancel anything (SA-012, LNK-028, §5.1 #4). | ubiquitous | VND-05, §5.1 #4 | v1.x |
| VEN-027 | When a vendor command commits, the system shall write an audit entry with the `link_ref` and actor type `link`, show the event on the action timeline as "Vendor (via link)", and write an `action.state_changed` / `vendor_assignment.status_changed` outbox record (ADR-0010). It shall send no message itself; `notifications` decides. | event | VND-03, FND-06 | v1.x |
| VEN-028 | If a vendor link is opened by someone other than the vendor's registered contact (scenario #11), then the system shall show before the code only the organization name, "Repair job" and the masked contact, send any code only to the vendor contact's **current verified** email, and let a holder without a valid grant do and see nothing else (LNK-014, LNK-018). Even with a valid grant, the holder shall be able to do only the five claim operations of VEN-021..025 and the upload operations, for this one assignment. | unwanted | §5.2 #11, §5.1 #10 | v1.x |
| VEN-029 | If a vendor link is revoked or expires while the page is open, a code is outstanding or a submit is in flight, then the next request shall return `LINK_INVALID`, nothing shall be saved, and the page shall show the neutral invalid page (LNK-020, LNK-031). | unwanted | §5.2 #11, §5.1 #10 | v1.x |
| VEN-030 | While an assignment is open and its link expires in 3 days or less, or has expired or been revoked, the system shall show staff "Link expires {date}" or "No active link" with a "Reissue link" action. Reissuing (`link.issue`) shall revoke the old link (reason `reissued`), return the new URL once, and let the new link resume uploads that belong to the same assignment (subject to VEN-OQ-03). Reissuing shall not change the assignment's status or promise. | state | VND-03, §5.1 #10 | v1.x |
| VEN-031 | The system shall render the vendor page in the vendor's `preferred_locale`, offer an in-page choice among the seven locales, fall back per vocabulary §14 (vendor preference → org default → `en-IN`), and render the link email and the code email in the vendor's locale. Every vendor-facing string, status label and reason-code label shall exist in all seven locales before release. The page shall contain no AI-generated or machine-translated text. | ubiquitous | VND-03, H-24 | v1.x |
| VEN-032 | The vendor page shall contain no message box, comment, note, reply or other free-text field. Every input shall be a choice, a date, a number or a file. | ubiquitous | VND-03, guardrails §2 | v1.x |

### 4.5 Verification, reopen and cost

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| VEN-033 | When a user with `vendorAssignment.verify` submits `vendorAssignment.verify` with a verified outcome (`repaired` or `not_repairable`) and an accepted cost in paise, the system shall check in one transaction that: the assignment is `received_back` with a vendor claim for the current round; the action is `executing`; for `repaired`, the latest inspection of the unit recorded after receipt passed (`inspection_passed`); `vendor_completion` evidence is `stored`; no `wrong_device` finding on this assignment's evidence is `confirmed` or `undecided`; and any required cost approval exists (VEN-039). Then it shall move the action `executing → verified` through the lifecycle service, set the assignment `verified`, record the repair spend, revoke the link and append `verified`. | event | VND-05, ACT-07, SA-012 | v1.x |
| VEN-034 | If any check in VEN-033 fails, then the system shall reject with `EVIDENCE_MISSING` (no claim, no stored evidence, no passing inspection; listing what is missing), `INVALID_TRANSITION` (status or an unresolved finding, listing blockers) or `APPROVAL_REQUIRED` (cost), and change nothing. | unwanted | VND-05, §5.1 #4 | v1.x |
| VEN-035 | If `inspection.record` stores a failed result for a unit whose open assignment is `received_back` or `reported_done` (scenario #7), then the system shall append `verification_failed` to the action (SA-014), keep the action `executing`, keep the unit in `inspection` (GP-028), mark the assignment "Check failed: decide" for staff, and make `vendorAssignment.verify` with `repaired` fail until a later inspection passes. | unwanted | §5.2 #7, §5.1 #4 | v1.x |
| VEN-036 | When a user with `vendorAssignment.verify` submits `vendorAssignment.reopen` from `reported_done` or `received_back` with a reopen reason code (`inspection_failed`, `wrong_device`, `evidence_insufficient`, `work_incomplete`, `cost_dispute`), the system shall set `reopened`, increase `round`, mark the earlier claim superseded (kept in history), keep the action `executing`, append `reopened`, and show the vendor the fixed label "Sent back for rework" with the reason label. The same link stays valid if it is still active. | event | §5.2 #7, VND-05 | v1.x |
| VEN-037 | While an AI `wrong_device` finding on this assignment's evidence is `undecided` or `confirmed`, the system shall show it to staff only, block `vendorAssignment.verify` (VEN-033), and suggest the reopen reason `wrong_device`. A `dismissed` finding shall not block. The system shall never verify, reopen or reject because of an AI result alone. | state | §5.2 #7, §6 AI never commits | v1.x |
| VEN-038 | The system shall let the action reach `completed` only after `verified`: `service.repair.complete` on a vendor-route REPAIR whose state is not `verified` shall be rejected with `INVALID_TRANSITION` (SA-011), whatever the vendor has reported. | ubiquitous | VND-05, §5.1 #4 | v1.x |
| VEN-039 | The system shall show estimate, vendor-claimed cost and accepted cost side by side with the difference, and shall treat the accepted cost as **over estimate** when it exceeds the estimate. Where the approval point "vendor cost over estimate" (WSP-023) is on and the excess is at or above its threshold (threshold 0 means any excess), `vendorAssignment.verify` shall require an approved cost approval for exactly that accepted amount; otherwise it needs none. | optional | VND-04, VND-05, WSP-023 | v1.x |
| VEN-040 | When a user with `vendorAssignment.manage` submits `vendorAssignment.cost.propose` with an accepted amount and a cost reason code, the system shall record the approval request with the evaluated policy version (WSP-025). `vendorAssignment.cost.approve` or `.reject` shall be rejected with `FORBIDDEN` (`separation_of_duties`) for the proposer. The only exception is the solo-owner approval of WSP-053..055: an `owner` who is the only active member able to approve this cost may approve their own proposal with `soloApproval { reason, confirmed: true }` (reason 10 to 200 characters), evaluated inside the transaction with the memberships locked; without it the answer is `FORBIDDEN` with `solo_eligible: true`; a solo approval is flagged `self_approved` (WSP-054). `.reject` by the proposer stays refused. Changing the accepted amount afterwards shall void the approval. (amended 2026-10-29, Wave 7; D-1, H-31) | event | VND-05, WSP-024 | v1.x |
| VEN-041 | The system shall record the accepted cost only as repair spend on the unit's history and on the assignment. It shall create no ledger entry, charge, invoice, payable or deposit change, and shall never copy the vendor's claimed cost anywhere as a fact. | ubiquitous | VND-04, §5.1 #4 | v1.x |
| VEN-042 | The system shall show estimates, claimed and accepted costs only to users with `vendor.read` (owner, operations); other roles see the field as hidden, not zero (extends SA-054). | ubiquitous | §9.2 | v1.x |

### 4.6 Promise tracking

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| VEN-043 | The system shall keep per assignment: the first promised date, every later promise (append-only, with reason code and time), the vendor-claimed completion time (server time of `reportDone`), the time of receipt back, and the verification time, so promised and actual dates can be compared per job. | ubiquitous | VND-04 | v1.x |
| VEN-044 | The system shall compute **vendor overdue** at read time in the organization timezone: the current promised date is before today and the assignment is `accepted`, `with_vendor`, `reported_done` or `reopened` with the device not yet received back; or the assignment is `declined` while custody is still with the vendor. It shall never store the label, and a timezone change (WSP-021) re-evaluates it without editing stored dates. While the vendor never returns the device, custody shall stay with the vendor. | state | VND-04, §5.1 #3, #8 | v1.x |
| VEN-045 | The vendor detail shall show, for the last 12 months of `verified` assignments, the count, average turnaround (hand-off to receipt, days), the count received on or before the final promised date, and the count with a cost over estimate, each with its denominator; with fewer than 3 jobs it shall show "Not enough jobs yet". | ubiquitous | VND-04 | v1.x |
| VEN-046 | The system shall provide Home selectors for: vendor overdue, device still with a declining vendor, claims awaiting receipt or verification, failed checks to decide, cost approvals pending (for users who may approve and did not propose, plus a solo-eligible owner's own proposal returned with `solo_eligible = true`, WSP-053, HOM-013; amended 2026-12-01, integration), and links expiring within 3 days or without an active link. | ubiquitous | RPT-02, VND-04 | v1.x |

### 4.7 Authorization, isolation, audit

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| VEN-047 | The system shall check each staff command's permission and scope on the server before anything else (CMD-008). A warehouse or technician user can act only on REPAIR actions assigned to them. Link commands are authorized by the token and the OTP grant only (LNK-022). | ubiquitous | §9.2 | v1.x |
| VEN-048 | The system shall isolate vendors and assignments by `org_id` with forced row-level security. A request for another organization's vendor or assignment id returns `404 NOT_FOUND`; the link's organization is taken only from the link row (LNK-037); an assignment cannot reference a vendor or action of another organization. | ubiquitous | §9.2 | v1.x |
| VEN-049 | The system shall write an append-only audit entry for every vendor change, assignment transition, custody movement, claim, approval decision, link issue and denied attempt, without any token, code or grant. | ubiquitous | FND-06 | v1.x |
| VEN-050 | The system shall expose no vendor login, vendor-side job list, search or history, rating, chat, comment thread, purchase order, payable or automated vendor reminder in P0. | ubiquitous | guardrails §2, VND-06..08 | v1.x |

### 4.8 UI behaviour

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| VEN-051 | The assign sheet shall open only from an approved vendor-route REPAIR action, preset the action, list active vendors with the asset category's matching trade first and then by name, show for each only name, trades, city and the factual summary of VEN-045, and show before sending: estimate, link expiry, "code required". It shall have one primary action. | ubiquitous | VND-01, VND-02 | v1.x |
| VEN-052 | After issue, the UI shall show the link URL once with "Copy" and "Email it" (in the vendor's locale, LNK-009), with a warning that it cannot be shown again (LNK-047). | event | VND-03 | v1.x |
| VEN-053 | The assignment detail shall show exactly one primary next step chosen from status and role by the table in §6.2 (VEN-S05), and `DisabledReason` with who and why when the next step belongs to someone else or is blocked. | ubiquitous | §3.4 | v1.x |
| VEN-054 | While offline, the assign, withdraw, verify, reopen, cost, deactivate and reissue controls shall be disabled with `common.offline.needsConnection`; hand-off and receipt shall work and show `queued`, then `synced` or `rejected` (CMD-034). The vendor page shall show "No connection" and disable actions, never queueing a submit (LNK-049). | state | §3.4, ADR-0004 | v1.x |
| VEN-055 | The verify screen shall list each condition of VEN-033 as a row with a pass, fail or waiting icon **and** text, show the cost comparison, and disable "Verify" with a `DisabledReason` that names every unmet row. | ubiquitous | VND-05 | v1.x |
| VEN-056 | The vendor page shall be designed at 360–480 px with 44 px targets, one `h1` per state, status shown with icon and text, focus moved to the `h1` on state change, a polite live region for status and errors, resumable upload progress, and "Work done" enabled only when the required files are `stored` (EVD-S07). | ubiquitous | VND-03 | v1.x |
| VEN-057 | The UI shall use `ConfirmDangerous` with the consequence text in §6.5 for withdraw, deactivate, reopen and (on the vendor page) decline, and shall require a reason code. | event | §3.4 | v1.x |
| VEN-058 | Where a courier or delivery partner is later added (HND-07, P1), the system shall reuse the vendor directory (trade `courier`), the single-link model and the claim-not-fact rule; P0 shall create no courier assignment. | optional | HND-07 | v1.x |
| VEN-059 | The "no chat or message thread" rule (VEN-050) shall have exactly one exception: the **assigned vendor's conversation about its subject** (the action or asset it holds), run by [rental-messaging](../rental-messaging/spec.md) through a `conversation` link. It is valid only inside rental-messaging and only after its IP gate has passed (H-23); until then VEN-050 holds without exception. This spec shall add no message field, thread or notification of its own, and the vendor link (§4.4) keeps its structured updates only. | unwanted | guardrails §2, §2.4, H-23 | v1.x |
## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md); every state-changing staff command carries `expected_version` and a `command_id`. Link commands follow the envelope in [secure-links §4.4](../secure-links/spec.md) (LNK-022, LNK-023).

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `vendor.create` | online-only | `vendor.manage` | Vendor stored; contact verification code sent | `DUPLICATE_VENDOR`, `VALIDATION_FAILED`, `FORBIDDEN` | VEN-001..003 |
| `vendor.update` | online-only | `vendor.manage` | Fields changed; email pending until verified; may reactivate | `DUPLICATE_VENDOR`, `VALIDATION_FAILED`, `STALE_STATE`, `FORBIDDEN` | VEN-002..004 |
| `vendor.deactivate` | online-only | `vendor.manage` | `active = false`; open assignments continue | `STALE_STATE`, `FORBIDDEN` | VEN-004 |
| `vendorAssignment.create` | online-only | `vendorAssignment.manage` | Assignment `offered` for an approved REPAIR | `ACTION_TARGET_INELIGIBLE`, `DUPLICATE_OPEN_ASSIGNMENT`, `VENDOR_INACTIVE`, `CONTACT_UNVERIFIED`, `VALIDATION_FAILED`, `STALE_STATE`, `FORBIDDEN` | VEN-007..010 |
| `vendorAssignment.withdraw` | online-only | `vendorAssignment.manage` | `withdrawn`; link revoked | `INVALID_TRANSITION`, `STALE_STATE`, `VALIDATION_FAILED`, `FORBIDDEN` | VEN-012, VEN-013 |
| `vendor.handoff` | offline-capable, v1.x only (not in the v1 offline set; amended 2026-12-01, integration) | `vendor.handoff` (assigned scope for warehouse, technician) | Custody to vendor; unit `repair`; `with_vendor` | `SERIAL_MISMATCH`, `EVIDENCE_MISSING`, `INVALID_TRANSITION`, `STALE_STATE`, `FORBIDDEN` | VEN-014..016 |
| `vendor.receiveBack` | offline-capable, v1.x only (not in the v1 offline set; amended 2026-12-01, integration) | `vendor.receiveBack` (assigned scope) | Custody to stock; unit `inspection`; `received_back` | `SERIAL_MISMATCH`, `EVIDENCE_MISSING`, `INVALID_TRANSITION`, `STALE_STATE`, `FORBIDDEN` | VEN-016..019 |
| `vendorAssignment.cost.propose` | online-only | `vendorAssignment.manage` | Cost approval requested (policy version recorded) | `VALIDATION_FAILED`, `INVALID_TRANSITION`, `STALE_STATE`, `FORBIDDEN` | VEN-039, VEN-040 |
| `vendorAssignment.cost.approve` / `.reject` (`.approve` takes optional `soloApproval`, Wave 7) | online-only | `vendorAssignment.cost.approve` (not proposer, or solo-owner exception WSP-053 for approve) | Approval granted or refused for that amount; a solo approval is flagged `self_approved` | `FORBIDDEN` (`separation_of_duties`; detail `solo_eligible`), `VALIDATION_FAILED` (solo reason), `STALE_STATE`, `INVALID_TRANSITION` | VEN-040 |
| `vendorAssignment.verify` | online-only | `vendorAssignment.verify` (technician: assigned scope) | Action `verified`; assignment `verified`; repair spend recorded; link revoked | `EVIDENCE_MISSING`, `INVALID_TRANSITION`, `APPROVAL_REQUIRED`, `STALE_STATE`, `FORBIDDEN` | VEN-033..035, VEN-037..039 |
| `vendorAssignment.reopen` | online-only | `vendorAssignment.verify` | `reopened`, round + 1; action stays `executing` | `INVALID_TRANSITION`, `VALIDATION_FAILED`, `STALE_STATE`, `FORBIDDEN` | VEN-036, VEN-037 |
| `vendor.accept` | link-api | link scope `vendor_assignment` + OTP grant | `accepted` | `LINK_INVALID`, `LINK_OTP_REQUIRED`, `INVALID_TRANSITION`, `RATE_LIMITED` | VEN-021 |
| `vendor.decline` | link-api | same | `declined`; link revoked | same + `VALIDATION_FAILED` | VEN-022 |
| `vendor.updatePromise` | link-api | same | New promise record | same + `VALIDATION_FAILED` | VEN-023, VEN-024 |
| `vendor.reportDone` | link-api | same | `reported_done`; claim stored; event `vendor_reported` | same + `EVIDENCE_MISSING` | VEN-025, VEN-026 |
| `vendor.evidence.createUpload` / `.presignParts` / `.completeUpload` | link-api | same (carried by the `vendor_assignment` link, VEN-OQ-01) | Evidence per [evidence-video-ai](../evidence-video-ai/spec.md) EVD-014 | `LINK_INVALID`, `MEDIA_LIMIT_EXCEEDED`, `UPLOAD_INCOMPLETE`, `UPLOAD_EXPIRED` | VEN-020, VEN-025 |

Reissuing and revoking a link use `link.issue` / `link.revoke` from secure-links (no vendor-specific command).

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, online-only | `vendor.create`, `vendor.update`, `vendor.deactivate`, `vendorAssignment.create`, `vendorAssignment.withdraw`, `vendorAssignment.cost.propose`, `vendorAssignment.cost.approve`, `vendorAssignment.cost.reject`, `vendorAssignment.verify`, `vendorAssignment.reopen` |
| CMD §5.1, offline-capable | `vendor.handoff`, `vendor.receiveBack` (move from "reserved" to registered). **Amended 2026-12-01 (integration, queue #107):** every requirement of this spec is v1.x, so neither command exists in v1 and neither is in the v1 offline set (scan, handover, return, inspection, photo; cto-review §8.6 item 2). They stay offline-capable when vendors ship in v1.x (VEN-016). Ask: the registry note of both rows reads "v1.x (vendors); offline-capable from v1.x" |
| CMD §5.1, link API | `vendor.accept`, `vendor.decline`, `vendor.updatePromise`, `vendor.reportDone` (move from "reserved"); `vendor.evidence.presignParts` already requested by evidence-video-ai |
| CMD §5.2 errors | `409 DUPLICATE_VENDOR` (`ven.error.duplicateVendor`) · `409 VENDOR_INACTIVE` (`ven.error.vendorInactive`) · `409 DUPLICATE_OPEN_ASSIGNMENT` (`ven.error.duplicateOpenAssignment`). Existing codes reused: `ACTION_TARGET_INELIGIBLE` (requested by smart-actions), `CONTACT_UNVERIFIED` (customers), `LINK_OTP_REQUIRED` (secure-links), `SERIAL_MISMATCH`, `EVIDENCE_MISSING`, `APPROVAL_REQUIRED`, `INVALID_TRANSITION`, `STALE_STATE`, `VALIDATION_FAILED`, `FORBIDDEN`, `LINK_INVALID`, `RATE_LIMITED` |
| Permission keys (workspace-and-team Appendix A) | New: `vendor.manage`, `vendorAssignment.manage`, `vendorAssignment.verify`, `vendorAssignment.cost.approve`, `vendor.handoff`, `vendor.receiveBack`. Existing: `vendor.read`. Defaults in [Appendix A](#appendix-a-permission-defaults) |
| `link.revoke` reasons | `resource_closed` (exists in LNK-030) and `reissued` (LNK-008) are used as they are |

### 5.y Design-system requests

- `StateBadge` mappings for the new enum values in §5.z: `vendor_assignment.status` (nine values) and the derived flags "Vendor overdue", "Device still with vendor", "Check failed: decide" (a flag, not a status). Each needs a role, icon and label, per the "every enum value" rule.
- `FieldDiff` (requested by smart-actions SA-S02/S04) reused for estimate vs claimed vs accepted cost; if it is not accepted, a three-column `RecordList`/table row pattern with the "Over estimate" marker (icon and text).
- `ApprovalBanner` variant text for a cost approval (same contract as SA-032); no new composite.
- `LinkPageShell` footer slot content "Acme Rentals will check the device before closing the job" is plain copy; no new slot.

### 5.z Cross-spec asks

- **_vocabulary.md (integrator):**
  - Add `vendor.trade`: `laptop_repair`, `mobile_tablet`, `display_panel`, `printer_peripheral`, `camera_av`, `network_server`, `general_electronics`, `courier`.
  - Add `vendor_assignment.status`: `offered`, `accepted`, `declined`, `with_vendor`, `reported_done`, `received_back`, `reopened`, `verified`, `withdrawn`.
  - Add `vendor.decline_reason`: `cannot_repair`, `no_capacity`, `cost_too_high`, `wrong_trade`, `other`. `vendor.promise_reason`: `parts_delay`, `workload`, `diagnosis_changed`, `other`. `vendor.reopen_reason`: `inspection_failed`, `wrong_device`, `evidence_insufficient`, `work_incomplete`, `cost_dispute`. `vendor.withdraw_reason`: `chose_other_vendor`, `no_longer_needed`, `vendor_unreachable`, `entered_by_mistake`. `vendor.cost_reason`: `parts_extra`, `labor_extra`, `diagnosis_changed`, `other`.
  - Add to `action_event.kind` (SA §5.z): `vendor_assigned`, `vendor_accepted`, `vendor_declined`, `vendor_promise_updated`, `handed_to_vendor`, `received_from_vendor`, `reopened`. (`vendor_reported`, `verified`, `verification_failed` already exist.)
  - **Reconcile §3:** the vocabulary says `out` includes "with a vendor", but asset-catalog's transition table has no `repair → out` and REPAIR cannot start on an `out` unit. This spec sets a vendor-held unit to **`repair`** with custodian type `vendor`; please reword `out` to "with delivering staff or a recipient" and note that `repair` may be vendor-held (VEN-OQ-02).
- **smart-actions:** (1) `service.repair.verify` and `vendorAssignment.verify` are the same lifecycle call for the vendor route; confirm vendors owns the vendor-route verify command and `service-and-replacement` owns the in-house one (SA §5 table lists `service.repair.verify` as proposed). (2) The cost-over-estimate approval happens while the action is `executing`, where `action.amend` is not allowed (SA-029). This spec therefore uses its own `vendorAssignment.cost.*` commands on the shared approval function (SA-032) instead of `action.amend`; SA §5.z "vendor cost over estimate triggers `action.amend`" should be updated. (3) Add the event kinds above.
- **secure-links:** (1) Let the `vendor_assignment` purpose also carry `vendor.evidence.createUpload` / `.presignParts` / `.completeUpload`, so one link covers the whole page (VEN-OQ-01); `vendor_upload` stays valid for proof-only requests, which this spec does not issue. (2) Vendor contacts are "contact records" for LNK-005/018. (3) Confirm `LINK_OTP_REQUIRED` is a registered code; `CONTACT_UNVERIFIED` is registered by customers.
- **evidence-video-ai:** (1) Evidence uploaded under a revoked link of the same assignment may be resumed or completed under the reissued link (VEN-030, VEN-OQ-03). (2) Evidence attribution: items store uploader type (`staff` or `vendor_link`), and `vendor_pickup`/`vendor_completion` show both. (3) A `wrong_device` finding on vendor evidence is visible to staff only.
- **customers:** extend contact versions and `contact.verify` / `contact.resendVerification` (CUR-016..018) to vendor contacts, or name the vendor-contact equivalent.
- **workspace-and-team:** add the six permission keys with Appendix A defaults; approval point "vendor cost over estimate" compares the **excess over the estimate** with the threshold (VEN-039); WSP-023 text should say so.
- **rental-golden-path:** (1) `inspection.record` with a failed result must notify the vendors service so VEN-035 can append `verification_failed` (hook). (2) After `vendor.receiveBack` the INSPECT `post_repair` suggestion applies (SA Appendix E). (3) A passing inspection recorded **after** `received_from_vendor` is the evidence VEN-033 reads.
- **asset-catalog:** (1) Transitions `available → repair`, `inspection → repair` (hand-off) and `repair → inspection` (receipt) are performed by `vendor.handoff` / `vendor.receiveBack`. (2) Consume the "repair spend to date" selector from VEN-041 (already mentioned in asset-catalog §5.z). (3) Custody display "With vendor: {name}" uses the vendor's display name only.
- **service-and-replacement:** `service.repair.complete` for the vendor route reads `verified_outcome` from the assignment as its default `outcome_code`; the REPAIR action stores route `vendor`; the SRV-04 cost fields for the vendor route are the assignment's accepted cost.
- **home-and-reports:** consume the VEN-046 selectors.
- **notifications:** consume `vendor_assignment.status_changed`; the vendor link email and code email are rendered in the vendor's locale; no new notice type is requested (VEN-031).
- **app-shell:** Vendors stays in the More tab and sidebar gated by `vendor.read` (SHL-010, SHL-012); routes below are proposed.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. Mobile reaches Vendors from the **More** tab (`vendor.read`, SHL-010); web has **Vendors** in the sidebar (SHL-012). The assignment detail is also a section of the REPAIR action detail ([SA-S02](../smart-actions/spec.md)). **No unmapped custom UI.**

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| VEN-S01 | Vendors list | M, W | M: `More/Vendors`. W: `/vendors` | owner, operations | Add vendor | Sidebar; More tab | VEN-005, VEN-006, VEN-042 |
| VEN-S02 | Vendor detail | M, W | M: `More/Vendors/:vendorId`. W: `/vendors/:vendorId` | owner, operations | Edit | S01 row; S04; S05 | VEN-001, VEN-003, VEN-004, VEN-045 |
| VEN-S03 | Add or edit vendor (sheet / dialog) | M, W | Over S01 or S02 | owner, operations | Save | S01 "Add vendor"; S02 "Edit" | VEN-001..003 |
| VEN-S04 | Assign to vendor | M (sheet), W (`/vendors/assign?actionId=`) | Over REPAIR action detail (SA-S02) | owner, operations | Assign and get link | REPAIR action `approved` with route vendor | VEN-007..010, VEN-051, VEN-052 |
| VEN-S05 | Vendor job (assignment detail) | M, W | M: `Actions/:actionId/vendor-job`. W: `/vendors/jobs/:assignmentId` | owner, operations (full); warehouse, technician (scoped view) | One next step (VEN-053) | Action detail section; S02 job row; Home | VEN-011, VEN-030, VEN-043, VEN-044, VEN-053 |
| VEN-S06 | Hand off to vendor | M (capture), W (manual serial) | Over S05; M also from My actions | owner, operations, warehouse, technician (assigned) | Confirm hand-off | S05 "Hand off" | VEN-014..016 |
| VEN-S07 | Receive from vendor | M (capture), W (manual serial) | Over S05 | owner, operations, warehouse, technician (assigned) | Confirm receipt | S05 "Receive back" | VEN-017..019 |
| VEN-S08 | Verify vendor work | M, W | Over S05 | owner, operations; technician (assigned) | Verify | S05 "Verify" | VEN-033..035, VEN-037..039, VEN-055 |
| VEN-S09 | Reason dialog (reopen, withdraw) | M, W | Over S05 or S08 | by command | Confirm | S05, S08 | VEN-012, VEN-036, VEN-057 |
| VEN-S10 | Cost approval review | M, W | Over S05 (`ApprovalBanner`); Home | owner, operations (not the proposer) | Approve | S05 banner; Home | VEN-039, VEN-040 |
| VEN-S11 | Deactivate vendor (dialog) | M, W | Over S02 | owner, operations | Deactivate | S02 secondary | VEN-004, VEN-057 |
| VEN-S12 | Vendor job page (link) | L | `/l/:token` (purpose `vendor_assignment`), after the code step (LNK-S02) | vendor (not a user) | Accept (then "Work done") | Link from email or message | VEN-020..024, VEN-027..032, VEN-056 |
| VEN-S13 | Vendor proof and report done (link) | L | Same URL, step inside S12 | vendor | Work done: send for checking | S12 "Upload proof" | VEN-025, VEN-026, VEN-032, VEN-056 |

The code step, invalid page and done state of the link are [LNK-S02..S04](../secure-links/spec.md) and use `OtpStep` and the neutral page unchanged; VEN-S12 and VEN-S13 are the "valid" state content only.

### 6.2 Per-screen spec

#### VEN-S01 Vendors list

- **Purpose:** *Who has it* (which shops we can use and who holds a device).
- **Content priority:** 1 name, trades, city; 2 open jobs and "device with vendor" count; 3 active status; 4 search and trade filter.
- **Layout:** Web `DataTable` with columns Name · Trades · City · Open jobs · With vendor · Status, server-side search and filters, no saved views. Mobile `RecordList`, one row per vendor, search field on top.
- **Actions:** primary "Add vendor" (S03). Row opens S02.
- **Data:** `useVendors({search, trade, active})`; commands `vendor.create`.

#### VEN-S02 Vendor detail

- **Purpose:** *Who has it, what changed.*
- **Content priority:** 1 `RecordHeader` (name, trades, `StateBadge` active/inactive); 2 contact with verification label and preferred language; 3 devices with this vendor now (links to S05); 4 open and recent jobs; 5 factual summary (VEN-045); 6 internal note (single field, labelled "Internal, not shown to the vendor").
- **Actions:** primary "Edit" (S03); secondary "Deactivate" (S11) or "Reactivate".
- **Data:** `useVendor(id)`, `useVendorJobs(id)`, `useVendorSummary(id)`.

```
Web VEN-S02 (lg+)
┌ Vendors / FixIt Services ───────────────────────────────────────────┐
│ FixIt Services          ● Active     [ Edit ]  [ Deactivate ]       │
│ Laptop repair · Display & panel · Hyderabad                         │
├─────────────────────────────┬───────────────────────────────────────┤
│ Contact                     │ With this vendor now (2)              │
│ Suresh K.  +91 98xxx xx210  │ ▸ GL-000207 MacBook Air · promised    │
│ suresh@fixit.example        │   30 Oct   ◔ On time       │
│ ✓ Email verified            │ ▸ GL-000311 ThinkPad · declined —     │
│ Language: తెలుగు (te-IN)     │   ⚠ Device still with vendor          │
│ Typical turnaround: 4 days  │                                       │
│ Internal note (not shown    │ Last 12 months (verified jobs)        │
│ to the vendor)              │ 9 jobs · avg 4.1 days                 │
│ "Ask for GST bill copy."    │ 7 of 9 received by final promise      │
│                             │ 2 of 9 cost over estimate             │
└─────────────────────────────┴───────────────────────────────────────┘
```

#### VEN-S03 Add or edit vendor

- **Purpose:** keep the directory typed and small.
- **Content priority:** 1 name; 2 trades (multi-select from the fixed list); 3 contact name, email, phone; 4 preferred language; 5 city, typical turnaround; 6 internal note with counter.
- **Actions:** primary "Save". Email change shows "A code was sent to {email}. Until it is confirmed, the old address stays in use." No other free text.
- **Data:** commands `vendor.create`, `vendor.update`, `contact.verify` (customers).

#### VEN-S04 Assign to vendor

- **Purpose:** *What's next* for an approved vendor-route REPAIR.
- **Content priority:** 1 the job (asset, action, fault reason, state); 2 vendor choice (trade match first); 3 estimate (editable only if empty); 4 what will happen (one link, expires in 14 days, code required, revocable).
- **Actions:** primary "Assign and get link" (runs `vendorAssignment.create`, then `link.issue`, then shows the URL once with Copy and "Email it", VEN-052). If the vendor has no verified email: `DisabledReason` "{vendor} has no confirmed email" with a link to S02.
- **Data:** `useAction(id)`, `useVendors({active:true, trade})`; commands per above. Online-only.

```
Web VEN-S04 (/vendors/assign)                       Mobile VEN-S04 (sheet)
┌ Send GL-000207 to a vendor ────────────────┐      ┌──────────────────────────┐
│ Choose vendor        │ Job                  │      │ Send GL-000207 to vendor │
│ ◉ FixIt Services     │ Action  REPAIR A-5530│      │ ◉ FixIt Services         │
│   Laptop · Hyderabad │         approved     │      │   Laptop · 9 jobs · 4.1 d│
│   9 jobs · avg 4.1 d │ Fault   Charging port│      │ ○ LapCare Hyd            │
│ ○ LapCare Hyd        │ Estimate   ₹3,500    │      │   All brands · 5.3 d avg │
│   All brands         │ Link    1 job · code │      │ Estimate  ₹3,500         │
│   5.3 d avg          │ required · 14 days · │      │ 1 job · code required ·  │
│                      │ revocable            │      │ expires in 14 days       │
│                      │ [Assign and get link]│      │ [Assign and get link]    │
└────────────────────────────────────────────┘      └──────────────────────────┘
```

#### VEN-S05 Vendor job (assignment detail)

- **Purpose:** *Who has it, what's next, what changed.*
- **Content priority:** 1 `RecordHeader`: asset, action link, assignment `StateBadge`, flags (Vendor overdue, Device still with vendor, Check failed: decide, Date moved n times); 2 one primary next step (table below); 3 custody line (who holds the device, since when); 4 promise: current and first date, history; 5 cost: estimate, claimed, accepted, difference; 6 evidence (`EvidenceGrid`, only `stored` as proof; AI panel for staff); 7 link panel (state, expiry in org time, last opened, "Reissue link", "Revoke"); 8 `ActionTimeline` events of this action (events only).
- **Primary next step by status and role:**

| Status | Owner / operations | Warehouse / technician (assigned) | Others |
|---|---|---|---|
| `offered` | "Hand off to vendor" (if action `executing`), else "Start the action" via SA-S02 | "Hand off to vendor" | none |
| `accepted` | "Hand off to vendor" | "Hand off to vendor" | none |
| `with_vendor` | none + `DisabledReason` "Waiting for {vendor}" (secondary: "Receive back") | "Receive back" | none |
| `reported_done` | "Receive back" | "Receive back" | none |
| `received_back` | "Verify" (S08); if the check failed, "Reopen" | Technician: "Verify". Warehouse: none | none |
| `reopened` | "Hand off to vendor" (custody at stock) or none + "Waiting for {vendor}" | same | none |
| `declined` | "Receive back" if the device is still with the vendor; else "Assign another vendor" (S04) | "Receive back" | none |
| `verified`, `withdrawn` | none, history only | none | none |

- **Secondary:** Edit promise is not available to staff (only the vendor sets it); Reissue link; Revoke link (`ConfirmDangerous`); Withdraw (S09); Open vendor (S02). Warehouse and technician see vendor name, trade, status and promise only (estimate, costs, contacts hidden).
- **Layout:** mobile single scroll with `PrimaryActionBar` pinned; web two panes, job and cost left, timeline and link panel right.
- **Data:** `useVendorAssignment(id)`, `useAssignmentEvents(id)`, `useEvidence(actionId)`, `useLinks(assignmentId)`.

#### VEN-S06 Hand off to vendor

- **Purpose:** *Who has it.* Capture the physical fact where it happens.
- **Content priority:** 1 the unit to scan (`ScanSheet` / `ScanField`) with manual serial fallback and reason; 2 accessories sent (`AccessoryChecklist`); 3 before-condition evidence (`EvidenceCapture`, step `vendor_pickup`); 4 vendor's representative name (typed, optional) or signature (`SignaturePad` with typed-name alternative); 5 summary.
- **Actions:** primary "Confirm hand-off". Works offline: shows `queued`.
- **Data:** command `vendor.handoff`; evidence commands per EVD.

#### VEN-S07 Receive from vendor

- **Purpose:** *Who has it, what to collect.*
- **Content priority:** 1 scan the unit back (`ScanSheet`); 2 accessories received vs issued (`AccessoryChecklist`; shortage creates a discrepancy); 3 receipt evidence (`EvidenceCapture`, step `vendor_completion`, staff-captured); 4 the vendor's claim for reference (outcome claimed, claimed cost shown to `vendor.read` only).
- **Actions:** primary "Confirm receipt". After success: "Inspect now" offers INSPECT `post_repair` (SA Appendix E).
- **Data:** command `vendor.receiveBack`.

#### VEN-S08 Verify vendor work

- **Purpose:** the five operator questions' last one, *what changed*: is it really fixed?
- **Content priority:** 1 conditions list (received back ✓, inspection after receipt passed ✓/✗/waiting, completion evidence stored ✓, no open wrong-device finding ✓, claim present ✓, cost approval ✓/not needed); 2 outcome choice (`repaired` / `not_repairable`); 3 cost comparison: estimate, claimed, accepted (editable), difference with "Over estimate" marker; 4 the AI panel (staff only); 5 evidence.
- **Actions:** primary "Verify". Secondary: "Propose cost for approval" (when needed, S10), "Reopen" (S09).
- **Data:** command `vendorAssignment.verify`, `vendorAssignment.cost.propose`.

```
Web VEN-S08
┌ Verify · GL-000207 · FixIt Services ────────────────────────────────┐
│ Checks                                                              │
│  ✓ Received back 29 Oct, 4:10 pm        ✓ Vendor reported done      │
│  ✗ Inspection after receipt: failed 29 Oct, 5:00 pm                 │
│  ✓ After-repair video stored            ✓ No wrong-device finding   │
│  – Cost approval: not needed (₹3,500 = estimate)                    │
│ Outcome  ( ) Repaired   ( ) Not repairable                          │
│ Cost     Estimate ₹3,500 · Vendor claims ₹4,200 · Accept [ ₹4,200 ] │
│          ▲ Over estimate by ₹700  [Propose for approval]            │
│ [ Verify ] disabled: Inspection after receipt has not passed.       │
│ [ Reopen ]                                                          │
└─────────────────────────────────────────────────────────────────────┘
```

#### VEN-S09 Reason dialog (reopen, withdraw)

- **Purpose:** typed reasons for two consequential changes.
- **Content priority:** 1 consequence text; 2 reason choice (radio group of the fixed codes); 3 confirm.
- **Actions:** `ConfirmDangerous`; primary "Send back for rework" or "Withdraw job". No free text.

#### VEN-S10 Cost approval review

- **Purpose:** a second person approves paying more than estimated.
- **Content priority:** 1 `ApprovalBanner`; 2 estimate vs proposed accepted amount, difference, reason code, policy version; 3 proposer and time.
- **Actions:** primary "Approve"; secondary "Reject". The proposer sees `DisabledReason` `sa.error.selfApproval`. A solo owner (WSP-053, Wave 7; D-1, H-31) sees Approve, which opens `ConfirmDangerous` with `wsp.approvals.soloConfirm` and a required reason of 10 to 200 characters.
- **Data:** `vendorAssignment.cost.approve` / `.reject`.

#### VEN-S11 Deactivate vendor

- **Purpose:** retire a vendor safely.
- **Content priority:** 1 consequence: "No new jobs can be assigned. {n} open jobs stay open and keep their links."; 2 the list of open jobs; 3 confirm.
- **Actions:** `ConfirmDangerous` "Deactivate".

#### VEN-S12 Vendor job page (link)

- **Purpose:** the vendor learns the job and answers with structured choices.
- **Content priority:** 1 job (model, category, serial last 4, fault reason, estimate); 2 status chip with icon and text; 3 promise date with "Change date"; 4 primary step by status (Accept / Upload proof / waiting); 5 "Decline this job" (secondary, confirm sheet with reason choice); 6 language choice; 7 footer "{Org} will check the device before closing the job".
- **Layout:** `LinkPageShell`, one column 360–480 px, no navigation, no job list.
- **Actions:** primary by status: `offered` → "Accept job"; `accepted`/`reopened` before hand-off → none ("Waiting for {org} to record the hand-over") with "Upload photos of how it arrived" optional; `with_vendor`/`reopened` with device → "Upload proof" (S13); `reported_done` → none ("Reported done. Waiting for {org}"). Secondary: "Change date" (date field + reason choice from the second change on), "Decline this job".
- **Data:** link-api only: `link.resolve`, `vendor.*`.

```
Link VEN-S12 (360–480 px)
┌───────────────────────────────┐
│ Acme Rentals        తెలుగు ▾  │
│ Repair job                    │
│ MacBook Air M2 · laptop       │
│ Serial ends 4F2K              │
│ Fault: Charging port          │
│ Estimate  ₹3,500              │
│ ┌───────────────────────────┐ │
│ │ Status   ◔ In progress    │ │
│ │ Promised 30 Oct [Change]  │ │
│ └───────────────────────────┘ │
│ [      Upload proof       ]   │
│ Decline this job              │
│ Acme Rentals will check the   │
│ device before closing the job.│
└───────────────────────────────┘
```

#### VEN-S13 Vendor proof and report done (link)

- **Purpose:** what to collect, from a vendor with no account (extends EVD-S07).
- **Content priority:** 1 what to capture (checklist for `vendor_pickup` "as received" and `vendor_completion` "after repair"); 2 file picker or camera; 3 resumable progress per file ("You can close this page. It resumes from part 13"); 4 outcome claim choice (Repaired / Could not repair); 5 cost field (₹, whole rupees or paise) with "Your bill amount"; 6 "Work done: send for checking".
- **Actions:** primary "Work done: send for checking", enabled only when required files are `stored` (VEN-025, EVD-027); after success the done state "Sent. {Org} will check the device." The page never says "completed" or "approved".
- **Data:** `vendor.evidence.*`, `vendor.reportDone`.

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| VEN-S01 list | `Table`, `Input`, `Select` | list, `Input` | `DataTable` (W), `RecordList` (M), `EmptyState`, `LoadingSkeleton` | Fixed columns, no saved views |
| VEN-S02 header, status | `Card`, `Badge` | `Card` | `RecordHeader`, `StateBadge`, `DetailLayout` | Active/inactive badge |
| VEN-S02 summary, jobs | `Card`, `Table` | `Card`, list | `CountTile`, `RecordList`, `StaleLabel` | Denominators shown |
| VEN-S03 form | `Dialog`, `Form`, `Input`, `Select`, `Textarea` | bottom sheet, `Input`, `Select` | none new | Note counter uses the SA note pattern |
| VEN-S04 choose and confirm | `Card`, `RadioGroup`, `Button` | sheet, `RadioGroup` | `PrimaryActionBar`, `MoneyAmount`, `DisabledReason`, `OrgDate` | Link URL step uses LNK-047 dialog |
| VEN-S05 header, flags | `Card`, `Badge` | `Card` | `RecordHeader`, `StateBadge`, `DetailLayout`, `PrimaryActionBar`, `DisabledReason` | Flags have icon and text |
| VEN-S05 evidence and AI | `Card` | `Card` | `EvidenceGrid`, `AISuggestionPanel` | AI panel staff-only |
| VEN-S05 timeline | `Card` | `Card` | `ActionTimeline` | Events only, no composer |
| VEN-S05 link panel | `Table`, `Button` | list | `StateBadge`, `ConfirmDangerous`, `OrgDate` | Reuses secure-links Links panel (LNK-046) |
| VEN-S06 / VEN-S07 capture | `Dialog` | full-screen | `ScanSheet` (M), `ScanField` (W), `AccessoryChecklist`, `EvidenceCapture`, `EvidenceUploader`, `SignaturePad`, `OfflineBanner` | Same checklists as GP |
| VEN-S08 checks and cost | `Card`, `Input` | `Card`, `Input` | `MoneyAmount`, `FieldDiff` (requested), `ApprovalBanner`, `DisabledReason`, `PrimaryActionBar` | Over-estimate marker icon + text |
| VEN-S09 / VEN-S11 dialogs | `AlertDialog`, `RadioGroup` | sheet | `ConfirmDangerous` | Reason codes only |
| VEN-S10 review | `Card` | `Card` | `ApprovalBanner`, `MoneyAmount`, `PrimaryActionBar` | Same contract as SA-S04 |
| VEN-S12 vendor page | n/a | n/a | `LinkPageShell`, `StateBadge`, `OrgDate`, `MoneyAmount`, `DateRangeField` (single-date) | One column |
| VEN-S13 proof | n/a | n/a | `EvidenceUploader`, `PrimaryActionBar`, `DisabledReason` | Resumable (EVD-027) |
| Code step, invalid, done | n/a | n/a | `OtpStep`, `LinkPageShell.Neutral` | LNK-S02..S04 unchanged |

### 6.4 States matrix

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| VEN-S01 | `LoadingSkeleton` rows | `ven.list.empty` | `ven.list.emptyFiltered` | Rows | `StaleLabel` | Read from replica | `cmd.status.pending.saving` | n/a | `cmd.status.synced` | `DUPLICATE_VENDOR` → `ven.error.duplicateVendor` | n/a | Nav hidden (no `vendor.read`) | Add: `common.offline.needsConnection` | `ven.list.error` |
| VEN-S02 | Skeleton | n/a | n/a | Detail | `StaleLabel` | Read-only; edit disabled | Saving… | n/a | Synced | `VENDOR_INACTIVE` → `ven.error.vendorInactive` | `STALE_STATE` → `cmd.error.staleState` | Note and contact hidden below `vendor.read` | Edit offline: needs connection | `ven.detail.error` |
| VEN-S03 | Skeleton | n/a | n/a | Form | n/a | Save disabled: needs connection | Saving… | n/a | `ven.form.saved` | `DUPLICATE_VENDOR`; `VALIDATION_FAILED` → field errors | `STALE_STATE` | n/a (route gated) | Save: `ven.form.disabled.invalid` | `ven.form.error` |
| VEN-S04 | Skeleton | `ven.assign.noVendors` | `ven.assign.noMatch` | Vendor cards | n/a | Disabled: needs connection | `ven.assign.sending` | n/a | `ven.assign.linkReady` | `ACTION_TARGET_INELIGIBLE` → `sa.error.targetIneligible`; `DUPLICATE_OPEN_ASSIGNMENT`; `VENDOR_INACTIVE`; `CONTACT_UNVERIFIED` → `cur.error.contactUnverified` | `STALE_STATE` | Hidden below `vendorAssignment.manage` | `ven.assign.disabled.noEmail` | `ven.assign.error` |
| VEN-S05 | Skeleton | n/a | n/a | Detail + timeline | `StaleLabel` | Read from replica; hand-off and receipt work | Per command | `cmd.status.queued` | Synced | `INVALID_TRANSITION` → `cmd.error.invalidTransition` | `STALE_STATE` | Costs and contacts hidden (`ven.hidden.money`) | `DisabledReason` "Waiting for {vendor}" | `ven.job.error` |
| VEN-S06 | n/a | n/a | n/a | Scan flow | n/a | Works; `OfflineBanner` | `cmd.status.pending.saving` | `cmd.status.queued` | Synced | `SERIAL_MISMATCH` → `cmd.error.serialMismatch`; `EVIDENCE_MISSING` → `cmd.error.evidenceMissing`; `INVALID_TRANSITION` | Discrepancy created (CMD-022) → `ven.handoff.rejectedFact` | Hidden below `vendor.handoff` | Confirm: `ven.handoff.disabled.missing` | `ven.handoff.error` |
| VEN-S07 | n/a | n/a | n/a | Scan flow | n/a | Works; `OfflineBanner` | Saving… | Queued | Synced | `SERIAL_MISMATCH`; `EVIDENCE_MISSING`; `INVALID_TRANSITION` | `ven.receive.rejectedFact` | Hidden below `vendor.receiveBack` | `ven.receive.disabled.missing` | `ven.receive.error` |
| VEN-S08 | Skeleton | n/a | n/a | Checks + cost | `StaleLabel` | Verify disabled: needs connection | Verifying… | n/a | `ven.verify.done` | `EVIDENCE_MISSING`, `INVALID_TRANSITION`, `APPROVAL_REQUIRED` → `cmd.error.approvalRequired` | `STALE_STATE` | Cost rows hidden below `vendor.read` | `ven.verify.disabled` (names unmet rows) | `ven.verify.error` |
| VEN-S09 | n/a | n/a | n/a | Reason choice | n/a | Disabled: needs connection | Saving… | n/a | Saved | `INVALID_TRANSITION` → `ven.error.cannotWithdrawWithVendor` | `STALE_STATE` | Hidden by permission | Confirm disabled until a reason is chosen | `ven.reason.error` |
| VEN-S10 | Skeleton | n/a | n/a | Review | `StaleLabel` | Disabled: needs connection | Saving… | n/a | `ven.cost.decided` | `FORBIDDEN` `separation_of_duties` → `sa.error.selfApproval` | `STALE_STATE` (amount changed) → `ven.cost.amountChanged` | Hidden below approve scope | `sa.error.selfApproval` for proposer | `ven.cost.error` |
| VEN-S11 | Skeleton | n/a | n/a | Consequence + open jobs | n/a | Disabled: needs connection | Saving… | n/a | `ven.deactivate.done` | `STALE_STATE` | n/a | Hidden below `vendor.manage` | n/a | `ven.deactivate.error` |
| VEN-S12 | `ven.link.loading` | n/a | n/a | Job page | n/a | `ven.link.noConnection`, actions disabled | `ven.link.sending` | n/a (never queued) | `ven.link.saved` | `INVALID_TRANSITION` → `ven.link.error.changed`; `VALIDATION_FAILED` → field errors; `LINK_INVALID` → neutral page | n/a | Neutral page when invalid (LNK-012) | Disabled with reason (`ven.link.disabled.waitingHandover`) | `ven.link.error` |
| VEN-S13 | Skeleton | `ven.proof.none` | n/a | Files + progress | n/a | `ven.proof.waitingConnection`; resumes | Per-file progress | n/a | `ven.proof.sent` | `EVIDENCE_MISSING` → `ven.proof.needFiles`; `MEDIA_LIMIT_EXCEEDED` → `cmd.error.mediaLimitExceeded`; `UPLOAD_EXPIRED` → `cmd.error.uploadExpired` | n/a | Neutral page when invalid | Done disabled until files `stored`: `ven.proof.disabled.files` | `ven.proof.error` |

### 6.5 Copy

English source strings. The `ven.link.*`, `ven.proof.*`, `ven.reason.*` (vendor-facing) and `ven.status.*` keys must exist in all seven locales (H-24) before release. Sentence case. State only verified facts: the vendor page says "Reported done", never "Completed".

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `ven.nav.vendors` | Vendors | Sidebar and More row (matches `shl.nav.vendors`) | 12 | none |
| `ven.list.title` | Vendors | Heading | 12 | none |
| `ven.list.add` | Add vendor | Primary | 14 | none |
| `ven.list.empty` | No vendors yet. Add the repair shops you use. | First run | 55 | none |
| `ven.list.emptyFiltered` | No vendors match. | Filtered | 25 | none |
| `ven.list.error` | Couldn't load vendors. | `ErrorState` | 30 | none |
| `ven.list.col.openJobs` | Open jobs | Column | 12 | none |
| `ven.list.col.withVendor` | With vendor | Column: devices at the vendor now | 14 | none |
| `ven.detail.devicesNow` | {count, plural, one {# device with this vendor} other {# devices with this vendor}} | Section | 40 | `count` plural |
| `ven.detail.noteLabel` | Internal note. Not shown to the vendor. | Label | 45 | none |
| `ven.detail.summary.title` | Last 12 months | Section | 20 | none |
| `ven.detail.summary.jobs` | {count, plural, one {# verified job} other {# verified jobs}} | Summary | 30 | `count` |
| `ven.detail.summary.avgDays` | Average {days} days from hand-off to receipt | Summary | 50 | `days` number |
| `ven.detail.summary.onTime` | {onTime} of {total} received by the final promised date | Summary with denominator | 55 | `onTime`, `total` |
| `ven.detail.summary.overEstimate` | {over} of {total} cost more than estimated | Summary | 45 | `over`, `total` |
| `ven.detail.summary.notEnough` | Not enough jobs yet | Fewer than 3 | 25 | none |
| `ven.detail.error` | Couldn't load this vendor. | `ErrorState` | 30 | none |
| `ven.form.title.add` | Add vendor | Dialog | 14 | none |
| `ven.form.title.edit` | Edit vendor | Dialog | 14 | none |
| `ven.form.name` | Name | Field | 12 | none |
| `ven.form.trades` | What they repair | Field label for `vendor.trade` | 25 | none |
| `ven.form.contactName` | Contact person | Field | 20 | none |
| `ven.form.email` | Email | Field | 10 | none |
| `ven.form.emailPending` | A code was sent to {email}. Until you confirm it, the old address stays in use. | Helper | 90 | `email` |
| `ven.form.phone` | Phone | Field | 10 | none |
| `ven.form.city` | City | Field | 10 | none |
| `ven.form.locale` | Language for their link and emails | Field | 40 | none |
| `ven.form.turnaround` | Usual turnaround (days) | Field | 28 | none |
| `ven.form.note` | Internal note | Field | 18 | none |
| `ven.form.noteCounter` | {count} of 500 | Counter | 15 | `count` |
| `ven.form.saved` | Vendor saved | Toast | 18 | none |
| `ven.form.disabled.invalid` | Fill the required fields first. | `DisabledReason` | 40 | none |
| `ven.form.error` | Couldn't save this vendor. | Error | 30 | none |
| `ven.trade.laptop_repair` | Laptop repair | Trade label | 20 | none |
| `ven.trade.mobile_tablet` | Phones and tablets | Trade label | 22 | none |
| `ven.trade.display_panel` | Displays and panels | Trade label | 22 | none |
| `ven.trade.printer_peripheral` | Printers and peripherals | Trade label | 28 | none |
| `ven.trade.camera_av` | Cameras and AV | Trade label | 18 | none |
| `ven.trade.network_server` | Network and servers | Trade label | 22 | none |
| `ven.trade.general_electronics` | General electronics | Trade label | 22 | none |
| `ven.trade.courier` | Courier | Trade label (directory only in P0) | 12 | none |
| `ven.assign.title` | Send {asset} to a vendor | Heading | 40 | `asset` |
| `ven.assign.chooseVendor` | Choose vendor | Section | 18 | none |
| `ven.assign.linkInfo` | 1 job · code required · expires in {days} days · revocable | Job card | 60 | `days` |
| `ven.assign.cta` | Assign and get link | Primary | 22 | none |
| `ven.assign.sending` | Assigning… | Pending | 14 | none |
| `ven.assign.linkReady` | Link ready | Toast | 14 | none |
| `ven.assign.linkWarning` | Copy it now. For safety it can't be shown again. | LNK-047 warning | 55 | none |
| `ven.assign.copy` | Copy link | Button | 14 | none |
| `ven.assign.emailIt` | Email it | Button | 12 | none |
| `ven.assign.noVendors` | No active vendors. Add one first. | Empty | 40 | none |
| `ven.assign.noMatch` | No vendor matches this trade. Showing all. | Info | 50 | none |
| `ven.assign.disabled.noEmail` | {vendor} has no confirmed email. | `DisabledReason` | 45 | `vendor` |
| `ven.assign.error` | Couldn't assign this job. | Error | 30 | none |
| `ven.status.offered` | Offered | `vendor_assignment.status` | 12 | none |
| `ven.status.accepted` | Accepted | Status | 12 | none |
| `ven.status.declined` | Declined | Status | 12 | none |
| `ven.status.with_vendor` | With vendor | Status | 14 | none |
| `ven.status.reported_done` | Reported done, not checked | Status | 28 | none |
| `ven.status.received_back` | Received back | Status | 16 | none |
| `ven.status.reopened` | Sent back for rework | Status | 24 | none |
| `ven.status.verified` | Verified | Status | 12 | none |
| `ven.status.withdrawn` | Withdrawn | Status | 12 | none |
| `ven.flag.overdue` | Vendor overdue | Derived flag | 16 | none |
| `ven.flag.stillWithVendor` | Device still with vendor | Derived flag | 28 | none |
| `ven.flag.checkFailed` | Check failed: decide | Derived flag | 24 | none |
| `ven.flag.dateMoved` | Date moved {count} times | Derived flag (3 or more) | 24 | `count` |
| `ven.job.title` | Vendor job | Heading | 14 | none |
| `ven.job.custody` | With {holder} since {date} | Custody line | 40 | `holder`, `date` |
| `ven.job.promise.current` | Promised {date} | Promise | 25 | `date` |
| `ven.job.promise.first` | First promised {date} | Promise | 30 | `date` |
| `ven.job.claim` | Vendor reports: {outcome}, bill {amount} | Claim line | 50 | `outcome`, `amount` |
| `ven.job.claimNote` | Not yet checked. | Claim note | 20 | none |
| `ven.job.cost.estimate` | Estimate | Cost row | 10 | none |
| `ven.job.cost.claimed` | Vendor's bill | Cost row | 14 | none |
| `ven.job.cost.accepted` | Accepted | Cost row | 10 | none |
| `ven.job.cost.over` | Over estimate by {amount} | Marker with icon | 30 | `amount` |
| `ven.hidden.money` | Hidden for your role | Hidden field | 25 | none |
| `ven.job.waiting` | Waiting for {vendor} | `DisabledReason` | 28 | `vendor` |
| `ven.job.handoff` | Hand off to vendor | Primary | 20 | none |
| `ven.job.receive` | Receive back | Primary | 14 | none |
| `ven.job.verify` | Verify | Primary | 8 | none |
| `ven.job.reassign` | Assign another vendor | Primary | 24 | none |
| `ven.job.reissue` | Reissue link | Secondary | 16 | none |
| `ven.job.noLink` | No active link | Link panel | 20 | none |
| `ven.job.linkExpires` | Link expires {date} | Link panel | 28 | `date` |
| `ven.job.withdraw` | Withdraw job | Secondary | 16 | none |
| `ven.job.error` | Couldn't load this job. | `ErrorState` | 28 | none |
| `ven.event.assigned` | Sent to {vendor} | Timeline | 35 | `vendor` |
| `ven.event.accepted` | Vendor accepted (via link) | Timeline | 35 | none |
| `ven.event.declined` | Vendor declined: {reason} | Timeline | 45 | `reason` |
| `ven.event.promise` | Vendor promised {date} | Timeline | 30 | `date` |
| `ven.event.handedOver` | Handed to {vendor} by {name} | Timeline | 45 | `vendor`, `name` |
| `ven.event.reported` | Vendor reported done (not yet checked) | Timeline; mirrors `sa.event.vendorReported` | 50 | none |
| `ven.event.receivedBack` | Received from {vendor} by {name} | Timeline | 45 | `vendor`, `name` |
| `ven.event.reopened` | Sent back for rework: {reason} | Timeline | 50 | `reason` |
| `ven.handoff.title` | Hand off to {vendor} | Heading | 30 | `vendor` |
| `ven.handoff.rep` | Person collecting (optional) | Typed name | 30 | none |
| `ven.handoff.cta` | Confirm hand-off | Primary | 18 | none |
| `ven.handoff.disabled.missing` | Scan the unit and take the photos first. | `DisabledReason` | 45 | none |
| `ven.handoff.rejectedFact` | This hand-off was recorded as a discrepancy for review. | Rejected offline fact | 60 | none |
| `ven.handoff.error` | Couldn't save the hand-off. | Error | 32 | none |
| `ven.receive.title` | Receive from {vendor} | Heading | 30 | `vendor` |
| `ven.receive.cta` | Confirm receipt | Primary | 16 | none |
| `ven.receive.inspectNow` | Inspect now | Follow-up | 14 | none |
| `ven.receive.disabled.missing` | Scan the unit and take the photos first. | `DisabledReason` | 45 | none |
| `ven.receive.rejectedFact` | This receipt was recorded as a discrepancy for review. | Rejected offline fact | 60 | none |
| `ven.receive.error` | Couldn't save the receipt. | Error | 30 | none |
| `ven.verify.title` | Verify vendor work | Heading | 22 | none |
| `ven.verify.check.received` | Received back | Check row | 16 | none |
| `ven.verify.check.claim` | Vendor reported done | Check row | 24 | none |
| `ven.verify.check.inspection` | Inspection after receipt passed | Check row | 34 | none |
| `ven.verify.check.evidence` | Completion video or photos stored | Check row | 38 | none |
| `ven.verify.check.finding` | No wrong-device finding open | Check row | 32 | none |
| `ven.verify.check.cost` | Cost approval | Check row | 16 | none |
| `ven.verify.pass` | Done | Row result, with icon | 8 | none |
| `ven.verify.fail` | Not met | Row result, with icon | 10 | none |
| `ven.verify.waiting` | Waiting | Row result, with icon | 10 | none |
| `ven.verify.outcome.repaired` | Repaired | Choice | 12 | none |
| `ven.verify.outcome.notRepairable` | Not repairable | Choice | 16 | none |
| `ven.verify.cta` | Verify | Primary | 8 | none |
| `ven.verify.disabled` | Not ready: {unmet} | `DisabledReason` | 70 | `unmet` |
| `ven.verify.done` | Verified. The unit still needs to be marked ready. | Toast | 55 | none |
| `ven.verify.error` | Couldn't verify this job. | Error | 28 | none |
| `ven.reason.reopen.title` | Send back for rework? | `ConfirmDangerous` | 28 | none |
| `ven.reason.reopen.body` | {vendor} sees "Sent back for rework". The action stays open and the unit stays in inspection. | Consequence | 100 | `vendor` |
| `ven.reason.reopen.inspection_failed` | Inspection failed | Reopen reason | 24 | none |
| `ven.reason.reopen.wrong_device` | Wrong device in the proof | Reopen reason | 28 | none |
| `ven.reason.reopen.evidence_insufficient` | Proof is not enough | Reopen reason | 24 | none |
| `ven.reason.reopen.work_incomplete` | Work is incomplete | Reopen reason | 22 | none |
| `ven.reason.reopen.cost_dispute` | Cost is disputed | Reopen reason | 20 | none |
| `ven.reason.withdraw.title` | Withdraw this job? | `ConfirmDangerous` | 22 | none |
| `ven.reason.withdraw.body` | The link stops working. The action stays open so you can assign another vendor. | Consequence | 90 | none |
| `ven.reason.withdraw.chose_other_vendor` | Chose another vendor | Withdraw reason | 24 | none |
| `ven.reason.withdraw.no_longer_needed` | No longer needed | Withdraw reason | 20 | none |
| `ven.reason.withdraw.vendor_unreachable` | Vendor not reachable | Withdraw reason | 24 | none |
| `ven.reason.withdraw.entered_by_mistake` | Entered by mistake | Withdraw reason | 22 | none |
| `ven.reason.decline.cannot_repair` | We can't repair this | Vendor reason (7 locales) | 30 | none |
| `ven.reason.decline.no_capacity` | We have no capacity now | Vendor reason | 30 | none |
| `ven.reason.decline.cost_too_high` | The estimate is too low | Vendor reason | 30 | none |
| `ven.reason.decline.wrong_trade` | This is not our kind of work | Vendor reason | 34 | none |
| `ven.reason.decline.other` | Another reason | Vendor reason | 20 | none |
| `ven.reason.promise.parts_delay` | Waiting for parts | Vendor reason | 24 | none |
| `ven.reason.promise.workload` | Workload | Vendor reason | 14 | none |
| `ven.reason.promise.diagnosis_changed` | The fault turned out different | Vendor reason | 36 | none |
| `ven.reason.promise.other` | Another reason | Vendor reason | 20 | none |
| `ven.reason.error` | Couldn't save. Try again. | Error | 28 | none |
| `ven.cost.title` | Review extra cost | S10 heading | 22 | none |
| `ven.cost.propose` | Propose for approval | Secondary on S08 | 24 | none |
| `ven.cost.summary` | {amount} more than the estimate of {estimate} | Banner body | 60 | `amount`, `estimate` |
| `ven.cost.reason.parts_extra` | Parts cost more | Cost reason | 20 | none |
| `ven.cost.reason.labor_extra` | More labour | Cost reason | 16 | none |
| `ven.cost.reason.diagnosis_changed` | The fault turned out different | Cost reason | 36 | none |
| `ven.cost.reason.other` | Another reason | Cost reason | 20 | none |
| `ven.cost.approve` | Approve | Primary | 10 | none |
| `ven.cost.reject` | Reject | Secondary | 10 | none |
| `ven.cost.decided` | Decision saved | Toast | 18 | none |
| `ven.cost.amountChanged` | The amount changed. Review it again. | Conflict | 45 | none |
| `ven.cost.error` | Couldn't save the decision. | Error | 30 | none |
| `ven.deactivate.title` | Deactivate {vendor}? | `ConfirmDangerous` | 30 | `vendor` |
| `ven.deactivate.body` | {count, plural, =0 {No open jobs.} one {# open job stays open and keeps its link.} other {# open jobs stay open and keep their links.}} No new jobs can be assigned. | Consequence | 110 | `count` plural |
| `ven.deactivate.done` | Vendor deactivated | Toast | 22 | none |
| `ven.deactivate.error` | Couldn't deactivate. | Error | 24 | none |
| `ven.error.duplicateVendor` | A vendor with this name already exists. | `DUPLICATE_VENDOR` | 45 | none |
| `ven.error.vendorInactive` | This vendor is inactive. | `VENDOR_INACTIVE` | 30 | none |
| `ven.error.duplicateOpenAssignment` | This action already has an open vendor job. | `DUPLICATE_OPEN_ASSIGNMENT` | 50 | none |
| `ven.error.cannotWithdrawWithVendor` | The device is with the vendor. Receive it back first. | `INVALID_TRANSITION` on withdraw | 60 | none |
| `ven.link.loading` | Loading… | Link page | 14 | none |
| `ven.link.title` | Repair job | `h1` (matches secure-links purpose title) | 14 | none |
| `ven.link.from` | Repair job from {org} | Brand line | 40 | `org` |
| `ven.link.serialLast` | Serial ends {last4} | Job line | 20 | `last4` |
| `ven.link.fault` | Fault: {fault} | Job line | 40 | `fault` |
| `ven.link.estimate` | Estimate {amount} | Job line | 24 | `amount` |
| `ven.link.status` | Status | Label | 10 | none |
| `ven.link.promised` | Promised date | Label | 16 | none |
| `ven.link.changeDate` | Change date | Secondary | 14 | none |
| `ven.link.dateReason` | Why is the date changing? | Reason choice | 30 | none |
| `ven.link.accept` | Accept job | Primary | 12 | none |
| `ven.link.decline` | Decline this job | Secondary | 18 | none |
| `ven.link.declineConfirm` | Decline this job? {org} will be told. | Confirm | 45 | `org` |
| `ven.link.uploadProof` | Upload proof | Primary | 14 | none |
| `ven.link.waitingHandover` | Waiting for {org} to record the hand-over. | Disabled reason | 50 | `org` |
| `ven.link.reportedWaiting` | Reported done. Waiting for {org} to check. | Status text | 50 | `org` |
| `ven.link.reopened` | Sent back for rework: {reason} | Status text | 50 | `reason` |
| `ven.link.footer` | {org} will check the device before closing the job. | Footer | 60 | `org` |
| `ven.link.language` | Language | Selector label | 10 | none |
| `ven.link.saved` | Saved | Toast | 10 | none |
| `ven.link.noConnection` | No connection. Try again when you're back online. | Offline | 55 | none |
| `ven.link.disabled.offline` | Needs a connection | `DisabledReason` | 25 | none |
| `ven.link.error.changed` | This job changed. Reload to see the latest. | `INVALID_TRANSITION` | 55 | none |
| `ven.link.error` | Something went wrong. Try again. | Error | 40 | none |
| `ven.proof.title` | Upload proof | Heading | 14 | none |
| `ven.proof.asReceived` | How it arrived | Checklist group (`vendor_pickup`) | 20 | none |
| `ven.proof.afterRepair` | After the repair | Checklist group (`vendor_completion`) | 22 | none |
| `ven.proof.choose` | Choose file | Secondary | 12 | none |
| `ven.proof.camera` | Use camera | Secondary | 12 | none |
| `ven.proof.progress` | Part {done} of {total} | Progress | 24 | `done`, `total` |
| `ven.proof.resume` | You can close this page. It resumes where it stopped. | Helper | 60 | none |
| `ven.proof.outcome` | What happened? | Choice label | 18 | none |
| `ven.proof.outcome.repaired` | Repaired | Choice | 12 | none |
| `ven.proof.outcome.notRepairable` | Could not repair | Choice | 18 | none |
| `ven.proof.bill` | Your bill amount (₹) | Number field | 26 | none |
| `ven.proof.cta` | Work done: send for checking | Primary | 32 | none |
| `ven.proof.sent` | Sent. {org} will check the device. | Done | 40 | `org` |
| `ven.proof.none` | No files yet. | Empty | 20 | none |
| `ven.proof.needFiles` | Add the after-repair files first. | `EVIDENCE_MISSING` | 40 | none |
| `ven.proof.disabled.files` | Wait until the files finish uploading. | `DisabledReason` | 45 | none |
| `ven.proof.waitingConnection` | Waiting for connection. It will resume. | Upload reason (matches EVD) | 45 | none |
| `ven.proof.error` | Couldn't send. Try again. | Error | 28 | none |

### 6.6 Accessibility checklist

For every screen below, the standard checklist of the template applies. Screen-specific items are listed after each group.

- [ ] **VEN-S01** Focus order: search, trade filter, Add vendor, rows. Keyboard: table rows are links. Names: row `aria-label` includes name and open jobs. Live region for result count. Targets ≥ 24px (44px primary). Tokens only, contrast passes. State not by colour alone (Active/Inactive have icon and text). Reduced motion respected. 200% text without clipping. n/a: scanning, signature.
- [ ] **VEN-S02** Focus order: header, actions, contact, devices, summary. Summary figures read with denominators ("7 of 9"). Verification label has text and icon. Note field label states "not shown to the vendor". Errors tied to fields.
- [ ] **VEN-S03** Focus order follows the form. Errors associated with fields (`aria-describedby`). The pending-email helper is announced politely. Trade multi-select is a labelled checkbox group.
- [ ] **VEN-S04** Vendor choice is a labelled radio group; focus order: vendors, job summary, primary. The URL dialog moves focus to the URL field, announces "Link ready" politely, and Copy has a text label. Disabled reason is readable text.
- [ ] **VEN-S05** Focus order: header and flags, primary step, custody, promise, cost, evidence, link panel, timeline. Flags have icon and text. Over-estimate marker has icon and text. Status changes announced politely. Evidence not shown as proof unless `stored`.
- [ ] **VEN-S06** Scan has a manual serial alternative (reason required). Result is announced by text (not colour). Signature has a typed-name alternative. `OfflineBanner` announced. Targets ≥ 48dp on mobile.
- [ ] **VEN-S07** Same as S06; accessory shortage is announced and marked by icon and text.
- [ ] **VEN-S08** Each check row has icon plus text "Done / Not met / Waiting" and is a list item; the disabled primary exposes its reason with `aria-describedby`. The cost difference is text, not just colour.
- [ ] **VEN-S09** Dialog traps focus, no default button, reason radios labelled, Esc cancels (web).
- [ ] **VEN-S10** `ApprovalBanner` announced politely; decision buttons labelled with the amount; proposer's disabled reason is text.
- [ ] **VEN-S11** Dialog focus on the first element, consequence text read first, list of open jobs is a real list.
- [ ] **VEN-S12** One `h1` per state, focus moved to the `h1` when the state changes, 44px targets, language selector is a labelled `select`, date field accepts typed entry, status with icon and text, polite live region, text scales to 200%, no horizontal scroll at 360px.
- [ ] **VEN-S13** File rows have progress with text ("Part 12 of 24") announced at most every 10 seconds, camera has a file alternative, errors tied to the file or field, the primary's disabled reason is text, the outcome choice is a radio group.

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| VEN-S01 | Table, all columns | Table, all columns | Table without City | List cards | n/a | `RecordList`, name and counts | `RecordList` |
| VEN-S02 | Two panes | Two panes | One pane | One pane | n/a | One column, sticky Edit | One column |
| VEN-S03 | Dialog 560px | Dialog 560px | Dialog | Full-screen sheet | n/a | Full-screen sheet | Bottom sheet |
| VEN-S04 | Two columns | Two columns | One column | One column | n/a | Full-screen sheet | Bottom sheet |
| VEN-S05 | Two panes | Two panes | One pane, timeline below | One pane | n/a | Single scroll, pinned primary | Single scroll |
| VEN-S06 | Dialog | Dialog | Full-screen | Full-screen | n/a | Full-screen | Full-screen |
| VEN-S07 | Dialog | Dialog | Full-screen | Full-screen | n/a | Full-screen | Full-screen |
| VEN-S08 | Single card, checks left, cost right | Same | Stacked | Stacked | n/a | Stacked, sticky primary | Stacked |
| VEN-S09 | Alert dialog | Alert dialog | Alert dialog | Sheet | n/a | Bottom sheet | Bottom sheet |
| VEN-S10 | Dialog | Dialog | Dialog | Sheet | n/a | Bottom sheet | Bottom sheet |
| VEN-S11 | Alert dialog | Alert dialog | Alert dialog | Sheet | n/a | Bottom sheet | Bottom sheet |
| VEN-S12 | n/a | n/a | n/a | n/a | One column; sticky primary at 360 | n/a | n/a |
| VEN-S13 | n/a | n/a | n/a | n/a | One column; file rows stack | n/a | n/a |

### 6.8 Offline and permission variants

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| VEN-S01 | Read from replica | Add vendor | full | full | hidden | hidden |
| VEN-S02 | Read from replica | Edit, Deactivate, Reactivate | full | full | hidden | hidden |
| VEN-S03 | No | Save | full | full | hidden | hidden |
| VEN-S04 | No | Assign and get link | full | full | hidden | hidden |
| VEN-S05 | Read from replica; hand-off and receipt work | Withdraw, Reissue, Revoke, Verify, Reopen | full | full | read-only (name, trade, status, promise; no costs or contacts) | read-only (same), plus Verify when assigned |
| VEN-S06 | Yes (queued) | none (web needs connection) | full | full | full (assigned) | full (assigned) |
| VEN-S07 | Yes (queued) | none (web needs connection) | full | full | full (assigned) | full (assigned) |
| VEN-S08 | No (read only) | Verify, Propose cost, Reopen | full | full | hidden | full (assigned; no cost fields) |
| VEN-S09 | No | Confirm | full | full | hidden | Reopen: full (assigned). Withdraw: hidden |
| VEN-S10 | No | Approve, Reject | full (not own proposal) | full (policy, not own proposal) | hidden | hidden |
| VEN-S11 | No | Deactivate | full | full | hidden | hidden |
| VEN-S12 | No (online only) | All; page shows `ven.link.noConnection` | n/a (vendor, not a user) | n/a | n/a | n/a |
| VEN-S13 | Upload resumes in the same browser (EVD-027); submit needs a connection | Work done | n/a | n/a | n/a | n/a |

### 6.9 Instrumentation (optional)

Funnel events, no personal data and no URL or token (LNK-033): `vendor_assigned`, `vendor_link_issued`, `vendor_link_otp_passed`, `vendor_accepted`, `vendor_promise_changed` (count only), `vendor_handed_off`, `vendor_reported_done`, `vendor_received_back`, `vendor_verified`, `vendor_reopened`. They support the activation question "how long from approved repair to verified repair" (PRD §8.1).

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| VET-001 | integration | **Given** the vendor schema **when** a vendor is created with a 501-character note, an unknown trade, a bad phone or no trade **then** `VALIDATION_FAILED` with field errors; **given** a valid vendor **then** only the typed fields of VEN-001 exist (schema snapshot: no other free-text column). | VEN-001, VEN-002 |
| VET-002 | integration | **Given** vendor "FixIt Services" **when** another is created as "fixit services" **then** `DUPLICATE_VENDOR`; **when** the contact is edited **then** the earlier values stay in the audit history. | VEN-002 |
| VET-003 | integration | **Given** a vendor with a verified email **when** the email is changed **then** the new one is pending, the old one stays active, and a code goes to the new address; **when** the code is verified **then** the vendor's outstanding link grants and codes are invalidated. | VEN-003 |
| VET-004 | integration | **Given** a vendor with one open assignment **when** `vendor.deactivate` runs **then** the assignment and its link stay unchanged; **when** `vendorAssignment.create` targets the vendor **then** `VENDOR_INACTIVE`; **when** `vendor.update` sets `active = true` **then** it works; no delete command exists. | VEN-004 |
| VET-005 | integration | **Given** 60 vendors **when** the list is queried with search, trade and active filters **then** paging, filtering and counts (open jobs, with-vendor) are computed on the server and inactive vendors are hidden by default. | VEN-005 |
| VET-006 | integration | **Given** a valid vendor link grant **when** it calls any staff endpoint or a command outside the five claim operations and uploads **then** it is denied (`LINK_INVALID` or `FORBIDDEN`); **given** the schema **then** no vendor account, session or role table exists. | VEN-006, VEN-050 |
| VET-007 | integration | **Given** REPAIR actions in `approved`, `assigned`, `executing` with route `vendor` **when** `vendorAssignment.create` runs **then** an `offered` assignment exists; **given** an in-house REPAIR, a `proposed` REPAIR, a `completed` REPAIR and a COLLECT **then** `ACTION_TARGET_INELIGIBLE`; in no case does action state, custody or asset state change. | VEN-007 |
| VET-008 | integration | **Given** the database **when** an assignment is inserted without `action_id`, with another organization's action or vendor, or for a non-REPAIR action **then** the insert fails; **when** two creates race for one action **then** one wins and the other gets `DUPLICATE_OPEN_ASSIGNMENT` naming it. | VEN-008 |
| VET-009 | integration | **Given** an inactive vendor, a vendor with no verified email, and a REPAIR with no estimate **when** `vendorAssignment.create` runs **then** `VENDOR_INACTIVE`, `CONTACT_UNVERIFIED`, `VALIDATION_FAILED`; **given** an action estimate **then** it prefills, and after create the estimate cannot be edited. | VEN-009 |
| VET-010 | integration | **Given** a new assignment **when** `link.issue` runs **then** purpose is `vendor_assignment`, scope is exactly that assignment, `requires_otp = false` is rejected, default expiry is 14 days; **when** issued again **then** the first link is `revoked` (`reissued`) and only one is `active`, even under two concurrent issues. | VEN-010 |
| VET-011 | unit | **Given** every (status, command) pair **when** applied against [Appendix B](#appendix-b-assignment-status-transitions) **then** listed ones succeed and every other gives `INVALID_TRANSITION`; **when** SQL updates `status` directly **then** the trigger rejects an unlisted change. | VEN-011 |
| VET-012 | integration | **Given** an `offered` assignment **when** `vendorAssignment.withdraw` runs with a reason **then** `withdrawn`; **given** `with_vendor` **then** `INVALID_TRANSITION` and nothing changes. | VEN-012 |
| VET-013 | integration | **Given** an active link **when** the assignment becomes `declined`, `withdrawn` or `verified` **then** the link is revoked (`resource_closed`) in the same transaction; **given** an `offered` assignment **when** its action is cancelled **then** the assignment becomes `withdrawn`. | VEN-013 |
| VET-014 | integration | **Given** an `executing` REPAIR, an `accepted` assignment and the unit at a stock location **when** `vendor.handoff` runs with the right serial, accessories and evidence **then** one movement stock → vendor exists, the unit is `repair`, the assignment `with_vendor` and `handed_to_vendor` is on the timeline; **given** the action is `assigned` (not started) **then** `INVALID_TRANSITION` (SA-040). | VEN-014 |
| VET-015 | integration | **Given** a hand-off **when** the serial is another unit's, the `vendor_pickup` checklist is not `stored`, or the assignment is `withdrawn` **then** `SERIAL_MISMATCH`, `EVIDENCE_MISSING`, `INVALID_TRANSITION` respectively and no movement is written. | VEN-015 |
| VET-016 | integration | **Given** a queued hand-off **when** it is replayed with the same `command_id` **then** exactly one movement; **given** two devices submit it with different ids **then** one movement and a `custody_fact_rejected` discrepancy; **given** the vendor declined meanwhile **then** the queued hand-off is rejected and a discrepancy is created (CMD-022). | VEN-014, VEN-016 |
| VET-017 | e2e-mobile | **Given** a technician offline (Maestro) **when** they hand off and later receive back a unit **then** each shows `queued`, then `synced` after reconnect, with one movement each and the offline banner shown. | VEN-016, VEN-054 |
| VET-018 | integration | **Given** custody at the vendor **when** `vendor.receiveBack` runs from `with_vendor` and from `reported_done` **then** a movement vendor → stock exists, the unit is `inspection`, staff evidence is stored and status is `received_back`; **given** `declined` **then** the same movement and state change but the status stays `declined`. | VEN-017 |
| VET-019 | integration | **Given** a receipt **when** another unit's serial is scanned **then** `SERIAL_MISMATCH` with the `wrong_unit_returned` option; **when** an issued charger is not returned **then** an `accessory_missing` discrepancy is recorded and the receipt still completes on confirm. | VEN-018 |
| VET-020 | integration | **Given** a unit just received back **when** `inspection.markReady` and `service.repair.complete` are tried **then** both are rejected, the action is not `verified`, no cost is accepted and the unit stays in `inspection`. | VEN-019 |
| VET-021 | integration | **Given** the vendor view model **when** compared with the allowed-fields schema **then** no customer, rental, recipient, address, other assignment, other vendor, staff name, note, grade, AI finding or full serial appears (schema snapshot). | VEN-020 |
| VET-022 | integration | **Given** an `offered` assignment **when** `vendor.accept` runs **then** `accepted` with `accepted_at`; a repeat returns the stored result; **given** `with_vendor` with empty `accepted_at` **then** only `accepted_at` is set. | VEN-021 |
| VET-023 | integration | **Given** a `with_vendor` assignment **when** the vendor declines with a reason **then** `declined`, the link is revoked, custody stays with the vendor, the flag "Device still with vendor" shows, the action stays `executing`; **when** staff receive it back **then** the flag clears; a new assignment can be handed off to another vendor only after custody is at the stock location. | VEN-022 |
| VET-024 | integration | **Given** an `accepted` assignment **when** a promise is set to a past date, to 91 days ahead, or changed without a reason **then** `VALIDATION_FAILED`; **when** valid **then** append-only records keep every date and reason. | VEN-023 |
| VET-025 | integration | **Given** three promise changes **when** staff view the job **then** "Date moved 3 times" shows; **given** four rapid changes from two tabs with different `command_id`s **then** all are appended in server order and the latest is current; no notice, block or rating results. | VEN-023, VEN-024 |
| VET-026 | integration | **Given** a `with_vendor` assignment **when** `vendor.reportDone` runs without a stored `vendor_completion` item **then** `EVIDENCE_MISSING`; with one **then** `reported_done`, the claim (outcome, bill) is stored and `vendor_reported` is on the timeline; from `accepted` (no custody yet) **then** `INVALID_TRANSITION`; a claimed cost above ₹10,00,000 gives `VALIDATION_FAILED`. | VEN-025 |
| VET-027 | integration | **Given** a vendor claim **when** state is inspected **then** custody, asset state, action state, accepted cost, approvals and ledger are unchanged; **when** `service.repair.complete` is submitted **then** `INVALID_TRANSITION` (SA-011, §5.1 #4). | VEN-026, VEN-038 |
| VET-028 | integration | **Given** a vendor accept **when** it commits **then** an audit entry with `link_ref` and actor type `link` exists, the timeline shows "Vendor (via link)", a `vendor_assignment.status_changed` outbox record exists, and no message is sent by this spec. | VEN-027, VEN-049 |
| VET-029 | integration | **Scenario #11, vendor-specific.** **Given** the vendor's link is forwarded **when** a third party opens it **then** before the code they see only the organization name, "Repair job" and the masked contact; the code goes only to the vendor's current verified email; **when** they hold a valid grant **then** they can do only accept, decline, promise, upload and report done for this one assignment, and every staff command with that token is denied; **when** the vendor's email changes **then** the grant stops working. | VEN-028, VEN-003 |
| VET-030 | e2e-web | **Scenario #11.** **Given** a forwarded link opened from another network **when** staff open the Links panel **then** they see "Last opened"; **when** they revoke it with `ConfirmDangerous` **then** the third party's next action shows the neutral invalid page and nothing is saved. | VEN-028, VEN-029 |
| VET-031 | integration | **Given** a vendor on the page with a half-filled report and an upload **when** the link is revoked or expires and the vendor submits **then** `LINK_INVALID`, no claim is stored, and a code or grant issued earlier is unusable. | VEN-029 |
| VET-032 | integration | **Given** a link expiring in 2 days **when** staff view the job **then** "Link expires {date}" and "Reissue link" show; **when** reissued **then** the old link is `revoked`, the new URL appears once, status and promise are unchanged, and uploads of the same assignment resume (per VEN-OQ-03); **given** no active link **then** "No active link" shows. | VEN-030 |
| VET-033 | integration | **Given** vendors with each of the seven locales **when** the page, link email and code email render **then** they use the vendor's locale; with an unsupported preference they fall back to the org default, then `en-IN`; **when** the catalog is checked **then** every `ven.link.*`, `ven.proof.*`, `ven.status.*`, `ven.reason.decline.*`, `ven.reason.promise.*` key exists in all seven locales; no AI or machine-translated string appears. | VEN-031 |
| VET-034 | integration | **Given** the link page DOM and the endpoint schemas **when** scanned **then** there is no `textarea`, text input without a typed meaning (choice, date, number, file), message box or free-text parameter. | VEN-032 |
| VET-035 | integration | **Given** a `received_back` assignment with a claim, a passing inspection after receipt and stored evidence **when** `vendorAssignment.verify` runs **then** the action is `verified`, the assignment `verified`, repair spend is recorded on the unit, the link is revoked, `verified` is on the timeline and the unit is still `inspection`. | VEN-033, VEN-041 |
| VET-036 | integration | **Given** a verify attempt **when** there is no claim, no stored evidence, no inspection after receipt, an `undecided` finding, a wrong status, or a stale version **then** `EVIDENCE_MISSING` (listing items), `INVALID_TRANSITION` (listing blockers) or `STALE_STATE`, and nothing changes. | VEN-034 |
| VET-037 | integration | **Scenario #7.** **Given** a vendor reported done and the unit was received back **when** `inspection.record` stores a failed result **then** `verification_failed` is appended, the action stays `executing`, the unit stays in `inspection` and out of the rentable pool, the assignment shows "Check failed: decide", and `vendorAssignment.verify` as `repaired` is rejected; **when** a later inspection passes **then** verify works. | VEN-035, VEN-038 |
| VET-038 | integration | **Scenario #7.** **Given** a failed check **when** `vendorAssignment.reopen` runs with `inspection_failed` **then** status `reopened`, `round` 2, the earlier claim marked superseded, the action still `executing`, the vendor sees "Sent back for rework" and the same link works; **given** the device is still with the vendor (reopen from `reported_done`) **then** the vendor can report done again without a new hand-off; **given** custody at stock **then** `vendor.handoff` starts round 2. | VEN-036 |
| VET-039 | integration | **Given** the vendor's after-video shows a different device and the AI (mocked) raises `wrong_device` **when** the finding is `undecided` or `confirmed` **then** verify is blocked with the blocker listed and "Wrong device in the proof" is suggested for reopen; **when** a human dismisses it **then** verify proceeds; **given** only an AI result **then** nothing is verified or reopened automatically; **then** the vendor's view model has no finding. | VEN-037 |
| VET-040 | integration | **Given** a vendor who claims `not_repairable` **when** staff verify with outcome `not_repairable` **then** no passing inspection is needed, the assignment's `verified_outcome` is stored for `service.repair.complete`; **given** staff choose `repaired` against a `not_repairable` claim **then** the inspection rule applies. | VEN-033 |
| VET-041 | integration | **Given** estimate ₹3,500 **when** accepted cost is ₹3,500 **then** no approval needed; **when** ₹4,200 with the point off, or on with threshold ₹1,000 **then** none needed; **when** ₹4,200 with the point on and threshold 0 **then** `APPROVAL_REQUIRED` until an approval for exactly ₹4,200 exists; **given** a ₹0 estimate **then** any cost exceeds it. | VEN-039 |
| VET-042 | integration | **Given** a cost proposal by Ravi **when** Ravi approves **then** `FORBIDDEN` (`separation_of_duties`); **when** Priya approves **then** the approval is stored with the policy version; **when** the accepted amount changes **then** the approval is void and verify asks again; a rejection keeps verify blocked. **Amended 2026-10-29, Wave 7 (D-1, H-31):** with Priya able to approve, Ravi's `FORBIDDEN` carries no `solo_eligible`; the solo-owner exception is VET-064. | VEN-040 |
| VET-043 | integration | **Given** a verified job with cost **when** ledger tables are read **then** no entry was created; the repair-spend selector for the unit returns the accepted amount; the vendor's claimed cost is stored only as a claim. | VEN-041 |
| VET-044 | integration | **Given** estimate and costs **when** a warehouse or technician reads the job **then** the cost fields are hidden (not zero) and the vendor contact fields are absent from their replica scope; owner and operations see them. | VEN-042 |
| VET-045 | integration | **Given** a job with a first promise, two changes, a report, a receipt and a verify **when** the record is read **then** first promised, every later promise with reason and time, claimed time, received time and verified time are all present and ordered. | VEN-043 |
| VET-046 | integration | **Given** a promise of 30 Oct (Asia/Kolkata) **when** read at 23:59 IST on 30 Oct **then** not overdue and at 00:00 IST on 31 Oct **then** overdue; **when** the org timezone changes **then** the label is re-evaluated and stored dates are unchanged; **given** a vendor who never returns the device **then** custody stays with the vendor, the unit stays out of availability and the schema stores no overdue column. | VEN-044 |
| VET-047 | integration | **Given** verified jobs over 14 months **when** the summary is read **then** only the last 12 months count, each figure carries its denominator, and fewer than 3 jobs shows "Not enough jobs yet". | VEN-045 |
| VET-048 | integration | **Given** the states of VEN-046 **when** Home selectors run for an operations user and a technician **then** the rows match the data, are limited to read scope and cost approvals appear only for users who may approve. **Amended 2026-12-01, integration:** given one owner and one technician and a cost over estimate proposed by the owner, the owner's selector returns it with `solo_eligible = true`; with a second owner it is not returned to the proposer and is returned to the other owner with `solo_eligible = false`. | VEN-046 |
| VET-049 | integration | **Given** each staff command **when** called by a role without the key, by a revoked permission mid-session, or by a warehouse user for an action not assigned to them **then** `FORBIDDEN` is returned before any other check and an audit entry records it. | VEN-047 |
| VET-050 | integration | **Given** org A and org B **when** org A requests org B's vendor or assignment id, or links an assignment to org B's vendor, or opens an org B link with org A context **then** `NOT_FOUND` and no data or name leaks. | VEN-048 |
| VET-051 | integration | **Given** a sequence of changes **when** the audit table is read **then** each change, transition, movement, claim, decision, link issue and denial appears; `UPDATE` and `DELETE` are rejected; no token, code or grant is stored. | VEN-049 |
| VET-052 | integration | **Given** the API route inventory **when** scanned **then** there is no vendor login, vendor job list or search, rating, chat, thread, purchase order, payable or reminder route. | VEN-050 |
| VET-053 | e2e-web | **Given** an approved vendor REPAIR **when** the assign page opens **then** only active vendors are listed, those matching the asset's trade first, each with only name, trades, city and factual summary; the preview shows estimate, expiry and "code required"; there is one primary action. | VEN-051 |
| VET-054 | e2e-web | **Given** a successful assign **when** the link dialog shows **then** the URL appears once with Copy and Email it and the cannot-be-shown-again warning; the email arrives in the vendor's locale; reloading cannot show the URL again. | VEN-052 |
| VET-055 | e2e-web | **Given** each status and each role **when** the job detail opens **then** the single primary step matches the table in VEN-S05 (table-driven), and a blocked or someone-else's step shows `DisabledReason`. | VEN-053 |
| VET-056 | e2e-web | **Given** the web admin offline **when** the job detail opens **then** assign, withdraw, verify, reopen, cost, deactivate and reissue are disabled with `common.offline.needsConnection`; **given** the vendor page offline **then** "No connection" shows, actions are disabled and nothing is queued. | VEN-054 |
| VET-057 | a11y | **Given** the verify screen with mixed results **when** axe and a manual pass run **then** each check row has icon and text, the disabled primary names every unmet row, and the cost difference is text. | VEN-055 |
| VET-058 | a11y | **Given** the vendor page at 360 px and 200% text, in each of its states **when** axe runs and focus is tested **then** there is one `h1`, focus moves to it on state change, targets are ≥ 44px, no horizontal scroll, status has icon and text, and the upload resumes after reload in the same browser. | VEN-056 |
| VET-059 | e2e-web | **Given** withdraw, deactivate, reopen and the vendor's decline **when** triggered **then** `ConfirmDangerous` shows the consequence text and the confirm button stays disabled until a reason is chosen. | VEN-057 |
| VET-060 | visual | **Given** the `StateBadge` for all nine statuses and the four flags **when** snapshots run (web and mobile, light and dark) **then** each has icon, text and token colours, and the states matrix of §6.4 renders for every screen. | VEN-053, VEN-055, VEN-056 |
| VET-061 | e2e-web | **Given** the full happy path **when** run end to end **then** assign → link → code → accept → promise → hand-off → upload → report done → receive back → inspect (pass) → verify → complete → `inspection.markReady` all succeed in order, and the unit becomes `available` only at the last step. | VEN-007, VEN-010, VEN-014, VEN-017, VEN-021, VEN-025, VEN-033 |
| VET-062 | integration | **Given** a COLLECT, a DELIVER and an in-house REPAIR **when** `vendor.handoff` is submitted against them **then** `INVALID_TRANSITION`; **given** `vendor.receiveBack` for a unit whose custodian is a recipient **then** `INVALID_TRANSITION`. | VEN-014, VEN-017 |
| VET-063 | integration | **Given** the API route inventory with rental-messaging not built (IP gate not passed) **when** scanned **then** VET-052 holds with no exception. **Given** rental-messaging built **when** scanned **then** the only vendor-facing message route is the `conversation` link of rental-messaging, bound to the one assigned subject; the vendor routes of this spec still hold no chat, thread or message field. | VEN-059, VEN-050 |
| VET-064 | integration | **Given** an org with one owner and one warehouse user and a vendor cost proposed by the owner **when** the owner approves without `soloApproval` **then** `FORBIDDEN` with `separation_of_duties` and `solo_eligible: true`; **with** a valid reason and `confirmed` **then** the approval is stored with the policy version and flagged `self_approved`; **when** the owner tries `.reject` on their own proposal **then** `FORBIDDEN`. **Given** a second active owner **then** `FORBIDDEN` without `solo_eligible`. (Wave 7; D-1, H-31) | VEN-040 |
## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| VEN-OQ-01 | Does one `vendor_assignment` link also carry the upload operations (so the vendor needs only one link), or does the page use a second `vendor_upload` link? | One link: add `vendor.evidence.*` to the `vendor_assignment` purpose (secure-links Appendix A). `vendor_upload` is kept for proof-only requests that this spec does not issue. | Open (secure-links, evidence-video-ai) |
| VEN-OQ-02 | The vocabulary says `out` includes "with a vendor". Should a vendor-held unit be `out` or `repair`? | `repair` with custodian type `vendor`, because REPAIR cannot start on an `out` unit and asset-catalog has no `repair → out` (§5.z). | Decided 2026-10-28 (H-26): a vendor-held unit is `repair` with custodian `vendor`; `out` means with a customer, recipient or delivering staff only. |
| VEN-OQ-03 | May a reissued link resume or complete an upload started under the revoked link of the same assignment? | Yes: the upload belongs to the assignment and action, not the link row. | Open (evidence-video-ai) |
| VEN-OQ-04 | Should the vendor see our estimate before they accept (the prototype does)? | Show it after the code step only. It anchors their quote, but hiding it would block a clear "cost over estimate" rule. | Open |
| VEN-OQ-05 | May an assignment be created for a vendor with no verified email (job agreed by phone, staff records hand-offs only)? | No in P0: the OTP step-up needs a verified contact (LNK-007). Staff can still verify the email first. | Open |
| VEN-OQ-06 | Do we record parts and labour separately in the accepted cost (SRV-04)? | Total only in P0; the split is a P1 field. | Open (service-and-replacement) |
| VEN-OQ-07 | Costs are visible by `vendor.read` (owner, operations). Should they also need `finance.read`, which operations holds only at rental level? | `vendor.read`: repair spend is not rental-level money (VEN-042). | Open (workspace-and-team) |
| VEN-OQ-08 | Are the promise horizon (90 days) and the "date moved" flag at 3 changes right? | Yes; both are constants in code, not settings. | Open |
| VEN-OQ-09 | May the person who handed off or received a device also verify it? | Yes; the independent check is the inspection (a different INSPECT action), not a person. | Open |
| VEN-OQ-10 | Should `vendorAssignment.verify` also complete the action in one step? | No; keep verify and `service.repair.complete` separate as in SA §5 so the audit shows both decisions. | Open (smart-actions, service-and-replacement) |
| VEN-OQ-11 | Should vendor trades be tied to asset categories instead of a fixed list? | Fixed list of eight in P0; the assign sheet matches by a code-defined category-to-trade map. | Open (asset-catalog) |
| VEN-OQ-12 | Is a ₹10,00,000 cap on the vendor's claimed bill right? | Yes, as a sanity check against typing errors, not a policy. | Open |

## 9. Traceability

All 59 requirements (VEN-001…059) are proven by at least one test (VET-001…064; VEN-059 by VET-063; the Wave 7 amended VEN-040 by VET-042 and VET-064), except VEN-058, which is *verified by review* (it describes a P1 reuse and creates no P0 behaviour; a reviewer checks that no courier assignment path exists). Every test proves at least one requirement. Every screen (VEN-S01…S13) appears in §6.3, §6.4, §6.6, §6.7 and §6.8. Scenario #7 is proven by VET-037 and VET-038 (state-machine part also by SAT-057) and scenario #11, the vendor-specific part, by VET-029, VET-030 and VET-031; the generic mechanism is proven in secure-links (LNT-015, LNT-016, LNT-017, LNT-021). §5.1 #4 is proven by VET-020, VET-027 and VET-037.

## Appendix A. Permission defaults

`yes` allowed · `no` denied · `scoped: <rule>` allowed under the rule, checked in `can()`. New keys are merged into the workspace-and-team matrix by the integrator (§5.x).

| Permission | owner | operations | warehouse | technician | Notes |
|---|---|---|---|---|---|
| `vendor.read` | yes | yes | no | no | Existing (A.1). Includes contacts, notes, estimates and costs |
| `vendor.manage` | yes | yes | no | no | `vendor.create`, `.update`, `.deactivate` |
| `vendorAssignment.manage` | yes | yes | no | no | `create`, `withdraw`, `cost.propose` |
| `vendorAssignment.verify` | yes | yes | no | scoped: REPAIR assigned to them | `verify`, `reopen` |
| `vendorAssignment.cost.approve` | yes | scoped: approval policy, not proposer, or solo-owner exception (WSP-053; D-1, H-31) | no | no | `cost.approve`, `cost.reject` (WSP-024) |
| `vendor.handoff` | yes | yes | scoped: REPAIR assigned to them | scoped: REPAIR assigned to them | Offline-capable |
| `vendor.receiveBack` | yes | yes | scoped: REPAIR assigned to them | scoped: REPAIR assigned to them | Offline-capable |
| `link.issue` / `link.revoke` | yes | yes | no | no | secure-links; used for send, reissue, revoke |

## Appendix B. Assignment status transitions

`custody` means the unit's custodian. A transition not listed is rejected with `INVALID_TRANSITION` (VEN-011). Terminal: `declined` (once custody is back), `withdrawn`, `verified`. "Open" means not `declined`, `withdrawn` or `verified` (VEN-008).

| From | Command | To | Guard |
|---|---|---|---|
| (none) | `vendorAssignment.create` | `offered` | VEN-007, VEN-009 |
| `offered` | `vendor.accept` | `accepted` | none |
| `offered`, `accepted`, `reopened` | `vendor.handoff` | `with_vendor` | Action `executing`; custody is a stock location; serial matches; evidence stored |
| `offered`, `accepted`, `with_vendor`, `reopened` | `vendor.decline` | `declined` | Reason code; link revoked |
| `offered`, `accepted`, `reopened`, `received_back` | `vendorAssignment.withdraw` | `withdrawn` | Custody at a stock location |
| `with_vendor`, `reopened` | `vendor.reportDone` | `reported_done` | Custody at this vendor; stored completion evidence |
| `with_vendor`, `reported_done` | `vendor.receiveBack` | `received_back` | Action `executing`; custody at this vendor |
| `declined`, `reopened` | `vendor.receiveBack` | same status | Custody at this vendor; movement and unit state change only |
| `received_back` | `vendorAssignment.verify` | `verified` | VEN-033 |
| `reported_done`, `received_back` | `vendorAssignment.reopen` | `reopened` | Reason code; `round` + 1 |
| `offered`, `accepted`, `with_vendor`, `reopened` | `vendor.updatePromise` | same status | Date rules (VEN-023) |
| any non-terminal | action cancelled (system) | `withdrawn` | Only before hand-off (VEN-013) |

## Appendix C. Typed value lists

| Field | Values | Cap or rule |
|---|---|---|
| `vendor.trade` | `laptop_repair`, `mobile_tablet`, `display_panel`, `printer_peripheral`, `camera_av`, `network_server`, `general_electronics`, `courier` | ≥ 1 per vendor |
| `vendor.decline_reason` | `cannot_repair`, `no_capacity`, `cost_too_high`, `wrong_trade`, `other` | Required on decline |
| `vendor.promise_reason` | `parts_delay`, `workload`, `diagnosis_changed`, `other` | Required from the second promise |
| `vendor.reopen_reason` | `inspection_failed`, `wrong_device`, `evidence_insufficient`, `work_incomplete`, `cost_dispute` | Required on reopen |
| `vendor.withdraw_reason` | `chose_other_vendor`, `no_longer_needed`, `vendor_unreachable`, `entered_by_mistake` | Required on withdraw |
| `vendor.cost_reason` | `parts_extra`, `labor_extra`, `diagnosis_changed`, `other` | Required on cost proposal |
| Promise date | Organization calendar date, today to today + 90 days | Not a timestamp |
| Estimate, claimed and accepted cost | Integer paise, 0 to 10,00,00,000 | INR only |
| Link | Purpose `vendor_assignment`, default expiry 14 days (max 30), `requires_otp` true, unlimited uses | secure-links Appendix A |
