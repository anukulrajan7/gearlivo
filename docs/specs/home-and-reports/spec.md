# Home & reports — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-28
- **Amended:** 2026-10-29 (Wave 7, [ux-review](../../strategy/ux-review.md) recommendation 9): a bottom Scan button on HOM-S02 (HOM-046). Also 2026-10-29 (Wave 7 integration): the exception row X22 "Rent not posted" requested by [recurring-billing-and-swaps](../recurring-billing-and-swaps/spec.md) (RF-C13) and the export dataset `posted_charges` requested by [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md) §5.z (HOM-047, HOM-048). Changed requirements are marked "(amended 2026-10-29, Wave 7)"; the new ones carry the tag `v1`.
- **Amended (design):** 2026-10-30, from [spec-change-list](../../design/spec-change-list.md) rows SC-HOM-01…04 and the mobile rows HOM-C1…C6 (founder decisions H-31, H-33 and the rulings of 2026-10-30: "Needs you" above the fleet tiles; a charge approved from Home in a side sheet; the owner approves on the phone; merged field Today with the Scan button as the ink primary on Today only). Changed requirements are marked "(amended 2026-10-30, design)"; new requirements HOM-049…057 carry the tag `v1`; new tests are HMT-060…069. Same change seen twice and applied once: DSC-13 and HOM-C6 (HOM-057). No new command, error code or permission key. Status stays Draft.
- **Amended (integration):** 2026-12-01 (queue #103, #105, #111): HOM-013 gains the solo-eligible branch, so a solo owner sees their own pending approvals (D-1, H-31, WSP-053..055), and X02 now names deposit adjustments; new HOM-058 and row X24 "Privacy request due" for owners (privacy-terms-and-data-lifecycle §5.z); HOM-030 omits X24 offline; HOM-OQ-12 on the optional "period" export column; HOM-OQ-13 names the workspace export bundle dataset `workspace_bundle` and withdraws `owner_bundle`; X24 added to the §6.3 and §6.4 tables. HOM-055 already keeps charge approval on the web in v1 (#111, confirmed, no change). Changed requirements are marked "(amended 2026-12-01, integration)"; new tests HMT-070, HMT-071. No new command, error code or permission key. Status stays Draft.
- **PRD IDs owned:** RPT-01, RPT-02, RPT-03
- **PRD IDs contributed:** ACT-03 (Home surfacing of overdue, blocked and unassigned actions)
- **§5.2 scenarios tested:** #6 (replacement dispatched, faulty unit not collected: the follow-up stays visible until both chains complete). Contributed; [service-and-replacement](../service-and-replacement/spec.md) owns it (SVT-045).
- **Research:** [`docs/research/home-and-reports.md`](../../research/home-and-reports.md), non-overlap verdict CLEAR
- **ADRs:** [0004 sync and write paths](../../architecture/adr/0004-sync-powersync-and-write-paths.md) · [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0009 object storage](../../architecture/adr/0009-object-storage-r2.md) · [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md) · [0016 i18n](../../architecture/adr/0016-i18n-and-content.md) (Proposed)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md), [workspace-and-team](../workspace-and-team/spec.md). Reads from every domain spec; it owns none of their data.
- **Platforms:**
  - Mobile (RN CLI): Home, Needs you, Today's queue.
  - Web admin: all of that, plus Reports and the operational export.
