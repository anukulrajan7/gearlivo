# Rental golden path: rent → handover → return — spec

- **Status:** Draft
- **Date:** 2026-10-27
- **PRD drivers:**
  - Rental: RNT-01..05, RNT-07, RNT-08, RNT-09
  - Assets: AST-04, AST-05, AST-06, AST-08
  - Handover: HND-01..06
  - Actions: ACT-01..05
  - Finance: FIN-01, FIN-03
  - Customers and comms: CUS-02, CUS-04, COM-01
  - Rules: §3.2 steps 1–4, 8, 9; §5.1 #1, #2, #3, #5, #6, #8, #9
  - Scenarios (§5.2): two staff reserve same device; wrong serial; laptop returned without charger; deposit refund repeated
- **Research:** `docs/research/rental-golden-path.md` (to write at gate 1). Non-overlap verdict: **CLEAR**. DELIVER/COLLECT/RETURN/INSPECT are typed actions tied to assets and rentals (guardrails §2.2).
- **ADRs:** [0001 reservation concurrency](../../architecture/adr/0001-reservation-concurrency.md) (**must be Accepted before approval**), [0002 Postgres](../../architecture/adr/0002-database-postgresql-self-hosted.md), [0006 identity/links](../../architecture/adr/0006-identity-authorization-tenancy.md), [0010 outbox/notices](../../architecture/adr/0010-jobs-outbox-email.md)
- **Depends on specs:** [Commands & sync](../commands-and-sync/spec.md); [Evidence](../evidence-video-ai/spec.md) for photo/video capture
- **Platforms:**
  - Web admin: draft, reserve, deposits, due list.
  - Mobile: scan, handover, return, inspection.
  - Link page: recipient acknowledgement.

## 1. Job to be done

A company rents 20 laptops for new joiners. The operator needs to:
- pick 20 real, ready laptops without double-booking them
- send them out with chargers, with proof of condition, and have each employee confirm receipt
- see what's due back
- take laptops back (sometimes one at a time, sometimes without the charger)
- keep each one out of stock until it's checked
- settle the deposit correctly

Today this is done in spreadsheets, calls and photos in a phone gallery.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Draft rental, price preview, reserve (all-or-nothing) | Recurring billing, proration → later finance spec (RNT-10, FIN-06) |
| DELIVER action: outbound scan, accessories, condition evidence, recipient acknowledgement | **Swap/replace**, REPAIR, vendor jobs → next spec "Service & replacement" |
| Custody movement events and current custody | EXTEND / amend dates → next spec "Extensions" (RNT-06; §5.2 extension conflict) |
| Due and overdue list with COLLECT shortcut | Invoices/PDF bills → finance spec (FIN-04) |
| COLLECT/RETURN: inbound scan, accessory reconciliation, partial return | Home dashboard counts → "Home" spec (RPT-01) |
| Inspection quarantine, readiness, mark ready | AI condition comparison → [Evidence spec](../evidence-video-ai/spec.md) |
| Deposit held / released / adjusted (ledger events) with approval | Payment gateway → P1 (FIN-07) |
| Cancel before dispatch | |
| Transactional notices for reserve, acknowledgement, return (system email) | |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) | Cannot |
|---|---|---|
| `owner` | All below + `deposit.adjust.approve` | Approve their own proposal (separation of duties) |
| `operations` | `rental.createDraft`, `rental.reserve`, `rental.cancel`, `action.propose`, `action.assign`, `deposit.record`, `deposit.release`, `deposit.adjust.propose`, `link.issue`, `link.revoke`, `inspection.markReady`, `accessory.waiveAtDispatch` | Approve deposit adjustments; see full ledger |
| `warehouse` | `handover.scanOut`, `handover.recordCondition`, `handover.complete`, `return.scanIn`, `return.recordAccessories`, `action.start`, `evidence.capture` | Reserve, any money, mark ready |
| `technician` | `inspection.record`; `inspection.markReady` **only for assets on INSPECT actions assigned to them** | Rentals, money, handover |
| Recipient (via link) | `handover.acknowledge` for exactly one handover | Anything else; any other record |

