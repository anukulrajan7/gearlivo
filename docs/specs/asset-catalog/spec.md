# Asset catalog — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-10-30). Its ADRs are Accepted (0002, 0004, 0006, 0009, 0015, 0016); its §8 proposed defaults are accepted. Open integration-queue items that touch this spec (#40, #102, #104) are resolved before the requirements they affect are built.
- **Date:** 2026-10-27 · amended 2026-10-29 (Wave 7: the claimable QR pool BIZ-29 and the optional `asset_tag` from [marketing-site-and-free-tools](../marketing-site-and-free-tools/spec.md) §5.z). Changed requirements are marked "(amended 2026-10-29, Wave 7)"; new requirements CAT-050 and CAT-051 carry the tag `v1`; new tests are CTT-054…CTT-056. H-12 is unchanged: the QR payload stays the opaque `https://<domain>/q/<public_code>`.
- **Amended (design):** Amended after approval 2026-10-30 (design changes, founder-accepted); status stays Approved. Applied from [spec-change-list](../../design/spec-change-list.md) §9: CAT-C1 (the mobile scan result is the field unit card, which offers only jobs the user already owns) and CAT-C2 (the mobile asset list, detail, create/edit and label screens CAT-S01/S02/S03/S06 move to v1.x), and the copy sweep matching CMD-C1 ("Queued: saved on this device" is now "Saved on this phone"). Changed requirements are marked "(amended 2026-10-30, design; founder-accepted)". New requirements CAT-052 (`v1`) and CAT-053 (`v1.x`); new tests CTT-057 and CTT-058. No new command, error code or permission key. Web requirements keep their tags.
- **Amended (integration):** Amended after approval 2026-12-01 (founder-accepted, queue #117)
- **Amended (integration):** Amended after approval 2026-12-01 (founder-accepted, queue #40): the "PRD IDs owned" header gains CFG-04 (extra equipment categories, P2), moved from asset-lifecycle-advanced; the §2 scope line follows. No requirement, test, command or behaviour changes; the guardrail ALA-K09 (a new category adds spec fields and checklist items only and never a stored state) is carried over as the rule for CFG-04 when it is written. Status stays Approved.
- **Amended (founder decision):** Amended after approval 2026-12-10 (founder decision, slice plan [2026-12-08-slice-1-server](../../plans/2026-12-08-slice-1-server.md) §4): asset-catalog writes a unit's first custody movement itself. CAT-011 changes so `asset.create` writes the first `system` movement; the rental-golden-path integration line follows. PRD §5.1 #3 is kept. CAT-020 wording now matches the CAT-018 transition table (a `lost` unit is retired only with reason `written_off`). No new requirement ID. Status stays Approved.
- **PRD IDs owned:** AST-01, AST-02, AST-03, AST-04, AST-07, CFG-04 (P2, moved here from asset-lifecycle-advanced 2026-12-01, founder-accepted, queue #40; no requirements yet), BIZ-29 (claimable QR pool; proposed ID, owned here once the founder adopts D-13)
- **PRD IDs contributed:** AST-05 (model-level required accessories, consumed by rental-golden-path), AST-06 (custody display only; movements are owned by rental-golden-path), SRV-03 (the stored states and transition table that keep a faulty unit out of the rentable pool), §3.4 (detail page answers), §5.1 #2 and #3
- **§5.2 scenarios tested:** #3 (manual fallback part; owner is rental-golden-path), #5 (the asset becomes unavailable; owner is service-and-replacement)
- **Research:** [`docs/research/asset-catalog.md`](../../research/asset-catalog.md), non-overlap verdict CLEAR
- **ADRs:** [0002 PostgreSQL](../../architecture/adr/0002-database-postgresql-self-hosted.md) · [0009 object storage](../../architecture/adr/0009-object-storage-r2.md) · [0004 sync and write paths](../../architecture/adr/0004-sync-powersync-and-write-paths.md) · [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0015 UI stack](../../architecture/adr/0015-ui-stack-and-tokens.md) (Proposed) · [0016 i18n](../../architecture/adr/0016-i18n-and-content.md) (Proposed)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md), [workspace-and-team](../workspace-and-team/spec.md) (Appendix A), [rental-golden-path](../rental-golden-path/spec.md) (movements, eligibility), [evidence-video-ai](../evidence-video-ai/spec.md) (photo capture)
- **Platforms:** Mobile (RN CLI) and Web admin. Model management and bulk label printing are web-first. In v1 the mobile app has the scan unit card (CAT-S07, CAT-052) only; the mobile list, detail, create/edit and single label (CAT-S01, S02, S03, S06) ship in v1.x (CAT-053). (amended 2026-10-30, design; founder-accepted)
- **Prefixes:** requirements `CAT-` · tests `CTT-` · screens `CAT-S` · open questions `CAT-OQ-` · copy namespace `cat.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary (states, roles, composites, command names): [_vocabulary.md](../_vocabulary.md). New enum values are proposed in [§5.z](#5z-cross-spec-asks).

## 1. Job to be done

A rental owner buys 40 new laptops. Today each one is a row in a spreadsheet, a sticker written by hand, and a WhatsApp photo of the serial. Two rows have the same serial with a different spacing, and nobody notices until a customer holds the wrong unit.

With the catalog, the owner picks the model (Dell Latitude 5440, 16 GB, 512 GB), types or scans each serial, and gets a business ID such as `GL-000123` and a printed QR label. A warehouse lead later scans the label, or types the last four characters of the serial when the sticker is torn, and sees the one unit: its state, who has it, what is next, and its history.

"Done" means every physical unit is one record that cannot be duplicated, renamed or silently moved, and the label on the lid always finds it.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Categories (laptop, desktop, monitor, accessory) and models: make, model, spec attributes, required accessories (AST-01, AST-05 model side) | Cameras, AV and tools categories: CFG-04 (P2) is owned here since 2026-12-01 (founder-accepted, queue #40) and has no requirements yet; custom categories are not in v1 (amended after approval, founder-accepted 2026-12-01) |
| Create and edit a serialized unit: serial, business ID, model, condition grade, purchase date and cost, warranty end, stock location, photos (AST-02, AST-07) | CSV import and batch creation → [onboarding-and-import](../onboarding-and-import/spec.md) (FND-04) and outline `asset-lifecycle-advanced` (AST-09) |
| Serial normalization and per-org uniqueness; immutable business ID; opaque `public_code` | Reserving a unit, availability for a date window → [rental-golden-path](../rental-golden-path/spec.md) (AST-08, GP-006) |
| Stored states and the transition table; derived labels (AST-03) | Writing movements and custody (GP-019). This spec only displays custody (AST-06) |
| Retire, mark lost, mark found | Inspection, readiness, `inspection.markReady` → rental-golden-path. Repair → service-and-replacement, vendors |
| QR labels (PDF sheet), scan-to-asset lookup, manual serial fallback (AST-04) | The public report page behind `/q/<public_code>` in a browser → `service-and-replacement`. The route frame → [app-shell](../app-shell/spec.md) (SHL-006…009) |
| Asset list with SQL filters; asset detail per PRD §3.4 | Photo capture, upload, integrity → [evidence-video-ai](../evidence-video-ai/spec.md). This spec only attaches the `catalog` step |
| Typed audit events for every change (FND-06 contribution) | Warranty expiry reminders, preventive maintenance (AST-10, P1); depreciation (AST-12, P2); bins and transfers (AST-11, P2) |
| | Multiple branches and per-branch stock (FND-08, P2) → outline `branches-and-stock-locations`. P0 has one default stock location (CAT-OQ-03) |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | A **model** exists without a unit, but it is a catalog definition (make, specs, accessories), not a work item. Nothing here can be assigned, scheduled or discussed. Every unit is a physical serialized device. |
| Can people send free-form messages to each other here? | No. An asset page is a record, not a ticket. There are no comments, no notes thread and no mentions. The only free text is typed fields with a purpose and a length limit: the lost note, a retire reason (chosen from a list), and spec attribute values. |
| Would this look at home in a generic project or helpdesk tool? | No. Serialized units with states, custody, QR labels and condition grades are rental-inventory concepts. A generic tool has "items" or "tickets", not a unit with a serial, a stock location and an accessory list. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| Asset page gets a "Notes" or comments box | Not allowed. Typed fields only (CAT-044). The history list is read-only typed events (`ActionTimeline`, no input). |
| Custom fields grow into a form builder | Spec attributes come from a fixed set per category, plus at most 10 labelled value pairs on a model. No custom field types, no conditional logic. |
| "Where is it" becomes live device tracking | Location means the stock location or the current custodian, from verified movements. No coordinates, no device agent (CAT-043, guardrails §1). |
| Assigning an asset to a person from the asset page | There is no assign control. Custody changes only through movements (GP-019), which are created by handover, return and inspection commands. |
| State dropdown on the edit form | State is never an editable field. It changes through named commands that check the transition table (CAT-018). |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| `owner` | `asset.read`, `asset.create`, `asset.update`, `asset.retire`, `asset.markLost`, `asset.markFound`, `asset.cost.read`, `model.manage`, `label.print` | Edit identity fields (business ID, `public_code`, serial, model) of an existing unit; write custody directly |
| `operations` | `asset.read`, `asset.create`, `asset.update`, `asset.markLost`, `asset.markFound`, `model.manage`, `label.print` | `asset.retire`; see purchase cost (CAT-OQ-02) |
| `warehouse` | `asset.read`, `label.print` | Create, edit, retire, mark lost or found; manage models; see cost |
| `technician` | `asset.read` scoped to assets on actions assigned to them | Everything else. Out-of-scope assets are not found (CAT-038) |

All permissions are in [Appendix A](../workspace-and-team/spec.md#appendix-a-default-role--permission-matrix); the keys this spec adds are proposed in [§5.x](#5x-registry-additions-for-the-integrator). A hidden button is not a permission check; every command is checked by `can()` on the server (CMD-008).

## 4. Requirements (EARS)

### 4.1 Categories and models

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CAT-001 | The system shall support exactly four categories in P0: `laptop`, `desktop`, `monitor`, `accessory`. A model belongs to exactly one category, and no command shall create, rename or delete a category. | ubiquitous | AST-01 | v1 |
| CAT-002 | When a user with `model.manage` creates a model with category, make and model name, the system shall save it. If another model in the same organization has the same category, make and model name after normalization (trim, case-fold, collapse spaces), then the system shall reject it with `MODEL_DUPLICATE` naming the existing model. | event | AST-01 | v1 |
| CAT-003 | The system shall give each category a fixed set of typed spec attributes (table below), and shall let a model hold values for them plus up to 10 additional labelled values (label 1–30 characters, value 1–60 characters). It shall validate numeric attributes as numbers in range and reject other types with `VALIDATION_FAILED`. | ubiquitous | AST-01 | v1 |
| CAT-004 | The system shall let a model hold a list of required accessories (name 1–40 characters, quantity 1–9, at most 12 entries), and shall expose that list to the handover and return flows as the comparison baseline (GP-012, GP-023). | ubiquitous | AST-05 | v1 |
| CAT-005 | When a model is updated (specs or required accessories), the system shall apply the new values to units created afterwards and to handovers started afterwards, and shall not change the recorded specs of any existing unit or the accessory list of any handover already started. | event | AST-01, AST-05, §5.1 #9 | v1 |
| CAT-006 | When a user archives a model, the system shall stop offering it for new units and shall leave its existing units unchanged. The system shall provide no command to delete a model. | event | AST-01 | v1 |

Spec attributes per category (CAT-003):

| Category | Fixed attributes (type, range) |
|---|---|
| `laptop` | `cpu` (text ≤ 60) · `ram_gb` (integer 1–2048) · `storage_gb` (integer 1–65535) · `storage_type` (`ssd` or `hdd`) · `screen_inch` (decimal 7–20, one place) · `screen_resolution` (text ≤ 20) |
| `desktop` | `cpu` · `ram_gb` · `storage_gb` · `storage_type` · `gpu` (text ≤ 60) |
| `monitor` | `screen_inch` · `screen_resolution` · `panel` (text ≤ 20) · `ports` (text ≤ 60) |
| `accessory` | `kind` (`charger`, `adapter`, `bag`, `cable`, `dock`, `peripheral`, `other`) · `description` (text ≤ 60) |

### 4.2 Units

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CAT-007 | When a user with `asset.create` submits a unit with model, serial, condition grade, initial state and stock location (and optionally purchase date, purchase cost, warranty end, an `asset_tag` (CAT-051) and a pre-printed `label_code` with its batch or claim key (CAT-050)), the system shall create one asset unit in one transaction and return its business ID. The model shall not be archived. (amended 2026-10-29, Wave 7) | event | AST-02, AST-07 | v1 |
| CAT-008 | The system shall assign each unit, on the server, a business ID of the form `GL-` followed by a per-organization sequence number zero-padded to at least 6 digits (for example `GL-000123`). The ID shall be unique within the organization, never reused, never edited by any command, and shown in place of any internal ID. | ubiquitous | AST-02 | v1 |
| CAT-009 | The system shall store each serial as entered (trimmed) and as a normalized key (Unicode NFKC, uppercase, all whitespace and dash characters removed, 3–64 characters). It shall enforce one unit per normalized key per organization among units whose state is not `retired`. If a create would break that rule, then the system shall reject it with `SERIAL_DUPLICATE` naming the existing unit's business ID. | unwanted | AST-02 | v1 |
| CAT-010 | The system shall give each unit an opaque `public_code` of 10 characters from the Crockford base32 alphabet (uppercase, without I, L, O, U), generated from a cryptographically secure random source, unique across all organizations, immutable, and not derived from the serial, business ID or organization. The code is either generated when the unit is created or taken from a pre-allocated pool batch when the unit is created with a valid `label_code` (CAT-050). Pool codes and unit codes share one generator and one uniqueness constraint. Once a code is bound to a unit it shall never be unbound, rebound or reissued. (amended 2026-10-29, Wave 7) | ubiquitous | AST-04, H-12, BIZ-29 | v1 |
| CAT-011 | When a unit is created, the system shall accept the initial states `available`, `inspection` or `repair` only, and shall record the unit's first custody as an insert-only movement to the chosen stock location with method `system`, written by asset-catalog's own movement writer in the same transaction (amended 2026-12-10, founder: asset-catalog writes the first movement; rental-golden-path GP-019 later reuses the same movement table and writer and no longer owns the first movement). The system shall not write the custody projection from this spec's code. | event | AST-02, AST-06, §5.1 #3 | v1 |
| CAT-012 | When a user with `asset.update` edits a unit, the system shall change only these fields: condition grade, purchase date, purchase cost, warranty end, spec values and `asset_tag` (CAT-051; amended 2026-10-29, Wave 7). It shall reject any payload that names the business ID, `public_code`, serial, model, state, custody or location with `VALIDATION_FAILED`. Every edit shall carry the `row_version` the user saw; if it no longer matches, then the system shall reject it with `STALE_STATE`. | unwanted | AST-02, §5.1 #9 | v1 |
| CAT-013 | When a unit is created, the system shall copy the model's spec values into the unit's own spec snapshot. A user with `asset.update` may edit that snapshot (for example after a RAM upgrade), and later model edits shall never write to it. The detail screen shall flag a unit whose snapshot differs from its model. | event | AST-01, AST-07 | v1 |
| CAT-014 | The system shall store each unit's condition grade (`A`, `B`, `C`, `D`) with the time it was last verified and its source (`catalog`, `handover`, `return`, `inspection`). It shall show the grade as "last verified", and shall not change a unit's state because of its grade. | ubiquitous | AST-07 | v1 |
| CAT-015 | The system shall validate purchase date (not after today in the organization timezone), purchase cost (integer paise, 0 to 100,00,00,000), and warranty end (not before the purchase date, and not more than 10 years after it), and shall reject other values with `VALIDATION_FAILED` per field. | ubiquitous | AST-07 | v1 |
| CAT-016 | When a user with `asset.update` adds photos to a unit, the system shall use `evidence.capture` with step `catalog` (offline-capable), keep at most 8 photos per unit, and use the first photo as the card image. A user with `asset.read` shall see these photos. | event | AST-07 | v1 |

### 4.3 Lifecycle

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CAT-017 | The system shall store a unit's state as exactly one of `available`, `out`, `inspection`, `repair`, `retired`, `lost`, enforced by a database check constraint, and shall store no other value. | ubiquitous | AST-03, H-6 | v1 |
| CAT-018 | The system shall hold one transition table (below) in `packages/domain`, and every command that changes `asset.state`, in any spec, shall call it. If a command asks for a transition not in the table, then the system shall reject it with `INVALID_TRANSITION` and change nothing. | unwanted | AST-03, SRV-03 | v1 |
| CAT-019 | The system shall compute `reserved`, `returning`, `overdue` and `awaiting acknowledgement` from the rules in the vocabulary, in SQL, whenever a unit is read. It shall never store them, and shall never accept them as input. | ubiquitous | AST-03, H-6 | v1 |
| CAT-020 | When a user with `asset.retire` retires a unit that is in `available`, `inspection`, `repair` or `lost` with a reason (`end_of_life`, `sold`, `written_off`, `unrepairable`; a unit in `lost` only with reason `written_off`, per the CAT-018 transition table; amended 2026-12-10, founder), the system shall set it to `retired`, keep its history, free its serial for reuse, and treat `retired` as terminal. If the unit is `out`, then the system shall reject it with `INVALID_TRANSITION`. | event | AST-03 | v1 |
| CAT-021 | If a unit has any reservation in `held` status (a future reservation), then the system shall reject `asset.retire` with `ASSET_HAS_RESERVATIONS` and return the list of those reservations (rental number, window), for users who may read rentals. It shall not release any reservation itself. | unwanted | AST-03, §5.1 #1 | v1 |
| CAT-022 | When a user with `asset.markLost` marks a unit lost, the system shall require a lost note (10–500 characters) whenever the unit's custodian is not a `stock_location`, set the state to `lost`, remember the previous state, and leave the custody projection and movements exactly as they were (last known custody). | event | AST-03, AST-06, §5.1 #3 | v1 |
| CAT-023 | When a unit marked lost has `held` reservations, the system shall still allow it, list those reservations to the user before confirming, and publish an `asset_lost` event so that rental-golden-path and smart-actions can flag the affected rentals. | event | AST-03, §5.1 #2 | v1 |
| CAT-024 | When a user with `asset.markFound` marks a `lost` unit found, the system shall set its state to `out` if it was `out` before it was lost, and to `inspection` otherwise. It shall not change custody. If the unit is not `lost`, then it shall reject with `INVALID_TRANSITION`. | event | AST-03 | v1 |
| CAT-025 | While a unit is in `inspection`, `repair` (in stock or at a vendor), `retired` or `lost`, the system shall report it as not rentable to every availability check, and shall let the service and vendor commands move a unit into `inspection` or `repair` only through the transition table. | state | SRV-03, §5.2 #5 | v1 |

Transition table (CAT-018). The "Command" column names who may perform it; commands marked other-spec are owned there.

| From | To | Command |
|---|---|---|
| `available` | `out` | `handover.complete` (rental-golden-path) |
| `available` | `inspection`, `repair` | service-and-replacement (fault found in stock) |
| `available` | `retired` | `asset.retire` |
| `available` | `lost` | `asset.markLost` |
| `out` | `inspection` | `return.scanIn` (rental-golden-path) |
| `out` | `lost` | `asset.markLost` |
| `inspection` | `available` | `inspection.markReady` (rental-golden-path) |
| `inspection` | `repair` | service-and-replacement, vendors |
| `inspection` | `retired` / `lost` | `asset.retire` / `asset.markLost` |
| `repair` | `repair` (custody only: stock location → `vendor`) | `vendor.handoff` (vendors): a unit already in `repair` may be handed to a vendor; the state does not change, only custody (CAT-047) |
| `repair` | `inspection` | vendors (`vendor.receiveBack`: custody `vendor` → stock location, then state), service-and-replacement (work done; readiness still required) |
| `repair` | `retired` / `lost` | `asset.retire` / `asset.markLost` |
| `lost` | `out` or `inspection` | `asset.markFound` (CAT-024) |
| `lost` | `retired` | `asset.retire` (reason `written_off`) |
| `retired` | none | terminal |

Every other pair is invalid. A unit that develops a fault while `out` stays `out` until it is collected; `return.scanIn` always lands it in `inspection` (GP-022), so it cannot be re-rented before it is checked.

### 4.4 Labels and scan

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CAT-026 | The system shall encode in each unit's QR code only `https://<domain>/q/<public_code>`, using error-correction level Q and a quiet zone of at least 4 modules (ISO/IEC 18004). The printed label shall show the QR, the unit's `asset_tag` where one is set and otherwise its business ID, the organization name and the model name, and shall never print or encode the serial, the organization ID, or any customer data. (amended 2026-10-29, Wave 7) | ubiquitous | AST-04, H-12 | v1 |
| CAT-027 | When a user with `label.print` requests labels for 1–60 units with a layout (`A4 sheet, 24 labels` or `single label 50 × 25 mm`) and, for a sheet, a start position, the system shall render a PDF with a module size of at least 0.5 mm, return a link that expires after 15 minutes, and write one `label_generated` audit event per unit. If the request has more than 60 units, then it shall reject it with `VALIDATION_FAILED`. | event | AST-04 | v1 |
| CAT-028 | When a code is scanned or typed in `ScanSheet`/`ScanField` in lookup mode, the SDK shall resolve it against the local replica in this order: (1) a `/q/<public_code>` URL on any Gearlivo domain, or a bare `public_code`; (2) a business ID, with or without dash and in any case; (3) an `asset_tag`, exact after normalising (CAT-051; amended 2026-10-29, Wave 7); (4) a normalized serial, exact. It shall open the unit (on web the asset detail CAT-S02; on mobile in v1 the unit card CAT-052), or show the matches, and shall work offline and return within 300 ms at the 95th percentile for 5,000 units. (amended 2026-10-30, design; founder-accepted) | event | AST-04 | v1 |
| CAT-029 | If a scanned or typed value matches no unit in the active organization's local replica, then the system shall show the same not-found result whether the code belongs to another organization, never existed, is a pool code not yet bound to a unit (CAT-050), or names a unit outside the user's scope, and shall give no hint which of these it is. (amended 2026-10-29, Wave 7) | unwanted | AST-04, §9.2, H-12 | v1 |
| CAT-030 | The system shall offer, on every scan entry point, a manual alternative where the user types a serial, a business ID or the first or last 3 or more characters of a serial and picks the unit from the matches. In lookup mode (no movement is recorded) the manual path shall need no reason. | ubiquitous | AST-04, §3.4 | v1 |
| CAT-031 | When a `/q/<public_code>` link is opened in a browser without the staff app, the system shall route to the public report page owned by service-and-replacement, and this spec shall provide only the code format (CAT-010) and no asset data to that route. A pool code that is not bound to a unit (unclaimed, or in a claimed batch but unbound) shall get exactly the neutral response that an unknown code gets (SVC-003): the same body, status and timing class, so the page is no test for valid codes. The page reads 'Nothing to show for this label' and 'Check the label or ask the person who gave you the device.' (amended 2026-10-29, Wave 7; amended 2026-12-01, founder-accepted) | event | AST-04, H-12, BIZ-29 | v1.x |

### 4.5 List and detail

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CAT-032 | The asset list shall run filter, sort, search and pagination as parameterized SQL on the local replica, on every platform that shows the list (web in v1, mobile from v1.x, CAT-053), using indexes, and shall not filter or sort rows in JavaScript. It shall return the first page for 5,000 units in 100 ms at the 95th percentile. (amended 2026-10-30, design; founder-accepted) | ubiquitous | AST-02, FND-05 | v1 |
| CAT-033 | The list shall filter by stored state, derived label, category, model, condition grade, custodian type, warranty ending within 30, 60 or 90 days, and text search (business ID prefix, serial prefix or suffix of 3 or more characters, make and model words). It shall hide `retired` units unless asked, and shall sort by business ID (default), model, state, warranty end or last updated. | ubiquitous | AST-02, AST-03 | v1 |
| CAT-034 | The detail page shall answer, in this order: current state (stored state plus any derived labels), custodian and location, next valid action, financial impact (role-gated), history. | ubiquitous | §3.4 | v1 |
| CAT-035 | The system shall show custody from the current-custody projection only: custodian type, custodian name, location, and since when. While the unit is `lost`, it shall label this "Last known". For custodian type `recipient`, it shall show the recipient's name only to users with customer read scope, and "With a customer" to others. | state | AST-06 | v1 |
| CAT-036 | The history section shall list typed events newest first: created, details updated, state changed, moved (from movements), condition recorded, photo added, label printed. It shall provide no input to add an entry. | ubiquitous | AST-03, FND-06 | v1 |
| CAT-037 | Where the user has `asset.cost.read`, the detail page shall show purchase cost and the financial slots supplied by finance specs. Purchase cost shall be stored in a table that syncs only to roles with that permission, so that it is never on another user's device. For other users the section shall not render at all. | optional | §3.4, §9.2 | v1 |
| CAT-038 | While the user is a technician, the system shall sync, list, scan-resolve and open only assets on actions assigned to them, and shall show an out-of-scope asset URL or code as not found, never as forbidden. | state | §9.2, CMD §3 | v1 |

### 4.6 Cross-cutting

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CAT-039 | The system shall check `model.manage`, `asset.create`, `asset.update`, `asset.retire`, `asset.markLost`, `asset.markFound` and `label.print` with `can()` on the server for each command, whatever the UI shows. | ubiquitous | FND-02 | v1 |
| CAT-040 | If a request names a model, unit, label request or code that belongs to another organization, then the system shall respond `404 NOT_FOUND` and reveal nothing. Serial uniqueness (CAT-009) is per organization, so another organization's serial shall not be visible or conflict. | unwanted | §9.2 | v1 |
| CAT-041 | The system shall write an append-only audit event, with actor, time, and before and after values, for model create, update and archive; unit create and update; retire, lost and found; label generation; and denied attempts at any of these. | ubiquitous | FND-06, §9.4 | v1 |
| CAT-042 | While the device is offline, the system shall disable every online-only command in this spec with "Needs connection" and queue none of them, and shall keep reading, scanning, searching and capturing photos available. | state | CMD-005, §3.4 | v1 |
| CAT-043 | The system shall hold no latitude, longitude, device identifier or movement trail for an asset. "Location" shall mean the stock location or the current custodian, derived from verified movements. | ubiquitous | guardrails §1, PRD §1.4 | v1 |

### 4.7 UI behaviour

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CAT-044 | When a user starts Retire or Mark lost, the UI shall use `ConfirmDangerous` with the consequence text in §6.5, put initial focus on Cancel, and require the lost note before enabling confirm. It shall offer no free-text field other than the lost note and spec values. | event | §3.4 | v1 |
| CAT-045 | The UI shall show a unit's stored state with `StateBadge`, derived labels as separate chips, and the grade as letter plus words, each with an icon and text, never colour alone. | ubiquitous | §3.4, DS-014 | v1 |
| CAT-046 | While a user types a serial on the create form, the UI shall check it against the local replica after normalization and show "`GL-…` already has this serial" as a hint. The server remains the authority and may still return `SERIAL_DUPLICATE`. | state | AST-02 | v1 |
| CAT-047 | A unit held by a repair vendor shall stay in `repair` with custodian type `vendor` (H-26). `out` shall mean with a customer, recipient or delivering staff only, and the system shall never set `out` for a vendor-held unit. The transition table shall allow, while the unit is `repair`: (a) a hand-off to a vendor, which changes custody (stock location to `vendor`) and not the state, and (b) a receipt back, which returns custody to the stock location and then moves `repair → inspection` (readiness still required, CAT-018). Both are performed only by the vendors commands `vendor.handoff` and `vendor.receiveBack`. Custody display for a vendor-held unit shall read "With vendor: {name}" (CAT-035). | ubiquitous | AST-03, H-26, VEN-OQ-02 | v1 |
| CAT-048 | When an import revert (`import.revert`, onboarding-and-import ONB-040) voids a unit or a model used by no other record, the system shall mark it `voided` by appending a compensating event, never by deleting a row or its history. A voided record shall be excluded from lists, search, sync, counts, uniqueness checks (CAT-009), checklists and Home tiles; its serial shall be free for reuse, and its business ID and `public_code` shall never be reused (CAT-008). `asset.create` shall be callable in batch by the importer with the same validation. | event | AST-01, AST-02, ONB-040 | v1.x |
| CAT-049 | The system shall expose these read selectors for [home-and-reports](../home-and-reports/spec.md) Appendix A, computed in SQL on the local replica from the stored state, derived labels and the shared predicate (HOM-006), with `report.read` or `asset.read` scope and no cost data: `assets.fleetCounts` (the stored-state buckets, derived Reserved and Overdue, and "K with a vendor" by custodian type `vendor`, voided excluded); `assets.overdueUnits` (X01: unit, rental line, end date); `assets.reservationsAtRisk` (X11: `held` future reservations on a unit that is in `inspection` or `repair` or faulty); and `assets.byIds` (X09: business ID, model, last 4 of the serial, state for the evidence-video-ai findings that Home lists). The asset list (CAT-S01) shall accept the Home tile filters as URL and route parameters (`state=inspection,repair`, `label=reserved&reservedWithinDays=7`, `label=overdue`), and its header count shall equal the tile number. | ubiquitous | RPT-01, RPT-02, AST-03 | v1 |
### 4.8 Claimable QR pool and asset tag (added 2026-10-29, Wave 7)

From [marketing-site-and-free-tools](../marketing-site-and-free-tools/spec.md) §5.z (BIZ-29, D-11 default: opaque code only plus a claimable pool). The free label tool (MKT-017) and the label-kit order (MKT-033) draw codes into a pool batch before any organization or unit exists. This section says how such a code becomes a unit's `public_code`.

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| CAT-050 | The system shall hold pre-allocated pool codes, generated as in CAT-010, in batches that belong to no organization and whose key is stored only as a hash (MKT-017, MKT-033). A pool code is `unclaimed` until it is bound. When `asset.create` or `import.commit` (ONB) carries a `label_code` with a batch key or a claim key, the system shall, in the creating transaction: check that the key matches the code's batch, that the batch is unclaimed or already claimed by the active organization, and that the code is not bound; claim the batch for the active organization on its first use; and bind the code to the new unit as its `public_code` instead of generating one. Every other case (unknown code, wrong key, a batch claimed by another organization, a code already bound) shall be rejected with `VALIDATION_FAILED` and the same field error `cat.field.labelCodeInvalid`, which never says which case applies. A bound code is immutable (CAT-010). Each claim and each bind shall be audited. Pool codes that are claimed but unbound stay usable only by the claiming organization. | event | BIZ-29, AST-04, H-12, §9.2 | v1 |
| CAT-051 | The system shall store an optional `asset_tag` per unit: the operator's own label text, trimmed, 1 to 20 characters of letters, digits, `-` and `/`, with an uppercase normalized key unique among the organization's units whose state is not `retired`. A duplicate shall be rejected with `VALIDATION_FAILED` and the field error `cat.field.tagDuplicate` naming the unit that has it. The tag is set at create or by `asset.update`, never replaces the server-assigned business ID (CAT-008), and is shown on labels (CAT-026), on the unit card and detail, and resolvable in lookup (CAT-028). | ubiquitous | AST-02, AST-04, BIZ-03 | v1 |

### 4.9 Mobile scan unit card and v1 mobile scope (added 2026-10-30, design; founder-accepted)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| CAT-052 | When a user with `asset.read` scans or types a code on the mobile app in v1 and it resolves to a unit (CAT-028), the system shall show the field unit card instead of the asset detail (CAT-S02): the last 4 characters of the serial in large mono type, the business ID and model, the state stamp and custodian in CAT-034 order, and then at most one primary action chosen from the user's **own** open jobs on this unit. The unit's state selects the job type: a unit that is reserved and a DELIVER assigned to or executing for the user gives "Hand over this laptop"; a unit that is `out` and a COLLECT or RETURN gives "Receive this laptop"; a unit in `inspection` and an INSPECT gives "Inspect this laptop". If the user has no such job, the card shall show no primary, the text "Not on your jobs today." and the state line. Jobs come only from the user's own actions in their synced scope (a technician: CAT-038), never from another user's. The card is read-only: showing it writes nothing (CAT-030). The primary only opens the owning flow in rental-golden-path or service-and-replacement; the commands that flow sends are checked by `can()` on the server (CMD-008) exactly as when started from the Actions list, and this spec adds no command and no permission. The not-found result is unchanged (CAT-029). Manual matches (CAT-030) open the same card. | event | AST-04, §3.4, §9.2 | v1 |
| CAT-053 | From v1.x, the mobile app shall offer the asset list (CAT-S01), asset detail (CAT-S02), create and edit (CAT-S03) and single-label print (CAT-S06), under the same rules as web (CAT-007..016, CAT-026, CAT-027, CAT-032..038, CAT-042, CAT-045, CAT-046). In v1 the mobile app shall not route to CAT-S01, CAT-S02, CAT-S03 or CAT-S06, and a mobile `/q/:code` link opens the unit card (CAT-052). The web app is unchanged and stays v1. | ubiquitous | AST-02, AST-04 | v1.x |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md). Every write handler runs `can()` → validate → transaction (`SET LOCAL app.org_id` → rules → writes → outbox → command_log).

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `model.create` | online-only | `model.manage` | Model saved with specs and required accessories | `MODEL_DUPLICATE`, `VALIDATION_FAILED` | CAT-001..004 |
| `model.update` | online-only | `model.manage` | Model changed (or archived or restored); units untouched | `MODEL_DUPLICATE`, `STALE_STATE`, `NOT_FOUND`, `VALIDATION_FAILED` | CAT-002..006 |
| `asset.create` (optional `asset_tag`, `label_code` + key; Wave 7) | online-only | `asset.create` | Unit, business ID, `public_code` (generated, or bound from the pool), spec snapshot, first movement | `SERIAL_DUPLICATE`, `NOT_FOUND`, `VALIDATION_FAILED` | CAT-007..013, CAT-015, CAT-050, CAT-051 |
| `asset.update` | online-only | `asset.update` | Non-identity fields changed, row_version bumped | `STALE_STATE`, `NOT_FOUND`, `VALIDATION_FAILED` | CAT-012..015, CAT-051 |
| `asset.retire` | online-only | `asset.retire` | State `retired`, reason stored | `ASSET_HAS_RESERVATIONS`, `INVALID_TRANSITION`, `STALE_STATE`, `NOT_FOUND` | CAT-020, CAT-021 |
| `asset.markLost` | online-only | `asset.markLost` | State `lost`, note stored, `asset_lost` event; custody unchanged | `INVALID_TRANSITION`, `STALE_STATE`, `VALIDATION_FAILED`, `NOT_FOUND` | CAT-022, CAT-023 |
| `asset.markFound` | online-only | `asset.markFound` | State `out` or `inspection`; custody unchanged | `INVALID_TRANSITION`, `STALE_STATE`, `NOT_FOUND` | CAT-024 |
| `label.generate` | online-only | `label.print` | PDF link (15 min), audit per unit | `VALIDATION_FAILED`, `RATE_LIMITED`, `NOT_FOUND` | CAT-026, CAT-027 |
| `evidence.capture` (step `catalog`) | offline-capable (already registered) | `evidence.capture` or `asset.update` (CAT-016) | Local photo record queued | `VALIDATION_FAILED` | CAT-016 |

Reads (no command): `selectAssetList`, `selectAssetCard`, `selectAssetDetail`, `selectAssetByScanInput` (CAT-028), `selectModelList`, and (2026-10-30, design) `selectUnitCard(input)` (CAT-052), which is `selectAssetByScanInput` plus the user's own open actions on that unit from smart-actions. They run as SQL on the local replica.

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, online-only | `model.create`, `model.update`, `asset.create`, `asset.update`, `asset.retire`, `asset.markLost`, `asset.markFound`, `label.generate` |
| CMD §5.1, offline-capable | none (`evidence.capture` is already there) |
| Wave 7 (2026-10-29) | No new command, error code or permission key. Claiming a pool batch happens inside `asset.create` and `import.commit` (MKT §5.x says the same). New fields: `asset.asset_tag`; platform table of pool codes and batches (no `org_id` until claimed; access only through the claim function and the platform console of ADM, so tenant isolation holds). Audit events: `label_batch_claimed`, `label_code_bound` |
| Design 2026-10-30 | No new command, error code or permission key. One new read selector, `selectUnitCard` (CAT-052). The mobile unit card creates no command and does not bypass `can()` |
| CMD §5.2 errors | `409 SERIAL_DUPLICATE` (`cat.error.serialDuplicate`) · `409 MODEL_DUPLICATE` (`cat.error.modelDuplicate`) · `409 ASSET_HAS_RESERVATIONS` (`cat.error.hasReservations`) · `404 NOT_FOUND` (shared with workspace-and-team and app-shell; copy `common.notAvailable`). Existing codes used: `VALIDATION_FAILED`, `FORBIDDEN`, `STALE_STATE`, `INVALID_TRANSITION`, `RATE_LIMITED` |

Permission keys for [Appendix A](../workspace-and-team/spec.md#appendix-a-default-role--permission-matrix) (new rows; `asset.read` already exists):

| Permission | owner | operations | warehouse | technician | Owner spec |
|---|---|---|---|---|---|
| `asset.create` | yes | yes | no | no | asset-catalog |
| `asset.update` | yes | yes | no | no | asset-catalog |
| `asset.retire` | yes | no (CAT-OQ-04) | no | no | asset-catalog |
| `asset.markLost` | yes | yes | no | no | asset-catalog |
| `asset.markFound` | yes | yes | no | no | asset-catalog |
| `asset.cost.read` | yes | no (CAT-OQ-02) | no | no | asset-catalog |
| `model.manage` | yes | yes | no | no | asset-catalog |
| `label.print` | yes | yes | yes | no | asset-catalog |

### 5.y Design-system requests

- `ScanSheet` / `ScanField`: a `purpose` prop. `lookup` (no movement is recorded) hides `.ManualReason`; `movement` keeps DS-026 (reason required). Today DS-026 requires a reason for every manual entry, which would make plain search heavier than it needs to be (CAT-030).
- `ScanSheet` / `ScanField`: a `.Matches` slot, a list of `AssetCard` (`compact`) for partial serial matches.
- `AssetCard`: the `.State` slot shows the stored state plus up to two derived chips, and `row` variant shows condition grade. Both are within the existing slots; confirm.
- `ConfirmDangerous`: an optional required-field slot (the lost note) that keeps the confirm button disabled until valid. If DS prefers, compose a form inside the dialog body.
- `DataTable`: a facet filter bar (multi-select filters with chips) and keyset pagination. If DS already has them for other lists, reuse.
- Label sheet preview is a PDF viewer (browser PDF viewer on web, OS share sheet on mobile). No new composite.

### 5.z Cross-spec asks

- **commands-and-sync:** register the commands and codes in §5.x.
- **workspace-and-team:** add the permission rows in §5.x to Appendix A. Create one default stock location ("Main store") with each workspace (CAT-OQ-03).
- **`_vocabulary.md` (integrator):** propose these new values:
  - `asset.category`: `laptop` · `desktop` · `monitor` · `accessory`
  - `asset.retire_reason`: `end_of_life` · `sold` · `written_off` · `unrepairable`
  - `evidence.step`: add `catalog` (asset photos)
  - `asset_event.kind` (history list): `created` · `updated` · `state_changed` · `moved` · `condition_recorded` · `photo_added` · `label_generated`
  - `condition source`: `catalog` · `handover` · `return` · `inspection`
  - design-system state map: matching entries for all of the above (DS-013)
- **design-system:** see §5.y.
- **rental-golden-path:** (1) reuse the movement writer that asset-catalog owns for the first movement of a new unit (method `system`; amended 2026-12-10, founder), and for `opening_balance` from import. (2) Call the shared transition function (CAT-018) from `handover.complete`, `return.scanIn` and `inspection.markReady`. (3) Handle `asset_lost` for affected rentals and for a line whose unit is lost while `out` (resolution `written_off` or `found`). (4) Release-reservation flow should be reachable from the `ASSET_HAS_RESERVATIONS` list. (5) `inspection.record` should write condition grade with source `inspection`.
- **evidence-video-ai:** allow `evidence.step = catalog` photos for an asset, capturable with `asset.update` and viewable with `asset.read`, outside the action-scoped `evidence.view` rule.
- **service-and-replacement:** own the `/q/<public_code>` public page; use `asset.state` transitions from CAT-018; consume `asset_lost`.
- **app-shell:** `asset.public_code` is an indexed, synced column (answers the open ask in app-shell §5.z). Business ID, normalized serial, and its reversed form are indexed too. SHL-S13's not-found copy `shl.qr.notFound` is reused by CAT-S07 for the same text.
- **onboarding-and-import:** `import.commit` must call the same domain create function, so serial, business ID and `public_code` rules apply (CAT-007..010). (Wave 7) It passes the `Asset tag` column as `asset_tag` and the `Label code` column with the batch key of the staged import or a claim key as `label_code` (CAT-050, CAT-051).
- **service-and-replacement (Wave 7):** SVC-003's neutral page also covers a pool code not bound to a unit (CAT-031). One text serves all these cases: 'Nothing to show for this label' (SVC-003, MKT-019) (amended 2026-12-01, founder-accepted).
- **sync (CMD §3 / PowerSync rules):** put purchase cost in its own table (`asset_financial`) and sync it only to `asset.cost.read` holders (CAT-037). Needs a leak test.
- **smart-actions (2026-10-30, design):** expose a read selector for the signed-in user's own open actions (assigned or executing) on one asset, by type (DELIVER, COLLECT, RETURN, INSPECT), in the user's synced scope; the unit card (CAT-052) offers nothing it does not return.
- **rental-golden-path (2026-10-30, design):** the unit card opens your flow from a lookup scan; the scan carry (GP-C6, custody review) is owned there. Lookup itself records nothing (CAT-030).
- **app-shell (2026-10-30, design):** in v1 the mobile Assets tab has no list (CAT-053); the Scan control still opens the lookup and ends in the unit card; SHL-S13 QR links land on it.
- **smart-actions:** `selectNextValidActions` for an asset feeds the "Next step" line (CAT-034). This spec renders the first item or the fallback in §6.2.
- **rental-finance, vendors:** supply "rent billed to date" and "repair spend to date" selectors for the Financial section.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. The Assets tab (mobile) and Assets sidebar item (web) are owned by app-shell. This spec fills them (on mobile the list, detail, create/edit and label screens arrive in v1.x, CAT-053). The Scan control in the Home, Assets and Actions headers (SHL-004) opens the `ScanSheet` in lookup mode and ends in CAT-S07, which on mobile in v1 is the unit card (CAT-052).

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| CAT-S01 | Asset list | M (v1.x), W | Assets tab; `/assets` | owner, operations, warehouse, technician (scoped) | Open asset (row) / Add asset | Sidebar, tab, global search, Home counts | CAT-032, CAT-033, CAT-038, CAT-045, CAT-053 |
| CAT-S02 | Asset detail | M (v1.x), W | `/assets/:assetId` | all with `asset.read` | Next step (state-dependent) | S01 row, S07 (web), scan (web), QR (web) | CAT-034..038, CAT-045, CAT-053 |
| CAT-S03 | Create / edit asset | M (v1.x), W | `/assets/new`, `/assets/:assetId/edit` | owner, operations | Save asset | S01 Add, S02 Edit | CAT-007..016, CAT-046, CAT-053 |
| CAT-S04 | Model list | W (M: picker only, from v1.x) | `/assets/models` | owner, operations (edit); warehouse (read) | Add model | S01 tab "Models", S03 model picker | CAT-001, CAT-002, CAT-006 |
| CAT-S05 | Model editor | W | `/assets/models/:modelId`, `/assets/models/new` | owner, operations (edit); warehouse (read) | Save model | S04 | CAT-002..006 |
| CAT-S06 | Label preview and print | W, M (single, v1.x) | `/assets/labels?ids=…`; S02 "Print label" | owner, operations, warehouse | Create PDF | S01 selection, S02, S03 "Save and print" | CAT-026, CAT-027 |
| CAT-S07 | Scan result / not found | M, W | Sheet over any Scan control; `/q/:code` in app | all with `asset.read` | Web: Open asset. Mobile v1: the job primary from the unit card (CAT-052) | Scan control (SHL-004), `ScanField`, SHL-S13 | CAT-028..031, CAT-052 |
| CAT-S08 | Retire / Mark lost / Mark found | M, W | Dialog or sheet over S02 | owner (all three), operations (lost, found) | Confirm action | S02 overflow and next step | CAT-020..024, CAT-044 |

### 6.2 Per-screen spec

#### CAT-S01 Asset list

- **Purpose:** what we own (and where each unit is).
- **Content priority:**
  1. Search field and `ScanField` (web) / header Scan (mobile)
  2. Result count and active filter chips
  3. Rows: business ID, model, stored state with derived chips, custodian, grade, due date if out
  4. Primary "Add asset" (owner, operations; web header, mobile floating button above the tab bar)
- **Filters:** state, derived label, category, model, grade, custodian type, warranty window, "Show retired". All run as SQL (CAT-032, CAT-033).
- **Web:** `DataTable` with columns Business ID · Model · Serial · State · Custody · Grade · Warranty end. Row click or Enter opens S02. Checkbox selection enables "Print labels" (up to 60). Sorting is by column header.
- **Mobile (v1.x, CAT-053):** `RecordList` of `AssetCard` (`row`), virtualised. Pull to refresh is not needed (sync is live); a `StaleLabel` shows if sync is behind.
- **Data:** `selectAssetList(filters, sort, cursor)`. Commands: none.

```
Web S01 (lg+)
┌ Assets ─────────────────────────────────────────── [Print labels] [ + Add asset ] ┐
│ [ Search ID, serial, model          ] [Scan]   Models                              │
│ State ▾  Label ▾  Category ▾  Model ▾  Grade ▾  Custody ▾  Warranty ▾  ☐ Retired    │
│ 128 assets  ·  State: In repair ✕                                                   │
│ ┌──┬───────────┬──────────────────┬────────────────┬──────────────┬───────┬─────┐ │
│ │☐ │ ID        │ Model            │ Serial         │ State        │ Where │ Gr. │ │
│ │☐ │ GL-000123 │ Dell Latitude 5440│ 7XK2M91        │ ● Out        │ Ravi  │ B   │ │
│ │  │           │                  │                │ ⚑ Overdue    │       │     │ │
│ │☐ │ GL-000124 │ Dell Latitude 5440│ 7XK2M92        │ ✓ Available  │ Main  │ A   │ │
│ └──┴───────────┴──────────────────┴────────────────┴──────────────┴───────┴─────┘ │
└─────────────────────────────────────────────────────────────────────────────────────┘

Mobile S01 (v1.x)
┌──────────────────────────────┐
│ Assets                [Scan] │
│ [ Search ID or serial     ]  │
│ [State ▾][Label ▾][More ▾]   │
│ ┌──────────────────────────┐ │
│ │ GL-000123    ● Out       │ │
│ │ Dell Latitude 5440  B    │ │
│ │ With Ravi · ⚑ Overdue    │ │
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ GL-000124  ✓ Available   │ │
│ │ Dell Latitude 5440  A    │ │
│ │ Main store               │ │
│ └──────────────────────────┘ │
│                    [ + Add ] │
└ Home Assets Rentals Actions More ┘
```

#### CAT-S02 Asset detail

- **Purpose:** what we own, who has it, what is next, what changed (PRD §3.4).
- **Content priority** (CAT-034):
  1. `RecordHeader`: business ID, model, stored state `StateBadge`, derived chips, grade, `StaleLabel`
  2. Where it is: custodian type and name (or "Last known" if lost), since, stock location
  3. Next step: one line and the primary action in `PrimaryActionBar`
  4. Financial (only with `asset.cost.read`): purchase cost, warranty status, rent billed to date, repair spend to date (`MoneyAmount`)
  5. Details: serial (mono), category, spec snapshot ("Specs (as recorded)"), required accessories from the model, purchase date, warranty end, last verified grade
  6. Photos (`EvidenceGrid`) with "Add photos"
  7. History (`ActionTimeline`, read-only)
- **Next step** (fallback rules; `selectNextValidActions` from smart-actions replaces them when it returns an item):

| State and label | Next step text | Primary action |
|---|---|---|
| `available` | "Ready to rent" | Web: "Start rental" (opens a draft with this unit). Mobile: none |
| `available` + `reserved` | "Handover due {date}" | "Open rental" |
| `out` | "Due back {date}" | "Open rental" |
| `out` + `awaiting acknowledgement` | "Waiting for the recipient to acknowledge" | "Open rental" |
| `out` + `returning` | "Return in progress" | "Open rental" |
| `out` + `overdue` | "Overdue since {date}" | "Open rental" |
| `inspection` | "Needs inspection before it can be rented" | "Open inspection" (if the user can run it), else none |
| `repair` | "In repair" | "Open repair" (if the user can read it), else none |
| `lost` | "Missing since {date}" | "Mark found" (owner, operations) |
| `retired` | "Retired {date}: {reason}" | none |

- **Overflow actions** (secondary): Edit, Print label, Retire (owner), Mark lost (owner, operations). Retire and Mark lost use `ConfirmDangerous` (CAT-S08). When Retire is unavailable, `DisabledReason` shows why ("Return it first" while `out`; "Release N future reservations first").
- **Web layout:** `DetailLayout` two columns: left details, photos, history; right where-it-is, next step, financial. **Mobile (v1.x, CAT-053):** one column in the order above, with the primary action in the sticky bar. In v1, mobile scans end in the unit card (CAT-S07).
- **Data:** `selectAssetDetail(assetId)`. Commands: `asset.update` (via S03), `asset.retire`, `asset.markLost`, `asset.markFound`, `evidence.capture`.

```
Web S02 (lg+)
┌ Assets › GL-000123 ──────────────────────────────────── [Edit] [⋯] [ Open rental ] ┐
│ GL-000123  Dell Latitude 5440        ● Out   ⚑ Overdue   Grade B: minor wear        │
│ ┌──────────────────────────────────────────┬────────────────────────────────────┐ │
│ │ Details                                  │ Where it is                        │ │
│ │ Serial 7XK2M91  · Laptop                 │ With recipient: Ravi Kumar          │ │
│ │ Specs (as recorded)                      │ Since 12 Oct · acknowledged by link │ │
│ │ i5-1335U · 16 GB · 512 GB SSD · 14"      │ Next step                           │ │
│ │ Required: charger, bag                   │ Overdue since 20 Oct                │ │
│ │ Photos [▣][▣][▣]  Add photos             │ Financial (owner)                   │ │
│ │ History                                  │ Cost ₹62,000 · Warranty to 3 Mar 27 │ │
│ │ 12 Oct  Moved to Ravi (scan)             │ Rent billed ₹9,400                  │ │
│ │ 11 Oct  Condition recorded: B            │                                     │ │
│ └──────────────────────────────────────────┴────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────┘
```

#### CAT-S03 Create / edit asset

- **Purpose:** put one real unit into the fleet, correctly, once.
- **Fields** (single column):
  1. Model (searchable picker; "Add a model" link)
  2. Serial number (mono; inline hint if already used, CAT-046; helper "Spaces and dashes are ignored when checking duplicates")
  2a. Asset tag (optional; your own label text, CAT-051) (Wave 7)
  2b. Pre-printed label (optional, create only): scan the label or type its code, then enter the key from the label kit or the label PDF cover page (CAT-050). One field error for every refusal (Wave 7)
  3. Condition grade (A–D radio, each with its words)
  4. Initial state (Available, In inspection, In repair; default Available; create only)
  5. Stock location (read-only "Main store" while there is one)
  6. Purchase date, purchase cost (only with `asset.cost.read`), warranty end
  7. Specs (prefilled from the model, editable for this unit)
  8. Photos (after save on mobile, so the camera flow starts on the saved unit)
- **Edit mode:** business ID and `public_code` are not shown as inputs; serial and model are shown as read-only text with "ID and serial can't be changed".
- **Actions:** primary "Save asset"; secondary "Save and print label"; "Cancel". Unsaved changes trigger a navigation guard.
- **Data:** `asset.create` / `asset.update`; the model picker uses `selectModelList`.

#### CAT-S04 Model list / CAT-S05 Model editor

- **Purpose:** define "what a Latitude 5440 is" once, so units and handovers stay consistent.
- **S04:** table (web) of Make · Model · Category · Units · Required accessories count · Status (Active, Archived). Filters: category, archived. Primary "Add model". On mobile, models appear only as the picker in S03 and as a read-only detail inside S02.
- **S05 content:**
  1. Category (choosing it sets the attribute fields)
  2. Make, model name
  3. Spec attributes for the category, then "Add another spec" (up to 10)
  4. Required accessories: name and quantity rows, with suggestions (charger, adapter, bag, monitor cable)
  5. Note: "Changes apply to new units and future handovers. Existing units keep their recorded specs."
  6. Archive / Restore (secondary)
- **Data:** `model.create`, `model.update`; units count from SQL.

#### CAT-S06 Label preview and print

- **Purpose:** produce labels that scan.
- **Content:**
  1. Selected units (count, list, remove)
  2. Layout choice: "A4 sheet, 24 labels" or "Single label, 50 × 25 mm"
  3. For the sheet: start position (a 3 × 8 grid to tap, so a part-used sheet can be reused)
  4. Preview of the first page
  5. Primary "Create PDF", then "Print" / "Share" and "Download"
  6. Hint: "Labels carry a QR code and the asset tag (or the asset ID when there is no tag), not the serial number." (Wave 7, CAT-026)
- **Mobile (v1.x, CAT-053):** single unit; "Create PDF" then the OS share or print sheet.

```
Sheet layout (A4, 3 × 8 = 24)            One label (63.5 × 33.9 mm)
┌────┬────┬────┐                         ┌──────────────────────────┐
│ ▒▒ │ ▒▒ │ ▒▒ │ ← used (skipped)        │ ┌──────┐  GL-000123      │
│ ▒▒ │ ▒▒ │ ▒▒ │                         │ │ QR   │  Dell Latitude   │
│ 1  │ 2  │ 3  │ ← start here            │ │ Q,24mm│  5440           │
│ 4  │ 5  │ 6  │                         │ └──────┘  Acme Rentals    │
│ …  │ …  │ …  │                         └──────────────────────────┘
└────┴────┴────┘                         no serial, no customer data
```

#### CAT-S07 Scan result / not found

- **Purpose:** from a physical unit or a label to the record, fast, with a way out when the label is torn.
- **States:** ready · found (web: opens S02, "Opened GL-000123" announced; mobile v1: the unit card) · several matches (list) · not found · camera denied (manual shown first).
- **Mobile unit card (CAT-C1; CAT-052):** in v1 a resolved scan or manual match shows the field unit card, not S02, after a ~150 ms hold, a haptic tick and the tone. Top to bottom: last 4 serial characters in large mono, business ID and model, state stamp with plain words, custodian and due date (CAT-034 order), then one primary from the user's own open jobs on this unit:

| Unit is... | The user has... | Primary |
|---|---|---|
| reserved | a DELIVER assigned or executing | "Hand over this laptop" |
| `out` | a COLLECT or RETURN assigned or executing | "Receive this laptop" |
| in `inspection` | an INSPECT assigned | "Inspect this laptop" |
| anything else, or no such job | none | none; text "Not on your jobs today." and the state line (for example "With Riya Sharma · due 3 Nov") |

- **Rules:** the card is read-only and writes nothing; the primary only navigates to the owning flow, whose commands are checked by `can()` on the server. It never offers another user's job, and it never creates a command of its own. A technician sees only assigned units (CAT-038).
- **Not found:** "We can't find that code in {org}. Check the label or enter the serial." with "Enter serial or ID" (manual) and "Scan again". The text never says whether the code exists elsewhere or is out of the user's scope (CAT-029).
- **Manual:** type a serial, a business ID, or the last 3+ characters of a serial; matches show as compact `AssetCard`s, and tapping one opens the unit card (mobile v1) or S02 (web). No reason is asked in lookup mode (CAT-030).
- **Data:** `selectAssetByScanInput(input)`; mobile v1 `selectUnitCard(input)`. Works offline.
- **Browser without the app:** the browser sees the report page, not this screen (CAT-031).

```
Mobile S07, unit card (v1)
┌──────────────────────────────────┐
│ ✕                              ? │
│ …3192                            │
│ GL-000126 · Latitude 5440        │
│ [■ Reserved] for R-1042          │
│ In the warehouse · Northwind     │
│ On your delivery today           │
│ Delivery · R-1042 · 3 pm         │
├──────────────────────────────────┤
│ [  Hand over this laptop     › ] │
└──────────────────────────────────┘
No job: the primary is replaced by "Not on your jobs today."
```

#### CAT-S08 Retire / Mark lost / Mark found

- **Retire:** `ConfirmDangerous`. Reason select (End of life, Sold, Written off, Unrepairable). Consequence: "It leaves the fleet for good and can't be rented again. Its history stays." Blocked with a list of reservations when `ASSET_HAS_RESERVATIONS` (each row links to the rental; the user must release them there).
- **Mark lost:** `ConfirmDangerous`. Lost note (required when the unit is not at a stock location). Consequence text names the custodian when `out` and says custody stays as last known. Lists future reservations that will need review.
- **Mark found:** simple confirm (not dangerous). It tells the user the resulting state: back to Out with the rental continuing, or In inspection.

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Asset table | TanStack Table (manual mode) + `Table` | none | `DataTable` | SQL sort and filter (CAT-032) |
| Asset rows on mobile | none | FlashList + `Card` | `RecordList`, `AssetCard` (`row`) | Virtualised |
| Pickers and match lists | `Command` + `Popover` | bottom sheet list | `AssetCard` (`compact`) | Used in S03 and S07 |
| Scan | `ScanField` (keyboard-wedge, typing) | `ScanSheet` (vision-camera) | `ScanField` / `ScanSheet` | `purpose=lookup` (§5.y) |
| State, derived label, grade | `Badge` | `Badge` | `StateBadge` | Icon and text (CAT-045) |
| Page header | breadcrumbs + header | stack header | `RecordHeader`, `DetailLayout` | S02 |
| Primary action | `Button` | `Button` | `PrimaryActionBar` | One primary per screen |
| Why an action is unavailable | `Tooltip` + visible text | inline text | `DisabledReason` | "Return it first" |
| Filters | `Popover` multi-select, chips | bottom-sheet filters | none | Chips shown as active filters |
| Forms | `Input`, `Label`, `RadioGroup`, `Select`, `Form` (react-hook-form + zod) | `Input`, `Label`, `RadioGroup`, `Select` | none | zod schemas from `packages/contracts` |
| Money fields | `Input` (numeric) | `Input` | `MoneyAmount` (input variant) | Paise underneath |
| Dates | `Calendar` in `Popover` | native date sheet | `OrgDate`, `DateRangeField` (single date) | Org timezone |
| Photos | grid + dialog | grid + camera | `EvidenceCapture`, `EvidenceGrid` | Step `catalog` |
| History | list | list | `ActionTimeline` | No input |
| Dangerous confirms | `AlertDialog` | `AlertDialog` | `ConfirmDangerous` | S08 |
| Label sheet picker | grid of toggle buttons | grid | none | 3 × 8 start cell |
| Empty, error, loading, stale, offline | skeletons, banners | same | `EmptyState`, `ErrorState`, `LoadingSkeleton`, `StaleLabel`, `OfflineBanner` | |
| Model editor rows | `Input` rows with add/remove | same | none | Accessories and extra specs |

Screen coverage: CAT-S01 ✓ CAT-S02 ✓ CAT-S03 ✓ CAT-S04 ✓ CAT-S05 ✓ CAT-S06 ✓ CAT-S07 ✓ CAT-S08 ✓ (all use the rows above).

### 6.4 States matrix

`n/a` = not applicable. Copy keys are in §6.5. All commands here are online-only, so **Queued** is `n/a` everywhere except photo capture on CAT-S02 (queued photo shows `StatusChip` "Saved on this phone", `cmd.status.queued`, CMD-C1; photo capture on mobile arrives with CAT-S02 in v1.x, CAT-053). The mobile columns of CAT-S01, S02, S03 and S06 apply from v1.x.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| CAT-S01 | table or card skeleton | `cat.list.emptyTitle` + Add / import | `common.empty.filtered.*` | rows | `StaleLabel` | works from replica; Add disabled `common.offline.needsConnection` | n/a | n/a | n/a | n/a | n/a | Add and checkbox hidden for warehouse, technician; technician list scoped | Print labels disabled with 0 selected | `ErrorState` |
| CAT-S02 | skeleton | n/a | n/a | detail | `StaleLabel` | works from replica; edit and lifecycle disabled `common.offline.needsConnection`; photos still capturable | "Saving…" | photo: "Saved on this phone" | toast `cat.form.updated` | `STALE_STATE` → `cmd.error.staleState` | newer version → reload prompt | Financial hidden without `asset.cost.read`; overflow hidden per role; out-of-scope → `common.notAvailable` | Retire `cat.retire.outReason` / `cat.retire.blocked`; no primary where none (§6.2) | `ErrorState` |
| CAT-S03 | picker skeleton | form with defaults | n/a | form | n/a | Save disabled `common.offline.needsConnection` | "Saving…" | n/a | toast `cat.form.created` / `cat.form.updated` | `SERIAL_DUPLICATE` → `cat.error.serialDuplicate`; `VALIDATION_FAILED` per field; `STALE_STATE` → `cmd.error.staleState`; `NOT_FOUND` → `common.notAvailable` | `cat.form.serialHint` while typing | cost field hidden without `asset.cost.read`; screen hidden for warehouse, technician | Save until required fields valid | `cat.error.generic` |
| CAT-S04 | skeleton | `cat.model.emptyTitle` | `common.empty.filtered.*` | table | `StaleLabel` | read from replica; Add disabled | n/a | n/a | n/a | n/a | n/a | Add and edit hidden for warehouse; screen hidden for technician | Archive disabled while editing | `ErrorState` |
| CAT-S05 | skeleton | blank form | n/a | form | `StaleLabel` | read-only | "Saving…" | n/a | toast `cat.model.saved` | `MODEL_DUPLICATE` → `cat.error.modelDuplicate`; `VALIDATION_FAILED`; `STALE_STATE` | n/a | read-only for warehouse; hidden for technician | Save until valid | `ErrorState` |
| CAT-S06 | "Creating PDF…" | n/a (needs ≥1 unit) | n/a | selection + preview | n/a | Create PDF disabled `common.offline.needsConnection` | "Creating PDF…" | n/a | `cat.label.ready` | `VALIDATION_FAILED` → `cat.label.limit`; `RATE_LIMITED` → `cmd.error.rateLimited`; `NOT_FOUND` | n/a | hidden for technician | Create until ≥1 unit | `ErrorState` |
| CAT-S07 | "Looking up…" | n/a | `cat.scan.noResults` | found → S02 (web) or unit card (mobile v1); list of matches | n/a | works from replica | n/a | n/a | n/a | not found → `cat.scan.notFound` | n/a | out-of-scope → `cat.scan.notFound` (same) | camera denied → manual shown first; unit card without a job: no primary, `cat.unit.noJob` | `cat.error.generic` |
| CAT-S08 | n/a | n/a | n/a | dialog | n/a | confirm disabled `common.offline.needsConnection` | "Saving…" | n/a | toast `cat.lifecycle.retired` / `.lost` / `.found` | `ASSET_HAS_RESERVATIONS` → `cat.error.hasReservations` + list; `INVALID_TRANSITION` → `cmd.error.invalidTransition`; `STALE_STATE` | n/a | Retire hidden for operations; actions hidden for warehouse, technician | Confirm until note valid (lost) | `cat.error.generic` |

### 6.5 Copy

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `cat.list.title` | Assets | S01 heading | 15 | none |
| `cat.list.search` | Search ID, serial or model | Search placeholder | 40 | none |
| `cat.list.add` | Add asset | Primary | 15 | none |
| `cat.list.printLabels` | Print labels | Bulk action | 20 | none |
| `cat.list.count` | {count, plural, one {# asset} other {# assets}} | Result count | 20 | `count` plural |
| `cat.list.showRetired` | Show retired | Filter toggle | 20 | none |
| `cat.list.emptyTitle` | No assets yet | First run | 24 | none |
| `cat.list.emptyBody` | Add your first laptop, or import a CSV from setup. | First run helper | 70 | none |
| `cat.filter.warranty30` | Warranty ends within 30 days | Filter option | 36 | none |
| `cat.filter.warranty60` | Warranty ends within 60 days | Filter option | 36 | none |
| `cat.filter.warranty90` | Warranty ends within 90 days | Filter option | 36 | none |
| `cat.detail.where` | Where it is | Section | 20 | none |
| `cat.detail.since` | Since {date} | Custody time | 24 | `date` |
| `cat.detail.lastKnown` | Last known: {where} | Shown while lost | 40 | `where` |
| `cat.detail.withCustomer` | With a customer | When recipient name is hidden | 24 | none |
| `cat.detail.nextStep` | Next step | Section | 15 | none |
| `cat.detail.financial` | Financial | Section, owner only | 15 | none |
| `cat.detail.details` | Details | Section | 15 | none |
| `cat.detail.specs` | Specs (as recorded) | Unit's own snapshot | 25 | none |
| `cat.detail.specsDiffer` | The model has changed since this unit was added. | Flag | 60 | none |
| `cat.detail.requiredAccessories` | Required accessories | From the model | 25 | none |
| `cat.detail.lastVerified` | Last verified: grade {grade}, {date} | Condition | 45 | `grade`, `date` |
| `cat.detail.warranty` | Warranty ends {date} | | 30 | `date` |
| `cat.detail.warrantyEnded` | Warranty ended {date} | | 30 | `date` |
| `cat.detail.photos` | Photos | Section | 12 | none |
| `cat.detail.history` | History | Section | 12 | none |
| `cat.next.ready` | Ready to rent | Next step | 25 | none |
| `cat.next.startRental` | Start rental | Primary, web | 20 | none |
| `cat.next.reserved` | Handover due {date} | Next step | 30 | `date` |
| `cat.next.dueBack` | Due back {date} | Next step | 25 | `date` |
| `cat.next.awaitingAck` | Waiting for the recipient to acknowledge | Next step | 50 | none |
| `cat.next.returning` | Return in progress | Next step | 25 | none |
| `cat.next.overdue` | Overdue since {date} | Next step | 30 | `date` |
| `cat.next.inspect` | Needs inspection before it can be rented | Next step | 50 | none |
| `cat.next.repair` | In repair | Next step | 15 | none |
| `cat.next.lost` | Missing since {date} | Next step | 30 | `date` |
| `cat.next.retired` | Retired {date}: {reason} | Next step | 45 | `date`, `reason` |
| `cat.next.openRental` | Open rental | Primary | 20 | none |
| `cat.next.openInspection` | Open inspection | Primary | 20 | none |
| `cat.next.openRepair` | Open repair | Primary | 20 | none |
| `cat.form.createTitle` | Add asset | S03 | 15 | none |
| `cat.form.editTitle` | Edit asset | S03 | 15 | none |
| `cat.form.model` | Model | Field | 15 | none |
| `cat.form.serial` | Serial number | Field | 20 | none |
| `cat.form.serialHelp` | Spaces and dashes are ignored when checking for duplicates. | Helper | 70 | none |
| `cat.form.serialHint` | {assetId} already has this serial. | Inline hint (CAT-046) | 45 | `assetId` |
| `cat.form.grade` | Condition | Field | 15 | none |
| `cat.form.initialState` | Starting state | Field | 20 | none |
| `cat.form.location` | Stock location | Field | 20 | none |
| `cat.form.purchaseDate` | Purchase date | Field | 20 | none |
| `cat.form.cost` | Purchase cost | Field | 20 | none |
| `cat.form.warrantyEnd` | Warranty ends | Field | 20 | none |
| `cat.form.assetTag` | Asset tag (optional) | Field (CAT-051) | 25 | none |
| `cat.form.labelCode` | Pre-printed label code | Field (CAT-050) | 30 | none |
| `cat.form.labelKey` | Label key | Field; the batch or claim key (CAT-050) | 15 | none |
| `cat.field.labelCodeInvalid` | This label can't be used here. Check the code and the key. | One error for every refusal (CAT-050) | 70 | none |
| `cat.field.tagDuplicate` | {assetId} already has this tag. | Field error (CAT-051) | 40 | `assetId` |
| `cat.form.immutable` | ID and serial can't be changed. | Edit mode helper | 40 | none |
| `cat.form.save` | Save asset | Primary | 15 | none |
| `cat.form.saveAndLabel` | Save and print label | Secondary | 25 | none |
| `cat.form.created` | Added {assetId} | Toast | 25 | `assetId` |
| `cat.form.updated` | Asset saved | Toast | 15 | none |
| `cat.error.serialDuplicate` | {assetId} already has serial {serial}. | `SERIAL_DUPLICATE` | 60 | `assetId`, `serial` |
| `cat.error.modelDuplicate` | {model} already exists in this category. | `MODEL_DUPLICATE` | 60 | `model` |
| `cat.error.hasReservations` | {assetId} has {count, plural, one {# future reservation} other {# future reservations}}. Release them first. | `ASSET_HAS_RESERVATIONS` | 90 | `assetId`, `count` plural |
| `cat.error.generic` | Something went wrong. Try again. | Fallback | 40 | none |
| `cat.model.title` | Models | S04 | 12 | none |
| `cat.model.add` | Add model | Primary | 15 | none |
| `cat.model.emptyTitle` | No models yet | First run | 20 | none |
| `cat.model.make` | Make | Field | 10 | none |
| `cat.model.name` | Model name | Field | 15 | none |
| `cat.model.category` | Category | Field | 12 | none |
| `cat.model.addSpec` | Add another spec | Link | 20 | none |
| `cat.model.accessories` | Required accessories | Section | 25 | none |
| `cat.model.accessoriesHelp` | Checked at handover and return. | Helper | 40 | none |
| `cat.model.addAccessory` | Add accessory | Link | 20 | none |
| `cat.model.changeNote` | Changes apply to new units and future handovers. Existing units keep their recorded specs. | CAT-005 | 100 | none |
| `cat.model.unitCount` | {count, plural, one {# unit} other {# units}} | Table | 15 | `count` plural |
| `cat.model.archive` | Archive model | Secondary | 20 | none |
| `cat.model.restore` | Restore model | Secondary | 20 | none |
| `cat.model.saved` | Model saved | Toast | 15 | none |
| `cat.label.title` | Print labels | S06 | 15 | none |
| `cat.label.layoutSheet` | A4 sheet, 24 labels | Option | 25 | none |
| `cat.label.layoutSingle` | Single label, 50 × 25 mm | Option | 30 | none |
| `cat.label.startAt` | Start at label | Sheet grid caption | 20 | none |
| `cat.label.create` | Create PDF | Primary | 15 | none |
| `cat.label.print` | Print | Secondary | 10 | none |
| `cat.label.ready` | PDF ready. The link works for 15 minutes. | Toast | 50 | none |
| `cat.label.limit` | You can print up to {max} labels at a time. | Validation | 50 | `max` |
| `cat.label.hint` | Labels carry a QR code and the asset tag or ID, not the serial number. | Helper (amended 2026-10-29, Wave 7: CAT-026) | 70 | none |
| `cat.scan.title` | Scan an asset | S07 | 20 | none |
| `cat.scan.found` | Opened {assetId} | Announced | 25 | `assetId` |
| `cat.scan.notFound` | We can't find that code in {orgName}. Check the label or enter the serial. | Same text as `shl.qr.notFound`; no cross-org or scope hint | 90 | `orgName` |
| `cat.scan.enterManually` | Enter serial or ID | Manual alternative | 25 | none |
| `cat.scan.manualHelp` | Type a serial, an asset ID, or the last 3 or more characters. | Helper | 70 | none |
| `cat.scan.noResults` | No asset matches {query}. | Manual empty | 40 | `query` |
| `cat.scan.matches` | {count, plural, one {# possible match} other {# possible matches}} | List heading | 30 | `count` plural |
| `cat.scan.again` | Scan again | Secondary | 15 | none |
| `cat.unit.handOver` | Hand over this laptop | Unit card primary (CAT-052) | 28 | none |
| `cat.unit.receive` | Receive this laptop | Unit card primary | 28 | none |
| `cat.unit.inspect` | Inspect this laptop | Unit card primary | 28 | none |
| `cat.unit.noJob` | Not on your jobs today. | Unit card, no primary | 30 | none |
| `cat.unit.yourJob` | On your {kind, select, deliver {delivery} collect {collection} return {return} inspect {inspection} other {job}} today | Unit card job line heading | 40 | `kind` select |
| `cat.unit.dueLine` | {custody} · due {date} | State line (custody text is CAT-035) | 45 | `custody`, `date` |
| `cat.retire.action` | Retire asset | Overflow and confirm | 20 | none |
| `cat.retire.reason` | Reason | Field | 12 | none |
| `cat.retire.reasonEndOfLife` | End of life | Option | 20 | none |
| `cat.retire.reasonSold` | Sold | Option | 12 | none |
| `cat.retire.reasonWrittenOff` | Written off | Option | 20 | none |
| `cat.retire.reasonUnrepairable` | Unrepairable | Option | 20 | none |
| `cat.retire.confirm` | Retire {assetId}? It leaves the fleet for good and can't be rented again. Its history stays. | `ConfirmDangerous` | 110 | `assetId` |
| `cat.retire.outReason` | Return it first. {assetId} is with {who}. | `DisabledReason` | 60 | `assetId`, `who` |
| `cat.lost.action` | Mark lost | Overflow and confirm | 15 | none |
| `cat.lost.note` | What happened? | Field label | 20 | none |
| `cat.lost.noteHelp` | Required. Say when and where you last saw it. | Helper | 60 | none |
| `cat.lost.confirmOut` | Mark {assetId} lost? It is with {who}, and we'll keep that as its last known custody. It stops being rentable, and rentals that include it will need review. | `ConfirmDangerous`, unit is out | 170 | `assetId`, `who` |
| `cat.lost.confirmStock` | Mark {assetId} lost? It stops being rentable until it is found. | `ConfirmDangerous`, unit at stock | 80 | `assetId` |
| `cat.lost.affected` | {count, plural, one {# future reservation needs review} other {# future reservations need review}} | List heading in confirm | 50 | `count` plural |
| `cat.found.action` | Mark found | Primary and confirm | 15 | none |
| `cat.found.toInspection` | Mark {assetId} found? It goes to inspection before it can be rented. | Confirm | 80 | `assetId` |
| `cat.found.toOut` | Mark {assetId} found? It returns to Out with {who}, and the rental continues. | Confirm | 90 | `assetId`, `who` |
| `cat.lifecycle.retired` | {assetId} retired | Toast | 25 | `assetId` |
| `cat.lifecycle.lost` | {assetId} marked lost | Toast | 30 | `assetId` |
| `cat.lifecycle.found` | {assetId} marked found | Toast | 30 | `assetId` |
| `cat.history.created` | Added to the fleet | Event | 25 | none |
| `cat.history.updated` | Details updated | Event | 20 | none |
| `cat.history.stateChanged` | Changed from {from} to {to} | Event | 40 | `from`, `to` |
| `cat.history.moved` | Moved to {to} | Event | 30 | `to` |
| `cat.history.condition` | Condition recorded: grade {grade} | Event | 35 | `grade` |
| `cat.history.photo` | Photo added | Event | 15 | none |
| `cat.history.label` | Label printed | Event | 15 | none |
| `cat.photos.add` | Add photos | Action | 15 | none |
| `cat.photos.limit` | Up to 8 photos per asset. | Helper | 30 | none |

Rules from the template apply: sentence case, verified facts only, no string concatenation, 40% expansion room for Indian languages (H-24). State, derived-label and grade names come from the design-system map (`common.state.asset.*`, `common.state.assetDerived.*`, `common.state.grade.*`).

### 6.6 Accessibility checklist

| Check | CAT-S01 | CAT-S02 | CAT-S03 | CAT-S04 | CAT-S05 | CAT-S06 | CAT-S07 | CAT-S08 |
|---|---|---|---|---|---|---|---|---|
| Focus order defined | ✓ (search → filters → table) | ✓ (header → where → next step → sections) | ✓ (first field) | ✓ | ✓ | ✓ | ✓ (manual button first for screen readers) | ✓ (Cancel first) |
| Keyboard path (web) | ✓ (arrow keys, Enter opens, Space selects) | ✓ | ✓ | ✓ | ✓ (add/remove rows) | ✓ (start cell grid by arrows) | ✓ (scanner wedge or typing) | ✓ (Esc closes) |
| Accessible names / labels | ✓ (row name = ID + model + state) | ✓ | ✓ | ✓ | ✓ | ✓ (cell "Row 3, column 2, free") | ✓ | ✓ |
| Polite live region for status and errors | ✓ (result count) | ✓ | ✓ (duplicate hint, errors) | ✓ | ✓ | ✓ ("PDF ready") | ✓ ("Opened GL-000123" / not found) | ✓ |
| Targets ≥ 48dp mobile / ≥ 24px web, 44px primary | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tokens only; contrast | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Never colour alone (state, derived, grade have icon + text) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (used cells show text "Used") | ✓ | ✓ |
| Reduced motion | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (no scan animation) | ✓ |
| 200% text without clipping | ✓ (table scrolls) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Errors associated with fields | n/a | n/a | ✓ | n/a | ✓ | ✓ | n/a | ✓ (note field) |
| Scan has a manual alternative | ✓ | n/a | n/a | n/a | n/a | n/a | ✓ (always) | n/a |
| Signature alternative | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

The unit card (CAT-S07 on mobile) follows the S07 column: the state stamp has icon and text, the serial tail and business ID are read in full by the screen reader, the primary is at least 48dp and first in focus order after the heading, and "Not on your jobs today." is announced as text.

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| CAT-S01 | All columns | Hides Serial | Hides Serial and Warranty | Card list (`AssetCard`) | n/a | One-column cards; filters in a sheet | Same, two-line cards |
| CAT-S02 | Two columns | Two columns | One column | One column | n/a | One column, sticky primary | One column, sticky primary |
| CAT-S03 | Form 640px max | same | same | Full width | n/a | One column, keyboard-aware | One column |
| CAT-S04 | Full table | Hides Units count | Stacked rows | Card list | n/a | n/a (picker only) | n/a (picker only) |
| CAT-S05 | Form 720px max | same | same | Full width | n/a | n/a (read-only detail in S02) | n/a (read-only detail in S02) |
| CAT-S06 | Preview right, options left | same | Preview below | Full width | n/a | Single-label share sheet | Single-label share sheet |
| CAT-S07 | Dialog 480px over page | same | same | Full-screen sheet | n/a | Full-screen `ScanSheet`, then the full-screen unit card with a sticky primary | Sheet at 60% height, then the unit card with a sticky primary |
| CAT-S08 | Dialog 480px | same | same | Full-screen sheet | n/a | Bottom sheet | Bottom sheet |

*Amended 2026-10-30, design; founder-accepted:* the Mobile columns for CAT-S01, S02, S03 and S06 apply from v1.x (CAT-053).

### 6.8 Offline and permission variants

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| CAT-S01 | Yes (replica) | Add asset | full | full | read-only | read-only (scoped) |
| CAT-S02 | Yes (read); photos queue | Edit, Retire, Mark lost, Mark found, Print label | full | full (no Retire, no cost) | read-only (Print label allowed) | read-only (scoped, no cost) |
| CAT-S03 | No | Save asset | full | full (no cost field) | hidden | hidden |
| CAT-S04 | Yes (read) | Add model | full | full | read-only | hidden |
| CAT-S05 | Yes (read) | Save model, Archive | full | full | read-only | hidden |
| CAT-S06 | No | Create PDF | full | full | full | hidden |
| CAT-S07 | Yes (local lookup; the unit card reads the replica) | none | full | full | full | full (scoped; out of scope shows not found) |
| CAT-S08 | No | Confirm | full | full (no Retire) | hidden | hidden |

*Amended 2026-10-30, design; founder-accepted:* the rows for CAT-S01, S02, S03 and S06 describe the web app in v1 and the mobile app from v1.x (CAT-053). CAT-S08 on mobile is reached from CAT-S02, so it follows it.

### 6.9 Instrumentation

`asset_created` (category, initial state), `asset_label_generated` (count, layout), `asset_scan_lookup` (result: found, not_found, manual_found), `asset_retired` (reason), `asset_marked_lost` (was_out), `asset_marked_found`, `serial_duplicate_rejected`. These support activation (first asset, first label scanned; PRD §8.1). No serials, names or codes in events.

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| CTT-001 | integration | **Given** the four categories **when** a model is created with each, and with `camera` **then** the first four succeed and the fifth is `VALIDATION_FAILED`; no command exists to add, rename or delete a category. | CAT-001 |
| CTT-002 | integration | **Given** a model "Dell Latitude 5440" (laptop) **when** another is created as "dell  latitude 5440 " in the same category **then** `MODEL_DUPLICATE` names the first. The same name in another category, or in another organization, succeeds. | CAT-002, CAT-040 |
| CTT-003 | unit | **Given** the attribute table **when** `ram_gb = "sixteen"`, `screen_inch = 40`, 11 extra specs, or an extra label over 30 characters are validated **then** each fails; valid values pass. | CAT-003 |
| CTT-004 | integration | **Given** a model **when** 12 required accessories (quantity 1–9) are saved **then** they save; a 13th, a quantity 0 or a 41-character name fails. The handover flow reads this list. | CAT-004 |
| CTT-005 | integration | **Given** a unit created from model M (16 GB) and a handover started **when** M changes to 32 GB with a new required accessory **then** the unit's snapshot still says 16 GB, the started handover's list is unchanged, a unit created afterwards says 32 GB, and the old unit shows the "model has changed" flag. | CAT-005, CAT-013 |
| CTT-006 | integration | **Given** a model with 3 units **when** it is archived **then** it cannot be chosen for a new unit (`VALIDATION_FAILED`), the 3 units are unchanged, and no delete command exists. | CAT-006 |
| CTT-007 | integration | **Given** a valid unit payload **when** `asset.create` runs **then** one unit exists with a `GL-` ID, a `public_code`, a spec snapshot, grade, stock location and cost in the finance table, in one transaction. A create on an archived model fails. | CAT-007, CAT-008 |
| CTT-008 | integration | **Given** 20 concurrent creates **when** they complete **then** 20 distinct business IDs exist, with a consecutive sequence and no reuse, and no `edit` of an ID is possible. | CAT-008 |
| CTT-009 | unit | **Given** inputs `"ab-12 34"`, `" AB1234 "`, `"ａｂ１２３４"` (full width), `"AB–1234"` (en dash), `"AB"` **when** normalized **then** the first four equal `AB1234` and the last fails the 3-character rule. | CAT-009 |
| CTT-010 | integration | **Given** unit with serial `7XK-2M91` **when** `asset.create` is sent with `7xk 2m91`, `7XK2M91` or ` 7xk2m91 ` **then** each returns `SERIAL_DUPLICATE` naming the existing business ID. **Given** that unit is `retired` **then** the same serial succeeds. **Given** it is `lost` **then** it still conflicts. **Given** another org with the same serial **then** it succeeds. | CAT-009, CAT-040 |
| CTT-011 | unit | **Given** 10,000 generated codes **when** checked **then** each is 10 characters of the allowed alphabet, none repeats, none contains the serial or business ID, and the generator uses a CSPRNG source. Integration: no command can change `public_code`. **Amended 2026-10-29, Wave 7:** pool codes come from the same generator, and inserting a pool code equal to an existing unit code (or the reverse) fails the shared uniqueness constraint; a bound code cannot be unbound or rebound by any command or SQL path. | CAT-010 |
| CTT-012 | integration | **Given** `asset.create` with initial state `available`, `inspection` or `repair` **then** each succeeds with one `system` movement to the stock location and a matching custody projection. Initial state `out`, `lost` or `retired` fails. This spec's code has no write to the projection. | CAT-011 |
| CTT-013 | integration | **Given** a unit **when** `asset.update` changes grade, cost, warranty and a spec value **then** they save and `row_version` increments. A payload with `business_id`, `public_code`, `serial`, `model_id`, `state` or `custody` is `VALIDATION_FAILED`. A stale `row_version` returns `STALE_STATE`. **Amended 2026-10-29, Wave 7:** `asset_tag` saves through `asset.update`; a payload naming `label_code` on update is `VALIDATION_FAILED`. | CAT-012, CAT-051 |
| CTT-014 | integration | **Given** a unit with a snapshot copied from its model **when** a user edits the unit's RAM **then** only that unit changes and an audit event holds before and after. | CAT-013, CAT-041 |
| CTT-015 | integration | **Given** a unit **when** grade B is set by `asset.update` and later grade C by `inspection.record` **then** "last verified" shows C with source `inspection` and its time; the unit's state is unchanged. Grade D on an `available` unit does not change its state. | CAT-014 |
| CTT-016 | unit | **Given** a purchase date tomorrow, a warranty end before purchase, a warranty 11 years after purchase, and a negative cost **when** validated **then** each fails per field; valid values pass; cost is stored as integer paise. | CAT-015 |
| CTT-017 | e2e-mobile | **Given** a saved unit and no signal **when** three photos are captured **then** each shows "Saved on this phone", syncs when online, and the first is the card image. A 9th photo is rejected. A technician (no `asset.update`) cannot add photos. (Mobile from v1.x, CAT-053; wording per CMD-C1.) | CAT-016, CAT-042 |
| CTT-018 | integration | **Given** the database **when** a row with state `reserved`, `returning` or `overdue` is inserted **then** the check constraint fails. | CAT-017, CAT-019 |
| CTT-019 | unit | **Given** all 36 state pairs **when** each is run through the transition function **then** exactly the pairs in the §4.3 table pass; all others raise `INVALID_TRANSITION`. Integration: a rejected command leaves the row unchanged. | CAT-018 |
| CTT-020 | integration | **Given** assets with a future `held` reservation, a COLLECT in `executing`, an end date before today in the org timezone, and a handover awaiting acknowledgement **when** read **then** they show `reserved`, `returning`, `overdue` and `awaiting acknowledgement`; no column stores them. | CAT-019 |
| CTT-021 | integration | **Given** an `available` unit with history **when** an owner retires it as `sold` **then** state is `retired`, history is intact, any further transition is `INVALID_TRANSITION`, and its serial can be used by a new unit. A `lost` unit can be retired as `written_off`. | CAT-020 |
| CTT-022 | integration | **Given** a unit with two future `held` reservations **when** it is retired **then** `ASSET_HAS_RESERVATIONS` returns both (rental number and window) to an owner and nothing changes. After both are released it succeeds. A unit that is `out` returns `INVALID_TRANSITION`. | CAT-020, CAT-021 |
| CTT-023 | integration | **Given** a unit `out` with a recipient **when** `asset.markLost` is sent with a 5-character note **then** `VALIDATION_FAILED`; with a 40-character note it succeeds, state is `lost`, the custody projection still names the recipient, and no movement row was added. **Given** a unit at stock **then** the note is optional. | CAT-022 |
| CTT-024 | integration | **Given** a unit with a future `held` reservation **when** it is marked lost **then** it succeeds, the confirm payload lists the reservation, and an `asset_lost` event is published. | CAT-023 |
| CTT-025 | integration | **Given** a unit lost while `out` and another lost from `available` **when** each is marked found **then** the first returns to `out` and the second goes to `inspection`; custody is unchanged for both. A unit that is not lost returns `INVALID_TRANSITION`. | CAT-024 |
| CTT-026 | integration | **Given** a unit that develops a fault **when** service moves it `available → repair`, and a returned unit is `inspection` **then** both are excluded from availability immediately (as GPT-005) and `retired`/`lost` too. §5.2 #5: a fault found while `out` leaves the unit `out`, and after `return.scanIn` it is `inspection` and not rentable. | CAT-025, CAT-018 |
| CTT-027 | unit | **Given** a unit **when** the QR payload and label model are built **then** the QR text equals `https://<domain>/q/<public_code>` only, with level Q and a quiet zone of at least 4 modules; the label model has business ID, org name and model name, and no serial, org ID or customer field. **Amended 2026-10-29, Wave 7:** a unit with `asset_tag` "AC-0007" shows the tag and not the business ID; a unit with no tag shows the business ID; neither shows the serial. | CAT-026 |
| CTT-028 | integration | **Given** 61 units **when** `label.generate` is called **then** `VALIDATION_FAILED`. **Given** 5 units, layout sheet, start position 5 **then** the PDF has four blank cells first, module size ≥ 0.5 mm, the link expires after 15 minutes, one `label_generated` event exists per unit, and the PDF text layer contains no serial. | CAT-027, CAT-041 |
| CTT-029 | integration | **Given** a replica of 5,000 units **when** these inputs are resolved: `https://<domain>/q/7K3M9QX2PD`, the lowercase code, `gl-000123`, `GL000123`, serial `7xk 2m91` **then** each opens the right unit offline, and p95 time is under 300 ms. **Amended 2026-10-29, Wave 7:** the tag `ac-0007` also resolves to its unit offline. | CAT-028 |
| CTT-030 | integration | **Given** a code from another organization, a code that never existed, and the code of an asset outside a technician's scope **when** each is resolved **then** the three results and messages are identical (`cat.scan.notFound` with the user's org name) and contain no other field. **Amended 2026-10-29, Wave 7:** a pool code not bound to a unit gives the identical result. | CAT-029, CAT-038, CAT-040 |
| CTT-031 | e2e-mobile | **Given** camera permission denied and no signal **when** the user types the last 4 characters of a serial **then** matches show, tapping one opens the unit (on mobile in v1 the unit card, CAT-052), and no reason is asked. §5.2 #3: a wrong-serial scan in a handover is resolved by finding the right unit this way. | CAT-030 |
| CTT-032 | e2e-web | **Given** a signed-out browser without the app **when** `/q/<public_code>` opens **then** the request is routed to the public report page, and the response contains no asset, serial or organization field from this spec. **Amended 2026-10-29, Wave 7:** an unclaimed pool code, a claimed but unbound pool code and an unknown code return the same body, status and timing class. **Amended 2026-12-01, founder-accepted:** the body reads 'Nothing to show for this label' and 'Check the label or ask the person who gave you the device.' | CAT-031, CAT-010 |
| CTT-033 | integration | **Given** 5,000 units **when** the list is queried with state, category and model filters, a sort and a cursor **then** the query plan uses indexes, the first page returns under 100 ms at p95, and a code scan finds no JavaScript filter or sort over the row set (lint rule). | CAT-032 |
| CTT-034 | integration | **Given** a seeded fleet **when** each filter (state, derived label, category, model, grade, custodian, warranty 30/60/90) and each search form (ID prefix, serial prefix, serial suffix of 3 characters, model words) runs **then** results equal the expected set; `retired` is hidden until "Show retired" is on; each sort orders correctly. | CAT-033 |
| CTT-035 | e2e-web | **Given** an owner and an `out` + `overdue` unit **when** S02 opens **then** sections appear in the order state, where it is, next step, financial, history, and the primary action is "Open rental". For `available` on mobile (from v1.x) there is no primary action. | CAT-034 |
| CTT-036 | integration | **Given** a unit with custody `recipient` **when** read by an owner and by a warehouse user without customer scope **then** the first sees the recipient's name and the second sees "With a customer". **Given** the unit is `lost` **then** the label reads "Last known". | CAT-035 |
| CTT-037 | integration | **Given** a unit with a create, an update, two movements and a label print **when** history is read **then** the typed events appear newest first, and no API or component accepts a new entry. | CAT-036, CAT-044 |
| CTT-038 | integration | **Given** purchase cost on a unit **when** sync streams are computed for owner, operations, warehouse and technician **then** the cost row reaches only the owner's replica; the S02 Financial section is absent from the other three. This is a sync leak test. | CAT-037 |
| CTT-039 | integration | **Given** a technician with one assigned asset **when** the replica is queried, the list is opened, and a direct URL to another asset is opened **then** only the one asset is present, the direct URL shows not found (not forbidden), and every command in §5 on another asset returns `FORBIDDEN`. | CAT-038, CAT-039 |
| CTT-040 | integration | **Given** operations, warehouse and technician users **when** each sends every command in §5 that needs a permission they lack **then** each gets `FORBIDDEN` and an audit entry. | CAT-039, CAT-041 |
| CTT-041 | integration | **Given** orgs A and B **when** a user of A requests B's model, unit or label-request IDs **then** `404 NOT_FOUND` with no B data; with `org_id` filters removed, RLS still returns no B rows. | CAT-040 |
| CTT-042 | integration | **Given** each command in §5 **when** it succeeds, fails and is denied **then** an append-only audit event exists with actor, time, before and after, and `UPDATE`/`DELETE` on the audit table fails. | CAT-041 |
| CTT-043 | e2e-mobile | **Given** the device is offline **when** S07 (unit card) is opened on mobile in v1, and S01, S02, S03, S06 and S08 on mobile from v1.x (CAT-053), and on web **then** reading, searching, scanning and photo capture work, every command in this spec's §5 shows "Needs connection", and nothing is queued. | CAT-042 |
| CTT-044 | integration | **Given** the database schema and the asset DTOs **when** linted **then** no latitude, longitude, device ID or trail column or field exists on any asset table. | CAT-043 |
| CTT-045 | e2e-web | **Given** an owner **when** Retire, Mark lost (unit out) and Mark lost (unit at stock) are started **then** `ConfirmDangerous` shows the matching §6.5 text, focus starts on Cancel, the confirm button is labelled with the action, and for a unit out the confirm stays disabled until a 10-character note is typed. No other free-text field exists on the page. | CAT-044 |
| CTT-046 | a11y | **Given** S01, S02 and S07 on web and mobile **when** state, derived labels and grade are rendered **then** each has an icon and text, passes contrast in light and dark, and is announced as text by a screen reader. | CAT-045 |
| CTT-047 | e2e-web | **Given** a local replica that has a unit with serial X **when** a user types `x` with spaces on S03 **then** the hint shows the existing business ID. **Given** a stale replica where the unit is missing **then** submit returns `SERIAL_DUPLICATE` from the server. | CAT-046, CAT-009 |
| CTT-048 | a11y | **Given** every CAT screen **when** axe runs, the page is keyboard-only, and text is scaled to 200% **then** there are no violations and no clipped text; the scan sheet's manual button is first in screen-reader focus order. | CAT-030, CAT-044, CAT-045 |
| CTT-049 | e2e-web | **Given** each role **when** it opens Assets, Models, the create form and Print labels **then** the §6.8 table holds exactly (for example operations has no Retire and no cost; warehouse can print but not edit; technician has no Models or Print labels). | CAT-038, CAT-039, CAT-037 |
| CTT-050 | visual | **Given** S01–S08 **when** rendered at xl, lg, md, below md, compact and regular **then** layouts match §6.7 (the compact and regular layouts of S01, S02, S03 and S06 from v1.x; S07 shows the unit card on mobile). | verified by design review (CAT-032, CAT-034) |
| CTT-051 | integration | **Given** a unit in `repair` at the stock location **when** `vendor.handoff` runs **then** the state stays `repair`, custody becomes `vendor` with a movement, and the display reads "With vendor: {name}". **When** `vendor.receiveBack` runs **then** custody returns to the stock location and the state becomes `inspection`. **When** any command tries to set `out` on a vendor-held unit, or `repair → out` **then** `INVALID_TRANSITION`. Home counts the unit under In inspection or repair with "1 with a vendor". | CAT-047, CAT-018 |
| CTT-052 | integration | **Given** an import that created 5 units and 2 models used by no other record **when** `import.revert` runs **then** each is `voided` by a compensating event with no row or history deleted, they are absent from lists, search, sync, counts and Home tiles, their serials can be reused, and their business IDs and `public_code` are never reissued. | CAT-048 |
| CTT-053 | integration | **Given** a fixture fleet (available, out, overdue, reserved in 7 days, inspection, repair with a vendor, retired, lost, voided) **when** `assets.fleetCounts`, `assets.overdueUnits`, `assets.reservationsAtRisk` and `assets.byIds` are read **then** the buckets add up to the total with voided excluded, derived subsets are not added, the at-risk and overdue lists match the rules, and the asset list opened with each tile's URL parameters returns a count equal to the tile number. | CAT-049 |
| CTT-054 | integration | **Given** an unclaimed batch of 24 codes with batch key K **when** org A's `import.commit` creates 24 units with those `label_code`s and K **then** the batch is claimed by A once, each unit's `public_code` equals its label code, no new code is generated, and one claim and 24 bind audit events exist. **Given** a later `asset.create` in A with a 25th code of that batch and K **then** it binds. A label-kit claim key works the same way. (Wave 7) | CAT-050, CAT-010 |
| CTT-055 | integration | **Given** a batch claimed by org A **when** org B's `asset.create` sends one of its codes with the right key **then** `VALIDATION_FAILED` with `cat.field.labelCodeInvalid`; the same response comes for an unknown code, a wrong key and a code already bound in A, and no case reveals which it is; nothing is claimed or bound. (Wave 7) | CAT-050, CAT-029 |
| CTT-056 | integration | **Given** unit GL-000123 with tag `AC-0007` **when** another unit is created with tag ` ac-0007 ` **then** `VALIDATION_FAILED` with `cat.field.tagDuplicate` naming GL-000123; after GL-000123 is retired the tag is free; a tag of 21 characters or with a space inside is rejected; the business ID is still server-assigned. (Wave 7) | CAT-051, CAT-007 |
| CTT-057 | e2e-mobile | **Given** a warehouse user with a DELIVER assigned for a reserved unit, a COLLECT for an `out` unit and (a technician) an INSPECT for a unit in `inspection` **when** each unit is scanned **then** the unit card shows the last 4 serial characters, business ID and model, state stamp and custodian, and exactly one primary: "Hand over this laptop", "Receive this laptop", "Inspect this laptop". **Given** a unit whose only open job belongs to another user, or no job **then** there is no primary and the card shows "Not on your jobs today." with the state line. **Given** a code from another organization or outside a technician's scope **then** the not-found text is identical (CAT-029). **Given** the card is shown and nothing is tapped **then** the command log and movements are unchanged; **when** the primary is tapped **then** only the owning flow opens, and a user who lost the permission is answered `FORBIDDEN` by the server on the flow's own command. The card never opens CAT-S02 and works offline from the replica. (amended 2026-10-30, design; founder-accepted) | CAT-052, CAT-028, CAT-029, CAT-030, CAT-038 |
| CTT-058 | e2e-mobile | **Given** the v1 mobile build **then** no route or tab opens CAT-S01, CAT-S02, CAT-S03 or CAT-S06, and a `/q/:code` link opens the unit card; **given** the web app **then** all four screens work as before. **Given** the v1.x mobile build **then** the list, detail, create/edit and single label work offline-first under the same results as CTT-034, CTT-035, CTT-007 and CTT-028. (Slice v1.x for the mobile half; amended 2026-10-30, design; founder-accepted) | CAT-053 |
## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| CAT-OQ-01 | When a model is edited, should the owner be offered "apply to existing units" (a bulk update of unit snapshots)? | No in P0. Model edits never touch existing units (CAT-005); a unit's snapshot is edited per unit. | |
| CAT-OQ-02 | Can `operations` see and enter purchase cost? | No: owner only (`asset.cost.read`). Operations creates units without cost and the owner adds it. | |
| CAT-OQ-03 | Are there several stock locations in P0? | One default "Main store" per workspace. More arrive with branches (FND-08, P2). | |
| CAT-OQ-04 | Can `operations` retire a unit? | No in P0 (owner only), because retirement is permanent. | |
| CAT-OQ-05 | Can `warehouse` mark a unit lost or found after a stock count? | No in P0. They report to operations. | |
| CAT-OQ-06 | Is the serial of a `retired` unit reusable (CAT-009)? | Yes. Uniqueness covers non-retired units, matching PRD AST-02 ("actively assigned"). | |
| CAT-OQ-07 | Should serial or model be correctable after creation (typo)? | Not in P0. Retire the mistaken unit and recreate. A guarded owner-only correction is a later ask. | |
| CAT-OQ-08 | Business ID prefix: fixed `GL-`, or configurable per organization? | Fixed `GL-` in P0. | |
| CAT-OQ-09 | Should marking a unit lost while `out` also open a typed discrepancy (for example `asset_lost`) in rental-golden-path? | No: the note lives on the state event. GP decides whether to add a discrepancy type. | |
| CAT-OQ-10 | Is a re-issue of `public_code` needed (a label photographed and shared)? | Not in P0. The code is useless without a login, and the report page shows no asset data. | |
| CAT-OQ-11 | Add a Code 128 barcode of the business ID to labels, for laser scanners? | Not in P0. QR plus the printed ID; keyboard-wedge scanners read the QR URL. | |
| CAT-OQ-12 | Label batch cap and layouts. | 60 units per request; A4 24-up and 50 × 25 mm single. Confirm against the printers customers use. | |
| CAT-OQ-13 | Photo limit per unit. | 8. Confirm with evidence-video-ai storage limits. | |
| CAT-OQ-14 | Technician Assets tab shows assigned assets only (SHL-OQ-07). | Assigned only; matches CAT-038. | |

## 9. Traceability

All 53 requirements (CAT-001…053) are proven by at least one test (CTT-001…058; CAT-047…049 by CTT-051…053, the Wave 7 CAT-050 and CAT-051 by CTT-054…056, the 2026-10-30 CAT-052 by CTT-057 and CAT-053 by CTT-058); CAT-032 and CAT-034 are also covered by the visual check CTT-050, which is marked verified by design review. Every test proves at least one requirement. Every screen (CAT-S01…S08) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8.

PRD coverage: AST-01 (CAT-001..006), AST-02 (CAT-007..013, CAT-032, CAT-051), AST-03 (CAT-017..025), AST-04 (CAT-026..031), AST-07 (CAT-014..016), BIZ-29 (CAT-050, Wave 7); contributed AST-05 (CAT-004, CAT-005), AST-06 (CAT-011, CAT-035), SRV-03 (CAT-018, CAT-025).
