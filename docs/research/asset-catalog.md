# Research: asset catalog

- **Spec:** [asset-catalog](../specs/asset-catalog/spec.md)
- **Date:** 2026-10-27
- **Non-overlap verdict:** **CLEAR.** Serialized rental units with stored states, custody display, QR labels and a condition grade. No tickets, no comments, no notes thread, no messaging. Built from public sources and rental-domain needs; no employer material used.

## Job to be done

A B2B IT-rental owner needs every laptop, monitor and charger to be one record that cannot be duplicated, and a label that finds it in seconds. Today it is a spreadsheet, a handwritten sticker and photos in chat. The same serial appears twice with different spacing.

## Public sources consulted

| Source | Used for |
|---|---|
| ISO/IEC 18004 (QR Code symbology), as summarised on the public Denso Wave QR code pages | Error-correction levels, quiet zone (4 modules), module size. The spec picks level Q and a 0.5 mm minimum module (CAT-026, CAT-027) |
| GS1 public pages on QR codes and GS1 Digital Link | Why labels for trade items use GS1 identifiers, and why this internal asset label does not: it is not a trade item and the payload must stay opaque (H-12) |
| ISO/IEC 15417 (Code 128), public overviews | Option of a linear barcode of the business ID for laser scanners; deferred (CAT-OQ-11) |
| Barcode and asset-label printing guides from label-stock makers | Sheet formats (A4 3 × 8), partly used sheets and a start-position control, thermal 50 × 25 mm labels (CAT-027) |
| Crockford Base32 (Douglas Crockford's public specification) | Human-friendly alphabet without I, L, O, U for `public_code` (CAT-010) |
| Unicode Standard Annex 15 (normalization forms) | NFKC before uppercase and strip, so full-width digits and unusual dashes in a serial do not defeat uniqueness (CAT-009) |
| OWASP Cheat Sheets: Insecure Direct Object Reference Prevention, Authorization | Unguessable public identifiers, and the same not-found answer whether a record is absent or not allowed (CAT-029, CAT-040) |
| WCAG 2.1 and WAI-ARIA Authoring Practices (listbox, dialog, data grid) | Scan alternatives, keyboard path, live announcements (§6.6) |
| PRD §2.4 and §10.1 public competitor sources: Kivotex, Booqable, EZRentOut, Rentman, SPURGE Rentals | Market signal that serialized units, QR tracking, inspections and equipment movements are table stakes. No pricing or capability claim is repeated here beyond what the PRD already records |
| PRD §3.4, §4.2 (AST-01..12), §5.1, §5.2; scope-and-guardrails §1 and §2 | Owned IDs, detail-page rule, manual fallback rule, "tracking is status and custody, never GPS" |

## Findings that shaped the spec

1. **Opaque QR payload.** A QR with the serial or business ID leaks fleet size and identity to anyone who photographs a laptop. An opaque 50-bit random code resolved only inside the signed-in org costs nothing and satisfies H-12.
2. **Serial uniqueness needs normalization, not just a unique index.** Case, spaces, dashes and full-width characters are the real duplicates. The rule is per organization, and excludes retired units so that a mistaken record can be retired and recreated.
3. **Print practice drives the layout.** Partly used sheets are common, so the start position is part of the request. A quiet zone and a minimum module size matter more than QR version.
4. **Stored versus derived states.** Competitor products show "reserved" and "overdue" as states; here they are labels computed from reservations and rentals (H-6), so they can never disagree with those records.
5. **Model edits must not rewrite history.** A unit keeps its own spec snapshot; a model change affects only new units and later handovers (CAT-005).
6. **Cost is sensitive data.** Purchase cost lives in a separate table that syncs only to owners, so it is never on a warehouse phone (CAT-037).
7. **Lost is not a custody change.** Marking a unit lost keeps the last known custodian. Found returns it to where it logically was (`out` or `inspection`). Only movements change custody (PRD §5.1 #3).

## Non-overlap verdict: CLEAR

| Check | Result |
|---|---|
| Object that can exist without an asset or rental | Only models, which are catalog definitions. They cannot be assigned or discussed |
| Free-form messages | None. Typed fields only: lost note, retire reason (list), spec values |
| Looks at home in a generic tool | No. Serial, state, custody, label and grade are rental-inventory concepts |
| Banned features (tickets, boards, email intake, chat) | None present |
| Tracking | Status and custody only. No coordinates, no device agent (CAT-043) |
