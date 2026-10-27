# Rental finance: pricing, charges, payments, statements, draft invoices — spec

- **Kind:** Full
- **Status:** Draft
- **Date:** 2026-10-28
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

## 1. Job to be done

Priya owns a laptop-rental business with 40 units out. Today the rates are in her head, late fees are argued on WhatsApp, payments are ticks in a sheet, and the "invoice" is a Word file. When Northwind returns a laptop two days late, she wants the system to say: "Estimated late fee ₹1,000, not billed yet". Ravi in operations proposes it, Priya approves it, and only then does it become a charge.

When Northwind pays ₹60,000 by UPI against a ₹1,20,000 bill, she types the amount and the UTR once. The balance shows ₹60,000 due, with every source entry listed and each marked billed, estimated or collected. If Ravi taps "Record" twice, or the bank reference is entered again tomorrow, the system must not count it twice. At month end she makes a draft invoice, marked DRAFT, and sends it to her accountant, who does the legal invoice in Tally.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Price policies: daily, weekly or monthly rate per asset model, effective-dated, non-overlapping, superseded rather than edited | Discounts, coupons, promotions, dynamic pricing, per-customer price lists (not in P0) |
| `pricing.preview` as a pure read: rental, extension delta, late estimate, service charge | Creating the draft rental and the reserve step → [rental-golden-path](../rental-golden-path/spec.md) (GP-001, GP-040 show this preview) |
| Whole billable periods (H-17) | Proration, recurring charges, swap pricing → `recurring-billing-and-swaps` (FIN-06, P1 outline) |
| Charges: rent, extension, late fee, damage or missing-accessory, service. Propose, approve, reject, reverse. Estimated until approved (H-18) | Deposit held, released, adjusted → rental-golden-path (GP-029..033). Vendor costs and vendor invoices → `vendors`. Repair or replacement workflow → `service-and-replacement` |
| Manual payments: UPI, NEFT, cash, cheque; partial; overpayment as credit; reversal with a reason | Payment gateway, payment links, repeated callbacks from a provider (FIN-07, P1 → `payments-and-tax-invoices`). This spec only guarantees the posting function is idempotent (RF-033) |
| Customer balance, statement, basic receivables list | Aging buckets, dunning, recurring billing → `recurring-billing-and-swaps` and `insights-and-analytics` (P1 outlines, prototype `receivables`) |
| Draft invoice record, numbering per org, PDF with configurable fields, DRAFT marking | GST computation, e-invoice, credit notes, formal tax invoice (FIN-10, P2). Accounting exports (FIN-08, P1) |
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
| Becomes accounting software (chart of accounts, journals, tax) | One ledger of five typed entries from vocabulary §10. No accounts, no journals, no tax lines, no filings. Invoices are DRAFT snapshots (RF-044, RF-047, RF-048). |
| Becomes a payment gateway | Manual entry of a bank or cash fact only. No card data, no provider callbacks in P0 (RF-033 only fixes idempotency for a later FIN-07). |
| Charges become a billing workflow builder | Fixed kinds, one approval point from WSP-023, one decision, separation of duties always on (RF-026, RF-027). |
| Statements become dunning or reminder messaging | No reminders, no email or WhatsApp sending of money documents in P0. |
| Pricing becomes a rules engine | Rate × whole periods, nothing else (RF-008..RF-011). No formulas, coupons, tiers or custom fields. |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| `owner` | `finance.read` (full ledger), `pricePolicy.manage`, `charge.propose`, `charge.approve` (not own proposal), `charge.reject`, `charge.reverse`, `payment.record`, `payment.reverse`, `invoice.manage`, `invoiceTemplate.manage` | Approve own charge (RF-026) |
| `operations` | `finance.read` **scoped to rental-level amounts**, `charge.propose`, `payment.record` (must name a rental), `invoice.manage` scoped to one rental | See the full ledger, a customer statement, receivables or price policy management. Approve, reverse or change rates |
| `warehouse` | none | Any money. GP-038 already hides money from them |
| `technician` | none | Any money |

