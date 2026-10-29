# Payments and tax invoices — outline spec

- **Kind:** Outline
- **Status:** Outline
- **Date:** 2026-10-29
- **Research:** [notes](../../research/payments-and-tax-invoices.md)
- **PRD IDs owned:** FIN-07 (P1), FIN-10 (P2)
- **Reserved prefix:** `PTI-` (requirements, when promoted) · key rules `PTI-K01…PTI-K12`
- **Non-overlap verdict:** CLEAR

An outline records intent, rules and risks so nothing is forgotten. It is **not** buildable: promote it to a full spec ([_template.md](../_template.md)) first.

## 1. Job to be done

- **Operator:** "Send the customer a link to pay the dues, and see it marked paid without me typing UPI references."
- **Owner and accountant:** "Issue a proper GST invoice, and a credit note when something is reversed."
- **Evidence that would show the need:**
  - Orgs asking for online payment or payment links in support requests.
  - Time spent matching bank references manually (receivables recording volume).
  - Customers refusing draft invoices (FIN-04 output is marked DRAFT), or accountants rebuilding invoices in Tally or Zoho.
- Prototype screen `pay-link` shows the customer-side pay page.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Payment link per receivable (customer-facing pay page) and gateway checkout (FIN-07) | Manual payment recording, ledger, idempotent posting function (P0) → [rental-finance](../rental-finance/spec.md) (RF-033). PTI calls it |
| Gateway callback handling: signature check, dedupe, post `payment_recorded` once (FIN-07) | Card data storage, PCI scope → never; gateway hosts the form |
| Refunds through the gateway, recorded as `reversal` with approver | Wallet, stored balance, auto-debit mandates, subscriptions → parked until recurring billing is live |
| Formal tax invoice issuing: GST fields, numbering series, locale PDF, credit notes (FIN-10, P2) | Draft invoice and PDF (P0) → rental-finance (FIN-04). GST filing, e-way, accounting books → never; export to Tally/Zoho → [data-export-and-integrations](../data-export-and-integrations/spec.md) |
| E-invoice (IRN) and QR where thresholds require | Decide after domain-expert review (see §8) |
| Sending the pay link and invoice through approved channels | Channel mechanics → `reminders-and-channels` and [notifications](../notifications/spec.md) |

## 3. Key rules and invariants

| ID | Rule |
|---|---|
| PTI-K01 | Gateway callbacks are idempotent on the provider's payment id. A repeated, reordered or replayed callback posts at most one `payment_recorded` entry; later duplicates are logged, not posted (FIN-07 acceptance, invariant 7). |
| PTI-K02 | The payment link is a capability link scoped to one customer and one receivable amount, expiring and revocable ([ADR-0006](../../architecture/adr/0006-identity-authorization-tenancy.md), invariant 10). It reveals only what is needed to pay: org name, invoice or rental reference, amount. |
| PTI-K03 | The amount is fixed server-side in integer paise when the link is created. The client cannot change it; a partial payment option is an explicit org setting with a minimum. |
| PTI-K04 | A gateway success webhook is verified by signature and by re-querying the provider before posting. The callback never trusts client-side redirect results. If the callback is late, the pay page shows "confirming", checks the provider by API and never shows "paid" from a browser redirect. |
| PTI-K05 | Money recorded from a gateway is an append-only ledger entry with provider reference, fees as a separate entry, and reconciliation status. Fee and settlement differences are new entries, never edits. |
| PTI-K06 | A refund or chargeback is a `reversal` that links to the original payment, requires human approval, and is idempotent. No automatic refund (human approval for money). |
| PTI-K07 | A tax invoice, once issued, is immutable and numbered from a gapless series per org and financial year. Corrections are credit notes referencing the invoice, never edits. |
| PTI-K08 | A credit note is a new document and a ledger `reversal` or `charge_posted` adjustment with reason and an approver who is not the proposer. |
| PTI-K09 | GST logic (rates, place of supply, reverse charge, rounding, e-invoice thresholds) is reviewed by a domain expert before any release (PRD FIN-10 guardrail). Until then every invoice stays marked DRAFT. SAC codes and GST rates are org-editable data per asset category, reviewed by the accountant, not code constants. |
| PTI-K10 | Money and tax documents are never sent or changed by AI. AI may only draft a reminder text for human approval. |
| PTI-K11 | Gateway credentials are per org (or per platform sub-merchant), stored encrypted, never returned to the client, and rotating them is audited. |
| PTI-K12 | Each org has a flag "e-invoice applies". When it is on, the app refuses to call a Gearlivo PDF the final tax invoice. Gearlivo does not build IRN generation until PTI-OQ-04 is decided. |

## 4. Dependencies

