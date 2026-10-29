# Insights and analytics — outline spec

- **Kind:** Outline
- **Status:** Outline
- **Date:** 2026-10-29
- **Research:** [notes](../../research/insights-and-analytics.md)
- **PRD IDs owned:** SRV-07 (P1), VND-07 (P1), FIN-09 (P2), RPT-04 (P1), RPT-05 (P1), RPT-06 (P1), per [COVERAGE.md](../COVERAGE.md)
- **Reserved prefix:** `INS-` (requirements, when promoted) · key rules `INS-K`
- **Non-overlap verdict:** **CLEAR**, with explicit denominators. Every metric states what it counts, over what period, and what it leaves out. These are read-only views of rental records. They create nothing.

An outline records intent, rules and risks so nothing is forgotten. It is **not** buildable: promote it to a full spec ([_template.md](../_template.md)) first.

## 1. Job to be done

The owner wants to know which models earn their keep, which vendors are slow or costly, which units keep failing and how much money is stuck with late payers, without exporting to a spreadsheet each month.

**Evidence that would show the need:**
- how often owners use the P0 export (RPT-03) and what they do with it (repeat monthly exports of the same date range);
- owners asking "which model should I buy more of?" and "which vendor should I stop using?" in pilot interviews;
- the number of repair actions on the same serial inside 90 days (visible in P0 data);
- receivables chased by phone that were already overdue by more than 30 days.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| **Fleet utilization (RPT-04)** by unit and by model, with trend and a target line | Demand forecasting, dynamic pricing → not built |
| **Repair turnaround and vendor performance (RPT-05)**, and the **vendor scorecard (VND-07)**: on-time completion, repeat repair, average cost | Vendor payment, purchase orders, negotiated rates → [parts-and-purchasing](../parts-and-purchasing/spec.md) |
| **Recurring problem and device-failure insights (SRV-07)**: repeat failures by model and by serial | AI-suggested actions from patterns → [ai-assistants-advanced](../ai-assistants-advanced/spec.md) (AI-10) |
| **Overdue value and aged receivables (RPT-06)**: totals separated into billed, estimated and collected | Taking payments, dunning, payment links → [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md); statutory books stay in accounting tools |
| **Cost and profitability by asset cohort (FIN-09, P2)** with disclosed assumptions | Depreciation and disposal accounting → [asset-lifecycle-advanced](../asset-lifecycle-advanced/spec.md) (AST-12) |
| Table view, CSV export of every chart, "as of" freshness label | Operational Home counts and P0 exports (RPT-01..03) → `home-and-reports` (planned) |
| Drill-down from any number to the list of records that make it up | Free-form report builder, custom metrics, scheduled report emails → not built |

## 3. Key rules and invariants

Metric definitions below are binding on promotion. A figure without a stated denominator must not be shown.

