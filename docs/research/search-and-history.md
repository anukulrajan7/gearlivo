# Research note: search and history

- **Date:** 2026-10-28
- **Spec:** [search-and-history](../specs/search-and-history/spec.md)
- **Non-overlap verdict:** **CLEAR**. Search returns records only, never events or messages. History is a read-only, typed, append-only event log with no input box, no comments, no follow, no mentions and no feed. The one cross-record list is the owner's audit log of administration events, which holds only typed system events and cannot be assigned or discussed. See spec §2.1.

## Public sources used

| Source | What we took from it |
|---|---|
| SQLite FTS5 documentation (sqlite.org/fts5.html): tokenizers `unicode61` and `trigram`, `prefix=` indexes, `bm25()`, query syntax and quoting | `unicode61` treats letters and combining marks as token characters and splits on spaces and punctuation, so it can index Indic words; `remove_diacritics` targets Latin diacritics and must be tested so it does not damage Indic vowel signs (SRH-OQ-02). `trigram` gives substring matching from 3 characters, which fits serials. `prefix='1 2 3'` makes type-ahead cheap. `bm25()` is the tie-break rank. FTS5 query syntax treats `"`, `*`, `:`, `-` and `AND/OR/NOT/NEAR` as operators, so every user token is quoted into the `MATCH` string (SRH-015). |
| PowerSync docs: client-side SQLite, local-only tables and views over synced data | The synced tables are views over internal tables, so FTS5 needs its own local-only tables fed by an index maintainer that watches changes. Local-only tables are never uploaded (matches CMD-002). Sync rules decide what reaches the device, so the index cannot contain more than the role may read (SRH-001..003). |
| Unicode Standard Annex 15, Unicode Normalization Forms (NFC, NFKC) | Text and names are compared in NFC so a name typed on different keyboards compares equal. Identifiers use NFKC plus stripping of separators, because they are codes and compatibility forms (full-width letters, Indic digits) should collapse (SRH-007, SRH-009). The stored value is never rewritten. |
| Unicode Standard ch. 12 (South Asian scripts) and the Unicode ZWJ/ZWNJ notes | Conjuncts depend on virama, and ZWJ/ZWNJ control their display. Users type them inconsistently, so they are ignored for matching but kept in storage (SRH-009, SRT-011). |
| Unicode Annex 44 / `Nd` decimal digit property | Devanagari, Bengali, Telugu, Tamil and Kannada digits are `Nd` and map to 0–9, so a serial typed with Indic digits matches (SRT-009). |
| ISO 15919 (Romanisation of Indic scripts) and the ITRANS / Harvard-Kyoto conventions | The reference for mapping native letters to Latin. Real users type loosely (long vowels, aspirates, "w" for "v"), so the roman key (spec Appendix B) is a phonetic fold, not an exact transliteration. Matching on the folded key, with same-script matches ranked first, handles "Venkatesh" versus "వెంకటేష్". |
| W3C WAI-ARIA Authoring Practices: combobox with listbox popup, `aria-activedescendant`; WCAG 2.1 SC 4.1.3 status messages | The palette follows the combobox pattern: focus stays in the input, arrows move the active option. The result count goes to a polite live region, debounced (SRH-045). |
| NIST SP 800-92 (log management) and general append-only audit practice; PostgreSQL docs on privileges and triggers | Audit rows are insert-only: revoke `UPDATE`/`DELETE`, and add a trigger so that even a privileged role cannot rewrite history. Ordering uses a server-assigned sequence, not client time (SRH-025, SRH-027). Aligns with architecture §5.1 (custody and ledger are insert-only). |
| RFC 4180 (CSV) and common spreadsheet practice | A UTF-8 byte-order mark makes Excel show Telugu and Devanagari correctly; used for the CSV export (SRH-041). |

## Findings that shaped the spec

- Search on the local SQLite makes role scoping automatic and keeps search working in a basement. The cost is that records outside the sync window are not found, which is why a server fallback is an open question with a proposed "not in P0" default (SRH-OQ-01).
- "Exists but hidden" messages leak data. The spec requires that a record outside the role's scope looks exactly like one that does not exist, and that the same holds for `history.fetchOlder` (404 with an identical body).
- Masking in the UI is not security. The history projection is computed on the server by one function used by sync, paging and export, with a parity test (SRH-032, SRT-034).
- Storing translated sentences in an event table makes history unreadable in another language and unsafe after erasure. Events hold a kind and typed parameters; the device renders them in the viewer's locale and looks names up at read time (SRH-028, SRH-029).
- A person's phone number or name inside an event would survive an erasure request. Events reference ids only.
- A "History" result group in search, as in the prototype, would turn search into an activity feed; the default is records only (SRH-OQ-05).
- Fuzzy matching is expensive in FTS5; roman-key folding plus prefix and trigram covers most real misspellings, so one-edit fuzziness is deferred (SRH-OQ-09).
- The risk with the biggest unknown is whether the production SQLite builds (op-sqlite with SQLCipher, wa-sqlite) include `trigram` and handle Indic marks as expected; a spike gates Approved (SRH-OQ-02).

No employer material was read or used.