Notes:
- Defaults are in [Appendix A](#appendix-a-finance-permission-defaults). Existing keys (`finance.read`, `payment.record`) match workspace-and-team Appendix A. New keys are requested in §5.x.
- Rental-level scope: the charges, estimates and payments tagged to **that rental**, plus its own due. Never another rental's figures and never a customer total (RF-051).
- The Finance sidebar item is owner-only (app-shell). Operations reach money only through the rental money panel (RF-S09) on a rental they can already read.
- A hidden button is not a permission check; every command is checked by `can()` on the server (CMD-008).

## 4. Requirements (EARS)

### 4.1 Price policies

| ID | Requirement | Type | PRD |
|---|---|---|---|
| RF-001 | The system shall store a price policy as: asset model, `rate_basis` (`daily`, `weekly`, `monthly`), `rate_paise` (integer > 0), optional `expected_deposit_paise` per unit, `late_fee_bp` (integer 0..30000, default 10000 = 100% of the rate), `effective_from` and optional `effective_to` as org calendar dates, and a version. Amounts are integer paise. | ubiquitous | RNT-03, FIN-01 |
| RF-002 | When a user with `pricePolicy.manage` submits `pricePolicy.create` for a model and rate basis that has no policy, the system shall create an open-ended policy from the chosen date. If the model and basis already have any policy, the system shall reject it and point to supersede. | event | RNT-03 |
| RF-003 | The system shall enforce with a database exclusion constraint (`daterange`, per `org_id`, model and basis) that policy windows never overlap. If a command would overlap a window, then the system shall reject it with `POLICY_WINDOW_OVERLAP` and show the clashing window. | unwanted | RNT-03 |
| RF-004 | When `pricePolicy.supersede` is submitted with a new rate and a new `effective_from` that is on or after today (org date) and after the current policy's start, the system shall set the old policy's `effective_to` to the day before and insert the new policy, in one transaction. If the date is not allowed, then it shall reject with `POLICY_DATE_INVALID`. Existing rentals keep their snapshot (RF-016). | event | RNT-03 |
| RF-005 | The system shall never edit or delete a policy's model, basis, rate, deposit, late-fee setting or start date. A trigger shall allow exactly one `UPDATE` on a row: setting `effective_to` from null to a date, by the supersede command. A rate change is a new policy. | ubiquitous | RNT-03, §5.1 #9 |
| RF-006 | When a rate or deposit is entered in rupees, the system shall accept at most two decimals and convert it exactly to paise. If there are more than two decimals, then it shall reject with `VALIDATION_FAILED` and never round the input. | unwanted | FIN-01, RNT-03 |

### 4.2 Price preview

| ID | Requirement | Type | PRD |
|---|---|---|---|
| RF-007 | The system shall provide `pricing.preview` as a pure read: no write, no side effect, the same result for the same inputs and the same policy set, scoped to the caller's organization. It shall require `finance.read` (any scope). | ubiquitous | RNT-01, RNT-03 |
| RF-008 | When a rental preview is requested with a start date, end date, rate basis and lines, the system shall return per line: asset model, rate, billable periods, subtotal, and the expected deposit, plus the total and the id and version of each policy used. It shall use the policy effective on the rental's start date (GP-001). | event | RNT-01, RNT-03 |
| RF-009 | The system shall bill whole periods only (H-17), computed from org calendar dates: daily = end − start + 1 days; weekly = ⌈days ÷ 7⌉; monthly = the smallest number of calendar months, counted from the start date with end-of-month clamping, that covers the end date. The minimum is 1 period. A return or other instant shall first be converted to an org date in the org timezone. Worked examples are in [Appendix C](#appendix-c-billable-periods-and-rounding). | ubiquitous | RNT-03, §5.1 #8, H-17 |
| RF-010 | The system shall compute every amount with integer (bigint) paise arithmetic and no floating point. Rate × periods is exact. The only rounding is the late-fee percentage (RF-013): half-up to whole paise, once, at the end, and the breakdown shall mark that row "rounded". | ubiquitous | FIN-01, §5.1 #9 |
| RF-011 | If any line has no policy effective for its model and basis on the date, then `pricing.preview` shall fail with `NO_PRICE_POLICY` naming the lines, and shall return no partial total. | unwanted | RNT-03 |
| RF-012 | When an extension preview is requested for a rental line with a new end date, the system shall return the old periods, new periods and the delta (new − old) × the rate stored in the line's snapshot (RF-016). The delta may be negative (a shortened rental). | event | RNT-06, FIN-02 |
| RF-013 | When a late preview is requested for a line past its contractual end date, the system shall return the late periods (whole periods in the line's basis after the contractual end date, up to the return date or "today" in org tz), and the estimate = periods × rate × `late_fee_bp` ÷ 10000, with qualifier `estimated`. | event | FIN-02, H-18 |
| RF-014 | When a service-charge preview is requested, the system shall echo the typed amount in paise, mark it `estimated`, and return the approval evaluation for "charges and fees" (point on or off, threshold met or not, policy version) using the shared function SA-032. The server decides again on submit. | event | FIN-02, ACT-04 |
| RF-015 | Where the preview was shown to the user, the system shall give it a `preview_hash` over the inputs and the resolved policy ids and rates. When `rental.reserve` carries a hash that no longer matches a fresh computation (for example a policy changed between draft and reserve), the system shall reserve nothing, respond `409 PRICE_CHANGED` with the new preview and the delta, and let the operator accept it by re-sending with the new hash. | optional | RNT-01, RNT-03 |
| RF-016 | When `rental.reserve` commits, the system shall store a price snapshot per line (policy id, rate, basis, periods, `late_fee_bp`, expected deposit). Later policy changes shall not alter the snapshot or any posted charge. Extension and late previews use the snapshot. | event | RNT-03, RNT-06 |

### 4.3 Ledger, rent and money commands

| ID | Requirement | Type | PRD |
|---|---|---|---|
| RF-017 | The system shall record money in one append-only ledger (vocabulary §10) with `amount_paise` as a `bigint` greater than 0, the entry type deciding the sign. `UPDATE` and `DELETE` shall be revoked. A correction shall be a `reversal` entry that references the entry it reverses, with a reason code and the actor (GP-033). | ubiquitous | FIN-01, §5.1 #9 |
| RF-018 | Rent is owed from the contract start date (H-25). The system shall post one `charge_posted` entry of kind `rent` per line from the snapshot, with `effective_from` = the start date, through `postRentCharges`: by the start-date job (RF-056), or in the `rental.reserve` transaction only when the start date is today or earlier in the org timezone. `rental.reserve` for a future start date posts nothing. `rental.cancel` of a draft or reserved rental before its start date posts nothing and needs no reversal; if rent was already posted (start date reached, line not dispatched), it shall post a `reversal` of each rent entry through `reverseRentCharges`. When an approved extension changes dates (EXN-042, SA-031), `postExtensionDelta` shall post, in the approval's transaction, `charge_posted` kind `extension` for a positive delta or a partial `reversal` of the rent entry for a negative delta, with `effective_from` = the new period's start. | event | RNT-03, RNT-06, FIN-01 |
| RF-019 | The system shall make every money command (`pricePolicy.*`, `charge.*`, `payment.*`, `invoice.*`) online-only with a client-generated `command_id` (CMD-004, CMD-010). A retry with the same `command_id` shall return the stored result and write nothing new. Natural-key constraints (RF-025, RF-032, RF-036) shall hold even if a client sends a new `command_id`. | ubiquitous | §5.1 #7, FND-04 |
| RF-020 | The system shall label every amount shown with one qualifier: `billed` (a posted charge), `collected` (a recorded payment), or `estimated` (a derived late estimate or a charge awaiting approval). It shall never write an `estimated` amount to the ledger, and shall never count it in the amount due. | ubiquitous | FIN-01, FIN-02, H-18 |
| RF-021 | If `charge.propose` targets a rental that is `draft` or `cancelled`, then the system shall reject it with `INVALID_TRANSITION`. Charges are allowed on `reserved`, `active`, `partially_returned` and `completed` rentals. | unwanted | FIN-02 |

### 4.4 Charges

| ID | Requirement | Type | PRD |
|---|---|---|---|
| RF-022 | The system shall give every charge a kind (`rent`, `extension`, `late_fee`, `damage`, `missing_accessory`, `service`), a non-null `rental_id`, and a customer taken from that rental. `late_fee` also links a rental line. `damage` and `missing_accessory` link a discrepancy or a confirmed inspection finding. `service` may link an action. | ubiquitous | FIN-02 |
| RF-023 | When `charge.propose` is submitted by a user with `charge.propose`, the system shall create the charge `proposed` with amount, estimate (if derived), a reason code when the amount differs from the estimate, and the policy version and result of the "charges and fees" evaluation (SA-022). Where approval is not required (point off or below the threshold), the system shall post the charge at once with approver `system` and an auto-approval reason (SA-023). | event | FIN-02, ACT-04, H-18 |
| RF-024 | If a `damage` or `missing_accessory` charge has no linked discrepancy, or links a finding that is not `confirmed`, or a link on another rental, then the system shall reject it with `CHARGE_LINK_REQUIRED`. | unwanted | FIN-02, §5.1 #4 |
| RF-025 | If a discrepancy or finding already has a live charge (`proposed` or posted and not reversed), or a pending or approved deposit adjustment (GP-031) for the same item, then the system shall reject a second charge with `CHARGE_DUPLICATE_LINK`. Money shall never be recovered twice for one item. | unwanted | FIN-02, FIN-03 |
| RF-026 | When `charge.approve` is submitted, the system shall reject it with `FORBIDDEN` (reason `separation_of_duties`) if the caller proposed the charge. Otherwise it shall, in one transaction, set the charge posted and insert exactly one `charge_posted` entry (unique per charge), recording approver, time and policy version. | event | ACT-04, WSP-024, §5.1 #5 |
| RF-027 | When `charge.reject` is submitted with a reason code, the system shall move a `proposed` charge to `rejected` and post nothing. The proposer may reject their own charge (a withdrawal). A charge that is already posted or rejected shall answer `INVALID_TRANSITION`. | event | ACT-04 |
| RF-028 | When `charge.reverse` is submitted by a user with `charge.reverse` for a posted charge with a reason code, the system shall insert one `reversal` entry for the full amount (unique per charge) and mark the charge reversed. If it is already reversed, the system shall answer `ALREADY_REVERSED`. | event | FIN-01, §5.1 #9 |
| RF-029 | The system shall have no code path from an AI result, a vendor update, a capability link or a `system` actor to `charge.propose`, `charge.approve` or `payment.record`. An AI suggestion may only prefill a form that a human submits. | ubiquitous | §5.1 #4, §6 AI never commits |

### 4.5 Payments

| ID | Requirement | Type | PRD |
|---|---|---|---|
| RF-030 | When a user with `payment.record` submits `payment.record` with customer (or rental, from which the customer follows), `amount_paise` > 0, method (`upi`, `neft`, `cash`, `cheque`), reference, `received_on` (an org date, not in the future) and an optional note of at most 200 characters, the system shall insert one `payment_recorded` entry and return the new balance for the caller's scope. A user without full-ledger scope shall name a rental. | event | FIN-01, FIN-05 |
| RF-031 | The system shall require a reference for `upi`, `neft` and `cheque` and make it optional for `cash`. It shall normalize a reference (trim, upper-case, remove inner spaces; at most 35 characters from A–Z, 0–9, `-`, `/`). A format that differs from the usual shape (12 digits for a UPI reference, 16 characters for a NEFT UTR, 6 digits for a cheque number) shall only warn, never block. | ubiquitous | FIN-05 |
| RF-032 | If the normalized reference with the same method already exists in the organization on a payment that is not fully reversed, or on a deposit entry (GP-029), then the system shall reject the command with `409 DUPLICATE_PAYMENT_REFERENCE`, naming the earlier entry. The caller may re-send with `acknowledge_duplicate` set, which records the link to the earlier entry. A transaction-level advisory lock on (organization, method, reference) shall serialize concurrent attempts. | unwanted | FIN-05, §5.1 #7, §5.2 #10 |
| RF-033 | When `payment.record` arrives again with a `command_id` already processed, or concurrently with the same `command_id`, the system shall return the stored result and commit at most one entry (CMD-010, CMD-012). The posting function shall take a `source` and an `idempotency_key` (`manual` and the `command_id` here), unique per organization, so that a later provider callback repeated any number of times cannot post twice. | unwanted | §5.1 #7, §5.2 #10, FIN-07 |
| RF-034 | When a payment is smaller than the amount due, the system shall record it as a partial payment and reduce the amount due by exactly that amount. | event | FIN-05 |
| RF-035 | If a payment is larger than the amount due in its scope (the rental's due if a rental is named, else the customer's), then the system shall reject it with `OVERPAYMENT_NEEDS_CONFIRMATION` and the excess, unless `acknowledge_overpayment` is set. Once acknowledged, the excess shall remain in the customer balance as credit. The system shall not refund credit in P0. | unwanted | FIN-05 |
| RF-036 | When `payment.reverse` is submitted by a user with `payment.reverse` with a reason code, the system shall insert one `reversal` entry for the full payment amount (unique per payment), and keep the original payment visible. If it is already reversed, the system shall answer `ALREADY_REVERSED`. The reference shall be free to use again. Partial reversal is not supported. | event | FIN-01, §5.1 #9 |
| RF-037 | When the reversed payment funded customer credit (the balance was below zero at any point after it), the system shall still reverse the full amount, remove that credit first, show the resulting amount due, and warn in the confirmation before the user commits. It shall not block the reversal. | event | FIN-05, §5.1 #9 |

### 4.6 Balance, statement and receivables

| ID | Requirement | Type | PRD |
|---|---|---|---|
| RF-038 | The system shall compute a customer's net as posted charges − recorded payments, adjusted by their reversals (a reversed charge subtracts, a reversed payment adds). Amount due = max(net, 0). Credit = max(−net, 0). Estimated amounts are reported apart. Deposit entries are not part of the net (shown separately, GP-029..033). | ubiquitous | FIN-01, FIN-05 |
| RF-039 | When a user with full-ledger `finance.read` opens a customer statement, the system shall list every source entry in a date range with date, type, qualifier, reference, linked rental, amount, running net, and a "Reversed" marker on reversed entries, newest first, with the opening net for the range. | event | FIN-01, FIN-05 |
| RF-040 | The system shall assign each ledger entry to the org-timezone calendar date of its posting (`posted_on`) and use that date for ranges and month totals. An entry posted at 2026-10-31T19:00Z (1 Nov, 00:30 IST) shall appear in November. | ubiquitous | §5.1 #8 |
| RF-041 | The system shall provide a basic receivables list for owners: customers with an amount due > 0, with due, estimated, last payment date and open rentals, sorted by amount due, searchable by customer. It shall have no aging buckets (P1). | ubiquitous | FIN-05 |
| RF-042 | When a statement PDF is requested, the system shall render labels in the customer's preferred locale (fallback: org default, then `en-IN`; H-24), with amounts in `en-IN` grouping and Latin digits, the header "Statement of account, not a tax document", and shall store nothing. The user may switch to `en-IN` for their own reading. | event | FIN-05, H-24 |
| RF-043 | The system shall serve ledger, statement and receivables reads online only, shall not place ledger, payment or charge tables in any sync bucket, and shall show a "needs connection" state when offline. | ubiquitous | FIN-01, §9.2 |

### 4.7 Draft invoices

| ID | Requirement | Type | PRD |
|---|---|---|---|
| RF-044 | When `invoice.createDraft` is submitted for one customer (and optionally one rental) with a selection of **posted** charges, the system shall store an immutable draft snapshot: customer and billing details as of now, the lines, their amounts, return status per line, total, and state `draft`. It shall exclude `estimated` amounts, proposed charges and deposits. If nothing postable is selected, it shall reject with `INVOICE_EMPTY`. `UPDATE` and `DELETE` on a draft are revoked; a changed bill is a new draft. | event | FIN-04 |
| RF-045 | The system shall number each draft from a per-organization counter inside the creating transaction, as a configurable prefix plus a zero-padded number, never reuse a number, and leave no gap when the transaction rolls back. Changing the prefix shall affect new drafts only. | ubiquitous | FIN-04 |
| RF-046 | When the rental is partially returned, the system shall still list all its posted charges, shall show each line as "Returned {date}" or "Not returned yet" as of the snapshot, shall not mark the rental complete, and shall not release or adjust any deposit. | event | FIN-04, §5.1 #6 |
| RF-047 | When `invoice.renderPdf` is submitted, the system shall render the snapshot to a PDF in the chosen locale (default: customer's preferred), with the template's enabled fields. It shall mark the file DRAFT with a header, a watermark and a footer on every page, saying "Draft, not a tax invoice" in the versioned, human-translated legal text of that locale. It shall record the locale, legal-text version, template version and file hash. If no approved translation of the legal text exists, it shall use the `en-IN` text. Fonts for all seven scripts shall be embedded. | event | FIN-04, H-24 |
| RF-048 | The system shall compute no tax: no GST lines, rates, e-invoice or IRN. A customer or organization GSTIN is printed only when stored and enabled in the template. The PDF shall state that amounts are shown without tax and statutory invoicing is done in the owner's accounting tool. | ubiquitous | FIN-04, PRD §1.4 |
| RF-049 | When `invoiceTemplate.update` is submitted by a user with `invoiceTemplate.manage`, the system shall save a new template version with typed toggles (logo, address, organization GSTIN, customer GSTIN, billing address, rental reference, serial numbers, bank or UPI details, balance summary), bank details, a terms text of at most 500 characters, and the number prefix (at most 8 characters, A–Z, 0–9, `-`). | event | FIN-04 |

### 4.8 Authorization, isolation, audit, visibility

| ID | Requirement | Type | PRD |
|---|---|---|---|
| RF-050 | The system shall check permission and scope on the server first for every command and read in §5 (CMD-008), isolate all rows by `org_id` with forced row-level security, answer another organization's ids with `404 NOT_FOUND`, and write an append-only audit entry for every command, including denied attempts. | ubiquitous | §9.2, FND-06 |
| RF-051 | While a user has `finance.read` scoped to rental level, the system shall return only that rental's charges, estimates, payments and due, and no customer-level balance, statement, receivables, other rental's figures or policy list. Hidden figures shall be hidden, never shown as zero (SA-054). Warehouse and technician shall get no money fields. | state | §9.2, FIN-01 |

### 4.9 UI behaviour

| ID | Requirement | Type | PRD |
|---|---|---|---|
| RF-052 | When the record-payment form opens, the UI shall create one `command_id` and keep it across retries of that same form, disable "Record" while the request is pending, and create a new id only after the user edits an amount, method or reference. It shall show the duplicate and overpayment prompts inline, and the balance after the payment. | event | FIN-05, §5.1 #7 |
| RF-053 | Before `payment.reverse` or `charge.reverse`, the UI shall use `ConfirmDangerous` with the consequence text (balance after, and credit removed where it applies) and require a reason code. | event | FIN-01 |
| RF-054 | While offline, the UI shall disable every money command with `common.offline.needsConnection`, show reads as unavailable (RF-043), and on mobile show only read-only views for owners. Mobile shall have no control that invokes a money command. | state | §3.4, H-10 |
| RF-055 | The UI shall show estimated amounts in a separate group from billed and collected, never inside a total or the amount due, and every invoice screen and PDF preview shall show the persistent marker "DRAFT, not a tax invoice" using icon and text. | ubiquitous | FIN-02, FIN-04 |
| RF-056 | While a line's rental is `reserved`, `active` or `partially_returned`, the system shall run a start-date job, idempotent per line (a natural-key constraint on line and kind `rent`), that calls `postRentCharges` for every line whose start date has been reached in the org timezone and that has no rent entry. A handover before or after the start date, offline or online, shall neither post rent nor move it, and the job shall retry until it succeeds. `postRentCharges` is a domain function, not `charge.propose`, so RF-029 still holds. | state | RNT-03, FIN-01, H-25 |
| RF-057 | The system shall expose two online reads for the Home exception rows, with no side effects (RF-043): `charges.pendingApproval`, which returns the proposed charges (and nothing else) that the viewer may approve under `charge.approve` and did not propose, as `{charge_id, kind, rental_id, since}` for exception X02, with amounts only where the viewer holds the matching `finance.read` scope (SA-054); and `finance.receivables.summary`, which returns the customer count and the total of billed amounts due, excluding estimated amounts (RF-055), for exception X19 and for `finance.read` full only. | ubiquitous | FIN-05, RPT-01 |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md). Every money command is **online-only** and carries a `command_id` (RF-019). Reads are served online (RF-043).

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `pricePolicy.create` | online-only | `pricePolicy.manage` | New open-ended policy | `POLICY_WINDOW_OVERLAP`, `VALIDATION_FAILED` | RF-001..003, RF-006 |
| `pricePolicy.supersede` | online-only | `pricePolicy.manage` | Old policy ends the day before; new policy starts | `POLICY_WINDOW_OVERLAP`, `POLICY_DATE_INVALID`, `STALE_STATE`, `VALIDATION_FAILED` | RF-003..006 |
| `charge.propose` | online-only | `charge.propose` | Charge `proposed`; or posted at once under policy | `CHARGE_LINK_REQUIRED`, `CHARGE_DUPLICATE_LINK`, `INVALID_TRANSITION`, `VALIDATION_FAILED` | RF-021..025, RF-029 |
| `charge.approve` | online-only | `charge.approve` (not proposer) | One `charge_posted` entry (billed) | `FORBIDDEN` (`separation_of_duties`), `INVALID_TRANSITION`, `STALE_STATE` | RF-026 |
| `charge.reject` | online-only | `charge.reject` (proposer may withdraw) | Charge `rejected`; nothing posted | `INVALID_TRANSITION`, `STALE_STATE`, `VALIDATION_FAILED` | RF-027 |
| `charge.reverse` | online-only | `charge.reverse` | One `reversal` entry; charge reversed | `ALREADY_REVERSED`, `INVALID_TRANSITION`, `VALIDATION_FAILED` | RF-028 |
| `payment.record` | online-only | `payment.record` (rental required without full-ledger scope) | One `payment_recorded` entry (collected) | `DUPLICATE_PAYMENT_REFERENCE`, `OVERPAYMENT_NEEDS_CONFIRMATION`, `VALIDATION_FAILED`, `FORBIDDEN` | RF-030..035 |
| `payment.reverse` | online-only | `payment.reverse` | One `reversal` entry for the full amount | `ALREADY_REVERSED`, `VALIDATION_FAILED` | RF-036, RF-037 |
| `invoice.createDraft` | online-only | `invoice.manage` (one rental when scoped) | Immutable draft snapshot with a number | `INVOICE_EMPTY`, `VALIDATION_FAILED` | RF-044..046 |
| `invoice.renderPdf` | online-only | `invoice.manage` | A PDF file linked to the draft | `NOT_FOUND`, `VALIDATION_FAILED` | RF-047, RF-048 |
| `invoiceTemplate.update` | online-only | `invoiceTemplate.manage` | New template version and prefix | `VALIDATION_FAILED` | RF-045, RF-049 |

Reads (not commands, online only, no side effects):

| Read | Permission | Used by | Requirements |
|---|---|---|---|
| `pricing.preview` | `finance.read` (any scope) | GP-001 and GP-040 (rental), EXN (extension delta), RF-S07 (late and service) | RF-007..014 |
| `finance.customerBalance(customerId)` | `finance.read` (full) | customers CUR-027, RF-S03, RF-S04 | RF-038 |
| `finance.statement(customerId, range)` | `finance.read` (full) | RF-S04 | RF-039, RF-040 |
| `finance.statementPdf(customerId, range, locale)` | `finance.read` (full) | RF-S04 | RF-042 |
| `finance.receivables(query)` | `finance.read` (full) | RF-S03 | RF-041 |
| `finance.rentalMoney(rentalId)` | `finance.read` (rental scope or full) | RF-S09 | RF-051 |
| `charges.pendingApproval` | `charge.approve` (viewer-filtered, not own proposals) | Home exception X02 | RF-057 |
| `finance.receivables.summary` | `finance.read` (full) | Home exception X19 | RF-057 |

Domain functions that other specs call inside their own transactions (not commands): `postRentCharges`, `reverseRentCharges`, `postExtensionDelta` (RF-018); `priceSnapshot` (RF-016).

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, online-only | `pricePolicy.create`, `pricePolicy.supersede`, `charge.propose`, `charge.approve`, `charge.reject`, `charge.reverse`, `payment.reverse`, `invoice.createDraft`, `invoice.renderPdf`, `invoiceTemplate.update`. (`payment.record` is already registered online-only.) The read `pricing.preview` is already reserved in vocabulary §13; add the `finance.*` reads of §5. |
| CMD §5.2 errors | `409 POLICY_WINDOW_OVERLAP` (`rf.error.policyOverlap`) · `422 POLICY_DATE_INVALID` (`rf.error.policyDateInvalid`) · `422 NO_PRICE_POLICY` (`rf.error.noPolicy`) · `409 PRICE_CHANGED` (`rf.error.priceChanged`) · `409 DUPLICATE_PAYMENT_REFERENCE` (`rf.error.duplicateReference`) · `409 OVERPAYMENT_NEEDS_CONFIRMATION` (`rf.error.overpayment`) · `409 ALREADY_REVERSED` (`rf.error.alreadyReversed`) · `409 CHARGE_DUPLICATE_LINK` (`rf.error.chargeDuplicateLink`) · `422 CHARGE_LINK_REQUIRED` (`rf.error.chargeLinkRequired`) · `422 INVOICE_EMPTY` (`rf.error.invoiceEmpty`). `FORBIDDEN` with reason `separation_of_duties` reuses `sa.error.selfApproval`. |
| Permission keys | New: `pricePolicy.manage`, `charge.propose`, `charge.approve`, `charge.reject`, `charge.reverse`, `payment.reverse`, `invoice.manage`, `invoiceTemplate.manage`. Existing and unchanged: `finance.read`, `payment.record`. Defaults in [Appendix A](#appendix-a-finance-permission-defaults). |
| `_vocabulary.md` | See §5.z |
| Approval policy | Uses the existing WSP-023 point "charge/fee". No new point. |

### 5.y Design-system requests

- `StateBadge` groups for `charge.state` (`proposed`, `posted`, `rejected`, `reversed`), `policy window` (`scheduled`, `active`, `ended`) and `invoice` (`draft`). Each has icon and text; the invoice badge text is the legal marker and is never shortened.
- `MoneyAmount` already supports the qualifier `estimated`, `billed`, `collected` (DS-030). Request a documented `negative` display for reversals ("−₹500.00") and a `credit` sign variant that reads "Credit ₹3,000", not a negative due. No new composite.
- `PriceBreakdown` rows with a "rounded" marker (RF-010) and an old / new / delta layout for RF-015 and RF-012. If the design system prefers, this is the `FieldDiff` request already made by smart-actions (5.y), reused here.
- `DataTable` column type "money, right-aligned, tabular numerals" with sticky running-net column. Use the existing component, no new composite.

### 5.z Cross-spec asks

- **_vocabulary.md (integrator):**
  - §10: add `charge.kind`: `rent`, `extension`, `late_fee`, `damage`, `missing_accessory`, `service`. Add `charge.state`: `proposed`, `posted`, `rejected`, `reversed`. Add `payment.method`: `upi`, `neft`, `cash`, `cheque`. Add `reversal.reason` for payments: `bounced_cheque`, `wrong_customer`, `wrong_amount`, `duplicate`, `other`; for charges: `wrong_amount`, `charged_in_error`, `customer_dispute_resolved`, `other`. Add `charge.decision_reason` (reject): `not_chargeable`, `wrong_amount`, `waived`, `withdrawn`. Add `charge.amount_reason` (amount differs from estimate): `partial_waiver`, `grace_given`, `extra_damage`, `other`.
  - §10: add `invoice.state`: `draft` (the only P0 value; FIN-10 adds issued states). Add `price_policy.window` (derived): `scheduled`, `active`, `ended`.
  - §10: state that deposit entries are excluded from the customer net (RF-038) and that `charge_posted` carries a `charge.kind`.
- **rental-golden-path:**
  - `rental.reserve` must carry the `preview_hash` and handle `409 PRICE_CHANGED` (RF-015; GP-056) and store the snapshot (RF-016). It calls `postRentCharges` only when the start date is today or earlier; otherwise rent posts from the start date by the RF-056 job (H-25). `rental.cancel` calls `reverseRentCharges` only if rent was already posted.
  - GP-001 and GP-040 call `pricing.preview`. Expected deposit comes from the policy's `expected_deposit_paise` (RF-001). Confirm this is where the figure lives (RF-OQ-02).
  - Host RF-S09 (the rental money panel) in rental detail, and a "Propose charge" entry on a discrepancy and on a confirmed finding (RF-S07).
  - A discrepancy resolved `charged_via_deposit` or a pending deposit adjustment blocks a charge for it (RF-025). The resolution `found`/`written_off` does not.
  - Deposit payment references must be queryable by RF-032.
- **extensions:** call `pricing.preview` kind `extension` and `postExtensionDelta` inside the approval transaction (RF-012, RF-018). A shortened rental posts a partial reversal, never an edit. Confirm the mapping (RF-OQ-03).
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
| RF-S01 | Price policies | W | Finance → Pricing: `/finance/pricing` | owner | Add rate | Sidebar Finance; asset model page | RF-001..006, RF-050 |
| RF-S02 | Policy dialog (create / supersede) | W | Over RF-S01 | owner | Save rate | RF-S01 row or "Add rate" | RF-002..006 |
| RF-S03 | Finance home: receivables | W | `/finance` | owner | Open statement | Sidebar Finance; Home | RF-041, RF-043, RF-055 |
| RF-S04 | Customer statement | M, W | W: `/finance/customers/:customerId`. M: `Customers/:customerId/statement` | owner | Record payment (W); none (M) | RF-S03; customer detail (CUR-027) | RF-038..043, RF-052..055 |
| RF-S05 | Record payment (dialog) | W | Over RF-S04 or RF-S09 | owner, operations (rental required) | Record payment | RF-S04, RF-S09 | RF-030..035, RF-052 |
| RF-S06 | Reverse entry (dialog) | W | Over RF-S04 or RF-S09 | owner | Reverse | RF-S04 row action | RF-028, RF-036, RF-037, RF-053 |
| RF-S07 | Propose charge (dialog) | W | Over rental detail, discrepancy, finding | owner, operations | Propose charge | RF-S09 "Propose charge"; discrepancy and finding rows | RF-013, RF-014, RF-021..025 |
| RF-S08 | Charge review | W | `/finance/charges/:chargeId` | owner (not proposer) | Approve and bill | `ApprovalBanner` in RF-S09; Home pending approvals | RF-023, RF-026, RF-027, RF-055 |
| RF-S09 | Rental money panel | M, W | Section in rental detail (hosted by GP) | owner, operations (rental scope) | Record payment (W) | Rental detail | RF-018, RF-020, RF-051, RF-054 |
| RF-S10 | Draft invoice (select, preview, PDF) | W | `/finance/invoices/:invoiceId`; "New draft" dialog first | owner; operations (one rental) | Create PDF | RF-S04, RF-S09 | RF-044..048, RF-055 |
| RF-S11 | Invoice template | W | `/finance/invoice-template` | owner | Save template | RF-S10 "Edit template"; Finance sub-nav | RF-045, RF-049 |

### 6.2 Per-screen spec

#### RF-S01 Price policies

- **Purpose:** *What we own* in money terms: what each model earns.
- **Content priority:**
  1. One row per asset model and basis: current rate, expected deposit, late-fee %, effective-from, status (`scheduled`, `active`, `ended`)
  2. History of earlier and scheduled windows per row (expandable, read-only)
  3. Models with no policy, flagged "No rate: can't be priced"
- **Actions:** primary "Add rate" (create); row action "Change rate" (supersede, RF-S02). No edit and no delete.
- **Data:** `usePricePolicies(modelId?)`; `pricePolicy.create`, `pricePolicy.supersede`.

```
Web RF-S01 (lg+)
┌ Finance / Pricing ───────────────────────────────────────────────────────┐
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
  1. Header tiles: Billed, Collected, Due (or Credit), and apart: Estimated (not in due). Deposits held shown as a note, not a tile.
  2. Date-range filter (org timezone), opening net for the range
  3. Entry table: date, qualifier + type, reference and rental link, amount, running net; reversed entries show "Reversed" and their reversal row
  4. Primary "Record payment" (W). Secondary: "Propose charge" (via rental), "New draft invoice", "Download statement" with language choice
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
│ 1 Nov  ▤ Billed  Nov rent · R-1031       ₹1,20,000   ₹1,20,000             │
│ 14 Oct ◷ Estimated  Late fee · DL-0412   ₹4,500      (not in running)      │
│ 12 Oct ✓ Collected  UPI 4471…  · R-1031 −₹1,20,000   ₹0                    │
│ 1 Oct  ▤ Billed  Oct rent · R-1031       ₹1,20,000   ₹1,20,000             │
│ Download statement  Language [Customer's: हिन्दी ▾]                         │
└───────────────────────────────────────────────────────────────────────────┘
```

#### RF-S05 Record payment

- **Content priority:** (1) customer and, if opened from a rental, the rental with its due; (2) amount (rupees, two decimals); (3) method (`RadioGroup`: UPI, NEFT, cash, cheque); (4) reference (label changes with method; soft format hint); (5) received on (date, default today, not in future); (6) optional note, 200 characters; (7) live line "Balance after this payment: ₹X" or "Credit ₹Y".
- **Inline prompts:** duplicate reference (shows the earlier entry, checkbox "This is a different payment"); overpayment ("₹X more than is due. The extra is kept as credit." with "Record anyway").
- **Primary:** "Record payment", disabled while pending (RF-052).
- **Data:** `payment.record`.

```
Web RF-S05 (dialog 480px)
┌ Record payment ─────────────────────────────┐
│ Northwind Tech · R-1031 · due ₹1,20,000.00   │
│ Amount        [ ₹ 60,000.00 ]                │
│ Method        (●) UPI ( ) NEFT ( ) Cash ( ) Cheque │
│ UPI reference [ 447112345678 ]  12 digits    │
│ Received on   [ 28 Oct 2026 ]                │
│ Note (optional, 200)  [                    ] │
│ Balance after this payment: ₹60,000.00 due   │
│ ⚠ This reference was recorded on 12 Oct.     │
│   [x] This is a different payment            │
│              [ Cancel ]  [ Record payment ]  │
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

- **Purpose:** *What changed*, who decides.
- **Content priority:** (1) what, for which rental and line, proposed by whom; (2) `PriceBreakdown`: estimate, proposed amount, reason code; (3) the linked discrepancy or finding and its evidence; (4) policy reason and version; (5) primary "Approve and bill", secondary "Reject" (reason code).
- If the viewer proposed it: Approve is replaced by `DisabledReason` `sa.approval.proposerReason`; Reject stays as "Withdraw".
- **Data:** `useCharge(id)`; `charge.approve`, `charge.reject`.

#### RF-S09 Rental money panel

- **Purpose:** *What to collect* on one rental.
- **Content priority:** (1) rental due; (2) groups: Billed (rent per line once the start date is reached, extension, approved charges), Collected (payments tagged to this rental), Estimated (late fee estimates and charges awaiting approval, each with qualifier and `ApprovalBanner` where it applies); (3) actions: Record payment, Propose charge, New draft invoice (W only; operations sees only these three and no customer total).
- **Mobile (owner, read-only):** the same groups without actions.
- **Data:** `useRentalMoney(rentalId)`.

#### RF-S10 Draft invoice

- **Purpose:** produce a draft bill the accountant can use.
- **Content priority:** (1) persistent marker "DRAFT, not a tax invoice" (`StateBadge`); (2) step "Select charges": posted charges of the customer (or one rental) with checkboxes; estimated and proposed charges are listed under "Not included"; (3) preview: number, customer, lines (each with return status), total, no tax; (4) language `Select` (default the customer's preferred); (5) primary "Create PDF"; secondary "Download", "Edit template".
- **Data:** `useInvoice(id)`; `invoice.createDraft`, `invoice.renderPdf`.

```
Web RF-S10 (lg+)
┌ Finance / Invoices / INV-0042 ───────────────────────────────────────────┐
│ [ ⚠ DRAFT — not a tax invoice ]                    Language [हिन्दी ▾]      │
│ Northwind Tech · 2 Nov 2026 · Rental R-1031                               │
│ Line                                    Status               Amount        │
│ Dell Latitude DL-0412 · Nov rent        Returned 3 Nov       ₹40,000.00    │
│ Dell Latitude DL-0388 · Nov rent        Not returned yet     ₹40,000.00    │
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
| Method choice | `RadioGroup` | `RadioGroup` | — | UPI, NEFT, cash, cheque |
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
| RF-S01 | `LoadingSkeleton` rows | `rf.policies.empty` | n/a | table with history | `StaleLabel` | `rf.offline.unavailable`; Add rate disabled `common.offline.needsConnection` | n/a | n/a | n/a | n/a | n/a | route 403 variant (SHL-018) for non-owner | n/a | `ErrorState` |
| RF-S02 | skeleton | form | n/a | form | n/a | Save disabled `common.offline.needsConnection` | "Saving…" | n/a | toast `rf.policy.saved` | `POLICY_WINDOW_OVERLAP` → `rf.error.policyOverlap`; `POLICY_DATE_INVALID` → `rf.error.policyDateInvalid`; `VALIDATION_FAILED` per field | `STALE_STATE` → `cmd.error.staleState`, reload the row | hidden for non-owner | Save until rate and date valid | `rf.error.generic` |
| RF-S03 | table skeleton | `rf.receivables.empty` | `common.empty.filtered.title` | table + total | `StaleLabel` | `rf.offline.unavailable` | n/a | n/a | n/a | n/a | n/a | sidebar item and route hidden for non-owner | n/a | `ErrorState` |
| RF-S04 | skeleton tiles + rows | `rf.statement.empty` | `rf.statement.empty` (range) | tiles + entries | `StaleLabel` | `rf.offline.unavailable` (reads need a connection) | n/a | n/a | n/a | n/a | n/a | hidden for operations, warehouse, technician (404 variant for missing) | Record payment disabled offline | `ErrorState` |
| RF-S05 | skeleton | form with defaults | n/a | form | n/a | Record disabled `common.offline.needsConnection` | "Recording…" | n/a | toast `rf.payment.saved` | `DUPLICATE_PAYMENT_REFERENCE` → `rf.error.duplicateReference`; `OVERPAYMENT_NEEDS_CONFIRMATION` → `rf.error.overpayment`; `VALIDATION_FAILED` per field; `FORBIDDEN` → `cmd.error.forbidden` | n/a (same command_id returns the stored result) | hidden for warehouse, technician | Record until amount, method, reference (when required) and date valid | `rf.error.generic` |
| RF-S06 | skeleton | n/a | n/a | consequence + reason | n/a | Reverse disabled `common.offline.needsConnection` | "Reversing…" | n/a | toast `rf.reverse.saved` | `ALREADY_REVERSED` → `rf.error.alreadyReversed`; `VALIDATION_FAILED` | `STALE_STATE` | hidden for non-owner | Reverse until reason chosen | `rf.error.generic` |
| RF-S07 | skeleton | form, preset rental | n/a | form + preview | n/a | Propose disabled `common.offline.needsConnection` | "Saving…" | n/a | toast `rf.charge.proposed` or `rf.charge.billed` | `CHARGE_LINK_REQUIRED` → `rf.error.chargeLinkRequired`; `CHARGE_DUPLICATE_LINK` → `rf.error.chargeDuplicateLink` (link to earlier); `INVALID_TRANSITION` → `cmd.error.invalidTransition`; `VALIDATION_FAILED` | `NO_PRICE_POLICY` → `rf.error.noPolicy` | hidden for warehouse, technician | Propose until link, amount and (if changed) reason valid | `rf.error.generic` |
| RF-S08 | skeleton | n/a | n/a | breakdown + decision | `StaleLabel` | Approve and Reject disabled | "Approving…" | n/a | → rental money panel, toast `rf.charge.approved` | `FORBIDDEN` → `sa.error.selfApproval`; `INVALID_TRANSITION` → `cmd.error.invalidTransition` | `STALE_STATE` → `cmd.error.staleState` | hidden without `charge.approve` | proposer: `sa.approval.proposerReason` | `ErrorState` |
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
| `rf.payment.submit` | Record payment | Primary | 16 | — |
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
| RFT-011 | unit | **Given** the table in Appendix C **when** periods are computed **then** every row matches: daily 1–1 Nov = 1, 1–3 Nov = 3; weekly 8 days = 2; monthly 1 Nov–30 Nov = 1, 1 Nov–1 Dec = 2, 31 Jan–27 Feb = 1, 31 Jan–28 Feb = 2; minimum 1. | RF-009 |
| RFT-012 | unit | **Given** a return instant 2026-10-31T19:00:00Z and a contractual end date 31 Oct **when** late periods are computed with org tz `Asia/Kolkata` **then** the return date is 1 Nov and the line is 1 day late. With `America/New_York` the return date is 31 Oct and it is not late. | RF-009 |
| RFT-013 | unit | **Given** random integer rates and period counts **when** totals are computed **then** each equals the exact bigint product with no float. **Given** rate 12,345 paise, 150%, 1 period **then** the late estimate is 18,518 paise and marked rounded; with 2 periods it is 37,035 paise exactly. | RF-010 |
| RFT-014 | integration | **Given** a model with no policy on the start date among three lines **when** the rental preview runs **then** `NO_PRICE_POLICY` lists that line and no partial total returns. | RF-011 |
| RFT-015 | unit | **Given** a monthly line snapshot at ₹2,500 (a later policy says ₹2,800) ending 30 Nov **when** an extension preview to 5 Dec runs **then** the delta is +1 period × ₹2,500. A preview shortening to 20 Nov gives the negative delta computed from old and new periods at the snapshot rate. | RF-012 |
| RFT-016 | unit | **Given** a weekly line whose contractual end date is 1 Nov and which is unreturned on 9 Nov (8 days late) **when** a late preview runs **then** it returns 2 periods and the estimate with qualifier `estimated`. A line returned on its end date returns 0. | RF-013 |
| RFT-017 | integration | **Given** the "charges and fees" point on with a threshold of ₹2,000 **when** a service preview for ₹1,500 and one for ₹2,500 run **then** both echo the amount as `estimated`; the first says approval is not required and the second says it is, each with the policy version. | RF-014 |
| RFT-018 | integration | **Given** a draft preview with hash H **when** a policy is superseded effective today, and then `rental.reserve` is sent with H **then** it returns `409 PRICE_CHANGED` with the new preview and delta, reserves nothing and posts no ledger entry. Re-sent with the new hash it reserves and stores the price snapshot; rent is posted from the start date (RF-018, RF-056). | RF-015 |
| RFT-019 | integration | **Given** a reserved rental **when** the policy is later superseded **then** the line snapshot, the posted rent entries and the extension preview still use the old rate. | RF-016 |
| RFT-020 | integration | **Given** the app database role **when** it runs `UPDATE` or `DELETE` on a ledger entry, or inserts amount 0 or negative **then** each fails. A `reversal` row stores the id of the entry it reverses, a reason code and the actor. | RF-017 |
| RFT-021 | integration | **Given** a draft with two lines **when** `rental.reserve` commits with a future start date **then** no rent entry exists. **When** the start date is reached **then** exactly two `charge_posted` rent entries exist from the snapshot, with `effective_from` = the start date. A reserve with a start date of today posts the two entries in the same transaction. If reserve fails with `RESERVATION_CONFLICT` none exist. `rental.cancel` before the start date leaves the ledger empty (no entry, no reversal); `rental.cancel` after the entries were posted adds a reversal per rent entry. An approved extension of +1 period posts an `extension` charge with `effective_from` = the new period's start; −1 period posts a partial reversal not larger than the rent entry. | RF-018 |
| RFT-022 | integration | **Given** each money command in §5 **when** it is sent twice with one `command_id` **then** the stored result returns and no table's row count changes. | RF-019 |
| RFT-023 | integration | **Given** a proposed charge **when** `charge.approve` and `payment.reverse` are repeated with new `command_id`s **then** the unique constraints leave exactly one posted entry per charge and one reversal per payment, and the repeat gets a typed error. | RF-019, RF-026, RF-036 |
| RFT-024 | integration | **Given** an overdue line with a derived estimate **when** the ledger, statement and receivables are read **then** the estimate appears only under `estimated`, the ledger row count is unchanged, and the amount due excludes it. | RF-020 |
| RFT-025 | integration | **Given** rentals in each status **when** `charge.propose` runs **then** `draft` and `cancelled` return `INVALID_TRANSITION`; `reserved`, `active`, `partially_returned` and `completed` succeed. | RF-021 |
| RFT-026 | integration | **Given** the charge table **when** a row is inserted without `rental_id`, or `late_fee` without a line, or a kind outside the list **then** the database rejects it. A charge's customer equals its rental's customer. | RF-022 |
| RFT-027 | integration | **Given** the point on with a ₹2,000 threshold **when** a ₹3,000 late fee is proposed **then** the charge is `proposed`, with policy version and evaluation stored, and no ledger entry exists. A ₹1,000 charge, or the point off, posts at once with approver `system` and the auto-approval reason. A changed amount without a reason code returns `VALIDATION_FAILED`. | RF-023 |
| RFT-028 | integration | **Given** a damage charge **when** it has no link, an `undecided` or `dismissed` finding, or a discrepancy from another rental **then** `CHARGE_LINK_REQUIRED` returns. A `confirmed` finding or an own-rental discrepancy succeeds. | RF-024 |
| RFT-029 | integration | **Given** a discrepancy with a live charge **when** a second charge is proposed **then** `CHARGE_DUPLICATE_LINK` returns; after the first is rejected or reversed it succeeds. A discrepancy with a pending deposit adjustment also returns `CHARGE_DUPLICATE_LINK`. | RF-025 |
| RFT-030 | integration | **Given** a `proposed` charge **when** the proposer sends `charge.approve` **then** `FORBIDDEN` with reason `separation_of_duties`. When another owner approves **then** one `charge_posted` entry exists. Two parallel approvals produce one entry. | RF-026 |
| RFT-031 | integration | **Given** a `proposed` charge **when** another user rejects it, or the proposer withdraws it **then** it is `rejected` and the ledger is unchanged. Rejecting a posted or rejected charge returns `INVALID_TRANSITION`. | RF-027 |
| RFT-032 | integration | **Given** a posted charge **when** the owner sends `charge.reverse` with a reason **then** one reversal exists and the charge is reversed. A second reverse returns `ALREADY_REVERSED`. Operations gets `FORBIDDEN`. | RF-028 |
| RFT-033 | integration | **Given** an AI-suggestion actor, a vendor session, a capability link and a `system` actor **when** each calls `charge.propose`, `charge.approve` or `payment.record` **then** each is `FORBIDDEN`. A static check shows no import from the AI module into the finance command handlers. | RF-029 |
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
| RFT-045 | unit | **Given** charges, payments, a reversed charge, a reversed payment, a deposit entry and an estimated late fee **when** the balance is computed **then** net, due, credit and estimated follow the Appendix B table, deposits are excluded and estimated is apart. | RF-038 |
| RFT-046 | integration | **Given** a customer with entries across two months **when** the statement for a range is read **then** entries are newest first with source links, the running net, a "Reversed" marker on reversed entries, and the opening net. | RF-039 |
| RFT-047 | integration | **Given** a payment posted at 2026-10-31T19:00:00Z and org tz `Asia/Kolkata` **when** October and November statements and month totals are read **then** the entry's `posted_on` is 1 Nov and it appears in November only. | RF-040 |
| RFT-048 | integration | **Given** customers with due, zero and credit **when** `finance.receivables` is read **then** only those with due above 0 return, sorted by due, with estimated and last payment date, no aging fields, and operations gets `FORBIDDEN`. | RF-041 |
| RFT-049 | integration | **Given** a customer whose preferred locale is `hi-IN` **when** `finance.statementPdf` renders **then** labels are in Hindi, amounts use `en-IN` grouping with Latin digits, the header text is the legal text, and no file is stored. With no preference the org default, then `en-IN`, is used. | RF-042 |
| RFT-050 | integration | **Given** the PowerSync sync rules **when** a leak test enumerates every bucket for every role **then** no ledger, payment, charge, invoice or price-policy table appears. Offline, the money reads return the unavailable state. | RF-043 |
| RFT-051 | integration | **Given** posted charges, an estimated late fee, a proposed charge and a deposit **when** `invoice.createDraft` runs **then** the snapshot holds only the selected posted charges, with state `draft`. With nothing postable it returns `INVOICE_EMPTY`. `UPDATE` and `DELETE` on the draft fail. | RF-044 |
| RFT-052 | integration | **Given** prefix INV **when** ten drafts are created in parallel **then** numbers are unique and consecutive. A rolled-back create leaves no gap. After a prefix change only new drafts use it, and no number is reused. | RF-045 |
| RFT-053 | integration | **Given** a rental with one returned and one unreturned line **when** a draft is created **then** it lists all posted charges, line one as "Returned {date}" and line two as "Not returned yet", the rental status is unchanged, and no deposit entry is written. | RF-046 |
| RFT-054 | integration | **Given** a draft of three pages **when** `invoice.renderPdf` runs in `hi-IN` **then** the PDF has the DRAFT header, watermark and footer on every page, the stored record has the locale, legal-text version, template version and file hash, and a locale without approved legal text falls back to the `en-IN` text. | RF-047 |
| RFT-055 | visual | **Given** the PDF in all seven locales **when** rendered **then** no glyph is missing or clipped, digits are Latin, and the 40% expansion in Hindi and Tamil keeps every column readable. | RF-047, RF-042 |
| RFT-056 | unit | **Given** a draft payload and its PDF text **when** inspected **then** no tax line, rate, IRN or e-invoice field exists, the no-tax statement is present, and a GSTIN prints only when stored and enabled. | RF-048 |
| RFT-057 | integration | **Given** a template update **when** it is saved **then** a new version exists with typed toggles. A prefix of "inv_1" or 9 characters, or terms of 501 characters, returns `VALIDATION_FAILED`. Operations gets `FORBIDDEN`. | RF-049 |
| RFT-058 | integration | **Given** org A and org B **when** org A requests a policy, charge, payment or invoice id of org B, or a query runs with no `app.org_id` **then** `404 NOT_FOUND` or zero rows return. Each denied attempt has an audit entry. | RF-050 |
| RFT-059 | integration | **Given** operations, warehouse and technician sessions **when** `finance.rentalMoney` and the customer-level reads are called **then** operations gets only that rental's figures and `FORBIDDEN` for customer balance, statement and receivables; warehouse and technician get no money fields (hidden, not zero). | RF-051 |
| RFT-060 | e2e-web | **Given** the Record payment dialog **when** the user double-clicks "Record payment", then retries after a simulated network error **then** one entry exists and the retry reused the `command_id`. After editing the amount, a new id is used. The duplicate and overpayment prompts show inline with the balance after. | RF-052 |
| RFT-061 | e2e-web | **Given** a payment and a posted charge **when** the owner opens Reverse **then** `ConfirmDangerous` shows the consequence text (including removed credit where it applies) and "Reverse" stays disabled until a reason is chosen. | RF-053 |
| RFT-062 | e2e-mobile | **Given** an owner on the phone **when** the statement and the rental money panel open **then** they are read-only with no money control, and offline they show the unavailable state. In web, going offline disables every money command with `common.offline.needsConnection`. | RF-054, RF-043 |
| RFT-063 | e2e-web | **Given** a rental with an estimated late fee **when** the statement, panel and draft invoice screens render **then** estimated sits in its own group outside every total and the due, and the DRAFT marker with icon and text is visible on every invoice screen and preview. | RF-055, RF-020 |
| RFT-064 | e2e-web | **Given** each rejection in §6.4 **when** it is triggered (`PRICE_CHANGED` on reserve in the golden path, `DUPLICATE_PAYMENT_REFERENCE`, `OVERPAYMENT_NEEDS_CONFIRMATION`, `CHARGE_LINK_REQUIRED`, `CHARGE_DUPLICATE_LINK`, `POLICY_WINDOW_OVERLAP`, `ALREADY_REVERSED`) **then** the copy key shows, entered values are kept, and the delta view appears for `PRICE_CHANGED`. | RF-015, RF-032, RF-035, RF-024, RF-025, RF-003, RF-036 |
| RFT-065 | a11y | **Given** RF-S01..S11 **when** axe and the keyboard script run on web and the screen reader script on mobile RF-S04 and RF-S09 **then** focus order, names, live regions, field-linked errors, amounts spoken in full and icon-plus-text for qualifiers pass. | RF-055, RF-052, RF-053 |
| RFT-066 | visual | **Given** RF-S04, RF-S05 and RF-S10 in `hi-IN` with 40% longer strings **when** rendered **then** nothing clips, digits and amounts are Latin with `en-IN` grouping. | RF-055, RF-042 |
| RFT-067 | integration | **Given** a repeated `payment.record` from the §5.2 #10 payment-retry variant: first call succeeds, the response is lost, the client retries after reload with the same `command_id`, and a second person records the same UTR from a different device **when** both arrive **then** the balance reflects one payment, the retry returns the stored result, the second person sees `DUPLICATE_PAYMENT_REFERENCE`, and every attempt is audited. | RF-032, RF-033, RF-050 |
| RFT-068 | integration | **Given** a reserved rental with start date in 5 days and a handover completed early (offline) **when** the day arrives and the start-date job runs twice, and once after a simulated failure **then** exactly one rent entry per line exists, none was posted by the handover, and a late handover does not move or duplicate rent. | RF-056, RF-018 |
| RFT-069 | integration | **Given** proposed charges, some by the viewer, and customers with due above zero and estimates **when** `charges.pendingApproval` and `finance.receivables.summary` are read **then** the first returns only charges the viewer may approve and did not propose, the second the customer count and the total of billed amounts with estimates excluded; operations gets `FORBIDDEN` on the summary, both fail with `needs connection` offline and appear in no sync bucket. | RF-057, RF-043 |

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
| RF-OQ-11 | May one posted charge appear on several drafts? | Yes. Drafts are non-binding snapshots; a legal invoice (FIN-10, P2) will add the single-use rule. | Open |
| RF-OQ-12 | How far back may `received_on` go? | No limit, with a warning beyond 90 days; never in the future. | Open |

## 9. Traceability

All 57 requirements (RF-001…057) are proven by at least one test (RFT-001…069). Every test proves at least one requirement. Every screen (RF-S01…S11) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8. Registry additions are in §5.x; cross-spec asks are in §5.z.

## Appendix A: Finance permission defaults

The workspace-and-team Appendix A is the single source (WSP-019). This table is this spec's request to it. Rows marked **existing** match A.4; rows marked **new** are requested in §5.x. Separation of duties applies to approval (WSP-024).

| Permission | owner | operations | warehouse | technician | Status |
|---|---|---|---|---|---|
| `finance.read` | yes (full ledger) | scoped: rental-level amounts | no | no | existing |
| `payment.record` | yes | yes (must name a rental) | no | no | existing |
| `payment.reverse` | yes | no | no | no | new |
| `pricePolicy.manage` | yes | no | no | no | new |
| `charge.propose` | yes | yes | no | no | new |
| `charge.approve` | scoped: not proposer | no | no | no | new |
| `charge.reject` | scoped: not proposer (proposer may withdraw) | no (own proposal only) | no | no | new |
| `charge.reverse` | yes | no | no | no | new |
| `invoice.manage` | yes | scoped: one rental | no | no | new |
| `invoiceTemplate.manage` | yes | no | no | no | new |
| `deposit.record`, `deposit.release`, `deposit.adjust.propose`, `deposit.adjust.approve` | as in rental-golden-path (not changed here) | | | | existing |

## Appendix B: Ledger entries and balance

Entry shape (one append-only table shared with the deposit entries of GP-029..033): `id`, `org_id`, `type`, `customer_id`, `rental_id` (nullable for an on-account payment), `rental_line_id` (nullable), `charge_id` / `payment_ref` link, `amount_paise` (bigint, > 0), `reverses_entry_id` (reversals only), `reason_code`, `reference` (normalized), `source`, `idempotency_key`, `command_id`, `actor_id`, `posted_at` (instant), `posted_on` (org date).

| Entry type | Qualifier | Effect on net (charges − payments) | Included in due? |
|---|---|---|---|
| `charge_posted` (rent, extension, late_fee, damage, missing_accessory, service) | billed | + amount | yes |
| `payment_recorded` | collected | − amount | yes |
| `reversal` of a charge | billed (marked Reversed) | − amount | yes |
| `reversal` of a payment | collected (marked Reversed) | + amount | yes |
| `deposit_held`, `deposit_released`, `deposit_adjusted` | not in the balance (shown in a separate "Deposits" note) | none | no |
| Derived late estimate, `proposed` charge | estimated | none (not a ledger row) | no |

Formulas: `net = Σ(charge_posted) − Σ(payment_recorded) − Σ(charge reversals) + Σ(payment reversals)`; `due = max(net, 0)`; `credit = max(−net, 0)`; `estimated = Σ(derived late estimates) + Σ(proposed charges)`.

## Appendix C: Billable periods and rounding

Whole periods only (H-17). All dates are org calendar dates (RF-009).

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
