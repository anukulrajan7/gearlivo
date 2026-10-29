# Research: payments and tax invoices

- **Spec:** [payments-and-tax-invoices](../specs/payments-and-tax-invoices/spec.md)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **CLEAR**, with one caution. A pay page is a one-purpose capability link, not a customer portal with messages. No employer material was read or used.

## Job to be done

An operator wants to send a link, have the customer pay, and see the receivable marked paid without typing UPI references. An owner or accountant wants a proper GST tax invoice and a credit note when something is reversed (PRD FIN-07, FIN-10).

## Public sources consulted

| Source | Used for |
|---|---|
| EY India alert on CBIC Notification 10/2023 (Central Tax), 10 May 2023 (ey.com, alerts-hub 2023/05) | E-invoicing applies when aggregate turnover in any preceding year since 2017-18 is above Rs 5 crore, from 1 August 2023. |
| Tally Solutions, "Rental HSN code and GST" (tallysolutions.com/gst/rental-hsn-code-gst/) | Service codes for rental: SAC 997315 (rental of computers, with or without operator) and SAC 997314 (office machinery excluding computers). Rate shown as 12% / 18% with a note that revisions exist. |
| Razorpay docs: "Webhook best practices" and "Payment links" (razorpay.com/docs) | Webhooks are at-least-once with a unique event id header; non-2xx is a failure; retries for 24 hours; the docs advise an API fetch when a webhook is late. Payment links can expire and allow partial payments. |
| Booqable public site (booqable.com) | Contrast only. Online payments and deposits through Stripe and PayPal; no commission. Shows payment at booking is standard. |
| EZRentOut public site (ezo.io/ezrentout/) | Contrast only. Lists integrations with Zoho, Tally and QuickBooks, which is where statutory invoices usually live. |
| CBIC rule pages (CGST Rule 46 invoice particulars) | **Could not be opened** (certificate error). Search snippets only; not used as findings. |
| PRD §2.4, §5.1 invariants 7, 9, 10; scope-and-guardrails §2 | Owned IDs, banned list |

## Findings that shaped the spec

1. **The IRN duty depends on the operator's turnover, not on Gearlivo.** Above the Rs 5 crore mark (PAN-level, as described by secondary sources) the operator must register invoices on the government portal and get an IRN. Many independent rental operators will be below it, a few above. So PTI-OQ-04 stays correct: do not build IRN now, but record a per-org flag "e-invoice applies" so the app can refuse to call a Gearlivo PDF the final invoice for those orgs (PTI-K09).
2. **A shorter reporting window exists for bigger taxpayers.** A 30-day limit for those with Rs 10 crore or more was seen only in secondary sources: **unverified**; kept out of the rules.
3. **SAC codes are separable by item.** Laptops are SAC 997315 in the Tally table, other office machinery 997314. The product should keep SAC per asset category, with the rate editable and reviewed by the accountant, because the sources disagree on the current rate (12% / 18% on one page; another vendor page claims a 22 September 2025 change that we could not verify).
4. **Callbacks must be idempotent on a provider id.** Razorpay itself says duplicates are expected, gives a unique event id, and times out at 5 seconds. This supports PTI-K01 and PTI-K04: verify the signature, re-query the payment, post once, answer fast, process later.
5. **A late webhook is normal.** The provider tells merchants to fetch status by API when a webhook is slow. The pay page should show "confirming" and poll, never "paid" from a browser redirect (PTI-K04).
6. **Partial payment and expiry are provider features.** Both exist in payment links, which matches PTI-K02 and PTI-K03 (fixed amount; partial payment only as an org setting).
7. **Gapless numbering and credit notes** follow the GST invoice rule that the serial number is unique in a financial year; the exact rule text was not opened, so PTI-K07 stays "expert review first" (PTI-K09).

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| Pay page with messages and support form | One-purpose capability link: amount and pay | PTI-K02 |
| Wallet, payouts or auto-debit | None; funds go to the org's own gateway account | PTI-OQ-02 |
| Generic adjustment tool | Credit notes reference an issued invoice with typed reason | PTI-K08 |
| Accounting module | Documents and export only | Drift table |

## Open points

- The primary GST rate notification and Rule 46 text must be read by the chartered accountant (PTI-OQ-05).
- Razorpay signature verification method and refund webhook events were not read on the pages opened.
- UPI collect, intent and QR specifics from NPCI were not researched.
- RBI e-mandate rules apply only if auto-debit is added; see recurring-billing-and-swaps.

## Proposed changes for the integrator

- **PTI-OQ-04:** add the per-org "e-invoice applies" flag and the Rs 5 crore PAN-level trigger as the rule of thumb (finding 1).
- **PTI-K09:** state that SAC and GST rate are org-editable data, not code constants (finding 3).
- **PTI-K04:** add "if the callback is late, the pay page shows confirming and checks by API" (finding 5).

## Wave 7 promotion notes (2026-10-29): FIN-11 slice

No new sources were consulted. The v1 slice of the spec (GST tax invoice, credit note, gapless numbering, "e-invoice applies" flag, no IRN) was written from the sources above. Status of each GST claim as used in the spec:

| Claim | Source and status | How the spec treats it |
|---|---|---|
| E-invoicing applies above ₹5 crore aggregate turnover (PAN level) | EY alert on CBIC Notification 10/2023: secondary source, not the notification | Never stated as fact in the app. Per-org flag plus CA question (PTI-005, PTI-OQ-04, PTI-OQ-20) |
| 30-day reporting window for ₹10 crore and above | Secondary sources only: **unverified** | Not used in any rule. CA question |
| SAC 997315 (computers) and 997314 (other office machinery) | Tally Solutions page: secondary | Shown only as an unverified suggestion, never prefilled as a stored value (PTI-008) |
| GST rate for rental of computers: 12% or 18%, rate-change claim of 22 September 2025 | Sources disagree; the claim could not be verified | No rate is hard-coded or suggested; org-editable data (PTI-006), CA question |
| CGST Rule 46 invoice particulars | Page could not be opened | Appendix A field set is a proposal; CA question |
| Gapless serial number unique in a financial year, 16-character limit, separate credit-note series | Exact rule text not opened; the 16-character limit is from general knowledge, not from a source consulted | Numbering is built to be gapless by design (PTI-016); format and length are CA questions |
| Place of supply, CGST+SGST versus IGST, reverse charge, rounding, credit note time limit, composition-scheme orgs | No source consulted | Defaults in the spec, each a CA question (section 2.3 of the spec) |
| Razorpay webhook and payment-link behaviour | Razorpay docs: primary for that vendor | Used only for the v1.x gateway part |

Every row that is not primary becomes a "CA to confirm" question. The CA review is a hard gate before the spec can be Approved.
