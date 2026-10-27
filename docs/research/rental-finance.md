# Research: rental finance

- **Spec:** [rental-finance](../specs/rental-finance/spec.md)
- **Date:** 2026-10-28
- **Non-overlap verdict:** **CLEAR.** Every money object is tied to a rental, a customer or an asset model: price policies per laptop model, charges per rental line, payments per customer, draft invoices from posted charges. There are no free-form messages, tasks or tickets, and no email or chat feature (statements and drafts are downloaded, not sent). The real drift risk is not employer overlap but **accounting-software creep** (tax, journals, gateway). It is closed by RESHAPE rules in the spec: one typed ledger, DRAFT-only invoices, manual payments only (RF-017, RF-033, RF-044, RF-048).

## Job to be done

A small laptop-rental operator needs to know what a rental costs before confirming it, what was charged on top (late fees, damage), what the customer has paid, and what is still due. They also need a draft bill for their accountant. Today this is a rate card in someone's head, WhatsApp arguments about late fees, and a spreadsheet of payments (PRD §3.3, §4.4 RNT-03, §4.9 FIN-01..05).

## Public sources consulted

| Source | Used for |
|---|---|
| PRD §2.4 and §10.1: Kivotex official product and pricing, <https://kivotex.com/pricing> | Market signal that serialized-unit rental tools price by plan and include deposits and GST invoices. Contrast only. We do not repeat any plan price here beyond what the PRD already records. |
| PRD §10.1: Booqable official pricing and feature matrix, <https://booqable.com/pricing/> | Rental orders with payments and price rules are a standard part of rental software. We took the idea of a visible price breakdown, not the feature set. |
| PRD §10.1: Rentman pricing, <https://rentman.io/pricing>, and EZRentOut features, <https://ezo.io/ezrentout/features/> | Rental ERPs carry quotes, invoicing and accounting links. Confirms why we stay at a ledger, a statement and a draft, and park exports to accounting tools (FIN-08, P1). |
| PRD §5.1 #6..#9, #7 and §5.2 (repeated payment) | Invariants: no implicit deposit release on partial return, time-based charges separate contractual dates from billing periods, adjustments are new events, retries never double-commit. |
| PRD §1.4 and [scope-and-guardrails](../product/scope-and-guardrails.md) | "No accounting or GST filing" and the employer non-overlap rules. |
| NPCI, UPI product and procedural guidance (npci.org.in, UPI pages) | A UPI payment carries a transaction reference (the RRN/UTR shown in bank and UPI apps, commonly 12 digits). Basis for a required reference with a **soft** format hint, because apps display different identifiers. |
| RBI, NEFT system description and the cheque truncation (CTS) pages (rbi.org.in) | A NEFT payment carries a UTR (commonly 16 characters); a cheque has a 6-digit number. Basis for per-method reference rules (RF-031). Cheques can bounce, so reversal with reason `bounced_cheque` exists. |
| Database documentation: PostgreSQL exclusion constraints with `daterange`, advisory locks, row-level security | Enforcing non-overlapping policy windows, serializing same-reference payments, and tenant isolation in the database (RF-003, RF-032, RF-050). |
| Unicode CLDR and ICU message format (`en-IN` grouping, plural and select) | `₹1,50,000` grouping, Latin digits in every locale, plural-safe copy (RF-010, RF-042). |
| WCAG 2.1 SC 1.4.1 and WAI-ARIA live-region guidance | State by icon plus text (billed / estimated / collected, DRAFT) and polite announcements. |

## GST invoicing is out of scope

- Gearlivo is not a tax engine and does not file anything (PRD §1.4). The invoice here is a **draft record and PDF** marked "Draft, not a tax invoice" on every page (RF-047). It has no GST rate, tax split, e-invoice or IRN field, and the PDF says so (RF-048).
- A customer or organization **GSTIN is stored and printed only** when the owner enables it. Nothing validates tax treatment. Customers already store GSTIN as plain data.
- Formal tax-compliant issuing and credit notes are FIN-10 (P2), to be built only after a domain expert reviews the requirements, as the PRD says. Accounting exports to Tally or Zoho are FIN-08 (P1). The owner's accounting tool stays the statutory source of truth.
- Open point: the legal draft notice and no-tax text must be human-translated and versioned for each locale before use (H-24, RF-OQ-08). Until then the PDF falls back to English text rather than machine translation.

## Findings that shaped the spec

1. **A price is rate × whole periods, nothing more.** Rules engines, tiers and coupons turn pricing into a mini accounting product. Whole periods (H-17) keep the preview explainable line by line (RF-009).
2. **Policies are superseded, not edited.** A rate change must never rewrite a running rental, so each rental keeps a price snapshot and policy windows cannot overlap (RF-003..005, RF-016).
3. **Estimated is a different kind of number.** Late fees accrue as estimates and post only after the "charges and fees" approval (H-18). The statement keeps estimated apart and never inside the due (RF-020, RF-038).
4. **Payments are facts typed by a person, so the risk is duplicates.** Retries, double clicks and the same UTR entered twice are the likely errors. Protection is layered: `command_id` idempotency, a duplicate-reference warning, an advisory lock, and a posting function with a unique source and key that a later gateway callback must also use (RF-032, RF-033).
5. **Overpayment and credit are normal.** A customer pays rounded amounts. The extra becomes visible credit rather than an error (RF-035), and reversing such a payment removes the credit first and says what is then due (RF-037).
6. **Deposits are not balance.** They are held money with their own approval flow in the golden path. Keeping them out of the net avoids a customer looking as if they paid rent with their deposit (RF-038).
7. **The org timezone decides the month.** A payment at 00:30 IST on 1 November belongs to November even though its UTC instant is 31 October (RF-040).

## Reshapes (mandatory)

| First shape (overlaps or drifts) | Reshape | Where |
|---|---|---|
| Full ledger with accounts, journals, tax lines | One ledger of the five entry types in vocabulary §10; deposit entries excluded from the balance; no tax fields | RF-017, RF-038, RF-048 |
| Payment gateway, links, card capture | Manual payment entry only; gateway is FIN-07 (P1); only the idempotent posting function is designed now | RF-033 |
| Invoice that looks legal | DRAFT header, watermark and footer on every page; "not a tax invoice" in versioned human-translated legal text | RF-047 |
| Statement or invoice sent by email or WhatsApp | Download only in P0; no money notices | §2, §5.z |
| Free-text notes between staff on a charge or payment | Reason code plus one 200-character note, no replies or notifications | §2.1, RF-030 |
| Approval chains for charges | Existing WSP-023 point, one decision, separation of duties always on | RF-023, RF-026 |
| Operations seeing the whole ledger | Scoped `finance.read`: rental-level only; hidden, not zero | RF-051 |

## Non-overlap verdict

**CLEAR.** All objects are tied to a specific asset model, rental, line, discrepancy or customer. There is no messaging and no ticket or board surface. The mandatory reshapes above keep the feature from becoming accounting software.
