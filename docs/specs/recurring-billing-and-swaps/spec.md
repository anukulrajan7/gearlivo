# Recurring billing and swaps — outline spec

- **Kind:** Outline
- **Status:** Outline
- **Date:** 2026-10-29
- **Research:** [notes](../../research/recurring-billing-and-swaps.md)
- **PRD IDs owned:** RNT-10 (P1), RNT-11 (P1), FIN-06 (P1)
- **Reserved prefix:** `RBS-` (requirements, when promoted) · key rules `RBS-K01…RBS-K11`
- **Non-overlap verdict:** CLEAR

An outline records intent, rules and risks so nothing is forgotten. It is **not** buildable: promote it to a full spec ([_template.md](../_template.md)) first.

## 1. Job to be done

- **Owner of a monthly-rental business:** "Bill the same customer every month on the right date, and when a laptop is swapped mid-month, charge only for the days each unit was used."
- **Operations:** upgrade or downshift a unit mid-term without hand-calculating the difference.
- **Evidence that would show the need:**
  - Orgs with monthly or long-term rentals redoing invoices by hand after swaps or part-month changes.
  - Disputes or write-offs caused by swap pricing.
  - Requests for "auto monthly invoice" and "swap with price difference" in support or trial feedback.
- Prototype screens `swap` and `receivables` show the intended flows.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Recurring billing schedule per rental: generated billing periods with dates, amount and status (RNT-10) | Whole billable periods at reservation (P0, H-17) → [rental-finance](../rental-finance/spec.md). Charge types, approval and ledger stay there |
| Proration for mid-term changes: swap, upgrade, downshift, partial first or last period (RNT-10, FIN-06) | Dynamic or tiered pricing, discounts → parked; pricing remains rate × periods |
| Swap or upgrade/downshift commercial impact with preview, approval and audit (RNT-11) | The physical swap (return old unit, hand over new unit, acknowledgement) → [service-and-replacement](../service-and-replacement/spec.md) (SRV-06) and [rental-golden-path](../rental-golden-path/spec.md). RBS prices it |
| Reversal and re-posting of affected period charges, consistent ledger (FIN-06) | Dunning, reminders on dues, payment collection → `reminders-and-channels` (COM-05), [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md). RBS never debits a customer: generating a period is not collecting money, and any auto-debit belongs to PTI and must follow the RBI e-mandate framework |
| Receivables view showing recurring periods (prototype `receivables`) | Aged receivables analytics → `insights-and-analytics` (RPT-06) |

## 3. Key rules and invariants

| ID | Rule |
|---|---|
| RBS-K01 | A billing period is unique per rental line and period start. A database uniqueness/exclusion constraint prevents overlapping or duplicate periods (RNT-10 acceptance). The generator is idempotent: re-running a schedule for the same date yields no new rows. |
| RBS-K02 | Period boundaries use contractual calendar dates in the org timezone, not server time (PRD §5.1 invariant 8). Day-count and month-end rules are stored with the schedule version, so history never reinterprets. |
| RBS-K03 | Charges are append-only. A proration adjusts by posting a `reversal` of the affected period charge and a new `charge_posted` for the corrected amount, never editing the old amount (invariant 9). |
| RBS-K04 | All amounts are integer paise. Proration rounding is deterministic (documented rule, remainder paise assigned to the last day/period) so sums always match the original period total. |
| RBS-K05 | Generated periods are visible at least 24 hours before their due date, so a later collection flow can notify in time. Generated charges start as `estimated` and post only after the org's approval policy is satisfied. Auto-generation under a pre-approved schedule is allowed only where the owner turned it on; the first change in rate, quantity or dates always needs a human (invariants 5 and 6, H-18). |
| RBS-K06 | A swap prices from a preview (`pricing.preview` extended): old unit stops at the swap effective time, new unit starts. Both units are never billed for the same period beyond the agreed overlap day policy, and any overlap is explicit and reconciled (RNT-11 acceptance). |
| RBS-K07 | The swap financial impact is approved separately from physical execution. Approving the price does not move custody and executing custody does not post money by itself ([smart-actions](../smart-actions/spec.md) separates approval from execution). |
| RBS-K08 | The old and new reservation windows must satisfy the no-double-booking exclusion constraint for both units ([ADR-0001](../../architecture/adr/0001-reservation-concurrency.md)); a swap is the one modelled transfer that releases prior custody. |
| RBS-K09 | Deposits are kept apart from dues. A swap never silently adjusts a deposit; any deposit change goes through the deposit commands with reason and approver (FIN-03). |
| RBS-K10 | Every recurring and swap command is online-only and carries a `command_id`. A retried generate, swap or approve produces one outcome. |
| RBS-K11 | Amending a running rental's end or start date re-derives future unbilled periods only. Billed periods are corrected by reversal plus new posting, never regenerated in place. |

