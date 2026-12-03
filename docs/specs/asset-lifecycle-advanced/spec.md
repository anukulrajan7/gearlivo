# Asset lifecycle, advanced — outline spec

- **Kind:** Outline
- **Status:** Outline
- **Date:** 2026-10-29
- **Research:** [notes](../../research/asset-lifecycle-advanced.md)
- **PRD IDs owned:** AST-09 (P1), AST-10 (P1), AST-12 (P2). CFG-04 (P2) moved to [asset-catalog](../asset-catalog/spec.md) on 2026-12-01 (founder-accepted, queue #40); its rules ALA-K09 and the scope line below are kept here only as research notes.
- **Reserved prefix:** `ALA-` (requirements, when promoted) · key rules `ALA-K01…ALA-K10`
- **Non-overlap verdict:** CLEAR

An outline records intent, rules and risks so nothing is forgotten. It is **not** buildable: promote it to a full spec ([_template.md](../_template.md)) first.

## 1. Job to be done

- **Operations lead:** "Print labels for 200 new units in one go, and be told before a warranty runs out or a laptop is due for servicing."
- **Owner and accountant:** "Know what each unit is worth now, and retire or sell it with a record I can show."
- **Operator branching into cameras, AV or tools:** "Same rules, different specs."
- **Evidence that would show the need:**
  - Orgs importing or creating assets in batches above a few dozen, and re-doing label printing.
  - Warranty claims missed or noticed late (support requests, vendor-repair costs under warranty).
  - Asks for write-off or sale records at year end; requests for non-IT categories.
- Prototype screen `warranty` shows the reminder list.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Batch asset creation with partial-error reporting, and label sheets (print layout, re-print, export) (AST-09) | First CSV import of assets and customers with dry run (P0) → `onboarding-and-import` (FND-04). Single QR label and scan (P0) → [asset-catalog](../asset-catalog/spec.md) (AST-04) |
| Warranty expiry and preventive-maintenance reminders as typed, per-asset or per-model schedules (AST-10) | Sending the reminder messages through channels → `reminders-and-channels` (COM-05); the preventive maintenance work itself runs as a typed INSPECT or REPAIR Smart Action → [smart-actions](../smart-actions/spec.md) |
| Depreciation (simple methods) and disposal (sold, scrapped, donated) workflows with finance approval (AST-12) | Statutory depreciation under the Income-tax Act or Companies Act, fixed-asset register filings → never (external accounting stays statutory truth) |
| Additional equipment categories: cameras, AV, tools, with category-specific specs and checklists (CFG-04; now owned by asset-catalog, 2026-12-01) | Per-role checklists and policy rules → `policies-templates-and-custom-roles` (CFG-02) |

## 3. Key rules and invariants

| ID | Rule |
|---|---|
| ALA-K01 | Batch creation is atomic per unit and idempotent per batch: a batch carries a `command_id` and a per-row key (serial or supplied unit key), so a retry never creates duplicates. Failed rows are reported and fixable; successful rows stay. |
| ALA-K02 | Business-readable asset IDs and QR public codes are allocated server-side; label re-print never changes an ID or code. A code is never reused after retire (H-12). |
| ALA-K03 | A label sheet render is a read: it changes no asset state and writes only an audit entry for who printed what. |
| ALA-K04 | Warranty and maintenance dates are facts or schedules on the asset or model. A reminder is derived, produces a typed proposal (INSPECT or REPAIR), and never changes asset state by itself (approval is separate from execution, invariant 5). |
| ALA-K05 | Reminders are scoped to one asset and are deduplicated per due date, so a missed or repeated run does not create twin reminders. |
| ALA-K06 | Depreciation is computed as an explicit book value entry (integer paise, method, period), never a silent overwrite of cost. Corrections are new entries with a reason (invariant 9). The UI labels the figure "management value, not tax depreciation", because statutory depreciation is charged on a block of assets, not per unit. Gearlivo ships no statutory rate table; the owner enters method and rate per model. |
| ALA-K07 | Disposal needs finance approval by a user who did not propose it. It moves the asset to `retired` through the existing lifecycle (no new stored state) and records buyer or reason, proceeds and approver. |
| ALA-K08 | An asset with an open rental, reservation, repair action or custody away from a stock location cannot be disposed (checked server-side). |
| ALA-K09 | A new equipment category adds spec fields and checklist items only. It cannot add stored states, bypass readiness checks, or change reservation rules, so every category obeys the same core state machine (CFG-04 guardrail). |
| ALA-K10 | Disposal proceeds and write-offs are exported to accounting through `data-export-and-integrations`; Gearlivo does not file or compute tax on them. The disposal export carries book value, proceeds and date per unit, so the accountant can update their own block. |

## 4. Dependencies

- **Specs (P0 prerequisites):** [asset-catalog](../asset-catalog/spec.md) (categories, IDs, QR, lifecycle, warranty metadata AST-07), `onboarding-and-import` (CSV engine and preflight), [smart-actions](../smart-actions/spec.md) (INSPECT, REPAIR proposals), [rental-finance](../rental-finance/spec.md) (money conventions), [workspace-and-team](../workspace-and-team/spec.md) (approval policy), [commands-and-sync](../commands-and-sync/spec.md).
- **Related outlines:** [reminders-and-channels](../reminders-and-channels/spec.md) (delivery of reminders), [data-export-and-integrations](../data-export-and-integrations/spec.md), [insights-and-analytics](../insights-and-analytics/spec.md) (cohort cost).
- **ADRs:** [ADR-0010](../../architecture/adr/0010-jobs-outbox-email.md) (scheduled reminder job), [ADR-0016](../../architecture/adr/0016-i18n-and-content.md) (labels in 7 locales).
- **External:** label printer or sheet formats (A4 sheet templates, thermal printer sizes); accountant input on which depreciation methods are useful. Category research for cameras, AV and tools before CFG-04 promotion.

## 5. Non-overlap

| Drift risk | Reshape, or why it's parked |
|---|---|
| Maintenance reminders become a recurring task or to-do system | Reminders exist only per serialized asset or model, and only spawn a typed INSPECT or REPAIR action proposal. No standalone recurring items |
| Preventive maintenance becomes a generic checklist builder | Checklists are attached to asset category and action type, per [policies-templates-and-custom-roles](../policies-templates-and-custom-roles/spec.md); no free-form builder |
| Depreciation grows into a fixed-asset accounting module | Book value only, simple methods, export out. Statutory records stay external |
| New categories become a custom-object platform | Category adds spec fields from a bounded field-type set; no custom entities |

## 6. UI sketch

- `ALA-S01` Batch create (web, Assets > Add > Batch): row grid with validation, partial-error list, then label sheet print. Reuses the `DataTable` and `DiscrepancyList` patterns.
- `ALA-S02` Label sheet designer (web): sheet format, fields, preview, download PDF. Lives under Assets in the [app shell](../app-shell/spec.md).
- `ALA-S03` Warranty and maintenance (web, Assets or Home panel, prototype `warranty`): upcoming list with filters by due window; per-asset schedule on asset detail.
- `ALA-S04` Asset value and disposal (web, asset detail tab): book value timeline, dispose flow with `ApprovalBanner`.
- `ALA-S05` Category setup (web, Settings > Categories).
- Composites: `DataTable`, `RecordHeader`, `DetailLayout`, `PriceBreakdown`, `MoneyAmount`, `ApprovalBanner`, `ConfirmDangerous`, `OrgDate`, `CountTile`, `EmptyState`.

## 7. Languages (H-24)

- All screens in 7 locales. Asset IDs, serials, dates on labels use Latin digits (guardrails §5 rule 2).
- Label text (field captions such as "Return to") in the org default locale; the label template stores one caption set per locale. Fonts must cover all scripts (Noto family) when rendering label PDFs.
- Reminder text is a fixed template per locale, delivered through `reminders-and-channels`. No machine translation of legal text; disposal documents are human-translated or English.
- Category and field names are admin-entered; the org may supply a translation per locale, with fallback to English.

## 8. Open questions

| ID | Question | Proposed default |
|---|---|---|
| ALA-OQ-01 | Which label printers and sheet sizes first? | A4 sheet templates and one thermal size; browser print PDF, no printer drivers |
| ALA-OQ-02 | Reminder lead times? | Org default 30, 14, 7 days before expiry; maintenance by calendar interval or rental-days |
| ALA-OQ-03 | Which depreciation methods? | Straight-line and declining balance only, per asset model, display-only. No statutory rate table; the owner enters the rate (see ALA-K06) |
| ALA-OQ-04 | Does disposal require buyer details? | Optional free text for buyer and invoice reference; proceeds as a typed money entry |
| ALA-OQ-05 | Do P2 categories need different readiness checks? | Yes, as checklist items only; no new states |
| ALA-OQ-06 | Should Gearlivo suggest a default depreciation rate per category (for example for laptops)? | No. Tax rates and rules change and the one source seen is a vendor page. Verify with the accountant before promotion; until then the owner enters the rate |

## 9. Promotion criteria

- AST-09: at least 3 orgs create more than 50 units in one session, or repeated requests for label reprint.
- AST-10: warranty-related loss evidence in at least 2 orgs, or requests from 5 orgs.
- AST-12 and CFG-04: P1 stable, and 3 orgs request non-IT categories or disposal records; accountant input obtained.
