# Onboarding & import — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-28
- **Amended:** 2026-10-29 (Wave 7, [ux-review](../../strategy/ux-review.md) recommendations 2, 3 and 5): eight-item checklist with `set_rates`, first-rental quick start ONB-S10, import fast lane, `.xlsx`. Changed requirements are marked "(amended 2026-10-29, Wave 7)"; new ones (ONB-047…055) carry a tag `v1` or `v1.x`. Recommendation 4 (WSP-S03 merge, start choices) belongs to workspace-and-team and is not applied here. Also 2026-10-29 (Wave 7 integration): the asks of [marketing-site-and-free-tools](../marketing-site-and-free-tools/spec.md) §5.z (a published column manifest, `Asset tag` and `Label code` columns, system mapping templates, a staged first import with the batch key, the "Start with" line, a quick start read from a `quote` payload) and the demo time to live of [privacy-terms-and-data-lifecycle](../privacy-terms-and-data-lifecycle/spec.md) Appendix A row R18 (conflict C11). New requirements ONB-056…061 carry the tag `v1`; new tests are ONT-070…076. ONB-013 stays CSV-only in v1; `.xlsx` (ONB-053) stays `v1.x`.
- **Amended (design):** 2026-10-30, from [spec-change-list](../../design/spec-change-list.md) rows SC-ONB-01…07 (founder decisions H-31, H-33). Changed requirements are marked "(amended 2026-10-30, design)"; new requirements ONB-062…068 carry the tag `v1`; new tests are ONT-077…083. No new command, error code or permission key. Status stays Draft.
- **Amended (integration):** 2026-12-01 (queue #109): slice tags aligned with [cto-review §8.6](../../strategy/cto-review.md) and [launch-scope §7.1](../../strategy/launch-scope.md): ONB-060 (quote pre-fill, BIZ-05) and ONB-061 (demo retention) move to `v1.x`; the revert clause of ONB-057, the demo clause of ONB-059 and the "Sample data" route of ONB-062 are marked v1.x inside v1 requirements; ONB-011's time-to-live reference corrected to ONB-061; new ONB-OQ-18. Changed requirements are marked "(amended 2026-12-01, integration)"; ONT-071, ONT-073 and ONT-077 adjusted. No new command, error code or permission key. Status stays Draft.
- **Amended (integration):** 2026-12-01 (queue #64 and #65, founder-accepted): ONB-050 shows "Ask an owner to set the rate" to an operations user only while the organization setting "Operations can set rates" is off (workspace-and-team WSP-064); with it on, operations holds `pricePolicy.manage` and enters the rate. ONT-053 amended, new test ONT-084. Support never sets rates: the `import_assist` scope cannot create or change a price policy (ADM-046), so rates are never part of a Setup Pack; the owner sets them through the `set_rates` checklist item. No new command, error code or permission key.
- **PRD IDs owned:** FND-03, FND-04
- **PRD IDs contributed:** AST-02 (duplicate serial handling on import), CUS-01 (customer import and possible-duplicate warnings), AST-09 (batch asset creation, P1: mention only, see §2), RNT-01 and RNT-03 (the first-rental quick start sends the normal commands; rental-finance and rental-golden-path own the behaviour)
- **§5.2 scenarios tested:** none directly. ONB-028 and ONB-029 apply the "retries never double-commit" invariant (§5.1 #7) to imports.
- **Research:** [`docs/research/onboarding-and-import.md`](../../research/onboarding-and-import.md), non-overlap verdict CLEAR
- **ADRs:** [0004 sync and write paths](../../architecture/adr/0004-sync-powersync-and-write-paths.md) · [0009 object storage](../../architecture/adr/0009-object-storage-r2.md) · [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md) · [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0015 UI stack](../../architecture/adr/0015-ui-stack-and-tokens.md) (Proposed) · [0016 i18n](../../architecture/adr/0016-i18n-and-content.md) (Proposed)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md), [workspace-and-team](../workspace-and-team/spec.md), [asset-catalog](../asset-catalog/spec.md), [customers](../customers/spec.md), [rental-golden-path](../rental-golden-path/spec.md)
- **Platforms:**
  - Web admin: full (checklist, demo workspace, import wizard, history, revert, first-rental quick start).
  - Mobile: the setup checklist only (read-only list with deep links; import steps and the quick start say "Continue on web").
- **Prefixes:** requirements `ONB-` · tests `ONT-` · screens `ONB-S` · open questions `ONB-OQ-` · copy namespace `onb.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md). The movement method `opening_balance` (H-15) and the seven locales (H-24, §14) are used as defined there. New enum values are proposed in [§5.z](#5z-cross-spec-asks).

## 1. Job to be done

A new owner of a 300-laptop rental business has a spreadsheet of laptops, a second sheet of customers, and about 40 laptops that are out with customers today. They want to be renting through Gearlivo by the end of the week, without a call to anyone.

They open the setup checklist, try a demo workspace to see how it feels, then import their sheets. They need to see every problem **before** anything is saved, decide what to do with duplicate serial numbers themselves, and undo the whole import if they picked the wrong file. The laptops that are out with customers must come in as "with that customer, since that date", not as "in stock".

Today this is a spreadsheet re-typed by hand, or a paid implementation partner.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Fixed, system-computed setup checklist of eight items; progress derived from data (FND-03) | A checklist or to-do builder; custom steps; manual ticking (§2.1) |
| Demo workspace: a separate org with fictional data; create, open, remove (H-14) | Mixing demo and real data; "reset demo to sample data" (remove and create again) |
| CSV import of assets, customers and recipients (FND-04); from v1.x also `.xlsx` workbooks (ONB-053) | `.xls`, `.xlsm`, password-protected workbooks and formula evaluation. Import of rentals history, payments, receivables → ONB-OQ-01 |
| Upload, column mapping with a saved template per org, preflight, dry run, commit job, result report, revert | Update-in-place or merge of existing records (import only creates) |
| Explicit duplicate policy per row: skip, keep first, reject file (AST-02) | Silent merge of any kind |
| Opening handover step for units already with customers, method `opening_balance` (H-15) | Importing money: deposits held, balances, payments (ONB-OQ-01). Scan or signature of the opening handover (optional, later) |
| First-rental quick start (ONB-S10): customer, recipient, rate, dates and units on one page, sending the normal commands | A new "rental" command or any shortcut that skips a check of rental-golden-path or rental-finance |
| Downloadable sample CSV templates built from one published column manifest (ONB-056, Appendix B); link to the free inventory sheet (PRD §7.2); the staged first import from the site's free tools (ONB-058) | Hosting or generating the lead-magnet sheet (marketing site); converting a visitor's `.xlsx` to CSV happens in the browser on the site (MKT §5.z) |
| Parsers for RFC 4180 CSV, Indian dates, Indian number grouping, Excel CSV quirks, UTF-8 names in any script (H-24) | Other file formats; other date orders (no `MM/DD`) |
| Batch asset creation from the form with partial-error reporting (AST-09, P1) | Only mentioned: the P1 `asset-lifecycle-advanced` outline reuses this spec's CSV engine and preflight |
| Audit events for imports, reverts and demo workspaces | The history UI → `search-and-history` (FND-06 owner) |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | The checklist, import jobs and the demo workspace are **account setup**, not work items. They cannot be assigned, discussed, or tracked as a task. Every import row creates a typed record (unit, customer, recipient, rental line) or is reported and discarded. The checklist items are a **fixed set computed from data**, not objects anyone creates. |
| Can people send free-form messages to each other here? | No. There is no comment on an import, a row or a checklist item. Row issues are system-generated codes with fixed wording. The error report is a CSV download. |
| Would this look at home in a generic project or helpdesk tool? | A generic "getting started" checklist would. The shape here is not generic: the eight items are rental-specific, not editable, and tick themselves from real data. No custom steps, assignees, due dates or notes exist. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| The checklist gains "add your own step", assignees or due dates | The list is code-defined (ONB-001). No command writes to it. Items have no owner and no date. |
| Import rows get comments, or "assign this row to a teammate" | Rows have issue codes and decisions (skip, keep first, reject file) only. No assignment, no notes. |
| Import by emailing a spreadsheet to Gearlivo | Out. Upload is a file picker on the web. No inbox, no parsing of email. |
| Demo workspace becomes a shared team sandbox with chat | One demo workspace per user, one member, no invites (ONB-010). |

### 2.2 Prototype drift (spec clarifications, 2026-10-29)

The prototype (`docs/prototype/index.html`) is a mock and is **not edited** by this spec. Where it differs, the spec stands and the prototype is fixed when the specs change (prototype README).

| Prototype shows | Spec says | Clarification |
|---|---|---|
| A setup checklist of **6** items | ONB-001 lists **8** items. It was 7 before Wave 7: the prototype omits `print_labels`, and `set_rates` is new | ONB-S01 and ONB-001 are the reference. The prototype is out of date, not the spec |
| A label sheet that prints a serial suffix ("…3192X") | CAT-026: a label shows the QR, business ID, organization name and model name, and **never prints or encodes the serial** (founder decision D-11: opaque code only) | Do not copy the suffix. The `print_labels` item and its sample copy show no serial |
| Inter loaded from the Google Fonts CDN | DS-009 and design-system C.1: fonts are self-hosted and bundled | The CDN link is a mock-only shortcut. The apps and the public site must not request a third-party font host |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| `owner` | `import.run`, `import.revert`, `demo.manage`; sees the checklist | (none in this spec) |
| `operations` | `import.run` (together with the underlying `asset.create` / `customer.manage` / `recipient.manage`, and `model.manage` when creating models); sees the checklist | `import.revert`, `demo.manage` |
| `warehouse` | none | Open the import wizard or history; see the checklist; any command in §5 |
| `technician` | none | Same as warehouse |

An import needs `import.run` **and** the permission of each thing it creates (ONB-041). The full matrix lives in [workspace-and-team Appendix A](../workspace-and-team/spec.md#appendix-a-default-role--permission-matrix); the additions are in §5.x. A hidden button is not a permission check; every command is checked by `can()` on the server (CMD-008).

## 4. Requirements (EARS)

### 4.1 Setup checklist (FND-03)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| ONB-001 | The system shall show a setup checklist of exactly eight items, in this fixed order: `workspace`, `invite_team`, `add_models`, `add_assets`, `set_rates`, `add_customer`, `print_labels`, `first_rental`. No command shall add, remove, rename, reorder, assign or date an item. The items are shown in three groups without changing this order (ONB-064). (amended 2026-10-29, Wave 7; amended 2026-10-30, design) | ubiquitous | FND-03 | v1 |
| ONB-002 | The system shall derive each item's done state from organization data only, using the rules in the table below, and shall provide no command that marks an item done. `set_rates` reads the price policies of rental-finance and writes none; a policy is created only by `pricePolicy.create` (RF-002), by a user with `pricePolicy.manage`. (amended 2026-10-29, Wave 7) | ubiquitous | FND-03 | v1 |
| ONB-003 | When a command changes data that an item reads, the system shall update the item within 5 seconds, and the updated progress shall reach mobile devices through sync as one read-only row per organization. | event | FND-03 | v1 |
| ONB-004 | When both `add_assets` and `first_rental` are done in a real (non-demo) organization, the system shall mark the organization **activated**, once, and record the time. `invite_team`, `add_models`, `add_customer` and `print_labels` shall not be required for activation. `set_rates` is not a separate gate: a handover cannot exist without a priced rental (RF-011). (amended 2026-10-29, Wave 7) | event | FND-03, §8.1 | v1 |
| ONB-005 | Each item that is not done shall offer one action that opens the flow that completes it (models, import, customer form, labels, new rental, team). `invite_team` shall be labelled "Optional". `set_rates` shall open rental-finance "Add rate" (RF-S01) for a user with `pricePolicy.manage`; for any other user it shall show `DisabledReason` "Ask an owner to set rates". `first_rental` shall open the quick start (ONB-S10) when the organization has no non-voided rental, and otherwise the latest `reserved` rental (GP-S05) with "Hand over now". An item whose flow cannot open yet shows "Cannot start yet" instead of an action (ONB-064). (amended 2026-10-29, Wave 7; amended 2026-10-30, design) | ubiquitous | FND-03 | v1 |
| ONB-006 | The system shall show the checklist to `owner` and `operations` only. A user may hide the checklist card for themselves and reopen it from the Home help menu or More tab. On mobile the checklist shall be read-only, and items whose flow is web-only shall say "Continue on web". | ubiquitous | FND-03 | v1 |

Item rules (ONB-002). Voided rows (ONB-040) and demo data never count.

| Item | Done when |
|---|---|
| `workspace` | The organization exists (always done) |
| `invite_team` | There is at least one other active member, or one pending invite |
| `add_models` | At least one model that is not archived |
| `add_assets` | At least one unit whose state is not `retired` |
| `set_rates` | At least one price policy of a non-archived model has the status `active` or `scheduled` ([rental-finance](../rental-finance/spec.md) RF-S01). An `ended` policy does not count. This spec only reads policies; creating one is `pricePolicy.create` (RF-002) |
| `add_customer` | At least one customer |
| `print_labels` | At least one `label_generated` audit event ([asset-catalog](../asset-catalog/spec.md) CAT-027). The label never shows the serial (CAT-026; §2.2) |
| `first_rental` | At least one rental line has been handed over (`handover.complete`) with a method other than `opening_balance` (ONB-OQ-04) |

### 4.2 Demo workspace (H-14)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| ONB-007 | When a user with `demo.manage` submits `demo.create`, the system shall create a separate organization with its own `org_id` and kind `demo`, make that user its only `owner`, and seed it in a background job with a fixed fictional dataset: 40 laptops, 3 customers, their recipients, one active rental and one overdue rental. Names, emails and phone numbers shall use reserved or fictional values that cannot reach a real person. A user shall have at most one demo workspace; another `demo.create` shall fail with `DEMO_EXISTS`. | event | FND-03 | v1.x |
| ONB-008 | The system shall never combine demo and real data. No query, search, export, link, notice or AI context shall span a demo and a real organization, and the demo workspace shall show a permanent "Demo" label in the org switcher and a banner on every screen. | ubiquitous | FND-03, §9.2 | v1.x |
| ONB-009 | While the active organization is a demo, the system shall not send any outbound system email, WhatsApp message, voice call or capability link to an address outside the demo dataset. Notices shall show as "Not sent (demo)". | state | FND-03, §9.4 | v1.x |
| ONB-010 | If `member.invite` is submitted in a demo organization, then the system shall reject it with `DEMO_WORKSPACE_RESTRICTED` and send nothing. | unwanted | FND-02 | v1.x |
| ONB-011 | When the demo's owner confirms `demo.remove`, or the demo's time to live ends (ONB-061; reference corrected 2026-12-01, integration), the system shall delete the demo organization and all of its data in a background job, leave every real organization untouched, write an audit event in the user's real organization, and treat a repeated request as already done. (amended 2026-10-29, Wave 7) | event | FND-03 | v1.x |
| ONB-012 | The system shall not count a demo organization toward the setup checklist, activation, plan user limits or any activation metric. The only demo funnel events are `demo_created` and `demo_removed`. | ubiquitous | FND-03, §8.1 | v1.x |

### 4.3 Reading the file

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| ONB-013 | When `import.upload` receives a file, the system shall accept a delimited-text file and, from v1.x, a `.xlsx` workbook (ONB-053), of at most 10 MB and 10,000 data rows (ONB-OQ-03). If the file is larger, it shall reject it with `IMPORT_TOO_LARGE`. If it is any other format (for example `.xls`, `.xlsm`, `.pdf`, binary) or has no header row, it shall reject it with `IMPORT_FILE_INVALID` and suggest "Save as CSV (UTF-8)" (from v1.x: "Save as CSV (UTF-8) or Excel .xlsx"). In v1 the importer accepts delimited text only; a `.xlsx` upload in v1 is rejected the same way, and the marketing site converts a visitor's workbook to CSV in the browser before handing it over (MKT §5.z). (amended 2026-10-29, Wave 7) | event | FND-04 | v1 |
| ONB-014 | The system shall parse files as RFC 4180 CSV (quoted fields, doubled quotes, line breaks inside quotes, CR, LF or CRLF line ends, ignored blank trailing lines). It shall detect the encoding from a UTF-8 or UTF-16 byte-order mark, else strict UTF-8, else Windows-1252 with a visible warning. It shall detect the delimiter (comma, semicolon or tab) from the first 20 lines. The user shall be able to override both. A row with the wrong number of fields shall become a row error. The system shall never replace undecodable bytes silently. | ubiquitous | FND-04, H-24 | v1 |
| ONB-015 | The system shall accept text in any script (for example Devanagari, Telugu, Tamil, Kannada, Bengali), normalise it to Unicode NFC, trim it, remove zero-width and control characters (keeping ZWJ and ZWNJ inside words), and apply the length limits of the owning spec in Unicode characters. | ubiquitous | H-24 | v1 |
| ONB-016 | The system shall read dates as `DD/MM/YYYY`, `DD-MM-YYYY`, `DD.MM.YYYY`, `DD-MM-YY`, `D/M/YY` and `YYYY-MM-DD`, with Latin or other Unicode decimal digits. It shall never read a date as month-first. A two-digit year 00–69 shall mean 2000–2069 and 70–99 shall mean 1970–1999. An impossible date (for example 31/02/2025) shall be a row error `ROW_BAD_DATE`. | ubiquitous | FND-04, H-24 | v1 |
| ONB-017 | The system shall read money and numbers with Indian grouping (`1,50,000`), Western grouping (`150,000`), no grouping, an optional `₹`, `Rs`, `Rs.` or `INR` prefix, an optional trailing `/-`, and Unicode decimal digits. In a file whose delimiter is not a comma, a comma followed by one or two digits at the end of a number with no other comma shall be a decimal comma. It shall store money as integer paise, and reject negative values, more than two decimals, and invalid grouping with `ROW_BAD_NUMBER`. | ubiquitous | FND-04, H-24 | v1 |
| ONB-018 | The system shall store each uploaded file in private organization-scoped object storage, keep it for 30 days, and then delete it while keeping the result report. Uploaded files and reports shall be treated as personal data and shall not be written to logs. Every downloadable CSV (error report, result report) shall be UTF-8 with a byte-order mark, and any cell starting with `=`, `+`, `-` or `@` shall be prefixed with `'` so spreadsheets do not run it as a formula. | ubiquitous | FND-04, §9.2 | v1 |

### 4.4 Mapping and templates

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| ONB-019 | When a file is uploaded, the system shall suggest a column mapping from normalised header names, show the first 5 rows as they will be read, and require every mandatory field to be mapped or given a constant for all rows (for example condition `B`, or stock location "Main store"). It shall let the user map file values to allowed values (for example "New" to grade `A`, "Faulty" to state `repair`, "With client" to *with customer*). It shall list every ignored column by name. It shall not proceed with a mandatory field unmapped. | event | FND-04 | v1 |
| ONB-020 | When a user with `import.run` submits `importTemplate.save`, the system shall store the mapping, value maps, constants, delimiter and encoding under a name, per organization and import kind (saving the same name replaces it, with an audit event). When a later file has the same normalised header set, the system shall offer the template pre-applied. A template shall contain no row data. When a later file has the same normalised header set as a saved template, or the same headers as a **system mapping template** (one read-only template per import kind, generated from the manifest of ONB-056, the same headers as the sample templates of ONB-045 and the site sheet; not per organization, not editable), the system shall show the mapping pre-applied and collapsed ("We matched your columns", with "Change mapping"), so a matching file can go straight to the check. The mandatory-field rule of ONB-019 still applies to a pre-applied mapping. (amended 2026-10-29, Wave 7) | event | FND-04 | v1 |

### 4.5 Preflight, duplicates and dry run

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| ONB-021 | When `import.validate` is submitted, the system shall check every row with the same domain validation as the interactive command (asset: CAT-007, CAT-009, CAT-015; customer: CUR-001, CUR-003; recipient: CUR-007), shall create no business record, and shall store a per-row result (`ready`, `warning`, `error`, `skipped`) with an issue code from [Appendix A](#appendix-a-row-issue-codes). | event | FND-04, AST-02 | v1 |
| ONB-022 | The system shall show **all** errors and warnings of a file before commit, not only the first, with row number, column, value, issue and count, filterable by issue. It shall let the user download the error report. While any `error` row or undecided duplicate remains, `import.commit` shall fail with `IMPORT_HAS_ERRORS`. The user may explicitly choose "Skip all rows with errors", and those rows shall then be skipped and listed in the result. | event | FND-04 | v1 |
| ONB-023 | When two or more rows in one file have the same normalised serial (CAT-009), the system shall list each group and require a decision per group: `skip` (skip these rows), `keep_first` (create the first row, skip the rest), or `reject_file`. There shall be no default. If `reject_file` is chosen, the system shall discard the import with `DUPLICATE_SERIAL_IN_FILE` listing the rows, and save nothing. The system shall never merge rows. | event | AST-02, FND-04 | v1 |
| ONB-024 | When a row's normalised serial matches an existing unit that is not `retired`, the system shall mark it `ROW_SERIAL_EXISTS` naming the existing business ID, and require `skip` or `reject_file`. It shall leave the existing unit unchanged. When the match is a `retired` unit (CAT-009 allows it), the row shall be a warning, not an error. | event | AST-02, FND-04 | v1 |
| ONB-025 | When a customer row matches an existing customer, or another row, by normalised legal name or GSTIN (CUR-003), the system shall mark it a possible duplicate and require a decision: for a match with existing data `skip` or `create_anyway`; for a match inside the file `skip`, `keep_first` or `create_anyway`; or `reject_file`. When a recipient row repeats an employee ID of an active recipient of the same customer (CUR-007), it shall be a row error. The system shall never merge. | event | CUS-01, FND-04 | v1 |
| ONB-026 | When an asset row names a model that does not exist in the organization, the system shall apply the file's model policy: `reject_rows` marks those rows `ROW_MODEL_NOT_FOUND`; `create_models` creates the model (CAT-002 matching rules) with the category from the file or a constant, and is allowed only for a user with `model.manage`. A name matching more than one model shall be `ROW_MODEL_AMBIGUOUS`. The new models shall be listed in the dry-run report before commit. | event | FND-04, AST-01 | v1 |
| ONB-027 | When validation finishes, the system shall show a dry-run report: counts by outcome (to create, to skip, errors), models to create, rows for opening handover, and a `plan_hash` over file, mapping and decisions. The user shall confirm it explicitly before commit. Where the check and review screens are merged (ONB-054), the report and the commit button share one screen and the button is the explicit confirmation. (amended 2026-10-29, Wave 7) | event | FND-04 | v1 |

### 4.6 Commit and result

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| ONB-028 | When `import.commit` is submitted with the `import_id` created at upload and the `plan_hash`, the system shall accept it and run the import as a background job. A second `import.commit` for the same `import_id`, even with a new `command_id`, shall return the same job and result and shall create nothing more. A 10,000-row asset import shall finish within 2 minutes on the reference stack. | event | FND-04, §5.1 #7 | v1 |
| ONB-029 | The system shall apply a commit **all-or-nothing**: one database transaction for the whole file. If any row fails, the system shall roll back every row, set the import to `failed` with the failing row and reason, and keep the file for a safe retry (ONB-OQ-02). | ubiquitous | FND-04 | v1 |
| ONB-030 | When the transaction starts, the system shall re-check every row against current data. If the `plan_hash` differs or any row would now fail (for example a serial was added meanwhile), then the system shall write nothing and respond `IMPORT_STALE`, asking the user to validate again. | unwanted | FND-04 | v1 |
| ONB-031 | The system shall create records only by calling the same domain functions as the interactive commands (`asset.create` rules CAT-007..010 and CAT-013, `model.create`, `customer.create`, `recipient.create`), so business IDs, `public_code` and spec snapshots follow their rules. Each created record shall carry the `import_id` and file row number, and the system shall write one `import_committed` audit event with counts. | ubiquitous | FND-04, AST-02 | v1 |
| ONB-032 | While one commit is running in an organization, the system shall reject a second `import.commit` for that organization with `IMPORT_IN_PROGRESS`. Uploads, mapping and validation may run in parallel. The database uniqueness rule (CAT-009) shall remain the final guard against a duplicate serial. | state | FND-04 | v1 |
| ONB-033 | When a commit finishes or fails, the system shall store a result report listing, per row, the outcome, the created business ID or the skip reason, and shall keep it for the life of the organization. The report shall be viewable and downloadable. | event | FND-04 | v1 |

### 4.7 Opening handover (H-15)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| ONB-034 | Where a file has units already with customers, the system shall take them through an opening handover step. In an asset file these are the rows whose status maps to *with customer*; each also needs customer, recipient, rental start date and due date. A separate `opening_handover` import shall do the same for units that already exist in the organization. | optional | FND-04 | v1 |
| ONB-035 | When a commit includes opening handover rows, the system shall, in the same transaction, create the unit if needed (state `available`, first movement `system`, CAT-011), then create one `active` rental per customer, recipient, start date and due date, with a line per unit (`out`), an `active` reservation for start to due date, and one custody movement with method `opening_balance` to the recipient. It shall call the rental-golden-path movement writer and shall not write the custody projection itself. | event | FND-04, §5.1 #3 | v1 |
| ONB-036 | The system shall not require a scan, signature, photo, acknowledgement link, contract, customer notice or ledger entry for an opening handover, and shall create none. The unit and rental line shall carry the label "Opening balance (imported)". A later return shall follow the normal return flow. | ubiquitous | FND-04 | v1 |
| ONB-037 | The system shall reject an opening handover row, with a row error, when the customer or recipient is not found in this organization (the system never creates them here), when the recipient does not belong to the customer, when the existing unit is not `available` or has a `held` or `active` reservation, when the start date is in the future, or when the due date is before the start date. A due date in the past is allowed and shall show a warning ("overdue from day one"). | unwanted | FND-04 | v1 |

### 4.8 Revert

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| ONB-038 | When a user with `import.revert` submits `import.revert` for a `committed` import, the system shall revert it only if no downstream event touched any imported record. Otherwise it shall change nothing and respond `IMPORT_NOT_REVERTIBLE` with the blocking records and the reason for each. With `check_only` it shall return the same verdict and change nothing. | event | FND-04 | v1.x |
| ONB-039 | The system shall count as downstream events: any reservation, rental, rental line, custody movement after the first, Smart Action, evidence, inspection, discrepancy, state change, field edit or contact change on an imported record, and use of an imported record by a later import. Printing a label, opening a record and searching shall not count. Reverting an import whose records a later import uses shall be blocked until that later import is reverted. | ubiquitous | FND-04 | v1.x |
| ONB-040 | When a revert is allowed, the system shall apply it all-or-nothing in one transaction: void every record the import created (units, customers, recipients, models used by no other record, opening rentals, lines and reservations), appending compensating events rather than deleting history; free the serials; exclude voided records from lists, search, sync, uniqueness checks and checklist counts; never reuse a business ID; set the import to `reverted`; and write an audit event. A repeated revert shall return the same result. | event | FND-04, §5.1 #3 | v1.x |

### 4.9 Authorization, isolation and audit

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| ONB-041 | The system shall check on the server for every command in §5: `import.run` for upload, validate, commit and template save; `import.revert` for revert; `demo.manage` for demo create and remove; plus, for an import, the permission of each record kind it creates. A `warehouse` or `technician` user shall get `FORBIDDEN`, and the denied attempt shall be audited (CMD-021). | ubiquitous | FND-04, §9.2 | v1 |
| ONB-042 | If a request names an import, template, report, file or demo workspace of another organization, then the system shall respond `404 NOT_FOUND` revealing nothing. Model, customer and unit lookups during validation shall be limited to the active organization by forced row-level security (CMD-032). | unwanted | §9.2 | v1 |
| ONB-043 | The system shall write append-only audit events for `import_uploaded`, `import_committed`, `import_failed`, `import_reverted`, `import_template_saved`, `demo_created`, `demo_removed`, and every denied attempt. It shall limit `import.upload` to 10 per user per hour (`RATE_LIMITED`) and delete an unfinished import draft after 7 days. | ubiquitous | FND-06, §9.4 | v1 |

### 4.10 UI behaviour

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| ONB-044 | The import wizard shall show its steps (upload, map, check, review, import, report), keep the user's choices when moving back, warn before leaving with unsaved choices, and disable every import and demo action while offline with "Needs connection" (CMD-005). Progress of a running commit shall be shown on the review page (ONB-065) and shall survive a page reload. It shows five steps when check and review are merged (ONB-054), and six otherwise; the announced "Step n of N" uses the real N. Upload and map are one page (ONB-063), so the wizard shows one step less in each case (four steps when check and review are merged, five otherwise). (amended 2026-10-29, Wave 7; amended 2026-10-30, design) | ubiquitous | FND-04 | v1 |
| ONB-045 | The system shall offer downloadable sample CSV templates for assets, customers, recipients and opening handover (the asset and opening-handover headers generated from the manifest of ONB-056; amended 2026-10-29, Wave 7), each with a header row and 3 example rows (including a non-English name, an Indian-format date and an Indian-format amount) that pass preflight without errors. It shall show a link to the free inventory sheet, which opens outside the app and sends no organization data. | ubiquitous | FND-04, §7.2 | v1 |
| ONB-046 | The wizard, checklist, demo screens and every issue message shall be available in all seven locales (H-24). Serials, dates in the file and amounts shall show in Latin digits. Values from the file shall be shown as uploaded, never translated. | ubiquitous | H-24 | v1.x |

### 4.11 Wave 7 additions (2026-10-29)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| ONB-047 | While `first_rental` is not done, the checklist shall show next to it, as text, which of `add_assets`, `set_rates` and `add_customer` are still missing ("Needs: a rate, a customer"). The text is derived from the rules of ONB-002. The `first_rental` action stays enabled and opens ONB-S10, which resolves the missing items on one page. The system shall not hide an unmet prerequisite behind a failed preview: without a rate the preview fails with `NO_PRICE_POLICY` (rental-finance RF-011). `v1`. | state | FND-03, RNT-03 | v1 |
| ONB-048 | Where an organization has at least one available unit, the system shall offer the first-rental quick start (ONB-S10) to `owner` and `operations`, on the web only (H-10): one page with the sections customer, recipient, rate, and dates and units, a sticky price preview, and one primary "Reserve for ₹X" (the total, with "excl. GST" beside it; ONB-068). It is GP-S02 in quick mode (GP-066): the same preview (GP-040), the same checks and the same records as the normal flow. Where the organization has units but none is available, it shall show the missing prerequisite with a link to the import (ONB-S03) instead of the form. Where the organization has no unit at all, it shall offer the form with the "Your laptop" section first (ONB-067). `v1`. (amended 2026-10-30, design) | event | FND-03, RNT-01 | v1 |
| ONB-049 | The quick start shall create records only by sending existing commands, in this order, each with its own client `command_id` that is kept for the life of the page: `model.create` (only when the "Your laptop" section names a new model, ONB-067), `asset.create` (only for the "Your laptop" section, ONB-067), `customer.create` (or an existing customer chosen), `recipient.create`, `pricePolicy.create` (only when the model has no policy for the basis), `rental.createDraft`, then `rental.reserve` with the `preview_hash`. It shall add no command, no combined endpoint and no state. If a step is rejected, the page shall name the step, keep the earlier results, and on retry resend only the failed step with its original `command_id`. A reload shall rebuild progress from the records that exist. A user who leaves after a step keeps what that step created, and the normal flow shows it. A `POSSIBLE_DUPLICATE` warning (CUR-003) shall be shown with "Use existing customer". `v1`. (amended 2026-10-30, design) | ubiquitous | FND-03, §5.1 #7 | v1 |
| ONB-050 | The rate section shall list the models of the chosen units. For a model with no policy for the chosen basis (default `monthly`), a user with `pricePolicy.manage` shall be able to enter the rate in rupees (and optionally an expected deposit and a late fee, defaults per RF-001), and the page shall create it with `pricePolicy.create` effective from the rental's start date. For a model that already has a policy, the page shall show it read-only with "Change rate" linking to RF-S02 and shall never supersede from the quick start. A user without `pricePolicy.manage` shall see the existing rate, or `DisabledReason` "Ask an owner to set the rate" when there is none, and Reserve shall stay disabled with that reason. An operations user is such a user only while the organization setting "Operations can set rates" is off (WSP-064); while it is on, operations holds the key and enters the rate like an owner. Support never sets the rate (ADM-046). (amended 2026-12-01, founder-accepted) If the preview still fails with `NO_PRICE_POLICY`, the page shall show `rf.error.noPolicy` for the named lines. `v1`. | event | RNT-03, FIN-01 | v1 |
| ONB-051 | The customer section shall take the legal name, the billing contact's name and email (phone optional), after offering a search of existing customers. The recipient section shall default to "{name} receives the laptops" (the billing contact) and then create the recipient with `recipient.create` (CUR-007); the user may enter another recipient instead. The page shall mark no contact verified: the verification codes of CUR-001 and CUR-015 are sent as usual and shown as "Pending verification"; reserving does not wait for them, and transactional notices still go only to a verified contact (GP-034). `v1`. | ubiquitous | CUS-01, CUS-02 | v1 |
| ONB-052 | When `rental.reserve` succeeds in the quick start, the same page shall show the reserved rental with "Hand over now" (GP-063, opening GP-S12) as the primary action and "Later", without opening another screen. The organization is activated only by a real handover (ONB-004), never by reserving. `v1`. (amended 2026-10-30, design) | event | FND-03, HND-01 | v1 |
| ONB-053 | When `import.upload` receives a `.xlsx` workbook, the system shall read it into rows and then run the same mapping, preflight, dry run and commit as for CSV. It shall read the first visible sheet that has data (the user may pick another visible sheet); read stored cell values only and never evaluate a formula or follow an external link; read dates by the workbook's date system and number format and pass them on as plain dates; pass money and numbers on as exact decimal text, never as floating point; list hidden rows and columns in the file facts instead of dropping them silently; and enforce the row limit of ONB-013, a limit of 50 columns, and limits on unpacked size and entry count. It shall reject `.xls`, macro-enabled `.xlsm`, password-protected, corrupt and externally linked workbooks with `IMPORT_FILE_INVALID`. It shall parse XML with external entities and DTDs disabled. Encoding and delimiter detection (ONB-014) do not apply; the file facts show "Excel workbook · sheet {name}". The stored file and the report rules of ONB-018 are unchanged. `v1.x`. | event | FND-04, H-24 | v1.x |
| ONB-054 | When `import.validate` finishes with no row in `error` or `warning`, no undecided duplicate, no unknown-model decision and no row skipped by decision, the wizard shall show check and review as one screen (the ONB-S05 route redirects to ONB-S06): the dry-run counts, "Nothing has been saved yet", and the commit button as the explicit confirmation (ONB-027). The wizard shall then show five steps ("Step 3 of 5: Check and review"). Where the file has opening-handover rows, the screen shall keep the "I have reviewed this" confirmation, because those rows create custody. When any issue exists, the two screens stay separate. The commit rules (ONB-028…032) are unchanged. `v1`. | state | FND-04 | v1 |
| ONB-055 | When an import of assets commits and the report is shown (ONB-065), the report shall offer "Rent one of these now" as the primary next step, opening ONB-S10 with the model of the first created available unit preselected, ahead of "Print labels". `v1`. (amended 2026-10-30, design) | event | FND-03, FND-04 | v1 |
| ONB-056 | The system shall publish the asset import columns as one manifest in `packages/contracts` ([Appendix B](#appendix-b-asset-template-column-manifest)): per column its header text, whether it is required, its target field and its allowed values, including the optional `Asset tag` (target `asset_tag`, CAT-051) and `Label code` (target `label_code`, CAT-050) columns and the opening-handover columns. The asset and opening-handover sample CSVs (ONB-045), the asset system mapping template (ONB-020) and the marketing site's inventory sheet and handoff files (MKT-020, MKT-022) shall be generated from it, and a CI check shall fail when any of them differs from it. A manifest change is a versioned contract change. `v1`. | ubiquitous | FND-04, BIZ-04 | v1 |
| ONB-057 | When an asset file maps the `Label code` column, the import shall need one label key for the file (the batch key of a staged first import, ONB-058, or a claim key the user types in ONB-S03), held only for this import and never shown, logged or stored in plain text. `import.validate` shall check each code as CAT-050 does without claiming anything; a code that cannot be bound shall be the row error `ROW_BAD_VALUE` with the one reason `cat.field.labelCodeInvalid`, whatever the case. A duplicate `Asset tag` inside the file or against an existing unit shall be the row error `ROW_BAD_VALUE` with `cat.field.tagDuplicate`. Codes are claimed and bound only inside the `import.commit` transaction (ONB-029, CAT-050). From v1.x, when import revert ships (ONB-038), a revert voids the units but never unbinds a code (CAT-010). `v1`. (amended 2026-12-01, integration: the revert clause is v1.x, queue #109) | event | FND-04, BIZ-29 | v1 |
| ONB-058 | When a user arrives at the first-run import with a staged `assets_csv` payload from the marketing site (MKT-019, MKT-022, MKT-035), the system shall upload it through `import.upload` only after the account and organization exist, validate it against the `handoff_v1` schema of `packages/contracts` (an unknown version or kind is refused with `IMPORT_FILE_INVALID`), apply the asset system mapping template, take the payload's batch key as the import's label key (ONB-057), and then run the normal preflight, dry run and commit (ONB-019…033). It shall never commit without the user's explicit confirmation of the `plan_hash`, and shall treat every staged value as untrusted input. `v1`. | event | FND-04, BIZ-09 | v1 |
| ONB-059 | While a staged `assets_csv` payload is waiting for this user (MKT-037), the setup checklist (ONB-S01) shall show one line above the items, "Start with: my {count} units from QR labels", whose action opens the staged first import (ONB-058). The line shall show the count and field names only, never row contents. The line disappears when the staged import is committed or discarded. `v1`. From v1.x, when the demo workspace ships (ONB-007): if the user chose sample data (WSP-058 `sample_data`), the staged payload shall wait and the demo shall offer "Start with my real data". (amended 2026-12-01, integration: the demo clause is v1.x, queue #109) | state | FND-03, FND-04, BIZ-09 | v1 |
| ONB-060 | When a staged `quote` payload exists (MKT-025), the quick start (ONB-S10) shall open pre-filled from it: customer legal name and contact, start and end dates, basis, models and quantities, and each model's rate as the entered value of the rate field (ONB-050). The pre-fill shall create nothing: records are still created only by the commands of ONB-049 after the user submits, an existing price policy is never changed from it, and the preview is recomputed by `pricing.preview` from server data (the quote's totals are never used). A model in the quote that is not in the organization's catalog shall be shown as "Not in your catalog" and left out. The payload is untrusted input validated against `packages/contracts`. `v1.x`: the quote calculator that stages the payload (BIZ-05) is deferred to v1.1 ([launch-scope §7.1](../../strategy/launch-scope.md)). (amended 2026-12-01, integration: retagged from v1, queue #109) | event | FND-03, RNT-01, BIZ-05 | v1.x |
| ONB-061 | When a demo workspace has had no activity for 30 days (no command and no session in it), the retention job (`retention.run`, LGL-021) shall remove it as ONB-011 does. The demo banner (ONB-008) shall say "This demo is removed after 30 days without use". This follows the single retention schedule (LGL Appendix A row R18, LGL-OQ-10). `v1.x`: the demo workspace is not in v1 (ONB-007; [cto-review §8.6](../../strategy/cto-review.md) item 6, [launch-scope §7.1](../../strategy/launch-scope.md)). (amended 2026-12-01, integration: retagged from v1, queue #109) | state | FND-03, §9.4 | v1.x |

### 4.12 Design changes (2026-10-30)

From [spec-change-list](../../design/spec-change-list.md) SC-ONB-01…07. They change screens and routing only; every command, check and invariant is as before.

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| ONB-062 | When an owner finishes the first-run start choice (WSP-058), the system shall route straight to the first step of the choice: "My file" opens the import (ONB-S03) and "One laptop by hand" opens the first-rental quick start (ONB-S10). From v1.x, "Sample data" opens the demo (ONB-S02); in v1 the demo does not exist, so that choice is not offered (ONB-OQ-18; amended 2026-12-01, integration, queue #109). The checklist shall not be an intermediate screen. It shall remain reachable as the Home card, at `/welcome`, and through the sidebar row "Continue setup · {done} of {total}" that app-shell shows until activation (ONB-004). | event | FND-03 | v1 |
| ONB-063 | When the user chooses a file in ONB-S03, the system shall upload it (`import.upload`) and show the detected file facts and the matched mapping on the same page, collapsed (ONB-020). An unmatched or incomplete mapping shall expand in place with the mapping controls of ONB-S04. The import kind shall default to Assets after "My file". Nothing is saved before the user confirms the commit, and Continue shall stay disabled with a reason while a mandatory field is unmapped (ONB-019). | event | FND-04 | v1 |
| ONB-064 | The system shall show the eight checklist items in three groups, "Set up" (`workspace`, `invite_team`, `add_models`), "Add your laptops" (`add_assets`, `set_rates`, `print_labels`) and "First rental" (`add_customer`, `first_rental`), each with a time estimate, and shall label each item with one plain status: "Completed", "Incomplete" or "Cannot start yet". "Cannot start yet" is derived, grey and unlinked, and names what comes first (`set_rates` without a model; `print_labels` without a unit). `first_rental` shall never show it: its action stays enabled (ONB-047). The card shall show the free asynchronous setup help (D-7) as a link to the app-shell help entry; it is not a chat. Grouping and statuses change the display only: the order of ONB-001 and the rules of ONB-002 are unchanged. | ubiquitous | FND-03 | v1 |
| ONB-065 | While `import.commit` runs, the system shall show its progress on the review page (ONB-S06). When the commit finishes with no row skipped, no error and no failure, and an asset import created at least one available unit, the system shall continue straight to the first-rental quick start (ONB-S10) with a summary strip ("Imported {n} assets") that links to the report. The report (ONB-S07) shall open from "View report", from the import history, and automatically when any row was skipped or failed or when no available unit was created. The revert rules (ONB-038) are unchanged. | event | FND-04 | v1 |
| ONB-066 | When the first handover completes, the system shall show the soft upgrade moment (plans-and-subscription SUB-056) on Home at the user's next visit and not on the handover receipt. The receipt (GP-S12) shall show "You're set up" and up to three next steps taken, in checklist order, from the items that are not done, and no plan UI (DS-052). | event | FND-03, BIZ-09 | v1 |
| ONB-067 | Where the organization has no unit at all, the quick start (ONB-S10) shall show a "Your laptop" section first, with the model (an existing model, or a new one named in the section), the serial number and the model's required accessories (CAT-004), and shall create the records with `model.create` (only for a new model, needs `model.manage`) and `asset.create` (needs `asset.create`), in that order and before `customer.create`, under the rules of CAT-007…010 and CAT-013. A user without the needed permission shall see `DisabledReason` "Ask an owner to add a laptop". The created unit starts `available` and is the preselected unit. | event | FND-03, RNT-01, AST-01 | v1 |
| ONB-068 | The quick start's primary action shall read "Reserve for ₹{total}", where the total is the previewed total and "excl. GST" is shown beside it (rental-finance RF-S04 rule). It shall be enabled only while the preview matches the inputs (GP-040). | state | RNT-01, FIN-01 | v1 |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md). All are **online-only**. `import.commit` and `demo.create`/`demo.remove` return `202` and finish in a background job (ADR-0010); the SDK shows the job's progress. The reads `onboarding.progress`, `import.get`, `import.list`, `import.rows` and `importTemplate.list` use the read API, not commands.

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `import.upload` (optional label key; staged payload, Wave 7) | online-only | `import.run` | Import created with `import_id` (client UUID), status `uploaded`; encoding, delimiter, headers and 5 preview rows returned | `IMPORT_FILE_INVALID`, `IMPORT_TOO_LARGE`, `RATE_LIMITED`, `VALIDATION_FAILED` | ONB-013..015, ONB-018, ONB-043, ONB-057, ONB-058 |
| `import.validate` | online-only | `import.run` (+ kind permissions) | Mapping, value maps, constants and decisions saved; per-row results and dry-run report stored; status `validated`. Creates no business record. May run many times | `DUPLICATE_SERIAL_IN_FILE`, `VALIDATION_FAILED`, `INVALID_TRANSITION`, `NOT_FOUND`, `FORBIDDEN` | ONB-019, ONB-021..027, ONB-034, ONB-037 |
| `import.commit` | online-only (job) | `import.run` (+ kind permissions) | Records created in one transaction; pool label codes claimed and bound (CAT-050); status `committed`; result report | `IMPORT_HAS_ERRORS`, `IMPORT_STALE`, `IMPORT_IN_PROGRESS`, `INVALID_TRANSITION`, `NOT_FOUND`, `FORBIDDEN` | ONB-028..033, ONB-035, ONB-036, ONB-057 |
| `import.revert` | online-only | `import.revert` | Records voided; status `reverted`. `check_only` returns the verdict | `IMPORT_NOT_REVERTIBLE`, `INVALID_TRANSITION`, `NOT_FOUND` | ONB-038..040 |
| `importTemplate.save` | online-only | `import.run` | Template saved or replaced | `VALIDATION_FAILED` | ONB-020 |
| `demo.create` | online-only (job) | `demo.manage` | Demo org created and seeded; user is its owner | `DEMO_EXISTS`, `RATE_LIMITED` | ONB-007 |
| `demo.remove` | online-only (job) | `demo.manage` (owner of the demo); also run by `retention.run` after 30 days without use (ONB-061) | Demo org and data deleted | `NOT_FOUND` | ONB-011, ONB-061 |

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, online-only | `import.upload`, `import.validate`, `import.commit`, `import.revert`, `importTemplate.save`, `demo.create`, `demo.remove`. The vocabulary already reserves the first four. `importTemplate.save`, `demo.create` and `demo.remove` are added here. |
| CMD §5.2 errors | `422 IMPORT_HAS_ERRORS` (`onb.error.importHasErrors`) · `409 IMPORT_NOT_REVERTIBLE` (`onb.error.notRevertible`) · `422 DUPLICATE_SERIAL_IN_FILE` (`onb.error.dupSerialInFile`) · `422 IMPORT_FILE_INVALID` (`onb.error.fileInvalid`) · `413 IMPORT_TOO_LARGE` (`onb.error.tooLarge`) · `409 IMPORT_STALE` (`onb.error.stale`) · `409 IMPORT_IN_PROGRESS` (`onb.error.inProgress`) · `409 DEMO_EXISTS` (`onb.error.demoExists`) · `403 DEMO_WORKSPACE_RESTRICTED` (`onb.error.demoRestricted`). `NOT_FOUND`, `FORBIDDEN`, `VALIDATION_FAILED`, `INVALID_TRANSITION`, `RATE_LIMITED` are reused. |
| Permission keys | `import.run` (owner, operations) · `import.revert` (owner) · `demo.manage` (owner). Add to workspace-and-team Appendix A as a new group "A.9 Onboarding and import". |
| Audit events | `import_uploaded`, `import_committed`, `import_failed`, `import_reverted`, `import_template_saved`, `demo_created`, `demo_removed` |
| Wave 7 (2026-10-29) | **None.** The quick start sends `customer.create`, `recipient.create`, `pricePolicy.create`, `rental.createDraft` and `rental.reserve` as registered; `.xlsx` reuses `import.upload` and `IMPORT_FILE_INVALID`. No new command, error code or permission key. The quick start needs `customer.manage`, `recipient.manage`, `rental.createDraft` and `rental.reserve`, plus `pricePolicy.manage` only for the rate section. Read `onboarding.progress` gains the item `set_rates` and a `needs` list for `first_rental`. Integration additions (MKT, LGL): still no new command, error code or permission key. Design changes 2026-10-30: **none**; the "Your laptop" section (ONB-067) sends the registered `model.create` and `asset.create` (the change list calls the first `assetModel.create`; the registry name is `model.create`). `import.upload` takes an optional label key and a staged `handoff_v1` payload; label and tag problems reuse the row issue `ROW_BAD_VALUE`; demo removal by `retention.run` reuses the `demo_removed` audit event |

### 5.y Design-system requests

- `WizardSteps` (composite, W; E.7): ordered steps with current, done and blocked states; announces "Step 3 of 6: Check"; steps are links only for done steps. Needed by ONB-S03..S07. Wave 7: N comes from data (five steps when ONB-054 applies) and the `compact` variant (DS-054).
- `FileDropzone` (composite, W; E.7): a button plus drop target for one file; keyboard-operable; shows file name, size and an error; never the only way to pick a file. Wave 7: shows `accept` (`.csv`, `.xlsx`), `maxBytes` and `maxRows` as text (DS-054).
- `StateBadge` mappings for the new enums (import status, row outcome, demo status): see §5.z.
- `DataTable` virtualised mode (already requested by CMD-040) is used for up to 10,000 rows. Server-side paging and filtering, never client-side.
- Reuse: `ConfirmDangerous`, `DisabledReason`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `StateBadge`, `CountTile`, `RecordHeader`, `PrimaryActionBar`, `ScanField` (optional, to fix a serial cell), `OrgDate`, `MoneyAmount`, `OfflineBanner`, `StaleLabel`.

### 5.z Cross-spec asks

- **_vocabulary.md:** add enums.
  - `import.kind`: `assets` · `customers` · `recipients` · `opening_handover`.
  - `import.status`: `uploaded` · `validated` · `committing` · `committed` · `failed` · `reverted` · `discarded`.
  - `import.row_status`: `ready` · `warning` · `error` · `skipped` · `created`.
  - `import.duplicate_policy`: `skip` · `keep_first` · `reject_file` · `create_anyway` (customers only).
  - `import.model_policy`: `reject_rows` · `create_models`.
  - `org.kind`: `real` · `demo`; `demo.status`: `seeding` · `ready` · `removing`.
  - `onboarding.item`: the eight ids of ONB-001 (`set_rates` is new, 2026-10-29).
  - Reserve the command names `importTemplate.save`, `demo.create`, `demo.remove`.
- **workspace-and-team:**
  - Add the keys in §5.x to Appendix A.
  - `member.invite` must return `DEMO_WORKSPACE_RESTRICTED` in a demo organization (ONB-010).
  - After WSP-S04 "Create workspace", route to the setup checklist ONB-S01. (amended 2026-10-30, design) On first run the start choice (WSP-058) routes straight to its first step (ONB-062); the checklist is not an intermediate screen. WSP-058 is in an Approved spec and is not edited here; the integrator confirms its routing.
  - The org switcher shows the "Demo" label (ONB-008). Demo orgs are excluded from plan user limits (WSP-OQ-07).
- **asset-catalog:**
  - Honour a `voided` flag (ONB-040) in lists, search, sync, uniqueness (CAT-009) and counts; keep business IDs unused (CAT-008).
  - Expose the create function used by CAT-007 for batch use inside one transaction.
  - Link the empty state to the import wizard (CAT-S01).
  - H-15 lists `retired` as an import state but CAT-011 excludes it; this spec does not import retired rows (ONB-OQ-05).
  - ~~A "your own asset tag" field is not in P0 (ONB-OQ-06).~~ Wave 7: asset-catalog adds the optional `asset_tag` (CAT-051) and the pool claim inside `import.commit` (CAT-050); this spec maps the `Asset tag` and `Label code` columns (ONB-056, ONB-057).
- **customers:** honour `voided`; expose `customer.create` and `recipient.create` domain functions for batch use; link the empty state to the wizard.
- **rental-golden-path:**
  - Expose an internal domain function `createOpeningRental` that writes rental, line, reservation and the `opening_balance` movement through the movement writer without scan, evidence, contract, acknowledgement link or notice (ONB-035, ONB-036). The asset-catalog spec already asks for the `opening_balance` writer.
  - A compensating-movement writer for revert (method `system`, reason `import_revert`).
  - Mark such rentals "Opening balance (imported)" and let `return.scanIn` work on them as on any line.
- **rental-finance:** opening rentals have no price breakdown or expected deposit and post no ledger entry; the operator records a deposit afterwards with `deposit.record` (ONB-OQ-01). Confirm that no screen assumes every active rental has a deposit.
- **notifications:** no notice for opening rentals, and none from demo organizations (ONB-009, ONB-036).
- **search-and-history:** exclude voided records; label records created by import ("Imported").
- **home-and-reports (parallel):** host the compact checklist card from ONB-S01 on Home for `owner` and `operations` until activated; reports exclude demo organizations.
- **app-shell:** More tab item "Setup checklist" (mobile) and Home help-menu item (web) for `owner`/`operations`; the import routes live under Assets (`/import/...`) and appear in breadcrumbs.
- **asset-lifecycle-advanced (P1 outline):** AST-09 batch creation reuses this spec's parser, preflight and all-or-nothing rule.
- **rental-finance (read only, not edited):** keep `NO_PRICE_POLICY` (RF-011) and `rf.error.noPolicy` as they are; expose the policy status (`active`, `scheduled`, `ended`) for the `set_rates` rule; confirm that the quick start may send `pricePolicy.create` (RF-002) for a model and basis that has no policy.
- **rental-golden-path:** GP-066 (quick mode of GP-S02), GP-063 ("Hand over now") and GP-S12 are the targets of ONB-048 and ONB-052.
- **workspace-and-team:** the checklist is now eight items, so any text that says "seven" (and the Home checklist card "3 of 8") must follow. `pricePolicy.manage`: owner always; operations only while the org setting 'Operations can set rates' is on (WSP-064). (amended 2026-12-01, review)
- **home-and-reports:** the compact checklist card shows `{done} of {total}` and the `Needs:` line (ONB-047); no change to the card's rules.
- **app-shell:** route `/welcome/first-rental` (web) for ONB-S10, with breadcrumbs. (amended 2026-10-30, design) The sidebar row "Continue setup · {done} of {total}" until activation (SHC-06, ONB-062) is owned by app-shell.
- **home-and-reports / plans-and-subscription (2026-10-30, design):** before activation the grouped checklist card takes the Home "Needs you" slot (HOM-S01); the soft upgrade moment appears on Home at the next visit after the first handover, not on the receipt (ONB-066).
- **rental-golden-path (2026-10-30, design):** the GP-S12 receipt shows "You're set up" and next steps only, no plan UI (ONB-066).
- **design-system:** DS-054 (WizardSteps, FileDropzone), DS-056 not needed here.
- **security / standards (STD):** `.xlsx` needs an approved reader library with zip-bomb and XXE limits (ONB-053). Not a spec change; a dependency decision for the integrator.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. The checklist (ONB-S01) is a Home card plus the page `/welcome`. The import wizard lives under **Assets → Import** (web only); **Import history** is a link on ONB-S03 and on the checklist.

### 6.1 Screen inventory

| Screen ID | Name | Platform | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| ONB-S01 | Setup checklist | W, M | `/welcome`; Home card; sidebar "Continue setup" row; More → Setup checklist | owner, operations | The next not-done item's action | Home card; sidebar row; help menu (not shown after workspace creation: ONB-062) | ONB-001..006, ONB-047, ONB-062, ONB-064 |
| ONB-S02 | Demo workspace | W | `/welcome/demo` | owner | Open demo workspace (or Create demo workspace) | S01 side card | ONB-007..012 |
| ONB-S03 | Import: choose, upload and map | W | `/import` (Assets → Import) | owner, operations | Upload file, then Continue | First-run "My file" (ONB-062), S01, Assets and Customers empty states, Assets list | ONB-013..018, ONB-044, ONB-045, ONB-053, ONB-063 |
| ONB-S04 | Import: map columns (the expanded mapping on the S03 page; the route stays for links) | W | `/import/:importId/map` | owner, operations | Continue to check | S03 | ONB-019, ONB-020, ONB-034, ONB-053, ONB-063 |
| ONB-S05 | Import: check (preflight) | W | `/import/:importId/check` | owner, operations | Continue to review | S04 | ONB-021..026, ONB-037, ONB-054 |
| ONB-S06 | Import: review (dry run) and commit progress | W | `/import/:importId/review` | owner, operations | Import N records | S05 | ONB-027, ONB-030, ONB-054, ONB-065 |
| ONB-S07 | Import: report | W | `/import/:importId/report` | owner, operations | Done (or Retry on failure) | "View report"; S08 row; S06 commit when anything was skipped or failed (ONB-065) | ONB-028..033, ONB-035, ONB-036, ONB-055, ONB-065 |
| ONB-S08 | Import history | W | `/import/history` | owner, operations | Open report | S03, S01 | ONB-033, ONB-038 |
| ONB-S09 | Revert import (dialog) | W | over S07/S08 | owner | Revert import | S07, S08 | ONB-038..040 |
| ONB-S10 | First rental quick start | W (M: "Continue on web") | `/welcome/first-rental` | owner, operations | Reserve for ₹X | First-run "One laptop by hand" (ONB-062); S01 `first_rental` Start; clean import commit (ONB-065); S07 "Rent one of these now"; GP-S01 first-run empty state | ONB-047..052, ONB-066..068, GP-066 |

### 6.2 Per-screen spec

Each screen answers the operator question "what do we own" at setup time: what is in the system, and what is next to do.

#### ONB-S01 Setup checklist

- **Purpose:** what is set up, and what is next.
- **Content priority:**
  1. Heading with progress "3 of 8 done"
  1a. Wave 7 (ONB-059): while staged data waits, one line "Start with: my {count} units from QR labels" with "Continue"
  2. The eight items in fixed order under three group headings (Set up · Add your laptops · First rental), each heading with a time estimate; each item has one plain status (Completed / Incomplete / Cannot start yet, grey and unlinked, naming what comes first; "Optional" on `invite_team`) and one action; under `first_rental`, the text of what is still missing (ONB-047, ONB-064)
  3. Side card "Try with sample data" (opens S02)
  3a. Free setup help link (D-7), a link to the app-shell help entry, not a chat (ONB-064)
  4. Side card "Need the label sheet?" and the inventory-sheet link
  5. After activation: a single line "You're set up", with the card hideable
- **Where it lives (ONB-062):** on first run the start choice routes to its first step and the checklist is not an intermediate screen. It is the Home card (taking the "Needs you" slot until activation), the page `/welcome`, and the sidebar row "Continue setup · {done} of {total}". (amended 2026-10-30, design)
- **Actions:** primary is the first not-done item's action. "Hide checklist" is secondary.
- **Data:** `onboarding.progress` (one synced row). No command.

```
Web S01 (lg+)
┌ Welcome, Priya ─────────────────────────────────── [ Skip to Home ] ─┐
│ 3 of 8 done · finish your first rental without a call               │
│ ▓▓▓░░░░░                                                             │
│ ┌ Setup ─────────────────────────────┐ ┌ Try with sample data ──────┐│
│ │ Set up · about 3 min               │ │ 40 fictional laptops and   ││
│ │ ✓ Create workspace       Completed │ │ 3 customers. Your real     ││
│ │ ✓ Invite team (optional) Completed │ │ workspace stays clean.     ││
│ │ ✓ Add laptop models      Completed │ │ [ Open demo workspace ]    ││
│ │ Add your laptops · about 10 min    │ ├────────────────────────────┤│
│ │ ○ Import or add assets   [ Start ] │ │ Free inventory sheet  ↗    ││
│ │ ○ Set your rates         [ Start ] │ │ Sample CSV templates       ││
│ │ ○ Print labels  Cannot start yet   │ │ Free setup help  ↗         ││
│ │ First rental · about 5 min         │ └────────────────────────────┘│
│ │ ○ Add your first customer [ Start ]│                               │
│ │ ○ Complete a first rental [ Start ]│                               │
│ │   Needs: assets, a rate, a customer│                               │
│ └────────────────────────────────────┘                               │
└──────────────────────────────────────────────────────────────────────┘
Mobile S01: one scrolling list; rows as above; web-only items show
"Continue on web" instead of a button.
```

#### ONB-S02 Demo workspace

- **Purpose:** try Gearlivo without touching real data.
- **Content priority:**
  1. What the demo contains and that it is separate
  2. State: not created / preparing / ready
  3. Primary "Create demo workspace" or "Open demo workspace"
  4. Secondary "Remove demo workspace" (`ConfirmDangerous`)
  5. Rules in plain words: no invites, no real messages sent
- **Inside the demo:** every screen shows the demo banner (`StatusChip` "Demo" and text "Sample data. Nothing here is real or sent.") and the Switch back action.

#### ONB-S03 Import: choose, upload and map (one page, ONB-063)

- **Content priority:**
  1. "What are you importing?" four choices: Assets, Customers, Recipients, Units already with customers (opening handover). A hint shows the recommended order: customers, recipients, assets, opening handover.
  2. `FileDropzone` and "Choose file"
  3. Saved template for this kind (if any)
  4. "Download a sample CSV" per kind, and the link to the free inventory sheet
  5. Link "Import history"
  6. After a file is chosen (ONB-063): the file is uploaded at once and, on the same page, the detected facts and the matched mapping appear collapsed ("We matched your columns", ONB-020). An unmatched mapping expands in place with the controls of ONB-S04. The kind defaults to Assets after "My file". (amended 2026-10-30, design)
- **Rules shown:** "CSV or Excel .xlsx. Up to 10,000 rows, 10 MB." (`.xlsx` from v1.x, ONB-053; in v1 the text reads "CSV only. In Excel, save as CSV UTF-8.") (amended 2026-10-29, Wave 7)
- **Label key (Wave 7, ONB-057):** shown when the asset file has a `Label code` column and no staged batch key: "Label key from your label kit" (`onb.upload.labelKey`), one field, masked after entry.
- **Staged first import (Wave 7, ONB-058):** opened from "Start with: my N units from QR labels", the kind is Assets, the file is the staged payload and the system template is applied; the user lands on the check step.
- **Data:** `import.upload`; `importTemplate.list`.

#### ONB-S04 Import: map columns (the expanded mapping of the S03 page, ONB-063)

The content below renders inside the S03 page; the route `/import/:importId/map` opens the same page with the mapping expanded. (amended 2026-10-30, design)

- **Content priority:**
  1. Detected file facts: encoding, delimiter (each overridable), row count; for an Excel workbook the sheet (selectable among visible sheets) and any hidden rows or columns (ONB-053)
  1a. When a saved template or the sample headers match (ONB-020): "We matched your columns" with the mapping collapsed under "Change mapping"; Continue goes straight to the check (amended 2026-10-29, Wave 7)
  2. Mapping table: one row per Gearlivo field (mandatory marked), a column select, the first 5 sample values as they will be read
  3. Constants for unmapped mandatory fields
  4. Value maps for allowed-value fields (condition, state, category, status "with customer")
  5. Ignored columns list
  6. "Save as template" (`importTemplate.save`)
  7. For asset files with rows *with customer*: an "Opening handover" section mapping customer, recipient, start date, due date
- **Primary:** "Continue" (disabled with reason while a mandatory field is unmapped).

```
Web S04
┌ Assets / Import ─────────────────────────── ●──●──○──○──○──○ ┐
│ File: laptops.csv · UTF-8 (BOM) ▾ · delimiter: comma ▾ · 415 rows       │
│ Gearlivo field        Column in your file     First rows (as read)      │
│ Serial number *       [ Serial No.       ▾]   8H2K4Q3 · C02FQ1 · 5CD3…  │
│ Model *               [ Model            ▾]   Dell Latitude 5440 · …    │
│ Condition grade *     [ Use one value: B ▾]   B for all rows            │
│ Purchase date         [ Bought on        ▾]   15/08/2025 → 15 Aug 2025  │
│ Purchase cost         [ Cost (Rs)        ▾]   1,50,000 → ₹1,50,000      │
│ Status                [ Status           ▾]   New → A?  [Map values…]   │
│ Ignored columns (2): Remarks, Vendor GST                                │
│ [ Save as template ]                      [ Back ]  [ Continue ]        │
└─────────────────────────────────────────────────────────────────────────┘
```

#### ONB-S05 Import: check (preflight)

- **Content priority:**
  1. Summary banner: "412 rows ready, 3 need attention. Nothing has been saved yet."
  2. Count tiles: ready, warnings, errors, duplicates to decide
  3. Duplicate groups with the decision control per group and a bulk "Apply to all"
  4. Model policy for unknown models (`reject_rows` / `create_models`)
  5. Issue table, virtualised: row, column, value, issue, action (fix value, skip), filter by issue
  6. "Download error report"
- **Fast lane (ONB-054):** when there is no error, warning, duplicate or model decision, this screen is skipped and its route redirects to S06, which then reads "Check and review" (five steps in all). (amended 2026-10-29, Wave 7)
- **Rules:** the primary stays disabled until no error and no undecided duplicate remains, or the user chose "Skip all rows with errors". Choosing `reject_file` asks for confirmation and discards the import.

```
Web S05
┌ Assets / Import ─────────────────────────── ●──●──●──○──○──○ ┐
│ ⚠ Preflight: 412 rows ready, 3 need attention. Nothing has been saved. │
│ [Ready 412] [Warnings 1] [Errors 1] [Duplicates to decide 2]           │
│ Duplicate serials                                                      │
│  8H2K4Q3  rows 17, 214      ( ) Skip both (•) Keep first ( ) Reject file│
│  5CD3192  already GL-000087 (•) Skip      ( ) Reject file              │
│ Unknown models (2)  (•) Create them   ( ) Reject those rows            │
│ ┌ Row ┬ Column        ┬ Value        ┬ Issue                ┬ Action ┐ │
│ │ 88  │ Warranty end  │ 31/02/2025   │ Not a real date      │ Fix    │ │
│ └─────┴───────────────┴──────────────┴──────────────────────┴────────┘ │
│ [ Download error report ]                      [ Back ] [ Continue ]   │
└────────────────────────────────────────────────────────────────────────┘
```

#### ONB-S06 Import: review (dry run)

- **Content priority:**
  1. "This is what will happen" counts: records to create, to skip, errors skipped
  2. Models to create (list)
  3. Opening handover: N units with M customers
  4. Nothing is changed until you confirm; you can revert later if nothing has used these records
  5. Primary "Import 412 assets"
  5a. While the commit runs, its progress shows here ("Importing… 6,200 of 10,000"); when it finishes clean, the page continues to ONB-S10 with a summary strip (ONB-065) (amended 2026-10-30, design)
  6. Fast lane (ONB-054): with zero issues this screen also carries the check summary ("No issues found. Nothing has been saved yet."), the button is the explicit confirmation and the "I have reviewed this" box is removed, unless the file has opening-handover rows (then the box stays) (amended 2026-10-29, Wave 7)
- **Data:** the stored dry-run report and `plan_hash`; `import.commit`.

#### ONB-S07 Import: report

The running progress shows on ONB-S06 (ONB-065). This screen opens from "View report", from the import history, and automatically when any row was skipped or failed or no available unit was created. (amended 2026-10-30, design)

- **Content priority:**
  1. Running: progress "Importing… 6,200 of 10,000" (survives reload; shown on S06, kept here for a reload of this route)
  2. Done: counts created, skipped, errors; "All or nothing: nothing was half-saved"
  3. Failed: reason and failing row; nothing was saved; Retry
  4. Result table: row, outcome, business ID link or skip reason (virtualised)
  5. Download result report; next suggested step (for assets: primary "Rent one of these now" opening S10, then "Print labels", ONB-055) (amended 2026-10-29, Wave 7)
  6. Secondary "Revert this import" (opens S09)

```
Web S07 (done)
┌ Assets / Import ─────────────────────────── ●──●──●──●──●──● ┐
│ ✓ Imported 410 assets · skipped 2 · errors skipped 0                   │
│ Opening handover: 38 units now with 6 customers (since their dates)    │
│ [Created 410] [Skipped 2] [Errors 0]                                   │
│ ┌ Row ┬ Outcome  ┬ Result                                            ┐│
│ │ 1   │ Created  │ GL-000231                                         ││
│ │ 17  │ Skipped  │ Duplicate of row 214 (kept first)                 ││
│ └─────┴──────────┴───────────────────────────────────────────────────┘│
│ [ Download report ] [ Print labels ]              [ Revert this import ]│
└────────────────────────────────────────────────────────────────────────┘
```

#### ONB-S08 Import history

- **Content priority:** table of imports (file name, kind, who, when, status, counts); filters by kind and status; row opens S07; "Revert" shown only for `committed` imports to the owner.
- **Empty state:** "No imports yet" with "Import assets".

#### ONB-S09 Revert import (dialog)

- **Content priority:**
  1. The verdict from `import.revert` with `check_only` (loaded on open)
  2. If allowed: the consequence text (what will be voided; serials freed; IDs not reused); `ConfirmDangerous`, cancel is default focus
  3. If blocked: the reason list (first 50 records, with count), each with the event that touched it; no confirm button, "Close" only

#### ONB-S10 First rental quick start (new, 2026-10-29)

- **Purpose:** what's next: get from an imported fleet to a reserved rental on one page, without learning the wizard first. It is GP-S02 in quick mode (GP-066), so every record and check is the normal flow's.
- **Content priority:**
  1. Heading, and what is still needed ("Needs: a customer"), derived like ONB-047
  2. Customer: search existing, or legal name and billing contact (name, email, optional phone)
  3. Recipient: "{name} receives the laptops" (on by default), or another name and email
  3a. "Your laptop" first, only when the organization has no unit at all: model (existing or new), serial number, the model's required accessories (ONB-067)
  4. Rate: per model, monthly by default; existing rate shown read-only
  5. Dates and units: start and end date (`DateRangeField`), model and count, the lowest-numbered eligible units with "Change units" (S03 picker inline)
  6. Sticky price preview (per-line rationale, expected deposit, terms version) and the primary "Reserve for ₹X" with "excl. GST" beside the total (ONB-068)
  7. After success, on the same page: the reserved rental, primary "Hand over now" (GP-063), secondary "Later" (ONB-052)
- **Layout:** web only. Form column (four sections) and a preview column at lg and above; one column below.
- **Actions:** primary "Reserve for ₹X" (enabled when the preview matches the inputs, GP-040). Secondary "Cancel" (leaves; created records stay, ONB-049). No dangerous action.
- **Data:** `useCustomers`, `useRecipients`, `usePricePolicies`, `useEligibleUnits`, `pricing.preview`. Commands, in order: `model.create` and `asset.create` (only for "Your laptop", ONB-067), `customer.create`, `recipient.create`, `pricePolicy.create`, `rental.createDraft`, `rental.reserve` (ONB-049). (amended 2026-10-30, design)
- **Guards:** units exist but none is available → the missing prerequisite and a link to the import; no unit at all → the "Your laptop" section (ONB-067); no `pricePolicy.manage` and no rate → Reserve disabled with "Ask an owner to set the rate" (ONB-050); a failed step is named and retried alone.
- **From a quote (Wave 7, ONB-060):** a staged `quote` payload pre-fills the four sections, with the line "Filled in from your quote. Check before you reserve." (`onb.quick.fromQuote`); models not in the catalog are listed as "Not in your catalog" (`onb.quick.notInCatalog`).

```
Web S10 (lg+)
┌ Welcome / First rental ───────────────────────────────────────────────────┐
│ Reserve your first rental                  Needs: a customer               │
│ ┌ 1 Customer ──────────────────────────┐ ┌ Price preview ───────────────┐ │
│ │ [ Search customers…        ] or new  │ │ 2 × Dell Latitude 5440        │ │
│ │ Legal name   [ Northwind Tech      ] │ │ ₹1,500 × 3 months   ₹9,000    │ │
│ │ Contact      [ Riya Sharma         ] │ │ Expected deposit    ₹10,000   │ │
│ │ Email        [ riya@northwind.in   ] │ │ Terms version 1 will apply    │ │
│ ├ 2 Recipient ─────────────────────────┤ └───────────────────────────────┘ │
│ │ [x] Riya Sharma receives the laptops │                                   │
│ ├ 3 Rate ──────────────────────────────┤                                   │
│ │ Dell Latitude 5440  Monthly [₹1,500 ]│                                   │
│ │ Applies from 1 Nov                   │                                   │
│ ├ 4 Dates and units ───────────────────┤                                   │
│ │ 1 Nov → 31 Jan · Dell Latitude × [2] │                                   │
│ │ GL-000231, GL-000232  [Change units] │                                   │
│ └──────────────────────────────────────┘   [ Reserve for ₹9,000 ] excl. GST │
└────────────────────────────────────────────────────────────────────────────┘
```

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Checklist rows | `Card` list, `Button` | `Card`, `Button` | `StateBadge`, `PrimaryActionBar` | Done/Not done/Optional with icon and text |
| Progress bar | `Progress` | `Progress` | — | With text "3 of 8 done" |
| Demo banner | `Alert` | n/a | `StatusChip`, `DisabledReason` | Text plus chip, never colour alone |
| Demo remove | `AlertDialog` | n/a | `ConfirmDangerous` | Consequence text |
| Wizard header | `Breadcrumb`, ordered list | n/a | `WizardSteps` (DS request §5.y) | |
| File pick | `Input type=file`, drop zone | n/a | `FileDropzone` (DS request §5.y) | Keyboard path through the button |
| Kind choice | `RadioGroup` | n/a | — | Each with a one-line description |
| Detected file facts | `Select`, `Badge` | n/a | `StatusChip` | Warning chip for Windows-1252 fallback |
| Mapping table | `Table`, `Select` | n/a | `DataTable` | Required marker with text "Required" |
| Value map dialog | `Dialog`, `Select` | n/a | — | |
| Count tiles | `Card` | n/a | `CountTile` | |
| Duplicate decision | `RadioGroup` | n/a | — | Group label names the serial |
| Issue and result tables | TanStack Table (virtualised) | n/a | `DataTable` | Server-side paging, filter, sort |
| Issue status | `Badge` | n/a | `StateBadge` | Icon and text |
| Fix serial by scan | `Input` | n/a | `ScanField` | Optional |
| Dates, money | `Input`, text | `Text` | `OrgDate`, `MoneyAmount` | Latin digits |
| Primary buttons | `Button` | `Button` | `PrimaryActionBar` | One primary per screen |
| Revert and discard | `AlertDialog` | n/a | `ConfirmDangerous` | |
| Blocked reasons | `Table` | n/a | `DisabledReason` | Reason as text |
| Offline | — | `OfflineBanner` | `OfflineBanner` | Actions "Needs connection" |
| Empty, error, loading | — | — | `EmptyState`, `ErrorState`, `LoadingSkeleton`, `StaleLabel` | |
| Record header | — | — | `RecordHeader` (S07) | File name, kind, status |
| Quick start sections | `Card`, `Input`, `Checkbox`, `Select` | n/a | `DisabledReason`, `StateBadge` | Four sections, one page (S10) |
| Quick start customer search | `Command` + `Popover` combobox | n/a | `StateBadge` ("Pending verification") | Existing customers first |
| Quick start rate | `Input`, `Table` | n/a | `MoneyAmount`, `DisabledReason` | Rupees in, paise underneath |
| Quick start dates and units | `Calendar` in `Popover`, `Input` | n/a | `DateRangeField`, `AssetCard` (selectable), `ConflictAlternatives` | Same as GP-S02/S03 |
| Quick start preview and reserve | `Card`, `Table`, `Button` | n/a | `PriceBreakdown`, `PrimaryActionBar`, `StatusChip` | One primary "Reserve for ₹X", sticky preview (ONB-068) |
| Quick start "Your laptop" | `Card`, `Input`, `Select` | n/a | `DisabledReason` | First section when no unit exists (ONB-067) |
| Checklist groups | `Card` list | `Card` | `StateBadge` (`quiet` in rows) | Three headings with time estimates; "Cannot start yet" is plain grey text, unlinked (ONB-064) |
| Upload and map page | `Card`, `Select`, disclosure | n/a | `FileDropzone`, `DataTable` | Mapping collapsed when matched (ONB-063) |
| Quick start step failure | `Alert` | n/a | `ErrorState`-style alert text | `role="alert"`, names the step |
| Excel facts and sheet pick | `Select`, `Badge` | n/a | `StatusChip` | Sheet name, hidden rows note (S04) |
| Merged check and review | `Card` | n/a | `CountTile`, `PrimaryActionBar` | Fast lane (S06) |

Screen coverage: S01 ✓ S02 ✓ S03 ✓ S04 ✓ S05 ✓ S06 ✓ S07 ✓ S08 ✓ S09 ✓ S10 ✓ (all use rows above).

### 6.4 States matrix

`n/a` = not applicable. Copy keys are in §6.5. The `Queued` column is `n/a` throughout: every command here is online-only.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ONB-S01 | skeleton | `onb.check.noneYet` (3 items undone); an item whose flow cannot open shows `onb.item.blocked` | n/a | list | `StaleLabel` | read-only list; actions show `common.offline.needsConnection` | n/a | n/a | item turns Done (announced) | n/a | n/a | hidden for warehouse, technician | Start disabled on web-only item on mobile `onb.check.onWeb` | `ErrorState` |
| ONB-S02 | skeleton | `onb.demo.none` | n/a | ready state | n/a | Create/Open/Remove disabled `common.offline.needsConnection` | "Creating…" / "Preparing sample data…" / "Removing…" | n/a | → demo Home / toast `onb.demo.removed` | `DEMO_EXISTS` → `onb.error.demoExists`; `RATE_LIMITED` → `cmd.error.rateLimited` | n/a | Remove hidden for non-owner | Create disabled while preparing `onb.demo.preparing` | `ErrorState` |
| ONB-S03 | skeleton | kind choice, no template | n/a | file chosen | n/a | Upload disabled `common.offline.needsConnection` | "Uploading…" | n/a | → S04 | `IMPORT_FILE_INVALID` → `onb.error.fileInvalid`; `IMPORT_TOO_LARGE` → `onb.error.tooLarge`; `RATE_LIMITED` → `cmd.error.rateLimited` | n/a | hidden for warehouse, technician | Upload until a kind and file are chosen | `onb.error.generic` |
| ONB-S04 | skeleton | n/a | n/a | mapping | n/a | Save template, Continue disabled `common.offline.needsConnection` | "Saving…" | n/a | toast `onb.map.templateSaved` | `VALIDATION_FAILED` per field | n/a | hidden | Continue until mandatory fields mapped `onb.map.requiredReason` | `ErrorState` |
| ONB-S05 | "Checking rows…" progress | n/a | `onb.check.noIssues` | issue table | `StaleLabel` after a mapping change: "Check again" | Continue disabled | "Checking…" | n/a | summary banner | `DUPLICATE_SERIAL_IN_FILE` → `onb.error.dupSerialInFile` (import discarded) | n/a | hidden | Continue until all decided `onb.check.blockedReason` | `ErrorState` |
| ONB-S06 | skeleton | n/a | n/a | review | `onb.review.outdated` if data changed | Import disabled | "Starting…" | n/a | → S07 | `IMPORT_HAS_ERRORS` → `onb.error.importHasErrors`; `IMPORT_STALE` → `onb.error.stale`; `IMPORT_IN_PROGRESS` → `onb.error.inProgress` | `IMPORT_IN_PROGRESS` shows who/when started | hidden | Import until reviewed box ticked `onb.review.confirmReason` | `ErrorState` |
| ONB-S07 | skeleton | n/a | n/a | report | `StaleLabel` | read-only; Revert disabled | "Importing… {done} of {total}" | n/a | `onb.report.done` | failed → `onb.report.failed` with row and reason | n/a | Revert hidden for operations | Revert disabled when verdict blocked `onb.revert.blocked` | `ErrorState` |
| ONB-S08 | table skeleton | `onb.history.empty` | `common.empty.filtered.title` | table | `StaleLabel` | read-only | n/a | n/a | n/a | n/a | n/a | hidden | Revert hidden for operations | `ErrorState` |
| ONB-S09 | "Checking…" | n/a | n/a | verdict | n/a | Confirm disabled | "Reverting…" | n/a | toast `onb.revert.done` | `IMPORT_NOT_REVERTIBLE` → `onb.error.notRevertible` with reasons | n/a | owner only | Confirm absent when blocked | `onb.error.generic` |
| ONB-S10 | skeleton | `onb.quick.noUnits` (units exist, none available); no unit at all → the "Your laptop" section `onb.quick.laptop.title` | n/a | form and preview | preview marked `gp.preview.stale` | Reserve and create steps disabled `common.offline.needsConnection` | "Reserving…" per step | n/a | → rental and "Hand over now" (`gp.reserve.success`) | `VALIDATION_FAILED` per field; `POSSIBLE_DUPLICATE` → "Use existing customer"; `RESERVATION_CONFLICT` → GP-S04 alternatives; `PRICE_CHANGED` → `rf.error.priceChanged`; `NO_PRICE_POLICY` → `rf.error.noPolicy`; a failed step → `onb.quick.stepFailed` | `RESERVATION_CONFLICT` shown inline | hidden for warehouse, technician | Reserve until the preview matches (`gp.preview.stale`); rate section without `pricePolicy.manage` `onb.quick.rate.askOwner` | `ErrorState` |

### 6.5 Copy

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `onb.check.title` | Welcome, {name} | S01 heading | 40 | `name` |
| `onb.check.progress` | {done} of {total} done | Progress text | 24 | `done`, `total` |
| `onb.check.sub` | Finish your first rental without a call. | S01 helper | 60 | none |
| `onb.check.noneYet` | Nothing done yet. Start with your fleet. | First-run helper | 50 | none |
| `onb.item.workspace` | Create workspace | Checklist item | 28 | none |
| `onb.item.invite_team` | Invite your team | Checklist item | 28 | none |
| `onb.item.add_models` | Add laptop models | Checklist item | 28 | none |
| `onb.item.add_assets` | Import or add assets | Checklist item | 28 | none |
| `onb.item.set_rates` | Set your rates | Checklist item (ONB-001) | 28 | none |
| `onb.item.add_customer` | Add your first customer | Checklist item | 28 | none |
| `onb.item.print_labels` | Print labels | Checklist item | 28 | none |
| `onb.item.first_rental` | Complete a first rental | Checklist item | 28 | none |
| `onb.item.optional` | Optional | Label on `invite_team` | 12 | none |
| `onb.item.done` | Completed | State label (amended 2026-10-30, design) | 12 | none |
| `onb.item.todo` | Incomplete | State label (amended 2026-10-30, design) | 12 | none |
| `onb.item.blocked` | Cannot start yet | State label, grey, unlinked (ONB-064) | 20 | none |
| `onb.item.blockedModels` | Add laptop models first | Reason under `set_rates` | 30 | none |
| `onb.item.blockedAssets` | Add laptops first | Reason under `print_labels` | 24 | none |
| `onb.group.setup` | Set up | Group heading (ONB-064) | 16 | none |
| `onb.group.laptops` | Add your laptops | Group heading | 20 | none |
| `onb.group.rental` | First rental | Group heading | 16 | none |
| `onb.group.time` | About {minutes} min | Estimate per group; 3, 10 and 5 minutes are static copy defaults, not computed | 20 | `minutes` |
| `onb.check.help` | Free setup help | Link to the app-shell help entry (D-7; ONB-064) | 24 | none |
| `onb.import.summaryStrip` | Imported {count, plural, one {# asset} other {# assets}}. View report | Strip at the top of S10 after a clean commit (ONB-065) | 50 | `count` |
| `onb.import.viewReport` | View report | Link | 16 | none |
| `onb.quick.laptop.title` | Your laptop | S10 first section when no unit exists (ONB-067) | 15 | none |
| `onb.quick.laptop.askOwner` | Ask an owner to add a laptop. | `DisabledReason` (ONB-067) | 40 | none |
| `onb.quick.reserve` | Reserve for {total} | Primary (ONB-068) | 28 | `total` |
| `onb.quick.exclGst` | excl. GST | Beside the total | 12 | none |
| `onb.quick.stepModel` | Save the laptop model | Step name (ONB-049) | 24 | none |
| `onb.quick.stepAsset` | Save your laptop | Step name | 24 | none |
| `onb.item.start` | Start | Item action | 10 | none |
| `onb.check.onWeb` | Continue on web | Mobile, web-only items | 20 | none |
| `onb.check.hide` | Hide checklist | Secondary action | 20 | none |
| `onb.check.activated` | You're set up. | After activation | 20 | none |
| `onb.demo.title` | Try with sample data | S02 and S01 card | 28 | none |
| `onb.demo.body` | A separate demo workspace with 40 fictional laptops and 3 customers. Your real workspace stays clean. | S02 helper | 110 | none |
| `onb.demo.none` | You have no demo workspace yet. | S02 empty | 40 | none |
| `onb.demo.create` | Create demo workspace | Primary | 24 | none |
| `onb.demo.open` | Open demo workspace | Primary | 24 | none |
| `onb.demo.preparing` | Preparing sample data… | Pending | 30 | none |
| `onb.demo.remove` | Remove demo workspace | Danger | 26 | none |
| `onb.demo.removeConfirm` | Remove the demo workspace? All sample data in it is deleted. Your real workspace is not touched. | `ConfirmDangerous` | 110 | none |
| `onb.demo.removed` | Demo workspace removed | Toast | 30 | none |
| `onb.demo.banner` | Demo. Sample data only. Nothing here is real, and nothing is sent. | Banner on every demo screen | 70 | none |
| `onb.demo.rules` | No invites and no real messages in the demo. | S02 helper | 50 | none |
| `onb.import.title` | Import | S03 heading | 15 | none |
| `onb.import.kindAssets` | Assets (laptops, monitors, desktops) | Kind | 40 | none |
| `onb.import.kindCustomers` | Customers | Kind | 20 | none |
| `onb.import.kindRecipients` | Recipients (employees of customers) | Kind | 40 | none |
| `onb.import.kindOpening` | Units already with customers (opening handover) | Kind | 50 | none |
| `onb.import.order` | Best order: customers, recipients, assets. | Helper | 50 | none |
| `onb.import.rules` | CSV or Excel .xlsx. Up to 10,000 rows and 10 MB. | Helper (v1.x; in v1: "CSV only. In Excel, save as CSV UTF-8. Up to 10,000 rows and 10 MB.") | 80 | none |
| `onb.import.choose` | Choose file | Button | 15 | none |
| `onb.import.sample` | Download a sample CSV | Link | 28 | none |
| `onb.import.leadMagnet` | Free inventory sheet (opens in a new tab) | Link | 45 | none |
| `onb.import.history` | Import history | Link | 20 | none |
| `onb.import.stepUpload` | Upload | Step name | 12 | none |
| `onb.import.stepMap` | Map | Step name | 12 | none |
| `onb.import.stepCheck` | Check | Step name | 12 | none |
| `onb.import.stepReview` | Review | Step name | 12 | none |
| `onb.import.stepImport` | Import | Step name | 12 | none |
| `onb.import.stepReport` | Report | Step name | 12 | none |
| `onb.import.stepOf` | Step {n} of {total}: {name} | Announced to screen readers | 40 | `n`, `total`, `name` |
| `onb.map.file` | {encoding} · delimiter {delimiter} · {rows, plural, one {# row} other {# rows}} | File facts | 70 | `encoding`, `delimiter`, `rows` |
| `onb.map.encodingWarn` | This file is not UTF-8. Check that names look right. | Windows-1252 fallback | 70 | none |
| `onb.map.required` | Required | Field marker | 12 | none |
| `onb.map.requiredReason` | Map every required field to continue. | `DisabledReason` | 45 | none |
| `onb.map.ignored` | {count, plural, one {# column will be ignored} other {# columns will be ignored}}: {names} | Ignored columns | 90 | `count`, `names` |
| `onb.map.constant` | Use one value for all rows | Select option | 30 | none |
| `onb.map.saveTemplate` | Save as template | Button | 20 | none |
| `onb.map.templateSaved` | Template saved | Toast | 20 | none |
| `onb.check.summary` | {ready, plural, one {# row is ready} other {# rows are ready}}, {attention, plural, one {# needs attention} other {# need attention}}. Nothing has been saved yet. | S05 banner | 110 | `ready`, `attention` |
| `onb.check.noIssues` | No issues in this view. | Filtered empty | 30 | none |
| `onb.check.blockedReason` | Fix or decide every item above to continue. | `DisabledReason` | 50 | none |
| `onb.check.dupGroup` | Serial {serial} appears in rows {rows} | Duplicate group title | 60 | `serial`, `rows` |
| `onb.check.dupExists` | Serial {serial} is already {assetId} | Matches existing unit | 60 | `serial`, `assetId` |
| `onb.check.skip` | Skip | Decision | 12 | none |
| `onb.check.keepFirst` | Keep first | Decision | 14 | none |
| `onb.check.rejectFile` | Reject the whole file | Decision | 26 | none |
| `onb.check.createAnyway` | Create anyway | Decision (customers) | 16 | none |
| `onb.check.skipErrors` | Skip all rows with errors | Bulk option | 30 | none |
| `onb.check.modelPolicy` | Models not in your catalog | Group label | 30 | none |
| `onb.check.createModels` | Create them | Option | 14 | none |
| `onb.check.rejectRows` | Reject those rows | Option | 20 | none |
| `onb.check.errorReport` | Download error report | Button | 24 | none |
| `onb.review.title` | This is what will happen | S06 heading | 30 | none |
| `onb.review.create` | {count, plural, one {# record will be created} other {# records will be created}} | Count line | 50 | `count` |
| `onb.review.skip` | {count, plural, one {# row will be skipped} other {# rows will be skipped}} | Count line | 50 | `count` |
| `onb.review.models` | {count, plural, one {# new model} other {# new models}} | Count line | 30 | `count` |
| `onb.review.opening` | {units, plural, one {# unit} other {# units}} with {customers, plural, one {# customer} other {# customers}} | Opening handover line | 60 | `units`, `customers` |
| `onb.review.note` | Nothing changes until you confirm. You can revert later if nothing has used these records. | Helper | 100 | none |
| `onb.review.confirm` | I have reviewed this | Checkbox | 24 | none |
| `onb.review.confirmReason` | Tick the box to continue. | `DisabledReason` | 30 | none |
| `onb.review.outdated` | Your data changed. Check the file again. | Stale | 50 | none |
| `onb.review.submit` | Import {count, plural, one {# record} other {# records}} | Primary | 30 | `count` |
| `onb.report.running` | Importing… {done} of {total} | Progress | 40 | `done`, `total` |
| `onb.report.done` | Imported {created}. Skipped {skipped}. All or nothing: nothing was half-saved. | Done | 90 | `created`, `skipped` |
| `onb.report.failed` | Import failed at row {row}: {reason}. Nothing was saved. | Failed | 80 | `row`, `reason` |
| `onb.report.download` | Download report | Button | 20 | none |
| `onb.report.opening` | Opening balance (imported) | Label on unit and line | 30 | none |
| `onb.history.empty` | No imports yet | Empty | 20 | none |
| `onb.revert.action` | Revert this import | Danger button | 24 | none |
| `onb.revert.confirm` | Revert this import? {count, plural, one {# record is} other {# records are}} removed from your lists and their serials are freed. Their IDs are not reused. This cannot be undone. | `ConfirmDangerous` | 190 | `count` |
| `onb.revert.blocked` | This import can't be reverted | Dialog title | 40 | none |
| `onb.revert.blockedBody` | {count, plural, one {# record has} other {# records have}} been used since the import. | Blocked body | 70 | `count` |
| `onb.revert.done` | Import reverted | Toast | 20 | none |
| `onb.issue.requiredMissing` | {field} is empty | Row issue | 50 | `field` |
| `onb.issue.badDate` | {value} is not a valid date. Use DD/MM/YYYY. | Row issue | 60 | `value` |
| `onb.issue.badNumber` | {value} is not a valid amount | Row issue | 50 | `value` |
| `onb.issue.badValue` | {value} is not allowed for {field} | Row issue | 60 | `value`, `field` |
| `onb.issue.columnCount` | This row has the wrong number of columns | Row issue | 50 | none |
| `onb.issue.modelNotFound` | Model {model} is not in your catalog | Row issue | 60 | `model` |
| `onb.issue.modelAmbiguous` | {model} matches more than one model | Row issue | 60 | `model` |
| `onb.issue.serialDupInFile` | Same serial as row {row} | Row issue | 40 | `row` |
| `onb.issue.serialExists` | {assetId} already has this serial | Row issue | 50 | `assetId` |
| `onb.issue.serialRetired` | A retired unit {assetId} had this serial | Row warning | 60 | `assetId` |
| `onb.issue.customerDuplicate` | Possible duplicate of {name} | Row warning | 60 | `name` |
| `onb.issue.customerNotFound` | Customer {name} not found. Import customers first. | Row issue | 70 | `name` |
| `onb.issue.recipientNotFound` | Recipient {name} not found for this customer | Row issue | 60 | `name` |
| `onb.issue.unitNotFound` | No unit with serial {serial} | Row issue | 40 | `serial` |
| `onb.issue.unitNotAvailable` | {assetId} is not available | Row issue | 40 | `assetId` |
| `onb.issue.dateOrder` | Due date is before the start date | Row issue | 50 | none |
| `onb.issue.startFuture` | Start date is in the future. Use a reservation instead. | Row issue | 70 | none |
| `onb.issue.overdue` | Overdue from day one | Row warning | 30 | none |
| `onb.issue.retiredSkipped` | Retired units are not imported | Row info | 40 | none |
| `onb.error.importHasErrors` | Fix or skip the rows with errors first. | `IMPORT_HAS_ERRORS` | 45 | none |
| `onb.error.notRevertible` | This import can't be reverted because its records have been used. | `IMPORT_NOT_REVERTIBLE` | 70 | none |
| `onb.error.dupSerialInFile` | The file was rejected because serials repeat: {rows}. | `DUPLICATE_SERIAL_IN_FILE` | 70 | `rows` |
| `onb.error.fileInvalid` | This isn't a CSV or .xlsx file. Save it as CSV (UTF-8) or .xlsx and try again. | `IMPORT_FILE_INVALID` (v1: "This isn't a CSV file. Save it as CSV (UTF-8) and try again.") | 80 | none |
| `onb.error.tooLarge` | This file is too large. The limit is 10,000 rows and 10 MB. | `IMPORT_TOO_LARGE` | 70 | none |
| `onb.error.stale` | Your data changed since the check. Check the file again. | `IMPORT_STALE` | 60 | none |
| `onb.error.inProgress` | Another import is running. Try again when it finishes. | `IMPORT_IN_PROGRESS` | 60 | none |
| `onb.error.demoExists` | You already have a demo workspace. | `DEMO_EXISTS` | 40 | none |
| `onb.error.demoRestricted` | You can't invite people to a demo workspace. | `DEMO_WORKSPACE_RESTRICTED` | 50 | none |
| `onb.error.generic` | Something went wrong. Try again. | Fallback | 40 | none |
| `onb.check.needs` | Needs: {items} | Under `first_rental` (ONB-047); `items` is a localised list | 50 | `items` |
| `onb.needs.assets` | assets | List item | 16 | none |
| `onb.needs.rate` | a rate | List item | 16 | none |
| `onb.needs.customer` | a customer | List item | 16 | none |
| `onb.check.askOwnerRates` | Ask an owner to set rates. | `DisabledReason` on `set_rates` | 40 | none |
| `onb.map.matched` | We matched your columns. | Collapsed mapping (ONB-020) | 30 | none |
| `onb.map.change` | Change mapping | Disclosure | 20 | none |
| `onb.map.excelFacts` | Excel workbook · sheet {sheet} · {rows, plural, one {# row} other {# rows}} | File facts for `.xlsx` | 70 | `sheet`, `rows` |
| `onb.map.hiddenRows` | {count, plural, one {# hidden row is} other {# hidden rows are}} included | File facts | 60 | `count` |
| `onb.import.stepCheckReview` | Check and review | Merged step name (ONB-054) | 20 | none |
| `onb.review.fast` | No issues found. Nothing has been saved yet. | Fast lane | 60 | none |
| `onb.report.next` | Rent one of these now | Primary next step on the report (ONB-055) | 24 | none |
| `onb.checklist.startWith` | Start with: my {count, plural, one {# unit} other {# units}} from QR labels | S01 staged-data line (ONB-059) | 50 | `count` plural |
| `onb.upload.labelKey` | Label key from your label kit | S03 field (ONB-057) | 35 | none |
| `onb.quick.fromQuote` | Filled in from your quote. Check before you reserve. | S10 line (ONB-060) | 60 | none |
| `onb.quick.notInCatalog` | Not in your catalog | S10, a quote model with no match (ONB-060) | 25 | none |
| `onb.demo.ttl` | This demo is removed after 30 days without use. | Demo banner line (ONB-061) | 55 | none |
| `onb.quick.title` | Reserve your first rental | S10 heading | 30 | none |
| `onb.quick.sub` | One page: customer, recipient, rate, dates and units. | S10 helper | 60 | none |
| `onb.quick.sectionCustomer` | Customer | Section | 15 | none |
| `onb.quick.sectionRecipient` | Recipient | Section | 15 | none |
| `onb.quick.sectionRate` | Rate | Section | 15 | none |
| `onb.quick.sectionUnits` | Dates and units | Section | 20 | none |
| `onb.quick.useExisting` | Use existing customer | Shown with `POSSIBLE_DUPLICATE` | 24 | none |
| `onb.quick.contactName` | Billing contact name | Field | 24 | none |
| `onb.quick.contactEmail` | Billing contact email | Field | 24 | none |
| `onb.quick.sameRecipient` | {name} receives the laptops | Default toggle (ONB-051) | 40 | `name` |
| `onb.quick.otherRecipient` | Someone else receives them | Toggle off | 30 | none |
| `onb.quick.pendingVerify` | We emailed a code to confirm this address. You can reserve now. | Helper (CUR-001) | 70 | none |
| `onb.quick.rate.label` | Rate per laptop | Field | 24 | none |
| `onb.quick.rate.existing` | Current rate: {rate} per {basis} | Read-only rate | 50 | `rate`, `basis` |
| `onb.quick.rate.change` | Change rate | Link to RF-S02 | 14 | none |
| `onb.quick.rate.askOwner` | Ask an owner to set the rate. | `DisabledReason` | 40 | none |
| `onb.quick.rate.from` | This rate applies from {date}. | Helper | 40 | `date` |
| `onb.quick.units.default` | {count, plural, one {# laptop} other {# laptops}} chosen: {ids} | Default units | 70 | `count`, `ids` |
| `onb.quick.units.change` | Change units | Link opening S03 | 14 | none |
| `onb.quick.noUnits` | No laptop is available yet. Import your laptops first. | Empty | 60 | none |
| `onb.quick.importLink` | Import assets | Link | 16 | none |
| `onb.quick.later` | Later | Secondary after reserve | 10 | none |
| `onb.quick.stepFailed` | The step "{step}" didn't work: {reason}. The earlier steps are saved. | ONB-049 | 90 | `step`, `reason` |
| `onb.quick.stepCustomer` | Create the customer | Step name | 24 | none |
| `onb.quick.stepRecipient` | Add the recipient | Step name | 24 | none |
| `onb.quick.stepRate` | Save the rate | Step name | 24 | none |
| `onb.quick.stepDraft` | Prepare the rental | Step name | 24 | none |
| `onb.quick.stepReserve` | Reserve the units | Step name | 24 | none |

Rules: sentence case; state only verified facts; no string concatenation; plan for 40% text expansion (Hindi). Error copy reuses the CMD error-code copy keys. Values copied from the user's file (serials, names, models) are shown verbatim in their own script.

### 6.6 Accessibility checklist

| Check | S01 | S02 | S03 | S04 | S05 | S06 | S07 | S08 | S09 | S10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Focus order defined (first field focused on load) | ✓ (heading → first action) | ✓ | ✓ (kind choice) | ✓ (first select) | ✓ (summary → first group) | ✓ (heading → checkbox) | ✓ (status line) | ✓ (filters) | ✓ (Cancel is default focus; trapped) | ✓ heading → first empty field |
| Keyboard path (web): all actions without a mouse | ✓ | ✓ | ✓ (button opens file picker; drop is optional) | ✓ | ✓ (radio groups with arrows) | ✓ | ✓ | ✓ (row → Enter) | ✓ (Esc closes) | ✓ all four sections by keyboard |
| Accessible names / labels | ✓ | ✓ | ✓ | ✓ ("Column for Serial number") | ✓ ("Decision for serial 8H2K4Q3") | ✓ | ✓ | ✓ | ✓ | ✓ "Monthly rate per laptop for Dell Latitude 5440" |
| Polite live region for status and errors | ✓ (item turns Done) | ✓ ("Demo ready") | ✓ (file errors) | ✓ | ✓ (counts update) | ✓ | ✓ (progress each 10%, completion) | ✓ | ✓ | ✓ preview updating, step done, step failed |
| Touch targets ≥ 48dp mobile / ≥ 24px web, 44px primary | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tokens only; never colour alone (status chips have text and icon) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Reduced motion | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (progress bar without animation) | ✓ | ✓ | ✓ no animation |
| 200% text without clipping | ✓ | ✓ | ✓ | ✓ (table scrolls horizontally) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ sections stack |
| Errors associated with fields | n/a | n/a | ✓ | ✓ | ✓ | n/a | n/a | n/a | n/a | ✓ `aria-describedby`, focus to the error summary (DS-044) |
| Scan / signature alternatives | n/a | n/a | n/a | n/a | ✓ (scan is optional; typing always works) | n/a | n/a | n/a | n/a | n/a |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| ONB-S01 | Two columns (list · side cards) | same | one column | one column | n/a | one list; web-only items say "Continue on web" | same |
| ONB-S02 | Card 640px | same | same | full width | n/a | n/a (web only; link to web) | n/a |
| ONB-S03 | Form 720px, samples on the right | same | one column | one column | n/a | n/a | n/a |
| ONB-S04 | Mapping table, all columns, below the S03 form (ONB-063) | hides sample column behind a toggle | stacked rows per field | stacked rows | n/a | n/a | n/a |
| ONB-S05 | Issue table, all columns | same | hides "Value" under "Issue" | card list of issues | n/a | n/a | n/a |
| ONB-S06 | Centered 720px | same | same | full width | n/a | n/a | n/a |
| ONB-S07 | Result table, all columns | same | hides "Result" under "Outcome" | card list | n/a | n/a | n/a |
| ONB-S08 | Table, all columns | hides "Who" | hides "Counts" | card list | n/a | n/a | n/a |
| ONB-S09 | Dialog 560px | same | same | full-screen sheet | n/a | n/a | n/a |
| ONB-S10 | Form column and preview column | same | one column, preview after the form | one column, sticky Reserve | n/a | n/a (web only; "Continue on web") | n/a |

### 6.8 Offline and permission variants

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| ONB-S01 | Read (synced progress row) | Start (web flows), Open demo | full | full | hidden | hidden |
| ONB-S02 | Read | Create, Open, Remove | full | hidden | hidden | hidden |
| ONB-S03 | No | Upload, Save template | full | full | hidden | hidden |
| ONB-S04 | No | Save template, Continue | full | full | hidden | hidden |
| ONB-S05 | No | Check again, Continue | full | full | hidden | hidden |
| ONB-S06 | No | Import | full | full | hidden | hidden |
| ONB-S07 | Read (report) | Retry, Revert | full | read-only | hidden | hidden |
| ONB-S08 | Read | Revert | full | read-only | hidden | hidden |
| ONB-S09 | No | Revert import | full | hidden | hidden | hidden |
| ONB-S10 | No | Every create step, Reserve | full | full (rate section read-only without `pricePolicy.manage`) | hidden | hidden |

### 6.9 Instrumentation

Funnel events (PRD §8.1). No names, emails, serials or file contents:

- `checklist_item_done` (item id, time since signup)
- `workspace_activated` (time since signup)
- `demo_created`, `demo_removed`
- `import_uploaded` (kind, row-count bucket)
- `import_validated` (error-count bucket, duplicate decisions by type)
- `import_committed` (kind, rows, duration)
- `import_failed` (reason code)
- `import_reverted`, `import_revert_blocked`
- Wave 7: `quick_start_opened`, `quick_start_step_failed` (step name), `quick_start_reserved` (time since signup), `import_fastlane_used`, `import_xlsx_uploaded` (row-count bucket)

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| ONT-001 | integration | **Given** any organization **when** its checklist is read **then** exactly eight items (`set_rates` between `add_assets` and `add_customer`) are returned in the ONB-001 order, and the API exposes no command or endpoint to add, rename, reorder, assign, date or tick an item. | ONB-001, ONB-002 |
| ONT-002 | unit | **Given** the item rules table **when** a generated table of states (no data; models only; archived model only; units only retired; a pending invite; a label event; a handover by `scan`; a handover by `opening_balance`; demo data; voided rows; an `active` price policy; a `scheduled` one; only an `ended` one; a demo or voided one) is evaluated **then** each item's done state equals the table. | ONB-002 |
| ONT-003 | integration | **Given** an organization **when** a customer is created **then** `add_customer` is Done within 5 seconds, and the synced progress row reaches a mobile device through sync. | ONB-003 |
| ONT-004 | integration | **Given** assets and a first handover by `scan` in a real org **then** the organization is activated once and the time recorded; a second handover changes nothing. **Given** only an `opening_balance` handover, or only demo activity, **then** it is not activated. | ONB-004, ONB-012 |
| ONT-005 | e2e-web | **Given** a new owner **when** the checklist opens **then** each undone item has one action that opens the right flow, `invite_team` is labelled "Optional", and skipping it does not block activation. **Amended 2026-10-30, design:** an item whose flow cannot open (`set_rates` without a model, `print_labels` without a unit) shows "Cannot start yet" with no action, and `first_rental` never does. | ONB-005, ONB-064 |
| ONT-006 | e2e-mobile | **Given** each role **when** the app opens **then** owner and operations see the checklist, warehouse and technician do not, hiding the card persists for that user, and web-only items show "Continue on web" with no import action. | ONB-006 |
| ONT-007 | integration | **Given** an owner **when** `demo.create` runs **then** a new org of kind `demo` exists with its own `org_id`, the user as only owner, 40 laptops, 3 customers with recipients, one active and one overdue rental, all contact values on reserved domains; status goes `seeding` → `ready`. A second call returns `DEMO_EXISTS`. | ONB-007 |
| ONT-008 | integration | **Given** a user with a real org A and a demo org D **when** they search, export, list, or send a command with A's ID inside D's session **then** no record crosses (`ORG_MISMATCH` or empty); the switcher label and the banner are present on every demo screen (e2e). | ONB-008 |
| ONT-009 | integration | **Given** a demo org **when** a rental is reserved, a link is issued and a notice is triggered **then** no email, WhatsApp, voice call or external link is sent, and the notice shows "Not sent (demo)". | ONB-009 |
| ONT-010 | integration | **Given** a demo org **when** the owner submits `member.invite` **then** `DEMO_WORKSPACE_RESTRICTED` and no email is queued. | ONB-010 |
| ONT-011 | integration | **Given** a demo org and a real org **when** `demo.remove` is confirmed (twice) **then** every demo row is gone, the real org's row counts are unchanged, a `demo_removed` audit event exists in the real org, and the second call succeeds without effect. The dialog shows `ConfirmDangerous` first (e2e-web). **Amended 2026-10-29, Wave 7:** a demo removed by the time-to-live job (ONT-076) gives the same result. | ONB-011 |
| ONT-012 | unit | **Given** plan limits, activation and funnel code **when** a demo org is evaluated **then** it is excluded from all, and only `demo_created`/`demo_removed` are emitted. | ONB-012 |
| ONT-013 | integration | **Given** fixtures `assets_10000.csv`, `assets_10001.csv`, `assets.xls`, `empty.csv` and a header-only file **when** each is uploaded **then** 10,000 rows is accepted, 10,001 returns `IMPORT_TOO_LARGE`, the `.xls`, the macro-enabled `.xlsm` and the file with no header return `IMPORT_FILE_INVALID`, and a 10.5 MB file returns `IMPORT_TOO_LARGE`. **Amended 2026-10-29, Wave 7:** in a v1 build a `.xlsx` upload also returns `IMPORT_FILE_INVALID` with the suggestion "Save as CSV (UTF-8)" and no mention of Excel `.xlsx`. | ONB-013 |
| ONT-014 | unit | **Given** the RFC 4180 fixtures (quoted comma, doubled quote, line break in quotes, CR-only, LF, CRLF, trailing blank lines, a short row, a long row) **when** parsed **then** values are exact and the short and long rows become `ROW_COLUMN_COUNT`. | ONB-014 |
| ONT-015 | unit | **Given** the encoding fixtures in 7.1 **when** each is parsed **then** UTF-8, UTF-8 BOM, UTF-16 LE BOM and UTF-16 BE BOM files decode to identical rows; the Windows-1252 file decodes with a warning and "José" is correct; a file with undefined Windows-1252 bytes is rejected with a clear error; no U+FFFD appears in any stored value. | ONB-014 |
| ONT-016 | unit | **Given** the comma, semicolon and tab fixtures of the same data **when** parsed with auto-detect and with an override **then** all give the same rows. | ONB-014 |
| ONT-017 | unit | **Given** names in Devanagari, Tamil and Bengali with ZWJ/ZWNJ, a combining-mark variant, a zero-width space and a control character **when** imported **then** stored text is NFC, ZWJ/ZWNJ are kept, the others removed, and length limits count characters. | ONB-015 |
| ONT-018 | unit | **Given** the date fixtures in 7.1 **when** parsed **then** each gives the stated date or the stated `ROW_BAD_DATE`, and `12/11/2025` is always 12 November. | ONB-016 |
| ONT-019 | unit | **Given** the number fixtures in 7.1 **when** parsed in comma-delimited and semicolon-delimited files **then** each gives the stated paise or `ROW_BAD_NUMBER`. | ONB-017 |
| ONT-020 | integration | **Given** an uploaded file **when** time passes 30 days **then** the file is deleted and the report remains; the logs contain no cell values; a customer named `=HYPERLINK("x")` appears as `'=HYPERLINK("x")` in the downloaded report, which starts with a UTF-8 BOM and opens correctly with Devanagari text. | ONB-018 |
| ONT-021 | e2e-web | **Given** a file with headers "Serial No.", "Model", "Bought on", "Remarks" **when** it is opened in the mapper **then** serial, model and purchase date are auto-mapped, "Remarks" is listed as ignored, condition can be set to one value for all rows, the status values "New" and "Faulty" can be mapped, and Continue stays disabled until mandatory fields are mapped. | ONB-019 |
| ONT-022 | integration | **Given** a saved template in org A **when** a file with the same headers is uploaded in A **then** the template is pre-applied; in org B it is not offered; saving the same name replaces it with an audit event; no row data is stored. | ONB-020 |
| ONT-023 | integration | **Given** a 1,000-row fixture **when** `import.validate` runs **then** zero business rows are created, and the verdict for every row equals that of calling `asset.create` rules (CAT-007, CAT-009, CAT-015) with the same input (parity test). | ONB-021 |
| ONT-024 | integration | **Given** a file with 40 errors in different rows **when** it is validated **then** all 40 are listed with row, column, value and issue; `import.commit` returns `IMPORT_HAS_ERRORS`; after "Skip all rows with errors" the commit succeeds and the 40 rows are listed as skipped. | ONB-022 |
| ONT-025 | integration | **Given** the file `assets_dups.csv` (serial `AB-12` in row 5, `ab 12` in row 9, and `ａｂ12` full-width in row 14) **when** validated **then** one group of three is found by the CAT-009 key; with no decision commit is blocked; `skip` creates none of the three, `keep_first` creates row 5 only, and `reject_file` discards the import with `DUPLICATE_SERIAL_IN_FILE` listing rows 5, 9, 14 and saves nothing. No decision merges data. | ONB-023 |
| ONT-026 | integration | **Given** an existing unit GL-000087 and an existing retired unit with serial `R-1` **when** a file with both serials is validated **then** the first row is `ROW_SERIAL_EXISTS` naming GL-000087 (decisions `skip` or `reject_file` only), the second is a warning and is created; GL-000087 is unchanged after commit. | ONB-024 |
| ONT-027 | integration | **Given** customers with the same name in different case and spacing, and a repeated GSTIN **when** validated **then** each is a possible duplicate with the right decisions (`skip`, `create_anyway`, `keep_first`, `reject_file`), none is merged; a recipient repeating an active employee ID is a row error. | ONB-025 |
| ONT-028 | integration | **Given** rows naming an unknown model and one ambiguous model **when** policy `reject_rows` is chosen **then** those rows are `ROW_MODEL_NOT_FOUND` / `ROW_MODEL_AMBIGUOUS`; **when** `create_models` is chosen by a user with `model.manage` **then** the dry run lists the new models and commit creates them once; **when** chosen by a user without `model.manage` **then** `FORBIDDEN`. | ONB-026 |
| ONT-029 | integration | **Given** a validated file **when** the dry-run report is shown and then committed **then** the committed counts equal the reported counts exactly, and a changed decision gives a different `plan_hash`. | ONB-027 |
| ONT-030 | integration | **Given** a committed import **when** `import.commit` is sent again with the same `import_id` and a new `command_id`, or the job worker is killed mid-run and retried **then** row counts are unchanged and the same result is returned. | ONB-028 |
| ONT-031 | integration | **Given** an injected failure at row 7,500 of 10,000 **when** the commit runs **then** zero rows, models and sequence-visible records exist, the import is `failed` with row 7,500 and its reason, and a retry after the fault is cleared succeeds. A 10,000-row import completes in under 2 minutes on the reference stack. | ONB-028, ONB-029 |
| ONT-032 | integration | **Given** a validated file **when** one of its serials is created by another user before commit **then** `IMPORT_STALE` and zero rows written; after re-validation the row shows `ROW_SERIAL_EXISTS`. | ONB-030 |
| ONT-033 | integration | **Given** a commit of 3 assets **when** it finishes **then** business IDs are consecutive per CAT-008, each unit has a unique `public_code`, a spec snapshot (CAT-013), a first movement with method `system`, the `import_id` and row number, and one `import_committed` audit event with counts. | ONB-031 |
| ONT-034 | integration | **Given** two imports in one organization **when** both are validated in parallel and committed together **then** one runs and the other returns `IMPORT_IN_PROGRESS`; **given** both contain serial `X1` **then** only one unit with `X1` ever exists. | ONB-032 |
| ONT-035 | e2e-web | **Given** a committed import **when** the report is opened later and downloaded **then** each row shows outcome and business ID or skip reason, and the report is still there after the file is deleted. | ONB-033 |
| ONT-036 | integration | **Given** a file with 38 rows *with customer* for 6 customers **when** committed **then** units exist as `out`, 6 or more `active` rentals exist grouped by customer, recipient, start and due date, each line is `out` with an `active` reservation, and each unit has a movement with method `opening_balance` to the recipient written through the golden-path movement writer. | ONB-034, ONB-035 |
| ONT-037 | integration | **Given** an opening handover **when** it commits **then** no evidence, signature, acknowledgement link, contract, notice or ledger entry exists for it, the label "Opening balance (imported)" is present, and `return.scanIn` on such a unit succeeds normally. | ONB-036 |
| ONT-038 | integration | **Given** rows with an unknown customer, a recipient of another customer, a unit that is `out`, a unit with a held reservation, a start date tomorrow, a due date before the start, and a due date yesterday **when** validated **then** the first six are errors with the right codes, and the last is a warning "Overdue from day one". | ONB-037 |
| ONT-039 | integration | **Given** a committed assets import with no later events **when** `import.revert` runs **then** every created unit and created model is voided and absent from lists, search, sync and counts; the serials can be created again; the next new unit gets a new business ID; the audit event exists; a second revert returns the same result. | ONB-038, ONB-040 |
| ONT-040 | integration | **Given** imported units where one is reserved, one edited, one inspected, one moved to `repair` **when** `import.revert` (and `check_only`) runs **then** `IMPORT_NOT_REVERTIBLE` lists each blocking record with its reason, and nothing changed. | ONB-038, ONB-039 |
| ONT-041 | integration | **Given** imported units that were only viewed, searched and printed on a label sheet **when** `check_only` runs **then** the verdict is allowed. | ONB-039 |
| ONT-042 | integration | **Given** assets import A and opening handover import B that uses A's units **when** A is reverted **then** `IMPORT_NOT_REVERTIBLE` naming B; after B is reverted, A can be reverted. | ONB-039, ONB-040 |
| ONT-043 | integration | **Given** a committed opening handover import **when** one unit has been returned or has a deposit recorded **then** revert is blocked; **when** none has **then** revert is allowed, appends compensating movements to the stock location, returns units to `available`, and voids the rentals. | ONB-039, ONB-040 |
| ONT-044 | integration | **Given** owner, operations, warehouse and technician **when** each sends every command in §5 **then** warehouse and technician get `FORBIDDEN` for all and the denial is audited; operations succeeds for upload, validate, commit and template save but gets `FORBIDDEN` for revert and demo commands; a user with `import.run` but without `asset.create` gets `FORBIDDEN` on an asset commit. | ONB-041 |
| ONT-045 | integration | **Given** orgs A and B **when** a user of A requests B's import, report, file, template or demo by ID **then** `404 NOT_FOUND` with no B data; a file naming a model that exists only in B gives `ROW_MODEL_NOT_FOUND`; RLS tests pass for all new tables. | ONB-042 |
| ONT-046 | integration | **Given** each event in ONB-043 **when** it occurs, including a denied revert **then** one append-only audit event exists; the 11th `import.upload` in an hour returns `RATE_LIMITED`; a draft older than 7 days is deleted. | ONB-043 |
| ONT-047 | e2e-web | **Given** the wizard at step 5 and the network is cut **when** the user tries Import, Upload or Create demo **then** the buttons are disabled with "Needs connection"; **when** leaving with unsaved choices **then** a warning shows; **when** the page reloads during a commit **then** progress is still shown. **Amended 2026-10-30, design:** the progress shows on the review page. | ONB-044, ONB-065 |
| ONT-048 | integration | **Given** each sample CSV template **when** it is run through upload, mapping and preflight **then** it has zero errors; the inventory-sheet link opens in a new tab and the request carries no organization data (e2e-web). **Amended 2026-10-29, Wave 7:** the asset and opening-handover sample headers equal the manifest (ONB-056). | ONB-045 |
| ONT-049 | e2e-web | **Given** each of the 7 locales **when** the wizard runs end to end with a file containing Devanagari digits and names **then** all labels and issue messages are in that locale, serials and amounts show in Latin digits, and file values are shown as uploaded. | ONB-046 |
| ONT-050 | e2e-web | **Given** the full path **when** a user uploads a file, maps, fixes an error, decides a duplicate, reviews, commits, reads the report and reverts **then** every step works with keyboard only and each state of §6.4 is reachable. | ONB-044, ONB-022, ONB-038 |
| ONT-051 | a11y | **Given** every ONB screen **when** axe runs, text is scaled to 200% and a screen reader walks S05 and S09 **then** there are no violations, no clipped text, groups and decisions are announced with the serial, and progress changes are announced. | ONB-044, ONB-006, ONB-008 |
| ONT-052 | visual | **Given** S01, S05, S07 and S09 in `en-IN` and `hi-IN` **when** snapshots are taken **then** text expansion does not clip or overlap. | ONB-046 |
| ONT-053 | e2e-web | **Given** an owner and an operations user in an organization with units but no price policy **when** the checklist opens **then** `set_rates` is Not done; the owner's Start opens RF-S01 "Add rate", the operations user (setting "Operations can set rates" off, the default) sees `DisabledReason` "Ask an owner to set rates"; after `pricePolicy.create` the item is Done within 5 seconds, and an `ended`-only policy leaves it Not done. | ONB-001, ONB-002, ONB-005 |
| ONT-054 | integration | **Given** an organization missing assets, a rate and a customer **when** `onboarding.progress` and S01 are read **then** `first_rental` shows "Needs: assets, a rate, a customer", the list shrinks as each is added, its action stays enabled, and a preview without a rate fails with `NO_PRICE_POLICY` (rental-finance RFT-002 unchanged). | ONB-047 |
| ONT-055 | e2e-web | **Given** 38 available units and no customer **when** an operator completes the quick start (customer, recipient defaulted to the contact, rate by an owner, dates, 2 units) **then** a `reserved` rental exists with two lines, the preview matched the inputs, and no unit was held before Reserve. **Given** no available unit **then** the form is replaced by `onb.quick.noUnits` and a link to the import. **Given** the mobile app **then** the item says "Continue on web". **Amended 2026-10-30, design:** the primary reads "Reserve for ₹X" with "excl. GST" beside the total; **given** units exist but none is available **then** the form is replaced by `onb.quick.noUnits`. | ONB-048, ONB-068, GP-066 |
| ONT-056 | integration | **Given** a quick start **when** it runs and the step `pricePolicy.create` is rejected **then** the page names that step, the customer and recipient stay created, retry resends only the failed step with its original `command_id`, a reload rebuilds progress, replays create no duplicate customer or recipient, the commands in the log are exactly the five of ONB-049 in order, and a customer name that matches an existing one shows `POSSIBLE_DUPLICATE` with "Use existing customer". | ONB-049 |
| ONT-057 | integration | **Given** a model with a monthly policy, one without, and a user without `pricePolicy.manage` **when** the rate section loads **then** the first is read-only with "Change rate" and is never superseded by the quick start, the second lets the owner create the policy effective from the start date, and the third shows "Ask an owner to set the rate" and Reserve stays disabled with that reason; a forced preview without a policy shows `rf.error.noPolicy`. | ONB-050 |
| ONT-058 | integration | **Given** the quick start with the default recipient **when** it commits **then** one recipient exists with the contact's name and email, both contacts show "Pending verification", the verification emails (CUR-001, CUR-015) are queued, the reservation succeeds without waiting, and no `rental_reserved` notice goes to an unverified contact (GP-034). | ONB-051 |
| ONT-059 | e2e-web | **Given** a successful quick start **when** the result shows **then** "Hand over now" is primary and "Later" secondary; **when** only "Later" is chosen **then** the organization is not activated; **when** "Hand over now" leads to a completed handover by `scan` or a webcam photo set **then** the organization is activated once (ONT-004). **Amended 2026-10-30, design:** the reserved rental and "Hand over now" show on the same page with no other screen opened. | ONB-052, ONB-004 |
| ONT-060 | integration | **Given** the Excel fixtures of 7.2 **when** each is uploaded (v1.x) **then** the valid workbook yields the same rows as its CSV twin; formulas are read as stored values and never evaluated; dates and Indian-grouped amounts come through exactly; hidden rows and columns are listed; a multi-sheet workbook reads the first visible sheet with data and lets the user pick another; `.xls`, `.xlsm`, a password-protected file, a file with an external link, a zip bomb, an XXE payload and a 10,001-row workbook are rejected with `IMPORT_FILE_INVALID` or `IMPORT_TOO_LARGE` and nothing is stored beyond ONB-018. | ONB-053, ONB-013 |
| ONT-061 | integration | **Given** the same 1,000 rows as CSV and as `.xlsx` **when** both are validated **then** per-row results, issue codes and the dry-run counts are identical, and the `.xlsx` file facts read "Excel workbook · sheet {name}". | ONB-053, ONB-021 |
| ONT-062 | e2e-web | **Given** a file with no issue and no opening-handover rows **when** validation finishes **then** the S05 route redirects to one "Check and review" screen with the counts, "Nothing has been saved yet" and the commit button as the confirmation, the wizard shows "Step 3 of 5", the committed counts equal the reported ones (same `plan_hash`), and the commit rules hold (ONT-030…034). **Given** a file with an opening-handover row, a warning, a duplicate or an unknown model **then** the two screens stay separate and the "I have reviewed this" box is present where S06 applies. | ONB-054, ONB-027 |
| ONT-063 | e2e-web | **Given** a saved template, and a file with the sample template headers **when** each is uploaded **then** the mapping is pre-applied and collapsed ("We matched your columns"), "Change mapping" expands it, Continue goes to the check, and a file with a missing mandatory column still blocks. **Amended 2026-10-29, Wave 7:** a file with the manifest headers (from the sample CSV or the site sheet) matches the asset system template, which cannot be edited or deleted and belongs to no organization. | ONB-020, ONB-019 |
| ONT-064 | a11y | **Given** the import wizard with 5 and with 6 steps, at 320 px, at 200% text and with a screen reader **when** the user moves through it **then** "Step n of N: name" uses the real N, the compact steps variant shows the name and a text progress, the accepted types and limits show before any file is chosen, and the file can be chosen by keyboard. | ONB-044, DS-054 |
| ONT-065 | e2e-web | **Given** an assets import that creates available units **when** the report opens **then** "Rent one of these now" is the primary next step and opens S10 with the first created model preselected, ahead of "Print labels". **Amended 2026-10-30, design:** this applies when the report is shown (a row was skipped or failed, or no available unit was created); a clean commit goes straight to S10 (ONT-080). | ONB-055, ONB-065 |
| ONT-066 | a11y | **Given** S10 **when** it is walked by keyboard only, with a screen reader, with errors, and at 200% text **then** focus goes to the error summary, each field has its error associated, the preview and step results are announced politely, axe reports no violations, and nothing clips. | ONB-048, ONB-049 |
| ONT-067 | integration | **Given** owner, operations, warehouse, technician and a user of org B **when** each opens S10 or sends its commands **then** owner and operations succeed (the rate section only with `pricePolicy.manage`), warehouse and technician get `NotAvailable` / `FORBIDDEN` (audited), and org B's IDs give not-found. | ONB-048, ONB-050, ONB-041 |
| ONT-068 | visual | **Given** S01 (eight items, "Needs:" line), S10 (empty, filled, failed step, no units, no rate) and the merged review in `en-IN` and `hi-IN` **when** snapshots are taken at web xl/md/sm **then** they match the baselines and nothing is clipped. | ONB-001, ONB-047, ONB-048, ONB-054 |
| ONT-069 | unit | **Given** the `print_labels` copy, the checklist card and the sample CSV **when** the copy lint scans them **then** none shows a serial on a label, the prototype-drift table of §2.2 is present, and the wizard and apps load no third-party font host (DST-081). | ONB-002, DS-009 |
| ONT-070 | unit | **Given** the manifest in `packages/contracts` **when** CI runs **then** the asset and opening-handover sample CSVs, the asset system mapping template and the site sheet builder (MKS-031) have exactly its headers in its order, `Asset tag` and `Label code` are optional, and changing one header in only one place fails the build. (Wave 7) | ONB-056 |
| ONT-071 | integration | **Given** an asset file with `Label code` and the right label key for an unclaimed batch, a second file with one code of another organization's batch, and a third with a duplicate `Asset tag` **when** each is validated **then** the first has no issue and claims nothing yet; the second has `ROW_BAD_VALUE` with `cat.field.labelCodeInvalid` (the same reason for a wrong key and an unknown code); the third has `ROW_BAD_VALUE` with `cat.field.tagDuplicate`. **When** the first commits **then** the batch is claimed and each unit's `public_code` is its code; a failed commit claims nothing; from v1.x, a revert voids the units and leaves the codes bound (amended 2026-12-01, integration). The key appears in no log, audit event or report. (Wave 7) | ONB-057 |
| ONT-072 | e2e-web | **Given** a visitor who made 24 labels on the site and chose "Continue in Gearlivo" **when** they sign up and open the first-run import **then** the staged file is uploaded only after the organization exists, the system template is applied, the batch key is used, the check step shows, and nothing is saved until they confirm the dry run; a payload with version `handoff_v2` or kind `unknown` is refused with `IMPORT_FILE_INVALID`. (Wave 7) | ONB-058 |
| ONT-073 | e2e-web | **Given** staged data for 240 units **when** the owner opens ONB-S01 **then** "Start with: my 240 units from QR labels" shows above the items with no row content and opens the staged import; after the import commits the line is gone. **From v1.x:** **given** the user chose sample data **then** the demo offers "Start with my real data". (Wave 7; amended 2026-12-01, integration) | ONB-059 |
| ONT-074 | e2e-web | **Given** a staged `quote` for Northwind, 2 × Dell Latitude 5440 at ₹1,500 monthly from 1 Nov to 31 Jan, and one model not in the catalog **when** ONB-S10 opens **then** the sections are filled from it, the missing model is listed as "Not in your catalog", no record exists yet, and the preview total comes from `pricing.preview`; **given** the model already has a rate of ₹1,400 **then** the existing rate shows read-only and no policy changes. (Wave 7) | ONB-060 |
| ONT-075 | integration | **Given** a staged `quote` whose rate field holds a negative amount or a 12-character date **when** the quick start loads it **then** the pre-fill is refused field by field with the normal validation and no command is sent. (Wave 7) | ONB-060 |
| ONT-076 | integration | **Given** demo workspaces last used 29 and 31 days ago **when** `retention.run` runs **then** only the second is removed as by `demo.remove`, real organizations are unchanged, a `demo_removed` audit event exists in the user's real organization, and the banner of the first says it is removed after 30 days without use. (Wave 7) | ONB-061, ONB-011 |
| ONT-077 | e2e-web | **Given** a new owner **when** they choose "My file" and "One laptop by hand" in turn (two accounts) **then** each lands on the first step of its choice (S03, S10) with no checklist screen between, and a v1 build offers no "Sample data" choice (from v1.x it opens S02); the checklist is reachable from the Home card, `/welcome` and the sidebar row "Continue setup · n of 8", which disappears after activation. (2026-10-30, design) | ONB-062 |
| ONT-078 | e2e-web | **Given** a file whose headers match the sample template **when** it is chosen on S03 **then** it uploads at once, the facts and "We matched your columns" show on the same page with the mapping collapsed, and the kind defaults to Assets after "My file"; **given** a file with an unmatched mandatory column **then** the mapping expands in place, Continue is disabled with `onb.map.requiredReason`, and no record exists before the commit. (2026-10-30, design) | ONB-063, ONB-019, ONB-020 |
| ONT-079 | e2e-web | **Given** S01 in an organization with no model **when** it opens **then** the items sit under "Set up", "Add your laptops" and "First rental" with a time estimate each, statuses read "Completed", "Incomplete" or "Cannot start yet" (grey, unlinked, naming "Add laptop models first" on `set_rates`), `first_rental` has an enabled action, the free setup help link is present and opens no chat, and the item order and done rules equal ONT-001 and ONT-002. (2026-10-30, design) | ONB-064, ONB-001 |
| ONT-080 | e2e-web | **Given** an assets file that commits with no skipped row and creates available units **when** the commit runs **then** its progress shows on the review page and, on completion, the user continues to S10 with the strip "Imported n assets" linking to the report; **given** a file where one row is skipped, or one that creates no available unit, **then** the report opens automatically; the report is also reachable from "View report" and the history. (2026-10-30, design) | ONB-065, ONB-044 |
| ONT-081 | e2e-web | **Given** the first handover completes **when** the receipt shows **then** it has "You're set up" and at most three next steps from the not-done checklist items and no plan UI; **when** the owner next opens Home **then** the soft upgrade moment shows once there (denylist test DS-052 passes for the receipt). (2026-10-30, design) | ONB-066 |
| ONT-082 | integration | **Given** an organization with no unit **when** the quick start runs with a new model and a serial **then** the commands in the log are `model.create`, `asset.create`, `customer.create`, `recipient.create`, then the rest of ONB-049 in order; the unit is `available` and preselected, CAT-007…010 and CAT-013 apply, a reload rebuilds progress with no duplicate model or unit, and a user without `model.manage` or `asset.create` sees "Ask an owner to add a laptop". (2026-10-30, design) | ONB-067, ONB-049, ONB-048 |
| ONT-083 | e2e-web | **Given** S10 with a valid preview **when** it renders **then** the primary reads "Reserve for ₹X" with "excl. GST" beside the total and the price card is sticky at `lg` and above; **given** the inputs change **then** the primary is disabled until the preview matches again (GP-040); after Reserve the same page shows the reserved rental and "Hand over now". (2026-10-30, design) | ONB-068, ONB-052 |
| ONT-084 | e2e-web | **Given** an operations user in an organization with units, a customer and no rate **when** the setting "Operations can set rates" is off **then** ONB-S10 shows "Ask an owner to set the rate" and Reserve stays disabled with that reason; **when** the owner turns the setting on **then** on the next load the rate section accepts a rate, `pricePolicy.create` succeeds and Reserve enables; **when** it is turned off again **then** the reason returns; **given** a `import_assist` support session **then** `pricePolicy.create` is `SUPPORT_SCOPE_DENIED` (ADM-046). (amended 2026-12-01, founder-accepted) | ONB-050 |

### 7.1 Fixtures

Stored under `packages/domain/fixtures/import/`. Dates are read as `DD/MM` order.

**Encoding and shape fixtures**

| File | Content | Expected |
|---|---|---|
| `assets_utf8.csv` | Plain UTF-8, comma | Reference rows |
| `assets_utf8_bom.csv` | UTF-8 with BOM | Same rows; BOM not in first header |
| `assets_utf16le_bom.csv` | UTF-16 LE with BOM (Excel "Unicode Text", tab-separated) | Same rows; tab delimiter detected |
| `assets_utf16be_bom.csv` | UTF-16 BE with BOM | Same rows |
| `assets_win1252.csv` | Windows-1252 bytes, "José" as `0x4A 0x6F 0x73 0xE9` | Decoded with warning |
| `assets_win1252_undefined.csv` | Contains byte `0x81` | Rejected, clear error |
| `assets_semicolon.csv` | `;` delimiter, decimal comma (`1,50`) | Same rows; `1,50` is ₹1.50 |
| `assets_tab.csv` | Tab delimiter | Same rows |
| `assets_crlf_embedded.csv` | CRLF, a quoted field with an embedded line break and `""` | Exact values |
| `customers_indic.csv` | Names in Devanagari (शर्मा एंटरप्राइजेज), Tamil, Bengali; a ZWJ word | NFC, kept as typed |
| `assets_dups.csv` | Serials `AB-12`, `ab 12`, `ａｂ12`, plus an existing serial | Groups per ONT-025 |
| `assets_10000.csv` / `assets_10001.csv` | Generated | Limits per ONT-013 |
| `assets.xls` | A legacy Excel file | `IMPORT_FILE_INVALID` (a `.xlsx` is accepted from v1.x; see 7.2) |

**Date fixtures** (ONB-016)

| Input | Result |
|---|---|
| `15/08/2025` | 2025-08-15 |
| `5-8-25` | 2025-08-05 |
| `12/11/2025` | 2025-11-12 (never 11 December) |
| `01/02/24` | 2024-02-01 |
| `31/12/99` | 1999-12-31 |
| `15.08.2025` | 2025-08-15 |
| `2025-08-15` | 2025-08-15 |
| `१५/०८/२०२५` | 2025-08-15 |
| ` 15 /08/2025 ` | 2025-08-15 (trimmed) |
| `31/02/2025` | `ROW_BAD_DATE` |
| `08/15/2025` | `ROW_BAD_DATE` (month 15) |
| `15 Aug 2025` | `ROW_BAD_DATE` (not a supported format) |

**Number fixtures** (ONB-017), result in paise

| Input | Delimiter | Result |
|---|---|---|
| `1,50,000` | comma (quoted) | 15000000 |
| `150000` | any | 15000000 |
| `1,50,000.50` | comma (quoted) | 15000050 |
| `₹ 1,50,000` | any | 15000000 |
| `Rs. 45,000/-` | any | 4500000 |
| `1,500` | any | 150000 |
| `12,34,567` | any | 123456700 |
| `1,50` | semicolon | 150 |
| `१,५०,०००` | any | 15000000 |
| `1,50,00` | any | `ROW_BAD_NUMBER` (invalid grouping) |
| `45000.999` | any | `ROW_BAD_NUMBER` |
| `-100` | any | `ROW_BAD_NUMBER` |

### 7.2 Excel fixtures (ONB-053, v1.x)

Stored under `packages/domain/fixtures/import/`.

| File | Content | Expected |
|---|---|---|
| `assets.xlsx` | The reference rows, one visible sheet, dates as real dates, amounts in Indian grouping | Same rows as `assets_utf8.csv` |
| `assets_formulas.xlsx` | A cell `=A1&"x"` with a stored value, and `=HYPERLINK("x")` | Stored text read; never evaluated; never run |
| `assets_dates.xlsx` | 1900 and 1904 date systems; date-formatted and text dates | Plain dates, never month-first |
| `assets_hidden.xlsx` | Hidden rows and a hidden column | Included and listed in the file facts |
| `assets_sheets.xlsx` | Sheet 1 empty, sheet 2 hidden, sheet 3 with data | Sheet 3 chosen; the user may pick another visible sheet |
| `assets.xls`, `assets.xlsm` | Legacy and macro-enabled | `IMPORT_FILE_INVALID` |
| `assets_protected.xlsx` | Password-protected | `IMPORT_FILE_INVALID` |
| `assets_external.xlsx` | External link or data connection | `IMPORT_FILE_INVALID` |
| `assets_bomb.xlsx` | Tiny file that unpacks to a huge size | `IMPORT_FILE_INVALID`, bounded memory |
| `assets_xxe.xlsx` | XML with an external entity | Entity not resolved; no network or file read |
| `assets_10001.xlsx` | 10,001 data rows | `IMPORT_TOO_LARGE` |

Tools: Vitest, Testcontainers, Playwright (web), Maestro (mobile), axe (a11y).

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| ONB-OQ-01 | **Opening finance:** are opening balances (deposits held, amounts owed, past payments) in P0, or only a simple opening entry? | No money in the P0 import. An opening handover creates no ledger entry. The operator records the deposit afterwards with `deposit.record` on the rental. A simple "opening deposit" column through the rental-finance domain function is a P1 candidate, with revert then blocked by the ledger entry (ONB-039). Ask rental-finance to confirm. | |
| ONB-OQ-02 | One transaction for the whole file, or chunks (for example 500 rows) with resume? | One transaction, all-or-nothing, capped at 10,000 rows. Re-check with the performance test (ONT-031). If lock time is a problem, use chunks only if revert still treats them as one import. | |
| ONB-OQ-03 | Row and size limits | 10,000 rows and 10 MB | |
| ONB-OQ-04 | What "complete a first rental" means for activation (PRD §8.1) | First handover completed by a method other than `opening_balance`; it does not wait for the return. | |
| ONB-OQ-05 | H-15 says imports bring units in as available, repair or retired, but CAT-011 allows only available, inspection, repair | Import `available`, `inspection`, `repair`; skip `retired` rows with the info "Retired units are not imported". | |
| ONB-OQ-06 | Customers' own asset tags (a "legacy ID" column) | Not supported in P0; ignored columns are listed. Ask asset-catalog for an optional external reference field. | Answered 2026-10-29 (Wave 7): optional `asset_tag` (CAT-051), mapped from the `Asset tag` column (ONB-056) |
| ONB-OQ-07 | Revert time window | No time limit; the downstream-event rule is the only gate. | |
| ONB-OQ-08 | Accept `.xlsx` | **Proposed default, amended 2026-10-29 (Wave 7): yes, from v1.x** (ONB-053): `.xlsx` only, first visible sheet, stored values, no formulas evaluated, `.xls` and `.xlsm` rejected. "Save as CSV UTF-8" is a known drop-off for Excel users (UX review §2.1). The v1 build keeps CSV only, with the "save from Excel" hint; the founder confirms the reader library (zip-bomb and XXE limits) before it moves into v1 | Open (founder) |
| ONB-OQ-09 | Demo workspace lifetime | One per user, kept until removed. No automatic removal. | Changed 2026-10-29 (Wave 7): removed after 30 days without use (ONB-061, LGL Appendix A row R18, conflict C11; default pending LGL-OQ-10) |
| ONB-OQ-10 | Lead magnet: does the inventory sheet need an email capture? | No capture inside the app; the app shows a link only. | |
| ONB-OQ-11 | Revert by voiding versus hard delete | Void with compensating events, because custody and audit rows are append-only (PRD §5.1 #3). | |
| ONB-OQ-12 | Can `operations` revert imports? | No; owner only (`import.revert`). | |
| ONB-OQ-13 | Stock location column | Ignored in P0: all units go to the default "Main store" (CAT-OQ-03). | |
| ONB-OQ-14 | Is `invite_team` an optional checklist item? | Yes (ONB-004, ONB-005). | |
| ONB-OQ-15 | Should the quick start also work when the organization already has rentals? | Yes: it stays reachable from Rentals as "Quick start" only while there is no rental; later users use the normal wizard | |
| ONB-OQ-16 | Default quick-start dates | Start today, end one month later, basis monthly | |
| ONB-OQ-17 | Should the fast lane drop the "I have reviewed this" box for opening-handover files too? | No: those rows create custody (ONB-054) | |
| ONB-OQ-18 | The demo workspace is v1.x (ONB-007…012, ONB-061). What does the v1 start choice (WSP-058) show instead of "Sample data"? | Two choices only, "My file" and "One laptop by hand", plus a quiet link "Watch a 3-minute walkthrough" to the recorded video that stands in for the demo ([launch-scope §7.1](../../strategy/launch-scope.md), BIZ-02). WSP-058 owns the screen, so the founder confirms and workspace-and-team applies it | Decided (founder, 2026-12-01): proposed default (applied in workspace-and-team WSP-058, queue #123) |

## 9. Traceability

All 68 requirements (ONB-001…068) are proven by at least one test (ONT-001…084; the amended ONB-050 also by ONT-084, amended 2026-12-01, founder-accepted). Design changes 2026-10-30: ONB-062 by ONT-077; ONB-063 by ONT-078; ONB-064 by ONT-079 (and the amended ONB-001, ONB-005 by ONT-005); ONB-065 by ONT-080 (and the amended ONB-044, ONB-055 by ONT-047, ONT-065); ONB-066 by ONT-081; ONB-067 by ONT-082 (and the amended ONB-049, ONB-048 by ONT-056, ONT-055); ONB-068 by ONT-083 (and the amended ONB-052 by ONT-059). Wave 7: ONB-001, ONB-002 and ONB-005 by ONT-001, ONT-002, ONT-053; ONB-004 by ONT-059; ONB-013 by ONT-013 and ONT-060; ONB-020 by ONT-063; ONB-027 by ONT-062; ONB-044 by ONT-064; ONB-047 by ONT-054; ONB-048 by ONT-055, ONT-066, ONT-067; ONB-049 by ONT-056; ONB-050 by ONT-057; ONB-051 by ONT-058; ONB-052 by ONT-059; ONB-053 by ONT-060, ONT-061; ONB-054 by ONT-062; ONB-055 by ONT-065. Wave 7 integration: ONB-056 by ONT-070; ONB-057 by ONT-071; ONB-058 by ONT-072; ONB-059 by ONT-073; ONB-060 by ONT-074, ONT-075; ONB-061 and the amended ONB-011 by ONT-076; integration 2026-12-01 (slice and reference fixes only): the amended ONB-057, ONB-059, ONB-060, ONB-061 and ONB-062 by ONT-071, ONT-073, ONT-074/075, ONT-076 and ONT-077; the amended ONB-013, ONB-020 and ONB-045 by ONT-013, ONT-063 and ONT-048. Every test proves at least one requirement. Every screen (ONB-S01…S10) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8.

## Appendix A: Row issue codes

Row issues are not HTTP errors. They are stored per row (ONB-021) and shown with the copy key. Severity `error` blocks commit until fixed, skipped or decided; `warning` and `info` do not.

| Code | Severity | Meaning | Copy key |
|---|---|---|---|
| `ROW_REQUIRED_MISSING` | error | A mandatory field is empty | `onb.issue.requiredMissing` |
| `ROW_BAD_DATE` | error | Not a supported or real date | `onb.issue.badDate` |
| `ROW_BAD_NUMBER` | error | Not a valid amount or number | `onb.issue.badNumber` |
| `ROW_BAD_VALUE` | error | Value not allowed (enum, length, or owning-spec rule) | `onb.issue.badValue` |
| `ROW_COLUMN_COUNT` | error | Wrong number of fields | `onb.issue.columnCount` |
| `ROW_MODEL_NOT_FOUND` | error | Model not in the catalog and policy is `reject_rows` | `onb.issue.modelNotFound` |
| `ROW_MODEL_AMBIGUOUS` | error | More than one model matches | `onb.issue.modelAmbiguous` |
| `ROW_SERIAL_DUP_IN_FILE` | error until decided | Same normalised serial as another row | `onb.issue.serialDupInFile` |
| `ROW_SERIAL_EXISTS` | error until decided | Matches an existing non-retired unit | `onb.issue.serialExists` |
| `ROW_SERIAL_RETIRED` | warning | Matches a retired unit | `onb.issue.serialRetired` |
| `ROW_CUSTOMER_POSSIBLE_DUPLICATE` | error until decided | Customer name or GSTIN matches | `onb.issue.customerDuplicate` |
| `ROW_CUSTOMER_NOT_FOUND` | error | Opening handover or recipient names an unknown customer | `onb.issue.customerNotFound` |
| `ROW_RECIPIENT_NOT_FOUND` | error | Recipient unknown, or of another customer | `onb.issue.recipientNotFound` |
| `ROW_UNIT_NOT_FOUND` | error | No unit with this serial (standalone opening handover) | `onb.issue.unitNotFound` |
| `ROW_UNIT_NOT_AVAILABLE` | error | Unit not `available`, or reserved | `onb.issue.unitNotAvailable` |
| `ROW_DATE_ORDER` | error | Due date before start date | `onb.issue.dateOrder` |
| `ROW_START_IN_FUTURE` | error | Opening handover start is in the future | `onb.issue.startFuture` |
| `ROW_OVERDUE` | warning | Due date already passed | `onb.issue.overdue` |
| `ROW_RETIRED_SKIPPED` | info | Row status is retired; not imported | `onb.issue.retiredSkipped` |

## Appendix B: Asset template column manifest

Published 2026-10-29 (Wave 7, ONB-056) from the default proposed in [marketing-site-and-free-tools Appendix A](../marketing-site-and-free-tools/spec.md#appendix-a-default-asset-template-columns-proposal-for-the-onb-manifest). The machine-readable copy lives in `packages/contracts`; this table is its human view. The sample CSVs, the asset system mapping template and the site sheet are generated from it (ONB-045, ONB-020, MKT-020).

| Column | Required | Target field | Notes |
|---|---|---|---|
| Serial number | yes | serial (CAT-009) | Normalised as in CAT-009 |
| Model | yes | model | Must exist, or the file's model policy applies (ONB-026) |
| Category | no | model category | Used only when models are created (ONB-026) |
| Condition grade | yes | condition grade (CAT-014) | `A`, `B`, `C`, `D` |
| Status | no | initial state (CAT-011) | `available`, `inspection`, `repair`, or *with customer* (opening handover, ONB-034); retired rows are skipped (ONB-OQ-05) |
| Stock location | no | stock location | Ignored in P0: every unit goes to "Main store" (ONB-OQ-13) |
| Asset tag | no | `asset_tag` (CAT-051) | The operator's own label text; unique among non-retired units |
| Label code | no | `label_code` (CAT-050) | Filled by the T1 handoff or from a label kit; needs one label key for the file (ONB-057) |
| Purchase date | no | purchase date (CAT-015) | `DD/MM/YYYY` (ONB-016) |
| Purchase cost | no | purchase cost (CAT-015) | Indian or Western grouping (ONB-017); needs `asset.cost.read` to see later |
| Warranty end | no | warranty end (CAT-015) | `DD/MM/YYYY` |
| Customer | opening handover | rental customer (ONB-035) | Must exist (ONB-037) |
| Recipient | opening handover | rental recipient | Must belong to the customer |
| Start date | opening handover | rental start | Not in the future |
| Due date | opening handover | rental end | Not before the start date; a past date is a warning |