- **Prefixes:** requirements `HOM-` · tests `HMT-` · screens `HOM-S` · open questions `HOM-OQ-` · copy namespace `hom.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md). Home owns **no data**. Every number and row is derived at read time from records owned by other specs. This spec is the single writer of the **exception catalogue** ([Appendix A](#appendix-a-exception-catalogue)) and the **export columns** ([Appendix B](#appendix-b-export-columns)).

## 1. Job to be done

At 8:30 the owner of a 300-laptop rental business opens Home on her laptop. She needs three answers without clicking: how many units are out, available and late; what is waiting for her decision; and what has quietly gone wrong (a bounced reminder, a replacement whose old unit never came back).

The warehouse lead opens the same Home on his phone at the counter. He needs today's dispatches, returns and inspections, nothing else. A technician needs only his own repair and inspection work.

At month end the owner exports every rental for one customer, or every rental of one laptop, into a spreadsheet. Today this is a hand-built sheet that is out of date by lunchtime.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Fleet count tiles: available, out, reserved (next 7 days), overdue, in inspection or repair (RPT-01) | Utilization by unit or model, repair turnaround, aged receivables → outline `insights-and-analytics` (RPT-04..06, P1) |
| "Needs you": derived exception rows from every domain spec, one primary action each (RPT-02) | A notification bell, inbox, unread count or push → never ([app-shell](../app-shell/spec.md) SHL-016) |
| "Due back this week" panel from the due list | The due list itself and "Create COLLECT" → [rental-golden-path](../rental-golden-path/spec.md) (GP-020, GP-S06) |
| Per-role Home for owner, operations, warehouse, technician | Role matrix and sync scope → [workspace-and-team](../workspace-and-team/spec.md), [commands-and-sync](../commands-and-sync/spec.md) |
| Today's queue (dispatch, returns, inspections, repairs, waiting for parts) | Doing the work (handover, return, inspection, repair) → the owning specs |
| Operational CSV export of rental lines by customer, asset and rental date range, as a background job (RPT-03) | Workspace-wide backup and bulk export (FND-07) and accounting exports (FIN-08) → outline `data-export-and-integrations` (P1) |
| Export history list with 7-day download | Export of one record's history → [search-and-history](../search-and-history/spec.md) (`history.export`) |
| Freshness, offline, org-timezone midnight and 7-locale behaviour of all of the above | Scheduled or emailed reports, saved reports, custom dashboards, widget builders → not planned |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | No stored object exists at all. Tiles count assets. Every row is derived from an asset, rental, action, vendor job or notice that is bound to one. The only things this spec stores are export jobs (a filter and a file) and their audit entries. |
| Can people send free-form messages to each other here? | No. Rows have fixed, templated wording. There is no comment, note or mention on a row. The "Customer wrote back" row lists a rental and carries no message text. |
| Would this look at home in a generic project or helpdesk tool? | A dashboard with a "needs attention" list would. What keeps it safe: rows are **derived** (they vanish when the condition resolves), nobody can assign, snooze, dismiss, star or mark them read, and Home shows no total count and no badge. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| "Needs you" becomes an inbox: read/unread, dismiss, snooze, assign, comment | Rows are computed from current state. No table stores them (HOM-008). The only way a row leaves is that its condition stops being true (HOM-009). |
| Home becomes an activity feed ("Priya approved…", "Arjun scanned…") | No event list on Home (HOM-017). History is read on the record ([search-and-history](../search-and-history/spec.md)). |
| A count badge on the Home tab or a "12 things need you" header | None. The only badge in the tab bar is the sync count on More (SHL-011). Home shows no total (HOM-012, HOM-017). |
| Messaging aggregates ("3 customers replied") | One derived row per rental, asset or action, no number, no text (HOM-018). |
| Dashboard builder: custom widgets, saved views, drag to reorder | Fixed tiles per role. No customization (HOM-007). |
| Export becomes a report builder: scheduled, emailed, pivot, saved | One dataset (rental lines), three filters, one file format. No schedule, no email (HOM-034, HOM-040). |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| `owner` | `report.read`, `export.request`, `finance.read` (full ledger columns in export) | — |
| `operations` | `report.read`, `export.request`, `finance.read` scoped to rental-level amounts | Ledger-level money columns (charges and payments totals) in an export |
| `warehouse` | Home work queue from `action.read` (DELIVER, COLLECT, RETURN, INSPECT) | Fleet tiles, Needs you, Reports, export, any money |
| `technician` | Home work queue from `action.read` scoped to INSPECT and REPAIR assigned to them | Fleet tiles, Needs you, Reports, export, any money |

Each exception row also needs the **source** permission in [Appendix A](#appendix-a-exception-catalogue) (for example `notice.read` for a failed notice). A role without it never sees the row, and never sees that it exists. Server-side checks are in §4. A hidden tile is not a permission check.

## 4. Requirements (EARS)

### 4.1 Fleet tiles (RPT-01)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| HOM-001 | The system shall show five fleet tiles: **Available**, **Out**, **Reserved, next 7 days**, **Overdue**, and **In inspection or repair**, each with a number and a label. A tile with zero shall show `0`, never disappear. | ubiquitous | RPT-01 | v1 |
| HOM-002 | The system shall place every unit in exactly one stored-state bucket: `available`, `out`, `inspection`, `repair`, `retired` or `lost` (H-6). The Available, Out and In inspection or repair tiles plus a "not in fleet" line (retired and lost) shall add up to the total number of units, and the line shall show that total. | ubiquitous | RPT-01, AST-03 | v1 |
| HOM-003 | The system shall label **Reserved** and **Overdue** as derived subsets: Reserved as "Part of Available" and Overdue as "Part of Out", with the text "Derived" and an icon. They shall never be added to the stored buckets. | ubiquitous | RPT-01, AST-03 | v1 |
| HOM-004 | The system shall count **Reserved** as units that are `available` and have a `held` reservation starting from today through the 7th day counting today (HOM-OQ-02), and **Overdue** as units that are `out` whose rental line end date is before today in the org timezone and which are not returned (_vocabulary §3). Both shall count **units**, not rentals or lines. | ubiquitous | RPT-01, §5.1 #8 | v1 |
| HOM-005 | The system shall count units in `inspection` and `repair` in one tile, with a split "N in inspection · M in repair" and a second line "K with a vendor" for units whose custodian type is `vendor`. A vendor-held unit shall be counted by its **stored** `asset.state`, with no special case; this is `repair` (decided, H-26, HOM-OQ-01). | ubiquitous | RPT-01 | v1 |
| HOM-006 | The system shall make each tile a link to the asset list with the filters that define it, and the asset list's result count shall equal the tile number. Tiles and the asset list shall use one shared predicate in `packages/domain`, so they cannot drift. | ubiquitous | RPT-01 | v1 |
| HOM-007 | The system shall show the fleet tiles only to users with `report.read`, as fixed tiles with no customization. The Overdue tile shall use the `attention` variant (icon and text) when its count is above zero. | ubiquitous | RPT-01 | v1 |

### 4.2 Needs you (RPT-02)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| HOM-008 | The system shall compute every "Needs you" row from current records at read time. It shall store no exception, row or dismissal, and it shall offer no read/unread state, assignment, snooze, dismiss, star, comment or note on a row. | ubiquitous | RPT-02, guardrails §2 | v1 |
| HOM-009 | When the condition behind a row stops being true, the system shall remove the row on the next evaluation of the synced data, with no user action. While the user's own command about that subject is pending or queued, the row shall carry its status label (CMD-014) instead of disappearing early. | event | RPT-02 | v1 |
| HOM-010 | The system shall give each row exactly one primary action, defined in [Appendix A](#appendix-a-exception-catalogue). The action shall navigate to the owning spec's screen or sheet; an approval row opens its review as a sheet over Home (HOM-052). Home itself shall send no command. (amended 2026-10-30, design) | ubiquitous | RPT-02 | v1 |
| HOM-011 | The system shall build rows only from the catalogue types in Appendix A, with templated wording that states verified facts. AI-sourced rows shall use "Possible …, needs your review". | ubiquitous | RPT-02, §3.4 | v1 |
| HOM-012 | The system shall order rows by severity (attention, warning, info) and then by how long the condition has held, oldest first. Home shall show at most 6 rows and a "Show all" link to the full list (HOM-S03). Neither shall show a count of rows. | ubiquitous | RPT-02 | v1 |
| HOM-013 | The system shall list an approval row only to a user who may approve that item: the approval policy allows their role and they are not the proposer (WSP-024, SA-049). **Solo-eligible branch (D-1, H-31):** where the viewer proposed the item, is an `owner`, and is the only active member who can approve it (WSP-053; pending invites do not count), the system shall also list the item to them, with the line "Only you can approve this. A reason is needed." (`hom.row.approvals.solo`, icon and text). Opening it opens the same review (HOM-052 on web, HOM-055 on mobile), whose Approve asks for the reason in `ConfirmDangerous` (WSP-055). The branch uses the `solo_eligible` flag returned by the item's source (SA-049 for actions and amendments, RF-057 for charges, GP-079 for deposit adjustments, VEN-046 for vendor costs). The flag is a hint: the server decides inside the decision transaction (WSP-055), and once a second approver is active the item leaves the owner's list at the next evaluation (HOM-009). A non-owner proposer never sees their own item. Pending charges stay web-only (HOM-055, RF-054). (amended 2026-12-01, integration) | ubiquitous | RPT-02, ACT-04 | v1 |
| HOM-014 | The system shall show one row for one condition. A COLLECT or RETURN overdue for a line already shown as an overdue return (X01) shall not also appear as an overdue action (X04), and a vendor job shall appear once, under its most severe vendor row type. | ubiquitous | RPT-02 | v1 |
| HOM-015 | If a row's source record is no longer in the user's sync scope (reassigned, role changed, record removed or erased), then the system shall not render the row and shall leave no placeholder. A stale deep link shall open the 404 variant (SHL-019) and reveal no identifier. | unwanted | §9.2 | v1 |
| HOM-016 | The system shall show a "Due back this week" panel of the next rentals with units due through the 7th day counting today, computed from the due list (GP-020, GP-051), at most 5 rows, with "Open due list" (GP-S06). The panel is a plain list, not exceptions. | ubiquitous | RPT-02, RNT-08 | v1 |
| HOM-017 | The system shall show on Home no bell, inbox, unread count, tab badge, total row count or list of events, and shall keep the sync count on More as the only badge in the tab bar (SHL-011, SHL-016). | ubiquitous | guardrails §2 | v1 |
| HOM-018 | Where rental-messaging is enabled for the organization, the system shall show X20 as one row per rental, asset or action whose latest message is inbound with no later outbound message (MSG-006). It shall carry no message text, preview, sender or number. Where the feature is not enabled, the row type shall not exist. The same rule applies to X21 (callbacks) for the voice receptionist. | optional | RPT-02, COM-08 | later (IP-gated) |
| HOM-019 | When no row applies, the system shall collapse the Needs you section to one line, "Nothing needs you right now.", with the last-updated time, and no empty card. When the organization has no assets, Home shall instead show a first-run `EmptyState` with one action to add or import assets. (amended 2026-10-30, design) | state | RPT-02 | v1 |

### 4.3 Per-role Home

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| HOM-020 | While the user is `owner`, web Home shall show, in order: the greeting line with freshness, the `PlanBanner` (HOM-049), Needs you, the fleet tiles, and Due back this week. On mobile v1 the owner has Today with Needs your approval (HOM-055). (amended 2026-10-30, design) | state | RPT-01, RPT-02 | v1 |
| HOM-021 | While the user is `operations`, web Home shall show, in order: the greeting line with freshness, Needs you limited to what they may act on, a Today strip (Dispatches today, Returns today, from HOM-024) with the fleet shown as one ledger line (the `hom.tiles.fleetLine` text), and Due back this week. On mobile v1 operations has Today with Needs your approval (HOM-055). (amended 2026-10-30, design) | state | RPT-01, RPT-02 | v1 |
| HOM-022 | While the user is `warehouse`, Home shall show the Today tiles Dispatches today, Returns today and In inspection (a read-only queue of INSPECT actions), then a "Next" list with their own assigned work first. It shall show no money, no customer contact and no approval. On mobile it shall show Today (HOM-053), whose primary is the Scan button of HOM-046. (amended 2026-10-29, Wave 7; amended 2026-10-30, design) | state | RPT-02 | v1 |
| HOM-023 | While the user is `technician`, Home shall show the tiles Inspections, Repairs and Waiting for parts, then a "Next up" list, covering only INSPECT and REPAIR actions assigned to them. On mobile it shall show Today (HOM-053), whose primary is the Scan button of HOM-046. (amended 2026-10-29, Wave 7; amended 2026-10-30, design) | state | RPT-02 | v1 |
| HOM-024 | The system shall define the queue segments as: **Dispatches today** = open DELIVER due today or earlier (org timezone); **Returns today** = open COLLECT or RETURN due today or earlier; **Inspections** = open INSPECT; **Repairs** = open REPAIR; **Waiting for parts** = open actions blocked with reason `awaiting_parts`. On web each tile shall link to HOM-S04; on mobile each is a count chip that filters the Today list in place (HOM-054). In both, its number shall equal the number of rows in that segment. Overdue items shall be marked, not hidden. (amended 2026-10-30, design) | ubiquitous | RPT-02, ACT-03 | v1 |
| HOM-025 | While the user's sync scope is narrower than the organization, the system shall say so explicitly next to the counts. A technician sees "Counts cover only the work assigned to you." Counts shall never be extended with data the device does not hold. | state | §9.2 | v1 |
| HOM-026 | The system shall mount its content in the Home slot of the shell (SHL-021) from the user's permissions, at `/` (web) and the Home tab (mobile), plus `/needs-you`, `/queue` and `/reports` (web) and `Home/NeedsYou` and `Home/Queue` (mobile). The shell shall hold no role-specific Home markup. On mobile v1 the first tab is labelled Today, and `Home/Queue` and `Home/NeedsYou` are not used until v1.x (HOM-054, HOM-055). (amended 2026-10-30, design) | ubiquitous | SHL-021 | v1 |

### 4.4 Freshness, time and language

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| HOM-027 | The system shall compute tiles, rows and queue counts as parameterized SQL on the local replica on both platforms, not in JavaScript, and render Home within 300 ms at the 95th percentile with 5,000 units and 500 open actions on the reference mid-range Android device. | ubiquitous | RPT-01, FND-05 | v1 |
| HOM-028 | While sync is behind or the device is offline, the system shall keep showing the last synced numbers with a `StaleLabel` ("Updated {time}") and the `OfflineBanner`. It shall never replace numbers with zero or hide them. | state | §3.4 | v1 |
| HOM-029 | While the first sync of this device has not reached its first full checkpoint, the system shall show `LoadingSkeleton` instead of numbers. It shall not show partial totals as if they were final. | state | §9.2 | v1 |
| HOM-030 | While the device is offline, the system shall omit rows whose source is online-only (X07, X19, X22, X23, X24, and the web notice rows X12, X13; see Appendix A) and show one line "Some items need a connection: {list}". (amended 2026-10-29, Wave 7: X22; amended 2026-10-30, design: X23; amended 2026-12-01, integration: X24) | state | §3.4 | v1 |
| HOM-031 | The system shall evaluate "today" in the organization timezone. It shall re-evaluate overdue, due-today and due-this-week at the next midnight in that timezone while the app is open, when the app returns to the foreground, and on each sync. A unit whose rental line ends today shall become overdue at 00:00 org time the next day. | ubiquitous | CFG-01, §5.1 #8 | v1 |
| HOM-032 | When the organization timezone changes (WSP-021), the system shall re-evaluate every derived number and row, and shall change no stored date. The device's own timezone shall have no effect on any Home number. | event | CFG-01 | v1 |
| HOM-033 | The system shall render every `hom.` label in the 7 locales (H-24) with ICU plurals, show counts and serials in Latin digits, group money in `en-IN` style, and survive 40% text expansion. | ubiquitous | H-24 | v1.x |

### 4.5 Operational export (RPT-03)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| HOM-034 | When a user with `export.request` submits an export, the system shall create a background job (`export.request`, online-only) and return its `export_id` and status at once. Each user shall have at most 2 active exports and may request at most 10 an hour; beyond that the system shall respond `429 RATE_LIMITED`. | event | RPT-03, §9.4 | v1 |
| HOM-035 | The system shall accept an export of rental lines filtered by a required rental date range (org calendar dates, rentals overlapping the range), an optional customer and an optional asset. A customer or asset of another organization shall give `404 NOT_FOUND`; a missing, inverted or over-5-year range shall give `VALIDATION_FAILED`. | event | RPT-03, §9.2 | v1 |
| HOM-036 | The system shall include the base columns of Appendix B for every export. It shall add money columns only when the user chose them and holds `finance.read`: the rental-level group for `operations`, and also the ledger group for `owner`. The server shall check every requested column, and a column outside the user's allowlist shall be rejected `FORBIDDEN`, not silently dropped. Money columns shall default to off. | event | RPT-03, FIN-05 | v1 |
| HOM-037 | The system shall show an estimated row count before the request, and shall refuse a request above 200,000 rows (HOM-OQ-03) with `422 EXPORT_TOO_LARGE`, both at the estimate and at the request. | unwanted | RPT-03 | v1 |
| HOM-038 | The job shall read in keyset batches under one consistent snapshot taken at start, stream to object storage without holding the file in memory, be idempotent by `export_id`, and resume after a worker crash without duplicate or missing rows. A 100,000-row export shall complete as a job with visible progress. If the job fails, the status shall be `failed`, no partial file shall be downloadable, and a retry shall be a new request. | ubiquitous | RPT-03 | v1 |
| HOM-039 | The file shall be UTF-8 with a byte-order mark, RFC 4180 CSV, ISO 8601 dates, timestamps with the org timezone offset, money as plain rupees with two decimals computed from paise by integer arithmetic, and Latin digits in every locale. Any cell that starts with `=`, `+`, `-`, `@`, tab or carriage return shall be neutralized against spreadsheet formula injection. Column headers shall be in the user's language, or English if chosen (HOM-OQ-04). | ubiquitous | RPT-03, H-24 | v1 |
| HOM-040 | The system shall store the file under the organization's key prefix, offer it by a presigned URL valid for 5 minutes, delete it after 7 days (status `expired`), and send no email, notice, push or attachment about it. | ubiquitous | RPT-03, §9.2 | v1 |
| HOM-041 | The system shall write an audit event for each export request, each download and each denied attempt, with the filters and column groups but no row content. | ubiquitous | FND-06, §9.4 | v1 |
| HOM-042 | When a file is downloaded, the system shall check the requester's active membership and the permissions the file was built under. If either was lost, it shall respond `FORBIDDEN`; if the file is not ready, `409 EXPORT_NOT_READY`; if expired, `410 EXPORT_EXPIRED`; for another organization's export, `404 NOT_FOUND`. | unwanted | RPT-03, §9.2 | v1 |
| HOM-043 | The export dialog and Reports shall be web only, and "Prepare export" shall show "Needs connection" while offline (CMD-005). | state | RPT-03 | v1 |

### 4.6 Isolation and authorization

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| HOM-044 | The system shall scope every Home read, export job and file to the session's active organization (forced row-level security and org-prefixed storage), and shall add no sync stream of its own. A request that names another organization's record shall respond `404 NOT_FOUND`. | ubiquitous | §9.2 | v1 |
| HOM-045 | When a user's role or membership changes (WSP-014, WSP-015), the system shall drop the tiles and rows that role may not read as soon as the new sync scope arrives, and shall reject their export commands from their next request. | event | §9.2, FND-02 | v1 |
| HOM-046 | While the user is `warehouse` or `technician`, mobile Today (HOM-S02) shall show the full-width Scan button ("Scan a laptop", at least 56dp, icon and text) at the bottom of the screen in the thumb zone, directly above the tab bar, as the **primary** action of the screen (the ink appearance). The separate "Start" bar is removed: Start and Continue live in the Next job card (HOM-053) as secondary actions. The button shall open the `ScanSheet` in lookup mode (`single`, CAT-028) with the manual serial alternative, and shall work offline. The header Scan control of Today is removed (it stays on the Due tab); the button hides while the on-screen keyboard is open; and it is the ink primary on Today only, appearing as the secondary Scan dock (SHL-004) nowhere else. On `owner` and `operations` Today and on web it is not shown. `v1`. (amended 2026-10-29, Wave 7; amended 2026-10-30, design) | state | RPT-02, §3.4 | v1 |

### 4.7 Wave 7 additions (added 2026-10-29)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| HOM-047 | Where the viewer holds `finance.read` at full scope (the owner), the system shall show exception X22 "Rent not posted" as one row per rental that has at least one billing period flagged by RBS-017 (start date at least one full day in the past, no live charge, line not `released`), from the online read `billing.periodsNotPosted` (RF-057). The row shall name the rental and the oldest flagged period's start date, show no amount, and open the rental's billing schedule (RBS-S01 in RF-S09). It is omitted offline (HOM-030) and disappears when the period is posted or superseded. No other role sees it. | state | RPT-02, RNT-13 | v1 |
| HOM-048 | When a user with `export.request` and `finance.read` at full scope requests the dataset `posted_charges` for a required range of `posted_on` dates (org calendar dates, at most 5 years), the system shall build it with the same job, file format, limits, storage, audit and download rules as HOM-034 and HOM-037..042, with the columns of [Appendix B.2](#b2-dataset-posted_charges): one row per posted charge and one per reversal, reversals as negative amounts carrying the original entry id. Where the filter "not exported before" is on (the default), it shall leave out entries already in an earlier `posted_charges` export of the organization, using an append-only export log (entry id, export id, time) written when the file is ready; turning the filter off exports everything in the range. The log shall never change the ledger. A user without `finance.read` at full scope shall get `FORBIDDEN`. The screen for this dataset is PTI-S09 (payments-and-tax-invoices, PTI-030..033). | event | RPT-03, FIN-11 | v1 |

### 4.8 Design changes (2026-10-30)

From [spec-change-list](../../design/spec-change-list.md) SC-HOM-01…04 and HOM-C1…C6. They change order, layout and entry points only: every row is still derived and not dismissible (HOM-008), Home sends no command (HOM-010), and the server decides every approval.

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| HOM-049 | While the user is `owner` or `operations` on web, Home shall put Needs you above the fleet. The order is: greeting line with freshness (`StaleLabel`); the `PlanBanner` for the owner (plans-and-subscription SUB-051); Needs you; the fleet tiles (owner) or the Today strip (operations, whose fleet is one ledger line); Due back this week. An empty Needs you shall collapse to the line of HOM-019 and leave no empty card. | state | RPT-01, RPT-02 | v1 |
| HOM-050 | While the organization is not yet activated (ONB-004), Home shall show the grouped setup checklist card (ONB-064) in the Needs you slot for `owner` and `operations`. When the organization has no assets, the first-run `EmptyState` of HOM-019 supplies the screen's primary action and the card shows its next step as a link. After activation the slot returns to Needs you. | state | RPT-02, FND-03 | v1 |
| HOM-051 | The system shall show the row type "Extension requested" (X03, from EXTEND actions in `requested`; Appendix A) with the action "Review", which opens the extension dialog over Home preset with the request (EXN-S01 from EXN-S03; extensions SC-EXN-02). The row shall be derived and removed as before (HOM-008, HOM-009). | event | RPT-02, ACT-03 | v1 |
| HOM-052 | When the user opens an approval row (X02), the system shall show its review as a sheet over Home: the charge review RF-S08 for a pending charge (web) and the approval review SA-S04 for an action, without leaving Home; closing the sheet returns to Home with the position kept. Home shall send no command: the review sends it, the proposer cannot approve (HOM-013), and the server decides. | event | RPT-02, ACT-04, §5.1 #5 | v1 |
| HOM-053 | On mobile, Today (HOM-S02) shall be the job runner for every role. It shall show, in order: a header with the date, the sync pill (SHL-C4) and the "?" help control; "Fix first" (commands the server did not accept, linking to Waiting to send, CMD-S02); "Needs your approval" for users who may approve (HOM-013, HOM-055); the Next job card, whose Start or Continue is a secondary action that sends `action.start` when needed and opens the job's step directly (SA-056, smart-actions SA-C3); My jobs grouped Overdue, Today, Later (this replaces the Actions tab list, SA-047); Team today, read-only; and the scope line (HOM-025). The primary action is Scan a laptop (HOM-046). A job in a technician's list is only INSPECT or REPAIR assigned to them. | state | RPT-02, ACT-03 | v1 |
| HOM-054 | On mobile, the Today tiles (Dispatches today, Returns today, In inspection, and the technician tiles) shall be count chips that filter the Today list in place; each count shall still equal the rows it filters (HOM-024). The queue screen HOM-S04 shall stay on web; mobile v1 does not need it. | state | RPT-02 | v1 |
| HOM-055 | While the user is `owner` or `operations` on mobile, Today shall add the "Needs your approval" section, built from the approval rows of HOM-013 whose review exists on the phone (action approvals, SA-S04, and deposit deductions, GP-S13). It shall omit rows reviewed only on web (pending charges, RF-054; vendor costs) and shall be shown only online-capable: opening a review needs a connection (CMD-005). Fleet tiles, Due back this week and the full Needs you list stay on web in v1. | state | RPT-02, ACT-04 | v1 |
| HOM-056 | Where the viewer may mark ready (`inspection.markReady`), the system shall show the row type X23 "{n} laptops passed inspection · Mark ready" (Appendix A) on web Needs you and on mobile Today, with the action "Mark ready". The source is online-only, so HOM-030 shall omit the row offline and list it in "Some items need a connection". The row is derived and removed once the units are ready or no longer passed (HOM-009). | state | RPT-02, ACT-03 | v1 |
| HOM-057 | Rows and list items for normal states (on time, synced, assigned, passed) shall use the `quiet` stamp. Only exceptions shall carry a state colour: overdue, not accepted, blocked and approvals needing the viewer. Every stamp keeps its icon and text (no colour-only meaning). | ubiquitous | RPT-02, §3.4 | v1 |

### 4.9 Integration additions (2026-12-01)

From [INTEGRATION-QUEUE](../INTEGRATION-QUEUE.md) #103 and #105. Rows stay derived, not dismissible and command-free (HOM-008, HOM-010); the server still decides every approval.

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| HOM-058 | Where the viewer holds `privacyRequest.manage` (the owner), the system shall show exception X24 "Privacy request due" (Appendix A) as one row per privacy request routed to the organization (privacy-terms-and-data-lifecycle LGL-014) that is not yet resolved (LGL-015). The row shall name the request reference, its type label and its due date ("{type} request {reference} · due {date}"), and shall show **no** requester name, email, relation or details text. Its action "Open request" opens LGL-S08. The row is `info` while the due date is more than 7 days away and `warning` from 7 days before the due date, including after it (the overdue flag of LGL-014). Its source is online-only, so HOM-030 omits it offline. It disappears when the request is resolved. No other role sees it, or that it exists. (amended 2026-12-01, integration) | state | RPT-02, §9.2 | v1 |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md). Everything on Home is a **read** from the local replica; the only command is `export.request`.

| Command | Path (online-only / offline-capable / link-api) | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `export.request` (dataset `rental_lines` or, Wave 7, `posted_charges`) | online-only (reserved name, _vocabulary §13) | `export.request`, plus `finance.read` for any money column; `finance.read` full for `posted_charges` | Export job created (`queued`); audit | `FORBIDDEN`, `VALIDATION_FAILED`, `NOT_FOUND`, `EXPORT_TOO_LARGE`, `RATE_LIMITED` | HOM-034..039, HOM-041, HOM-048 |

Reads (not commands):

| Read | Source | Permission | Returns | Requirements |
|---|---|---|---|---|
| `home.tiles` | local replica (SQL) | `report.read` | Bucket counts, derived subsets, not-in-fleet line | HOM-001..007, HOM-027 |
| `home.needsYou` | local replica; online reads for X07, X12, X13, X19, X22, X24 and the charge and deposit-adjustment parts of X02 | per row type (Appendix A) | Ordered rows (type, subject, severity, since, primary action, and `solo_eligible` on X02 items) | HOM-008..015, HOM-018, HOM-047, HOM-058 |
| `home.dueSoon` | local replica | `rental.read` | Rentals with units due through day 7 | HOM-016 |
| `home.queue(segment)` | local replica | `action.read` (scoped) | Segment counts and rows | HOM-022..025 |
| `export.estimate` | online | `export.request` | Row count, allowed column groups | HOM-036, HOM-037 |
| `export.list` / `export.status` | online | `export.request` (own exports) | Status, filters, row count, expiry | HOM-038, HOM-040 |
| `export.download` | online | `export.request` (own exports) | Presigned URL, audit | HOM-040..042 |

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, online-only | `export.request` (already a reserved name). Reads: `export.estimate`, `export.list`, `export.download` |
| CMD §5.2 errors | Reuse `422 EXPORT_TOO_LARGE` (registered by search-and-history), with a second copy key `hom.error.exportTooLarge` because the advice differs (narrow the date range). New: `410 EXPORT_EXPIRED` (`hom.error.exportExpired`) · `409 EXPORT_NOT_READY` (`hom.error.exportNotReady`). Reuse `FORBIDDEN`, `VALIDATION_FAILED`, `NOT_FOUND`, `RATE_LIMITED` |
| Permission keys | `export.request`: owner yes, operations yes, warehouse no, technician no. `report.read` already exists (A.1) |
| `_vocabulary.md` | `export.status`: `queued` · `running` · `ready` · `failed` · `expired`. `export.dataset`: `rental_lines`, `posted_charges` and the one workspace export bundle `workspace_bundle` (HOM-OQ-13; `owner_bundle` is withdrawn). Home read-model enums: `home.row_type` (X01…X21, Appendix A) and `home.severity` (`attention` · `warning` · `info`) |
| Sync | No new stream. Confirm the owner and operations streams include `held` reservations (for Reserved), and the warehouse stream includes open INSPECT actions |
| Wave 7 (2026-10-29) | HOM-046 adds a bottom Scan button to HOM-S02 that mounts the shell's `ScanDock` (SHL-004). Integration additions: `export.dataset` gains `posted_charges` (already listed in PTI §5.x) and `home.row_type` gains `X22` (HOM-047, read `billing.periodsNotPosted` of RF-057). No new command, error code, permission key or sync stream |
| Integration (2026-12-01) | `home.row_type` gains `X23` (design, HOM-056) and `X24` (HOM-058). Reads consumed: `privacyRequests.openForOrg` (online, `privacyRequest.manage`; asked of privacy-terms-and-data-lifecycle), `deposits.pendingAdjustments` (GP-079) and the `solo_eligible` flag on SA-049, RF-057, GP-079 and VEN-046. No new command, error code, permission key or sync stream |

### 5.y Design-system requests

- **`StateBadge` group `homeSeverity`:** `attention` (danger role, icon and "Needs attention"), `warning` (warning role), `info` (info role). Icon and text, never colour alone.
- **`RecordList` web variant `inline`:** a non-tabular list of at most 8 rows in a `Card`, with `.Leading` (severity), `.Title`, `.Context`, `.Action`. It is the web form of the mobile `RecordList`, so the Needs you rows look the same on both. If the design-system prefers, name it `ExceptionRow`; no other new composite is needed.
- **`CountTile` slots:** add `.Caption` (for "Part of Available", "3 in inspection · 2 in repair") and a `derived` marker variant. Tile stays one link.
- Progress for the export job uses the shadcn `Progress` primitive; no composite.

### 5.z Cross-spec asks

- **asset-catalog:** (1) the asset list (CAT-S01) shall accept the tile filters as URL and route params: multi-value `state=inspection,repair`, `label=reserved&reservedWithinDays=7`, `label=overdue`; (2) its header count shall use the shared predicate with Home (HOM-006); (3) the Total, retired and lost figures for HOM-002 come from the same query. **Vendors reconciled:** a vendor-held unit is `repair` with custodian `vendor` (H-26, HOM-OQ-01); Home follows the stored state. The asset selectors are now specified in asset-catalog CAT-049.
- **smart-actions:** consume SA-049. Selectors shall return `{action_id, type, subject, since, severity}` for pending approvals (viewer-filtered), `requested`, overdue, `blocked`, "Assignee no longer in team" (WSP-018, SA-037) and rejected action commands. **Define** the rejected-command selector (`actions.rejectedCommands`: action, command type, error code, time, no payload). No change to SA-047: mobile My actions stays assigned-only; Home's queue is its own list (HOM-S04).
- **rental-golden-path:** (1) make the GP-020 "within 7 days" window and Home's Reserved window the same (today through the 7th day counting today; HOM-OQ-02); (2) expose `dueLines(from, to)` as a shared selector; (3) GP-S06 accepts a deep link with `rentalId` and `lineIds` to open "Create COLLECT" prefilled.
- **rental-finance:** expose (1) `charges.pendingApproval` filtered for the viewer (policy, not proposer) for X02, (2) `finance.receivables.summary` (customer count and total of `billed` amounts; estimated excluded, RF-055) for X19, and (3, Wave 7) `billing.periodsNotPosted` for X22, all online (RF-043, RF-057).
- **notifications:** consume `notices.needsAttention` (NTF-032) and map reasons to X12 and X13. Confirm the mobile replica carries the rows for the owner and operations (NTF-S02 mobile Home exception), else mobile omits X12 and X13 when offline (HOM-030).
- **evidence-video-ai:** expose a selector `findings.undecidedBlockers` (asset, type, since) limited to types that block `inspection.markReady` (AIC-009) and to the viewer's `ai.finding.review` scope.
- **service-and-replacement:** confirm the "swap awaiting collection" and "At risk reservations" selectors (SVC-034, SVC-037, SVC-024) return `since` and the viewer's read scope. Row X10 stays until progress is `closed` or `closed_unrecovered` (§5.2 #6).
- **extensions:** EXN-040 says "a count on Home". Home shows one row per open request instead (X03), so the request has a row, not a number. Update EXN-040 wording.
- **ai-intake:** X08 implements ITK-046 as one aggregate row to ITK-S01.
- **vendors:** consume VEN-046 as five row types (X14..X18).
- **rental-messaging:** MST-005 says no "badge, count or filter" appears on Home. Reword so that the **derived** exception row of MSG-006 is allowed, and nothing else (no number, no text). Confirm the MSG-006 read model is on the replica or online-only.
- **ai-voice-receptionist:** expose `calls.callbacksOpen` for X21 (AVR-032, AVR-047), IP-gated.
- **workspace-and-team:** add `export.request` to Appendix A. Use the org default locale (queue #35) as the default export header language.
- **privacy-terms-and-data-lifecycle (2026-12-01, integration):** expose an online read `privacyRequests.openForOrg` (`privacyRequest.manage`) returning `{request_id, reference, type, due_on, overdue}` for unresolved requests routed to the organization, with no requester data, for X24 (HOM-058).
- **workspace-and-team (2026-12-01, integration):** state in WSP-053 that Home lists a solo-eligible owner's own pending item (HOM-013) and expose the eligibility rule as one shared predicate in `packages/domain` used by the server (WSP-055, under lock) and by the selectors (as a hint).
- **app-shell:** add routes `/needs-you`, `/queue`, `/reports` (web) and `Home/NeedsYou`, `Home/Queue` (mobile); load the `hom` copy namespace on them. SHL-OQ-02 (does warehouse see Reports) is answered **no**: Home carries what warehouse needs.
- **search-and-history:** `history.export` is a streamed download capped at 50,000 events; this spec uses a job with a 200,000-row cap. The two share the error code and rate-limit idea; consider one export service in `data-export-and-integrations` (P1).
- **prototype (integrator):** `home-m` labels the third warehouse tile "Inspect"; under the role matrix it is a read-only queue (rename "In inspection"). The notice exception button reads "Retry"; under NTF-050 it is "Open notice". `home-w` tile "Out" matches this spec.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. **No unmapped custom UI.** Home is the Home tab (mobile) and the Home item (web); Reports is the web sidebar item gated by `report.read`. There is no sidebar item for Needs you or Today's queue: they open from Home.

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| HOM-S01 | Home (owner, operations) | W (M: the Needs your approval section of Today, HOM-055) | `/` (web) | owner, operations | The top row's action | App launch, sidebar, "Go to Home" | HOM-001..007, HOM-008..019, HOM-020, HOM-021, HOM-026..033, HOM-049..052, HOM-056 |
| HOM-S02 | Home (warehouse, technician); on mobile, **Today** for every role | M, W | Today tab (mobile) / `/` (web) | warehouse, technician (web and mobile); owner, operations (mobile Today) | Mobile: Scan a laptop (HOM-046). Web: Start the next item | App launch, tab, sidebar | HOM-022..025, HOM-026..029, HOM-033, HOM-046, HOM-053..057 |
| HOM-S03 | Needs you (all rows) | W (mobile v1.x, HOM-055) | W: `/needs-you`. M (v1.x): `Home/NeedsYou` | owner, operations | The top row's action | S01 "Show all" | HOM-008..015, HOM-017, HOM-018, HOM-030, HOM-052 |
| HOM-S04 | Today's queue | W (mobile v1.x, HOM-054) | W: `/queue?segment=`. M (v1.x): `Home/Queue` | owner (read), operations, warehouse, technician (scoped) | Open the first item | S01 and S02 tiles (web); count chips filter in place on mobile (HOM-054) | HOM-021..025, HOM-054 |
| HOM-S05 | Reports and exports | W | `/reports` | owner, operations | New export | Sidebar → Reports | HOM-034, HOM-040..043 |
| HOM-S06 | Export dialog | W | Over S05 | owner, operations | Prepare export | S05 | HOM-034..039, HOM-043 |

### 6.2 Per-screen spec

#### HOM-S01 Home (owner, operations)

- **Purpose:** *what we own* and *what's next*, at a glance (fleet tiles; Needs you).
- **Content priority (owner):** (amended 2026-10-30, design: Needs you above the fleet, HOM-049)
  1. Greeting and date line "Tuesday 28 Oct · Asia/Kolkata" with `StaleLabel`
  2. `PlanBanner` (owner; one line, `secondary` action)
  3. Needs you: up to 6 rows, then "Show all"; empty collapses to "Nothing needs you right now." Before activation the grouped checklist card takes this slot (HOM-050)
  4. Five fleet `CountTile`s and the "412 units" reconciliation line
  5. Due back this week
- **Content priority (operations):** greeting and freshness, Needs you (limited to what they may act on), Today strip (2 tiles) with the fleet as one ledger line, Due back this week.
- **Layout:** web xl: Needs you full width, then the fleet tiles in one row, then Due back. Mobile: Today (HOM-S02) with the Needs your approval section (HOM-055); no fleet tiles on mobile in v1.
- **Sheets:** an approval row opens its review as a sheet over Home (RF-S08 for a charge, SA-S04 for an action; HOM-052); the extension row opens the extension dialog over Home (HOM-051).
- **Actions:** one primary: the top row's action. Tiles and rows are navigation only. No dangerous actions.
- **Data:** `useHomeTiles()`, `useNeedsYou()`, `useDueSoon()`, `useWorkQueueCounts()`. No commands.

```
Web S01 (owner, xl)
┌ Home ─────────────────────────────────────────────────────── Updated 2 min ago ┐
│ Good morning, Priya · Tuesday 28 Oct · Asia/Kolkata                            │
│ ⓘ Trial: 12 days left                                      [ See plans ]       │
│ ┌ Needs you ───────────────────────────────────────────────────────────────┐   │
│ │ ⚠ 7 units overdue                                                         │   │
│ │   Northwind · R-1031 · 3 days late                      [Create COLLECT]  │   │
│ │ ◆ 2 approvals waiting for you                                             │   │
│ │   Deposit deduction · Replacement                      [Review → sheet]   │   │
│ │ ✦ 1 AI proposal to review                                      [Review]   │   │
│ │ ✉ Notice not delivered: return reminder                    [Open notice]  │   │
│ │ Show all                                                                  │   │
│ └───────────────────────────────────────────────────────────────────────────┘   │
│ ┌──────────┐ ┌──────────┐ ┌────────────────┐ ┌──────────┐ ┌─────────────────┐ │
│ │Available │ │Out       │ │Reserved, 7 days│ │Overdue ⚠ │ │Inspection/repair│ │
│ │   212    │ │   168    │ │      24        │ │    7     │ │       19        │ │
│ │          │ │          │ │Derived · part  │ │Derived · │ │3 in insp. ·     │ │
│ │          │ │          │ │of Available    │ │part of Out│ │16 in repair     │ │
│ │          │ │          │ │                │ │          │ │(5 with a vendor)│ │
│ └──────────┘ └──────────┘ └────────────────┘ └──────────┘ └─────────────────┘ │
│ 412 units = 212 + 168 + 19 + 13 not in fleet (retired 9, lost 4)               │
│ ┌ Due back this week ──────────────────────────────────────────────────────┐   │
│ │ Northwind Tech R-1031 · 4 units · 3 Nov     Zephyr Labs R-1037 · 2 · 4 Nov│   │
│ │ Helio Edu R-1040 · 10 units · 6 Nov                     Open due list     │   │
│ └───────────────────────────────────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────────────────────────────────┘
```

#### HOM-S02 Home (warehouse, technician) and, on mobile, Today

On mobile this screen is **Today**, the job runner for every role (HOM-053). The web version for warehouse and technician is unchanged. (amended 2026-10-30, design)

- **Purpose:** *what's next* for the person doing the physical work.
- **Content priority (warehouse):**
  1. Scope line "Counts include all dispatches, returns and inspections in your workspace."
  2. Three Today tiles: Dispatches today, Returns today, In inspection
  3. "Next": assigned-to-you items first, then the rest, each an `ActionCard`-style row (type, subject, due, state)
- **Content priority (technician):**
  1. Scope line "Counts cover only the work assigned to you."
  2. Tiles: Inspections, Repairs, Waiting for parts
  3. "Next up": the first assigned INSPECT or REPAIR
- **Today (mobile, all roles; HOM-053, amended 2026-10-30, design):**
  1. Header: date, sync pill, "?" help
  2. Fix first: commands not accepted, opening Waiting to send (CMD-S02)
  3. Needs your approval (owner, operations; HOM-055), approval rows only
  4. Next job card: type, subject, due; Start or Continue as a secondary action
  5. Count chips (HOM-054) filtering the list in place
  6. My jobs: Overdue, Today, Later (quiet stamps for normal rows, HOM-057)
  7. Team today, read-only
  8. Scope line
  9. Scan a laptop, the ink primary (HOM-046)
- **Actions:** mobile: one primary, Scan a laptop; Start and Continue are secondary inside the Next job card. Web: one primary, "Start" on the first item you may act on. Items you cannot act on (assigned to someone else) open read-only with a `DisabledReason`.
- **Scan:** on mobile the full-width Scan button (HOM-046) is the primary at the bottom of Today; the header Scan control is removed from Today. On web the header has the Scan control (SHL-004) with manual serial entry.
- **Data:** `useWorkQueueCounts()`, `useWorkQueue(segment)`. No commands.

```
Mobile S02 = Today (warehouse)
┌──────────────────────────────┐
│ Tue 28 Oct  ● All synced   ? │
│ ⚠ Fix first: 1 not accepted  │
│ Next job                     │
│ ┌──────────────────────────┐ │
│ │ Delivery · Assigned to you│ │
│ │ R-1042 Northwind Tech    │ │
│ │ 20 laptops · due 15:00   │ │
│ │              [ Start ]   │ │
│ └──────────────────────────┘ │
│ [Dispatches 6][Returns 3][In inspection 5] │
│ My jobs                      │
│ Overdue · 1   Today · 2   Later · 4 │
│ Team today (read-only)       │
│ Counts include all work in   │
│ your workspace.              │
│ [ ▢  Scan a laptop        ]  │
│ Today   Due   More(3)        │
└──────────────────────────────┘
```

#### HOM-S03 Needs you (all rows)

- **Purpose:** *what's next*: every derived row in the same order as Home, no cap.
- **Content priority:** 1 rows by severity then age; 2 the online-only note (HOM-030). Rows are grouped by severity with `StateBadge` headings, not by type or owner.
- **Actions:** one primary: the top row's action. No filters that hide rows by "read" or "assigned"; a single filter by row type is allowed.
- **Data:** `useNeedsYou({limit: none})`.

#### HOM-S04 Today's queue

- **Purpose:** *what's next* for the day. Segments: Dispatches today, Returns today, Inspections, Repairs, Waiting for parts. Roles see only the segments they own (warehouse: first three; technician: last three; operations and owner: all).
- **Content priority:** 1 segment tabs with counts; 2 rows (type, subject, due, assignee label, state, "Overdue" tag); 3 the scope line (HOM-025).
- **Row:** one control opening the action (SA-S02). `Assigned to you` first; others show "Assigned to {name}" or "Not assigned yet".
- **Data:** `useWorkQueue(segment)`.

#### HOM-S05 Reports and exports

- **Purpose:** *what changed* over a period, as a file (RPT-03).
- **Content priority:** 1 "Export rentals" card with the one primary "New export" and a note on what the file contains; 2 Recent exports `DataTable` (created, filters, rows, status, expiry, Download); 3 retention note "Files are kept for 7 days".
- **Actions:** primary "New export" (opens S06). Download is a secondary row action.
- **Data:** `export.list`. Command: none from this screen directly.

#### HOM-S06 Export dialog

- **Fields:** 1 date range (required, org calendar dates); 2 customer (optional, search); 3 asset (optional, scan or search); 4 "Include money columns" checkbox, default off, shown only with `finance.read`; 5 header language (My language / English); 6 live estimate "About 4,812 rows".
- **Primary:** "Prepare export". After submit the dialog shows progress and then "Download".
- **Dialog states:** Estimating · Ready to prepare · Too large (primary disabled, advice to narrow the range) · Preparing (progress) · Ready (Download) · Failed.

```
Web S06 (dialog 560px)
┌ Export rentals ─────────────────────────────────────────── ✕ ┐
│ One row per rental line. Includes only what you can see.      │
│ Rental dates *     [ 01 Oct 2026 ] to [ 31 Oct 2026 ]         │
│ Customer           [ Northwind Tech              ▾ ]          │
│ Asset              [ Any asset                   ▾ ]          │
│ Column names       (•) My language  ( ) English               │
│ [ ] Include money columns                                      │
│     Rate, deposit expected, deposit held, balance for each     │
│     rental. Ledger totals are owner only.                      │
│ About 4,812 rows                                              │
│                                  [ Cancel ] [ Prepare export ] │
└────────────────────────────────────────────────────────────────┘
After submit:  Preparing… ▓▓▓▓▓▓░░░░ 61%     →    [ Download ]
```

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Fleet tiles, Today tiles (S01, S02) | `Card` as link | `Card` pressable | `CountTile` (+ `.Caption`, `derived` variant, §5.y) | Whole tile is one link; icon + text; zero shown |
| Needs you rows (S01, S03) | `Card` list | — | `RecordList` web `inline` (§5.y), `StateBadge` `homeSeverity` | One primary action per row |
| Needs you rows (mobile) | — | FlashList | `RecordList`, `StateBadge` | Rows are one accessible element each; mobile shows approvals only in v1 (HOM-055) |
| Approval and extension sheets over Home | `Sheet`, `Dialog` | — | `ApprovalBanner` | RF-S08, SA-S04, EXN-S01 open over Home (HOM-051, HOM-052) |
| Checklist card in the Needs you slot | `Card` | — | `StateBadge` (`quiet`), `PrimaryActionBar` | Before activation (HOM-050) |
| Fix first, Next job card, My jobs (Today) | — | `Card`, FlashList | `RecordList`, `StatusChip`, `StateBadge` (`quiet` for normal rows) | HOM-053, HOM-057 |
| Count chips (Today) | — | `ToggleGroup` chips | `CountTile` (compact) | Filter in place; each count equals its rows (HOM-054) |
| Due back this week (S01) | `Card` list | `Card` list | `RecordList`, `OrgDate` | At most 5 rows |
| Work queue rows (S02, S04) | `Table` / `Card` list | FlashList | `RecordList`, `StatusChip`, `StateBadge`, `OrgDate` | Segment `Tabs` on web, segmented control on mobile |
| Freshness and offline | `Badge` text | — | `StaleLabel`, `OfflineBanner` | Numbers stay visible (HOM-028) |
| Loading, empty, error | — | — | `LoadingSkeleton`, `EmptyState`, `ErrorState` | First-run and all-clear variants |
| Scope line | text | text | — | `hom.scope.*` |
| Reports page (S05) | `Card`, TanStack Table | — | `DataTable`, `PrimaryActionBar` | Web only |
| Recent exports table (S05) | `Table`, `Badge` | — | `DataTable`, `StatusChip` | Status text + icon |
| Export dialog (S06) | `Dialog`, `Form`, `Calendar` in `Popover`, `Command` combobox, `Checkbox`, `RadioGroup`, `Progress` | — | `DateRangeField`, `ScanField`, `DisabledReason`, `PrimaryActionBar` | Money checkbox hidden without `finance.read` |
| Privacy request due row (X24, S01 and S03) | `Card` list row | — | `RecordList` web `inline`, `StateBadge` `homeSeverity` | HOM-058; one primary action "Open request" (LGL-S08); shows type, reference and due date only, no requester data (amended 2026-12-01, integration) |
| Download button | `Button` | — | — | Presigned URL, opens file |
| Header | — | Scan control (SHL-004) | — | Home header only |
| Scan button (Today, mobile) | n/a | RNR `Button` (icon + text), full width, 56dp, above the tab bar | `ScanSheet` | HOM-046; ink primary on Today only; hidden with the keyboard (amended 2026-10-30, design) |

Screen coverage: HOM-S01 ✓ HOM-S02 ✓ HOM-S03 ✓ HOM-S04 ✓ HOM-S05 ✓ HOM-S06 ✓ (all use the rows above).

### 6.4 States matrix

`n/a` = not applicable. Copy keys are in §6.5.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| HOM-S01 | `LoadingSkeleton` tiles and rows; `hom.fresh.syncing` before first checkpoint | `hom.home.firstRun`; before activation the checklist card holds the Needs you slot (HOM-050); an empty Needs you is the single line `hom.needs.empty` | n/a | tiles, rows, due back | `StaleLabel` `common.stale.lastUpdated`; warning past threshold | `OfflineBanner`; numbers kept; `hom.needs.moreOffline` | A row's own command shows "Saving…" | A row's own command shows `common.state.command.queued` | rows leave on next sync | n/a (no commands) | n/a | fleet tiles hidden without `report.read`; rows absent per type | n/a | `ErrorState` `hom.error.generic` |
| HOM-S02 | skeleton tiles or chips | `hom.queue.empty` per segment; Today with no jobs shows `hom.today.noJobs` above the Scan button | n/a | tiles and Next list | `StaleLabel` | `OfflineBanner`; works from replica | n/a | n/a | n/a | n/a | n/a | tiles absent for segments the role does not own | Start disabled on others' items: `hom.queue.notYours`; Scan (header and dock) disabled while the camera is denied: `shl.scan.denied` | `ErrorState` |
| HOM-S03 | skeleton rows | `hom.needs.empty` | `hom.needs.noType` | rows by severity | `StaleLabel` | `hom.needs.moreOffline` | as S01 | as S01 | as S01 | n/a | n/a | hidden for warehouse, technician | n/a | `ErrorState` |
| HOM-S01 and HOM-S03, X24 row (HOM-058) | row skeleton with the other Needs you rows | no row when no request is unresolved | `hom.needs.noType` when X24 is filtered out | `hom.row.privacyDue` + `hom.action.openRequest`, severity `info`, `warning` from 7 days before due | `StaleLabel` | omitted and listed in `hom.needs.moreOffline` (HOM-030) | n/a | n/a (read) | n/a | n/a | n/a | row absent for every role without `privacyRequest.manage` | n/a | row absent, other rows unaffected, `ErrorState` only if the whole read fails (amended 2026-12-01, integration) |
| HOM-S04 | skeleton rows | `hom.queue.empty` | `hom.queue.empty` | segment rows | `StaleLabel` | works from replica | n/a | n/a | n/a | n/a | n/a | segment tabs per role | Start disabled on others' items | `ErrorState` |
| HOM-S05 | table skeleton | `hom.reports.noExports` | n/a | recent exports | `StaleLabel` | read last list; "New export" disabled `common.offline.needsConnection` | status `queued`/`running` | n/a (online-only) | `ready` + Download | `EXPORT_EXPIRED` → `hom.error.exportExpired` | n/a | Reports hidden for warehouse, technician | New export disabled offline | `ErrorState` |
| HOM-S06 | "Counting…" | form with defaults | n/a | form + estimate | n/a | Prepare disabled `common.offline.needsConnection` | `hom.export.preparing` with progress | n/a (online-only) | `hom.export.ready` + Download | `EXPORT_TOO_LARGE` → `hom.error.exportTooLarge`; `FORBIDDEN` → `cmd.error.forbidden`; `VALIDATION_FAILED` per field; `RATE_LIMITED` → `cmd.error.rateLimited` | n/a | money checkbox hidden without `finance.read` | Prepare disabled until range valid and estimate under cap | `hom.export.failed` |

All sources on Home are reads, so Queued applies only to a user's own command on a row's subject (HOM-009). Export is online-only, so Queued is `n/a` on S05 and S06.

### 6.5 Copy

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `hom.home.title` | Home | Screen and tab title | 12 | — |
| `hom.home.dateLine` | {date} · {timezone} | Under the title | 40 | `date`, `timezone` |
| `hom.home.firstRun` | Add your first assets to see your fleet here. | `EmptyState` title (HOM-019) | 60 | — |
| `hom.home.firstRunAction` | Add or import assets | `EmptyState` action | 24 | — |
| `hom.fresh.syncing` | Getting your latest data… | Before first checkpoint (HOM-029) | 40 | — |
| `hom.tiles.available` | Available | Tile label | 16 | — |
| `hom.tiles.out` | Out | Tile label | 12 | — |
| `hom.tiles.reserved` | Reserved, next 7 days | Tile label | 28 | — |
| `hom.tiles.overdue` | Overdue | Tile label | 16 | — |
| `hom.tiles.inspectionRepair` | In inspection or repair | Tile label | 28 | — |
| `hom.tiles.derived` | Derived | Marker on Reserved and Overdue | 12 | — |
| `hom.tiles.partOfAvailable` | Part of Available | Caption | 24 | — |
| `hom.tiles.partOfOut` | Part of Out | Caption | 16 | — |
| `hom.tiles.split` | {inspection} in inspection · {repair} in repair | Caption | 44 | `inspection`, `repair` (numbers) |
| `hom.tiles.withVendor` | {count} with a vendor | Caption (HOM-005) | 28 | `count` |
| `hom.tiles.fleetLine` | {total, plural, one {# unit} other {# units}}: {available} available, {out} out, {inspectionRepair} in inspection or repair, {notInFleet} not in fleet (retired {retired}, lost {lost}) | Reconciliation line (HOM-002) | 140 | `total` plural, others numbers |
| `hom.scope.assigned` | Counts cover only the work assigned to you. | Technician scope line (HOM-025) | 56 | — |
| `hom.scope.workspace` | Counts include all work in your workspace. | Warehouse scope line | 56 | — |
| `hom.needs.title` | Needs you | Section title | 16 | — |
| `hom.needs.hint` | Worked out from current records. A row goes away when it is resolved. | Under the title | 80 | — |
| `hom.needs.empty` | Nothing needs you right now. | All clear (HOM-019) | 36 | — |
| `hom.needs.showAll` | Show all | Link; no number | 14 | — |
| `hom.needs.noType` | No rows of this type. | Filtered empty | 30 | — |
| `hom.needs.moreOffline` | Some items need a connection: {list}. | HOM-030 | 70 | `list` |
| `hom.severity.attention` | Needs attention | Badge text | 20 | — |
| `hom.severity.warning` | Check soon | Badge text | 16 | — |
| `hom.severity.info` | For your information | Badge text | 24 | — |
| `hom.row.overdue` | {count, plural, one {# unit} other {# units}} overdue | X01 title | 36 | `count` plural |
| `hom.row.overdue.ctx` | {customer} · {rental} · {days, plural, one {# day} other {# days}} late | X01 context | 70 | `customer`, `rental`, `days` |
| `hom.row.approvals` | {count, plural, one {# approval waiting for you} other {# approvals waiting for you}} | X02 | 50 | `count` plural |
| `hom.row.request.extension` | Date request: {rental} | X03 | 36 | `rental` |
| `hom.row.request.fault` | Fault report: {asset} | X03 | 36 | `asset` |
| `hom.row.actionOverdue` | {type} overdue: {subject} | X04; `type` is the action type name | 50 | `type`, `subject` |
| `hom.row.actionBlocked` | {type} blocked: {reason} | X05; `reason` from `action.blocked_reason` labels | 50 | `type`, `reason` |
| `hom.row.assigneeGone` | {type} has no assignee in the team | X06 (WSP-018) | 50 | `type` |
| `hom.row.commandRejected` | A change to {subject} was rejected | X07 | 50 | `subject` |
| `hom.row.aiProposals` | {count, plural, one {# AI proposal to review} other {# AI proposals to review}} | X08 | 50 | `count` plural |
| `hom.row.finding` | Possible {finding} on {asset}, needs your review | X09; AI wording rule | 70 | `finding`, `asset` |
| `hom.row.swap` | Replacement sent, old unit not collected: {asset} | X10 (§5.2 #6) | 60 | `asset` |
| `hom.row.atRisk` | Reservation at risk: {asset} is not available | X11 | 60 | `asset` |
| `hom.row.notice` | Notice not delivered: {noticeType} to {customer} | X12 | 70 | `noticeType`, `customer` |
| `hom.row.noContact` | No verified contact for {customer} | X13 | 50 | `customer` |
| `hom.row.vendorOverdue` | Vendor overdue: {asset} with {vendor} | X14 | 60 | `asset`, `vendor` |
| `hom.row.vendorDeclined` | {vendor} declined; {asset} is still with them | X15 | 60 | `vendor`, `asset` |
| `hom.row.vendorClaim` | {vendor} says {asset} is done: receive and verify | X16 | 60 | `vendor`, `asset` |
| `hom.row.vendorCheck` | A check on {asset} failed: decide next step | X17 | 60 | `asset` |
| `hom.row.vendorLink` | Vendor link for {asset} expires soon or is missing | X18 | 60 | `asset` |
| `hom.row.amountDue` | {count, plural, one {# customer has} other {# customers have}} an amount due | X19; amount shown as billed | 50 | `count` plural |
| `hom.row.wroteBack` | Customer wrote back, needs response | X20; no number, no text | 40 | — |
| `hom.row.callbacks` | {count, plural, one {# callback to make} other {# callbacks to make}} | X21 | 40 | `count` plural |
| `hom.row.rentNotPosted` | Rent not posted for {rental} since {date} | X22 (HOM-047); no amount | 50 | `rental`, `date` |
| `hom.action.createCollect` | Create COLLECT | Primary (X01) | 20 | — |
| `hom.action.openCollect` | Open COLLECT | Primary when one exists | 20 | — |
| `hom.action.review` | Review | Primary (X02, X03, X08, X09) | 12 | — |
| `hom.action.open` | Open | Primary (X04, X05, X07) | 12 | — |
| `hom.action.reassign` | Reassign | Primary (X06) | 14 | — |
| `hom.action.openReplacement` | Open replacement | Primary (X10) | 20 | — |
| `hom.action.chooseUnit` | Choose another unit | Primary (X11) | 24 | — |
| `hom.action.openNotice` | Open notice | Primary (X12) | 16 | — |
| `hom.action.verifyContact` | Verify contact | Primary (X13) | 18 | — |
| `hom.action.openVendorJob` | Open vendor job | Primary (X14..X18) | 20 | — |
| `hom.action.openReceivables` | Open amounts due | Primary (X19) | 20 | — |
| `hom.action.openConversation` | Open conversation | Primary (X20) | 20 | — |
| `hom.action.openCalls` | Open calls | Primary (X21) | 14 | — |
| `hom.due.title` | Due back this week | Panel title | 24 | — |
| `hom.due.units` | {count, plural, one {# unit} other {# units}} · {date} | Row meta | 30 | `count` plural, `date` |
| `hom.due.openList` | Open due list | Link | 20 | — |
| `hom.today.dispatches` | Dispatches today | Tile (web) or count chip (mobile, HOM-054) | 22 | — |
| `hom.today.returns` | Returns today | Tile | 20 | — |
| `hom.today.inspection` | In inspection | Warehouse tile; read-only queue | 18 | — |
| `hom.today.inspections` | Inspections | Technician tile | 16 | — |
| `hom.today.repairs` | Repairs | Technician tile | 12 | — |
| `hom.today.parts` | Waiting for parts | Technician tile | 20 | — |
| `hom.queue.title` | Today's work | S04 title | 20 | — |
| `hom.queue.next` | Next | Section | 8 | — |
| `hom.queue.nextUp` | Next up | Technician section | 12 | — |
| `hom.queue.mine` | Assigned to you | Row label | 18 | — |
| `hom.queue.assignedTo` | Assigned to {name} | Row label | 30 | `name` |
| `hom.queue.unassigned` | Not assigned yet | Row label | 20 | — |
| `hom.queue.overdueTag` | Overdue | Row tag | 12 | — |
| `hom.queue.notYours` | This is assigned to someone else. You can look but not start it. | `DisabledReason` | 70 | — |
| `hom.queue.empty` | Nothing in this list. | Empty | 30 | — |
| `hom.queue.start` | Start {type} {subject} | S02 primary on web; secondary in the Next job card on mobile (amended 2026-10-30, design) | 36 | `type`, `subject` |
| `hom.today.title` | Today | Mobile tab and screen title (HOM-053) | 8 | — |
| `hom.today.scan` | Scan a laptop | Primary on Today (HOM-046) | 20 | — |
| `hom.today.fixFirst` | Fix first | Section; links to Waiting to send | 14 | — |
| `hom.today.approvals` | Needs your approval | Section (HOM-055) | 22 | — |
| `hom.today.nextJob` | Next job | Card title | 12 | — |
| `hom.today.myJobs` | My jobs | Section | 12 | — |
| `hom.today.group` | {group, select, overdue {Overdue} today {Today} other {Later}} · {count} | Group heading | 20 | `group`, `count` |
| `hom.today.team` | Team today | Read-only section | 14 | — |
| `hom.today.noJobs` | No jobs for you today. | Empty | 30 | — |
| `hom.row.markReady` | {count, plural, one {# laptop passed inspection} other {# laptops passed inspection}} · Mark ready | X23 (HOM-056) | 50 | `count` |
| `hom.action.markReady` | Mark ready | X23 action | 12 | — |
| `hom.row.approvals.solo` | Only you can approve this. A reason is needed. | X02 line for a solo-eligible owner's own item (HOM-013) | 50 | — |
| `hom.row.privacyDue` | {type} request {reference} · due {date} | X24 (HOM-058); no requester data | 50 | `type`, `reference`, `date` |
| `hom.action.openRequest` | Open request | X24 action | 16 | — |
| `hom.home.greeting` | Good morning, {name} | S01 greeting line (HOM-049) | 30 | `name` |
| `hom.setup.slot` | Finish setting up | Heading of the checklist card in the Needs you slot (HOM-050) | 24 | — |
| `hom.reports.title` | Reports | S05 title; sidebar uses `shl.nav.reports` | 12 | — |
| `hom.reports.noExports` | No exports yet. Prepare your first one. | First run | 50 | — |
| `hom.reports.retention` | Files are kept for 7 days. | Note (HOM-040) | 36 | — |
| `hom.export.card` | Export rentals | Card title | 20 | — |
| `hom.export.new` | New export | Primary | 14 | — |
| `hom.export.title` | Export rentals | Dialog title | 20 | — |
| `hom.export.note` | One row per rental line. Includes only what you can see. | Dialog note | 70 | — |
| `hom.export.range` | Rental dates | Field | 16 | — |
| `hom.export.customer` | Customer | Field | 12 | — |
| `hom.export.asset` | Asset | Field | 10 | — |
| `hom.export.anyAsset` | Any asset | Placeholder | 14 | — |
| `hom.export.headers` | Column names | Field | 16 | — |
| `hom.export.headersMine` | My language | Radio | 14 | — |
| `hom.export.headersEnglish` | English | Radio | 10 | — |
| `hom.export.money` | Include money columns | Checkbox; only with `finance.read` | 26 | — |
| `hom.export.moneyOps` | Rate, deposit expected, deposit held and balance for each rental. Ledger totals are owner only. | Helper for operations | 100 | — |
| `hom.export.moneyOwner` | Adds charges billed and payments collected per rental. | Helper for owner | 70 | — |
| `hom.export.estimate` | About {count, plural, one {# row} other {# rows}} | Live estimate | 30 | `count` plural |
| `hom.export.submit` | Prepare export | Primary | 18 | — |
| `hom.export.preparing` | Preparing… {percent}% | Progress | 24 | `percent` |
| `hom.export.ready` | Your export is ready | Status | 30 | — |
| `hom.export.download` | Download | Button | 12 | — |
| `hom.export.failed` | We couldn't prepare this export. Try again. | `failed` | 50 | — |
| `hom.error.exportTooLarge` | This export has too many rows. Narrow the dates or pick a customer or asset. | `EXPORT_TOO_LARGE` | 90 | — |
| `hom.error.exportExpired` | This export has expired. Prepare a new one. | `EXPORT_EXPIRED` | 56 | — |
| `hom.error.exportNotReady` | This export isn't ready yet. | `EXPORT_NOT_READY` | 40 | — |
| `hom.error.generic` | Something went wrong. Try again. | Fallback | 40 | — |

Rules: sentence case; state only verified facts; AI wording is "Possible …, needs your review"; no string concatenation; plan for 40% text expansion (Hindi). Error copy reuses the CMD error-code copy keys where the code is shared. Row `type`, `subject` and `reason` are filled from the owning specs' label maps, in the user's locale.

### 6.6 Accessibility checklist

| Check | HOM-S01 | HOM-S02 | HOM-S03 | HOM-S04 | HOM-S05 | HOM-S06 |
|---|---|---|---|---|---|---|
| Focus order defined | ✓ (title → plan banner → Needs you → tiles → Due back) | ✓ (header → Fix first → Next job → chips → My jobs → Scan button) | ✓ (title → rows) | ✓ (segment tabs → rows) | ✓ (heading → New export → table) | ✓ (trapped in dialog; first field = date range) |
| Keyboard path (web): all actions without a mouse | ✓ (tile and row are links; Enter) | ✓ | ✓ | ✓ (arrow keys between tabs) | ✓ (row → Download) | ✓ (Esc closes) |
| Accessible names / labels | ✓ (tile: "{label}: {count}", `common.count.label`; row: severity + title + action) | ✓ | ✓ | ✓ | ✓ | ✓ (estimate announced) |
| Polite live region for status and errors | ✓ (stale and offline changes; no chatter on tick) | ✓ | ✓ | ✓ | ✓ (export status change) | ✓ (progress, errors, "ready") |
| Touch targets ≥ 48dp mobile / ≥ 24px web, 44px primary | ✓ | ✓ (rows ≥ 48dp) | ✓ | ✓ | ✓ | ✓ |
| Tokens only; never colour alone (severity and derived labels have icon + text) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Reduced motion | ✓ (no count-up animation) | ✓ | ✓ | ✓ | ✓ (static progress) | ✓ |
| 200% text without clipping | ✓ (tiles wrap to 2 columns; row text wraps) | ✓ | ✓ | ✓ | ✓ (table scrolls horizontally) | ✓ |
| Errors associated with fields | n/a | n/a | n/a | n/a | n/a | ✓ (range, customer, asset) |
| Scan / signature alternatives | n/a | ✓ (the Scan button opens the sheet with manual serial entry, SHL-004, HOM-046; on web the header Scan does) | n/a | n/a | n/a | ✓ (asset by search as well as scan) |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| HOM-S01 | Needs you full width, then 5 tiles in a row, then Due back | same | tiles 3 + 2; one column | tiles 2 per row; stacked | n/a | tiles 2 per row; rows stacked | tiles 2 per row (3 + 2 on wide phones) |
| HOM-S02 | 3 tiles; Next list beside (mobile Today: one column) | same | one column | one column | n/a | 3 tiles shrink to 1 column of tiles with 48dp rows; Scan dock 56dp full width above the tab bar | 3 tiles in a row; Scan dock full width |
| HOM-S03 | One column, 880px max | same | same | full width | n/a | full width rows | full width rows |
| HOM-S04 | Segment tabs; table | same | cards | cards | n/a | cards; tabs scroll | cards |
| HOM-S05 | Card + table, 960px max | same | table hides "Rows" | stacked list | n/a | n/a (web only) | n/a |
| HOM-S06 | Dialog 560px | same | same | full-screen sheet | n/a | n/a | n/a |

### 6.8 Offline and permission variants

| Screen | Works offline? | "Needs connection" actions | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| HOM-S01 | Yes (replica); online-only rows omitted with a note | none (navigation only) | full | full (rows they may act on) | hidden (sees S02) | hidden (sees S02) |
| HOM-S02 | Yes (replica); the Scan button works offline; mark ready and approvals need a connection | none | hidden (sees S01) | hidden (sees S01) | full (work queue) | full (own INSPECT and REPAIR) |
| HOM-S03 | Yes (replica); online-only rows omitted with a note | none | full | full | hidden | hidden |
| HOM-S04 | Yes (replica) | none | read-only | read-only | full (start own items) | full (start own items) |
| HOM-S05 | Last list only | New export, Download | full | full | hidden | hidden |
| HOM-S06 | No | Prepare export | full (ledger group) | full (rental-level group only) | hidden | hidden |

### 6.9 Instrumentation

`home_opened` (role), `tile_opened` (tile), `needs_row_opened` (row type, severity; no ids), `needs_show_all`, `queue_segment_opened`, `export_requested` (filters used, money on/off, row-count bucket), `export_downloaded`, `export_failed`. These feed weekly business activity (PRD §8.1). No customer names, serials or file contents.

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| HMT-001 | integration | **Given** 412 units across the six stored states **when** `home.tiles` runs **then** Available + Out + In inspection or repair + retired + lost equals 412, every unit is in exactly one bucket, and the reconciliation line shows the same numbers. | HOM-001, HOM-002 |
| HMT-002 | unit | **Given** a generated table of `asset.state` × reservation × rental-line end date **when** the bucket predicate runs **then** Reserved is true only for `available` units, Overdue only for `out` units, and neither adds to any stored bucket. | HOM-003, HOM-004 |
| HMT-003 | integration | **Given** held reservations starting today, today+6, today+7 and yesterday (org date) **when** Reserved is counted **then** the first two count, the others do not; units with two reservations count once. | HOM-004 |
| HMT-004 | integration | **Given** a unit in `repair` with custodian `vendor` **when** the tiles run **then** it is in In inspection or repair and in the "with a vendor" caption. **Given** the alternative fixture where the vendor-held unit is stored `out` **then** it follows that stored state with no code change. | HOM-005 |
| HMT-005 | integration | **Given** 5,000 units **when** each tile number is compared with the asset list count for that tile's filter, before and after mark-ready, reserve, dispatch, return and a role change **then** each tile number equals its drill-down count every time. | HOM-006 |
| HMT-006 | e2e-web | **Given** the owner on S01 **when** each tile is opened **then** the asset list shows the matching filter chips and a header count equal to the tile; retired units stay hidden unless asked. | HOM-006, HOM-007 |
| HMT-007 | e2e-mobile | **Given** an operations user on mobile **when** each tile is tapped **then** the asset list opens filtered and its count equals the tile. The Overdue tile has the attention icon and text when above zero, and a zero tile still shows `0`. | HOM-006, HOM-007 |
| HMT-008 | integration | **Given** warehouse and technician users **when** `home.tiles` is requested **then** the call returns `FORBIDDEN` and the UI shows no fleet tiles. | HOM-007, HOM-022, HOM-023 |
| HMT-009 | integration | **Given** the migrations and the SDK **when** the schema and API are inventoried **then** no table, column or route stores a row, dismissal, read state, assignee or snooze for Home, and Home mount sends no command. | HOM-008, HOM-010 |
| HMT-010 | integration | **Given** an overdue unit, a pending approval and an unassigned action **when** the unit is returned, the approval decided and the action reassigned **then** each row disappears at the next evaluation. **Given** the user's own queued command on a subject **then** the row shows `Queued` until synced. | HOM-009 |
| HMT-011 | e2e-web | **Given** one fixture per row type X01..X21 **when** each row's control is activated **then** exactly one primary action exists per row, navigation lands on the destination in Appendix A, and the network log shows no command from Home. **Amended 2026-10-29, Wave 7:** the fixtures include X22, which opens RBS-S01 in RF-S09. | HOM-010, HOM-011 |
| HMT-012 | integration | **Given** fixtures for every catalogue type and the four roles **when** `home.needsYou` runs **then** each role gets exactly the types its source permission allows (generated role × type table), and no type outside Appendix A is ever returned. **Amended 2026-10-29, Wave 7:** X22 is returned to the owner only. | HOM-011, HOM-045 |
| HMT-013 | unit | **Given** the `hom.` catalogue **when** the copy lint runs **then** AI-sourced rows use "Possible …, needs your review", no key concatenates strings, and no key contains a number for X20. | HOM-011, HOM-018 |
| HMT-014 | integration | **Given** 20 rows of mixed severity and age **when** Home renders **then** it shows 6 in severity then age order, "Show all" opens S03 with all 20, and no count of rows appears on either screen. | HOM-012, HOM-017 |
| HMT-015 | integration | **Given** operations proposes a deposit adjustment above the owner-only threshold and a second one inside policy **when** each of owner, the proposer and a second operations user loads Home **then** the proposer sees neither, the second operations user sees only items policy lets them approve, and the owner sees both. | HOM-013 |
| HMT-016 | integration | **Given** an overdue line with an open COLLECT, and a vendor assignment that is both overdue and declined **when** rows are built **then** the line has one X01 row ("Open COLLECT") and no X04 row, and the vendor job has one row. | HOM-014 |
| HMT-017 | integration | **Given** an action reassigned to someone else, a role downgraded from operations to warehouse, and an erased contact **when** Home re-evaluates **then** the rows vanish with no placeholder, and a stale deep link opens the identical 404 variant without echoing the id. | HOM-015 |
| HMT-018 | e2e-web | **Given** six rentals with units due in days 0..8 **when** S01 loads **then** Due back this week shows at most 5 rows ordered by date, excludes day 7+, and "Open due list" opens GP-S06. | HOM-016 |
| HMT-019 | integration | **Given** the Home DOM and tab tree on web and mobile **when** scanned **then** there is no bell, inbox, unread count, badge on Home, total row count or event list, and More carries only the sync count. | HOM-017 |
| HMT-020 | integration | **Given** messaging disabled **then** X20 does not exist. **Given** it enabled and a customer reply with no later outbound message **then** one row exists for that rental with no text, sender or number; **when** staff reply **then** the row disappears. Same gate for X21. | HOM-018 |
| HMT-021 | e2e-web | **Given** an organization with zero assets **then** Home shows the first-run `EmptyState` with one action. **Given** assets and nothing to resolve **then** it shows "Nothing needs you right now" with the last-updated time. **Amended 2026-10-30, design:** as one collapsed line with no empty card. | HOM-019 |
| HMT-022 | e2e-web | **Given** the owner **when** Home loads **then** order is tiles, Needs you, Due back this week. **Amended 2026-10-30, design:** the order is greeting and freshness, plan banner, Needs you, tiles, Due back this week. | HOM-020, HOM-049 |
| HMT-023 | e2e-web | **Given** an operations user **when** Home loads **then** order is Today strip, Needs you (only rows they may act on), Due back, fleet tiles; owner-only rows (X19) are absent. **Amended 2026-10-30, design:** the order is greeting, Needs you, Today strip with the fleet as one ledger line, Due back. | HOM-021, HOM-049 |
| HMT-024 | e2e-mobile | **Given** a warehouse user, offline **when** Home opens **then** it shows Dispatches today, Returns today and In inspection from the replica, a Next list with their own items first, no money and no customer contact, and Scan in the header. **Amended 2026-10-30, design:** mobile shows Today (HOM-053): chips, the Next job card and the Scan button, with no header Scan. | HOM-022, HOM-028, HOM-053 |
| HMT-025 | e2e-mobile | **Given** a technician **when** Home opens **then** there are 4 tabs, three tiles (Inspections, Repairs, Waiting for parts), a Next up list of only their assigned INSPECT and REPAIR actions, and the scope line "Counts cover only the work assigned to you." **Amended 2026-10-30, design:** on mobile the tabs are Today and More and the tiles are count chips. | HOM-023, HOM-025, HOM-054 |
| HMT-026 | integration | **Given** a mix of DELIVER, COLLECT, RETURN, INSPECT, REPAIR and blocked actions **when** each role opens the segments **then** each tile number equals the number of rows in its HOM-S04 segment, overdue items are tagged not hidden, and a technician's segments hold only their own items. | HOM-024 |
| HMT-027 | integration | **Given** a technician whose sync scope holds 3 of 40 org actions **when** counts are computed **then** they equal 3, no other action leaks into any count or row, and the scope line is shown. | HOM-025, HOM-044 |
| HMT-028 | integration | **Given** each role **when** the shell mounts Home **then** the `home-and-reports` slot is used, the shell contains no role-specific Home markup, and the routes of §4.3 resolve for the roles that may open them. | HOM-026 |
| HMT-029 | integration | **Given** 5,000 units and 500 open actions on the reference mid-range Android **when** Home renders 50 times **then** p95 is at most 300 ms, and the query plans use indexes with no row filtering in JavaScript. | HOM-027 |
| HMT-030 | e2e-mobile | **Given** a device offline for 3 hours **when** Home opens **then** the last synced numbers show with `StaleLabel` and `OfflineBanner`, never zeros. | HOM-028 |
| HMT-031 | e2e-mobile | **Given** a fresh install mid-first-sync **when** Home opens **then** `LoadingSkeleton` shows, no partial total appears, and numbers appear only after the first full checkpoint. | HOM-029 |
| HMT-032 | e2e-web | **Given** the owner offline with a bounced notice and an amount due **when** Home loads **then** X12 and X19 are omitted and one line "Some items need a connection: delivery problems, amounts due." shows; **when** back online **then** both rows appear. **Amended 2026-10-29, Wave 7:** with a period not posted for 2 days, X22 is also omitted offline and named in the line. | HOM-030, HOM-047 |
| HMT-033 | unit | **Given** an injected clock, org timezone Asia/Kolkata and a device set to UTC, then Dubai **when** time crosses 23:59:59 → 00:00:00 IST **then** a unit whose line ended that day becomes overdue at exactly that instant, whatever the device timezone. | HOM-031, HOM-032 |
| HMT-034 | e2e-mobile | **Given** the app open across org midnight, and again when returned to the foreground after it **when** the clock passes **then** Overdue, Due today and Due this week re-evaluate without a manual refresh. | HOM-031 |
| HMT-035 | integration | **Given** org timezone changed from Asia/Kolkata to Asia/Dubai **when** Home re-evaluates **then** overdue and due-today change accordingly, and no stored rental or action date changes. | HOM-032 |
| HMT-036 | e2e-mobile | **Given** each of the 7 locales **when** Home, Needs you and the queue render **then** all labels are translated, counts and serials use Latin digits, plurals are correct, and Hindi at 140% length does not clip. | HOM-033 |
| HMT-037 | unit | **Given** the `hom.` namespace **when** the catalogue check runs **then** every key exists in all 7 locales, every ICU message parses, and every placeholder is present in every locale. | HOM-033 |
| HMT-038 | integration | **Given** owner, operations, warehouse and technician **when** each sends `export.request` **then** owner and operations get a job; warehouse and technician get `FORBIDDEN` with a denied-attempt audit. **When** an 11th request is made within an hour, or a 3rd while 2 are active, **then** `429 RATE_LIMITED`. | HOM-034, HOM-041 |
| HMT-039 | integration | **Given** a customer ID of org B, a missing date range, an inverted range and a 6-year range **when** each is requested by a user of org A **then** `404 NOT_FOUND`, `VALIDATION_FAILED` ×3, and no B data in any response. | HOM-035, HOM-044 |
| HMT-040 | integration | **Given** money columns **when** the owner exports **then** rental-level and ledger groups appear; **when** operations exports **then** only the rental-level group appears, and rental-level amounts sit on each rental's first line only; **when** operations requests a ledger column through the API **then** `FORBIDDEN`; **default** is no money columns. | HOM-036 |
| HMT-041 | integration | **Given** filters matching 200,000 and 200,001 rows **when** estimated and requested **then** the first succeeds and the second returns `422 EXPORT_TOO_LARGE` at both steps. | HOM-037 |
| HMT-042 | integration | **Given** a 100,000-row dataset with concurrent writes **when** the export runs, the worker is killed mid-way and restarted, and the same `export_id` is submitted twice **then** the file has exactly the snapshot's rows with no duplicate or missing row, only one job exists, progress is reported, and peak memory stays under the job limit. | HOM-038 |
| HMT-043 | integration | **Given** a job forced to fail **when** the status is read and a download is attempted **then** the status is `failed`, no file is served, and a retry creates a new `export_id`. | HOM-038 |
| HMT-044 | unit | **Given** cells beginning `=`, `+`, `-`, `@`, tab and CR, commas, quotes, newlines and Devanagari text, and amounts such as 123456789012 paise **when** the CSV is written **then** the BOM and RFC 4180 quoting are correct, injection cells are neutralized, dates are ISO 8601 with the org offset, money is exact to two decimals with no floating point, and digits are Latin in `hi-IN` and `bn-IN`. | HOM-039 |
| HMT-045 | integration | **Given** a ready export **then** its key is under the org prefix and the URL expires in 5 minutes; **when** 7 days pass **then** status is `expired` and download returns `410 EXPORT_EXPIRED`; **and** no email, notice or push row was created for it. | HOM-040 |
| HMT-046 | integration | **Given** a request, a download and a denied request **when** the audit log is read **then** three entries exist with filters and column groups, and none contains row content. | HOM-041 |
| HMT-047 | integration | **Given** a ready file **when** the requester is removed, or loses `finance.read` after building a money export, **then** download returns `FORBIDDEN`; before ready, `409 EXPORT_NOT_READY`; for an org B user, `404 NOT_FOUND`. | HOM-042, HOM-044 |
| HMT-048 | e2e-web | **Given** the operations user on Reports **when** the dialog opens **then** the estimate updates, the money checkbox is off and its helper names the rental-level group, progress shows, Download appears; **offline** Prepare is disabled with "Needs connection"; **on mobile** no Reports item exists. | HOM-043 |
| HMT-049 | integration | **Given** orgs A and B with identical shapes **when** every Home read, export job and file is exercised by a user of A, with the `org_id` filter removed **then** zero rows of B return and no new sync stream exists. | HOM-044 |
| HMT-050 | integration | **Given** an operations user with Home open **when** an owner makes them warehouse, then removes them **then** at the new sync scope the fleet tiles and approval rows drop, and their next `export.request` is `FORBIDDEN`. | HOM-045 |
| HMT-051 | e2e-web | **Scenario #6.** **Given** an approved REPLACE with the new unit acknowledged and the old unit not scanned in **when** Home loads at any time until `return.scanIn` of the old unit **then** X10 "Replacement sent, old unit not collected" shows (attention once the COLLECT is past due) and opens the planner; **when** the old unit is scanned in, or marked lost, **then** the row disappears. | HOM-009, HOM-011 |
| HMT-052 | a11y | **Given** S01..S06 on web and mobile **when** axe runs and text is scaled to 200% **then** there are no violations and no clipping; tiles are spoken "{label}: {count}", and a stale change is announced once. | HOM-007, HOM-019, HOM-028 |
| HMT-053 | visual | **Given** the tiles and rows in light and dark, in `en-IN` and `hi-IN` **when** compared **then** severity and derived labels show icon and text, never colour alone, and layout holds at 40% expansion. | HOM-003, HOM-033 |
| HMT-054 | e2e-mobile | **Given** warehouse and technician **when** mobile Home opens **then** a full-width Scan button of at least 56dp sits directly above the tab bar and below "Start", the header Scan control is still present, both open the `ScanSheet` in lookup `single` mode with manual serial entry, the dock works offline, hides while the keyboard is open, and Home still has exactly one primary action. **Given** owner and operations Home, Needs you, Today's queue and web **then** no Scan dock is shown. | HOM-046, HOM-022, HOM-023 |
| HMT-055 | a11y | **Given** HOM-S02 with a screen reader and at 200% text **when** it is walked **then** the dock is reached after the Next list, is labelled "Scan", stays at least 56dp, covers no list row, and the camera-denied state disables it with `shl.scan.denied` as visible text. **Amended 2026-10-30, design:** the Scan button is the primary (ink) and follows the Next job card and My jobs. | HOM-046 |
| HMT-056 | visual | **Given** HOM-S02 for warehouse and technician at 360dp and 412dp, light and dark, `en-IN` and `ta-IN` **when** snapshots are taken **then** the dock, the Start action and the tab bar do not overlap or clip and match the baselines. **Amended 2026-10-30, design:** the Scan button, the Next job card and the tab bar do not overlap or clip. | HOM-046 |
| HMT-057 | integration | **Given** a rental with one billing period whose start date was 2 days ago and no charge, and another whose period started today **when** the owner, operations, warehouse and technician load Needs you online **then** only the owner gets one X22 row naming the first rental and the period start, with no amount; **when** the job posts the period **then** the row disappears at the next evaluation; **offline** it is omitted (HOM-030). (Wave 7) | HOM-047, HOM-030 |
| HMT-058 | integration | **Given** posted rent, period, `tax` and late-fee charges, a reversal, a deposit and an estimated amount **when** the owner exports `posted_charges` for a `posted_on` range **then** the file has one row per charge and per reversal with the Appendix B.2 columns, the reversal negative with `reverses_entry_id`, period dates on period charges, and no deposit, estimate or scheduled row; operations and a user without `finance.read` full get `FORBIDDEN`; the BOM, quoting, injection neutralisation, 200,000-row cap, 5-minute URL and 7-day expiry of HOM-037..042 hold. (Wave 7) | HOM-048 |
| HMT-059 | integration | **Given** a first `posted_charges` export with "not exported before" on **when** a second export of an overlapping range runs **then** it contains only entries not in the first; with the filter off it contains all; the export log is append-only and the ledger row count is unchanged; a failed export writes no log rows. (Wave 7) | HOM-048 |
| HMT-060 | e2e-web | **Given** the owner and an operations user with and without any Needs you rows **when** Home loads **then** the owner sees greeting and freshness, the plan banner, Needs you, the fleet tiles and Due back in that order, operations sees greeting, Needs you, the Today strip with a one-line fleet and Due back, and an empty Needs you is one line, not a card; rows stay derived with no dismiss control. (2026-10-30, design) | HOM-049, HOM-008 |
| HMT-061 | e2e-web | **Given** a not-yet-activated organization with assets, and another with none **when** the owner opens Home **then** the grouped checklist card sits in the Needs you slot and the slot returns to Needs you after activation; with no assets the first-run `EmptyState` supplies the primary and the card shows its next step as a link. (2026-10-30, design) | HOM-050, HOM-019 |
| HMT-062 | e2e-web | **Given** an EXTEND action in `requested` **when** the owner opens its X03 row **then** the extension dialog opens over Home preset with the request, Home stays underneath, and the row leaves on the next sync once the request is proposed, declined or cancelled. (2026-10-30, design) | HOM-051, HOM-009 |
| HMT-063 | e2e-web | **Given** a pending charge and an action approval, one proposed by the viewer **when** the owner opens each approval row **then** the review (RF-S08, SA-S04) opens as a sheet over Home, closing returns to the same scroll position, the proposer's own item shows no Approve, Home itself sends no command (HMT-009), and one approval posts exactly one `charge_posted` or one approval event. (2026-10-30, design) | HOM-052, HOM-013, HOM-010 |
| HMT-064 | e2e-mobile | **Given** each role on a phone, online and offline **when** Today opens **then** it shows header, Fix first (when a command was not accepted), Needs your approval (owner, operations), the Next job card with Start or Continue as secondary, My jobs grouped Overdue, Today, Later, Team today read-only and the scope line, all from the replica; Start sends `action.start` only when needed and opens the job's step; there is no Actions tab and the first tab is labelled Today. (2026-10-30, design) | HOM-053, HOM-022, HOM-023, HOM-026 |
| HMT-065 | e2e-mobile | **Given** Today with jobs in several segments **when** a count chip is tapped **then** the list filters in place, each chip's count equals its rows (the HMT-026 invariant), a second tap clears the filter, and a screen reader hears "{label}: {count}". (2026-10-30, design) | HOM-054, HOM-024 |
| HMT-066 | e2e-mobile | **Given** an owner and an operations user with approvals of several kinds **when** Today opens **then** Needs your approval lists action approvals and deposit deductions, omits pending charges and vendor costs, shows no fleet tiles, Due back or full Needs you, opens each review online only ("Needs connection" offline), and a proposer sees no Approve on their own item. (2026-10-30, design) | HOM-055, HOM-013 |
| HMT-067 | integration | **Given** a technician, an operations user and a warehouse user, with 3 passed inspections **when** Home and Today are read online and offline **then** X23 "3 laptops passed inspection · Mark ready" shows for the users who hold `inspection.markReady` (technician only for their own INSPECT), not for warehouse, is omitted offline and listed in "Some items need a connection", and leaves once the units are marked ready. (2026-10-30, design) | HOM-056, HOM-030 |
| HMT-068 | visual | **Given** Today and Home rows with on-time, synced, assigned and passed items and with overdue, not-accepted and blocked items **when** snapshots are taken in light and dark **then** normal rows carry the `quiet` stamp with icon and text and no tint, and only the exceptions carry state colour. (2026-10-30, design) | HOM-057 |
| HMT-069 | e2e-mobile | **Given** Today and every other mobile screen **when** each renders **then** Scan a laptop is the ink primary only on Today, no other primary competes with it, Start is secondary in the Next job card, the header has no Scan control on Today, and the Scan button hides while the keyboard is open and works offline. (2026-10-30, design) | HOM-046, HOM-053 |
| HMT-070 | integration | **Given** an org with one owner and one warehouse user, and four pending items proposed by the owner (an action approval, a charge, a deposit adjustment and a vendor cost) **when** the owner loads Needs you online **then** X02 counts all four, carries `hom.row.approvals.solo`, and "Review" opens each item's review (SA-S04, RF-S08, GP-S11, VEN-S10), whose Approve asks for the reason; on mobile Today "Needs your approval" lists the action and the deposit adjustment (GP-S13) and not the charge or the vendor cost (HOM-055). **Given** a second owner accepts an invite **then** at the next evaluation the first owner's own items leave their list and appear for the second owner without the solo line, and an approval sent with `soloApproval` from a stale screen is answered `FORBIDDEN` without `solo_eligible`. **Given** an operations proposer **then** they never see their own items. Warehouse sees no X02; a user of org B sees nothing. (amended 2026-12-01, integration) | HOM-013, HOM-052, HOM-055 |
| HMT-071 | integration | **Given** two unresolved privacy requests routed to org A, one due in 20 days and one due in 3 days, one resolved request, and one request in the platform queue **when** the owner of A loads Needs you online **then** two X24 rows show, the first `info` and the second `warning`, each with type, reference and due date and no requester name, email, relation or details text; "Open request" opens LGL-S08; operations, warehouse and technician get no X24; the owner of org B gets none of A's; **offline** X24 is omitted and named in "Some items need a connection"; **when** a request is resolved **then** its row disappears at the next evaluation. (amended 2026-12-01, integration) | HOM-058, HOM-030 |

Tests cover the happy path and every failure path (HMT-038..047), offline (HMT-024, 030, 032, 048), a revoked permission (HMT-047, 050), tenant isolation (HMT-027, 039, 047, 049), §5.2 scenario #6 (HMT-051) and the UI states of §6.4 (HMT-021, 029..032, 052).

Tools: Vitest, Testcontainers, Playwright (web), Maestro (mobile), axe (a11y).

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| HOM-OQ-01 | A vendor-held unit: `repair` or `out`? (VEN-OQ-02, [INTEGRATION-QUEUE](../INTEGRATION-QUEUE.md) #16) | `repair` with custodian `vendor`, counted in In inspection or repair with a "K with a vendor" caption. Home follows whatever `asset.state` says. | Decided 2026-10-28 (H-26): a vendor-held unit is `repair` with custodian `vendor`; `out` means with a customer, recipient or delivering staff only. |
| HOM-OQ-02 | Does "next 7 days" include today, and is it 7 or 8 calendar days? Align with GP-020. | Today through the 7th day counting today (7 calendar days) | |
| HOM-OQ-03 | Export limits | 200,000 rows per export; files kept 7 days; 2 active and 10 per hour per user | |
| HOM-OQ-04 | Default export header language and encoding | User's language, UTF-8 with BOM (for Excel); English headers one click away | |
| HOM-OQ-05 | Should warehouse be able to perform inspections? The matrix says no (`inspection.record`), so the warehouse queue is read-only. | Read-only for P0 | |
| HOM-OQ-06 | How long does a "rejected action command" row (X07) stay? | Until a later command on that action succeeds or it closes, or 14 days (as NTF-OQ-03) | |
| HOM-OQ-07 | X19 "amount due": show the total or only the customer count? | Count and total, total labelled `billed`, owner only | |
| HOM-OQ-08 | Should operations see the fleet tiles? Prototype shows owner only. | Yes, after the Today strip (`report.read`) | |
| HOM-OQ-09 | Should open discrepancies (`open` accessory or serial mismatch) get a row? No spec asked for it. | No in P0; revisit when GP discrepancy volumes are known | |
| HOM-OQ-10 | May an owner see other users' exports? | Own exports only in P0; the audit log shows who exported | |
| HOM-OQ-11 | Home row cap | 6 rows, then "Show all" | |
| HOM-OQ-12 | Should the `rental_lines` export gain a "period" column (recurring-billing-and-swaps §5.z.3 calls it optional; queue #105)? A line can span many billing periods, so the meaning is unclear (current period, last posted period, period count) | Not in v1: the `posted_charges` dataset (B.2) already carries `period_start` and `period_end` per charge. Revisit if an owner asks | Decided (founder, 2026-12-01): proposed default |
| HOM-OQ-13 | SUB-037 asked for a workspace export bundle ("Download your data"), which privacy-terms-and-data-lifecycle and data-export-and-integrations (DXI-K01..K04) define as one bundle, and the earlier name `owner_bundle` is withdrawn. What is the `export.dataset` value, and does it use the HOM-034 job and `export.request`? (amended 2026-12-01, integration) | The dataset is `workspace_bundle`: owner only, requested through `export.request` and the HOM-034 job, file and download rules, with the contents owned by DXI-K01..K04 (media manifest included, available while the org is `closed`). No new command, error code or key. Not in this spec's v1 test set until DXI promotes K01..K04 | Decided (founder, 2026-12-01): proposed default |

## 9. Traceability

All 58 requirements (HOM-001…058) are proven by at least one test (HMT-001…071); integration 2026-12-01: the amended HOM-013 by HMT-015 and HMT-070; HOM-058 by HMT-071; the amended HOM-030 by HMT-071; design changes 2026-10-30: HOM-049 by HMT-060; HOM-050 by HMT-061; HOM-051 by HMT-062; HOM-052 by HMT-063; HOM-053 by HMT-064; HOM-054 by HMT-065; HOM-055 by HMT-066; HOM-056 by HMT-067; HOM-057 by HMT-068; the amended HOM-046 by HMT-055, HMT-056 and HMT-069; the amended HOM-019, HOM-020, HOM-021, HOM-022, HOM-023, HOM-024 by HMT-021, HMT-022, HMT-023, HMT-024, HMT-025 and HMT-026; the amended HOM-010 by HMT-063; the amended HOM-026 by HMT-064; the amended HOM-022 and HOM-023 and the new HOM-046 are proven by HMT-054, HMT-055 and HMT-056; the Wave 7 integration additions HOM-047 and HOM-048 (and the amended HOM-030) by HMT-032 and HMT-057…059. Every test proves at least one requirement. Every screen (HOM-S01…S06) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8.

## Appendix A: Exception catalogue

The **single source** of "Needs you" row types (HOM-011). Each row is derived (HOM-008). "Granularity" says whether a row is per subject or an aggregate. "Path" says where the data comes from: *replica* (works offline) or *online* (omitted offline, HOM-030). Severity maps to `StateBadge` group `homeSeverity`.

| ID | Row | Source spec | Condition (derived) | Granularity | Primary action → destination | Roles (and source permission) | Path | Severity | Resolves when |
|---|---|---|---|---|---|---|---|---|---|
| X01 | Units overdue | rental-golden-path (GP-020, GP-051) | `out` unit whose line end date is before today (org timezone), not returned | Per rental | "Create COLLECT" → GP-S06 prefilled; "Open COLLECT" → SA-S02 if one is open | owner, operations (`rental.read`, `action.propose`) | replica | attention | All lines returned, or the end date moves (GP-051) |
| X02 | Approvals waiting | smart-actions (SA-049), rental-finance (charges, RF-057), rental-golden-path (deposit adjustments, GP-079), vendors (VEN-046 cost) | `proposed` action or amendment, pending charge, pending deposit adjustment, or vendor cost over estimate that this user may approve and did not propose; **or** that this user proposed while they are a solo-eligible owner (`solo_eligible`, WSP-053, HOM-013; amended 2026-12-01, integration) | Aggregate | "Review" → SA-S04 / RF-S08 / GP-S11 (web) or GP-S13 (mobile) / VEN-S10 (oldest first) | owner; operations where policy allows (`action.approve` scoped) | replica; charges and deposit adjustments online | warning | Decided, withdrawn, or no longer approvable by this user |
| X03 | Request awaiting review | extensions (EXN-040), service-and-replacement | `requested` EXTEND (date request) or `requested` REPAIR/REPLACE (fault report) | Per request | "Review" → the extension dialog over Home preset with the request (EXN-S01 from EXN-S03, HOM-051; amended 2026-10-30, design) / SVC-S03 | owner, operations (`action.read`) | replica | warning | Proposed, declined or cancelled |
| X04 | Action overdue | smart-actions (SA-038) | Open action with due time before now; excludes COLLECT/RETURN already covered by X01 | Per action | "Open" → SA-S02 | owner, operations (`action.read`) | replica | warning | Completed, cancelled, or due time moved |
| X05 | Action blocked | smart-actions (SA-049) | Action `blocked`, with `action.blocked_reason` | Per action | "Open" → SA-S02 | owner, operations (`action.read`) | replica | warning | Unblocked, completed or cancelled |
| X06 | No assignee in team | workspace-and-team (WSP-018), smart-actions (SA-037) | Open action whose assignee's membership is not active | Per action | "Reassign" → SA-S06 | owner, operations (`action.assign`) | replica | warning | Reassigned, completed or cancelled |
| X07 | Action command rejected | smart-actions (SA-049) | A rejected action command with no later accepted command on that action | Per action | "Open" → SA-S02 | owner, operations (`action.read`) | online | warning | Later command accepted, action closed, or 14 days (HOM-OQ-06) |
| X08 | AI proposals to review | ai-intake (ITK-046) | Proposals with `ai.proposal.status = draft` | Aggregate | "Review" → ITK-S01 | owner, operations (`ai.proposal.review`) | replica | info | Accepted, rejected or expired |
| X09 | Finding to decide | evidence-video-ai (AIC-009) | Asset with an `undecided` finding of type `wrong_device`, `new_damage` or `missing_item` | Per asset | "Review" → EVD-S05 | owner, operations (`ai.finding.review`) | replica (cached findings) | warning | Finding confirmed or dismissed |
| X10 | Replacement awaiting collection | service-and-replacement (SVC-034, SVC-037) | Swap progress `awaiting_collection`: new unit acknowledged, old unit not scanned in | Per swap | "Open replacement" → SVC-S04 | owner, operations (`action.read`) | replica | warning; attention when the COLLECT is overdue | Progress `closed` or `closed_unrecovered` (§5.2 #6) |
| X11 | Reservation at risk | service-and-replacement (SVC-024) | `held` future reservation on a quarantined, repaired or faulty unit | Per rental | "Choose another unit" → GP-S05 | owner, operations (`rental.read`) | replica | warning | Another unit chosen, or the unit is ready |
| X12 | Notice not delivered | notifications (NTF-032) | `notices.needsAttention` reasons `failed`, `retry_cap`, `bounced` | Per notice | "Open notice" → NTF-S01 (web) / NTF-S02 (mobile), NTF-050 | owner, operations (`notice.read`) | online on web; replica on mobile where synced | warning | Per NTF-032: later `delivered`, subject closed, or 14 days |
| X13 | No verified contact | notifications (NTF-032), customers (CUR-024) | `notices.needsAttention` reason `no_verified_contact` | Per contact | "Verify contact" → CUR-S02 | owner, operations (`notice.read`, `customer.manage`) | as X12 | warning | Per NTF-032 |
| X14 | Vendor overdue | vendors (VEN-044, VEN-046) | Promised date passed on an open assignment, or a declined one with the device still at the vendor | Per assignment | "Open vendor job" → VEN-S05 | owner, operations (`vendor.read`) | replica | attention | Device received back |
| X15 | Device still with declining vendor | vendors (VEN-046) | Assignment `declined`, custody still `vendor`, not already X14 | Per assignment | "Open vendor job" → VEN-S05 | owner, operations (`vendor.read`) | replica | attention | Device received back or reassigned |
| X16 | Vendor claim to receive and verify | vendors (VEN-046) | `reported_done` awaiting receipt or verification | Per assignment | "Open vendor job" → VEN-S05 | owner, operations (`vendor.read`) | replica | warning | Received and verified, or reopened |
| X17 | Failed vendor check | vendors (VEN-046) | Check failed and not yet decided | Per assignment | "Open vendor job" → VEN-S05 | owner, operations (`vendor.read`) | replica | warning | Decision recorded |
| X18 | Vendor link expiring or missing | vendors (VEN-046) | Active link expires within 3 days, or no active link on an open assignment | Per assignment | "Open vendor job" → VEN-S05 | owner, operations (`vendor.read`) | replica | info | New link issued, or assignment closed |
| X19 | Amount due | rental-finance (RF-041) | At least one customer with amount due above zero (billed, estimated excluded) | Aggregate | "Open amounts due" → RF-S03 | owner (`finance.read` full) | online (RF-043) | info | No customer has an amount due |
| X20 | Customer wrote back | rental-messaging (MSG-006), IP-gated | Open subject whose latest message is inbound with no later outbound | Per rental, asset or action | "Open conversation" → MSG-S01 | owner, operations (`conversation.read`) | per MSG-006 | info | Staff reply, or subject closed |
| X21 | Callbacks to make | ai-voice-receptionist (AVR-032, AVR-047), IP-gated | Calls with callback flag `needed` or `scheduled` | Aggregate | "Open calls" → AVR-S01 | owner, operations (`call.review`) | online | info | Callback `done` or `cancelled` |
| X22 | Rent not posted (Wave 7) | rental-finance (RF-057), recurring-billing-and-swaps (RBS-017) | A live billing period whose start date is at least one full day in the past, with no live charge, on a line that is not `released` | Per rental | "Open schedule" → RBS-S01 in RF-S09 | owner (`finance.read` full) | online (RF-043) | warning | The period is posted, superseded or reposted |
| X23 | Laptops passed inspection (2026-10-30, design) | rental-golden-path (GP-S09, `inspection.markReady`) | Units whose last inspection passed and that are not yet marked ready, for a viewer who may mark ready | Aggregate (per user's scope) | "Mark ready" → the Mark-ready step of GP-S09 (online-only) | owner, operations (`inspection.markReady`); technician for their own INSPECT | online (`inspection.markReady` is online-only) | info | Units marked ready, or the inspection no longer counts |
| X24 | Privacy request due (2026-12-01, integration) | privacy-terms-and-data-lifecycle (LGL-014, LGL-015) | A privacy request routed to this organization, not resolved | Per request | "Open request" → LGL-S08 | owner (`privacyRequest.manage`) | online | info; warning from 7 days before the due date | Resolved `completed` or `declined` |

Granularity for aggregate rows (X02, X08, X19, X21, X23) shows a count inside its own sentence only. X22 shows no amount. No row type shows a count of other rows.

## Appendix B: Export columns

### B.1 Dataset `rental_lines`

Dataset `rental_lines`: one row per rental line, for rentals overlapping the chosen dates. Order: rental start date, rental number, line number.

| Column | Meaning | Group | Permission |
|---|---|---|---|
| `rental_number` | Rental business ID | base | `report.read` |
| `rental_status` | `rental.status` code | base | `report.read` |
| `customer_name` | Billing customer | base | `customer.read` |
| `recipient_name` | Recipient on the contract | base | `customer.read` |
| `line_status` | `rental_line.status` code | base | `report.read` |
| `asset_business_id`, `serial_number`, `model`, `category` | The unit on the line | base | `asset.read` |
| `rental_start_date`, `rental_end_date` | Contract calendar dates | base | `rental.read` |
| `dispatched_at`, `returned_at` | Timestamps with org offset | base | `rental.read` |
| `days_overdue_at_export` | Derived at export time in the org timezone; blank when returned | base | `rental.read` |
| `rate_basis`, `line_rate_inr` | Daily, weekly or monthly; line rate | money, rental-level | `finance.read` (owner or operations) |
| `deposit_expected_inr`, `deposit_held_inr`, `rental_balance_inr` | Rental-level amounts, filled on the rental's first line only so sums do not double-count | money, rental-level | `finance.read` (owner or operations) |
| `charges_billed_inr`, `payments_collected_inr` | Ledger totals per rental, first line only; estimated amounts excluded | money, ledger | `finance.read` full (owner only) |

Never included: contact email or phone, delivery address, asset purchase cost (`asset.cost.read`), evidence, observation text, AI findings, or any message text.

### B.2 Dataset `posted_charges`

Added 2026-10-29 (Wave 7, HOM-048) for [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md) PTI-030..033; the same column set as PTI Appendix D. One row per `charge_posted` or `reversal` entry with `posted_on` in the range, ordered by `posted_on` then entry id. Amounts are before tax: the accountant adds GST in the accounting tool. The whole dataset needs `finance.read` at full scope (owner). Header names are stable and in English, whatever the header-language choice, because accounting tools map them (PTI-OQ-25).

| Column | Meaning | Group | Permission |
|---|---|---|---|
| `entry_id`, `entry_type` | Ledger entry id; `charge_posted` or `reversal` | ledger | `finance.read` full |
| `reverses_entry_id` | For a reversal, the original entry | ledger | `finance.read` full |
| `posted_on`, `effective_from` | Posting date and the date the amount is owed from | ledger | `finance.read` full |
| `customer_name`, `customer_gstin`, `customer_state` | From the customer record as of export (billing state, CUR-048) | ledger | `finance.read` full |
| `rental_ref`, `asset_model`, `asset_serial` | Business ids, not internal ids | ledger | `finance.read` full |
| `charge_kind` | `rent`, `extension`, `late_fee`, `damage`, `missing_accessory`, `service`, `tax` | ledger | `finance.read` full |
| `period_start`, `period_end` | For billing-period charges (RBS); blank otherwise | ledger | `finance.read` full |
| `description` | Human text, e.g. "Rent, 1 Nov–30 Nov" | ledger | `finance.read` full |
| `amount` | Taxable amount in rupees; negative on a reversal | ledger | `finance.read` full |
| `suggested_group` | Customer id and month of `effective_from`, to group rows into one invoice | ledger | `finance.read` full |
| `sac`, `rate_percent` | Only where a tax rule exists on `effective_from`; blank otherwise | ledger | `finance.read` full |
| `export_id` | The export that contained the row | ledger | `finance.read` full |

Never included: deposit entries, estimated or scheduled amounts, proposed charges, contact email or phone, delivery address.
