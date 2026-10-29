# Research: asset lifecycle, advanced

- **Spec:** [asset-lifecycle-advanced](../specs/asset-lifecycle-advanced/spec.md)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **CLEAR.** Every reminder is bound to one serialized asset or model and can only produce a typed INSPECT or REPAIR proposal. The risk is a reminder becoming a recurring to-do, which the outline already blocks (ALA-K04, ALA-K05). No employer material was read or used.

## Job to be done

An operations lead wants to print labels for many new units at once and be warned before a warranty ends or a service is due. The owner and accountant want a current value and a clean record when a unit is sold or scrapped (PRD AST-09, AST-10, AST-12, CFG-04).

## Public sources consulted

| Source | Used for |
|---|---|
| Tally Solutions, "Depreciation rate as per Income Tax Act" (tallysolutions.com/accounting/depreciation-rate-as-per-income-tax-act/) | Tax depreciation is charged on a block of assets (written-down value of all assets in a class), not per item. Computers, laptops and software: 40%. First-year use under 180 days gets half the rate. It also contrasts the Companies Act, which uses useful life. |
| EZRentOut public site (ezo.io/ezrentout/) | Contrast only. Lists depreciation tracking inside a rental ERP, next to maintenance and work orders. |
| Booqable public site (booqable.com) | Contrast only. Barcode check-in and out, no fixed-asset accounting in the headline. |
| PRD §2.4, §5.1 invariants 5 and 9; H-12 (QR code never reused); scope-and-guardrails §2 | Owned IDs, banned list |

## Findings that shaped the spec

1. **Statutory depreciation is by block, so per-unit book value is not tax depreciation.** The tax method pools assets by class. Gearlivo's per-model straight-line or declining balance (ALA-OQ-03) is a management figure. It must be labelled so, and never shown as "depreciation for tax" (ALA-K06, ALA-K10).
2. **A per-unit figure still helps disposal.** A sale or scrap record needs a book value on the day, and the accountant needs proceeds per unit. Both go out through DXI (ALA-K10).
3. **Tax depreciation rates and rules change.** A figure of 40% for laptops was seen on one vendor page and other secondary sources, and the Income-tax law was being renumbered in 2026 (unverified). Do not hard-code a statutory rate. Let the owner enter a rate and method per model.
4. **Competitors bundle depreciation with maintenance in a full ERP.** The lesson is to keep ours display-only and tied to typed actions, not to match a fixed-asset module.
5. **Batch creation needs per-row keys.** Labels for 200 units fail if a retry duplicates rows. ALA-K01 and ALA-K02 (server-allocated IDs, no reuse after retire) already cover it.
6. **Reminders must be derived, not stored as items.** One reminder per asset per due date (ALA-K05) keeps this from becoming a recurring-task system.

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| Recurring maintenance task with owner and checklist builder | Per-asset or per-model schedule that proposes a typed INSPECT or REPAIR | ALA-K04 |
| Depreciation as fixed-asset accounting | Display-only book value entry, simple methods, exported out | ALA-K06, ALA-K10 |
| New category as custom object | Spec fields from a bounded type set; no new states | ALA-K09 |
| Disposal as free-form workflow | Typed disposal with separate approver, through the existing `retired` state | ALA-K07 |

## Open points

- The official Appendix I text of the Income-tax rules was not opened. Rate and 180-day rule come from one vendor page only.
- Warranty law for refurbished or imported laptops: not researched; warranty dates stay owner-entered facts.
- No public source found for label sheet sizes used by Indian rental operators (ALA-OQ-01 stays a product choice).

## Proposed changes for the integrator

- **ALA-K06 / ALA-OQ-03:** add that the UI labels book value "management value, not tax depreciation" and that Gearlivo ships no statutory rate table.
- **ALA-K10:** add that disposal export carries book value, proceeds and date per unit so the accountant can update their own block.
