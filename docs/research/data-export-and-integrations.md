# Research: data export and integrations

- **Spec:** [data-export-and-integrations](../specs/data-export-and-integrations/spec.md)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **RESHAPE → CLEAR.** FND-07 (workspace export) and FIN-08 (accounting files) are plain data-out features and are CLEAR. CFG-03 (webhooks and API) overlaps with automation and workflow tools only if users can define triggers and actions. After the reshapes below there is a fixed event catalogue, fixed payloads, and no rule builder. No employer material was read or used.

## Job to be done

An owner wants all their data out, and an external accountant wants invoices and payments in Tally or Zoho Books without retyping (PRD FIN-08). Gearlivo is never the statutory book.

## Public sources consulted

| Source | Used for |
|---|---|
| TallyPrime developer help, "XML integration" (help.tallysolutions.com/xml-integration/) | Import is an `ENVELOPE` with `TALLYREQUEST = Import Data`, report `Vouchers`, one `VOUCHER` per record (`VCHTYPE`, `ACTION`, `DATE` as YYYYMMDD, `PARTYLEDGERNAME`, `AMOUNT`). HTTP server on port 9000, or an XML file in the import folder. |
| Zoho Books help, "Import Invoices" (zoho.com/books/kb/invoices/imp-inv.html) and "Import Payments" (zoho.com/en-ng/books/kb/payments/import-export.html) | Accepts CSV, TSV, XLS; 10 MB limit; user maps columns to fields and can save the mapping; decimal format `1234567.89`; customers matched by name, unmatched names become new customers. |
| Razorpay docs, "Webhook best practices" (razorpay.com/docs/webhooks/best-practices.md) | A mature webhook design to compare with DXI-K08: at-least-once delivery, unique `x-razorpay-event-id`, 5-second timeout, exponential retries for 24 hours, then disabled. |
| EZRentOut public site (ezo.io/ezrentout/), Booqable public site (booqable.com) | Contrast only. EZRentOut lists integrations with QuickBooks, Zoho and Tally plus an API; Booqable lists API access. They sell integrations as a plain feature, not as an automation product. |
| DPDP Act 2023, PRS summary (prsindia.org/billtrack/digital-personal-data-protection-bill-2023) | Data fiduciary duties: purpose limit, erasure when the purpose ends, breach notice. This is the Bill summary, not the Act text. |
| PRD §2.4, §5.1 invariants 5 and 9; scope-and-guardrails §2; vocabulary §10 | Owned IDs, banned list, money rules |

## Findings that shaped the spec

1. **File export is enough for Tally and Zoho.** Both tools take a file in a documented shape. Zoho wants a CSV with column mapping; Tally wants a voucher XML. Nothing in either needs a live push, which agrees with DXI-OQ-02 (file first).
2. **Paise stay inside Gearlivo.** Zoho expects decimal rupees (`1234567.89`) and Tally `AMOUNT` is also decimal. The conversion from integer paise happens only when the file is written, once, with a fixed rule (DXI-K01). Dates differ too (Tally uses YYYYMMDD), so each connector owns its own formatter.
3. **Name matching is a risk.** Zoho matches customers by name and creates a new one when the name differs. Tally refers to a party by ledger name. Exports should carry one stable customer name per customer and the stable external reference per ledger row (DXI-K06) so a re-import does not split a customer. Whether Tally rejects an unknown ledger name is unverified.
4. **Competitors treat Tally, Zoho and QuickBooks as standard.** EZRentOut lists all three. That supports Tally first and Zoho second (DXI-OQ-01) and says nothing in favour of a marketplace.
5. **Webhook design should copy known good practice.** At-least-once delivery with a unique event id and retries matches DXI-K08. Add a rule that a receiver that keeps failing is paused and the owner is told, not retried forever.
6. **Personal data leaves with an export.** Exports hold customer contact data. The DPDP duties (purpose limit, erasure, breach notice) mean the audit record in DXI-K03 and the owner-only rule in DXI-K10 are the right shape.

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| Webhooks with user-chosen triggers, filters and actions | Fixed versioned event catalogue; the only choice is which event types to receive | DXI-K08 |
| API that creates tasks, messages or free-form records | Rental-domain resources only; read-only keys first | DXI-K07, DXI-K09 |
| Connector that posts journals or computes GST | File with ledger entries only, stamped as draft figures | DXI-K05 |
| Report builder inside export | Fixed export shapes; analytics stays elsewhere | Drift table |
| Marketplace of connectors | One connector at a time from evidence | §2 |

## Open points

- Exact Tally voucher fields and whether the ledger must exist first: not verified; check with an accountant sample file before promotion.
- Zoho payments import columns: the help page does not list them. Take them from the in-product sample file.
- The DPDP Rules 2025 text was not opened (MeitY returned 403); do not assert rule numbers.
- Kivotex's own export features could not be checked (no public page found).

## Proposed changes for the integrator

- **DXI-K01:** add "paise are converted to decimal rupees only at the file boundary, by one documented rule per connector" (finding 2).
- **DXI-K06:** require a stable customer display name and external reference per customer, not only per ledger row (finding 3).
- **DXI-K08:** add pause-and-notify when a receiver fails past the retry window (finding 5).
- **DXI-OQ-01:** note that a competitor lists Tally, Zoho and QuickBooks together; keep Tally first.