## 4. Dependencies

- **Specs (P0 prerequisites):** [rental-finance](../rental-finance/spec.md) (ledger, charges, price snapshot, whole-period pricing, invoices), [rental-golden-path](../rental-golden-path/spec.md) (rental lines, custody), [extensions](../extensions/spec.md) (date amendments and pricing recalculation), [service-and-replacement](../service-and-replacement/spec.md) (swap custody), [smart-actions](../smart-actions/spec.md) (approval), [workspace-and-team](../workspace-and-team/spec.md) (approval policy), [commands-and-sync](../commands-and-sync/spec.md).
- **ADRs:** [ADR-0001](../../architecture/adr/0001-reservation-concurrency.md), [ADR-0010](../../architecture/adr/0010-jobs-outbox-email.md) (scheduled generator job).
- **External:** accountant view on proration conventions (calendar versus 30-day month); GST treatment of recurring invoices belongs to [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md).

## 5. Non-overlap

| Drift risk | Reshape, or why it's parked |
|---|---|
| A subscription-billing platform with plans, coupons and trials | Only rental-line periods generated from the rental's own rate and dates. No plans, coupons or free trials of rentals |
| Recurring schedules become generic repeating tasks | A schedule is a billing period list on one rental line, not a recurring work item |
| Swap becomes an open workflow builder | One fixed swap pricing preview plus the existing typed REPLACE action |
| Proration rules become a user-defined formula editor | One documented rule per org setting (day-count basis); no formulas |

## 6. UI sketch

- `RBS-S01` Billing schedule panel on rental detail (web, Rentals): list of periods with `StateBadge` (estimated, billed, collected), next run date, pause-until-review option. Uses `DataTable`, `PriceBreakdown`, `MoneyAmount`, `OrgDate`.
- `RBS-S02` Swap or upgrade price preview (web, from the REPLACE action or rental line menu): old unit, new unit, effective time, proration lines, `ApprovalBanner`, `DisabledReason`.
- `RBS-S03` Receivables with recurring periods (web, Finance, prototype `receivables`): due-this-cycle, partial, overdue.
- `RBS-S04` Schedule settings (web, Settings > Billing): day-count basis, auto-generate toggle, approval threshold.
- Navigation: Rentals and Finance items of the [app shell](../app-shell/spec.md) sidebar. Mobile shows the schedule read-only.

## 7. Languages (H-24)

- All screens in the 7 locales; money in `en-IN` grouping with Latin digits.
- Invoice and statement PDFs show period lines with locale labels. Legal and contract wording for recurring terms (auto-renewal, proration clause) must be human-translated per locale and versioned (guardrails §5 rule 4); no machine translation.
- Dates always rendered via `OrgDate` with the org timezone so day counts are unambiguous.

## 8. Open questions

| ID | Question | Proposed default |
|---|---|---|
| RBS-OQ-01 | Day-count basis for monthly proration: calendar days or 30-day month? | Calendar days of the actual month; org setting later |
| RBS-OQ-02 | Billing in advance or in arrears? | In advance, matching H-17 rent posted at reserve; arrears as a setting |
| RBS-OQ-03 | Do swaps charge an overlap day? | No overlap charge by default; the later unit starts when the earlier ends |
| RBS-OQ-04 | Are generated periods auto-posted or approval-gated? | Estimated, then posted by approval policy; auto-post only when the owner opts in |
| RBS-OQ-05 | Are invoices auto-created per period? | Draft invoice per period; issuing formal tax invoices is [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md) |
| RBS-OQ-06 | If auto-debit is ever added, which RBI e-mandate limits and authentication rules apply, and must a mid-term swap that raises the amount get a new authorization? | Verify against the primary RBI circular and the current 2026 framework (only a news report was read) before any auto-debit work. Until then RBS never debits |
| RBS-OQ-07 | Do B2B laptop customers pay by mandate at all? | Unknown; most may pay by bank transfer. Collect evidence from trial orgs before building anything for mandates |
| RBS-OQ-08 | GST on a swap difference (same SAC, two periods)? | Verify with the accountant in the PTI review (PTI-OQ-05) before promotion |

## 9. Promotion criteria

- At least 5 paying orgs run monthly or longer rentals and request recurring invoices, or show manual re-invoicing after swaps in more than 10% of monthly rentals.
- P0 rental-finance ledger, extension repricing and replacement swap custody are shipped without reconciliation corrections.
- Accountant review of proration convention done.
