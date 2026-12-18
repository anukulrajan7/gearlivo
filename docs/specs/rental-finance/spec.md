# Rental finance: pricing, charges, payments, statements, draft invoices — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-28 · amended 2026-10-29 (Wave 7: monthly billing periods from [recurring-billing-and-swaps](../recurring-billing-and-swaps/spec.md) §5.z.1, the `tax` charge and credit-note reversals from [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md) §5.z, solo-owner approval from [workspace-and-team](../workspace-and-team/spec.md) WSP-053..055)
- **Amended (design):** 2026-10-30, from [spec-change-list](../../design/spec-change-list.md) rows SC-RF-01…05 (H-31, H-33). Changed requirements are marked "(amended 2026-10-30, design)"; new requirements RF-060…064 carry the tag `v1`; new tests are RFT-075…079. No new command, error code or permission key. Status stays Draft.
- **Amended (integration):** 2026-12-01 (queue #103, #110, #111): `charges.pendingApproval` also returns the viewer's own charge when they are a solo-eligible owner, flagged `solo_eligible` (RF-057, D-1, H-31); RF-054 states that charge approval stays on the web in v1 and that the phone approves only actions and deposit deductions; stale "default, pending D-1" tags reworded to "(D-1, H-31)". Changed requirements are marked "(amended 2026-12-01, integration)"; new tests RFT-080, RFT-081; new RF-OQ-13. No new command, error code or permission key. Status stays Draft.
- **Amended (integration):** 2026-12-01 (queue #65, founder-accepted): `pricePolicy.manage` is role-based. The owner always holds it; operations holds it while the organization setting "Operations can set rates" is on (workspace-and-team WSP-064, off by default). New requirement RF-065 (the switch on Settings → Rates and deposits) and test RFT-082; RF-063, RFT-078 and the role and permission tables amended. Warehouse and technician never hold the key. No new command, error code or permission key. Status stays Draft.
- **PRD IDs owned:** RNT-03, FIN-01, FIN-02, FIN-04, FIN-05
- **PRD IDs contributed:** FIN-03 (deposits are owned by [rental-golden-path](../rental-golden-path/spec.md) GP-029..033; this spec keeps them out of the balance and checks their payment references), RNT-01 (the price preview that GP-001 and GP-040 show), RNT-06 (the extension price delta that [extensions](../extensions/spec.md) consumes), ACT-04 (the "charges and fees" approval point, WSP-023, through the shared SA-032 function)
- **§5.2 scenarios tested:** #10, payment-retry variant only (a repeated payment record or callback never double-posts). The deposit-refund variant is owned by rental-golden-path (GPT-031). RFT-037..039 and RFT-067 cover it.
- **Research:** [`docs/research/rental-finance.md`](../../research/rental-finance.md), non-overlap verdict **CLEAR** (with reshapes against accounting drift, §2.1)
- **ADRs:** [0004 sync and write paths](../../architecture/adr/0004-sync-powersync-and-write-paths.md) · [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0009 object storage](../../architecture/adr/0009-object-storage-r2.md) · [0016 i18n and content](../../architecture/adr/0016-i18n-and-content.md) (Proposed)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md), [workspace-and-team](../workspace-and-team/spec.md), [rental-golden-path](../rental-golden-path/spec.md), [customers](../customers/spec.md), [smart-actions](../smart-actions/spec.md), [extensions](../extensions/spec.md)
- **Platforms:**
  - Web admin: price policies, charges, payments, statements, receivables, draft invoices, invoice template.
  - Mobile (RN CLI): owner read-only (statement, rental money panel). No money command runs on mobile.
- **Prefixes:** requirements `RF-` · tests `RFT-` · screens `RF-S` · open questions `RF-OQ-` · copy namespace `rf.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md) §10 (money) and §14 (languages). This spec owns **what a rental costs, what has been charged, what has been collected, and what is still due**. It is not accounting: no chart of accounts, no tax engine, no payment gateway (PRD §1.4, FIN-07 is P1). The deposit ledger entries (`deposit_held`, `deposit_released`, `deposit_adjusted`) stay in [rental-golden-path](../rental-golden-path/spec.md). This spec shares the ledger table with them and cites GP-033 for its append-only rule.

**Wave 7 amendments (2026-10-29).** Existing IDs are unchanged. Changed requirements are marked "(amended 2026-10-29, Wave 7)". New requirements are RF-058…RF-059 (tag `v1`) with tests RFT-070…RFT-074. The changes apply RBS §5.z.1 (RF-C1…C14) and PTI §5.z: a `monthly` line is billed one period at a time from a schedule owned by recurring-billing-and-swaps; a `tax` charge is posted only when a tax invoice is issued; a charge on a tax invoice is corrected only by a credit note. Money stays append-only: nothing here edits or deletes a ledger entry. Items marked *D-1, H-31* follow [WAVE-7-DECISIONS §4](../../strategy/WAVE-7-DECISIONS.md), which the founder accepted on 2026-10-30 (H-31); they are decided, not defaults (reworded 2026-12-01, integration).

## 1. Job to be done

Priya owns a laptop-rental business with 40 units out. Today the rates are in her head, late fees are argued on WhatsApp, payments are ticks in a sheet, and the "invoice" is a Word file. When Northwind returns a laptop two days late, she wants the system to say: "Estimated late fee ₹1,000, not billed yet". Ravi in operations proposes it, Priya approves it, and only then does it become a charge.

When Northwind pays ₹60,000 by UPI against a ₹1,20,000 bill, she types the amount and the UTR once. The balance shows ₹60,000 due, with every source entry listed and each marked billed, estimated or collected. If Ravi taps "Record" twice, or the bank reference is entered again tomorrow, the system must not count it twice. At month end she makes a draft invoice, marked DRAFT, and sends it to her accountant, who does the legal invoice in Tally.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Price policies: daily, weekly or monthly rate per asset model, effective-dated, non-overlapping, superseded rather than edited | Discounts, coupons, promotions, dynamic pricing, per-customer price lists (not in P0) |
| `pricing.preview` as a pure read: rental, extension delta, late estimate, service charge | Creating the draft rental and the reserve step → [rental-golden-path](../rental-golden-path/spec.md) (GP-001, GP-040 show this preview) |
| Whole billable periods (H-17). Posting the period charges of a `monthly` line (RF-018, RF-056; amended 2026-10-29, Wave 7) | The monthly billing schedule itself (RNT-13, v1 slice) → [recurring-billing-and-swaps](../recurring-billing-and-swaps/spec.md). Proration and swap pricing stay there as v1.x (FIN-06, RNT-11) |
| Charges: rent, extension, late fee, damage or missing-accessory, service. Propose, approve, reject, reverse. Estimated until approved (H-18) | Deposit held, released, adjusted → rental-golden-path (GP-029..033). Vendor costs and vendor invoices → `vendors`. Repair or replacement workflow → `service-and-replacement` |
| Manual payments: UPI, NEFT, cash, cheque; partial; overpayment as credit; reversal with a reason | Payment gateway, payment links, repeated callbacks from a provider (FIN-07, P1 → `payments-and-tax-invoices`). This spec only guarantees the posting function is idempotent (RF-033) |
| Customer balance, statement, basic receivables list | Aging buckets, dunning, recurring billing → `recurring-billing-and-swaps` and `insights-and-analytics` (P1 outlines, prototype `receivables`) |
| Draft invoice record, numbering per org, PDF with configurable fields, DRAFT marking | GST tax invoice, tax computation and credit notes → [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md) (FIN-11, v1 slice, CA-gated); this spec only holds the `tax` charge it posts and the reversals a credit note posts (RF-022, RF-059). E-invoice (FIN-10). Accounting exports (FIN-08) |
| Statement and draft-invoice PDF in the customer's preferred locale (H-24) | Sending invoices or statements by email or WhatsApp → `notifications` (not P0 for finance documents) |
| Customer balance selector for the customer detail (CUR-027) | The customer detail page → [customers](../customers/spec.md) |

### 2.1 Non-overlap check

Answers the three questions from [scope-and-guardrails §2.3](../../product/scope-and-guardrails.md#23-how-to-check-a-new-idea).

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | No. Every charge has a non-null `rental_id` (database `NOT NULL`, RF-022) and damage charges also link to a discrepancy or finding on an asset. A payment has a customer and may carry a rental. A price policy is tied to one asset model. There is no free-standing "bill" or "expense". |
| Can people send free-form messages to each other here? | No. A payment, charge or reversal carries a reason code and at most one short note (200 characters) that nobody is notified about. Statements and drafts are documents you download. They are not sent from the app in P0. |
| Would this look at home in a generic project or helpdesk tool? | No. It is rental money: rates per laptop model, late fees tied to a returned unit, deposits kept apart from dues. A generic task tool has no such objects. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| Becomes accounting software (chart of accounts, journals, tax) | One ledger of five typed entries from vocabulary §10. No accounts, no journals, no filings. Drafts carry no tax lines (RF-048); tax exists only as one `tax` charge posted by the CA-gated tax-invoice path of payments-and-tax-invoices (RF-022). Invoices here are DRAFT snapshots (RF-044, RF-047, RF-048). |
| Becomes a payment gateway | Manual entry of a bank or cash fact only. No card data, no provider callbacks in P0 (RF-033 only fixes idempotency for a later FIN-07). |
| Charges become a billing workflow builder | Fixed kinds, one approval point from WSP-023, one decision, separation of duties always on (RF-026, RF-027). |
| Statements become dunning or reminder messaging | No reminders, no email or WhatsApp sending of money documents in P0. |
| Pricing becomes a rules engine | Rate × whole periods, nothing else (RF-008..RF-011). No formulas, coupons, tiers or custom fields. |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| `owner` | `finance.read` (full ledger), `pricePolicy.manage`, `charge.propose`, `charge.approve` (not own proposal, except the solo-owner exception of WSP-053), `charge.reject`, `charge.reverse`, `payment.record`, `payment.reverse`, `invoice.manage`, `invoiceTemplate.manage` | Approve own charge (RF-026), except the flagged solo-owner exception (WSP-053; D-1, H-31) |
| `operations` | `finance.read` **scoped to rental-level amounts**, `charge.propose`, `payment.record` (must name a rental), `invoice.manage` scoped to one rental | See the full ledger, a customer statement or receivables. Approve or reverse. Create or change rates unless the organization setting "Operations can set rates" is on (WSP-064; then it holds `pricePolicy.manage`) (amended 2026-12-01, founder-accepted) |
| `warehouse` | none | Any money. GP-038 already hides money from them |
| `technician` | none | Any money |

Notes:
- Defaults are in [Appendix A](#appendix-a-finance-permission-defaults). Existing keys (`finance.read`, `payment.record`) match workspace-and-team Appendix A. New keys are requested in §5.x.
- Rental-level scope: the charges, estimates and payments tagged to **that rental**, plus its own due. Never another rental's figures and never a customer total (RF-051).
- The Finance sidebar item is owner-only (app-shell). Operations reach money only through the rental money panel (RF-S09) on a rental they can already read.
- A hidden button is not a permission check; every command is checked by `can()` on the server (CMD-008).

## 4. Requirements (EARS)

### 4.1 Price policies

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| RF-001 | The system shall store a price policy as: asset model, `rate_basis` (`daily`, `weekly`, `monthly`), `rate_paise` (integer > 0), optional `expected_deposit_paise` per unit, `late_fee_bp` (integer 0..30000, default 10000 = 100% of the rate), `effective_from` and optional `effective_to` as org calendar dates, and a version. Amounts are integer paise. | ubiquitous | RNT-03, FIN-01 | v1 |
| RF-002 | When a user with `pricePolicy.manage` submits `pricePolicy.create` for a model and rate basis that has no policy, the system shall create an open-ended policy from the chosen date. If the model and basis already have any policy, the system shall reject it and point to supersede. | event | RNT-03 | v1 |
| RF-003 | The system shall enforce with a database exclusion constraint (`daterange`, per `org_id`, model and basis) that policy windows never overlap. If a command would overlap a window, then the system shall reject it with `POLICY_WINDOW_OVERLAP` and show the clashing window. | unwanted | RNT-03 | v1 |
| RF-004 | When `pricePolicy.supersede` is submitted with a new rate and a new `effective_from` that is on or after today (org date) and after the current policy's start, the system shall set the old policy's `effective_to` to the day before and insert the new policy, in one transaction. If the date is not allowed, then it shall reject with `POLICY_DATE_INVALID`. Existing rentals keep their snapshot (RF-016). | event | RNT-03 | v1 |
| RF-005 | The system shall never edit or delete a policy's model, basis, rate, deposit, late-fee setting or start date. A trigger shall allow exactly one `UPDATE` on a row: setting `effective_to` from null to a date, by the supersede command. A rate change is a new policy. | ubiquitous | RNT-03, §5.1 #9 | v1 |
| RF-006 | When a rate or deposit is entered in rupees, the system shall accept at most two decimals and convert it exactly to paise. If there are more than two decimals, then it shall reject with `VALIDATION_FAILED` and never round the input. | unwanted | FIN-01, RNT-03 | v1 |

### 4.2 Price preview

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| RF-007 | The system shall provide `pricing.preview` as a pure read: no write, no side effect, the same result for the same inputs and the same policy set, scoped to the caller's organization. It shall require `finance.read` (any scope). | ubiquitous | RNT-01, RNT-03 | v1 |
| RF-008 | When a rental preview is requested with a start date, end date, rate basis and lines, the system shall return per line: asset model, rate, billable periods, subtotal, and the expected deposit, plus the total and the id and version of each policy used. It shall use the policy effective on the rental's start date (GP-001). For a `monthly` line it shall also return `schedule[]`, one item per billing period: `{seq, start, end, amount_paise, posts_on}`, built by the rule of RBS-002 (period i starts on `addMonths(start, i−1)` counted from the original start); the line subtotal and the total stay as they are and equal the sum of `schedule[]` (RBS-009). Daily and weekly lines return no `schedule[]`. (amended 2026-10-29, Wave 7) | event | RNT-01, RNT-03, RNT-13 | v1 |
| RF-009 | The system shall bill whole periods only (H-17), computed from org calendar dates: daily = end − start + 1 days; weekly = ⌈days ÷ 7⌉; monthly = the smallest number of calendar months, counted from the start date with end-of-month clamping, that covers the end date. The minimum is 1 period. A return or other instant shall first be converted to an org date in the org timezone. Worked examples are in [Appendix C](#appendix-c-billable-periods-and-rounding). The period calculation shall be a pure function in `packages/domain` with no framework, database or clock import, so the public quote calculator can import the same code (MKT §5.z). (amended 2026-10-29, Wave 7) | ubiquitous | RNT-03, §5.1 #8, H-17 | v1 |
| RF-010 | The system shall compute every amount with integer (bigint) paise arithmetic and no floating point. Rate × periods is exact. The only rounding is the late-fee percentage (RF-013): half-up to whole paise, once, at the end, and the breakdown shall mark that row "rounded". | ubiquitous | FIN-01, §5.1 #9 | v1 |
| RF-011 | If any line has no policy effective for its model and basis on the date, then `pricing.preview` shall fail with `NO_PRICE_POLICY` naming the lines, and shall return no partial total. | unwanted | RNT-03 | v1 |
| RF-012 | When an extension preview is requested for a rental line with a new end date, the system shall return the old periods, new periods and the delta (new − old) × the rate stored in the line's snapshot (RF-016). The delta may be negative (a shortened rental). For a `monthly` line it shall also return `added[]` and `removed[]` in the shape of `schedule[]` (RF-008): added periods continue the schedule from its anchor, so the first added period starts on the next period boundary (RBS-018); removed periods are the unposted periods past the new count (RBS-020). The old periods, new periods and delta stay as they are. (amended 2026-10-29, Wave 7) | event | RNT-06, FIN-02, RNT-13 | v1 |
| RF-013 | When a late preview is requested for a line past its contractual end date, the system shall return the late periods (whole periods in the line's basis after the contractual end date, up to the return date or "today" in org tz), and the estimate = periods × rate × `late_fee_bp` ÷ 10000, with qualifier `estimated`. | event | FIN-02, H-18 | v1 |
| RF-014 | When a service-charge preview is requested, the system shall echo the typed amount in paise, mark it `estimated`, and return the approval evaluation for "charges and fees" (point on or off, threshold met or not, policy version) using the shared function SA-032. The server decides again on submit. | event | FIN-02, ACT-04 | v1 |
| RF-015 | Where the preview was shown to the user, the system shall give it a `preview_hash` over the inputs and the resolved policy ids and rates. When `rental.reserve` carries a hash that no longer matches a fresh computation (for example a policy changed between draft and reserve), the system shall reserve nothing, respond `409 PRICE_CHANGED` with the new preview and the delta, and let the operator accept it by re-sending with the new hash. | optional | RNT-01, RNT-03 | v1 |
| RF-016 | When `rental.reserve` commits, the system shall store a price snapshot per line (policy id, rate, basis, periods, `late_fee_bp`, expected deposit). For a `monthly` line the snapshot shall also store `schedule_rule` = `monthly_anchor_v1`, the anchor date (the line's start date) and the period count k, which `generateSchedule` reads in the same transaction (RBS-002, RBS-005). Later policy changes shall not alter the snapshot, the schedule or any posted charge. Extension and late previews use the snapshot. (amended 2026-10-29, Wave 7) | event | RNT-03, RNT-06, RNT-13 | v1 |

### 4.3 Ledger, rent and money commands

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| RF-017 | The system shall record money in one append-only ledger (vocabulary §10) with `amount_paise` as a `bigint` greater than 0, the entry type deciding the sign. `UPDATE` and `DELETE` shall be revoked. A correction shall be a `reversal` entry that references the entry it reverses, with a reason code and the actor (GP-033). | ubiquitous | FIN-01, §5.1 #9 | v1 |
| RF-018 | Rent is owed from the contract start date (H-25). The system shall post rent from the snapshot through the domain function `postRentCharges`: for a `monthly` line, one `charge_posted` entry of kind `rent` **per billing period** (RBS-010), with `effective_from` = the period start date and a link to the period; for a `daily` or `weekly` line, one `charge_posted` entry of kind `rent` per line, with `effective_from` = the line's start date. `rental.reserve` shall post in its own transaction only the periods (or daily and weekly lines) whose start date is today or earlier in the org timezone; the rest are posted by the job of RF-056. `rental.reserve` for a future start date posts nothing. `rental.cancel` before the start date posts nothing and needs no reversal; the periods are superseded with reason `cancelled` (RBS-023). After the start date and before any line is dispatched, `reverseRentCharges` shall post one full `reversal` of each live rent charge (unique per charge) and supersede the periods that have no charge; RF-058 applies when a charge is on a tax invoice. When an approved extension changes dates (EXN-042, SA-031), `postExtensionDelta` shall act in the approval's transaction: for a `daily` or `weekly` line, it posts `charge_posted` kind `extension` for a positive delta or a partial `reversal` of the rent entry for a negative delta, with `effective_from` = the day after the old end date; for a `monthly` line, it calls `rescheduleLine` (RBS-018..020), where a positive delta adds periods of kind `extension`, each posted on its own start date (in the approval's transaction when that date is today or earlier), and a negative delta supersedes unposted periods and posts no partial reversal. A zero delta, or a monthly date change inside the last period (RBS-019), posts nothing. (amended 2026-10-29, Wave 7: RF-C3, RF-C4, RF-C5) | event | RNT-03, RNT-06, FIN-01, RNT-13 | v1 |
| RF-019 | The system shall make every money command (`pricePolicy.*`, `charge.*`, `payment.*`, `invoice.*`) online-only with a client-generated `command_id` (CMD-004, CMD-010). A retry with the same `command_id` shall return the stored result and write nothing new. Natural-key constraints (RF-025, RF-032, RF-036) shall hold even if a client sends a new `command_id`. | ubiquitous | §5.1 #7, FND-04 | v1 |
| RF-020 | The system shall label every amount shown with one qualifier: `billed` (a posted charge), `collected` (a recorded payment), `estimated` (a derived late estimate or a charge awaiting approval), or `scheduled` (a billing period of a `monthly` line that has no charge yet, RBS-030). It shall never write an `estimated` or `scheduled` amount to the ledger, and shall never count either in the net, the amount due, the receivables or any total. (amended 2026-10-29, Wave 7: RF-C8) | ubiquitous | FIN-01, FIN-02, H-18, RNT-13 | v1 |
| RF-021 | If `charge.propose` targets a rental that is `draft` or `cancelled`, then the system shall reject it with `INVALID_TRANSITION`. Charges are allowed on `reserved`, `active`, `partially_returned` and `completed` rentals. | unwanted | FIN-02 | v1 |

### 4.4 Charges

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| RF-022 | The system shall give every charge a kind (`rent`, `extension`, `late_fee`, `damage`, `missing_accessory`, `service`, `tax`), a non-null `rental_id`, and a customer taken from that rental. `late_fee` also links a rental line. `damage` and `missing_accessory` link a discrepancy or a confirmed inspection finding. `service` may link an action. A `rent` or `extension` charge of a `monthly` line links its billing period (`billing_period_id`); every charge carries `effective_from`, the org date the amount is owed from (Appendix B). A `tax` charge links one tax invoice and is posted only inside `taxInvoice.issue` (PTI-017), with approver `system` and reason `tax_invoice_issued`; it is never proposed or approved through `charge.*`. When one tax invoice covers lines of more than one rental, the system shall post one `tax` charge per rental, each equal to the tax of that rental's lines, so that `rental_id` stays non-null. (amended 2026-10-29, Wave 7: RF-C7, PTI §5.z) | ubiquitous | FIN-02, FIN-11, RNT-13 | v1 |
| RF-023 | When `charge.propose` is submitted by a user with `charge.propose`, the system shall create the charge `proposed` with amount, estimate (if derived), a reason code when the amount differs from the estimate, and the policy version and result of the "charges and fees" evaluation (SA-022). Where approval is not required (point off or below the threshold), the system shall post the charge at once with approver `system` and an auto-approval reason (SA-023). | event | FIN-02, ACT-04, H-18 | v1 |
| RF-024 | If a `damage` or `missing_accessory` charge has no linked discrepancy, or links a finding that is not `confirmed`, or a link on another rental, then the system shall reject it with `CHARGE_LINK_REQUIRED`. | unwanted | FIN-02, §5.1 #4 | v1 |
| RF-025 | If a discrepancy or finding already has a live charge (`proposed` or posted and not reversed), or a pending or approved deposit adjustment (GP-031) for the same item, then the system shall reject a second charge with `CHARGE_DUPLICATE_LINK`. Money shall never be recovered twice for one item. | unwanted | FIN-02, FIN-03 | v1 |
| RF-026 | When `charge.approve` is submitted, the system shall reject it with `FORBIDDEN` (reason `separation_of_duties`) if the caller proposed the charge, except under the solo-owner exception of WSP-053..055: the caller is an `owner` and the only active member who can approve this charge (pending invites do not count), evaluated inside the transaction with the memberships locked. An eligible solo owner without `soloApproval` gets `FORBIDDEN` with `solo_eligible: true`; with `soloApproval { reason, confirmed: true }` (reason 10 to 200 characters) the approval proceeds and is recorded with `self_approved = true`, the reason and eligible count 1 (WSP-054). A reason outside 10 to 200 characters returns `VALIDATION_FAILED`. Otherwise it shall, in one transaction, set the charge posted and insert exactly one `charge_posted` entry (unique per charge), recording approver, time and policy version. (amended 2026-10-29, Wave 7; D-1, H-31) | event | ACT-04, WSP-024, §5.1 #5 | v1 |
| RF-027 | When `charge.reject` is submitted with a reason code, the system shall move a `proposed` charge to `rejected` and post nothing. The proposer may reject their own charge (a withdrawal). A charge that is already posted or rejected shall answer `INVALID_TRANSITION`. | event | ACT-04 | v1 |
| RF-028 | When `charge.reverse` is submitted by a user with `charge.reverse` for a posted charge with a reason code, the system shall insert one `reversal` entry for the full amount (unique per charge) and mark the charge reversed. If it is already reversed, the system shall answer `ALREADY_REVERSED`. `rent` and `extension` charges may be reversed this way; reversing a period charge leaves its billing period `reversed` (derived, RBS-007 and RBS-027; no extra write). If the charge is on a tax invoice (PTI-019), or is a `tax` charge, then the system shall reject with `CHARGE_ALREADY_INVOICED` naming the invoice and write nothing; the correction is a credit note (RF-059). (amended 2026-10-29, Wave 7: RF-C11, PTI §5.z) | event | FIN-01, §5.1 #9 | v1 |
| RF-029 | The system shall have no code path from an AI result, a vendor update, a capability link or a `system` actor to `charge.propose`, `charge.approve` or `payment.record`. An AI suggestion may only prefill a form that a human submits. Besides the money commands of §5 and the deposit commands of rental-golden-path, the only paths that post a ledger entry are these, and none of them calls `charge.propose`, `charge.approve` or `payment.record`: `postRentCharges` called by `rental.reserve`, by the scheduled job `billing.postDuePeriods` (actor `system`, reason `scheduled_period`, terms agreed at reserve or extension approval, RBS-014) and by the human command `billing.period.repost` (RBS-028); `reverseRentCharges` inside the human command `rental.cancel`; `postExtensionDelta` inside an approved extension; the `tax` charge inside the human command `taxInvoice.issue` (PTI-017, PTI-026); and `postCreditNote` inside the human command `creditNote.approve` (RF-059). (amended 2026-10-29, Wave 7: RF-C12) | ubiquitous | §5.1 #4, §6 AI never commits | v1 |

### 4.5 Payments

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| RF-030 | When a user with `payment.record` submits `payment.record` with customer (or rental, from which the customer follows), `amount_paise` > 0, method (`upi`, `neft`, `cash`, `cheque`), reference, `received_on` (an org date, not in the future) and an optional note of at most 200 characters, the system shall insert one `payment_recorded` entry and return the new balance for the caller's scope. A user without full-ledger scope shall name a rental. | event | FIN-01, FIN-05 | v1 |
| RF-031 | The system shall require a reference for `upi`, `neft` and `cheque` and make it optional for `cash`. It shall normalize a reference (trim, upper-case, remove inner spaces; at most 35 characters from A–Z, 0–9, `-`, `/`). A format that differs from the usual shape (12 digits for a UPI reference, 16 characters for a NEFT UTR, 6 digits for a cheque number) shall only warn, never block. | ubiquitous | FIN-05 | v1 |
| RF-032 | If the normalized reference with the same method already exists in the organization on a payment that is not fully reversed, or on a deposit entry (GP-029), then the system shall reject the command with `409 DUPLICATE_PAYMENT_REFERENCE`, naming the earlier entry. The caller may re-send with `acknowledge_duplicate` set, which records the link to the earlier entry. A transaction-level advisory lock on (organization, method, reference) shall serialize concurrent attempts. | unwanted | FIN-05, §5.1 #7, §5.2 #10 | v1 |
| RF-033 | When `payment.record` arrives again with a `command_id` already processed, or concurrently with the same `command_id`, the system shall return the stored result and commit at most one entry (CMD-010, CMD-012). The posting function shall take a `source` and an `idempotency_key` (`manual` and the `command_id` here), unique per organization, so that a later provider callback repeated any number of times cannot post twice. | unwanted | §5.1 #7, §5.2 #10, FIN-07 | v1 |
| RF-034 | When a payment is smaller than the amount due, the system shall record it as a partial payment and reduce the amount due by exactly that amount. | event | FIN-05 | v1 |
| RF-035 | If a payment is larger than the amount due in its scope (the rental's due if a rental is named, else the customer's), then the system shall reject it with `OVERPAYMENT_NEEDS_CONFIRMATION` and the excess, unless `acknowledge_overpayment` is set. Once acknowledged, the excess shall remain in the customer balance as credit. The system shall not refund credit in P0. | unwanted | FIN-05 | v1 |
| RF-036 | When `payment.reverse` is submitted by a user with `payment.reverse` with a reason code, the system shall insert one `reversal` entry for the full payment amount (unique per payment), and keep the original payment visible. If it is already reversed, the system shall answer `ALREADY_REVERSED`. The reference shall be free to use again. Partial reversal is not supported. | event | FIN-01, §5.1 #9 | v1 |
| RF-037 | When the reversed payment funded customer credit (the balance was below zero at any point after it), the system shall still reverse the full amount, remove that credit first, show the resulting amount due, and warn in the confirmation before the user commits. It shall not block the reversal. | event | FIN-05, §5.1 #9 | v1 |

### 4.6 Balance, statement and receivables

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| RF-038 | The system shall compute a customer's net as posted charges − recorded payments, adjusted by their reversals (a reversed charge subtracts, a reversed payment adds). Amount due = max(net, 0). Credit = max(−net, 0). Estimated and scheduled amounts are reported apart and never enter the net (RF-020, RBS-031). Deposit entries are not part of the net (shown separately, GP-029..033). The formula does not change for Wave 7: a `tax` charge counts like any posted charge, and a credit-note reversal (RF-059) counts like any charge reversal. (amended 2026-10-29, Wave 7: RF-C8, PTI §5.z) | ubiquitous | FIN-01, FIN-05 | v1 |
| RF-039 | When a user with full-ledger `finance.read` opens a customer statement, the system shall list every source entry in a date range with date, type, qualifier, reference, linked rental, amount, running net, and a "Reversed" marker on reversed entries, newest first, with the opening net for the range. A `rent` or `extension` entry of a billing period shall show the period ("Rent, 1–30 Nov"). Scheduled periods of the customer's open rentals shall be listed in a separate "Scheduled" group with qualifier `scheduled`, outside the running net (RBS-030). (amended 2026-10-29, Wave 7: RF-C8, RF-C9) | event | FIN-01, FIN-05, RNT-13 | v1 |
| RF-040 | The system shall assign each ledger entry to the org-timezone calendar date of its posting (`posted_on`) and use that date for ranges and month totals. An entry posted at 2026-10-31T19:00Z (1 Nov, 00:30 IST) shall appear in November. | ubiquitous | §5.1 #8 | v1 |
| RF-041 | The system shall provide a basic receivables list for owners: customers with an amount due > 0, with due, estimated, last payment date and open rentals, sorted by amount due, searchable by customer. It shall have no aging buckets (P1). | ubiquitous | FIN-05 | v1 |
| RF-042 | When a statement PDF is requested, the system shall render labels in the customer's preferred locale (fallback: org default, then `en-IN`; H-24), with amounts in `en-IN` grouping and Latin digits, the header "Statement of account, not a tax document", and shall store nothing. The user may switch to `en-IN` for their own reading. | event | FIN-05, H-24 | v1 |
| RF-043 | The system shall serve ledger, statement and receivables reads online only, shall not place ledger, payment or charge tables in any sync bucket, and shall show a "needs connection" state when offline. | ubiquitous | FIN-01, §9.2 | v1 |

### 4.7 Draft invoices

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| RF-044 | When `invoice.createDraft` is submitted for one customer (and optionally one rental) with a selection of **posted** charges, the system shall store an immutable draft snapshot: customer and billing details as of now, the lines, their amounts, return status per line, total, and state `draft`. It shall exclude `estimated` amounts, proposed charges and deposits. If nothing postable is selected, it shall reject with `INVOICE_EMPTY`. `UPDATE` and `DELETE` on a draft are revoked; a changed bill is a new draft. A draft line for a billing-period charge shall carry the period start and end dates and the label "Rent, {start}–{end}" (or "Extension, {start}–{end}"). The command may arrive with one charge id pre-selected from the schedule (RBS-029, RBS-S01); it is a normal selection and the rules above still apply. (amended 2026-10-29, Wave 7: RF-C10) | event | FIN-04, RNT-13 | v1 |
| RF-045 | The system shall number each draft from a per-organization counter inside the creating transaction, as a configurable prefix plus a zero-padded number, never reuse a number, and leave no gap when the transaction rolls back. Changing the prefix shall affect new drafts only. | ubiquitous | FIN-04 | v1 |
| RF-046 | When the rental is partially returned, the system shall still list all its posted charges, shall show each line as "Returned {date}" or "Not returned yet" as of the snapshot, shall not mark the rental complete, and shall not release or adjust any deposit. | event | FIN-04, §5.1 #6 | v1 |
| RF-047 | When `invoice.renderPdf` is submitted, the system shall render the snapshot to a PDF in the chosen locale (default: customer's preferred), with the template's enabled fields. It shall mark the file DRAFT with a header, a watermark and a footer on every page, saying "Draft, not a tax invoice" in the versioned, human-translated legal text of that locale. It shall record the locale, legal-text version, template version and file hash. If no approved translation of the legal text exists, it shall use the `en-IN` text. Fonts for all seven scripts shall be embedded. | event | FIN-04, H-24 | v1 |
| RF-048 | The system shall compute no tax on a draft invoice: no GST lines, rates, e-invoice or IRN. A customer or organization GSTIN is printed only when stored and enabled in the template. The PDF shall state that amounts are shown without tax and statutory invoicing is done in the owner's accounting tool. Tax is computed only by the tax-invoice path of payments-and-tax-invoices while the platform flag `tax_invoicing` is on (PTI-001, PTI-017); a draft is never relabelled or edited into a tax invoice (PTI-002). (amended 2026-10-29, Wave 7: PTI §5.z) | ubiquitous | FIN-04, PRD §1.4 | v1 |
| RF-049 | When `invoiceTemplate.update` is submitted by a user with `invoiceTemplate.manage`, the system shall save a new template version with typed toggles (logo, address, organization GSTIN, customer GSTIN, billing address, rental reference, serial numbers, bank or UPI details, balance summary), bank details, a terms text of at most 500 characters, and the number prefix (at most 8 characters, A–Z, 0–9, `-`). The organization GSTIN toggle prints the GSTIN from the org tax profile (PTI-003) when one is stored; with no profile GSTIN the toggle is disabled with a reason. (amended 2026-10-29, Wave 7: PTI §5.z) | event | FIN-04 | v1.x |

### 4.8 Authorization, isolation, audit, visibility

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| RF-050 | The system shall check permission and scope on the server first for every command and read in §5 (CMD-008), isolate all rows by `org_id` with forced row-level security, answer another organization's ids with `404 NOT_FOUND`, and write an append-only audit entry for every command, including denied attempts. | ubiquitous | §9.2, FND-06 | v1 |
| RF-051 | While a user has `finance.read` scoped to rental level, the system shall return only that rental's charges, estimates, payments and due, and no customer-level balance, statement, receivables, other rental's figures or policy list. Hidden figures shall be hidden, never shown as zero (SA-054). Warehouse and technician shall get no money fields. | state | §9.2, FIN-01 | v1 |

### 4.9 UI behaviour

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| RF-052 | When the record-payment form opens, the UI shall create one `command_id` and keep it across retries of that same form, disable "Record" while the request is pending, and create a new id only after the user edits an amount, method or reference. It shall show the duplicate and overpayment prompts inline, and the balance after the payment. The amount defaults and the primary label follow RF-062. (amended 2026-10-30, design) | event | FIN-05, §5.1 #7 | v1 |
| RF-053 | Before `payment.reverse` or `charge.reverse`, the UI shall use `ConfirmDangerous` with the consequence text (balance after, and credit removed where it applies) and require a reason code. | event | FIN-01 | v1 |
| RF-054 | While offline, the UI shall disable every money command with `common.offline.needsConnection`, show reads as unavailable (RF-043), and on mobile show only read-only views for owners. Mobile shall have no control that invokes a command of this spec (price policy, charge, payment, invoice): in v1 **charge approval stays on the web** (RF-S08, RF-061), and a pending charge never appears in mobile Today's "Needs your approval" (HOM-055). The phone's approvals in v1 are action approvals (SA-S04) and deposit deductions (GP-S13, `deposit.adjust.approve`, owned by rental-golden-path, online-only, GP-077) only. Mobile charge approval is a v1.x candidate (RF-OQ-13). (amended 2026-12-01, integration) | state | §3.4, H-10 | v1 |
| RF-055 | The UI shall show estimated amounts, and scheduled amounts (RF-020), each in its own group ("Estimated", "Scheduled") apart from billed and collected, never inside a total or the amount due (amended 2026-10-29, Wave 7: RF-C8), and every invoice screen and PDF preview shall show the persistent marker "DRAFT, not a tax invoice" using icon and text. The groups appear in the one "ledger sum" layout of RF-060, and every total carries its GST status (RF-064). (amended 2026-10-30, design) | ubiquitous | FIN-02, FIN-04 | v1 |
| RF-056 | While a line's rental is `reserved`, `active`, `partially_returned` or `completed`, the system shall run the scheduled job `billing.postDuePeriods` (RBS-010, ADR-0010) as the start-date job. For a `monthly` line that is not `released`, it calls `postRentCharges(period)` for every live billing period with no live charge whose start date has been reached in the org timezone, idempotent per period (natural key: period id and attempt, at most one live charge per period, RBS-011); for a returned line it posts only periods whose start date is on or before the return date and supersedes the rest (RBS-021). For a `daily` or `weekly` line it calls `postRentCharges(line)` once the line's start date is reached and the line has no rent entry, idempotent per line (natural key: line and kind `rent`). A handover before or after the start date, offline or online, shall neither post rent nor move it, and the job shall retry until it succeeds. `postRentCharges` is a domain function, not `charge.propose`, so RF-029 still holds. (amended 2026-10-29, Wave 7: RF-C6) | state | RNT-03, FIN-01, H-25, RNT-13 | v1 |
| RF-057 | The system shall expose three online reads for the Home exception rows, with no side effects (RF-043): `charges.pendingApproval`, which returns the proposed charges (and nothing else) that the viewer may approve under `charge.approve` and did not propose, **and also the charges the viewer proposed when the viewer is solo-eligible for them** (an `owner` who is the only active member who can approve that charge under Appendix A and the approval policy, pending invites not counted; WSP-053, D-1, H-31), as `{charge_id, kind, rental_id, since, solo_eligible}` for exception X02, with `solo_eligible = true` only on that second kind of row, and with amounts only where the viewer holds the matching `finance.read` scope (SA-054). Solo eligibility in this read is evaluated at read time without locks and is a display hint only: `charge.approve` re-evaluates it inside the decision transaction with the memberships locked (RF-026, WSP-055), so a row listed as solo-eligible may still be answered `FORBIDDEN` without `solo_eligible` if a second approver has joined (amended 2026-12-01, integration); and `finance.receivables.summary`, which returns the customer count and the total of billed amounts due, excluding estimated amounts (RF-055), for exception X19 and for `finance.read` full only; and `billing.periodsNotPosted`, which returns the live billing periods flagged by RBS-017 (start date at least one full day in the past, no live charge, line not `released`) as `{rental_id, line_id, period_seq, period_start, since}` with no amount, for exception X22 ("Rent not posted") and for `finance.read` full only. (amended 2026-10-29, Wave 7: RF-C13) | ubiquitous | FIN-05, RPT-01, RNT-13 | v1 |

### 4.10 Invoiced charges and credit notes (added 2026-10-29, Wave 7)

From [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md) §5.z. A charge on a tax invoice is corrected only by a credit note; this keeps the issued invoice and the ledger in step without editing either.

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| RF-058 | If `rental.cancel` would make `reverseRentCharges` reverse a live `rent` or `extension` charge that is on a tax invoice (PTI-019), then the system shall reverse nothing, supersede nothing, leave the rental state unchanged, and answer `CHARGE_ALREADY_INVOICED` naming the invoice, with the copy "Issue a credit note first". A charge that a credit note has fully reversed (RF-059) is already `reversed` and is skipped, so the cancel can then succeed. | unwanted | FIN-01, FIN-11, §5.1 #9 | v1 |
| RF-059 | The system shall provide the domain function `postCreditNote(creditNoteId)`, called only inside the human command `creditNote.approve` (PTI-022, PTI-024). In that transaction it shall post one `reversal` per credited line against the original charge and one for the credited tax against the `tax` charge, each referencing the entry it reverses and the credit note, with any amount above zero. A database check shall keep the sum of reversals of one entry at or below its amount. A charge shall become `reversed` only when its reversals reach its full amount. The one-reversal-per-charge rule of RF-028 applies to `charge.reverse` only; credit-note reversals are unique per credit-note line and entry. The function shall not be reachable from AI, vendor, link or `system` paths (RF-029). | event | FIN-01, FIN-11, §5.1 #9 | v1 |

### 4.11 Design changes (2026-10-30)

From [spec-change-list](../../design/spec-change-list.md) SC-RF-01…05. They change layout, entry points and copy only. The ledger stays append-only, deposits stay out of the balance, estimated amounts never enter the due (H-18), and no command, error code or permission key is added.

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| RF-060 | The rental money panel (RF-S09) and the customer statement (RF-S04) shall use one "ledger sum" layout: first the line "Due now ₹X = Billed − Collected", then grouped lines in this order: Billed, Collected, Estimated ("not in due"), Scheduled ("not in due"), and Deposit ("not part of the balance"). On the rental money panel "Record payment" is a secondary action; on the statement it is the primary action. The grouping, qualifiers and balance formula are those of RF-020, RF-038 and RF-055. | ubiquitous | FIN-01, FIN-05 | v1 |
| RF-061 | When a user opens a charge for review from a Home approval row (HOM-S01) or from the rental money panel, the system shall show the charge review (RF-S08) as a side sheet over that page. The route `/finance/charges/:chargeId` shall stay and open the same review as a full page for links. The rules of RF-026 (proposer cannot approve; the solo-owner exception with its reason) and RF-027 apply unchanged, and the server decides. Closing the sheet returns the user to the page underneath with the position kept. | event | ACT-04, WSP-024, §5.1 #5 | v1 |
| RF-062 | When the record-payment form (RF-S05) opens, the amount shall default to a chip "Full due ₹X" (the due in the form's scope, RF-035) with an "Other amount" option; the method shall be a segmented control (UPI, NEFT, cash, cheque); and the primary action shall repeat the amount ("Record ₹1,20,000.00"). The form shall still show the duplicate-reference and overpayment prompts (RF-031, RF-032, RF-035) and keep one `command_id` per form (RF-052). | event | FIN-05 | v1 |
| RF-063 | The system shall show price policies (RF-S01, RF-S02) under Settings → Rates and deposits at `/settings/rates`, not under Finance. The Finance sidebar item shall list money that moves (receivables, statements, invoices); the rules live in Settings. The gate is `pricePolicy.manage` (the owner always; operations while the organization setting of WSP-064 is on, RF-065), with the 403 variant of SHL-018 for others (amended 2026-12-01, founder-accepted), and policies are still superseded, never edited or deleted (RF-003). | ubiquitous | RNT-03, FIN-01 | v1 |
| RF-064 | The UI shall show the GST status beside every total it prints: the previewed total (`rf.preview.total`), the rental due, the statement tiles Billed and Due, the receivables total and the draft invoice total. A total that contains no `tax` charge reads "excl. GST"; a total that includes a posted `tax` charge (RF-038) reads "incl. GST". The UI shall never show a bare total that could be either. The draft invoice total stays "Total (no tax)" (RF-048). | ubiquitous | FIN-01, FIN-04 | v1 |
| RF-065 | While a user with `org.settings.manage` (owner) views Settings → Rates and deposits (RF-S01), the system shall show the switch "Operations can set rates" (`wsp.settings.opsRates.label`), off by default, with its helper text and a status line. Changing it shall send `org.settings.update` (WSP-064) and apply at the next permission check (WSP-065). A user who holds `pricePolicy.manage` only through the setting (operations) shall see RF-S01 with "Add rate" and "Change rate" but no switch, and shall lose them when the owner turns it off. The UI shall decide every control from `can()`, never from a role name. (amended 2026-12-01, founder-accepted) | state | RNT-03, FIN-01 | v1 |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md). Every money command is **online-only** and carries a `command_id` (RF-019). Reads are served online (RF-043).

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `pricePolicy.create` | online-only | `pricePolicy.manage` | New open-ended policy | `POLICY_WINDOW_OVERLAP`, `VALIDATION_FAILED` | RF-001..003, RF-006 |
| `pricePolicy.supersede` | online-only | `pricePolicy.manage` | Old policy ends the day before; new policy starts | `POLICY_WINDOW_OVERLAP`, `POLICY_DATE_INVALID`, `STALE_STATE`, `VALIDATION_FAILED` | RF-003..006 |
| `charge.propose` | online-only | `charge.propose` | Charge `proposed`; or posted at once under policy | `CHARGE_LINK_REQUIRED`, `CHARGE_DUPLICATE_LINK`, `INVALID_TRANSITION`, `VALIDATION_FAILED` | RF-021..025, RF-029 |
| `charge.approve` (optional input `soloApproval { reason, confirmed }`, amended 2026-10-29, Wave 7) | online-only | `charge.approve` (not proposer, or solo-owner exception WSP-053) | One `charge_posted` entry (billed); a solo approval is flagged `self_approved` | `FORBIDDEN` (`separation_of_duties`; detail `solo_eligible`), `INVALID_TRANSITION`, `STALE_STATE`, `VALIDATION_FAILED` (solo reason length) | RF-026 |
| `charge.reject` | online-only | `charge.reject` (proposer may withdraw) | Charge `rejected`; nothing posted | `INVALID_TRANSITION`, `STALE_STATE`, `VALIDATION_FAILED` | RF-027 |
| `charge.reverse` | online-only | `charge.reverse` | One `reversal` entry; charge reversed | `ALREADY_REVERSED`, `CHARGE_ALREADY_INVOICED` (Wave 7, PTI-019), `INVALID_TRANSITION`, `VALIDATION_FAILED` | RF-028 |
| `payment.record` | online-only | `payment.record` (rental required without full-ledger scope) | One `payment_recorded` entry (collected) | `DUPLICATE_PAYMENT_REFERENCE`, `OVERPAYMENT_NEEDS_CONFIRMATION`, `VALIDATION_FAILED`, `FORBIDDEN` | RF-030..035 |
| `payment.reverse` | online-only | `payment.reverse` | One `reversal` entry for the full amount | `ALREADY_REVERSED`, `VALIDATION_FAILED` | RF-036, RF-037 |
| `invoice.createDraft` | online-only | `invoice.manage` (one rental when scoped) | Immutable draft snapshot with a number | `INVOICE_EMPTY`, `VALIDATION_FAILED` | RF-044..046 |
| `invoice.renderPdf` | online-only | `invoice.manage` | A PDF file linked to the draft | `NOT_FOUND`, `VALIDATION_FAILED` | RF-047, RF-048 |
| `invoiceTemplate.update` | online-only | `invoiceTemplate.manage` | New template version and prefix | `VALIDATION_FAILED` | RF-045, RF-049 |

Reads (not commands, online only, no side effects):

| Read | Permission | Used by | Requirements |
|---|---|---|---|
| `pricing.preview` | `finance.read` (any scope) | GP-001 and GP-040 (rental), EXN (extension delta), RF-S07 (late and service), RBS-S06 (`schedule[]`, `added[]`, `removed[]`) | RF-007..014 |
| `finance.customerBalance(customerId)` | `finance.read` (full) | customers CUR-027, RF-S03, RF-S04 | RF-038 |
| `finance.statement(customerId, range)` | `finance.read` (full) | RF-S04 | RF-039, RF-040 |
| `finance.statementPdf(customerId, range, locale)` | `finance.read` (full) | RF-S04 | RF-042 |
| `finance.receivables(query)` | `finance.read` (full) | RF-S03 | RF-041 |
| `finance.rentalMoney(rentalId)` | `finance.read` (rental scope or full) | RF-S09 | RF-051 |
| `charges.pendingApproval` | `charge.approve` (viewer-filtered: not own proposals, except own proposals the viewer is solo-eligible for, flagged `solo_eligible`; amended 2026-12-01, integration) | Home exception X02 | RF-057 |
| `finance.receivables.summary` | `finance.read` (full) | Home exception X19 | RF-057 |
| `billing.periodsNotPosted` (Wave 7) | `finance.read` (full) | Home exception X22 | RF-057 |

Domain functions that other specs call inside their own transactions (not commands): `postRentCharges`, `reverseRentCharges`, `postExtensionDelta` (RF-018, RF-058); `priceSnapshot` (RF-016); `postCreditNote` (RF-059, called by `creditNote.approve`). Jobs: `billing.postDuePeriods` (RF-056; owned by recurring-billing-and-swaps, ADR-0010). Called from here: `rescheduleLine` (RBS-018..020) from `postExtensionDelta`.

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, online-only | `pricePolicy.create`, `pricePolicy.supersede`, `charge.propose`, `charge.approve`, `charge.reject`, `charge.reverse`, `payment.reverse`, `invoice.createDraft`, `invoice.renderPdf`, `invoiceTemplate.update`. (`payment.record` is already registered online-only.) The read `pricing.preview` is already reserved in vocabulary §13; add the `finance.*` reads of §5. |
| CMD §5.2 errors | `409 POLICY_WINDOW_OVERLAP` (`rf.error.policyOverlap`) · `422 POLICY_DATE_INVALID` (`rf.error.policyDateInvalid`) · `422 NO_PRICE_POLICY` (`rf.error.noPolicy`) · `409 PRICE_CHANGED` (`rf.error.priceChanged`) · `409 DUPLICATE_PAYMENT_REFERENCE` (`rf.error.duplicateReference`) · `409 OVERPAYMENT_NEEDS_CONFIRMATION` (`rf.error.overpayment`) · `409 ALREADY_REVERSED` (`rf.error.alreadyReversed`) · `409 CHARGE_DUPLICATE_LINK` (`rf.error.chargeDuplicateLink`) · `422 CHARGE_LINK_REQUIRED` (`rf.error.chargeLinkRequired`) · `422 INVOICE_EMPTY` (`rf.error.invoiceEmpty`). `FORBIDDEN` with reason `separation_of_duties` reuses `sa.error.selfApproval`. |
| Permission keys | New: `pricePolicy.manage`, `charge.propose`, `charge.approve`, `charge.reject`, `charge.reverse`, `payment.reverse`, `invoice.manage`, `invoiceTemplate.manage`. Existing and unchanged: `finance.read`, `payment.record`. Defaults in [Appendix A](#appendix-a-finance-permission-defaults). |
| `_vocabulary.md` | See §5.z |
| Approval policy | Uses the existing WSP-023 point "charge/fee". No new point. |
| Wave 7 (2026-10-29) | No new command, error code or permission key of its own. Uses `CHARGE_ALREADY_INVOICED` (PTI §5.x) on `charge.reverse` and `rental.cancel`; the job `billing.postDuePeriods` (RBS §5.x); the optional `soloApproval` input and `FORBIDDEN` detail `solo_eligible` on `charge.approve` (WSP §5.x). **New read for the registry:** `billing.periodsNotPosted` (online, `finance.read` full; RF-057). `charge.kind` gains `tax` and the amount qualifier gains `scheduled` (both already listed in PTI §5.z and RBS §5.x) |

### 5.y Design-system requests

- `StateBadge` groups for `charge.state` (`proposed`, `posted`, `rejected`, `reversed`), `policy window` (`scheduled`, `active`, `ended`) and `invoice` (`draft`). Each has icon and text; the invoice badge text is the legal marker and is never shortened.
- `MoneyAmount` already supports the qualifier `estimated`, `billed`, `collected` (DS-030). Request a documented `negative` display for reversals ("−₹500.00") and a `credit` sign variant that reads "Credit ₹3,000", not a negative due. No new composite.
- `PriceBreakdown` rows with a "rounded" marker (RF-010) and an old / new / delta layout for RF-015 and RF-012. If the design system prefers, this is the `FieldDiff` request already made by smart-actions (5.y), reused here.
- `DataTable` column type "money, right-aligned, tabular numerals" with sticky running-net column. Use the existing component, no new composite.

### 5.z Cross-spec asks

- **_vocabulary.md (integrator):**
  - §10: add `charge.kind`: `rent`, `extension`, `late_fee`, `damage`, `missing_accessory`, `service` (Wave 7: plus `tax`, PTI §5.z). Add `charge.state`: `proposed`, `posted`, `rejected`, `reversed`. Add `payment.method`: `upi`, `neft`, `cash`, `cheque`. Add `reversal.reason` for payments: `bounced_cheque`, `wrong_customer`, `wrong_amount`, `duplicate`, `other`; for charges: `wrong_amount`, `charged_in_error`, `customer_dispute_resolved`, `other`. Add `charge.decision_reason` (reject): `not_chargeable`, `wrong_amount`, `waived`, `withdrawn`. Add `charge.amount_reason` (amount differs from estimate): `partial_waiver`, `grace_given`, `extra_damage`, `other`.
  - §10: add `invoice.state`: `draft` (the only P0 value; FIN-10 adds issued states). Add `price_policy.window` (derived): `scheduled`, `active`, `ended`.
  - §10: state that deposit entries are excluded from the customer net (RF-038) and that `charge_posted` carries a `charge.kind`.
- **rental-golden-path:**
  - `rental.reserve` must carry the `preview_hash` and handle `409 PRICE_CHANGED` (RF-015; GP-056) and store the snapshot (RF-016). It calls `postRentCharges` only when the start date is today or earlier; otherwise rent posts from the start date by the RF-056 job (H-25). `rental.cancel` calls `reverseRentCharges` only if rent was already posted, and answers `CHARGE_ALREADY_INVOICED` when a charge it would reverse is on a tax invoice (RF-058; Wave 7).
  - GP-001 and GP-040 call `pricing.preview`. Expected deposit comes from the policy's `expected_deposit_paise` (RF-001). Confirm this is where the figure lives (RF-OQ-02).
  - Host RF-S09 (the rental money panel) in rental detail, and a "Propose charge" entry on a discrepancy and on a confirmed finding (RF-S07).
  - A discrepancy resolved `charged_via_deposit` or a pending deposit adjustment blocks a charge for it (RF-025). The resolution `found`/`written_off` does not.
  - Deposit payment references must be queryable by RF-032.
- **extensions:** call `pricing.preview` kind `extension` and `postExtensionDelta` inside the approval transaction (RF-012, RF-018). A shortened `daily` or `weekly` line posts a partial reversal, never an edit; a shortened `monthly` line supersedes unposted periods and posts nothing (Wave 7, RBS-020). Confirm the mapping (RF-OQ-03).
- **home-and-reports (Wave 7):** exception row X22 "Rent not posted" from `billing.periodsNotPosted` (RF-057, RF-C13).
- **customers (CUS):** add `preferred_locale` (one of vocabulary §14) to the customer billing contact so statements and invoices follow H-24 (RF-042, RF-047). Expose `finance.customerBalance` on the customer detail (CUR-027) and add a "Statement" link (RF-S04).
- **workspace-and-team:** add the eight new permission keys of Appendix A to A.4. Confirm "charge/fee" threshold defaults (RF-OQ-04). `finance.read` scoped for operations means rental-level amounts (RF-051).
- **app-shell:** Finance sidebar item opens RF-S03 at `/finance` with sub-routes in §6.1. No mobile Finance tab; mobile reaches RF-S04 from customer detail.
- **smart-actions:** `charge.*` reuses SA-032 for the approval function. A service charge may link an action; SA-054 cost hiding applies.
- **service-and-replacement:** proposes service charges through `charge.propose` kind `service`; a vendor's reported cost never creates a charge (RF-029).
- **notifications:** no finance notice types in P0. Do not add one without a spec change.
- **design-system:** the requests in §5.y.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. Web has **Finance** in the sidebar (owner). Mobile has no Finance tab; owners reach the statement from customer detail and the money panel from rental detail.

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| RF-S01 | Price policies | W | Settings → Rates and deposits: `/settings/rates` (moved from Finance → Pricing, RF-063) | owner; operations while the setting of WSP-064 is on (amended 2026-12-01, founder-accepted) | Add rate | Sidebar Settings; asset model page; checklist `set_rates` (ONB-005) | RF-001..006, RF-050, RF-063, RF-065 |
| RF-S02 | Policy dialog (create / supersede) | W | Over RF-S01 | owner | Save rate | RF-S01 row or "Add rate" | RF-002..006 |
| RF-S03 | Finance home: receivables | W | `/finance` | owner | Open statement | Sidebar Finance; Home | RF-041, RF-043, RF-055 |
| RF-S04 | Customer statement | M, W | W: `/finance/customers/:customerId`. M: `Customers/:customerId/statement` | owner | Record payment (W); none (M) | RF-S03; customer detail (CUR-027) | RF-020, RF-038..043, RF-052..055, RF-060, RF-064 |
| RF-S05 | Record payment (dialog) | W | Over RF-S04 or RF-S09 | owner, operations (rental required) | Record ₹X (the amount, RF-062) | RF-S04, RF-S09 | RF-030..035, RF-052, RF-062 |
| RF-S06 | Reverse entry (dialog) | W | Over RF-S04 or RF-S09 | owner | Reverse | RF-S04 row action | RF-028, RF-036, RF-037, RF-053 |
| RF-S07 | Propose charge (dialog) | W | Over rental detail, discrepancy, finding | owner, operations | Propose charge | RF-S09 "Propose charge"; discrepancy and finding rows | RF-013, RF-014, RF-021..025 |
| RF-S08 | Charge review | W | Side sheet over Home or the rental (RF-061); `/finance/charges/:chargeId` stays for links | owner (not proposer, or solo owner) | Approve and bill | `ApprovalBanner` in RF-S09; Home pending approvals (side sheet) | RF-023, RF-026, RF-027, RF-055, RF-061 |
| RF-S09 | Rental money panel | M, W | Section in rental detail (hosted by GP) | owner, operations (rental scope) | none; "Record payment" is secondary (W, RF-060) | Rental detail; Home X22 | RF-018, RF-020, RF-051, RF-054, RF-055, RF-060, RF-064 |
| RF-S10 | Draft invoice (select, preview, PDF) | W | `/finance/invoices/:invoiceId`; "New draft" dialog first | owner; operations (one rental) | Create PDF | RF-S04, RF-S09, RBS-S01 (one period pre-selected) | RF-044..048, RF-055 |
| RF-S11 | Invoice template | W | `/finance/invoice-template` | owner | Save template | RF-S10 "Edit template"; Finance sub-nav | RF-045, RF-049 |

### 6.2 Per-screen spec

#### RF-S01 Price policies

Lives at Settings → Rates and deposits, `/settings/rates` (RF-063). Finance keeps money that moves; Settings keeps rules. (amended 2026-10-30, design)

- **Purpose:** *What we own* in money terms: what each model earns.
- **Content priority:**
  1. One row per asset model and basis: current rate, expected deposit, late-fee %, effective-from, status (`scheduled`, `active`, `ended`)
  2. History of earlier and scheduled windows per row (expandable, read-only)
  3. Models with no policy, flagged "No rate: can't be priced"
- **Actions:** primary "Add rate" (create); row action "Change rate" (supersede, RF-S02). No edit and no delete.
- **Data:** `usePricePolicies(modelId?)`; `pricePolicy.create`, `pricePolicy.supersede`; `org.settings.update` for the switch (RF-065). The switch "Operations can set rates" sits above the table, owner only (amended 2026-12-01, founder-accepted).

```
Web RF-S01 (lg+)
┌ Settings / Rates and deposits ───────────────────────────────────────────┐
│ Price policies                                           [ Add rate ]     │
│ Model              Basis    Rate        Deposit    Late fee   From        │
│ ▸ Dell Latitude    Monthly  ₹2,500.00   ₹5,000.00  100%       1 Oct  ●Active│
│     history: ₹2,200.00 · 1 Apr → 30 Sep (Ended)   [ Change rate ]          │
│ ▸ Dell Latitude    Daily    ₹120.00     ₹5,000.00  150%       1 Oct  ●Active│
│ ▸ MacBook Air M2   Weekly   ₹1,400.00   ₹8,000.00  100%       1 Dec  ◷Scheduled│
│ ⚠ HP ProBook       No rate: can't be priced                    [ Add rate ]│
└───────────────────────────────────────────────────────────────────────────┘
```

#### RF-S02 Policy dialog

- **Content:** model (preset when from a row), basis, rate (rupees, two decimals), expected deposit, late-fee % (shown as a percentage, stored as basis points), effective-from date (supersede mode: default tomorrow; must not be in the past). Supersede mode shows the current rate and "The current rate ends on {date}. Existing rentals keep their rate."
- **Primary:** "Save rate". Errors inline: `POLICY_WINDOW_OVERLAP` with the clashing window; `POLICY_DATE_INVALID`.
- **Data:** `pricePolicy.create`, `pricePolicy.supersede`.

#### RF-S03 Finance home: receivables

- **Purpose:** *What to collect.*
- **Content priority:** (1) total due across customers (`MoneyAmount` qualifier billed) with estimated shown apart; (2) `DataTable` of customers with an amount due: customer, due, estimated, last payment date, open rentals; (3) search by customer. No aging buckets (P1).
- **Actions:** row → RF-S04. No bulk action, no reminder button.
- **Data:** `useReceivables(query, page)` (online).

#### RF-S04 Customer statement

- **Purpose:** *What to collect* and *what changed* for one customer.
- **Content priority:**
  1. The "ledger sum" (RF-060): the line "Due now ₹X = Billed − Collected" with its GST status (RF-064), then the grouped tiles Billed, Collected, Due (or Credit), and apart: Estimated (not in due). Deposits held shown as a note, not a tile ("not part of the balance"). (amended 2026-10-30, design)
  2. Date-range filter (org timezone), opening net for the range
  3. Entry table: date, qualifier + type, reference and rental link, amount, running net; reversed entries show "Reversed" and their reversal row. Rent and extension rows of a billing period show the period ("Rent, 1–30 Nov") (RF-039; Wave 7)
  4. "Scheduled" group (Wave 7): billing periods not posted yet, qualifier `scheduled`, outside the running net and every tile (RF-020, RBS-030)
  5. Primary "Record payment" (W, RF-060). Secondary: "Propose charge" (via rental), "New draft invoice", "Download statement" with language choice
- **Mobile:** read-only: tiles and entry list, no actions.
- **Data:** `useCustomerBalance(id)`, `useStatement(id, range)`; commands `payment.record`, `payment.reverse`, `charge.reverse` through dialogs.

```
Web RF-S04 (lg+)
┌ Finance / Northwind Tech ────────────────────────────────────────────────┐
│ Northwind Tech · statement          [ New draft invoice ] [ Record payment ]│
│ ┌ Billed ────┐ ┌ Collected ─┐ ┌ Due ───────┐ ┌ Estimated (not in due) ┐   │
│ │ ₹3,60,000  │ │ ₹2,40,000  │ │ ₹1,20,000  │ │ ₹4,500  ◷ late fee     │   │
│ └────────────┘ └────────────┘ └────────────┘ └────────────────────────┘   │
│ Deposits held ₹40,000 (not part of the balance)     Range [1 Oct – 31 Oct] │
│ Date   Entry                              Amount      Running              │
│ Scheduled (not in due)  ◷ Rent, 1–31 Dec · R-1031  ₹1,20,000              │
│ 1 Nov  ▤ Billed  Rent, 1–30 Nov · R-1031 ₹1,20,000   ₹1,20,000             │
│ 14 Oct ◷ Estimated  Late fee · DL-0412   ₹4,500      (not in running)      │
│ 12 Oct ✓ Collected  UPI 4471…  · R-1031 −₹1,20,000   ₹0                    │
│ 1 Oct  ▤ Billed  Rent, 1–31 Oct · R-1031 ₹1,20,000   ₹1,20,000             │
│ Download statement  Language [Customer's: हिन्दी ▾]                         │
└───────────────────────────────────────────────────────────────────────────┘
```

#### RF-S05 Record payment

- **Content priority:** (1) customer and, if opened from a rental, the rental with its due; (2) amount: the chip "Full due ₹X" selected by default, or "Other amount" (rupees, two decimals) (RF-062); (3) method (segmented control: UPI, NEFT, cash, cheque); (4) reference (label changes with method; soft format hint); (5) received on (date, default today, not in future); (6) optional note, 200 characters; (7) live line "Balance after this payment: ₹X" or "Credit ₹Y".
- **Inline prompts:** duplicate reference (shows the earlier entry, checkbox "This is a different payment"); overpayment ("₹X more than is due. The extra is kept as credit." with "Record anyway").
- **Primary:** repeats the amount ("Record ₹1,20,000.00"), disabled while pending (RF-052, RF-062). (amended 2026-10-30, design)
- **Data:** `payment.record`.

```
Web RF-S05 (dialog 480px)
┌ Record payment ─────────────────────────────┐
│ Northwind Tech · R-1031 · due ₹1,20,000.00   │
│ Amount  [Full due ₹1,20,000.00] [Other amount]│
│ Method  [ UPI | NEFT | Cash | Cheque ]       │
│ UPI reference [ 447112345678 ]  12 digits    │
│ Received on   [ 28 Oct 2026 ]                │
│ Note (optional, 200)  [                    ] │
│ Balance after this payment: ₹60,000.00 due   │
│ ⚠ This reference was recorded on 12 Oct.     │
│   [x] This is a different payment            │
│              [ Cancel ]  [ Record ₹60,000.00 ]│
└─────────────────────────────────────────────┘
```

#### RF-S06 Reverse entry

- **Content:** the entry (type, amount, reference, date), reason (`Select` of typed codes), optional note, and the consequence in `ConfirmDangerous`: "This adds ₹X back to the balance. The payment stays in the history." If the payment funded credit: "₹Y of this payment is credit now. It will be removed. The amount due after reversal is ₹Z."
- **Primary:** "Reverse" (danger). **Data:** `payment.reverse`, `charge.reverse`.

#### RF-S07 Propose charge

- **Content priority:** (1) rental and line (preset); (2) kind (`late_fee`, `damage`, `missing_accessory`, `service`); (3) link: for late fee the derived estimate (qualifier estimated, periods, rate) is shown and prefilled; for damage or missing accessory a required link picker (discrepancy or confirmed finding); for service an optional action; (4) amount (prefilled with the estimate; if changed, a reason code is required); (5) approval preview: "Needs approval (policy version N)" or "Will be billed now"; (6) optional note, 200 characters.
- **Primary:** "Propose charge" (label "Bill charge" when the preview says billed now). Errors: `CHARGE_LINK_REQUIRED`, `CHARGE_DUPLICATE_LINK` with a link to the earlier charge.
- **Data:** `pricing.preview` (late, service), `charge.propose`.

#### RF-S08 Charge review

Opens as a side sheet over Home (from an approval row) and over the rental money panel; the route `/finance/charges/:chargeId` stays for links and opens the same review as a page (RF-061). Closing the sheet returns to the page underneath. (amended 2026-10-30, design)

- **Purpose:** *What changed*, who decides.
- **Content priority:** (1) what, for which rental and line, proposed by whom; (2) `PriceBreakdown`: estimate, proposed amount, reason code; (3) the linked discrepancy or finding and its evidence; (4) policy reason and version; (5) primary "Approve and bill", secondary "Reject" (reason code).
- If the viewer proposed it: Approve is replaced by `DisabledReason` `sa.approval.proposerReason`; Reject stays as "Withdraw". **Solo owner (Wave 7, WSP-053..055; D-1, H-31):** when the server marks the viewer as the only eligible approver (`solo_eligible`), Approve stays available and opens `ConfirmDangerous` with `wsp.approvals.soloConfirm`, a required reason (`wsp.approvals.soloReason`, 10 to 200 characters, with a counter), and sends `soloApproval`; the decided charge shows `wsp.approvals.selfApproved` with icon and text.
- **Data:** `useCharge(id)`; `charge.approve`, `charge.reject`.

#### RF-S09 Rental money panel

- **Purpose:** *What to collect* on one rental.
- **Content priority:** (1) rental due, in the "ledger sum" line "Due now ₹X = Billed − Collected" with its GST status (RF-060, RF-064); (2) groups: Billed (rent per line once the start date is reached, or per billing period for a `monthly` line grouped by period, extension, approved charges), Collected (payments tagged to this rental), Estimated (late fee estimates and charges awaiting approval, each with qualifier and `ApprovalBanner` where it applies), Scheduled (periods not posted yet, qualifier `scheduled`, outside the due); (3) the billing schedule section RBS-S01, hosted here for rentals with a `monthly` line (RF-C9; Wave 7); (4) actions: Record payment (secondary here, RF-060), Propose charge, New draft invoice (W only; operations sees only these three and no customer total).
- **Mobile (owner, read-only):** the same groups without actions.
- **Data:** `useRentalMoney(rentalId)`.

#### RF-S10 Draft invoice

- **Purpose:** produce a draft bill the accountant can use.
- **Content priority:** (1) persistent marker "DRAFT, not a tax invoice" (`StateBadge`); (2) step "Select charges": posted charges of the customer (or one rental) with checkboxes; estimated and proposed charges are listed under "Not included"; (3) preview: number, customer, lines (each with return status), total, no tax; (4) language `Select` (default the customer's preferred); (5) primary "Create PDF"; secondary "Download", "Edit template".
- **Pre-selection (Wave 7):** opened from a billed period in RBS-S01, step 1 starts with that period's charge ticked; the draft line shows the period dates (RF-044, RBS-029).
- **Data:** `useInvoice(id)`; `invoice.createDraft`, `invoice.renderPdf`.

```
Web RF-S10 (lg+)
┌ Finance / Invoices / INV-0042 ───────────────────────────────────────────┐
│ [ ⚠ DRAFT — not a tax invoice ]                    Language [हिन्दी ▾]      │
│ Northwind Tech · 2 Nov 2026 · Rental R-1031                               │
│ Line                                    Status               Amount        │
│ Dell Latitude DL-0412 · Rent, 1–30 Nov  Returned 3 Nov       ₹40,000.00    │
│ Dell Latitude DL-0388 · Rent, 1–30 Nov  Not returned yet     ₹40,000.00    │
│ Late fee (approved) · DL-0412           —                    ₹1,000.00     │
│ Total (no tax)                                               ₹81,000.00    │
│ Not included: 1 estimated charge (₹500.00)                                │
│ Amounts are shown without tax. Statutory invoicing stays in your           │
│ accounting tool.                                                           │
│ [ Edit template ]                    [ Download ]  [ Create PDF ]          │
└───────────────────────────────────────────────────────────────────────────┘
```

#### RF-S11 Invoice template

- **Content:** typed toggles (logo, organization address, organization GSTIN, customer GSTIN, customer billing address, rental reference, serial numbers, bank or UPI details, balance summary), bank details fields, terms text (500 characters), number prefix with the next number shown, a live preview marked DRAFT. Primary "Save template".
- **Data:** `useInvoiceTemplate()`; `invoiceTemplate.update`.

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Page and record headers | `Card` | `Card` | `RecordHeader`, `DetailLayout` | All screens |
| Amounts with qualifier | — | — | `MoneyAmount` (qualifier) | `en-IN` grouping, Latin digits (DS-030) |
| Qualifier, charge state, window, invoice marker | `Badge` | `Badge` | `StateBadge`, `StatusChip` | Icon and text (5.y) |
| Price rows, preview, old/new delta | `Table` | `Card` rows | `PriceBreakdown` | "rounded" marker |
| Policy table (RF-S01) | TanStack Table + `Table` | — | `DataTable` | Expandable history |
| Receivables and entries tables (RF-S03, S04) | TanStack Table + `Table` | — | `DataTable` | Mobile uses `RecordList` |
| Mobile entry list | — | `FlashList` rows in `Card` | `RecordList` | Read-only |
| Header tiles | `Card` | `Card` | `CountTile` | Billed, collected, due, estimated |
| Dialogs and sheets | `Dialog` | bottom sheet substitute (DS table) | — | RF-S02, S05, S06, S07 |
| Charge review sheet | `Sheet` (side) | n/a | `ApprovalBanner` | RF-S08 over Home or the rental (RF-061) |
| Ledger sum | `Card` | `Card` | `MoneyAmount`, `CountTile` | "Due now ₹X = Billed − Collected" with grouped lines (RF-060) |
| GST status | text beside the total | text | `MoneyAmount` | "excl. GST" / "incl. GST" (RF-064) |
| Method choice | `ToggleGroup` (segmented) | `RadioGroup` | — | UPI, NEFT, cash, cheque (RF-062) |
| Amount choice | `ToggleGroup`, `Input` | n/a | `MoneyAmount` | "Full due ₹X" chip and "Other amount" (RF-062) |
| Amount, reference, note | `Input`, `Textarea` | `Input`, `Textarea` | — | Counter for note; field-linked errors |
| Dates | `Calendar` in `Popover` | native pickers | `DateRangeField`, `OrgDate` | Org timezone |
| Reasons | `Select` | `Select` | — | Typed codes |
| Approval on a charge | `Alert` | `Alert` | `ApprovalBanner` | Approve/Reject slots by `can()` |
| Dangerous confirm | `AlertDialog` | `AlertDialog` | `ConfirmDangerous` | Reversals |
| Disabled reasons | `Tooltip` (not alone) | text | `DisabledReason` | Visible text |
| Selection of charges (RF-S10) | `Checkbox` | — | `RecordList` | Eligible lines only |
| Language choice | `Select` | `Select` | — | Seven locales |
| Template toggles | `Switch` | — | — | Typed toggles |
| Empty, error, loading, offline | — | — | `EmptyState`, `ErrorState`, `LoadingSkeleton`, `OfflineBanner`, `StaleLabel` | — |
| Conflict on reserve (PRICE_CHANGED, in GP) | `Alert` | — | `PriceBreakdown` | Delta view |

Screen coverage: RF-S01 ✓ RF-S02 ✓ RF-S03 ✓ RF-S04 ✓ RF-S05 ✓ RF-S06 ✓ RF-S07 ✓ RF-S08 ✓ RF-S09 ✓ RF-S10 ✓ RF-S11 ✓ (all use the rows above).

### 6.4 States matrix

Copy keys are in §6.5. `n/a` = not applicable. All commands are online-only (CMD-004), so **Queued** is `n/a` everywhere.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| RF-S01 | `LoadingSkeleton` rows | `rf.policies.empty` | n/a | table with history | `StaleLabel` | `rf.offline.unavailable`; Add rate disabled `common.offline.needsConnection` | n/a | n/a | n/a | n/a | n/a | route 403 variant (SHL-018) without `pricePolicy.manage`; the switch is hidden without `org.settings.manage` (RF-065) | n/a | `ErrorState` |
| RF-S02 | skeleton | form | n/a | form | n/a | Save disabled `common.offline.needsConnection` | "Saving…" | n/a | toast `rf.policy.saved` | `POLICY_WINDOW_OVERLAP` → `rf.error.policyOverlap`; `POLICY_DATE_INVALID` → `rf.error.policyDateInvalid`; `VALIDATION_FAILED` per field | `STALE_STATE` → `cmd.error.staleState`, reload the row | hidden for non-owner | Save until rate and date valid | `rf.error.generic` |
| RF-S03 | table skeleton | `rf.receivables.empty` | `common.empty.filtered.title` | table + total | `StaleLabel` | `rf.offline.unavailable` | n/a | n/a | n/a | n/a | n/a | sidebar item and route hidden for non-owner | n/a | `ErrorState` |
| RF-S04 | skeleton tiles + rows | `rf.statement.empty` | `rf.statement.empty` (range) | tiles + entries | `StaleLabel` | `rf.offline.unavailable` (reads need a connection) | n/a | n/a | n/a | n/a | n/a | hidden for operations, warehouse, technician (404 variant for missing) | Record payment disabled offline | `ErrorState` |
| RF-S05 | skeleton | form with defaults | n/a | form | n/a | Record disabled `common.offline.needsConnection` | "Recording…" | n/a | toast `rf.payment.saved` | `DUPLICATE_PAYMENT_REFERENCE` → `rf.error.duplicateReference`; `OVERPAYMENT_NEEDS_CONFIRMATION` → `rf.error.overpayment`; `VALIDATION_FAILED` per field; `FORBIDDEN` → `cmd.error.forbidden` | n/a (same command_id returns the stored result) | hidden for warehouse, technician | Record until amount, method, reference (when required) and date valid | `rf.error.generic` |
| RF-S06 | skeleton | n/a | n/a | consequence + reason | n/a | Reverse disabled `common.offline.needsConnection` | "Reversing…" | n/a | toast `rf.reverse.saved` | `ALREADY_REVERSED` → `rf.error.alreadyReversed`; `CHARGE_ALREADY_INVOICED` → `pti.error.alreadyInvoiced` (Wave 7); `VALIDATION_FAILED` | `STALE_STATE` | hidden for non-owner | Reverse until reason chosen | `rf.error.generic` |
| RF-S07 | skeleton | form, preset rental | n/a | form + preview | n/a | Propose disabled `common.offline.needsConnection` | "Saving…" | n/a | toast `rf.charge.proposed` or `rf.charge.billed` | `CHARGE_LINK_REQUIRED` → `rf.error.chargeLinkRequired`; `CHARGE_DUPLICATE_LINK` → `rf.error.chargeDuplicateLink` (link to earlier); `INVALID_TRANSITION` → `cmd.error.invalidTransition`; `VALIDATION_FAILED` | `NO_PRICE_POLICY` → `rf.error.noPolicy` | hidden for warehouse, technician | Propose until link, amount and (if changed) reason valid | `rf.error.generic` |
| RF-S08 | skeleton | n/a | n/a | breakdown + decision (side sheet; page on the direct route) | `StaleLabel` | Approve and Reject disabled | "Approving…" | n/a | → rental money panel, toast `rf.charge.approved` | `FORBIDDEN` → `sa.error.selfApproval`; `FORBIDDEN` with `solo_eligible` → `wsp.error.soloEligible` (Wave 7); `VALIDATION_FAILED` (solo reason) per field; `INVALID_TRANSITION` → `cmd.error.invalidTransition` | `STALE_STATE` → `cmd.error.staleState` | hidden without `charge.approve` | proposer: `sa.approval.proposerReason`; solo owner: Approve until the reason is 10 to 200 characters | `ErrorState` |
| RF-S09 | skeleton groups | `rf.rental.empty` | n/a | three groups | `StaleLabel` | `rf.offline.unavailable` | n/a | n/a | n/a | n/a | n/a | hidden for warehouse, technician; operations sees this rental only | actions disabled offline | `ErrorState` |
| RF-S10 | skeleton | step 1 with no postable charge: `rf.invoice.empty` | n/a | preview | n/a | Create disabled `common.offline.needsConnection` | "Creating…" | n/a | toast `rf.invoice.created` / `rf.invoice.rendered` | `INVOICE_EMPTY` → `rf.error.invoiceEmpty` | n/a | hidden for warehouse, technician; customer-level hidden for operations | Create PDF until a charge is selected | `rf.error.generic` |
| RF-S11 | skeleton | defaults | n/a | form + preview | n/a | Save disabled `common.offline.needsConnection` | "Saving…" | n/a | toast `rf.template.saved` | `VALIDATION_FAILED` per field (prefix, terms length) | `STALE_STATE` | hidden for non-owner | Save until valid | `rf.error.generic` |

### 6.5 Copy

Amounts are never concatenated into strings; each uses `MoneyAmount`. Dates use `OrgDate`. Qualifier text comes from `MoneyAmount` (DS-030). The `rf.qualifier.*` keys are the labels it consumes. Rows marked **legal** are human-translated and versioned per locale (H-24, RF-047); they are never machine-translated and never auto-shortened.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `rf.qualifier.billed` | Billed | Amount label; a posted charge | 12 | — |
| `rf.qualifier.collected` | Collected | Amount label; a recorded payment | 14 | — |
| `rf.qualifier.estimated` | Estimated | Amount label; not billed yet | 14 | — |
| `rf.qualifier.scheduled` | Scheduled | Amount label; a billing period not posted yet (Wave 7, RF-020) | 14 | — |
| `rf.entry.period` | {kind, select, extension {Extension} other {Rent}}, {start}–{end} | Row label for a billing-period charge (RF-039, RF-044); dates as `OrgDate` | 40 | `kind`, `start`, `end` |
| `rf.statement.scheduledNote` | Scheduled amounts are not billed yet and are not in the amount due. | Under the Scheduled group (RF-039) | 80 | — |
| `rf.policies.title` | Price policies | S01 heading | 20 | — |
| `rf.policies.empty` | No rates yet. Add a rate for each laptop model so rentals can be priced. | S01 first run | 90 | — |
| `rf.policies.add` | Add rate | Primary | 12 | — |
| `rf.policies.change` | Change rate | Row action; supersedes | 14 | — |
| `rf.policies.noRate` | No rate: can't be priced | Row flag | 30 | — |
| `rf.policies.status` | {status, select, scheduled {Scheduled} active {Active} other {Ended}} | Window status badge | 12 | `status` |
| `rf.policy.supersedeHint` | The current rate ends on {date}. Existing rentals keep their rate. | S02 supersede mode | 80 | `date` |
| `rf.policy.lateFee` | Late fee, as a percentage of the rate | Field label | 40 | — |
| `rf.policy.saved` | Rate saved | Toast | 12 | — |
| `rf.preview.title` | Price preview | Heading | 16 | — |
| `rf.preview.periods` | {n, plural, one {# {basis, select, daily {day} weekly {week} other {month}}} other {# {basis, select, daily {days} weekly {weeks} other {months}}}} | Billable periods | 16 | `n`, `basis` |
| `rf.preview.total` | Total | Preview | 10 | — |
| `rf.preview.deposit` | Expected deposit | Preview | 20 | — |
| `rf.preview.rounded` | Rounded to the nearest paisa | Row marker | 30 | — |
| `rf.preview.changed` | The price changed, so nothing was reserved. It was {old}, now {new} ({delta}). | After `PRICE_CHANGED`; amounts as `MoneyAmount` | 90 | `old`, `new`, `delta` |
| `rf.preview.incomplete` | Some items have no rate, so there is no total yet. | After `NO_PRICE_POLICY` | 60 | — |
| `rf.receivables.title` | Receivables | S03 heading | 16 | — |
| `rf.receivables.empty` | No customer owes anything right now. | S03 first run | 45 | — |
| `rf.receivables.totalDue` | Total due | S03 | 12 | — |
| `rf.statement.title` | Statement | S04 heading | 14 | — |
| `rf.statement.due` | Due | Tile | 8 | — |
| `rf.statement.credit` | Credit | Tile when net is below zero | 10 | — |
| `rf.statement.estimatedNote` | Estimated amounts are not billed yet and are not in the amount due. | Under the estimated tile | 80 | — |
| `rf.statement.depositNote` | Deposits held ({amount}) are not part of the balance. | Note | 60 | `amount` |
| `rf.statement.empty` | No entries in this range. | Empty | 30 | — |
| `rf.statement.reversed` | Reversed | Entry marker | 12 | — |
| `rf.statement.opening` | Balance at start of range | Row | 30 | — |
| `rf.statement.download` | Download statement | Secondary | 22 | — |
| `rf.statement.language` | Language: {language} | Select label | 24 | `language` |
| `rf.statement.pdfTitle` | Statement of account, not a tax document | PDF header; **legal** | 50 | — |
| `rf.payment.title` | Record payment | S05 heading | 16 | — |
| `rf.payment.method` | {method, select, upi {UPI} neft {NEFT} cash {Cash} other {Cheque}} | Method choice | 8 | `method` |
| `rf.payment.ref` | {method, select, upi {UPI reference} neft {NEFT UTR} cheque {Cheque number} other {Reference (optional)}} | Field label | 24 | `method` |
| `rf.payment.refHint` | {method, select, upi {Usually 12 digits} neft {Usually 16 characters} cheque {Usually 6 digits} other {}} | Soft hint, never blocks | 28 | `method` |
| `rf.payment.receivedOn` | Received on | Field | 14 | — |
| `rf.payment.note` | Note (optional, 200 characters) | Field | 32 | — |
| `rf.payment.after` | Balance after this payment: {amount} due | Live line | 44 | `amount` |
| `rf.payment.afterCredit` | Balance after this payment: {amount} credit | Live line | 46 | `amount` |
| `rf.payment.over` | This is {excess} more than is due. The extra is kept as credit. | Overpayment prompt | 80 | `excess` |
| `rf.payment.dup` | This reference was already recorded on {date} for {customer}. | Duplicate prompt | 70 | `date`, `customer` |
| `rf.payment.dupConfirm` | This is a different payment | Checkbox | 30 | — |
| `rf.payment.submit` | Record {amount} | Primary, repeats the amount (RF-062; amended 2026-10-30, design) | 24 | `amount` |
| `rf.payment.fullDue` | Full due {amount} | Amount chip (RF-062) | 24 | `amount` |
| `rf.payment.otherAmount` | Other amount | Amount chip | 16 | — |
| `rf.gst.excl` | excl. GST | Beside every total with no tax charge (RF-064) | 10 | — |
| `rf.gst.incl` | incl. GST | Beside a total that includes a posted tax charge (RF-064) | 10 | — |
| `rf.ledgerSum.dueNow` | Due now {due} = Billed {billed} − Collected {collected} | Ledger sum line (RF-060) | 70 | `due`, `billed`, `collected` |
| `rf.ledgerSum.notInDue` | not in due | Suffix of the Estimated and Scheduled groups | 14 | — |
| `rf.ledgerSum.depositApart` | not part of the balance | Suffix of the Deposit line | 28 | — |
| `rf.charge.sheetTitle` | Review charge | Side sheet title (RF-061) | 20 | — |
| `rf.payment.saved` | Payment recorded | Toast | 18 | — |
| `rf.reverse.title` | {type, select, payment {Reverse payment} other {Reverse charge}} | S06 | 20 | `type` |
| `rf.reverse.paymentConsequence` | This adds {amount} back to the balance. The payment stays in the history. | ConfirmDangerous text | 80 | `amount` |
| `rf.reverse.creditConsequence` | {credit} of this payment is credit now and will be removed. The amount due after reversal is {due}. | ConfirmDangerous text | 100 | `credit`, `due` |
| `rf.reverse.chargeConsequence` | This takes {amount} off the balance. The charge stays in the history. | ConfirmDangerous text | 80 | `amount` |
| `rf.reverse.saved` | Reversed | Toast | 12 | — |
| `rf.charge.title` | Propose a charge | S07 | 20 | — |
| `rf.charge.kind` | {kind, select, late_fee {Late fee} damage {Damage} missing_accessory {Missing accessory} service {Service} rent {Rent} other {Extension}} | Kind label | 20 | `kind` |
| `rf.charge.estimate` | Estimated {amount} for {periods} | Derived late fee, qualifier estimated | 40 | `amount`, `periods` |
| `rf.charge.reasonRequired` | Say why the amount differs from the estimate. | Validation | 50 | — |
| `rf.charge.needsApproval` | Needs approval (policy version {n}) | Preview | 40 | `n` |
| `rf.charge.billNow` | Will be billed now | Preview | 24 | — |
| `rf.charge.proposed` | Charge sent for approval | Toast | 28 | — |
| `rf.charge.billed` | Charge billed | Toast | 16 | — |
| `rf.charge.reviewTitle` | Review charge | S08 | 16 | — |
| `rf.charge.approve` | Approve and bill | Primary | 18 | — |
| `rf.charge.reject` | Reject | Secondary; "Withdraw" for the proposer via `rf.charge.withdraw` | 10 | — |
| `rf.charge.withdraw` | Withdraw | Proposer | 10 | — |
| `rf.charge.approved` | Charge approved and billed | Toast | 30 | — |
| `rf.charge.rejected` | Charge rejected | Toast | 20 | — |
| `rf.rental.title` | Money | S09 section heading | 10 | — |
| `rf.rental.due` | Due on this rental | S09 | 24 | — |
| `rf.rental.empty` | Nothing billed yet. | S09 first run | 24 | — |
| `rf.invoice.title` | Draft invoice | S10 | 16 | — |
| `rf.invoice.marker` | DRAFT, not a tax invoice | Persistent on-screen marker; **legal** | 30 | — |
| `rf.invoice.new` | New draft invoice | Action | 20 | — |
| `rf.invoice.select` | Choose charges to include | Step 1 | 30 | — |
| `rf.invoice.empty` | Pick at least one billed charge. | Empty / validation | 40 | — |
| `rf.invoice.returned` | Returned {date} | Line status | 24 | `date` |
| `rf.invoice.notReturned` | Not returned yet | Line status | 20 | — |
| `rf.invoice.excluded` | {count, plural, one {Not included: # estimated charge} other {Not included: # estimated charges}} | Under totals | 40 | `count` |
| `rf.invoice.noTax` | Amounts are shown without tax. Statutory invoicing stays in your accounting tool. | PDF footer and screen; **legal** | 90 | — |
| `rf.invoice.total` | Total (no tax) | Total row | 16 | — |
| `rf.invoice.render` | Create PDF | Primary | 12 | — |
| `rf.invoice.download` | Download | Secondary | 12 | — |
| `rf.invoice.created` | Draft {number} created | Toast | 30 | `number` |
| `rf.invoice.rendered` | PDF ready | Toast | 12 | — |
| `rf.legal.draftNotice` | Draft, not a tax invoice | PDF header, watermark, footer; **legal**, versioned | 30 | — |
| `rf.template.title` | Invoice template | S11 | 18 | — |
| `rf.template.prefix` | Number prefix | Field | 16 | — |
| `rf.template.next` | Next number: {number} | Hint | 24 | `number` |
| `rf.template.terms` | Terms (up to 500 characters) | Field | 32 | — |
| `rf.template.toggle` | {field, select, logo {Show logo} address {Show our address} orgGstin {Show our GSTIN} customerGstin {Show customer GSTIN} billingAddress {Show billing address} rentalRef {Show rental reference} serials {Show serial numbers} bank {Show bank or UPI details} balance {Show balance summary} other {}} | Switch labels | 32 | `field` |
| `rf.template.saved` | Template saved | Toast | 16 | — |
| `rf.offline.unavailable` | Money figures need a connection. | Offline reads | 36 | — |
| `rf.error.policyOverlap` | This rate overlaps another rate for the same model and period. | `POLICY_WINDOW_OVERLAP` | 70 | — |
| `rf.error.policyDateInvalid` | The new rate can't start in the past or before the current rate starts. | `POLICY_DATE_INVALID` | 80 | — |
| `rf.error.noPolicy` | No rate is set for this model on these dates. | `NO_PRICE_POLICY` | 60 | — |
| `rf.error.priceChanged` | The price changed since you built this draft. Nothing was reserved. | `PRICE_CHANGED` | 80 | — |
| `rf.error.duplicateReference` | This reference was already recorded. | `DUPLICATE_PAYMENT_REFERENCE` | 50 | — |
| `rf.error.overpayment` | This is more than is due. Confirm to keep the extra as credit. | `OVERPAYMENT_NEEDS_CONFIRMATION` | 70 | — |
| `rf.error.alreadyReversed` | This was already reversed. | `ALREADY_REVERSED` | 40 | — |
| `rf.error.chargeDuplicateLink` | A charge or deposit adjustment already exists for this item. | `CHARGE_DUPLICATE_LINK` | 70 | — |
| `rf.error.chargeLinkRequired` | Link a confirmed finding or a discrepancy on this rental. | `CHARGE_LINK_REQUIRED` | 70 | — |
| `rf.error.invoiceEmpty` | Pick at least one billed charge. | `INVOICE_EMPTY` | 40 | — |
| `rf.error.generic` | Something went wrong. Try again. | Fallback | 40 | — |

Rules: sentence case; state only verified facts; no string concatenation; plan for 40% text expansion (Hindi). The legal rows above ship in all seven locales only after human translation; until then the PDF uses `en-IN` for them (RF-047, RF-OQ-08).

### 6.6 Accessibility checklist

| Check | RF-S01 | RF-S02 | RF-S03 | RF-S04 | RF-S05 | RF-S06 | RF-S07 | RF-S08 | RF-S09 | RF-S10 | RF-S11 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Focus order defined (first control focused on load) | ✓ (heading → Add rate) | ✓ (rate) | ✓ (search → table) | ✓ (heading → Record payment) | ✓ (amount) | ✓ (reason) | ✓ (kind) | ✓ (breakdown → Approve) | ✓ (due → groups) | ✓ (marker → selection) | ✓ (prefix) |
| Keyboard path (web): all actions without a mouse | ✓ | ✓ (Esc closes) | ✓ (row → Enter) | ✓ | ✓ (Esc closes) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Accessible names / labels | ✓ (row: "Dell Latitude, monthly, ₹2,500, active") | ✓ | ✓ | ✓ (entry: "Collected, ₹60,000, UPI, 12 October") | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (marker read first) | ✓ |
| Polite live region for status and errors | ✓ | ✓ | ✓ (result count) | ✓ | ✓ (balance after, duplicate, overpayment) | ✓ | ✓ | ✓ (decision result) | ✓ | ✓ | ✓ |
| Targets ≥ 24px web, 44px primary; ≥ 48dp mobile | ✓ | ✓ | ✓ | ✓ (web, mobile) | ✓ | ✓ | ✓ | ✓ | ✓ (web, mobile) | ✓ | ✓ |
| Tokens only; never colour alone (qualifier, state, reversed, DRAFT have icon and text) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Reduced motion | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 200% text without clipping | ✓ (table scrolls) | ✓ | ✓ (table scrolls) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Errors associated with fields | n/a | ✓ | n/a | n/a | ✓ (amount, reference, date) | ✓ | ✓ | n/a | n/a | n/a | ✓ |
| Amounts spoken in full (rupees and paise), not as symbols alone | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n/a |
| Scan / signature alternatives | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| RF-S01 | All columns, history inline | Hides "Late fee" column (in row detail) | Stacked rows (`DataTable` card mode) | Stacked rows | n/a | n/a (web only) | n/a |
| RF-S02 | Dialog 560px | Dialog 560px | Dialog 560px | Full-screen sheet | n/a | n/a | n/a |
| RF-S03 | All columns | Hides "Open rentals" | Hides "Last payment" | Stacked rows | n/a | n/a (web only) | n/a |
| RF-S04 | Tiles in a row, full table | Tiles 2×2, full table | Tiles 2×2, hides "Running" | Stacked entries | n/a | Tiles stacked, entry list, read-only | Tiles 2×2, entry list, read-only |
| RF-S05 | Dialog 480px | Dialog 480px | Dialog 480px | Full-screen sheet | n/a | n/a | n/a |
| RF-S06 | Dialog 480px | same | same | Full-screen sheet | n/a | n/a | n/a |
| RF-S07 | Dialog 560px | Dialog 560px | Dialog 560px | Full-screen sheet | n/a | n/a | n/a |
| RF-S08 | Two columns (breakdown · decision) | Two columns | One column | One column | n/a | n/a | n/a |
| RF-S09 | Section in side pane | Section in side pane | Section in main flow | Section in main flow | n/a | Section, groups stacked, read-only | Section, read-only |
| RF-S10 | Two columns (selection · preview) | Two columns | One column | One column | n/a | n/a | n/a |
| RF-S11 | Form + live preview | Form + live preview | One column | One column | n/a | n/a | n/a |

### 6.8 Offline and permission variants

| Screen | Works offline? | "Needs connection" actions | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| RF-S01 | No (reads online, RF-043) | Add rate, Change rate | full | hidden | hidden | hidden |
| RF-S02 | No | Save rate | full | hidden | hidden | hidden |
| RF-S03 | No | none (reads) | full | hidden | hidden | hidden |
| RF-S04 | No (reads online) | Record payment, reverse, New draft invoice | full (web); read-only (mobile) | hidden | hidden | hidden |
| RF-S05 | No | Record payment | full | full (rental required) | hidden | hidden |
| RF-S06 | No | Reverse | full | hidden | hidden | hidden |
| RF-S07 | No | Propose charge | full | full | hidden | hidden |
| RF-S08 | No | Approve, Reject | full (not own proposal) | hidden | hidden | hidden |
| RF-S09 | No (reads online) | Record payment, Propose charge, New draft invoice | full (web); read-only (mobile) | full (this rental only, web) | hidden | hidden |
| RF-S10 | No | Create draft, Create PDF | full | full (one rental, no template edit) | hidden | hidden |
| RF-S11 | No | Save template | full | hidden | hidden | hidden |

### 6.9 Instrumentation

Funnel events with no personal data and no amounts: `policy_created`, `policy_superseded`, `charge_proposed`, `charge_approved`, `payment_recorded` (method only), `payment_duplicate_warned`, `invoice_draft_created`, `invoice_pdf_rendered` (locale only). These feed the activation metric "first rental with a price and a recorded payment" (PRD §8.1).

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| RFT-001 | unit | **Given** a policy with `rate_paise` 250000, basis `monthly`, `late_fee_bp` 10000 **when** it is validated **then** it passes. A rate of 0, a negative rate, a non-integer rate or `late_fee_bp` 30001 each fail. | RF-001 |
| RFT-002 | integration | **Given** a model with no policy **when** `pricePolicy.create` runs **then** an open-ended policy exists from the chosen date. **Given** that model and basis already have a policy **when** `create` runs again **then** it is rejected and the response points to supersede. | RF-002 |
| RFT-003 | integration | **Given** a policy 1 Oct → open **when** `pricePolicy.create` or a direct SQL insert adds a window overlapping 15 Oct – 20 Oct for the same model and basis **then** the command returns `POLICY_WINDOW_OVERLAP` with the clashing window and the insert fails on the exclusion constraint. A different basis or model does not clash. | RF-003 |
| RFT-004 | integration | **Given** the open policy from 1 Oct **when** `pricePolicy.supersede` runs with a new rate from 1 Dec **then**, in one transaction, the old policy's `effective_to` is 30 Nov and the new policy starts 1 Dec, with no gap and no overlap. | RF-004 |
| RFT-005 | integration | **Given** today is 28 Oct **when** supersede is sent with `effective_from` 27 Oct, or on or before the current policy's start, **then** `POLICY_DATE_INVALID` returns and nothing changes. | RF-004 |
| RFT-006 | integration | **Given** a policy **when** SQL tries to change its rate, basis, start date or deposit, or delete it, **then** the trigger rejects it. Setting `effective_to` from null to a date succeeds once and a second change fails. | RF-005 |
| RFT-007 | unit | **Given** the inputs "1250.5", "₹1,250" and "1250.505" **when** parsed **then** they give 125050, 125000 and `VALIDATION_FAILED` (never rounded). | RF-006 |
| RFT-008 | unit | **Given** fixed inputs and a fixed policy set **when** `pricing.preview` runs twice **then** the outputs are identical and no table's row count changes. | RF-007 |
| RFT-009 | integration | **Given** warehouse, operations and owner sessions **when** `pricing.preview` is called **then** warehouse gets `FORBIDDEN`, operations and owner succeed, and a model id from another organization returns `404 NOT_FOUND`. | RF-007, RF-050 |
| RFT-010 | unit | **Given** three monthly lines, a policy v1 at ₹2,500 until 30 Nov and v2 at ₹2,800 from 1 Dec **when** the start date is 15 Nov and the preview runs **then** v1 is used for every line, the total, each subtotal, the deposit sum and the policy ids and versions are returned. | RF-008 |
| RFT-011 | unit | **Given** the table in Appendix C **when** periods are computed **then** every row matches: daily 1–1 Nov = 1, 1–3 Nov = 3; weekly 8 days = 2; monthly 1 Nov–30 Nov = 1, 1 Nov–1 Dec = 2, 31 Jan–27 Feb = 1, 31 Jan–28 Feb = 2; minimum 1. **Amended 2026-10-29, Wave 7:** a static check shows the period function lives in `packages/domain` with no framework, database or clock import, and the same function gives these rows when imported on its own. | RF-009 |
| RFT-012 | unit | **Given** a return instant 2026-10-31T19:00:00Z and a contractual end date 31 Oct **when** late periods are computed with org tz `Asia/Kolkata` **then** the return date is 1 Nov and the line is 1 day late. With `America/New_York` the return date is 31 Oct and it is not late. | RF-009 |
| RFT-013 | unit | **Given** random integer rates and period counts **when** totals are computed **then** each equals the exact bigint product with no float. **Given** rate 12,345 paise, 150%, 1 period **then** the late estimate is 18,518 paise and marked rounded; with 2 periods it is 37,035 paise exactly. | RF-010 |
| RFT-014 | integration | **Given** a model with no policy on the start date among three lines **when** the rental preview runs **then** `NO_PRICE_POLICY` lists that line and no partial total returns. | RF-011 |
| RFT-015 | unit | **Given** a `monthly` line 1 Nov–30 Nov snapshot at ₹2,500 (a later policy says ₹2,800) **when** an extension preview to 5 Dec runs **then** the delta is +1 period × ₹2,500 and `added[]` holds one period 1 Dec–31 Dec of 2,50,000 paise posting on 1 Dec; there is no lump amount. **Given** a `monthly` line 1 Nov–15 Jan (3 periods) **when** a preview shortens it to 20 Dec **then** the delta is −1 period × ₹2,500 and `removed[]` holds period 3 (1 Jan–31 Jan). **Given** a `weekly` line **then** no `added[]` or `removed[]` is returned and the delta is old and new periods at the snapshot rate. (Amended 2026-10-29, Wave 7: RF-C14.) | RF-012 |
| RFT-016 | unit | **Given** a weekly line whose contractual end date is 1 Nov and which is unreturned on 9 Nov (8 days late) **when** a late preview runs **then** it returns 2 periods and the estimate with qualifier `estimated`. A line returned on its end date returns 0. | RF-013 |
| RFT-017 | integration | **Given** the "charges and fees" point on with a threshold of ₹2,000 **when** a service preview for ₹1,500 and one for ₹2,500 run **then** both echo the amount as `estimated`; the first says approval is not required and the second says it is, each with the policy version. | RF-014 |
| RFT-018 | integration | **Given** a draft preview with hash H **when** a policy is superseded effective today, and then `rental.reserve` is sent with H **then** it returns `409 PRICE_CHANGED` with the new preview and delta, reserves nothing and posts no ledger entry. Re-sent with the new hash it reserves and stores the price snapshot; rent is posted from the start date (RF-018, RF-056). | RF-015 |
| RFT-019 | integration | **Given** a reserved rental **when** the policy is later superseded **then** the line snapshot, the posted rent entries and the extension preview still use the old rate. **Amended 2026-10-29, Wave 7:** a `monthly` line's snapshot also stores `schedule_rule` = `monthly_anchor_v1`, the anchor date and k; after the policy change the schedule's period amounts are unchanged. | RF-016 |
| RFT-020 | integration | **Given** the app database role **when** it runs `UPDATE` or `DELETE` on a ledger entry, or inserts amount 0 or negative **then** each fails. A `reversal` row stores the id of the entry it reverses, a reason code and the actor. | RF-017 |
| RFT-021 | integration | **Given** a draft with one `monthly` line 1 Nov–15 Jan (3 periods) and one `weekly` line **when** `rental.reserve` commits on 28 Oct (future start date) **then** no rent entry exists. **When** 1 Nov is reached **then** exactly one `rent` entry exists for period 1 (`effective_from` 1 Nov, linked to the period) and one for the weekly line (`effective_from` 1 Nov); on 1 Dec one more posts for period 2; the monthly line never gets a single lump entry. A reserve with a start date of today posts period 1 and the weekly entry in the same transaction. If reserve fails with `RESERVATION_CONFLICT` none exist. `rental.cancel` before the start date leaves the ledger empty and supersedes every period `cancelled`; after period 1 and the weekly entry posted and nothing dispatched, it adds one full reversal per live rent entry and supersedes periods 2 and 3. An approved extension of the weekly line by +1 period posts an `extension` charge with `effective_from` = the day after the old end, and −1 period posts a partial reversal not larger than the rent entry. An approved extension of the monthly line to 5 Feb adds period 4 (1 Feb–28 Feb, kind `extension`) and posts nothing before 1 Feb; a shortening of it to 20 Dec supersedes period 3 and posts no reversal. (Amended 2026-10-29, Wave 7: RF-C14.) | RF-018 |
| RFT-022 | integration | **Given** each money command in §5 **when** it is sent twice with one `command_id` **then** the stored result returns and no table's row count changes. | RF-019 |
| RFT-023 | integration | **Given** a proposed charge **when** `charge.approve` and `payment.reverse` are repeated with new `command_id`s **then** the unique constraints leave exactly one posted entry per charge and one reversal per payment, and the repeat gets a typed error. | RF-019, RF-026, RF-036 |
| RFT-024 | integration | **Given** an overdue line with a derived estimate **when** the ledger, statement and receivables are read **then** the estimate appears only under `estimated`, the ledger row count is unchanged, and the amount due excludes it. **Amended 2026-10-29, Wave 7:** the future periods of a `monthly` line appear only under `scheduled`, add no ledger row and are not in the due or the receivables. | RF-020 |
| RFT-025 | integration | **Given** rentals in each status **when** `charge.propose` runs **then** `draft` and `cancelled` return `INVALID_TRANSITION`; `reserved`, `active`, `partially_returned` and `completed` succeed. | RF-021 |
| RFT-026 | integration | **Given** the charge table **when** a row is inserted without `rental_id`, or `late_fee` without a line, or a kind outside the list **then** the database rejects it. A charge's customer equals its rental's customer. **Amended 2026-10-29, Wave 7:** kind `tax` is accepted only with a tax-invoice link and approver `system`, and `charge.propose` with kind `tax` returns `VALIDATION_FAILED`; a `monthly` `rent` charge without `billing_period_id`, or any charge without `effective_from`, is rejected by the database; a tax invoice over two rentals posts two `tax` charges, each with its own `rental_id`, summing to the invoice tax. | RF-022 |
| RFT-027 | integration | **Given** the point on with a ₹2,000 threshold **when** a ₹3,000 late fee is proposed **then** the charge is `proposed`, with policy version and evaluation stored, and no ledger entry exists. A ₹1,000 charge, or the point off, posts at once with approver `system` and the auto-approval reason. A changed amount without a reason code returns `VALIDATION_FAILED`. | RF-023 |
| RFT-028 | integration | **Given** a damage charge **when** it has no link, an `undecided` or `dismissed` finding, or a discrepancy from another rental **then** `CHARGE_LINK_REQUIRED` returns. A `confirmed` finding or an own-rental discrepancy succeeds. | RF-024 |
| RFT-029 | integration | **Given** a discrepancy with a live charge **when** a second charge is proposed **then** `CHARGE_DUPLICATE_LINK` returns; after the first is rejected or reversed it succeeds. A discrepancy with a pending deposit adjustment also returns `CHARGE_DUPLICATE_LINK`. | RF-025 |
| RFT-030 | integration | **Given** a `proposed` charge **when** the proposer sends `charge.approve` **then** `FORBIDDEN` with reason `separation_of_duties`. When another owner approves **then** one `charge_posted` entry exists. Two parallel approvals produce one entry. **Amended 2026-10-29, Wave 7:** (D-1, H-31) with two eligible approvers the `FORBIDDEN` carries no `solo_eligible`; the solo-owner exception is tested in RFT-073. | RF-026 |
| RFT-031 | integration | **Given** a `proposed` charge **when** another user rejects it, or the proposer withdraws it **then** it is `rejected` and the ledger is unchanged. Rejecting a posted or rejected charge returns `INVALID_TRANSITION`. | RF-027 |
| RFT-032 | integration | **Given** a posted charge **when** the owner sends `charge.reverse` with a reason **then** one reversal exists and the charge is reversed. A second reverse returns `ALREADY_REVERSED`. Operations gets `FORBIDDEN`. **Amended 2026-10-29, Wave 7:** a posted period `rent` charge and an `extension` charge can be reversed, and the period then reads `reversed` with no extra write; a charge on a tax invoice, and a `tax` charge, return `CHARGE_ALREADY_INVOICED` naming the invoice and write nothing. | RF-028 |
| RFT-033 | integration | **Given** an AI-suggestion actor, a vendor session, a capability link and a `system` actor **when** each calls `charge.propose`, `charge.approve` or `payment.record` **then** each is `FORBIDDEN`. A static check shows no import from the AI module into the finance command handlers. **Amended 2026-10-29, Wave 7:** a static check shows `billing.postDuePeriods`, `billing.period.repost`, `rental.cancel`, `taxInvoice.issue` and `creditNote.approve` reach the ledger only through `postRentCharges`, `reverseRentCharges`, the tax posting or `postCreditNote`, and never import the `charge.propose`, `charge.approve` or `payment.record` handlers. | RF-029 |
| RFT-034 | integration | **Given** an owner **when** `payment.record` runs with valid fields **then** one `payment_recorded` entry exists and the new balance returns. A `received_on` in the future, a note of 201 characters or amount 0 returns `VALIDATION_FAILED`. An operations user without a rental returns `FORBIDDEN`. | RF-030 |
| RFT-035 | unit | **Given** references " utr 4471 2345 6789 " and "447112345678" **when** normalized **then** both become upper-case without spaces. UPI, NEFT and cheque with no reference fail; cash passes. A 10-digit UPI reference only produces a warning. | RF-031 |
| RFT-036 | integration | **Given** a recorded payment with UPI reference R **when** another `payment.record` with a new `command_id` and the same reference arrives **then** `409 DUPLICATE_PAYMENT_REFERENCE` names the earlier entry. With `acknowledge_duplicate` it records and stores the link. A reference equal to a deposit entry's reference also warns. When the earlier payment is fully reversed no warning appears. | RF-032 |
| RFT-037 | integration | **Given** one `payment.record` command **when** it is sent twice in sequence and then ten times in parallel with the same `command_id` **then** exactly one `payment_recorded` entry exists and every response carries the same result. | RF-033 |
| RFT-038 | integration | **Given** two parallel `payment.record` commands with different `command_id`s and the same reference **when** both run **then** exactly one commits and the other gets `DUPLICATE_PAYMENT_REFERENCE`. | RF-032, RF-033 |
| RFT-039 | integration | **Given** the posting function with `source = gateway` and `idempotency_key = K` **when** it is called five times, concurrently and in sequence, **then** one entry exists (repeated callback never double-posts). | RF-033 |
| RFT-040 | integration | **Given** ₹1,20,000 due **when** ₹60,000 is recorded **then** the amount due is ₹60,000 exactly; a second ₹60,000 makes it ₹0. | RF-034 |
| RFT-041 | integration | **Given** ₹1,20,000 due **when** ₹1,50,000 is recorded without `acknowledge_overpayment` **then** `OVERPAYMENT_NEEDS_CONFIRMATION` returns with excess ₹30,000 and nothing is written. With the flag it records, due is ₹0 and credit is ₹30,000. No refund command exists in the registry. | RF-035 |
| RFT-042 | integration | **Given** a rental due ₹20,000 and the customer owing ₹90,000 in total **when** a ₹25,000 payment is tagged to that rental **then** the overpayment check uses ₹20,000, and an operations user's response contains no customer-level figure. | RF-035, RF-051 |
| RFT-043 | integration | **Given** a payment **when** `payment.reverse` runs with a reason **then** one full-amount `reversal` exists, the payment stays visible, and the same reference can be recorded again. A second reverse returns `ALREADY_REVERSED`. Operations gets `FORBIDDEN`. | RF-036 |
| RFT-044 | integration | **Given** a ₹10,000 payment against ₹7,000 due (credit ₹3,000) and a later ₹2,000 charge (credit now ₹1,000) **when** the payment is reversed **then** the full ₹10,000 is reversed, the credit is removed, the amount due is ₹9,000, and the confirmation response shows before and after. | RF-037 |
| RFT-045 | unit | **Given** charges, payments, a reversed charge, a reversed payment, a deposit entry and an estimated late fee **when** the balance is computed **then** net, due, credit and estimated follow the Appendix B table, deposits are excluded and estimated is apart. **Amended 2026-10-29, Wave 7:** adding a `tax` charge, a partial credit-note reversal and two scheduled periods: net and due include the tax and subtract the partial reversal, and the scheduled amounts are reported apart and change nothing. | RF-038 |
| RFT-046 | integration | **Given** a customer with entries across two months **when** the statement for a range is read **then** entries are newest first with source links, the running net, a "Reversed" marker on reversed entries, and the opening net. **Amended 2026-10-29, Wave 7:** a period rent entry reads "Rent, 1–30 Nov", and the customer's scheduled periods sit in a "Scheduled" group outside the running net. | RF-039 |
| RFT-047 | integration | **Given** a payment posted at 2026-10-31T19:00:00Z and org tz `Asia/Kolkata` **when** October and November statements and month totals are read **then** the entry's `posted_on` is 1 Nov and it appears in November only. | RF-040 |
| RFT-048 | integration | **Given** customers with due, zero and credit **when** `finance.receivables` is read **then** only those with due above 0 return, sorted by due, with estimated and last payment date, no aging fields, and operations gets `FORBIDDEN`. | RF-041 |
| RFT-049 | integration | **Given** a customer whose preferred locale is `hi-IN` **when** `finance.statementPdf` renders **then** labels are in Hindi, amounts use `en-IN` grouping with Latin digits, the header text is the legal text, and no file is stored. With no preference the org default, then `en-IN`, is used. | RF-042 |
| RFT-050 | integration | **Given** the PowerSync sync rules **when** a leak test enumerates every bucket for every role **then** no ledger, payment, charge, invoice or price-policy table appears. Offline, the money reads return the unavailable state. | RF-043 |
| RFT-051 | integration | **Given** posted charges, an estimated late fee, a proposed charge and a deposit **when** `invoice.createDraft` runs **then** the snapshot holds only the selected posted charges, with state `draft`. With nothing postable it returns `INVOICE_EMPTY`. `UPDATE` and `DELETE` on the draft fail. **Amended 2026-10-29, Wave 7:** a draft started from a billed period has that charge pre-selected, and its line carries the period start and end and the label "Rent, 1–30 Nov". | RF-044 |
| RFT-052 | integration | **Given** prefix INV **when** ten drafts are created in parallel **then** numbers are unique and consecutive. A rolled-back create leaves no gap. After a prefix change only new drafts use it, and no number is reused. | RF-045 |
| RFT-053 | integration | **Given** a rental with one returned and one unreturned line **when** a draft is created **then** it lists all posted charges, line one as "Returned {date}" and line two as "Not returned yet", the rental status is unchanged, and no deposit entry is written. | RF-046 |
| RFT-054 | integration | **Given** a draft of three pages **when** `invoice.renderPdf` runs in `hi-IN` **then** the PDF has the DRAFT header, watermark and footer on every page, the stored record has the locale, legal-text version, template version and file hash, and a locale without approved legal text falls back to the `en-IN` text. | RF-047 |
| RFT-055 | visual | **Given** the PDF in all seven locales **when** rendered **then** no glyph is missing or clipped, digits are Latin, and the 40% expansion in Hindi and Tamil keeps every column readable. | RF-047, RF-042 |
| RFT-056 | unit | **Given** a draft payload and its PDF text **when** inspected **then** no tax line, rate, IRN or e-invoice field exists, the no-tax statement is present, and a GSTIN prints only when stored and enabled. **Amended 2026-10-29, Wave 7:** with the `tax_invoicing` flag on and a tax invoice issued from the draft, the draft and its PDF still carry no tax line and keep the DRAFT marking. | RF-048 |
| RFT-057 | integration | **Given** a template update **when** it is saved **then** a new version exists with typed toggles. A prefix of "inv_1" or 9 characters, or terms of 501 characters, returns `VALIDATION_FAILED`. Operations gets `FORBIDDEN`. **Amended 2026-10-29, Wave 7:** the organization GSTIN toggle prints the tax-profile GSTIN; with no profile GSTIN it is disabled with a reason. | RF-049 |
| RFT-058 | integration | **Given** org A and org B **when** org A requests a policy, charge, payment or invoice id of org B, or a query runs with no `app.org_id` **then** `404 NOT_FOUND` or zero rows return. Each denied attempt has an audit entry. | RF-050 |
| RFT-059 | integration | **Given** operations, warehouse and technician sessions **when** `finance.rentalMoney` and the customer-level reads are called **then** operations gets only that rental's figures and `FORBIDDEN` for customer balance, statement and receivables; warehouse and technician get no money fields (hidden, not zero). | RF-051 |
| RFT-060 | e2e-web | **Given** the Record payment dialog **when** the user double-clicks "Record payment", then retries after a simulated network error **then** one entry exists and the retry reused the `command_id`. After editing the amount, a new id is used. The duplicate and overpayment prompts show inline with the balance after. | RF-052 |
| RFT-061 | e2e-web | **Given** a payment and a posted charge **when** the owner opens Reverse **then** `ConfirmDangerous` shows the consequence text (including removed credit where it applies) and "Reverse" stays disabled until a reason is chosen. | RF-053 |
| RFT-062 | e2e-mobile | **Given** an owner on the phone **when** the statement and the rental money panel open **then** they are read-only with no money control, and offline they show the unavailable state. In web, going offline disables every money command with `common.offline.needsConnection`. | RF-054, RF-043 |
| RFT-063 | e2e-web | **Given** a rental with an estimated late fee **when** the statement, panel and draft invoice screens render **then** estimated sits in its own group outside every total and the due, and the DRAFT marker with icon and text is visible on every invoice screen and preview. **Amended 2026-10-29, Wave 7:** (RF-C14) a rental with scheduled periods shows them in a "Scheduled" group with icon and text, outside every total and the due, on the statement and the money panel. | RF-055, RF-020 |
| RFT-064 | e2e-web | **Given** each rejection in §6.4 **when** it is triggered (`PRICE_CHANGED` on reserve in the golden path, `DUPLICATE_PAYMENT_REFERENCE`, `OVERPAYMENT_NEEDS_CONFIRMATION`, `CHARGE_LINK_REQUIRED`, `CHARGE_DUPLICATE_LINK`, `POLICY_WINDOW_OVERLAP`, `ALREADY_REVERSED`) **then** the copy key shows, entered values are kept, and the delta view appears for `PRICE_CHANGED`. | RF-015, RF-032, RF-035, RF-024, RF-025, RF-003, RF-036 |
| RFT-065 | a11y | **Given** RF-S01..S11 **when** axe and the keyboard script run on web and the screen reader script on mobile RF-S04 and RF-S09 **then** focus order, names, live regions, field-linked errors, amounts spoken in full and icon-plus-text for qualifiers pass. | RF-055, RF-052, RF-053 |
| RFT-066 | visual | **Given** RF-S04, RF-S05 and RF-S10 in `hi-IN` with 40% longer strings **when** rendered **then** nothing clips, digits and amounts are Latin with `en-IN` grouping. | RF-055, RF-042 |
| RFT-067 | integration | **Given** a repeated `payment.record` from the §5.2 #10 payment-retry variant: first call succeeds, the response is lost, the client retries after reload with the same `command_id`, and a second person records the same UTR from a different device **when** both arrive **then** the balance reflects one payment, the retry returns the stored result, the second person sees `DUPLICATE_PAYMENT_REFERENCE`, and every attempt is audited. | RF-032, RF-033, RF-050 |
| RFT-068 | integration | **Given** a reserved rental with a `monthly` line (periods from 1 Nov) and a `weekly` line, start date in 5 days, and a handover completed early (offline) **when** the day arrives and `billing.postDuePeriods` runs twice in sequence, in parallel, and once after a simulated failure **then** exactly one rent entry exists for period 1 and one for the weekly line, none was posted by the handover, and a late handover does not move or duplicate rent. **Given** a `completed` rental whose monthly line was returned on 12 Dec with period 3 (from 1 Jan) unposted **when** the job runs **then** it supersedes period 3 `returned_early` and posts nothing; a return dated 1 Dec still lets period 2 post. A `released` line gets no entry. (Amended 2026-10-29, Wave 7: RF-C14.) | RF-056, RF-018 |
| RFT-069 | integration | **Given** proposed charges, some by the viewer, and customers with due above zero and estimates **when** `charges.pendingApproval` and `finance.receivables.summary` are read **then** the first returns only charges the viewer may approve and did not propose, the second the customer count and the total of billed amounts with estimates excluded; operations gets `FORBIDDEN` on the summary, both fail with `needs connection` offline and appear in no sync bucket. **Amended 2026-10-29, Wave 7:** `billing.periodsNotPosted` returns a period whose start date was 2 days ago and has no charge, with no amount field, to the owner only; operations gets `FORBIDDEN`; it is online only and in no sync bucket. | RF-057, RF-043 |
| RFT-070 | unit | **Given** a `monthly` line 31 Jan 2027–30 Apr 2027 at ₹2,500 and a `weekly` line **when** `pricing.preview` runs **then** the monthly line's `schedule[]` has 4 items (31 Jan–27 Feb, 28 Feb–30 Mar, 31 Mar–29 Apr, 30 Apr–30 May), each 2,50,000 paise with `posts_on` = its start, the subtotal equals their sum (10,00,000 paise), and the weekly line has no `schedule[]`. (Wave 7) | RF-008 |
| RFT-071 | integration | **Given** a rental past its start date, nothing dispatched, with period 1 posted and on an issued tax invoice **when** `rental.cancel` runs **then** `CHARGE_ALREADY_INVOICED` names the invoice, no reversal is written, no period is superseded and the rental state is unchanged. **When** a credit note fully credits period 1 and `rental.cancel` runs again **then** it succeeds, writes no second reversal for period 1, and supersedes the unposted periods `cancelled`. (Wave 7) | RF-058 |
| RFT-072 | integration | **Given** a ₹2,500.00 rent charge and a ₹450.00 `tax` charge on one tax invoice **when** a credit note for ₹500.00 + ₹90.00 is approved **then** `postCreditNote` posts two partial reversals referencing those entries and the credit note, the charge is not `reversed` and the due falls by ₹590.00; a second credit note for the remaining ₹2,000.00 + ₹360.00 makes both `reversed`. A credit that would take the sum of reversals of an entry above its amount fails the database check. A static check shows no AI, vendor, link or `system` path to `postCreditNote`. (Wave 7) | RF-059 |
| RFT-073 | integration | **Given** an org with one owner and one warehouse user and a charge proposed by the owner **when** the owner approves without `soloApproval` **then** `FORBIDDEN` with `separation_of_duties` and `solo_eligible: true`; **with** a 9-character reason **then** `VALIDATION_FAILED`; **with** a valid reason and `confirmed` **then** one `charge_posted` exists and the approval is flagged `self_approved` with the reason and eligible count 1. **Given** a second active owner **then** `FORBIDDEN` without `solo_eligible`. (Wave 7; D-1, H-31) | RF-026 |
| RFT-074 | integration | **Walk-through.** **Given** a `monthly` line 1 Nov 2026–31 Jan 2027 at ₹2,500 (3 periods) reserved on 28 Oct, extended on 15 Dec to 28 Feb (period 4, 1 Feb–28 Feb, kind `extension`, still scheduled) and returned on 10 Jan **when** the job has run every day to 1 Mar **then** the ledger holds exactly three `rent` entries (1 Nov, 1 Dec, 1 Jan, each 2,50,000 paise, linked to periods 1–3), no `extension` entry, no reversal and no late estimate; period 4 is superseded `returned_early`; the due before payments is 7,50,000 paise. (Wave 7) | RF-018, RF-056 |
| RFT-075 | e2e-web | **Given** a customer with billed ₹3,60,000, collected ₹2,40,000, an estimated late fee, a scheduled period and a deposit **when** RF-S04 and RF-S09 render **then** both show "Due now ₹1,20,000 = Billed − Collected" followed by the groups Billed, Collected, Estimated ("not in due"), Scheduled ("not in due") and Deposit ("not part of the balance"); the estimate, schedule and deposit are not in the due; "Record payment" is the primary on the statement and a secondary action on the rental panel. (2026-10-30, design) | RF-060, RF-055 |
| RFT-076 | e2e-web | **Given** a proposed charge by operations and the owner on Home **when** the owner opens its approval row **then** RF-S08 opens as a side sheet over Home and the same over the rental money panel, closing returns to the same page position, `/finance/charges/:chargeId` opens the same review as a page, a proposer sees `sa.approval.proposerReason` instead of Approve, a solo owner still needs the reason (RFT-073), and the ledger holds exactly one `charge_posted` after Approve. (2026-10-30, design) | RF-061, RF-026 |
| RFT-077 | e2e-web | **Given** ₹1,20,000 due **when** RF-S05 opens **then** the chip "Full due ₹1,20,000.00" is selected, "Other amount" opens the field, the method is a segmented control, the primary reads "Record ₹1,20,000.00" and follows an edited amount, and the duplicate and overpayment prompts and the single `command_id` per form still hold (RFT-041, RFT-060). (2026-10-30, design) | RF-062, RF-052 |
| RFT-078 | e2e-web | **Given** the owner and an operations user (setting of WSP-064 off) **when** `/settings/rates` opens **then** the owner sees RF-S01 and the rates move from Finance with no `/finance/pricing` entry in the sidebar; the operations user gets the 403 variant; superseding still ends the old window and edits or deletes remain unavailable (RFT-018, RFT-019). (2026-10-30, design) | RF-063, RF-001 |
| RFT-079 | e2e-web | **Given** the preview, the rental due, the statement tiles, the receivables total and the draft invoice **when** each renders with and without a posted `tax` charge **then** each total shows "excl. GST" or "incl. GST" beside it, no total is bare, and the draft invoice still reads "Total (no tax)". (2026-10-30, design) | RF-064 |
| RFT-080 | integration | **Given** an org with one owner and one warehouse user, and a charge proposed by the owner **when** the owner calls `charges.pendingApproval` **then** the charge is returned once with `solo_eligible: true`; the warehouse user gets nothing. **Given** a second active owner (or an operations user the policy lets approve charges) **then** the first owner's own charge is not returned to them and is returned to the other approver with `solo_eligible: false`. **Given** a pending, not accepted invite **then** the charge is still returned as solo-eligible. **Given** the row was read as solo-eligible and a second owner then accepts an invite **when** the first owner sends `charge.approve` with `soloApproval` **then** `FORBIDDEN` without `solo_eligible` and no `charge_posted` exists. A user of org B gets no row. (amended 2026-12-01, integration) | RF-057, RF-026 |
| RFT-081 | e2e-mobile | **Given** an owner with a pending charge proposed by operations, a pending deposit deduction and a proposed action **when** mobile Today opens online **then** "Needs your approval" lists the deduction (GP-S13) and the action (SA-S04) and not the charge; no mobile screen, sheet or deep link renders a control that sends `charge.approve`, `charge.reject`, `charge.propose`, `charge.reverse`, `payment.record`, `payment.reverse`, `invoice.*` or `pricePolicy.*` (static check of the mobile bundle's command calls plus a Maestro walk of every screen reachable by the owner). (amended 2026-12-01, integration) | RF-054 |
| RFT-082 | e2e-web | **Given** an owner on `/settings/rates` **then** the switch "Operations can set rates" shows off with its hint; **when** the owner turns it on **then** a toast confirms, and an operations user's next load of `/settings/rates` shows RF-S01 with "Add rate" and "Change rate" and no switch, and the quick start (ONB-S10) lets them enter a rate; **when** the owner turns it off **then** the operations user gets the 403 variant (SHL-018) on the next load; **given** a warehouse user **then** the route is 403 in both states and the switch never renders for operations. (amended 2026-12-01, founder-accepted) | RF-065, RF-063 |

Coverage of the required areas:
- Happy paths and failure paths: RFT-002..006, RFT-014, RFT-027..031, RFT-034..044, RFT-051.
- Offline behaviour: RFT-050, RFT-062.
- A revoked permission: RFT-032, RFT-043, RFT-057, RFT-059. Revoking `charge.approve` or `payment.record` mid-session makes the next command return `FORBIDDEN` (CMD-021).
- Tenant isolation: RFT-009, RFT-058.
- §5.2 scenario #10 payment-retry: RFT-037..039, RFT-067.
- UI states from §6.4: RFT-060..066.

Tools: Vitest, Testcontainers, Playwright (web), Maestro (mobile), axe (a11y).

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| RF-OQ-01 | Does a daily rental count the end date (1–3 Nov = 3 days) or not (= 2)? | Inclusive: 3 days (RF-009). Matches how operators say it. | Open |
| RF-OQ-02 | Where does the expected deposit per unit live? GP-001 shows it but has no source. | On the price policy (RF-001). GP's `deposit.record` records the actual amount. | Open (GP and asset-catalog to confirm) |
| RF-OQ-03 | Do extensions use the rental's locked rate or the policy current at extension time? | Locked rate from the snapshot (RF-012, RF-016); a policy change never reprices a running rental. | Open (EXN to confirm) |
| RF-OQ-04 | What is the default "charges and fees" threshold in the approval policy? | Point on, threshold ₹2,000 (WSP to set). Late fees above it need a second person; below it post under policy. | Open |
| RF-OQ-05 | Is there a grace period before a late fee starts? | None in P0. A "grace_given" amount reason lets the operator lower the proposal (RF-023). | Open |
| RF-OQ-06 | Is rent billed when the rental is reserved (RF-018) or when each line is handed over? | At reserve: it is online, and cancellation before dispatch reverses it cleanly (GP-007). Handover is offline-capable, so money cannot be posted from it. | Decided 2026-10-28 (H-25): rent is owed from the contract start date (RF-018, RF-056). A cancellation before the start date posts nothing. |
| RF-OQ-07 | Can credit be refunded or applied to a specific rental? | No in P0. Credit stays in the customer balance and nets against future charges. A refund is a payment reversal done outside the app. | Open |
| RF-OQ-08 | Who translates and versions the legal draft notice and no-tax text for the six Indian languages? | Founder-approved human translation before launch in each locale; English fallback until then (RF-047). | Open |
| RF-OQ-09 | Where does the customer's preferred locale live: customer, billing contact, or both? | Customer level, with a billing-contact override (CUS to confirm, §5.z). | Open |
| RF-OQ-10 | May operations approve charges below the threshold? | No; below the threshold the policy posts it, so no human approval is needed. | Open |
| RF-OQ-11 | May one posted charge appear on several drafts? | Yes. Drafts are non-binding snapshots; a legal invoice (FIN-10, P2) will add the single-use rule. | Open. Wave 7: still yes for drafts; the single-use rule applies only to tax invoices (PTI-019) |
| RF-OQ-12 | How far back may `received_on` go? | No limit, with a warning beyond 90 days; never in the future. | Open |
| RF-OQ-13 | Should charge approval move to the phone (an RF-S08 sheet on mobile Today)? | Not in v1 (founder, 2026-10-30, queue #111): RF-054 keeps every money command of this spec on the web. Revisit in v1.x with the mobile money read model (RF-043 keeps ledger reads online-only) | Decided (founder, 2026-12-01): proposed default (not in v1; v1.x open, queue #111) |

### 8.1 Decided defaults 2026-12-18 (wave 2 approval packet)

Added 2026-12-18 from the [wave 2 approval packet](../../plans/2026-12-18-wave-2-approval-packet.md) §2.6. Founder decision 2026-12-18: every proposed default below is accepted (Decided). Decision cells above are unchanged.

| OQ | Proposed default | Reason |
|---|---|---|
| RF-OQ-01 | Decided 2026-12-18 (founder: all defaults accepted): Keep: inclusive, 1–3 Nov = 3 days | How operators say it; it also fixes the ADR-0001 range as `[start, end + 1)` |
| RF-OQ-02 | Decided 2026-12-18 (founder: all defaults accepted): Keep: the expected deposit lives on the price policy; `deposit.record` records the actual amount | One source; GP-001 shows it |
| RF-OQ-03 | Decided 2026-12-18 (founder: all defaults accepted): Keep: extensions use the locked snapshot rate | A policy change never reprices a running rental |
| RF-OQ-04 | Decided 2026-12-18 (founder: all defaults accepted): Keep: "charges and fees" on, threshold ₹2,000, unless the default approval policy says otherwise | Small late fees post under policy; big ones need a second person |
| RF-OQ-05 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no grace period in v1; `grace_given` lowers a proposal | One less setting; staff keep discretion |
| RF-OQ-07 | Decided 2026-12-18 (founder: all defaults accepted): Keep: credit stays in the balance; refunds happen outside the app | No money leaves through Gearlivo (D-12) |
| RF-OQ-08 | Decided 2026-12-18 (founder: all defaults accepted): English only in v1 (D-4); human translation before each locale ships | No Indian-language money text at launch |
| RF-OQ-09 | Decided 2026-12-18 (founder: all defaults accepted): Keep: customer level, with a billing-contact override | Most customers have one language |
| RF-OQ-10 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no; below the threshold the policy posts it | No approval is needed below the line |
| RF-OQ-11 | Decided 2026-12-18 (founder: all defaults accepted): Keep: yes for drafts; the single-use rule is for tax invoices only (PTI-019) | Drafts are non-binding |
| RF-OQ-12 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no limit back, warning beyond 90 days, never in the future | Operators enter late; the warning catches typos |

## 9. Traceability

All 65 requirements (RF-001…065) are proven by at least one test (RFT-001…082); RF-065 by RFT-082 (amended 2026-12-01, founder-accepted). Integration 2026-12-01: the amended RF-054 by RFT-062 and RFT-081; the amended RF-057 by RFT-080. Design changes 2026-10-30: RF-060 by RFT-075; RF-061 by RFT-076; RF-062 by RFT-077 (and the amended RF-052 by RFT-060); RF-063 by RFT-078; RF-064 by RFT-079; the amended RF-055 by RFT-063. The Wave 7 amended requirements are proven by their amended tests and by RFT-070…074; RFT-074 is the worked example of a 3-month rental extended by one month and returned early in month 3. Every test proves at least one requirement. Every screen (RF-S01…S11) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8. Registry additions are in §5.x; cross-spec asks are in §5.z.

## Appendix A: Finance permission defaults

The workspace-and-team Appendix A is the single source (WSP-019). This table is this spec's request to it. Rows marked **existing** match A.4; rows marked **new** are requested in §5.x. Separation of duties applies to approval (WSP-024).

| Permission | owner | operations | warehouse | technician | Status |
|---|---|---|---|---|---|
| `finance.read` | yes (full ledger) | scoped: rental-level amounts | no | no | existing |
| `payment.record` | yes | yes (must name a rental) | no | no | existing |
| `payment.reverse` | yes | no | no | no | new |
| `pricePolicy.manage` | yes | scoped: only while the org setting "Operations can set rates" is on (WSP-064; amended 2026-12-01, founder-accepted) | no | no | new |
| `charge.propose` | yes | yes | no | no | new |
| `charge.approve` | scoped: not proposer, or solo-owner exception (WSP-053; D-1, H-31) | no | no | no | new |
| `charge.reject` | scoped: not proposer (proposer may withdraw) | no (own proposal only) | no | no | new |
| `charge.reverse` | yes | no | no | no | new |
| `invoice.manage` | yes | scoped: one rental | no | no | new |
| `invoiceTemplate.manage` | yes | no | no | no | new |
| `deposit.record`, `deposit.release`, `deposit.adjust.propose`, `deposit.adjust.approve` | as in rental-golden-path (not changed here) | | | | existing |

## Appendix B: Ledger entries and balance

Entry shape (one append-only table shared with the deposit entries of GP-029..033): `id`, `org_id`, `type`, `customer_id`, `rental_id` (nullable for an on-account payment), `rental_line_id` (nullable), `charge_id` / `payment_ref` link, `billing_period_id` (nullable; set on `rent` and `extension` charges of a `monthly` line, Wave 7), `tax_invoice_id` (nullable; set on `tax` charges, Wave 7), `credit_note_id` (nullable; set on credit-note reversals, Wave 7), `amount_paise` (bigint, > 0), `reverses_entry_id` (reversals only), `reason_code`, `reference` (normalized), `source`, `idempotency_key`, `command_id`, `actor_id`, `posted_at` (instant), `posted_on` (org date), `effective_from` (org date the amount is owed from: the period start, the line start, or the posting date for other charges; Wave 7). The sum of reversals of one entry never exceeds its amount (RF-059).

| Entry type | Qualifier | Effect on net (charges − payments) | Included in due? |
|---|---|---|---|
| `charge_posted` (rent, extension, late_fee, damage, missing_accessory, service, tax) | billed | + amount | yes |
| `payment_recorded` | collected | − amount | yes |
| `reversal` of a charge (full by `charge.reverse` or `reverseRentCharges`; full or partial by a credit note, RF-059) | billed (marked Reversed when the charge is fully reversed) | − amount | yes |
| `reversal` of a payment | collected (marked Reversed) | + amount | yes |
| `deposit_held`, `deposit_released`, `deposit_adjusted` | not in the balance (shown in a separate "Deposits" note) | none | no |
| Derived late estimate, `proposed` charge | estimated | none (not a ledger row) | no |
| Billing period with no charge yet (RBS-007 `scheduled`; Wave 7) | scheduled | none (not a ledger row) | no |

Formulas: `net = Σ(charge_posted) − Σ(payment_recorded) − Σ(charge reversals) + Σ(payment reversals)`; `due = max(net, 0)`; `credit = max(−net, 0)`; `estimated = Σ(derived late estimates) + Σ(proposed charges)`; `scheduled = Σ(amounts of scheduled billing periods)`, reported apart and never in `net` (Wave 7).

## Appendix C: Billable periods and rounding

Whole periods only (H-17). All dates are org calendar dates (RF-009). The billing periods of a `monthly` line use the same count and are worked in [recurring-billing-and-swaps Appendix A](../recurring-billing-and-swaps/spec.md#appendix-a-worked-period-examples) (Wave 7).

| Basis | Rule | Example |
|---|---|---|
| Daily | days = end − start + 1 | 1 Nov – 1 Nov = 1; 1 Nov – 3 Nov = 3 |
| Weekly | ⌈days ÷ 7⌉ | 1 Nov – 7 Nov = 1; 1 Nov – 8 Nov = 2 |
| Monthly | smallest k with `addMonths(start, k) − 1 day ≥ end`; `addMonths` clamps to the month's last day | 1 Nov – 30 Nov = 1; 1 Nov – 1 Dec = 2; 31 Jan – 27 Feb = 1; 31 Jan – 28 Feb = 2 |
| Late periods | the same rule applied from the day after the contractual end date to the return org date | End 1 Nov, back 9 Nov, weekly = 8 days = 2 periods |

Rounding: `late_estimate = (periods × rate_paise × late_fee_bp) ÷ 10000`, multiplied first, divided once, rounded half-up. Rate 12,345 paise, 15000 bp: 1 period = 18,517.5 → 18,518 paise (marked rounded); 2 periods = 37,035 exactly. Rent and extension amounts are exact products and never rounded.

Org-timezone boundary: an instant is converted to an org date before any period or month is decided. 2026-10-31T19:00:00Z is 1 Nov, 00:30 in `Asia/Kolkata` and belongs to November.

## Appendix D: Draft invoice PDF

| Region | Content | Configurable (RF-049) |
|---|---|---|
| Header and watermark (every page) | "Draft, not a tax invoice" in the locale's legal text (`rf.legal.draftNotice`, versioned), diagonal watermark | no |
| Organization block | Name; logo; address; GSTIN (print only) | yes (toggles) |
| Customer block | Name; billing address; GSTIN (print only) | yes (toggles) |
| Meta | Draft number (prefix + sequence), date (org date), rental reference | rental reference toggle |
| Lines | Description, serial number, status ("Returned {date}" / "Not returned yet"), amount | serial toggle |
| Totals | Total (no tax). "Not included" note for estimated charges is on screen only and never in the PDF total | no |
| Payment details | Bank account or UPI id | yes (toggle) |
| Balance summary | Amount received to date and amount due as of the snapshot | yes (toggle, default off) |
| Terms | Text up to 500 characters | yes |
| Footer (every page) | `rf.invoice.noTax`, page x of y, template version, legal-text version | no |

Rules: labels use the customer's preferred locale (fallback org default, then `en-IN`). Amounts use `en-IN` grouping and Latin digits in every locale. Fonts for Latin, Devanagari, Telugu, Tamil, Kannada and Bengali scripts are embedded. The legal text is never machine-translated.
