# Research: onboarding & import

- **Spec:** [onboarding-and-import](../specs/onboarding-and-import/spec.md)
- **Date:** 2026-10-28
- **Non-overlap verdict:** **CLEAR.** Account setup and data migration only. The checklist is a fixed, code-defined list of seven rental steps that tick from data; it is not a to-do or checklist builder. Import rows carry issue codes and decisions, not comments or assignments. No email intake and no messaging. Built from public sources and rental-domain needs; no employer material used.

## Job to be done

A small laptop-rental owner has fleet and customer data in spreadsheets, and some laptops already out with customers. They want to start renting in Gearlivo within days, without an implementation partner (PRD §2.5, §7.2). Migration is the main onboarding risk (PRD §7.3 "Onboarding complexity", rated High; mitigation "CSV migration, demo data, workflow checklists and reversible import").

## Public sources consulted

| Source | Used for |
|---|---|
| IETF RFC 4180, *Common Format and MIME Type for CSV Files*, <https://www.rfc-editor.org/rfc/rfc4180> | Quoting, doubled quotes, line breaks inside quoted fields, CRLF. The parser rules in ONB-014. The RFC says the format is loosely followed in practice, which is why we also accept LF, CR and ragged rows (as row errors). |
| Unicode Standard Annex #15 (normalization forms) and the Unicode FAQ on byte-order marks, <https://unicode.org/reports/tr15/>, <https://unicode.org/faq/utf_bom.html> | NFC for stored names, NFKC for the serial key already used by asset-catalog (CAT-009); BOM handling for UTF-8 and UTF-16 (ONB-014, ONB-015). |
| WHATWG Encoding Standard, <https://encoding.spec.whatwg.org/> | The `windows-1252` fallback and its undefined bytes (0x81, 0x8D, 0x8F, 0x90, 0x9D), used for the "not UTF-8" path. |
| Microsoft Support pages on saving Excel files as CSV (UTF-8, comma delimited, Unicode text) and on the regional list separator | Why real files arrive as UTF-8 with BOM, UTF-16 tab-separated, Windows-1252, or semicolon-delimited with decimal commas (ONB-014, ONB-017). The list separator depends on the Windows regional setting. |
| OWASP, *CSV Injection*, <https://owasp.org/www-community/attacks/CSV_Injection> | Prefixing cells that start with `=`, `+`, `-`, `@` in downloaded reports (ONB-018). |
| Unicode CLDR, `en-IN` number patterns and Indic digit sets | Indian grouping `1,50,000` and Devanagari, Bengali digits accepted in cells (ONB-016, ONB-017). |
| PostgreSQL documentation: transactions, advisory locks, partial unique indexes, row-level security | One-transaction all-or-nothing commit, one commit per organization at a time, uniqueness among non-retired units as the final guard, tenant isolation (ONB-029, ONB-032, ONB-042). |
| WCAG 2.1 SC 1.4.1, 4.1.3 and WAI-ARIA Authoring Practices (radio group, dialog, progressbar) | Decisions announced with the serial, progress announced politely, state by icon plus text. |
| PRD §2.4 competitor pages: Kivotex <https://kivotex.com/pricing>, Booqable <https://booqable.com/pricing/>, EZRentOut <https://ezo.io/ezrentout/features/>, Rentman <https://rentman.io/pricing> | Public positioning only (bulk import, sample data, guided setup are common in this category). Used as a contrast, not as a source of design. We did not copy any screen, flow wording or workflow. |
| PRD §2.5, §4.1 (FND-03, FND-04), §7.2, §7.3, §8.1 and [scope-and-guardrails](../product/scope-and-guardrails.md) | Owned IDs, activation metric, lead magnet, employer non-overlap rules. |

Note: competitor onboarding pages were taken from what the PRD already records (research checked 22 October 2026); none was re-fetched or copied for this note. Re-check them before launch marketing.

## Findings that shaped the spec

1. **Errors before commit, all at once.** A first-failure-only import makes a 400-row file take ten attempts. The preflight lists every issue and a dry-run report previews the result (ONB-022, ONB-027).
2. **Duplicates are decisions, never merges.** Merging two rows silently can hide a real mistake (two laptops with a mistyped shared serial). The user chooses skip, keep first or reject the file, per group. Existing units are never changed by an import, which keeps import create-only and revert simple (ONB-023, ONB-024).
3. **Indian files are not "standard CSV".** Real exports come from Excel with BOMs, UTF-16 "Unicode text", Windows-1252, semicolons and decimal commas, dates in `DD/MM/YY`, and amounts like `Rs. 45,000/-` or `1,50,000`. Month-first dates are never guessed, because `12/11/2025` is read wrong silently otherwise (ONB-014, ONB-016, ONB-017).
4. **All scripts in, Latin digits out.** Customer names in Devanagari, Tamil or Bengali must survive import (H-24). The UI shows serials and amounts in Latin digits, as the rest of the product does.
5. **Units already out are the hard part.** Putting them in as "available" would let the owner rent a laptop that is on a customer's desk. The opening handover creates the rental, line and custody with method `opening_balance` (H-15), with no scan, signature or notice. The scan is optional later.
6. **All-or-nothing beats partial.** A half-imported file is the worst outcome for a non-technical owner. One transaction up to 10,000 rows is simpler to reason about, makes revert one unit of work, and fits the "retries never double-commit" invariant through an idempotent `import_id` (ONB-028, ONB-029). Chunking stays an open question (ONB-OQ-02).
7. **Revert is a safety net with a clear limit.** It is allowed only while nothing downstream used the imported rows; otherwise it would rewrite custody history, which must stay append-only (PRD §5.1 #3). Records are voided with compensating events, not deleted (ONB-038..040).
8. **Demo data in a separate org (H-14).** A flag on rows inside the real org would leak into reports, search and exports. A separate org with forced row-level security cannot mix. It sends nothing outward, allows no invites, and is excluded from activation and plan limits (ONB-007..012).
9. **Money stays out of P0 import.** Importing deposits and balances needs reconciliation rules and ledger reversals. A solo founder cannot support that (PRD §7.3). The default is an opening handover with no ledger entry; the owner records the deposit afterwards (ONB-OQ-01).
10. **Fixed checklist derived from data.** It cannot be ticked by hand, so it cannot drift from the truth, and it cannot grow into a task tool. Activation (PRD §8.1) is assets plus a real first handover, excluding demo and opening balances (ONB-004).

## Non-overlap verdict

**CLEAR.** The three questions from scope-and-guardrails §2.3 answer "no": every import row becomes a typed rental record or a report line; there is no messaging; and the checklist is rental-specific and non-editable. The drift risks (custom steps, row comments, email import, a shared demo sandbox) are closed in spec §2.1.