Server-side checks: every command row in §5 is checked by `can()` (CMD-008).

## 4. Requirements (EARS)

### 4.1 Draft and pricing

| ID | Requirement | Type | PRD |
|---|---|---|---|
| GP-001 | When an operator creates a draft rental with a customer, recipients, start/end dates (org timezone), a rate basis (daily/weekly/monthly) and lines (specific asset units), the system shall show a price preview with per-line rationale (rate × billable periods) and the expected deposit, using the price policy effective on the start date. | event | RNT-01, RNT-03, RNT-04 |
| GP-002 | The system shall store and compute all amounts as integer paise. | ubiquitous | FIN-01, §5.1 #8 |
| GP-003 | While a rental is in `draft`, the system shall not hold any inventory for it. | state | RNT-02 |

### 4.2 Reserve

| ID | Requirement | Type | PRD |
|---|---|---|---|
| GP-004 | When `rental.reserve` is submitted, the system shall create one reservation per line in a single transaction, and move the rental to `reserved` only if **all** lines reserve. | event | RNT-02, RNT-07 |
| GP-005 | If any line overlaps an existing `held`/`active` reservation of the same unit, then the system shall reject the whole command with `409 RESERVATION_CONFLICT`. The response lists the conflicting lines and up to 5 alternative eligible units of the same model for the same dates. | unwanted | §5.1 #1, §5.2 |
| GP-006 | The system shall treat a unit as eligible for a date window only if its state is not `retired`, `lost` or `repair`, its readiness check has passed, and it has no overlapping reservation. | ubiquitous | AST-08, §5.1 #2 |
| GP-007 | If `rental.cancel` is submitted while the rental is `draft` or `reserved`, then the system shall cancel it and release all its reservations. If any line has been dispatched, then the system shall reject the cancel with `INVALID_TRANSITION`. | unwanted | RNT-07 |

### 4.3 Rental status

| ID | Requirement | Type | PRD |
|---|---|---|---|
| GP-008 | The system shall derive rental status only from line milestones: `reserved` → `active` (first line dispatched) → `partially_returned` (at least one line returned and at least one still out) → `completed` (all lines returned). `cancelled` is reachable only per GP-007. | ubiquitous | RNT-07, §5.1 #6 |

### 4.4 Delivery and handover

| ID | Requirement | Type | PRD |
|---|---|---|---|
| GP-009 | When an operator proposes a DELIVER action for one or more reserved lines with an assignee and due time, the system shall create it as `approved` (the reservation is its authorization), then `assigned`. | event | ACT-01, ACT-02, ACT-03 |
| GP-010 | When `handover.scanOut` records a serial, the SDK shall validate it immediately against the local replica, and the server shall re-validate it. If the serial is not the reserved unit of a line on that action, then the command shall be rejected with `SERIAL_MISMATCH`. | event | HND-01, §5.2 wrong serial |
| GP-011 | Where the label cannot be scanned, the system shall allow manual serial selection with the reason "label unreadable", recorded on the movement. | optional | AST-04 |
| GP-012 | When outbound items are recorded, the system shall compare them with the model's required accessories. If a required accessory is not issued, then the system shall require `accessory.waiveAtDispatch` with a reason before completion. | event | AST-05, HND-01 |
| GP-013 | If `handover.complete` is submitted without the condition checklist and the org's mandated evidence (photos/video count per policy), then the system shall reject it with `EVIDENCE_MISSING`. | unwanted | HND-02 |
| GP-014 | While a queued command references local evidence not yet uploaded, the SDK shall upload that evidence before uploading the command. | state | HND-02, §9.2 |
| GP-015 | When `handover.complete` succeeds, the system shall record a custody movement from the warehouse to the delivering staff member, and set the asset state to `out`. | event | AST-06, §5.1 #3 |
| GP-016 | When the recipient acknowledges (on-device signature with typed name, or a secure link per org setting), the system shall record a custody movement from the delivering staff member to the recipient, including signer name, method and server timestamp. | event | HND-03, CUS-02 |
| GP-017 | The system shall issue acknowledgement links as single-use capability tokens scoped to one handover, expiring after OQ-01, revocable, and showing only that handover's device, accessories and terms version. | ubiquitous | CUS-04, §5.1 #10, RNT-09 |
| GP-018 | If an acknowledgement link is expired, revoked or already used, then the link page shall show "This link is no longer valid" and expose no rental data. | unwanted | §5.1 #10, §5.2 link forwarded |

