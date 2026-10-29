# Research: insights and analytics

- **Spec:** [insights-and-analytics](../specs/insights-and-analytics/spec.md) (outline)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **CLEAR.** Every metric is a read-only view of rental records (units, models, vendors, receivables) with a stated denominator. There is no report builder, no staff scoring and nothing that creates work. The one risk is drift into a generic BI tool, which the fixed metric list prevents. Research found two definition issues (utilization denominator, no dollar utilization) that affect correctness, not overlap. No employer material was read or used.

## Job to be done

An owner wants to know which models earn their keep, which vendors are slow or costly, which units keep failing and how much money is stuck with late payers, without exporting to a spreadsheet each month (PRD RPT-04, RPT-05, RPT-06, SRV-07, VND-07, FIN-09).

## Public sources consulted

| Source | Used for |
|---|---|
| Intempo Software blog, "Equipment rental metrics: time and dollar utilization" | Industry definitions. Time utilization = rented days divided by rentable days, with an example of 100 machines on a seven-day model giving 36,500 rentable days a year. Dollar utilization = 12-month rental revenue divided by equipment cost. Caveats: higher is not always better (fleet wears out), compare only similar fleets, targets depend on fleet mix. The article quotes about 65% time utilization as solid for general rental companies |
| Booqable blog, "How to use Booqable's rental reports" | A competitor's public reports: performance report (retention, rental duration, downtime, and per product purchase cost, revenue, profit, ROI), customer report, availability report, fulfillment report. Filters and CSV or Excel export. No utilization metric named and no custom report builder mentioned |
| EZRentOut blog, "Item reports" | Asset Utilization ("frequency of rentals and the rental duration", sortable by location) and Stock Utilization by location. The page describes filters, links to scheduled reports, and does not describe a custom builder |
| PRD §2.4 competitor table, public positioning only | Contrast |
| PRD §1.4, §5.1 #9; scope-and-guardrails §1; vocabulary §10 (amount qualifiers) | No people scoring, append-only money, billed versus estimated versus collected |

## Findings that shaped the spec

1. **The industry's utilization is rented days over rentable days.** INS-K01 uses the same ratio, which is good. But the Intempo example counts every day of the year as rentable, so downtime lowers the figure. Our INS-K01 removes `repair`, `inspection`, `lost` and `retired` days from the denominator, which makes a unit that sits in repair for half the year look better than the industry convention. See proposed change 1.
2. **Dollar utilization is missing.** Revenue over cost is the second standard metric, and Intempo says time utilization alone hides low-margin rentals. INS-K08 covers cohort profitability but does not name this simple ratio. Booqable already shows purchase cost, revenue, profit and ROI per product, so owners will expect it (FIN-09).
3. **Targets are not portable to IT rental.** The 65% figure is for general equipment rental in an article from a rental-software vendor. We found no public benchmark for laptop rental in India. So the "target line" in RPT-04 must be set by the owner with no default. Any default would be invented.
4. **"Higher is better" is false.** The same article warns that over-target use wears out a fleet. A utilization chart should not colour high values green by default.
5. **Competitors give fixed reports plus export.** Booqable lists reports with filters and CSV export. EZRentOut's utilization reports are item reports. Fixed reports with printed definitions and a CSV export is the common baseline, so our "no report builder" line does not leave a gap in a core report. EZRentOut does advertise scheduled reports, and scheduled report emails are out of scope here (outline §2). Revisit if owners ask.
6. **Printing the formula is a differentiator.** Neither competitor page we opened states its utilization formula or denominator. INS-K01 to K08 and "a figure without a denominator must not be shown" are stronger than the public competitor positioning.
7. **Small-sample and no-staff-scoring rules (INS-K12, INS-K13) are our own design.** We found no public source for them. They follow PRD §1.4 and are treated as product rules, not industry practice. Repair turnaround, vendor on-time and repeat-repair definitions (INS-K02 to K06) are also our own and unverified against a public standard.

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| Generic BI or report builder | Fixed named metrics with fixed definitions. CSV export for ad-hoc needs | outline §5 |
| Vendor scorecard as a vendor CRM with ratings | Four numbers with denominators and a list of jobs. No notes, no staff ratings | INS-K03 to K05 |
| Failure insights as staff or customer scoring | Forbidden. Models, serials and vendors only | INS-K12 |
| Receivables view as dunning | Read-only aging. Chasing is human or a fixed reminder | INS-K07 |
| Dashboards that create alerts or assignments | Insights never create actions. Links go to normal proposals | INS-K10 |
| Estimated late charges mixed into totals | Never added to billed or collected | INS-K07 |

## Open points carried into the spec

No benchmark target for IT-equipment rental (unverified, none found). Whether owners want dollar utilization on the unit and model level or only by cohort. Whether scheduled report emails are ever wanted (kept out for now).

## Proposed changes for the integrator

1. **INS-K01.** Show two numbers under each chart: utilization of **fleet days** (all days the unit is in the fleet and not `retired` or `lost`) and of **rentable days** (the current definition), with the gap labelled "downtime". Make fleet days the headline so repair time is not hidden.
2. **INS-K08 or a new INS-K14.** Add **dollar utilization** = billed rent over a trailing 12 months divided by purchase cost, with disclosed exclusions as in INS-K08. It uses billed rent only, never estimated.
3. **RPT-04 target line.** No default target. The owner sets one per category, and it is hidden until set.
4. **UI note.** Utilization values use a neutral colour, not green and red, because higher is not always better.
