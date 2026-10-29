# Research: branches and stock locations

- **Spec:** [branches-and-stock-locations](../specs/branches-and-stock-locations/spec.md)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **CLEAR.** A transfer is a typed movement of serialized assets with send and receive events. It is not a work item, a channel or a message. The one place to watch is a "transfer request" wrapper, which must stay a typed Smart Action. No employer material was read or used.

## Job to be done

An owner with two or more cities wants each branch to see and move its own stock while the owner sees everything. Warehouse staff want to send 20 laptops and know exactly what arrived (PRD FND-08, AST-11).

## Public sources consulted

| Source | Used for |
|---|---|
| EZRentOut public site (ezo.io/ezrentout/) | Contrast only. Lists multiple locations and multi-store management as a feature of a rental ERP. Shows that multi-location is a normal expectation. |
| Rentman public positioning, as recorded in PRD §2.4 | Contrast only. Lists equipment movements next to QR tracking. A movement is a record on the asset. |
| CBIC GST pages (CGST Act s.25, Rules 46 and 55, circular 38/2018) | **Could not be opened** (certificate error, or the PDF had no readable text). Only search snippets were seen, so nothing from them is used as a finding. See open points. |
| PRD §5.1 invariants 1, 3, 10; ADR-0001, ADR-0006; vocabulary | Global reservation constraint, immutable custody events, tenant scoping |

## Findings that shaped the spec

1. **Multi-location is a normal rental-ERP feature, not a differentiator.** The value is the evidence on each transfer, not the existence of branches (BRS-K01).
2. **One availability truth.** A branch filter on a global constraint avoids the two-pools problem that multi-store tools can create (BRS-K03).
3. **In transit is its own state of risk.** Treating transit as `out` with a staff or courier custodian keeps the unit unbookable and keeps the answer to "who has it" always filled (BRS-K02, H-26 style custody).
4. **Short receipt must be a discrepancy.** A receiver counting fewer than sent is a typed discrepancy, not an edit (BRS-K05).
5. **Legal entity is not branch.** The outline already sends separate legal entities to separate orgs (BRS-OQ-01). That line is also the right place to handle tax registration, see below.

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| Transfer as an assignable work item with comments | Typed movement with send and receive events | BRS-K01 |
| Branch message channel | None; facts live on the transfer | Drift table |
| General warehouse system (pick lists, putaway) | Serialized assets and kits only | Drift table |
| Branch-level money and numbering | Money stays org-level; branch is an attribute | §3 |

## Open points

- GST: in India a business with places of business in several states normally registers in each state, and goods moved between those registrations may need an invoice or challan. This was seen only in search snippets of CBIC pages, so it is **unverified**. Ask the chartered accountant (PTI-OQ-05) whether moving rental laptops between two GSTINs of one company needs a document. It does not change the custody model.
- No public source found on branch-level role scoping from a rental competitor beyond feature lists.

## Proposed changes for the integrator

- **BRS-OQ-01:** add "an org may hold one GSTIN per branch; whether an inter-state transfer needs a tax document is an open accountant question, not a Gearlivo rule" and link PTI-OQ-05.
- **BRS-K05:** none; consistent with findings.