### 4.5 Custody

| ID | Requirement | Type | PRD |
|---|---|---|---|
| GP-019 | The system shall record every custody change as an insert-only movement event (asset, from, to, actor, method, server time, client time, evidence refs), and update the current-custody projection in the same transaction. | ubiquitous | AST-06, §5.1 #3 |

### 4.6 Due list and return

| ID | Requirement | Type | PRD |
|---|---|---|---|
| GP-020 | The system shall list lines due within 7 days and overdue lines (end date before today in org timezone, not returned). Each row offers "Create COLLECT". | ubiquitous | RNT-08, CFG-01 |
| GP-021 | When an operator proposes a COLLECT or RETURN action for any subset of a rental's active lines, the system shall create it as `approved` and `assigned`, leaving other lines unchanged. | event | RNT-05, ACT-01 |
| GP-022 | When `return.scanIn` records a serial that is an active line of that action's rental, the system shall record the return time and a custody movement back to the warehouse, and set the asset state to `inspection`. Otherwise it shall reject with `SERIAL_MISMATCH`. | event | HND-04, HND-06 |
| GP-023 | When received accessories are recorded, the system shall compare them with the items issued at dispatch, and create an **accessory discrepancy** on the line for each missing item. It shall make no automatic charge or deposit change. | event | HND-04, §5.2 missing charger |
| GP-024 | When a line is returned, the system shall mark only that line `returned`, and shall not release the deposit allocated to any unreturned line. | event | RNT-05, §5.1 #6 |

### 4.7 Inspection and readiness

| ID | Requirement | Type | PRD |
|---|---|---|---|
| GP-025 | While an asset is in `inspection`, the system shall exclude it from availability and reservation. | state | HND-06, §5.1 #2 |
| GP-026 | When `inspection.record` is submitted, the system shall store checklist results, condition grade, evidence refs and any damage findings as findings awaiting a human decision. | event | HND-05, AST-07 |
| GP-027 | When `inspection.markReady` is submitted, the system shall set the asset to `available` only if the latest inspection passed and the asset has no open discrepancy or undecided finding. Otherwise it shall reject with `INVALID_TRANSITION` and list the blockers. | event | HND-06, §5.1 #2 |
| GP-028 | If an inspection fails, then the system shall keep the asset unavailable in `inspection` until a repair path is chosen (Service & replacement spec). | unwanted | SRV-03 |

### 4.8 Deposit

| ID | Requirement | Type | PRD |
|---|---|---|---|
| GP-029 | When `deposit.record` is submitted, the system shall insert a `deposit_held` ledger entry (amount, payment reference, per-line allocation). | event | RNT-04, FIN-03 |
| GP-030 | When `deposit.release` is submitted for a line, the system shall insert a `deposit_released` entry only if that line is returned, it has no open discrepancy or undecided finding, and the release amount ≤ the line's held amount minus released and adjusted amounts. | event | FIN-03, §5.1 #6 |
| GP-031 | When `deposit.adjust.propose` is submitted with an amount, reason and linked discrepancy or finding, the system shall create a pending adjustment. A user with `deposit.adjust.approve` **other than the proposer** may approve it; approval inserts a `deposit_adjusted` entry. | event | ACT-04, FIN-03, HND-05 |
| GP-032 | If deposit commands for the same rental run concurrently, then the system shall serialize them so that released + adjusted never exceeds held. | unwanted | §5.2 refund repeated, §5.1 #7 |
| GP-033 | The system shall never update or delete a ledger entry. Corrections are reversal entries with a reason. | ubiquitous | §5.1 #9 |

### 4.9 Notices