- **Specs (P0 prerequisites):** [rental-finance](../rental-finance/spec.md) (ledger, receivables, invoice snapshot, RF-033), [secure-links](../secure-links/spec.md) (link scopes, expiry, revocation), [customers](../customers/spec.md) (billing contact, GSTIN, preferred locale), [notifications](../notifications/spec.md), [workspace-and-team](../workspace-and-team/spec.md) (approval policy), [commands-and-sync](../commands-and-sync/spec.md) (idempotency).
- **Related outlines:** [recurring-billing-and-swaps](../recurring-billing-and-swaps/spec.md), [data-export-and-integrations](../data-export-and-integrations/spec.md), `reminders-and-channels`.
- **ADRs:** [ADR-0006](../../architecture/adr/0006-identity-authorization-tenancy.md), [ADR-0010](../../architecture/adr/0010-jobs-outbox-email.md) (webhook intake via outbox), [ADR-0016](../../architecture/adr/0016-i18n-and-content.md). A new ADR is needed for the gateway choice and webhook intake.
- **External:**
  - A payment gateway or payment-aggregator account (for example Razorpay, Cashfree, PayU) with UPI, cards and netbanking; compare fees, onboarding KYC and webhook behaviour from official docs.
  - RBI payment aggregator and data-localization rules, NPCI UPI rules (collect-request restrictions, merchant category) as applicable. Using a licensed gateway keeps Gearlivo out of holding customer funds.
  - **GST invoicing domain-expert review** (required before FIN-10 release): invoice mandatory fields, HSN/SAC for rental, e-invoice thresholds, credit note rules, numbering.
  - DLT and consent for sending pay links by SMS/WhatsApp.

## 5. Non-overlap

| Drift risk | Reshape, or why it's parked |
|---|---|
| Becomes a payments or fintech product (wallets, payouts, lending) | Collect rental dues through a licensed gateway only. No custody of funds, no payouts to third parties |
| Becomes accounting software (journals, GST returns) | Issues documents and exports; the external accounting system stays statutory truth |
| Pay page becomes a customer portal with messages | One-purpose capability link: view amount and pay. No thread, no support form |
| Credit notes turn into a generic adjustment tool | Credit notes only reference an issued invoice, with typed reasons |

## 6. UI sketch

- `PTI-S01` Pay page (external link, prototype `pay-link`): amount in `MoneyAmount`, reference, pay button, success and failure states; `LinkPageShell`. Language switcher on page.
- `PTI-S02` Payment link actions on a receivable (web, Finance > Receivables row and rental money panel): create link, copy, revoke, status via `StateBadge` (pending, paid, failed, expired).
- `PTI-S03` Gateway settings (web, Settings > Payments, owner): connect account, test, rotate keys.
- `PTI-S04` Tax invoice issue and credit note flow (web, Finance > Invoices): preview, review checklist, issue (`ConfirmDangerous`), numbering series. Existing draft invoice view is extended.
- Navigation: Finance and Settings items of the [app shell](../app-shell/spec.md). Composites: `DataTable`, `PriceBreakdown`, `ApprovalBanner`, `DisabledReason`, `ErrorState`, `EmptyState`.

## 7. Languages (H-24)

- Pay page opens in the customer's preferred locale, with a switcher, all 7 locales. Amounts in `en-IN` grouping and Latin digits; the pay button and gateway-hosted screen use the gateway's supported language where available (verify per gateway).
- Invoice and credit note PDFs: field labels per locale with Noto fonts; legal and tax wording is human-translated per locale and versioned. A legally required wording stays in English where the law requires it. No machine translation of legal text (guardrails §5 rule 4).
- Pay-link messages use approved per-locale templates (consent plus DLT for SMS or WhatsApp).
- Payment errors shown to the customer are fixed, translated strings, not provider raw text.

## 8. Open questions

| ID | Question | Proposed default |
|---|---|---|
| PTI-OQ-01 | Which gateway first? | Pick by official fees, UPI support and webhook quality at promotion time; model behind a gateway adapter |
| PTI-OQ-02 | Do we hold funds or does the org's own gateway account receive them? | Org's own gateway account; Gearlivo never touches funds |
| PTI-OQ-03 | Partial payments through the link? | Off by default; org setting with a minimum |
| PTI-OQ-04 | Is e-invoice (IRN) in scope? | Not until expert review decides threshold applicability for typical customers. Per-org flag "e-invoice applies" (PTI-K12). Rule of thumb to confirm: applies above Rs 5 crore aggregate turnover (PAN level, per secondary sources); whether a shorter reporting window applies to larger taxpayers is unverified. Verify with the accountant before promotion |
| PTI-OQ-05 | Who owns the GST expert review and when? | Founder engages a chartered accountant before FIN-10 promotion |
| PTI-OQ-06 | Do gateway fees pass to the customer? | No: fees recorded as an org cost entry |
| PTI-OQ-07 | Do we issue invoices at charge posting or on request? | On request, from an approved draft |
| PTI-OQ-08 | Which SAC code and GST rate apply to each asset category (for example computers versus other office machinery)? Sources disagree on the current rate. | Verify with the chartered accountant against the primary notification before promotion. Meanwhile SAC and rate are org-editable data (PTI-K09) |

## 9. Promotion criteria

- FIN-07: at least 5 paying orgs ask for online payment, or manual payment recording exceeds an agreed share of support or onboarding feedback; rental-finance P0 shipped and RF-033 idempotency tested.
- FIN-10: a documented GST expert review exists, at least 3 orgs need compliant invoices, and recurring billing decisions are settled.
- Gateway account and RBI/NPCI applicability checked.