| ID | Rule |
|---|---|
| INS-K01 | **Utilization** = billable days ÷ rentable days over the period, per unit, then by model as the sum of billable days ÷ sum of rentable days (not the average of unit percentages). Two figures are shown under each chart: utilization of **fleet days** (all days the unit is in the fleet and not `retired` or `lost`) as the headline, so repair time is not hidden, and utilization of **rentable days** (the definition below), with the gap labelled "downtime". **Billable day** = a calendar day (org timezone) on which the unit's rental line is `out`. Overdue days count as billable days but are shown separately. **Rentable day** = a day the unit is in the fleet and not `retired`, `lost`, `repair` or `inspection`. The definition is printed under every utilization chart (PRD RPT-04). |
| INS-K02 | **Repair turnaround** = days from `assigned` (or hand-off to vendor) to `verified`. Only actions that reached `verified` or `completed` in the period are counted. Open ones are listed as "in progress" and never averaged (RPT-05). Median and the 90th percentile are shown, not just the mean. |
| INS-K03 | **Vendor on-time rate** = jobs verified on or before the promised date ÷ jobs verified that had a promised date. Jobs without a promise are excluded and counted separately. The vendor's current promised date at completion is used; earlier changes are shown as "promise changed n times". |
| INS-K04 | **Repeat repair rate** = verified REPAIR jobs on a serial that had another verified REPAIR for the same fault category within 30 days ÷ all verified REPAIR jobs. The window and category are shown. |
| INS-K05 | **Average cost** = recorded costs ÷ verified jobs that have a recorded cost. The count of jobs without a cost is shown beside it. Currency is INR in integer paise (`MoneyAmount`). |
| INS-K06 | **Failure insights (SRV-07)** show repeat failures by serial (2 or more repairs in 90 days) and failure rate by model = repairs ÷ unit-months in the fleet. A model with fewer than 5 units or fewer than 3 months shows "not enough data", not a rate. |
| INS-K07 | **Overdue value and aging (RPT-06):** buckets by days past due (0 to 30, 31 to 60, 61 to 90, over 90). Each total carries the amount qualifier `billed`, `estimated` or `collected` (vocabulary §10). Estimated late charges (H-18) are **never added** to billed or collected totals. |
| INS-K08 | **Profitability by cohort (FIN-09)**: revenue = billed rent only; cost = purchase price plus recorded repair and parts costs. A cohort = purchase quarter, model or category. Depreciation, financing, staff and rent costs are **excluded and stated as excluded** until the depreciation spec exists. Unfinished periods are marked partial. |
| INS-K09 | **Money visibility follows the role.** Every money figure uses the same visibility rules as the P0 pages. A role that cannot see amounts sees counts and days only, and the chart says so. Exports respect the same rule. |
| INS-K10 | **Read-only and rebuildable.** Insights are computed from append-only records (movements, ledger, action events). They never write to operational records, and any figure can be recomputed from the source. Corrections arrive as reversals, so history is not rewritten (PRD §5.1 #9). |
| INS-K11 | **Freshness is disclosed.** Each view shows "as of \<time\>" (`StaleLabel`). Metrics are served from precomputed summaries refreshed on a schedule, not computed on the sync path. |
| INS-K12 | **Staff are not scored.** No metric ranks or rates staff members or end users of devices (PRD §1.4). Vendors and models are scored; people are not. |
| INS-K13 | **Small samples are labelled.** Any rate with fewer than 5 observations is shown as a count with a "small sample" label, not as a percentage. |
| INS-K14 | **Dollar utilization** = billed rent over the trailing 12 months ÷ purchase cost, with the exclusions disclosed as in INS-K08. It uses billed rent only, never estimated. |
| INS-K15 | **No default target.** The utilization target line (RPT-04) is set by the owner per category and is hidden until set. No benchmark for IT-equipment rental was found, so any default would be invented. Utilization values use a neutral colour, never green and red, because higher is not always better (an over-used fleet wears out). |

## 4. Dependencies

- **Specs (P0 prerequisites):** `home-and-reports` is planned (Wave 4; Home counts and the P0 export). Also [rental-golden-path](../rental-golden-path/spec.md) (status, custody dates), [asset-catalog](../asset-catalog/spec.md) (lifecycle states, purchase metadata), [smart-actions](../smart-actions/spec.md) (action events, `verified`), [vendors](../vendors/spec.md) (promised date, cost, verification), [service-and-replacement](../service-and-replacement/spec.md) (fault category, repair cost), [rental-finance](../rental-finance/spec.md) (ledger entries, receivables, qualifiers), [workspace-and-team](../workspace-and-team/spec.md) (money visibility), [design-system](../design-system/spec.md) (chart tokens, `CountTile`, `DataTable`).
- **ADRs:** [0002 PostgreSQL](../../architecture/adr/0002-database-postgresql-self-hosted.md) (read models and summary tables), [0010 jobs and outbox](../../architecture/adr/0010-jobs-outbox-email.md) (scheduled refresh), [0015 UI stack and tokens](../../architecture/adr/0015-ui-stack-and-tokens.md) (chart colours), [0016 i18n](../../architecture/adr/0016-i18n-and-content.md).
- **External:** none.

## 5. Non-overlap

| Drift risk | Reshape, or why it's parked |
|---|---|
| Insights becomes a **generic BI or report builder** | Fixed set of named metrics with fixed definitions. No query builder, no custom fields, no user-defined formulas. CSV export covers ad-hoc needs. |
| Vendor scorecard turns into **vendor management and ranking CRM** | A scorecard shows four numbers with denominators and a list of the jobs behind them. No notes feed, no ratings by staff, no "preferred vendor" workflow. |
| Failure insights become **staff or customer performance scoring** | Forbidden (INS-K12). Failures are about models, serials and vendors. |
| Receivables view becomes **collections and dunning** | Read-only aging. Chasing is a human act or a fixed reminder in [reminders-and-channels](../reminders-and-channels/spec.md). |
| Cohort profitability implies **accounting truth** | Assumptions are printed (INS-K08). Statutory books stay in the accounting tool ([data-export-and-integrations](../data-export-and-integrations/spec.md)). |
| Metrics shown with **no denominator** or mixed estimated and billed money | Blocked by INS-K01 to K08. A promotion review checks every number against its stated definition. |
| Dashboards that **create work** (alerts, assignments) | Insights never create actions. A "suggest an action" link goes to the normal Smart Action creation, or to AI-10 suggestions, both human-approved. |

## 6. UI sketch

Prototype: `insights` (fleet utilization) and `vendor-score` (vendors and repairs). Web admin only; the web sidebar item "Reports" is labelled "Insights" when this ships. Mobile shows no charts in P1.

| Screen (proposed ID) | Place in the [app shell](../app-shell/spec.md) | Composites reused |
|---|---|---|
| INS-S01 Fleet utilization | Insights → `/insights` | `CountTile`, chart, `DataTable` (table view), `DateRangeField`, `StaleLabel`, `EmptyState` |
| INS-S02 Vendors and repairs | Insights → `/insights/vendors` | `CountTile`, chart, `DataTable`, `StateBadge`, `MoneyAmount` |
| INS-S03 Repeat failures | Insights → `/insights/failures` | `DataTable`, `AssetCard` (drill-down), `CountTile` |
| INS-S04 Receivables aging | Insights → `/insights/receivables` | `CountTile`, chart, `DataTable`, `MoneyAmount` with qualifier chip |
| INS-S05 Cohort profitability (P2) | Insights → `/insights/cohorts` | `CountTile`, `DataTable`, `DisabledReason`-style note listing assumptions |

**Chart rules (from the prototype):**
- one hue per chart, never colour alone to carry meaning;
- a dashed, labelled target line where the owner has set a target (none by default, INS-K15);
- a neutral colour for utilization values, not green and red;
- a table view for every chart, reachable by keyboard and by screen reader, with the same numbers;
- hover or focus shows the exact value; units and period are in the title;
- the definition (denominator) is printed under each chart;
- light and dark tokens are both contrast-checked (H-2).

### 6.1 Languages (H-24)

- Titles, definitions, axis labels and empty states are localised in all 7 locales. Definitions are written by a human per locale, not machine translated, because a wrong definition changes meaning.
- Numbers use Latin digits in every language. Money uses `en-IN` grouping (₹1,50,000). Dates use the org timezone with locale-aware month names.
- Model and vendor names are shown as entered. Fault categories are code-defined and translated.
- Charts must handle 40% text expansion and long Indic labels (wrapping, not truncation).
- Exported CSV headers are in English with stable keys, with a locale column option, so spreadsheets stay consistent.

## 7. Open questions

| ID | Question | Proposed default |
|---|---|---|
| INS-OQ-01 | Do overdue days count as billable days in utilization? | Yes (the unit is out and earning), with overdue days shown separately. |
| INS-OQ-02 | Where does a unit in `inspection` for a long time sit? | Excluded from rentable days like `repair`, but counted in fleet days, and a separate "days in inspection" figure is shown so slow inspection stays visible. |
| INS-OQ-03 | Is the utilization target per org or per model? | Per category, set by the owner, with no default (INS-K15). |
| INS-OQ-04 | Refresh cadence for summaries? | Nightly, plus a manual "refresh now" at most once per hour. Refine after load testing. |
| INS-OQ-05 | Can a technician or warehouse role see vendor scorecards? | Operations and owner see all. Technician sees only counts for jobs assigned to them. Money columns follow INS-K09. |
| INS-OQ-06 | Do we backfill metrics for imported history (H-15 opening handover)? | Only from the `opening_balance` date. Earlier days are marked "no data", not zero. |
| INS-OQ-07 | Are cohort cost assumptions entered by the owner (for example useful life)? | Not in P2 first release. Show purchase price and recorded costs only, until the depreciation spec exists. |
| INS-OQ-08 | Is dollar utilization (INS-K14) shown per unit and model, or only by cohort? | By model and cohort. Per unit only if owners ask |
| INS-OQ-09 | Do owners want scheduled report emails (a competitor offers them)? | No, out of scope here. Revisit if owners ask |

## 8. Promotion criteria

- P0 has been live for at least one quarter with at least 5 orgs, so each org has 3 months of continuous history for trends.
- At least 3 orgs have exported the same operational data more than twice for these exact questions, or ask for them in interviews.
- The metric definitions in §3 are reviewed with 2 owners and agreed. Disagreement on a denominator blocks promotion.
- `home-and-reports` is Approved, so Insights does not duplicate Home counts.
- FIN-09 (P2) additionally waits for AST-12 depreciation decisions.