| ID | Requirement | Type | PRD |
|---|---|---|---|
| GP-034 | When a rental is reserved, a handover is acknowledged, or a line is returned, the system shall enqueue (via outbox) a transactional system email to the customer's verified billing contact, stating only verified facts. | event | COM-01, CUS-03 |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md).

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `rental.createDraft` | online | `rental.createDraft` | Draft + preview | `VALIDATION_FAILED` | GP-001..003 |
| `rental.reserve` | online | `rental.reserve` | Reservations held, rental `reserved` | `RESERVATION_CONFLICT`, `INVALID_TRANSITION` | GP-004..006 |
| `rental.cancel` | online | `rental.cancel` | Rental `cancelled`, reservations released | `INVALID_TRANSITION` | GP-007 |
| `action.propose` (DELIVER/COLLECT/RETURN) | online | `action.propose` | Action `approved` | `INVALID_TRANSITION` | GP-009, GP-021 |
| `action.assign` | online | `action.assign` | Action `assigned` | `FORBIDDEN` | GP-009, GP-021 |
| `action.start` | offline | `action.start` | Action `executing` | `INVALID_TRANSITION` | GP-009 |
| `handover.scanOut` | offline | `handover.scanOut` | Line item scanned | `SERIAL_MISMATCH` | GP-010, GP-011 |
| `handover.recordCondition` | offline | `handover.recordCondition` | Checklist + evidence refs | `VALIDATION_FAILED` | GP-013 |
| `handover.complete` | offline | `handover.complete` | Custody → delivering staff, asset `out` | `EVIDENCE_MISSING`, `STALE_STATE` | GP-012..015 |
| `handover.acknowledge` | link API (online) | link token scope | Custody → recipient | `LINK_INVALID` | GP-016..018 |
| `link.issue` / `link.revoke` | online | `link.issue` / `link.revoke` | Token created / revoked | `FORBIDDEN` | GP-017, GP-018 |
| `return.scanIn` | offline | `return.scanIn` | Custody → warehouse, asset `inspection` | `SERIAL_MISMATCH`, `INVALID_TRANSITION` | GP-022, GP-024 |
| `return.recordAccessories` | offline | `return.recordAccessories` | Discrepancies created | `VALIDATION_FAILED` | GP-023 |
| `inspection.record` | offline | `inspection.record` | Inspection + findings | `VALIDATION_FAILED` | GP-026 |
| `inspection.markReady` | online | `inspection.markReady` | Asset `available` | `INVALID_TRANSITION` | GP-027 |
| `deposit.record` | online | `deposit.record` | `deposit_held` entry | `VALIDATION_FAILED` | GP-029 |
| `deposit.release` | online | `deposit.release` | `deposit_released` entry | `INVALID_TRANSITION`, `VALIDATION_FAILED` | GP-030, GP-032 |
| `deposit.adjust.propose` / `.approve` | online | `deposit.adjust.propose` / `.approve` | Pending → `deposit_adjusted` | `APPROVAL_REQUIRED`, `FORBIDDEN` | GP-031, GP-032 |

New codes registered in the Commands & sync registry: `SERIAL_MISMATCH`, `EVIDENCE_MISSING`, `APPROVAL_REQUIRED`, `LINK_INVALID`.

## 6. Screens and states

- **Web: new rental:**
  - customer → recipients → dates → pick units (only eligible units are selectable; ineligible ones show the reason) → preview → "Reserve"
  - while waiting: "Reserving…"
  - on conflict: an inline list of conflicting lines plus alternatives
- **Web: rental detail:** status, lines with custody and state, next valid actions (Create DELIVER / COLLECT), deposit summary, history timeline (events only, no comments).
- **Web: due and overdue list:** sorted by due date. Each row has "Create COLLECT". An empty state is shown when nothing is due.
- **Mobile: my actions:** the assigned DELIVER/COLLECT/RETURN/INSPECT actions for today.
- **Mobile: handover:**
  - scan each unit, with green confirmation or a `SERIAL_MISMATCH` message with "Re-scan"
  - accessory checklist
  - condition checklist + capture (Evidence spec)
  - acknowledgement: sign on device, or send link
  - status chip: `Queued` / `Synced`
