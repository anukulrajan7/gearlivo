# Research: home & reports

- **Spec:** [home-and-reports](../specs/home-and-reports/spec.md)
- **Date:** 2026-10-28
- **Non-overlap verdict:** **CLEAR**, with guards. Home is a read-only, derived view over asset, rental, action, vendor and notice records. It stores no work items, offers no assign, snooze, dismiss or read state, and has no bell, inbox or feed. The export is one fixed dataset. Built from public sources and rental-domain needs; no employer material used or read.

## Job to be done

A rental owner, a warehouse lead and a technician each open the same app and need different answers at a glance: fleet state and what needs a decision (owner), today's physical work (warehouse), assigned repairs and inspections (technician). At month end the owner needs a spreadsheet of rentals for one customer or one laptop. PRD §4.12 RPT-01..03 define the minimum; §8.1 return timeliness and weekly activity are the measures Home must not distort.

## Public sources relied on

These are public documents. Facts were taken from the sources as generally published; verify links and numbers at review.

| Source | Used for |
|---|---|
| Stephen Few, *Information Dashboard Design* (public summaries) | A dashboard answers a few questions at a glance; no decoration. Supports five fixed tiles and no widget builder |
| WAI-ARIA Authoring Practices (link, list, live region patterns); WCAG 2.1 AA | Tile as one link with a spoken "{label}: {count}", polite live region for stale status, 200% text, state not by colour alone |
| Unicode CLDR numbering systems; MDN `Intl.NumberFormat` (`en-IN`, `latn`) | Latin digits in all 7 locales, Indian grouping for money (ADR-0016) |
| RFC 4180 (CSV) and the byte-order-mark convention used by Excel | Quoting rules; BOM so Hindi, Tamil and Bengali names open correctly in Excel |
| OWASP "CSV Injection" | Neutralizing cells that begin with `=`, `+`, `-`, `@`, tab or CR (HOM-039) |
| Microsoft Excel specifications and limits (1,048,576 rows per sheet) | A 200,000-row cap keeps a file inside one sheet with headroom |
| PostgreSQL docs: transaction isolation (`REPEATABLE READ` snapshots) and keyset pagination | Consistent export under concurrent writes, bounded memory (HOM-038) |
| pg-boss documentation (idempotent jobs, retries) and ADR-0010 | Export as an idempotent background job, resumable after a crash |
| Cloudflare R2 / S3 presigned URL documentation and ADR-0009 | Short-lived download URLs under an org key prefix (HOM-040) |
| Public rental-management product pages (general category knowledge) | The expected counts: available, out, overdue, in repair. No design or text copied |
| PRD §4.12, §3.4, §5.1 #8, §8.1; guardrails §2 | Owned IDs, UX rules, timezone invariant, non-overlap rules |

## Findings that shaped the spec

1. **Each unit in exactly one bucket.** A dashboard that counts "reserved" as a state double-counts: a unit can be available and reserved. The spec shows three stored buckets plus a "not in fleet" line that sum to the total, and labels Reserved and Overdue as derived subsets (H-6). One shared predicate feeds both tile and asset list, so tile equals drill-down by construction (HOM-006).
2. **Rows are derived, not stored.** The line between an exceptions list and an inbox is whether a person can change the row. Computing every row from current state and giving it no state of its own is the cleanest guard. Dedupe rules (HOM-014) stop one problem showing as two rows.
3. **No totals, no badges.** A "12 need you" number is an unread count in disguise. The spec drops it and keeps the sync count on More as the only badge. Rental-messaging's one allowed aggregate (MSG-006) shows as a rental row with no number and no text.
4. **Home never mutates.** Every row navigates to the owning spec's screen. This keeps permission, approval and separation-of-duties logic in one place per command.
5. **Time is org time.** Staff travel and devices have odd timezones. Overdue flips at org midnight, not device midnight, and a timezone change re-evaluates without editing stored dates (§5.1 #8).
6. **Partial scope must be said out loud.** A technician's device holds a fraction of org data; showing "3" without saying "your work" reads as "the company has 3". HOM-025 puts the scope in words next to the numbers.
7. **Export is a job, and money is allowlisted by the server.** A 100k-row file should not tie up a request or memory. Money columns default off, the server rejects (not drops) columns outside the role's scope, rental-level amounts sit on the first line only so sums do not double-count, and download re-checks permission because a file built for an owner must not outlive their access.
8. **Spreadsheet safety.** CSV injection and Excel encoding are the two ways an innocent export hurts the user. Both are specified and tested.

## Non-overlap verdict

**CLEAR.** Against scope-and-guardrails §2.3: no stored object without an asset or rental; no free-form messaging (rows are templated, the messaging row carries no text); a dashboard with an exceptions list could resemble a helpdesk, but without assignment, status, priority, snooze, dismissal, comments or counts it has none of a helpdesk's controls. Drift guards are listed in the spec's §2.1 and tested (HMT-009, HMT-014, HMT-019, HMT-020).

## Open points carried into the spec

Vendor-held unit bucket (HOM-OQ-01, tied to VEN-OQ-02), the exact "next 7 days" window (HOM-OQ-02), export limits and encoding (HOM-OQ-03, HOM-OQ-04), and whether warehouse may inspect (HOM-OQ-05).
