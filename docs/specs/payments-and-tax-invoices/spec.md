# Payments and tax invoices: GST tax invoice and credit note (v1 slice) — spec

- **Kind:** Full for the v1 slice (FIN-11). Everything marked **not in v1 slice** stays outline content (v1.x / P1 / P2) inside this file and is not buildable until promoted.
- **Status:** Approved (founder, 2026-12-18)
- **CA review: PENDING. A chartered-accountant (CA) review is a hard gate before this spec can be Approved**, and before any tax-invoice requirement ships. Requirements marked **(CA-gated)** and every row of [§2.3](#23-ca-review-gate) must be signed off in writing first. Until then this spec cannot reach Approved (AGENTS.md spec gate) and the platform flag `tax_invoicing` stays off (PTI-001). The CSV fallback (PTI-030..033) does not need the CA gate.
- **Date:** 2026-10-29
- **Amended (integration):** 2026-12-01, ADR-0020 cited at PTI-OQ-01; queue #88, #89, #101, #110: one `tax` charge per rental on the invoice (PTI-017, PTT-017, as RF-022); `payment_received` is SUB's notice, so a customer-payment notice here would need another name (§5.x); D-12 and D-1 are adopted (H-31), and whether D-1 covers credit notes stays open (PTI-OQ-26); `export.status` already used. Changed text is marked "(amended 2026-12-01, integration)". Status stays Draft; the CA gate is unchanged.
- **PRD IDs owned:** FIN-11 (P0, v1 slice, per [prd-addendum-proposal](../../strategy/prd-addendum-proposal.md)) · FIN-07 (P1: payment links and gateway, not in v1 slice) · FIN-10 (P2, narrowed to e-invoice IRN, QR and full compliance: not in v1 slice)
- **PRD IDs contributed:** FIN-04 (the draft invoice of rental-finance is the input of a tax invoice and is not changed), FIN-01 (the tax line and credit-note reversals are ledger entries), FIN-08 (the accounting CSV is a bounded slice; FIN-08 stays owned by [data-export-and-integrations](../data-export-and-integrations/spec.md), PTI-OQ-25), RNT-13 (the monthly period charge is the usual invoice line)
- **§5.2 scenarios tested:** none directly. PTT-018 (a repeated `taxInvoice.issue` produces one invoice) is the analogue of scenario #10.
- **Research:** [`docs/research/payments-and-tax-invoices.md`](../../research/payments-and-tax-invoices.md), non-overlap verdict **CLEAR**. Its unverified marks are carried into [§2.3](#23-ca-review-gate) and the open questions.
- **ADRs:** [ADR-0006](../../architecture/adr/0006-identity-authorization-tenancy.md) · [ADR-0010](../../architecture/adr/0010-jobs-outbox-email.md) · [ADR-0016](../../architecture/adr/0016-i18n-and-content.md). v1 needs a decision on the PDF engine (PTI-OQ-24, a small ADR). The gateway ADR is [ADR-0020](../../architecture/adr/0020-payment-gateway.md) (Proposed) and belongs to the v1.x part (PTI-OQ-01).
- **Depends on specs:** [rental-finance](../rental-finance/spec.md) (ledger, charges, draft invoice RF-044, template), [customers](../customers/spec.md) (legal name, GSTIN CUR-002, billing address), [workspace-and-team](../workspace-and-team/spec.md) (org settings, approval policy), [recurring-billing-and-swaps](../recurring-billing-and-swaps/spec.md) (period charges), [home-and-reports](../home-and-reports/spec.md) (export pipeline HOM-034..042), [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md)
- **Platforms:** Web admin (settings, invoices, credit notes, CSV export). Mobile (RN CLI): none in v1. External link page: the pay page is v1.x.
- **Prefixes:** requirements `PTI-` · tests `PTT-` · screens `PTI-S` · open questions `PTI-OQ-` · copy namespace `pti.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md) §10 (money), §14 (languages). New values are proposed in §5.z only.

**How to read this file.** Every requirement carries a **Slice** tag. `v1` is the FIN-11 slice. `v1.x` is kept from the outline and is **not in v1 slice**. A v1.x requirement has a test row, but nobody builds it until the promotion criteria (§10) are met. **No GST rule below is stated as settled law.** Rules that rest on a source that was not verified are marked (CA-gated), have a default, and are listed as a question for the CA.

**Money rule for the whole file:** money is integer paise and append-only. A correction is a credit note plus ledger reversals. Nothing is edited in place.

**Release plan (launch-scope §7.1, §7.2):** at the first release (M1) operators issue GST invoices from their own accounting tool, using the CSV fallback and the unchanged DRAFT invoices. The tax-invoice requirements ship at v1.1 after the CA signs off.

## 1. Job to be done

**Priya's customer Northwind** is a company that must claim input tax credit. It wants a proper GST tax invoice for each month's rent, with Priya's GSTIN, its own GSTIN, the right tax split and a number that never repeats or skips. Today Gearlivo's invoice is a DRAFT with no tax (RF-048), so Priya's accountant retypes everything into Tally or Zoho.

What Priya wants (**v1 slice, FIN-11**):

- Fill in her GST details once (GSTIN, address, state), and set the SAC code and tax rate for each kind of laptop herself, with her CA.
- Turn a draft invoice into a numbered GST tax invoice, with the right split (CGST and SGST, or IGST), a PDF that prints Hindi, Tamil or Telugu names correctly, and no way to edit it afterwards.
- If something was wrong, issue a credit note that points at the invoice, with a reason and a second person's approval.
- If her turnover needs e-invoicing (IRN), tell Gearlivo so that it does **not** pretend its PDF is the final invoice.
- Until the CA has signed off, export a CSV of posted charges and import it into Tally or Zoho, and issue the invoice there.

**Later (not in v1 slice):** send the customer a link to pay the dues and see it marked paid without typing UPI references (FIN-07), and IRN generation (FIN-10).

Evidence that would show the need for the later part (kept from the outline):

- Orgs asking for online payment or payment links in support requests.
- Time spent matching bank references manually.
- Customers refusing draft invoices, or accountants rebuilding invoices in Tally or Zoho (this last one is the v1 trigger).
- Prototype screen `pay-link` shows the later customer-side pay page.

## 2. Scope

### 2.1 In the v1 slice (FIN-11)

| In | Out of the v1 slice (and where it goes) |
|---|---|
| Org tax profile: GSTIN, legal name, address, state, registration type; per-org "e-invoice applies" flag (no IRN) | IRN generation, e-invoice QR, e-way bill, GST returns, books → never or FIN-10 (not in v1 slice) |
| Tax rules as org-editable data: SAC and rate per asset category and charge kind, effective-dated | Hard-coded SAC codes or rates → never (PTI-006) |
| GST tax invoice from a draft invoice: GSTIN fields, place of supply, CGST+SGST or IGST, tax computed in integer paise | Tax-inclusive pricing; reverse-charge cases; B2C QR rules → CA questions, v1.x |
| Gapless numbering per financial year and series, for invoices and credit notes | Gaps, reuse, edits → never |
| Credit note for corrections, with typed reason and a second approver; no in-place edits | Debit notes → v1.x if the CA asks |
| Invoice and credit-note PDF that shapes Indic text | Sending the PDF by email or WhatsApp → `notifications` / `reminders-and-channels` (not v1) |
| Fallback: CSV of posted charges for Tally or Zoho (works before and after the CA gate) | Native Tally or Zoho API sync → [data-export-and-integrations](../data-export-and-integrations/spec.md) |
| The CA review as a written release gate | Payment link per receivable, pay page, gateway checkout and callbacks, refunds, gateway credentials → v1.x (PTI-101..109) |

### 2.2 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | No. Every tax invoice line is a posted charge, and every charge has a `rental_id` (RF-022). The org tax profile and the tax rules are settings, not work items. |
| Can people send free-form messages to each other here? | No. A credit note has a typed reason and at most one short note (200 characters). Nothing is sent from the app in v1. |
| Would this look at home in a generic project or helpdesk tool? | No. It is the GST invoice for rented laptops. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| Becomes a payments or fintech product (wallets, payouts, lending) | (Not in v1 slice.) Collect rental dues through a licensed gateway only. No custody of funds, no payouts to third parties |
| Becomes accounting software (journals, GST returns) | Issues documents and exports; the external accounting system stays statutory truth. No journals, no returns, no chart of accounts |
| Pay page becomes a customer portal with messages | (Not in v1 slice.) One-purpose capability link: view amount and pay. No thread, no support form |
| Credit notes turn into a generic adjustment tool | A credit note only references an issued invoice, with typed reasons and limits |
| Becomes a tax engine | A rate table that the org edits, one fixed formula (PTI-013), no rules engine, no filing |

### 2.3 CA review gate

The review is a hard gate. Written sign-off must name the CA, the firm, the date and the version of this spec reviewed, and is attached to this file's header. Each question below must be answered; an answer may change a requirement or a default.

| # | Question for the CA | Requirement | Open question |
|---|---|---|---|
| CAQ-01 | Which orgs may issue a tax invoice from Gearlivo: only `regular` registrations? What about composition and unregistered orgs? | PTI-004 | PTI-OQ-17 |
| CAQ-02 | What is the place of supply for renting laptops to a GST-registered customer, and to an unregistered one? | PTI-011 | PTI-OQ-09 |
| CAQ-03 | When is the tax CGST+SGST and when IGST? Union-territory cases? Is a half rate on each correct? | PTI-012 | PTI-OQ-10 |
| CAQ-04 | Which SAC code and rate apply to each asset category (computers, other office machinery, monitors, accessories) today? The sources disagree (12% or 18%; a rate-change claim of 22 September 2025 could not be verified). | PTI-006, PTI-008 | PTI-OQ-08 |
| CAQ-05 | Are late fees, damage, missing-accessory and service recoveries taxable, and at which rate? Are deposits outside the invoice? | PTI-010 | PTI-OQ-15 |
| CAQ-06 | What are the mandatory particulars of a tax invoice (CGST Rule 46 could not be opened)? Is the field set of Appendix A complete? | PTI-027 | PTI-OQ-11 |
| CAQ-07 | Numbering: maximum length, allowed characters, one series per financial year, a separate series for credit notes. Is the format in Appendix B acceptable? | PTI-014..016 | PTI-OQ-12 |
| CAQ-08 | Which date decides the financial year and the time of supply: issue date or period? What about advance receipts and recurring monthly invoices (RBS)? | PTI-015, PTI-020 | PTI-OQ-13 |
| CAQ-09 | Rounding: per line or per invoice; of tax and of total; CGST+SGST total versus IGST total (PTI-013 example). | PTI-013 | PTI-OQ-14 |
| CAQ-10 | Credit notes: mandatory contents, time limit, tax reversal, and how a wrong credit note is corrected. | PTI-021..025 | PTI-OQ-16 |
| CAQ-11 | E-invoicing: the turnover threshold (secondary sources say above ₹5 crore, PAN level), any shorter reporting window (a 30-day limit for larger taxpayers was seen only in secondary sources), and when the org flag must be on. | PTI-005 | PTI-OQ-04, PTI-OQ-20 |
| CAQ-12 | Reverse charge: is printing "No" always correct for these supplies? | PTI-027 | PTI-OQ-18 |
| CAQ-13 | Which wording must be in English; may an invoice carry regional-language labels? | PTI-029 | PTI-OQ-19 |
| CAQ-14 | GST on a swap difference and on advance-billed monthly rent. | PTI-015, RBS-OQ-08 | PTI-OQ-13 |
| CAQ-15 | Is a charge amount tax-exclusive by default, and how must a tax-inclusive quote be handled? | PTI-010 | PTI-OQ-21 |
| CAQ-16 | GSTIN checks: structure, check character, and the state-code table. | PTI-003, PTI-011 | PTI-OQ-22 |
| CAQ-17 | Invoices to unregistered customers (B2C): any extra particulars or QR rules? | PTI-011 | PTI-OQ-23 |
| CAQ-18 | Is posting the tax as a receivable at issue time acceptable for the ledger view, given the accounting tool stays statutory truth? | PTI-017 | PTI-OQ-13 |

### 2.4 Outline rules mapped to requirements

The outline key rules `PTI-K01…K12` and open questions keep their IDs.

| Outline rule | Now covered by | Slice |
|---|---|---|
| PTI-K01 callbacks idempotent on provider id | PTI-101 | v1.x |
| PTI-K02 payment link is a scoped capability link | PTI-102 | v1.x |
| PTI-K03 amount fixed server-side; partial payment as org setting | PTI-103 | v1.x |
| PTI-K04 webhook verified; late callback shows "confirming" | PTI-104 | v1.x |
| PTI-K05 gateway money is an append-only entry; fees separate | PTI-105 | v1.x |
| PTI-K06 refund or chargeback is an approved reversal | PTI-106 | v1.x |
| PTI-K07 immutable, gapless invoice; corrections by credit note | PTI-014..020, PTI-025 | v1 |
| PTI-K08 credit note is a new document and a ledger reversal, approver not the proposer | PTI-021..024 | v1 |
| PTI-K09 GST logic reviewed by an expert; SAC and rate are org-editable data | PTI-001, PTI-006..009; section 2.3 | v1 |
| PTI-K10 AI never sends or changes money documents | PTI-026 (v1); PTI-109 (sending, v1.x) | v1 · v1.x |
| PTI-K11 gateway credentials per org, encrypted, rotation audited | PTI-107 | v1.x |
| PTI-K12 per-org "e-invoice applies" flag; no IRN | PTI-005 | v1 |

| Outline open question | Status now |
|---|---|
| PTI-OQ-01 gateway first | Open (v1.x) |
| PTI-OQ-02 who holds funds | Decided in principle (D-12, H-31): Gearlivo never receives operators' customer money; the gateway choice stays v1.x (amended 2026-12-01, integration) |
| PTI-OQ-03 partial payments | Open (v1.x) |
| PTI-OQ-04 is e-invoice in scope | **Answered for v1:** flag only, no IRN (PTI-005). Threshold stays an unverified CA question (PTI-OQ-20) |
| PTI-OQ-05 who owns the GST expert review | **Becomes the gate in section 2.3.** The founder engages a CA (WAVE-7-DECISIONS §5 item 3) |
| PTI-OQ-06 gateway fees to customer | Open (v1.x) |
| PTI-OQ-07 invoice at posting or on request | **Decided for v1:** on request, from a draft invoice (PTI-017) |
| PTI-OQ-08 SAC and rate per category | Open: data, not constants (PTI-006); CA confirms (CAQ-04) |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) | Cannot |
|---|---|---|
| `owner` | `taxSettings.manage`, `taxInvoice.issue`, `creditNote.propose`, `creditNote.approve` (not own proposal, except the solo-owner exception of WSP-053), `finance.read` (full), `export.request` | Approve own credit note unless the solo-owner exception of WSP-053 applies (PTI-022) |
| `operations` | none for tax documents. Keeps the draft-invoice access of RF (one rental) | Issue or view tax invoices, change tax settings, export for accounting |
| `warehouse` | none | Any money |
| `technician` | none | Any money |

Server-side checks are listed in §5. A hidden button is not a permission check. The solo-owner case (one owner who is both proposer and only eligible approver): D-1 is adopted (H-31) and WSP-053 applies it to the listed `*.approve` keys, which include `creditNote.approve` (PTI-OQ-26, decided 2026-12-01; amended after approval, founder-accepted 2026-12-01 in workspace-and-team, queue #122). (amended 2026-12-01, integration)

## 4. Requirements (EARS)

Slice column: `v1` is built; `v1.x` is **not in v1 slice**. **(CA-gated)** = the rule rests on an unverified source; it has a default and a question in section 2.3.

### 4.1 Gate, profile and e-invoice flag

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| PTI-001 | While the platform flag `tax_invoicing` is off, the system shall reject every `taxRule.*`, `taxSeries.*`, `taxInvoice.*` and `creditNote.*` command with `TAX_INVOICING_DISABLED`, hide those screens, and offer only the accounting CSV. The founder shall turn the flag on only after the CA sign-off of section 2.3 is attached to this spec's header. `taxProfile.update` stays available so orgs can fill their details first. | state | FIN-11, PTI-K09 | v1 |
| PTI-002 | The system shall keep the draft invoice of rental-finance (RF-044..RF-048, RF-055) unchanged, with its DRAFT marking, for every org. A tax invoice is a separate document type with its own number; a draft is never relabelled or edited into a tax invoice. | ubiquitous | FIN-11, FIN-04 | v1 |
| PTI-003 | When a user with `taxSettings.manage` submits `taxProfile.update`, the system shall store the org's legal name, GSTIN, registered address with a structured state, and registration type (`regular`, `composition`, `unregistered`). It shall check the GSTIN structure only (15 characters: 2-digit state code from the state table, a PAN-shaped block, an entity digit, `Z`, and a check character), uppercase it, make no external lookup, and warn (never block) when the GSTIN state code differs from the chosen state. The state-code table and check-character rule are (CA-gated). | event | FIN-11 | v1 |
| PTI-004 | (CA-gated) If an org issues a tax invoice and its profile has no GSTIN, no address state, a registration type other than `regular`, or the e-invoice flag unanswered, then the system shall reject `taxInvoice.issue` with `TAX_PROFILE_INCOMPLETE` listing the missing items. The UI shall show a disabled reason "Ask your CA" for composition and unregistered orgs. | unwanted | FIN-11 | v1 |
| PTI-005 | The system shall hold a per-org flag "e-invoice applies" with three values: not answered, yes, no. While it is `yes`, the system shall reject `taxInvoice.issue` and every `creditNote.*` command with `E_INVOICE_APPLIES`, shall never call a Gearlivo PDF the final tax invoice, and shall keep draft invoices and the CSV export available. Only the owner can change it, with a reason, and each change writes an audit entry with old and new value. The system shall contain no IRN, e-invoice QR or invoice-registration-portal code (PTI-K12). | state | FIN-11, FIN-10, PTI-K12 | v1 |

### 4.2 Tax rules (org-editable data)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| PTI-006 | The system shall store SAC and rate as org data, never as code constants: a `tax_rule` has a scope (`rental` for one `asset.category`, or `other_charge` for one `charge.kind`), `sac` (digits only), `rate_bp` (integer basis points, 0 to 4000), `effective_from`, optional `effective_to` and a version. A static check shall show no SAC code or GST rate literal outside seed text, tests and the suggestion list of PTI-008. | ubiquitous | FIN-11, PTI-K09 | v1 |
| PTI-007 | The system shall enforce with a database exclusion constraint that tax-rule windows never overlap per org and scope, shall change a rule only by `taxRule.supersede` (old rule ends the day before, new rule starts, in one transaction, never in the past), and shall allow no edit or delete of a rule's scope, SAC, rate or start date (trigger, as RF-005). An overlap shall be rejected with `TAX_RULE_OVERLAP`. | ubiquitous | FIN-11, §5.1 #9 | v1 |
| PTI-008 | Where the user is adding a rule for `laptop` or `desktop`, the system shall show the suggestion "SAC 997315 for rental of computers" and for other categories "SAC 997314 for office machinery excluding computers", labelled "From a public source, not verified. Confirm with your CA." A suggestion fills nothing in without the user saving it, and no rate is ever suggested or prefilled. | optional | FIN-11, PTI-K09 | v1 |
| PTI-009 | If any line of an invoice has no tax rule effective on the issue date for its category (or charge kind), then the system shall reject `taxInvoice.issue` with `TAX_RULE_MISSING` naming the lines, shall use no silent default, and shall issue no partial invoice. | unwanted | FIN-11 | v1 |

### 4.3 Computation

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| PTI-010 | (CA-gated) The system shall treat a posted charge's amount as the **taxable value, exclusive of tax**. Only `posted` charges of kind `rent`, `extension`, `late_fee`, `damage`, `missing_accessory` or `service` that have a tax rule can be invoiced; estimated and proposed amounts and deposit entries shall never be on a tax invoice. | ubiquitous | FIN-11, H-18 | v1 |
| PTI-011 | (CA-gated) The system shall store `place_of_supply_state` on each invoice, defaulting to the state of the customer's billing address (or of its GSTIN when no address state exists). The owner may override it with a reason (`contract_terms`, `recipient_location_differs`, `other`) and the preview shall show the override. If neither exists, the system shall reject with `PLACE_OF_SUPPLY_REQUIRED`. A customer with no GSTIN may be invoiced; its GSTIN line is then omitted. | event | FIN-11 | v1 |
| PTI-012 | (CA-gated) The system shall derive the supply type from the org's state and the place of supply: equal states give `intra_state` (CGST and SGST, each at half of the rate); different states give `inter_state` (IGST at the full rate). The type and the rates applied are stored per line. | ubiquitous | FIN-11 | v1 |
| PTI-013 | (CA-gated) The system shall compute tax per line with integer (bigint) paise and no floating point: `IGST = round_half_up(taxable × rate_bp ÷ 10000)`; `CGST = SGST = round_half_up(taxable × rate_bp ÷ 20000)`; invoice total = Σ taxable + Σ tax. A line where rounding occurred is marked "rounded" in the preview. The rounding level (line or invoice) is a CA question. Worked rows are in Appendix C. | ubiquitous | FIN-11, §5.1 #9 | v1 |

### 4.4 Numbering and issuing

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| PTI-014 | When a user with `taxSettings.manage` submits `taxSeries.create`, the system shall create a document series of type `tax_invoice` or `credit_note` with a prefix (2 to 4 characters, A to Z and 0 to 9), a sequence width (default 4), and an active state. A prefix shall not change after the series has issued a number. `taxSeries.retire` shall stop new numbers and never delete. Every org shall get one default series of each type on first use. | event | FIN-11, PTI-K07 | v1 |
| PTI-015 | (CA-gated) The system shall number each document as `<prefix>/<FY>/<sequence>`, for example `GL/26-27/0001`, where FY is the Indian financial year (1 April to 31 March) of the **issue date in the org timezone**. The sequence starts at 1 in each new financial year, per org and series. The full number shall not exceed 16 characters; if the next number would, the system shall reject with `SERIES_EXHAUSTED`. Appendix B has examples. | ubiquitous | FIN-11, PTI-K07 | v1 |
| PTI-016 | The system shall take each number from a counter row per (org, series, financial year), locked and incremented inside the issuing transaction, so numbers are consecutive and unique, a rolled-back transaction leaves no gap, parallel issues get consecutive numbers, and a number is never reused. A database unique constraint on (org, series, financial year, sequence) shall back this. | ubiquitous | FIN-11, PTI-K07 | v1 |
| PTI-017 | When a user with `taxInvoice.issue` submits `taxInvoice.issue` for one draft invoice (RF-044), a series and an optional place-of-supply override, the system shall in one transaction: check PTI-001, 004, 005, 009, 010, 011; take the number; store the immutable invoice (supplier, recipient, place of supply, lines with charge ids, description, SAC, rate, supply type, taxable value, tax split, totals, rounding marks); and, if total tax is above zero, post one `charge_posted` of kind `tax` **per rental on the invoice** (approver `system`, reason `tax_invoice_issued`), each equal to the tax of that rental's lines and linked to the invoice and that rental, so `rental_id` stays non-null (RF-022) and the amount due includes the tax (amended 2026-12-01, integration). If any step fails, nothing is stored and no number is used. | event | FIN-11, FIN-01 | v1 |
| PTI-018 | When `taxInvoice.issue` arrives again with a `command_id` already processed, the system shall return the stored result and write nothing new. If a different `command_id` targets a draft that already became an invoice, the system shall reject with `DRAFT_ALREADY_ISSUED` and name the number. | unwanted | FIN-11, §5.1 #7 | v1 |
| PTI-019 | The system shall let one posted charge appear on at most one tax invoice line, ever (unique constraint on the charge id). If a draft holds a charge already invoiced, then the system shall reject with `CHARGE_ALREADY_INVOICED` naming the invoice. If `charge.reverse` targets an invoiced charge, then the system shall reject it with `CHARGE_ALREADY_INVOICED`; the correction is a credit note. | unwanted | FIN-11, PTI-K07 | v1 |
| PTI-020 | The system shall make an issued invoice, its lines, its counter use and its snapshots immutable: `UPDATE` and `DELETE` revoked. It shall copy the supplier and recipient details as of the issue (a later change of a GSTIN or address changes nothing), and set the invoice date to the issue date in the org timezone with no back-dating or forward-dating. | ubiquitous | FIN-11, PTI-K07, §5.1 #9 | v1 |

### 4.5 Credit notes

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| PTI-021 | When a user with `creditNote.propose` submits `creditNote.propose` for one issued invoice with a reason (`price_correction`, `returned_early`, `service_issue`, `billing_error`, `other`), lines and an amount per line, the system shall create the credit note `proposed` with no number and no ledger effect. A line's amount shall not exceed the line's taxable value minus earlier credit; otherwise the system shall reject with `CREDIT_EXCEEDS_INVOICE`. Tax is computed with the invoice line's stored rate and supply type, not the current rule. | event | FIN-11, PTI-K08 | v1 |
| PTI-022 | When a user with `creditNote.approve` approves a `proposed` credit note, the system shall reject with `FORBIDDEN` (reason `separation_of_duties`) if the caller proposed it, unless the solo-owner exception of WSP-053 applies: then the command shall carry `soloApproval { reason, confirmed: true }` and the approval shall be flagged `self_approved` in the audit. Otherwise, in one transaction, it shall take the next number from the credit-note series, store the immutable credit note referencing the invoice, and post the ledger effect of PTI-024. | event | FIN-11, PTI-K08, §5.1 #5 | v1 |
| PTI-023 | When a `proposed` credit note is rejected with a reason (`not_needed`, `wrong_details`, `other`) or withdrawn by its proposer, the system shall mark it `rejected`, consume no number and change no ledger. | event | FIN-11 | v1 |
| PTI-024 | When a credit note is issued, the system shall post `reversal` entries for the credited taxable amount against the original charge(s) and for the credited tax against the `tax` charge of the credited line's rental (amended 2026-12-01, integration) (a partial amount is allowed; the sum of reversals of an entry never exceeds its amount). A charge becomes `reversed` only when fully credited. The invoice's derived state shall be `issued`, `partly_credited` or `fully_credited`. | event | FIN-11, FIN-01 | v1 |
| PTI-025 | The system shall make an issued credit note immutable (`UPDATE` and `DELETE` revoked) and shall never edit an issued invoice. A wrong credit note is not edited; how it is corrected is a CA question. | ubiquitous | FIN-11, PTI-K07 | v1 |
| PTI-026 | The system shall have no code path from an AI result, a vendor update, a capability link or a `system` actor to `taxInvoice.issue`, `creditNote.propose` or `creditNote.approve`. An AI suggestion may only prefill a form that a human submits (PTI-K10, RF-029). The `system` actor posts only the `tax` charges (one per rental) inside PTI-017 (amended 2026-12-01, integration). | ubiquitous | FIN-11, PTI-K10 | v1 |

### 4.6 PDF

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| PTI-027 | When `taxInvoice.renderPdf` or `creditNote.renderPdf` is submitted, the system shall render the stored snapshot, never recomputing it, with the field set of Appendix A (including the printed line "Tax payable on reverse charge: No", a (CA-gated) default). The PDF shall have no DRAFT marking and shall carry the document number, date, page x of y and the legal-text and template versions. The system shall record locale, versions and file hash for each render, and a re-render shall give the same figures. | event | FIN-11 | v1 |
| PTI-028 | The system shall shape Indic text correctly in the PDF with an OpenType shaping engine (not glyph-by-glyph mapping): conjuncts, vowel-sign reordering and ligatures in Devanagari, Telugu, Tamil, Kannada and Bengali print correctly in names, addresses and labels. Fonts shall be the Noto families of ADR-0016, embedded as subsets, with a text-extraction map so text can be selected and searched. Digits shall be Latin. | ubiquitous | FIN-11, H-24 | v1 |
| PTI-029 | (CA-gated) The system shall print the document heading and the legally required labels in English, and may print the customer's locale labels beside them only from human-translated, versioned text. No machine translation of legal text (guardrails §5 rule 4). Names, addresses and line descriptions may be in any script. If no approved translation exists for a locale, the English text shall be used. | ubiquitous | FIN-11, H-24 | v1 |

### 4.7 Accounting CSV fallback

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| PTI-030 | When a user with `export.request` and `finance.read` (full) requests the dataset `posted_charges` for a date range of `posted_on`, the system shall create the export through the existing export job pipeline (HOM-034, HOM-037..042): a background job, UTF-8 with byte-order mark, RFC 4180, formula-injection neutralization, a 200,000-row cap, a 5-minute presigned download, 7-day expiry. | event | FIN-11, FIN-08 | v1 |
| PTI-031 | The system shall write one row per posted charge and one per reversal, with the columns of Appendix D: stable header names, ISO dates, amounts as plain rupees with two decimals computed from paise, reversals as negative rows that carry the original charge id, the period start and end for RBS period charges, the customer's legal name and GSTIN, the billing state, a suggested invoice group (customer and month of `effective_from`), and, where a tax rule exists, its SAC and rate. | ubiquitous | FIN-11, RNT-13 | v1 |
| PTI-032 | Where the filter "not exported before" is on (the default), the system shall leave out charges and reversals already in an earlier export of this dataset, using an append-only export log (entry id, export id, time). Turning the filter off re-exports everything. The log shall never change the ledger. | optional | FIN-11 | v1 |
| PTI-033 | The system shall offer the CSV whether or not `tax_invoicing` is on and whether or not "e-invoice applies" is yes. Before the first release, a sample file shall be imported by hand into Zoho Books and into Tally Prime and the result recorded (a manual acceptance test, PTT-033); the exact import profile for each tool is PTI-OQ-25. | ubiquitous | FIN-11 | v1 |

### 4.8 Authorization, isolation, offline, UI behaviour

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| PTI-034 | The system shall check permission on the server first for every command and read in §5 (CMD-008). Operations, warehouse and technician shall get `FORBIDDEN` on tax settings, rules, series, invoices, credit notes and the accounting export. Revoking a permission mid-session makes the next command return `FORBIDDEN` (CMD-021). | ubiquitous | FIN-11, §9.2 | v1 |
| PTI-035 | The system shall isolate all tax tables by `org_id` with forced row-level security, answer another organization's invoice, credit-note, rule, series or export id with `404 NOT_FOUND`, and write an append-only audit entry for every command, including denied attempts and every change of the e-invoice flag. | ubiquitous | FIN-11, FND-06 | v1 |
| PTI-036 | The system shall make every command in §5 online-only with a client-generated `command_id` (CMD-004, CMD-010), shall serve tax reads online only, shall put no tax, invoice, credit-note or ledger table in any sync bucket, and shall show a "needs connection" state offline. Mobile shall have no control that invokes any of these commands. | ubiquitous | FIN-11, RF-043 | v1 |
| PTI-037 | Before `taxInvoice.issue`, the UI shall show a preview (number to be taken, place of supply, supply type, per-line tax, totals, rounding marks) and use `ConfirmDangerous` with the text that the invoice cannot be edited afterwards and can only be corrected by a credit note; keep one `command_id` across retries; and disable the button while pending. | event | FIN-11 | v1 |
| PTI-038 | The UI shall list tax invoices and credit notes with number, date, customer, taxable value, tax, total, derived state, and a persistent "Tax invoice" or "Credit note" marker with icon and text. While the e-invoice flag is `yes`, the UI shall show an explanation instead of the issue action, and the draft invoice screens keep the DRAFT marker. A credit note screen shall show remaining creditable amount per line and a disabled reason for the proposer approving their own note. | ubiquitous | FIN-11 | v1 |
| PTI-039 | The tax settings screens shall label every GST default as "to be confirmed by your CA" where it rests on an unverified rule, never state the e-invoice turnover threshold as a fact, show the rate field empty on first use, and warn before a rule or the flag is changed that existing invoices keep their old values. | ubiquitous | FIN-11 | v1 |

### 4.9 Not in v1 slice (kept from the outline; v1.x / P1 / P2)

Do not build these. They keep the outline's rules alive until promotion (§10).

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| PTI-101 | A gateway callback shall be idempotent on the provider's payment id: a repeated, reordered or replayed callback posts at most one `payment_recorded` entry; later duplicates are logged, not posted. | unwanted | FIN-07, PTI-K01 | v1.x |
| PTI-102 | The payment link shall be a capability link scoped to one customer and one receivable amount, expiring and revocable (ADR-0006, invariant 10), revealing only org name, reference and amount. | ubiquitous | FIN-07, PTI-K02 | v1.x |
| PTI-103 | The amount shall be fixed server-side in integer paise when the link is created; a partial-payment option is an explicit org setting with a minimum. | ubiquitous | FIN-07, PTI-K03 | v1.x |
| PTI-104 | A gateway success webhook shall be verified by signature and by re-querying the provider before posting; if the callback is late the pay page shows "confirming", checks the provider by API and never shows "paid" from a browser redirect. | unwanted | FIN-07, PTI-K04 | v1.x |
| PTI-105 | Money from a gateway shall be an append-only ledger entry with provider reference, fees as a separate entry and a reconciliation status; fee and settlement differences are new entries. | ubiquitous | FIN-07, PTI-K05 | v1.x |
| PTI-106 | A refund or chargeback shall be a `reversal` linked to the original payment, require human approval and be idempotent; no automatic refund. | event | FIN-07, PTI-K06 | v1.x |
| PTI-107 | Gateway credentials shall be per org (or per platform sub-merchant), stored encrypted, never returned to the client, and rotation shall be audited. | ubiquitous | FIN-07, PTI-K11 | v1.x |
| PTI-108 | A user shall create, copy and revoke a payment link from a receivable, and see its state (pending, paid, failed, expired). | event | FIN-07 | v1.x |
| PTI-109 | The pay link and the tax invoice shall be sent only through approved channels and templates (consent and DLT for SMS or WhatsApp); money documents are never sent or changed by AI. | optional | FIN-07, PTI-K10 | v1.x |
| PTI-110 | Where "e-invoice applies" is yes and IRN generation is built, the system shall register the invoice and print the IRN and QR; this needs PTI-OQ-04 and PTI-OQ-20 decided. | optional | FIN-10 | v1.x |
| PTI-111 | Where the org prices tax-inclusive, the system shall back the taxable value out of the amount with a documented rule. | optional | FIN-11, PTI-OQ-21 | v1.x |
| PTI-112 | The pay page shall open in the customer's preferred locale with a switcher in all 7 locales, show fixed translated error strings (never provider raw text), and amounts in `en-IN` grouping with Latin digits. | ubiquitous | FIN-07, H-24 | v1.x |
| PTI-113 | The gateway shall sit behind an adapter so the first gateway can be replaced. | ubiquitous | FIN-07, PTI-OQ-01 | v1.x |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md) (`CMD-`). Every command here is **online-only** and carries a `command_id` (PTI-036).

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `taxProfile.update` | online-only | `taxSettings.manage` | New profile version; e-invoice flag change audited | `VALIDATION_FAILED`, `STALE_STATE`, `FORBIDDEN` | PTI-003, PTI-005 |
| `taxRule.create` | online-only | `taxSettings.manage` | Open-ended rule | `TAX_RULE_OVERLAP`, `TAX_INVOICING_DISABLED`, `VALIDATION_FAILED` | PTI-006, PTI-007 |
| `taxRule.supersede` | online-only | `taxSettings.manage` | Old rule ends the day before; new rule starts | `TAX_RULE_OVERLAP`, `TAX_INVOICING_DISABLED`, `STALE_STATE`, `VALIDATION_FAILED` | PTI-007 |
| `taxSeries.create` | online-only | `taxSettings.manage` | New series | `TAX_INVOICING_DISABLED`, `VALIDATION_FAILED` | PTI-014 |
| `taxSeries.retire` | online-only | `taxSettings.manage` | Series stops issuing | `TAX_INVOICING_DISABLED`, `STALE_STATE` | PTI-014 |
| `taxInvoice.issue` | online-only | `taxInvoice.issue` | Numbered immutable invoice; `tax` charge posted | `TAX_INVOICING_DISABLED`, `E_INVOICE_APPLIES`, `TAX_PROFILE_INCOMPLETE`, `TAX_RULE_MISSING`, `PLACE_OF_SUPPLY_REQUIRED`, `CHARGE_ALREADY_INVOICED`, `DRAFT_ALREADY_ISSUED`, `SERIES_EXHAUSTED`, `SERIES_RETIRED`, `INVOICE_EMPTY`, `VALIDATION_FAILED` | PTI-004, PTI-009..020 |
| `taxInvoice.renderPdf` | online-only | `taxInvoice.issue` | A PDF linked to the invoice | `NOT_FOUND`, `TAX_INVOICING_DISABLED` | PTI-027..029 |
| `creditNote.propose` | online-only | `creditNote.propose` | Credit note `proposed` | `TAX_INVOICING_DISABLED`, `E_INVOICE_APPLIES`, `CREDIT_EXCEEDS_INVOICE`, `VALIDATION_FAILED` | PTI-021 |
| `creditNote.approve` | online-only | `creditNote.approve` (not proposer) | Numbered immutable credit note; ledger reversals | `FORBIDDEN` (`separation_of_duties`), `E_INVOICE_APPLIES`, `CREDIT_EXCEEDS_INVOICE`, `SERIES_EXHAUSTED`, `INVALID_TRANSITION`, `STALE_STATE` | PTI-022, PTI-024 |
| `creditNote.reject` | online-only | `creditNote.approve` (proposer may withdraw) | Credit note `rejected`; no number | `INVALID_TRANSITION`, `VALIDATION_FAILED` | PTI-023 |
| `creditNote.renderPdf` | online-only | `creditNote.propose` or `creditNote.approve` | A PDF linked to the credit note | `NOT_FOUND`, `TAX_INVOICING_DISABLED` | PTI-027..029 |
| `export.request` (dataset `posted_charges`; command owned by home-and-reports) | online-only | `export.request` + `finance.read` (full) | Background export job | `RATE_LIMITED`, `EXPORT_TOO_LARGE`, `FORBIDDEN` | PTI-030..033 |

Reads (online only, no side effects):

| Read | Permission | Used by | Requirements |
|---|---|---|---|
| `tax.profile`, `tax.rules`, `tax.series` | `taxSettings.manage` | PTI-S07, PTI-S08 | PTI-003, PTI-006 |
| `taxInvoice.preview(draftId, placeOfSupply?)` | `taxInvoice.issue` | PTI-S04 | PTI-011..013, PTI-037 |
| `taxInvoice.list`, `taxInvoice.get` | `finance.read` (full) | PTI-S05 | PTI-038 |
| `creditNote.get` | `finance.read` (full) | PTI-S06 | PTI-038 |
| `export.status` (existing) | `export.request` | PTI-S09 | PTI-030 |

Domain function (not a command): `postCreditNote(creditNoteId)`, called by `creditNote.approve`, posts the partial reversals of PTI-024.

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, online-only | `taxProfile.update`, `taxRule.create`, `taxRule.supersede`, `taxSeries.create`, `taxSeries.retire`, `taxInvoice.issue`, `taxInvoice.renderPdf`, `creditNote.propose`, `creditNote.approve`, `creditNote.reject`, `creditNote.renderPdf` |
| CMD §5.2 errors | `409 TAX_INVOICING_DISABLED` (`pti.error.disabled`) · `409 E_INVOICE_APPLIES` (`pti.error.eInvoice`) · `422 TAX_PROFILE_INCOMPLETE` (`pti.error.profileIncomplete`) · `422 TAX_RULE_MISSING` (`pti.error.ruleMissing`) · `409 TAX_RULE_OVERLAP` (`pti.error.ruleOverlap`) · `422 PLACE_OF_SUPPLY_REQUIRED` (`pti.error.placeRequired`) · `409 CHARGE_ALREADY_INVOICED` (`pti.error.alreadyInvoiced`) · `409 DRAFT_ALREADY_ISSUED` (`pti.error.draftIssued`) · `422 CREDIT_EXCEEDS_INVOICE` (`pti.error.creditExceeds`) · `409 SERIES_EXHAUSTED` (`pti.error.seriesExhausted`) · `409 SERIES_RETIRED` (`pti.error.seriesRetired`). `FORBIDDEN` with reason `separation_of_duties` reuses `sa.error.selfApproval`. `INVOICE_EMPTY` reuses `rf.error.invoiceEmpty` |
| Permission keys | New: `taxSettings.manage`, `taxInvoice.issue`, `creditNote.propose`, `creditNote.approve` (all owner only; `creditNote.approve` not for own proposal). Reuses `finance.read`, `export.request`. See Appendix E |
| `_vocabulary.md` | See §5.z |
| Notice types | **None in v1.** Candidates for v1.x: `tax_invoice_issued`, `payment_link_issued` (a `link_issued` notice exists), and a customer-payment notice named `customer_payment_recorded` (`payment_received` is SUB's platform notice; amended 2026-12-01, integration). Each needs a catalogue row in notifications first |
| Platform flag | `tax_invoicing` (founder-controlled, off until the CA sign-off) |
| Export | New `export.dataset` value `posted_charges` (home-and-reports owns the pipeline) |

### 5.y Design-system requests

- `StateBadge` mapping for `tax_invoice.state` (`issued`, `partly_credited`, `fully_credited`) and `credit_note.state` (`proposed`, `issued`, `rejected`), each with icon and text. The "Tax invoice" and "Credit note" markers are text plus icon and never shortened.
- `PriceBreakdown` rows for taxable value, CGST, SGST, IGST and total, with a "rounded" marker (same request as rental-finance RF 5.y).
- `DataTable` money columns, right-aligned with tabular numerals (existing).
- `ConfirmDangerous` with a "numbering preview" slot (a one-line variant of the existing body slot).
- No new composite.

### 5.z Cross-spec asks

- **_vocabulary.md (integrator):**
  - §10: `charge.kind` gains `tax`. `tax_invoice.state` (derived): `issued` · `partly_credited` · `fully_credited`. `credit_note.state`: `proposed` · `issued` · `rejected`. `credit_note.reason`: `price_correction` · `returned_early` · `service_issue` · `billing_error` · `other`. `credit_note.reject_reason`: `not_needed` · `wrong_details` · `other`. `tax.supply_type` (derived): `intra_state` · `inter_state`. `tax.registration_type`: `regular` · `composition` · `unregistered`. `tax.series_type`: `tax_invoice` · `credit_note`. `tax.rule_scope`: `rental` · `other_charge`. `place_of_supply.override_reason`: `contract_terms` · `recipient_location_differs` · `other`. A `charge_posted` with approver `system` may carry reason `tax_invoice_issued`. `e_invoice_applies`: `not_answered` · `yes` · `no`.
  - §23: `export.dataset` gains `posted_charges`.
  - Reference data: the GST state and union-territory code table (seeded, CA-confirmed, PTI-OQ-22).
- **rental-finance (not edited here; list for the integrator):**
  - RF-048: "The system shall compute no tax" stays true for draft invoices. Add: tax is computed only by the tax invoice path of this spec, when `tax_invoicing` is on.
  - `charge.kind` gains `tax`; RF-038's net formula already includes any `charge_posted`, so the amount due includes tax with no formula change.
  - RF-028 / `charge.reverse`: reject a charge on a tax invoice with `CHARGE_ALREADY_INVOICED` (PTI-019).
  - Add a domain function `postCreditNote` that posts partial `reversal` entries (RF-017 already allows a reversal that references an entry; RF-028 stays full-amount).
  - RF-049 / RF-S11: the template's organization-GSTIN toggle reads the org tax profile of this spec.
  - RF-OQ-11 (one posted charge on several drafts) stays true for drafts; the single-use rule applies only to tax invoices (PTI-019).
  - RF-044 draft carries the period dates of RBS charges (already requested by RBS).
- **recurring-billing-and-swaps / rental-golden-path:** `rental.cancel` and `reverseRentCharges` must not reverse a charge on a tax invoice. They answer `CHARGE_ALREADY_INVOICED` ("issue a credit note first"). Period charges are the usual invoice lines.
- **customers:** `billing address` carries a structured `state` chosen from the GST state table (CUR-004 has state for delivery addresses; billing needs it). CUR-002: GSTIN stays stored uppercased after a format check; clarify that the customers spec itself computes no tax, while PTI uses the GSTIN's state code for the place-of-supply default.
- **workspace-and-team:** add Settings → Tax invoices (owner), the four permission keys of Appendix E to A.4, and the audit class for the e-invoice flag.
- **home-and-reports:** add `posted_charges` to `export.dataset`, with the columns of Appendix D and the "not exported before" filter and log (PTI-030..032). The export reuses HOM-034..042 as they are.
- **data-export-and-integrations:** confirm that the accounting CSV is a bounded FIN-08 slice owned here, or take it (PTI-OQ-25). A native Tally or Zoho integration stays there.
- **app-shell:** Finance → Tax invoices and Finance → Export for accounting; Settings → Tax invoices.
- **notifications:** no new notice type in v1 (confirmed).
- **design-system:** the requests in §5.y.
- **ADR:** a small ADR on the PDF engine (shaping, font subsetting, text extraction) before PTI-027 is built (PTI-OQ-24).

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. **No unmapped custom UI.** v1 screens are web only. The pay page and payment-link screens are not in v1 slice.

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs | Slice |
|---|---|---|---|---|---|---|---|---|
| PTI-S01 | Pay page | L | External link page (prototype `pay-link`) | customer (link) | Pay | Payment link | PTI-102..104, PTI-112 | v1.x, not specified here |
| PTI-S02 | Payment link actions on a receivable | W | Finance → Receivables row | owner | Create link | Receivable row | PTI-108 | v1.x, not specified here |
| PTI-S03 | Gateway settings | W | Settings → Payments | owner | Connect account | Settings | PTI-107, PTI-113 | v1.x, not specified here |
| PTI-S04 | Issue tax invoice | W | `/finance/invoices/:invoiceId/issue` (from RF-S10) | owner | "Issue tax invoice" | RF-S10 draft | PTI-009..020, PTI-037 | v1 |
| PTI-S05 | Tax invoices (list and detail) | W | Finance → Tax invoices: `/finance/tax-invoices`, `/:id` | owner | "Download PDF" | Sidebar Finance; PTI-S04 | PTI-027..029, PTI-038 | v1 |
| PTI-S06 | Credit note (propose and review) | W | Dialog over PTI-S05; `/finance/credit-notes/:id` | owner | "Propose credit note"; "Approve" | PTI-S05 | PTI-021..025, PTI-038 | v1 |
| PTI-S07 | Tax settings (profile, e-invoice flag, series) | W | Settings → Tax invoices: `/settings/tax` | owner | Save | Settings | PTI-003..005, PTI-014, PTI-039 | v1 |
| PTI-S08 | Tax rules (SAC and rate) | W | `/settings/tax/rules` | owner | "Add rule" | PTI-S07 | PTI-006..009, PTI-039 | v1 |
| PTI-S09 | Export for accounting (dialog) | W | Finance → Export for accounting | owner | "Prepare export" | Finance | PTI-030..033 | v1 |

### 6.2 Per-screen spec

#### PTI-S04 Issue tax invoice

- **Purpose:** *What to collect.* Turn a draft into the invoice the customer can claim credit on.
- **Content priority:**
  1. Persistent marker "This will become a tax invoice" until issued
  2. Supplier and customer blocks with GSTINs and states, place of supply (editable with reason), supply type
  3. Lines: description (with period for RBS charges), SAC, taxable value, rate, CGST/SGST or IGST, with the "rounded" marker
  4. Totals: taxable, tax, total
  5. Number preview and series choice
  6. Blocking reasons (profile incomplete, rule missing, e-invoice applies) as `DisabledReason`
- **Actions:** primary "Issue tax invoice" (`ConfirmDangerous`); secondary "Edit tax rules", "Back to draft".
- **Data:** `taxInvoice.preview`; `taxInvoice.issue`.

```
Web PTI-S04 (lg+)
┌ Finance / Invoices / INV-0042 / Issue tax invoice ───────────────────────┐
│ [ This will become a tax invoice ]  Series [ GL ▾ ]  Next: GL/26-27/0043  │
│ From: Priya Rentals · 36ABCDE1234F1Z5 · Telangana                          │
│ To:   Northwind Tech · 27AAAAA0000A1Z5 · Maharashtra                       │
│ Place of supply [ Maharashtra ▾ ] (from customer address)   Inter-state    │
│ Line                          SAC     Taxable      Rate   IGST            │
│ Rent 1 Nov–30 Nov · DL-0412   997315  ₹2,500.00    18%    ₹450.00         │
│ Rent 1 Nov–30 Nov · DL-0388   997315  ₹2,500.00    18%    ₹450.00         │
│ Taxable ₹5,000.00   IGST ₹900.00   Total ₹5,900.00                         │
│ ⚠ Rates come from your tax rules. Confirm them with your CA.               │
│ [ Back to draft ]                              [ Issue tax invoice ]       │
└───────────────────────────────────────────────────────────────────────────┘
```

#### PTI-S05 Tax invoices

- **Purpose:** *What changed.* Find an issued invoice or credit note and download it.
- **Content priority:** (1) `DataTable`: number, date, customer, taxable, tax, total, state badge; (2) detail with snapshot lines, linked credit notes, PDF history (locale, hash); (3) filters by financial year, customer, state.
- **Actions:** primary "Download PDF" (language `Select`, default en-IN); secondary "Propose credit note".
- **Data:** `taxInvoice.list`, `taxInvoice.get`; `taxInvoice.renderPdf`.

#### PTI-S06 Credit note

- **Purpose:** correct an invoice without editing it.
- **Content priority:** (1) the invoice and remaining creditable amount per line; (2) reason `Select`, amount per line, optional note (200 characters); (3) tax preview with the invoice's stored rate; (4) when `proposed`: `ApprovalBanner` with Approve and Reject; the proposer sees `DisabledReason` `sa.approval.proposerReason` and "Withdraw".
- **Primary:** "Propose credit note" / "Approve and issue".
- **Data:** `creditNote.propose`, `creditNote.approve`, `creditNote.reject`, `creditNote.get`.

```
Web PTI-S06 (dialog 560px)
┌ Credit note for GL/26-27/0043 ─────────────────────────────┐
│ Reason  [ Price correction ▾ ]                              │
│ Line                 Creditable    Credit now               │
│ Rent 1 Nov–30 Nov    ₹2,500.00     [ ₹500.00 ]              │
│ Tax at the invoice's rate (18% IGST): ₹90.00                │
│ Credit total ₹590.00 · reduces the amount due by ₹590.00    │
│ Note (optional, 200)  [                                  ]  │
│ A second person approves this before it gets a number.      │
│                   [ Cancel ]  [ Propose credit note ]       │
└─────────────────────────────────────────────────────────────┘
```

#### PTI-S07 Tax settings

- **Content priority:** (1) profile: legal name, GSTIN, address, state, registration type; (2) "e-invoice applies" (not answered / yes / no) with reason on change and the plain text "If your CA says e-invoicing applies to your business, choose yes. Gearlivo will then not issue final tax invoices."; (3) series list (prefix, type, next number this year, active); (4) status line "Tax invoices: off until Gearlivo's CA review is complete" while `tax_invoicing` is off.
- **Primary:** "Save". **Data:** `taxProfile.update`, `taxSeries.create`, `taxSeries.retire`.

```
Web PTI-S07 (lg+)
┌ Settings / Tax invoices ─────────────────────────────────────────────────┐
│ Your GST details                                                          │
│ Legal name [ Priya Rentals Pvt Ltd ]  GSTIN [ 36ABCDE1234F1Z5 ]            │
│ Address    [ ...... ]  State [ Telangana ▾ ]  Registration [ Regular ▾ ]   │
│ E-invoice applies to my business  (•) Not answered ( ) Yes ( ) No          │
│ Ask your CA. If yes, Gearlivo will not issue final tax invoices.           │
│ Number series                                         [ Add series ]       │
│ GL  Tax invoice  next GL/26-27/0043  Active      GC  Credit note  next 0004│
│                                                         [ Save ]           │
└───────────────────────────────────────────────────────────────────────────┘
```

#### PTI-S08 Tax rules

- **Content priority:** (1) table: scope, SAC, rate, from, status, history; (2) suggestions (PTI-008) in the add dialog with the unverified label; (3) models or categories with no rule flagged "No tax rule: can't be invoiced".
- **Actions:** primary "Add rule"; row "Change rule" (supersede). No edit and no delete.
- **Data:** `tax.rules`; `taxRule.create`, `taxRule.supersede`.

```
Web PTI-S08 (lg+)
┌ Settings / Tax invoices / Tax rules ─────────────────────────────────────┐
│ Scope                 SAC      Rate    From     Status                     │
│ Laptop (rental)       997315   18%     1 Apr    ● Active   [ Change rule ] │
│ Monitor (rental)      —        —       —        ⚠ No tax rule              │
│ Late fee (other)      997315   18%     1 Apr    ● Active                   │
│ Add rule: SAC suggestion "997315 for rental of computers"                  │
│ From a public source, not verified. Confirm with your CA.   [ Add rule ]   │
└───────────────────────────────────────────────────────────────────────────┘
```

#### PTI-S09 Export for accounting

- **Content:** date range (by posted date), filter "not exported before" (default on), row-count estimate, a short note "Import this file into Tally or Zoho and issue the invoice there", link to the column guide (Appendix D).
- **Primary:** "Prepare export". **Data:** `export.request` (dataset `posted_charges`), `export.status`.

```
Web PTI-S09 (dialog 480px)
┌ Export for accounting ──────────────────────────────┐
│ Posted from [ 1 Nov 2026 ] to [ 30 Nov 2026 ]        │
│ [x] Only charges not exported before                 │
│ About 42 rows.  Opens in Tally or Zoho after import. │
│ Amounts are before tax. Add GST in your tool.        │
│                 [ Cancel ]  [ Prepare export ]       │
└──────────────────────────────────────────────────────┘
```

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Page and record headers | `Card` | n/a | `RecordHeader`, `DetailLayout` | All screens |
| Amounts | — | — | `MoneyAmount` | `en-IN` grouping, Latin digits |
| Tax lines, totals | `Table` | n/a | `PriceBreakdown` | "rounded" marker |
| Invoice and credit-note lists | TanStack Table + `Table` | n/a | `DataTable` | Filters by FY |
| State and markers | `Badge` | n/a | `StateBadge`, `StatusChip` | Icon and text (5.y) |
| Dialogs | `Dialog` | n/a | — | PTI-S06, PTI-S09 |
| Issue confirm | `AlertDialog` | n/a | `ConfirmDangerous` | Numbering preview slot |
| Approval of a credit note | `Alert` | n/a | `ApprovalBanner` | Approve and Reject by `can()` |
| Blocking reasons | `Alert` | n/a | `DisabledReason` | Visible text |
| Form fields | `Input`, `Select`, `RadioGroup`, `Textarea` | n/a | — | Field-linked errors |
| Dates | `Calendar` in `Popover` | n/a | `DateRangeField`, `OrgDate` | Org timezone |
| Language choice | `Select` | n/a | — | Seven locales |
| Empty, error, loading, offline | — | n/a | `EmptyState`, `ErrorState`, `LoadingSkeleton`, `OfflineBanner`, `StaleLabel` | — |

Screen coverage: PTI-S04 ✓ PTI-S05 ✓ PTI-S06 ✓ PTI-S07 ✓ PTI-S08 ✓ PTI-S09 ✓ (v1 screens). PTI-S01..S03 are not in v1 slice.

### 6.4 States matrix

All commands are online-only, so **Queued** is `n/a`. `n/a` = not applicable.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| PTI-S04 | skeleton | n/a (needs a draft) | n/a | preview | `StaleLabel` (draft or rules changed) | `pti.offline.unavailable`; Issue disabled `common.offline.needsConnection` | "Issuing…" | n/a | → PTI-S05, toast `pti.invoice.issued` | `TAX_PROFILE_INCOMPLETE` → `pti.error.profileIncomplete`; `TAX_RULE_MISSING` → `pti.error.ruleMissing`; `PLACE_OF_SUPPLY_REQUIRED` → `pti.error.placeRequired`; `CHARGE_ALREADY_INVOICED` → `pti.error.alreadyInvoiced`; `DRAFT_ALREADY_ISSUED` → `pti.error.draftIssued`; `SERIES_EXHAUSTED` → `pti.error.seriesExhausted`; `SERIES_RETIRED` → `pti.error.seriesRetired`; `INVOICE_EMPTY` → `rf.error.invoiceEmpty` | n/a (same `command_id` returns the stored result) | hidden for non-owner | `E_INVOICE_APPLIES` → `pti.error.eInvoice`; `TAX_INVOICING_DISABLED` → `pti.error.disabled` | `pti.error.generic` |
| PTI-S05 | table skeleton | `pti.invoices.empty` | `common.empty.filtered.title` | table + detail | `StaleLabel` | `pti.offline.unavailable` | "Preparing PDF…" | n/a | toast `pti.pdf.ready` | `NOT_FOUND` → `common.error.notFound` | n/a | hidden for non-owner | Propose disabled with `pti.disabled.eInvoice` | `ErrorState` |
| PTI-S06 | skeleton | n/a | n/a | form + preview | `StaleLabel` | Propose, Approve disabled `common.offline.needsConnection` | "Saving…" / "Approving…" | n/a | toast `pti.credit.proposed` / `pti.credit.issued` | `CREDIT_EXCEEDS_INVOICE` → `pti.error.creditExceeds`; `FORBIDDEN` → `sa.error.selfApproval`; `E_INVOICE_APPLIES` → `pti.error.eInvoice` | `STALE_STATE` → `cmd.error.staleState`; `INVALID_TRANSITION` → `cmd.error.invalidTransition` | hidden for non-owner | proposer: `sa.approval.proposerReason`; Propose until reason and amount valid | `pti.error.generic` |
| PTI-S07 | skeleton | form with empty profile | n/a | form | n/a | Save disabled `common.offline.needsConnection` | "Saving…" | n/a | toast `pti.settings.saved` | `VALIDATION_FAILED` per field (GSTIN, prefix) | `STALE_STATE` → `cmd.error.staleState` | route 403 variant (SHL-018) for non-owner | Series create disabled while `tax_invoicing` off (`pti.disabled.flagOff`) | `pti.error.generic` |
| PTI-S08 | skeleton | `pti.rules.empty` | n/a | table | `StaleLabel` | Add, Change disabled `common.offline.needsConnection` | "Saving…" | n/a | toast `pti.rule.saved` | `TAX_RULE_OVERLAP` → `pti.error.ruleOverlap`; `VALIDATION_FAILED` per field | `STALE_STATE` | hidden for non-owner | Add disabled while `tax_invoicing` off (`pti.disabled.flagOff`) | `pti.error.generic` |
| PTI-S09 | skeleton | form | n/a | form + estimate | n/a | Prepare disabled `common.offline.needsConnection` | "Preparing…" | n/a | → download, toast `pti.export.ready` | `EXPORT_TOO_LARGE` → `hom.error.exportTooLarge`; `RATE_LIMITED` → `cmd.error.rateLimited` | n/a | hidden for non-owner | Prepare until range valid | `pti.error.generic` |

### 6.5 Copy

Amounts use `MoneyAmount`; dates use `OrgDate`; no string concatenation. Rows marked **legal** are human-translated and versioned per locale (H-24, PTI-029); they are never machine-translated and never auto-shortened. Anything about GST that rests on an unverified source is worded as "confirm with your CA", never as a fact.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `pti.invoice.marker` | Tax invoice | Document heading and on-screen marker; **legal** | 14 | — |
| `pti.credit.marker` | Credit note | Document heading and marker; **legal** | 14 | — |
| `pti.invoice.willBecome` | This will become a tax invoice. | PTI-S04 marker before issue | 40 | — |
| `pti.invoice.title` | Issue tax invoice | S04 heading | 20 | — |
| `pti.invoice.number` | Next number: {number} | Preview | 30 | `number` |
| `pti.invoice.series` | Series | Select label | 10 | — |
| `pti.invoice.placeOfSupply` | Place of supply | Field label; **legal** | 24 | — |
| `pti.invoice.supplyType` | {type, select, intra_state {Within the state} other {Between states}} | Derived text | 24 | `type` |
| `pti.invoice.from` | From | Supplier block | 10 | — |
| `pti.invoice.to` | To | Recipient block | 10 | — |
| `pti.invoice.gstin` | GSTIN | Label; **legal** | 8 | — |
| `pti.invoice.sac` | SAC | Column; **legal** | 8 | — |
| `pti.invoice.taxable` | Taxable value | Column; **legal** | 16 | — |
| `pti.invoice.rate` | Rate | Column | 8 | — |
| `pti.invoice.tax` | {kind, select, cgst {CGST} sgst {SGST} other {IGST}} | Tax column; **legal** | 6 | `kind` |
| `pti.invoice.total` | Total | Row | 10 | — |
| `pti.invoice.reverseCharge` | Tax payable on reverse charge: No | PDF line; **legal**, CA to confirm | 40 | — |
| `pti.invoice.rounded` | Rounded to the nearest paisa | Marker | 30 | — |
| `pti.invoice.confirm` | Once issued, this invoice can't be edited. A mistake is corrected with a credit note. | `ConfirmDangerous` | 90 | — |
| `pti.invoice.issue` | Issue tax invoice | Primary | 20 | — |
| `pti.invoice.issued` | Tax invoice {number} issued | Toast | 34 | `number` |
| `pti.invoices.title` | Tax invoices | S05 heading | 14 | — |
| `pti.invoices.empty` | No tax invoices yet. Issue one from a draft invoice. | S05 first run | 60 | — |
| `pti.invoices.state` | {state, select, issued {Issued} partly_credited {Partly credited} other {Fully credited}} | Badge | 16 | `state` |
| `pti.pdf.download` | Download PDF | Primary | 14 | — |
| `pti.pdf.language` | Language: {language} | Select label | 24 | `language` |
| `pti.pdf.ready` | PDF ready | Toast | 12 | — |
| `pti.credit.title` | Credit note | S06 heading | 14 | — |
| `pti.credit.reason` | {reason, select, price_correction {Price correction} returned_early {Returned early} service_issue {Service issue} billing_error {Billing error} other {Other}} | Reason select | 24 | `reason` |
| `pti.credit.creditable` | Creditable | Column | 12 | — |
| `pti.credit.now` | Credit now | Column | 12 | — |
| `pti.credit.approvalNote` | A second person approves this before it gets a number. | Under form | 60 | — |
| `pti.credit.propose` | Propose credit note | Primary | 20 | — |
| `pti.credit.approve` | Approve and issue | Primary for approver | 18 | — |
| `pti.credit.proposed` | Credit note sent for approval | Toast | 30 | — |
| `pti.credit.issued` | Credit note {number} issued | Toast | 34 | `number` |
| `pti.settings.title` | Tax invoices | S07 heading | 14 | — |
| `pti.settings.legalName` | Legal name | Field | 14 | — |
| `pti.settings.state` | State | Field | 8 | — |
| `pti.settings.registration` | {type, select, regular {Regular} composition {Composition} other {Not registered}} | Select | 18 | `type` |
| `pti.settings.eInvoice` | E-invoice applies to my business | Field | 36 | — |
| `pti.settings.eInvoiceHelp` | Ask your CA. If it applies, Gearlivo won't issue final tax invoices. | Help | 70 | — |
| `pti.settings.eInvoiceChange` | Existing invoices keep their values. Say why you are changing this. | Change dialog | 70 | — |
| `pti.settings.flagOff` | Tax invoices turn on after Gearlivo's CA review is complete. | Status line | 60 | — |
| `pti.settings.series` | Number series | Section | 16 | — |
| `pti.settings.saved` | Saved | Toast | 8 | — |
| `pti.rules.title` | Tax rules | S08 heading | 12 | — |
| `pti.rules.empty` | No tax rules yet. Add one for each kind of laptop you rent. | S08 first run | 60 | — |
| `pti.rules.none` | No tax rule: can't be invoiced | Row flag | 34 | — |
| `pti.rules.suggestion` | Suggested SAC {sac}. From a public source, not verified. Confirm with your CA. | Add dialog | 80 | `sac` |
| `pti.rules.changeHint` | The current rule ends on {date}. Issued invoices keep their values. | Supersede | 70 | `date` |
| `pti.rule.saved` | Tax rule saved | Toast | 18 | — |
| `pti.export.title` | Export for accounting | S09 heading | 22 | — |
| `pti.export.onlyNew` | Only charges not exported before | Checkbox | 36 | — |
| `pti.export.note` | Amounts are before tax. Add GST in your accounting tool. | Under form | 60 | — |
| `pti.export.estimate` | {count, plural, one {About # row} other {About # rows}} | Estimate | 20 | `count` |
| `pti.export.ready` | Export ready | Toast | 14 | — |
| `pti.disabled.eInvoice` | E-invoice applies to your business. Issue the invoice in your accounting tool. | `DisabledReason` | 80 | — |
| `pti.disabled.flagOff` | Available after the CA review is complete. | `DisabledReason` | 44 | — |
| `pti.offline.unavailable` | Tax documents need a connection. | Offline | 36 | — |
| `pti.error.disabled` | Tax invoices are not switched on yet. | `TAX_INVOICING_DISABLED` | 44 | — |
| `pti.error.eInvoice` | E-invoice applies to this business. Gearlivo can't issue the final invoice. | `E_INVOICE_APPLIES` | 80 | — |
| `pti.error.profileIncomplete` | Complete your GST details first: {missing}. | `TAX_PROFILE_INCOMPLETE` | 60 | `missing` |
| `pti.error.ruleMissing` | No tax rule for: {lines}. | `TAX_RULE_MISSING` | 50 | `lines` |
| `pti.error.ruleOverlap` | This rule overlaps another rule for the same item. | `TAX_RULE_OVERLAP` | 56 | — |
| `pti.error.placeRequired` | Choose the place of supply. | `PLACE_OF_SUPPLY_REQUIRED` | 34 | — |
| `pti.error.alreadyInvoiced` | A charge here is already on tax invoice {number}. | `CHARGE_ALREADY_INVOICED` | 56 | `number` |
| `pti.error.draftIssued` | This draft already became {number}. | `DRAFT_ALREADY_ISSUED` | 44 | `number` |
| `pti.error.creditExceeds` | That is more than can still be credited. | `CREDIT_EXCEEDS_INVOICE` | 50 | — |
| `pti.error.seriesExhausted` | This series has no numbers left this year. Add a new series. | `SERIES_EXHAUSTED` | 70 | — |
| `pti.error.seriesRetired` | This series is retired. Choose another. | `SERIES_RETIRED` | 44 | — |
| `pti.error.generic` | Something went wrong. Try again. | Fallback | 40 | — |

### 6.6 Accessibility checklist

| Check | PTI-S04 | PTI-S05 | PTI-S06 | PTI-S07 | PTI-S08 | PTI-S09 |
|---|---|---|---|---|---|---|
| Focus order defined | ✓ (marker → blocks → Issue) | ✓ (filters → table) | ✓ (reason) | ✓ (legal name) | ✓ (heading → Add rule) | ✓ (range) |
| Keyboard path (web) | ✓ | ✓ | ✓ (Esc closes) | ✓ | ✓ | ✓ (Esc closes) |
| Accessible names / labels | ✓ (line: "Rent 1 to 30 November, SAC 997315, taxable ₹2,500, IGST ₹450") | ✓ | ✓ | ✓ | ✓ | ✓ |
| Polite live region for status and errors | ✓ (blocking reasons, totals) | ✓ | ✓ | ✓ | ✓ | ✓ (export state) |
| Targets ≥ 24px web, 44px primary | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tokens only; never colour alone (markers, states, rounded have icon and text) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Reduced motion | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 200% text without clipping | ✓ (table scrolls) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Errors associated with fields | ✓ (place of supply) | n/a | ✓ (amount, reason) | ✓ (GSTIN, prefix) | ✓ (SAC, rate) | ✓ (range) |
| Amounts spoken in full | ✓ | ✓ | ✓ | n/a | n/a | n/a |
| Scan / signature alternatives | n/a | n/a | n/a | n/a | n/a | n/a |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| PTI-S04 | Two columns (blocks · lines) | Two columns | One column | One column, lines stacked | n/a | n/a (web only) | n/a |
| PTI-S05 | All columns, detail in side pane | Hides "Taxable" column | Stacked rows | Stacked rows | n/a | n/a | n/a |
| PTI-S06 | Dialog 560px | Dialog 560px | Dialog 560px | Full-screen sheet | n/a | n/a | n/a |
| PTI-S07 | Form + series table | Same | One column | One column | n/a | n/a | n/a |
| PTI-S08 | All columns, history inline | Hides "From" column | Stacked rows | Stacked rows | n/a | n/a | n/a |
| PTI-S09 | Dialog 480px | Dialog 480px | Dialog 480px | Full-screen sheet | n/a | n/a | n/a |

### 6.8 Offline and permission variants

| Screen | Works offline? | "Needs connection" actions | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| PTI-S04 | No | Issue tax invoice | full | hidden | hidden | hidden |
| PTI-S05 | No (reads online) | Download PDF, Propose credit note | full | hidden | hidden | hidden |
| PTI-S06 | No | Propose, Approve, Reject | full (not own proposal) | hidden | hidden | hidden |
| PTI-S07 | No | Save, Add series | full | hidden | hidden | hidden |
| PTI-S08 | No | Add rule, Change rule | full | hidden | hidden | hidden |
| PTI-S09 | No | Prepare export | full | hidden | hidden | hidden |

### 6.9 Instrumentation

Funnel events, no personal data and no amounts: `tax_profile_saved`, `tax_rule_saved`, `tax_invoice_issued` (series type only), `credit_note_proposed`, `credit_note_issued`, `accounting_export_requested`, `e_invoice_flag_set` (value only). They feed whether orgs use Gearlivo invoices or their accounting tool.

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| PTT-001 | integration | **Given** the platform flag `tax_invoicing` is off **when** any `taxRule.*`, `taxSeries.*`, `taxInvoice.*` or `creditNote.*` command runs **then** `TAX_INVOICING_DISABLED` returns and nothing changes; `taxProfile.update` and the CSV export still work; the tax screens are hidden. | PTI-001 |
| PTT-002 | integration | **Given** a draft invoice **when** a tax invoice is issued from it **then** the draft is unchanged, still marked DRAFT in its screens and PDFs, and no code path turns a draft into a tax invoice in place. | PTI-002 |
| PTT-003 | integration | **Given** valid and invalid GSTINs ("36ABCDE1234F1Z5", "36abcde1234f1z5", a 14-character string, a bad state code) **when** `taxProfile.update` runs **then** the first two store uppercased, the last two return `VALIDATION_FAILED`; a GSTIN state different from the chosen state only warns; no external call is made. | PTI-003 |
| PTT-004 | integration | **Given** profiles missing GSTIN, missing state, registration `composition`, and e-invoice not answered **when** `taxInvoice.issue` runs **then** each returns `TAX_PROFILE_INCOMPLETE` listing the missing items and no number is used. | PTI-004 |
| PTT-005 | integration | **Given** the e-invoice flag set to `yes` **when** `taxInvoice.issue` and `creditNote.propose` run **then** both return `E_INVOICE_APPLIES`; drafts and the CSV still work; a static scan finds no IRN, e-invoice QR or registration-portal code. Only the owner can change the flag, a reason is required, and the audit entry holds old and new value. | PTI-005, PTI-035 |
| PTT-006 | unit | **Given** a tax rule **when** validated **then** SAC digits-only and `rate_bp` 0 to 4000 pass; a letter in the SAC, a negative rate and 4001 fail. A static check finds no SAC or GST rate literal in the tax module outside seed text, tests and the suggestion list. | PTI-006 |
| PTT-007 | integration | **Given** a rule from 1 Apr **when** `taxRule.create` or SQL adds an overlapping window for the same scope **then** `TAX_RULE_OVERLAP` returns and the constraint rejects it; `taxRule.supersede` from a future date ends the old rule the day before; SQL cannot change a rule's SAC, rate or start date, or delete it; a past date is rejected. | PTI-007 |
| PTT-008 | e2e-web | **Given** the Add rule dialog for `laptop` **when** it opens **then** the suggestion "997315" shows with the unverified label, nothing is saved until the user saves, and the rate field is empty. | PTI-008, PTI-039 |
| PTT-009 | integration | **Given** a draft with a `monitor` line and no rule for it **when** `taxInvoice.issue` runs **then** `TAX_RULE_MISSING` names the line, no invoice is issued and no partial invoice exists. | PTI-009 |
| PTT-010 | integration | **Given** a draft containing a posted rent charge, an estimated late fee, a proposed charge and a deposit **when** the invoice is built **then** only posted charges with a tax rule are lines, at their amount as taxable value; estimated, proposed and deposit entries are absent. | PTI-010 |
| PTT-011 | integration | **Given** a customer billing state Maharashtra **when** the preview runs **then** the place of supply is Maharashtra; an owner override with a reason `contract_terms` is shown and stored; a customer with no GSTIN is invoiced with the GSTIN line omitted; a customer with neither address state nor GSTIN returns `PLACE_OF_SUPPLY_REQUIRED`. | PTI-011 |
| PTT-012 | unit | **Given** an org in Telangana **when** the place of supply is Telangana **then** the supply type is `intra_state` with CGST and SGST each at half the rate; **when** it is Maharashtra **then** `inter_state` with IGST at the full rate; the type and rates are stored per line. | PTI-012 |
| PTT-013 | unit | **Given** the rows of Appendix C **when** tax is computed **then** every row matches: ₹2,500.00 at 1800 bp gives IGST 45,000 paise or CGST 22,500 + SGST 22,500; 12,345 paise gives IGST 2,222 and CGST 1,111 + SGST 1,111; 12,350 paise gives IGST 2,223 and CGST 1,112 + SGST 1,112 (marked rounded). Random integer inputs match exact bigint arithmetic with no float. | PTI-013 |
| PTT-014 | integration | **Given** a first use **when** the org opens tax settings **then** a default series of each type exists. `taxSeries.create` with prefix "G1" works; "g" or 5 characters fails; the prefix cannot change after a number is issued; `taxSeries.retire` stops issuing and deletes nothing. | PTI-014 |
| PTT-015 | unit | **Given** org tz `Asia/Kolkata` **when** an invoice is issued at 2027-03-31T19:00:00Z (1 Apr, 00:30 IST) **then** the number is `GL/27-28/0001`; at 31 Mar 12:00 IST it is `GL/26-27/…`; the sequence restarts at 1 in the new year; a number longer than 16 characters returns `SERIES_EXHAUSTED`. | PTI-015 |
| PTT-016 | integration | **Given** ten invoices issued in parallel **when** they commit **then** numbers are unique and consecutive; a rolled-back issue leaves no gap; the unique constraint rejects a duplicate sequence by SQL; a number is never reused. | PTI-016 |
| PTT-017 | integration | **Given** a valid draft **when** `taxInvoice.issue` commits **then**, in one transaction, the number, the immutable snapshot, and one `tax` charge per rental on the invoice (approver `system`, reason `tax_invoice_issued`) exist, and the customer's amount due rises by the tax. (amended 2026-12-01, integration) **Given** a draft with lines of two rentals (₹1,000.00 and ₹2,000.00 taxable, 18% IGST) **then** two `tax` charges of ₹180.00 and ₹360.00 exist, each with its rental's `rental_id`, and their sum equals the invoice tax total. With injected failure at each step nothing is stored and no number is used. Zero tax posts no `tax` charge. | PTI-017 |
| PTT-018 | integration | **Given** `taxInvoice.issue` **when** it is sent twice with one `command_id`, and ten times in parallel **then** one invoice exists and every response is the stored result. A new `command_id` for the same draft returns `DRAFT_ALREADY_ISSUED` naming the number. | PTI-018 |
| PTT-019 | integration | **Given** an invoiced charge **when** it is put on another draft and issued, or `charge.reverse` runs on it **then** `CHARGE_ALREADY_INVOICED` names the invoice both times; the unique constraint holds for a direct SQL insert. | PTI-019 |
| PTT-020 | integration | **Given** an issued invoice **when** SQL tries `UPDATE` or `DELETE` on it, its lines or its snapshot, or the customer's GSTIN changes later **then** the DML fails and the invoice keeps its old values; the invoice date equals the issue date in the org timezone and no date can be supplied. | PTI-020 |
| PTT-021 | integration | **Given** an invoice line with taxable ₹2,500.00 **when** `creditNote.propose` credits ₹500.00 **then** the note is `proposed`, has no number and no ledger entry, and tax uses the invoice line's stored rate; ₹2,500.01, or a second note taking the total above ₹2,500.00, returns `CREDIT_EXCEEDS_INVOICE`. | PTI-021 |
| PTT-022 | integration | **Given** a `proposed` credit note **when** its proposer sends `creditNote.approve` **then** `FORBIDDEN` with reason `separation_of_duties`; when another owner approves **then** it gets the next credit-note number and the ledger effect posts; two parallel approvals produce one note. **Given** a sole owner who proposed it **when** `creditNote.approve` carries a valid `soloApproval` **then** it is numbered, posts once and is flagged `self_approved`; without it **then** `FORBIDDEN` with `solo_eligible: true` (WST-078). | PTI-022 |
| PTT-023 | integration | **Given** a `proposed` credit note **when** it is rejected with a reason, or withdrawn by its proposer **then** it is `rejected`, no number is consumed, and the next approved note takes the next free number; rejecting an issued note returns `INVALID_TRANSITION`. | PTI-023 |
| PTT-024 | integration | **Given** an invoice of ₹2,500.00 + ₹450.00 IGST **when** a credit note for ₹500.00 + ₹90.00 is approved **then** partial reversals exist against the charge and the `tax` charge, the amount due falls by ₹590.00, the charge is not `reversed`, and the invoice shows `partly_credited`; crediting the rest shows `fully_credited` and the charge becomes `reversed`. | PTI-024 |
| PTT-025 | integration | **Given** an issued credit note **when** SQL tries `UPDATE` or `DELETE` **then** it fails; no command edits an issued invoice; the credit note references its invoice. | PTI-025 |
| PTT-026 | integration | **Given** an AI-suggestion actor, a vendor session, a capability link and a `system` actor **when** each calls `taxInvoice.issue`, `creditNote.propose` or `creditNote.approve` **then** each is `FORBIDDEN`; the only `system` write is the `tax` charge inside issuing; a static check shows no AI import in the tax command handlers. | PTI-026 |
| PTT-027 | integration | **Given** an issued invoice **when** `taxInvoice.renderPdf` runs twice **then** both PDFs carry the same figures, number, date, "Tax payable on reverse charge: No", page x of y, and no DRAFT marking; each render records locale, versions and file hash. The field set matches Appendix A. | PTI-027 |
| PTT-028 | visual | **Given** golden samples with conjuncts and vowel signs in Devanagari, Telugu, Tamil, Kannada and Bengali (customer names, addresses and labels) **when** the PDF renders **then** shaping matches the golden images, no glyph is missing or clipped, digits are Latin, and the text can be selected, searched and extracted as the original Unicode. | PTI-028 |
| PTT-029 | integration | **Given** a customer locale `hi-IN` **when** the PDF renders **then** the heading and legally required labels are English, Hindi labels appear beside them only where a human-translated, versioned text exists, and otherwise the English text is used; no machine translation path exists. | PTI-029 |
| PTT-030 | integration | **Given** an owner with `export.request` and full `finance.read` **when** dataset `posted_charges` is requested **then** a background job runs, the file is UTF-8 with BOM, RFC 4180, cells starting `=`, `+`, `-`, `@` are neutralized, a range over 200,000 rows returns `EXPORT_TOO_LARGE`, the URL lasts 5 minutes and the file expires in 7 days; operations gets `FORBIDDEN`. | PTI-030 |
| PTT-031 | integration | **Given** posted rent charges for two periods, one reversal and one estimated late fee **when** the CSV is built **then** it has one row per posted charge and per reversal (negative, with the original charge id), period start and end for RBS charges, the customer's legal name, GSTIN and billing state, a suggested invoice group, the SAC and rate where a rule exists, amounts in rupees with two decimals from paise, and no estimated row. | PTI-031 |
| PTT-032 | integration | **Given** a first export **when** a second export runs with "not exported before" on **then** it holds only new entries; with the filter off it holds all; the export log is insert-only and the ledger is unchanged. | PTI-032 |
| PTT-033 | manual | **Given** a sample CSV **when** it is imported by hand into Zoho Books and Tally Prime, with the mapping noted **then** the result and the mapping are recorded in the release checklist; the CSV is available with `tax_invoicing` off and with e-invoice `yes`. | PTI-033 |
| PTT-034 | integration | **Given** operations, warehouse and technician sessions **when** each calls any command or read of §5 **then** each returns `FORBIDDEN`; revoking `taxInvoice.issue` from an owner session mid-flow makes the next `taxInvoice.issue` return `FORBIDDEN`. | PTI-034 |
| PTT-035 | integration | **Given** org A and org B **when** org A asks for an invoice, credit note, rule, series or export id of org B, or a query runs with no `app.org_id` **then** `404 NOT_FOUND` or zero rows return; every command, including denied ones, has an audit entry. | PTI-035 |
| PTT-036 | e2e-mobile | **Given** the PowerSync sync rules and an owner on the phone **when** a leak test enumerates every bucket and the app is offline **then** no tax, invoice, credit-note or ledger table is in any bucket, the web screens show `pti.offline.unavailable` with actions disabled, and mobile has no control for any tax command. Each command resent with one `command_id` gives one outcome. | PTI-036 |
| PTT-037 | e2e-web | **Given** PTI-S04 **when** the owner clicks "Issue tax invoice" twice, then retries after a network error **then** `ConfirmDangerous` shows the number preview and the "can't be edited" text, one invoice exists, and the retry reused the `command_id`. | PTI-037 |
| PTT-038 | e2e-web | **Given** issued invoices and credit notes, and then the e-invoice flag set to `yes` **when** PTI-S05 and PTI-S06 render **then** the list shows number, date, customer, taxable, tax, total and a state badge with icon and text; with `yes` the issue action is replaced by `pti.disabled.eInvoice`; the proposer sees `sa.approval.proposerReason` instead of Approve. | PTI-038 |
| PTT-039 | e2e-web | **Given** the tax settings and rules screens **when** they render **then** every unverified default reads "confirm with your CA", no turnover threshold is stated as fact, the rate field starts empty, and a change dialog warns that existing invoices keep their values. | PTI-039 |
| PTT-040 | e2e-web | **Given** each rejection in §6.4 **when** it is triggered **then** the copy key shows, entered values are kept, and blocking reasons appear as `DisabledReason` with visible text. | PTI-004, PTI-009, PTI-011, PTI-019, PTI-021 |
| PTT-041 | a11y | **Given** PTI-S04..S09 **when** axe and the keyboard script run **then** focus order, names, live regions, field-linked errors, amounts spoken in full and icon-plus-text markers pass. | PTI-037..039 |
| PTT-042 | visual | **Given** PTI-S04, PTI-S05 and PTI-S06 in `hi-IN` with 40% longer strings **when** rendered **then** nothing clips and amounts stay Latin with `en-IN` grouping. | PTI-037, PTI-038 |
| PTT-101 | integration | **Given** a gateway callback for provider payment id P **when** it is repeated, reordered or replayed five times **then** exactly one `payment_recorded` entry exists. *(v1.x)* | PTI-101 |
| PTT-102 | integration | **Given** a payment link **when** it is used after expiry or revocation, or for another customer **then** it fails and shows only org name, reference and amount while valid. *(v1.x)* | PTI-102 |
| PTT-103 | integration | **Given** a link for ₹10,000 **when** the client sends ₹1 **then** the server amount wins; a partial payment works only where the org setting is on, above its minimum. *(v1.x)* | PTI-103 |
| PTT-104 | integration | **Given** a success webhook with a bad signature, and a late webhook **when** processed **then** the bad one posts nothing; the pay page shows "confirming" and checks by API, and never shows "paid" from a redirect. *(v1.x)* | PTI-104 |
| PTT-105 | integration | **Given** a gateway payment with a fee **when** it settles **then** the payment and the fee are separate append-only entries, and differences are new entries. *(v1.x)* | PTI-105 |
| PTT-106 | integration | **Given** a refund request **when** it is approved by a human **then** one `reversal` links to the payment; a repeat posts nothing; no automatic refund exists. *(v1.x)* | PTI-106 |
| PTT-107 | integration | **Given** gateway credentials **when** saved and rotated **then** they are stored encrypted, never returned to the client, and rotation is audited. *(v1.x)* | PTI-107 |
| PTT-108 | e2e-web | **Given** a receivable **when** the owner creates, copies and revokes a link **then** the state shows pending, paid, failed or expired with icon and text. *(v1.x)* | PTI-108 |
| PTT-109 | integration | **Given** a pay link or invoice to send **when** it goes out **then** only an approved template and consented channel is used and no AI path sends it. *(v1.x)* | PTI-109 |
| PTT-110 | integration | **Given** e-invoice applies and IRN is built **when** an invoice is registered **then** the IRN and QR print. *(v1.x)* | PTI-110 |
| PTT-111 | unit | **Given** a tax-inclusive amount **when** the taxable value is backed out **then** the documented rule gives an exact integer result. *(v1.x)* | PTI-111 |
| PTT-112 | e2e-web | **Given** the pay page in seven locales **when** an error occurs **then** a fixed translated string shows, never provider raw text. *(v1.x)* | PTI-112 |
| PTT-113 | integration | **Given** the gateway adapter **when** a second gateway is plugged in **then** the callback and link flows pass the same tests. *(v1.x)* | PTI-113 |

Coverage of the required areas:
- Happy paths and failure paths: PTT-003..005, PTT-009..013, PTT-017..024.
- Offline behaviour: PTT-036.
- A revoked permission: PTT-034.
- Tenant isolation: PTT-035.
- §5.2 scenario analogue (#10, repeated issue): PTT-018.
- UI states from §6.4: PTT-037..042.

Tools: Vitest, Testcontainers, Playwright (web), Maestro (mobile), axe (a11y). PTT-033 is a manual acceptance step in the release checklist.

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

Outline questions keep their IDs. New ones (09 onward) are appended and are mostly **CA to confirm**.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| PTI-OQ-01 | Which gateway first? The gateway ADR is [ADR-0020](../../architecture/adr/0020-payment-gateway.md) (Proposed) (amended 2026-12-01, integration) | Pick by official fees, UPI support and webhook quality at promotion time; model behind a gateway adapter | Direction recorded (founder, 2026-12-01), still open until the CA or lawyer check: online customer payments planned for v1.x, money straight to the operator's own account (D-12), only after a CA or lawyer confirms the RBI aggregator position in writing. ADR-0020 stays Proposed. Open (v1.x) |
| PTI-OQ-02 | Do we hold funds or does the org's own gateway account receive them? | Org's own gateway account; Gearlivo never touches funds | Decided (D-12, H-31) that Gearlivo never touches funds; gateway choice open (v1.x) (amended 2026-12-01, integration) |
| PTI-OQ-03 | Partial payments through the link? | Off by default; org setting with a minimum | Open (v1.x) |
| PTI-OQ-04 | Is e-invoice (IRN) in scope? | **Not in v1.** Per-org flag "e-invoice applies" (PTI-005). Rule of thumb to confirm: applies above ₹5 crore aggregate turnover (PAN level, per secondary sources); whether a shorter reporting window applies to larger taxpayers is unverified | Answered for v1; threshold with CA (PTI-OQ-20) |
| PTI-OQ-05 | Who owns the GST expert review and when? | Founder engages a chartered accountant; the sign-off is the gate of section 2.3 | **Becomes the gate**; CA not yet engaged |
| PTI-OQ-06 | Do gateway fees pass to the customer? | No: fees recorded as an org cost entry | Open (v1.x) |
| PTI-OQ-07 | Do we issue invoices at charge posting or on request? | On request, from a draft invoice | **Decided for v1** (PTI-017) |
| PTI-OQ-08 | Which SAC code and GST rate apply to each asset category (for example computers versus other office machinery)? Sources disagree on the current rate. | Org-editable data (PTI-006); suggestions only for SAC (PTI-008); no default rate. CA confirms against the primary notification | Open, CA (CAQ-04) |
| PTI-OQ-09 | Place of supply for renting laptops to a registered and to an unregistered customer. | Default to the state of the customer's billing address; owner override with reason (PTI-011) | Open, CA (CAQ-02) |
| PTI-OQ-10 | CGST+SGST versus IGST, union-territory cases, half rate on each. | Same state gives CGST+SGST at half rate each; otherwise IGST (PTI-012) | Open, CA (CAQ-03) |
| PTI-OQ-11 | Mandatory invoice particulars (CGST Rule 46 could not be opened) and signature requirement. | Field set of Appendix A | Open, CA (CAQ-06) |
| PTI-OQ-12 | Numbering: maximum length (16), characters, series per financial year, a separate series for credit notes. | Format `PREFIX/YY-YY/NNNN`, at most 16 characters, separate credit-note series (PTI-014..016) | Open, CA (CAQ-07) |
| PTI-OQ-13 | Financial year from the issue date; time of supply for advance-billed monthly rent and advance receipts; is the tax posted as a receivable at issue acceptable? | Issue date decides FY (PTI-015); tax posted at issue (PTI-017) | Open, CA (CAQ-08, 14, 18) |
| PTI-OQ-14 | Rounding level (per line or per invoice) and rounding of the total. | Per line, half-up, no rounding of the total to rupees (PTI-013) | Open, CA (CAQ-09) |
| PTI-OQ-15 | Are late fees, damage, missing-accessory and service recoveries taxable, at what rate, and are deposits outside the invoice? | Need a tax rule per charge kind or the line cannot be invoiced (PTI-009); deposits never invoiced (PTI-010) | Open, CA (CAQ-05) |
| PTI-OQ-16 | Credit note contents, time limit, tax reversal, and how a wrong credit note is corrected. | No time limit enforced; immutable (PTI-025) | Open, CA (CAQ-10) |
| PTI-OQ-17 | Which registration types may issue tax invoices from Gearlivo? | `regular` only (PTI-004) | Open, CA (CAQ-01) |
| PTI-OQ-18 | Reverse charge: always "No"? | Printed "No" (PTI-027) | Open, CA (CAQ-12) |
| PTI-OQ-19 | Which legal wording must stay in English; regional-language labels allowed? | English heading and legal labels; locale labels beside them only when human-translated (PTI-029) | Open, CA (CAQ-13) |
| PTI-OQ-20 | E-invoice threshold, reporting window, and when the flag must be on. | The owner answers the flag after asking the CA; the app states no threshold as fact (PTI-039) | Open, CA (CAQ-11) |
| PTI-OQ-21 | Is a charge amount tax-exclusive? What if the operator quoted tax-inclusive? | Tax-exclusive (PTI-010); inclusive is v1.x (PTI-111) | Open, CA (CAQ-15) |
| PTI-OQ-22 | GSTIN checks: structure, check character, state-code table. | Structure only, warn not block (PTI-003); the table is seeded reference data | Open, CA (CAQ-16) |
| PTI-OQ-23 | Invoices to unregistered customers: extra particulars, QR rules. | Allowed, GSTIN line omitted (PTI-011) | Open, CA (CAQ-17) |
| PTI-OQ-24 | Which PDF engine shapes Indic text, subsets Noto fonts and keeps text extractable? | Decide with a one-day spike and a small ADR before PTI-027 is built | Open |
| PTI-OQ-25 | Exact import profile (column headers) for Zoho Books and Tally Prime; who owns the CSV, this spec or data-export-and-integrations (FIN-08)? | One neutral column set (Appendix D) plus the manual import test (PTT-033); ownership stays in DXI unless the integrator moves it | Open |
| PTI-OQ-26 | A solo owner can't approve their own credit note (WSP-024). D-1 (self-approve with reason and an audit flag) is adopted (H-31), but WSP-053 lists only the deposit, charge, action, date and vendor-cost approve keys. Should `creditNote.approve` join that list? | **Yes**: add `creditNote.approve` to WSP-053 with the same `soloApproval { reason }` and audit flag, since a solo Starter org otherwise cannot correct an invoice; the credit note stays a reversal (append-only). Applied in workspace-and-team WSP-053 (founder-accepted 2026-12-01) (amended 2026-12-01, integration) | Decided (founder, 2026-12-01): proposed default (applied in workspace-and-team WSP-053, queue #122) |

## 9. Traceability

All 39 v1 requirements (PTI-001…039) are proven by at least one test (PTT-001…042). The 13 v1.x requirements (PTI-101…113) each have a test row (PTT-101…113). Every test proves at least one requirement. Every v1 screen (PTI-S04…S09) appears in §6.3, §6.4, §6.6, §6.7 and §6.8. PTI-S01, S02 and S03 are v1.x and are specified when promoted. Registry additions are in §5.x; cross-spec asks are in §5.z; the CA questions are in section 2.3 with their requirements and open questions.

Counts: v1 = 39 requirements, 42 tests. v1.x = 13 requirements, 13 tests.

## 10. Promotion and release criteria

- **FIN-11 (v1 slice):** a documented, signed CA review exists for every row of section 2.3 and its answers are folded into this spec (status moves Draft → Reviewed → Approved); the PDF engine decision (PTI-OQ-24) is made; the manual CSV import (PTT-033) is recorded; at least 3 orgs need compliant invoices (launch-scope §3 O6); recurring billing decisions are settled (the RBS slice is Approved).
- **FIN-07 (v1.x payment links and gateway):** at least 5 paying orgs ask for online payment, or manual payment recording exceeds an agreed share of support or onboarding feedback; rental-finance P0 shipped and RF-033 idempotency tested; gateway account and RBI/NPCI applicability checked; DLT and consent for sending pay links by SMS or WhatsApp.
- **FIN-10 (IRN):** PTI-OQ-04 and PTI-OQ-20 decided by the CA, and at least 3 orgs flagged "e-invoice applies" ask for it.

## Appendix A: Proposed tax invoice field set (CA to confirm)

This set is a proposal, not a statement of the law (CGST Rule 46 could not be opened). Changes after the CA review are spec amendments.

| Block | Fields |
|---|---|
| Header | Document heading "Tax invoice" (English, legal); invoice number; invoice date (issue date, org timezone) |
| Supplier | Legal name; address; state and state code; GSTIN |
| Recipient | Legal name; billing address; state and state code; GSTIN when it has one |
| Supply | Place of supply (state and code); supply type text; "Tax payable on reverse charge: No" |
| Lines | Description (laptop model and serial, rental period for RBS charges); SAC; taxable value; rate; CGST, SGST or IGST amount |
| Totals | Total taxable value; total CGST, SGST or IGST; invoice total (amounts in numerals) |
| Footer | Page x of y; template and legal-text versions; for a credit note: the reference to the original invoice number and date and the reason |

Open for the CA: amount in words, signature or digital signature, "original for recipient" copies, bank details, terms text.

## Appendix B: Numbering and financial year

| Case | Rule | Example |
|---|---|---|
| Format | `<prefix>/<FY>/<sequence>`, sequence zero-padded to the series width | `GL/26-27/0043` (13 characters) |
| Financial year | 1 April to 31 March, from the issue date in the org timezone | 31 Mar 2027 12:00 IST is `26-27`; 1 Apr 2027 00:30 IST (2027-03-31T19:00Z) is `27-28` |
| Restart | Sequence is 1 for the first document of each (org, series, financial year) | `GL/27-28/0001` |
| Credit notes | Own series and counter | `GC/26-27/0004` |
| Length | At most 16 characters, else `SERIES_EXHAUSTED` | A 4-character prefix with width 5 is `GLXY/26-27/00001` (16) |
| Gapless | Counter row locked inside the issuing transaction; rollback leaves no gap | PTT-016 |

## Appendix C: Tax computation examples

All values are integer paise. Rate is in basis points (1800 = 18%, shown only as a test value, not as a recommended rate).

| Taxable | Rate | IGST | CGST | SGST | Notes |
|---|---|---|---|---|---|
| 2,50,000 (₹2,500.00) | 1800 | 45,000 | 22,500 | 22,500 | Exact, no rounding |
| 12,345 (₹123.45) | 1800 | 2,222 (2,222.1) | 1,111 (1,111.05) | 1,111 | Rounded; intra-state total equals IGST |
| 12,350 (₹123.50) | 1800 | 2,223 | 1,112 (1,111.5, half-up) | 1,112 | Rounded; CGST+SGST total 2,224 differs from IGST by 1 paisa. This is why the rounding rule is a CA question (PTI-OQ-14) |

Formulas: `IGST = round_half_up(taxable × rate_bp ÷ 10000)`; `CGST = SGST = round_half_up(taxable × rate_bp ÷ 20000)`. Multiply first, divide once.

## Appendix D: Accounting CSV columns (`posted_charges`)

One row per posted charge or reversal. UTF-8 with BOM, RFC 4180, ISO 8601 dates, amounts as plain rupees with two decimals from paise by integer arithmetic, Latin digits (HOM-039).

| Column | Meaning |
|---|---|
| `entry_id`, `entry_type` | Ledger entry id; `charge_posted` or `reversal` |
| `reverses_entry_id` | For a reversal, the original entry |
| `posted_on`, `effective_from` | Posting date and the date the amount is owed from |
| `customer_name`, `customer_gstin`, `customer_state` | From the customer record as of export |
| `rental_ref`, `asset_model`, `asset_serial` | Business ids, not internal ids |
| `charge_kind` | `rent`, `extension`, `late_fee`, `damage`, `missing_accessory`, `service`, `tax` |
| `period_start`, `period_end` | For RBS period charges; blank otherwise |
| `description` | Human text, e.g. "Rent, 1 Nov–30 Nov" |
| `amount` | Taxable amount in rupees; negative on a reversal |
| `suggested_group` | Customer id and month of `effective_from`, to group rows into one invoice |
| `sac`, `rate_percent` | Only where a tax rule exists on `effective_from`; blank otherwise |
| `export_id` | The export that contained the row |

Amounts are before tax. The accountant adds GST in the accounting tool. Exact headers per tool are PTI-OQ-25.

## Appendix E: Permission defaults

The workspace-and-team Appendix A is the single source (WSP-019). This table is this spec's request to it.

| Permission | owner | operations | warehouse | technician | Status |
|---|---|---|---|---|---|
| `taxSettings.manage` | yes | no | no | no | new |
| `taxInvoice.issue` | yes | no | no | no | new |
| `creditNote.propose` | yes | no | no | no | new |
| `creditNote.approve` | scoped: not proposer, or solo-owner exception (WSP-053) (proposer may withdraw) | no | no | no | new |
| `finance.read` | yes (full ledger) | scoped: rental-level | no | no | existing |
| `export.request` | yes | yes (no ledger columns) | no | no | existing; `posted_charges` needs full `finance.read` |

## Appendix F: Dependencies and external points (kept from the outline)

- **External:** a payment gateway or payment-aggregator account (for example Razorpay, Cashfree, PayU) with UPI, cards and netbanking (v1.x); RBI payment aggregator and data-localization rules and NPCI UPI rules as applicable (v1.x); DLT and consent for sending pay links by SMS or WhatsApp (v1.x). **A chartered-accountant review of GST invoicing (required before FIN-11 release):** invoice particulars, SAC and rate for rental, e-invoice thresholds, credit note rules, numbering.
- **Languages (H-24):** invoice and credit-note PDFs: heading and legal labels in English, locale labels from human-translated versioned text, Noto fonts embedded, Indic shaping (PTI-028, PTI-029). The pay page, when built, opens in the customer's preferred locale with a switcher in all 7 locales; payment errors shown to the customer are fixed translated strings, not provider raw text (PTI-112).