- **Mobile: return:** scan in → accessories received (missing items shown as discrepancies) → "Moved to inspection".
- **Mobile: inspection:** checklist, grade, findings (AI flags in a separate "AI suggestions" panel, Evidence spec) → "Mark ready" (online; disabled with blockers listed).
- **Link page (recipient):** device, serial, accessories, terms version → "I received this" → confirmation. Invalid link → a neutral message showing no data.
- **Deposit (web):** held, released and adjusted per line. An adjustment shows "Waiting for approval by another user".

## 7. Acceptance tests

| ID | Given / When / Then | Proves |
|---|---|---|
| GPT-001 | **Given** a monthly policy of ₹1,500/unit effective from 1 Nov **when** a 2-line draft runs 1 Nov–31 Dec **then** the preview shows ₹3,000 per line (₹1,500 × 2 months) with that rationale, and the expected deposit. | GP-001, GP-002 |
| GPT-002 | **Given** a draft containing unit U **when** another rental reserves U for overlapping dates **then** that reservation succeeds (drafts hold nothing). | GP-003 |
| GPT-003 | **Given** a 3-line draft whose line 2 overlaps an existing reservation **when** it is reserved **then** `409 RESERVATION_CONFLICT` names line 2, lists ≤5 alternatives, and **no** reservation exists for lines 1 or 3. | GP-004, GP-005 |
| GPT-004 | **Given** two operators **when** they reserve the same unit for overlapping dates concurrently **then** exactly one succeeds and the other gets `RESERVATION_CONFLICT`. | GP-005, §5.2 |
| GPT-005 | **Given** units in `inspection`, `repair`, `retired`, or with readiness not passed **when** units are picked **then** they are not selectable, and a direct reserve command is rejected. | GP-006 |
| GPT-006 | **Given** a reserved rental **when** it is cancelled **then** the status is `cancelled` and the units are reservable again. **Given** one line was dispatched **when** cancel is sent **then** `INVALID_TRANSITION` is returned. | GP-007 |
| GPT-007 | **Given** a 3-line rental **when** line 1 is dispatched, then lines 1 and 2 are returned **then** the status goes `active` → `partially_returned` → (line 3 returned) `completed`. | GP-008 |
| GPT-008 | **Given** a reserved rental **when** DELIVER is proposed with an assignee **then** the action is `approved` and `assigned` and appears in that user's "My actions". | GP-009 |
| GPT-009 | **Given** a DELIVER for unit A **when** unit B's label is scanned (offline) **then** the SDK shows `SERIAL_MISMATCH` instantly, and the server also rejects it if forced. | GP-010 |
| GPT-010 | **Given** an unreadable label **when** the serial is selected manually with the reason **then** the movement records method "manual" and the reason. | GP-011 |
| GPT-011 | **Given** a model requiring a charger **when** handover completes without the charger issued and with no waiver **then** completion is blocked. With `accessory.waiveAtDispatch` and a reason, it completes. | GP-012 |
| GPT-012 | **Given** an org policy of 4 photos **when** `handover.complete` is sent with 2 **then** `EVIDENCE_MISSING` is returned. | GP-013 |
| GPT-013 | **Given** an offline handover with 4 captured photos **when** the network returns **then** the photos upload before `handover.complete`, which is then accepted. | GP-014 |
| GPT-014 | **Given** a completed handover **when** custody is queried **then** the custodian is the delivering staff member, the asset is `out`, and one movement row exists. | GP-015, GP-019 |
| GPT-015 | **Given** a handover awaiting acknowledgement **when** the recipient signs on device **then** custody moves to the recipient with name, method and server time recorded. | GP-016 |
| GPT-016 | **Given** an issued acknowledgement link **when** it is opened **then** only that handover's device, accessories and terms version are visible. **When** it is used once **then** a second use shows "no longer valid". | GP-017, GP-018 |
| GPT-017 | **Given** an expired or revoked link, or one forwarded after use **when** it is opened **then** a neutral invalid page shows, with zero rental data in the HTML or API responses. | GP-018, §5.2 link forwarded |
| GPT-018 | **Given** any custody change in this spec **when** the DB is inspected **then** a movement row exists, the projection matches the latest movement, and an `UPDATE`/`DELETE` on movements fails for `app_user`. | GP-019 |
| GPT-019 | **Given** org timezone Asia/Kolkata and a line ending yesterday local time **when** the due list loads **then** the line is shown as overdue with "Create COLLECT". | GP-020 |
| GPT-020 | **Given** a 3-line active rental **when** COLLECT is created for line 2 only **then** only line 2 is on the action, and lines 1 and 3 stay active. | GP-021 |
| GPT-021 | **Given** a COLLECT for unit A **when** A is scanned in **then** custody returns to the warehouse, the return time is recorded, and A's state is `inspection`. Scanning unit C (not on the rental) → `SERIAL_MISMATCH`. | GP-022 |
| GPT-022 | **Given** a laptop issued with a charger **when** it is returned without the charger **then** an accessory discrepancy exists on the line, the asset is in `inspection`, and **no** ledger entry was created. | GP-023, §5.2 missing charger |
| GPT-023 | **Given** a 2-line rental with a deposit allocated per line **when** only line 1 is returned **then** releasing line 2's deposit is rejected. | GP-024, GP-030 |
| GPT-024 | **Given** an asset in `inspection` **when** a reserve is attempted for it **then** it is rejected as ineligible. | GP-025 |
| GPT-025 | **Given** an inspection with a damage finding **when** it is recorded **then** the finding is stored as undecided with evidence refs. | GP-026 |
| GPT-026 | **Given** an open accessory discrepancy **when** "Mark ready" is attempted **then** `INVALID_TRANSITION` lists the discrepancy. After it is resolved and the inspection passes, the asset becomes `available`. | GP-027 |
| GPT-027 | **Given** a failed inspection **when** the asset is queried **then** it stays `inspection` and is unavailable. | GP-028 |
| GPT-028 | **Given** a ₹10,000 deposit across 2 lines **when** it is recorded **then** one `deposit_held` entry exists with the per-line allocation. | GP-029 |
| GPT-029 | **Given** line 1 returned and clean **when** a release above its remaining held amount is sent **then** it is rejected. An exact amount is accepted. | GP-030 |
| GPT-030 | **Given** an operator proposes a ₹1,200 charger deduction **when** the same operator tries to approve it **then** the result is `FORBIDDEN`. **When** the owner approves it **then** a `deposit_adjusted` entry is created. | GP-031 |
| GPT-031 | **Given** a ₹5,000 remaining line deposit **when** two different release commands of ₹5,000 run concurrently **then** exactly one succeeds. **When** the same release command is resent **then** there is no second entry. | GP-032, §5.2 refund repeated |
| GPT-032 | **Given** a wrong adjustment **when** it is corrected **then** a reversal entry exists, the original is unchanged, and `UPDATE`/`DELETE` on the ledger fails for `app_user`. | GP-033 |
| GPT-033 | **Given** a reserve, an acknowledgement and a return **when** the outbox is relayed **then** 3 system emails are queued to the verified billing contact, and a rolled-back reserve produces none. | GP-034 |
| GPT-034 | **Given** each role in §3 **when** it sends each command outside its permissions **then** `FORBIDDEN` is returned and audited. A technician may mark ready only on their assigned INSPECT. | §3 (all GP commands), GP-027 |
| GPT-035 | **Given** org A's rental IDs **when** a user from org B sends any command in this spec with those IDs **then** the record is not found or forbidden, and no data is leaked. | GP-004, GP-019, GP-030 |

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| OQ-01 | Acknowledgement link lifetime | 72 hours | |
| OQ-02 | Default acknowledgement method per org | On-device signature; link as fallback | |
| OQ-03 | Deposit allocation across lines when entered as one amount | Equal split, editable before recording | |
| OQ-04 | Is the return day billable when returned after a cut-off hour? | Billable if returned after 18:00 org time (configurable) | |
| OQ-05 | Number of alternatives shown on conflict | 5 | |
| OQ-06 | ADR-0001 review question (founder): explain why the exclusion constraint is safe at `READ COMMITTED` | — | |

## 9. Traceability

All 34 requirements (GP-001…034) are proven by at least one test (GPT-001…035). The §3 permission table is proven by GPT-034. Tenant isolation is proven by GPT-035. No orphan tests.
