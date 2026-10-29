# Branches and stock locations — outline spec

- **Kind:** Outline
- **Status:** Outline
- **Date:** 2026-10-29
- **Research:** [notes](../../research/branches-and-stock-locations.md)
- **PRD IDs owned:** FND-08 (P2), AST-11 (P2)
- **Reserved prefix:** `BRS-` (requirements, when promoted) · key rules `BRS-K01…BRS-K09`
- **Non-overlap verdict:** CLEAR

An outline records intent, rules and risks so nothing is forgotten. It is **not** buildable: promote it to a full spec ([_template.md](../_template.md)) first.

## 1. Job to be done

- **Owner of a multi-city operator** (for example Hyderabad and Bengaluru): "Each branch sees and moves only its own stock, and I can see all of it."
- **Warehouse staff:** "Move 20 laptops from the main store to the branch and know exactly what arrived."
- **Evidence that would show the need:**
  - Orgs on the Growth plan ask for a second location, or run two workspaces as a workaround.
  - Advanced or custom plan requests (PRD §7.1) mention branches.
  - Transfers tracked in spreadsheets outside Gearlivo.
- The prototype `branches` screen illustrates the intended shape.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Branch as a first-class grouping of staff, stock locations and rentals within one org (FND-08) | Separate legal entities with separate billing or tax IDs → parked; each would be its own org |
| Per-branch role scoping: a user's role applies to a set of branches | New role types or custom permission composition → `policies-templates-and-custom-roles` (CFG-02) |
| Stock locations inside a branch: warehouse, shelf, bin (AST-11) | Parts and consumables inventory → `parts-and-purchasing` |
| Stock transfer between locations or branches, with send and receive evidence (AST-11) | Courier legs and delivery partners → `courier-and-bulk-handover` |
| Cross-branch availability and reservation, with preserved history | Cross-branch pricing or per-branch rate cards → parked |

## 3. Key rules and invariants

| ID | Rule |
|---|---|
| BRS-K01 | A transfer is two custody events: send (custodian `stock_location` or `staff` to in-transit) and receive (to the destination `stock_location`). Both carry actor, asset, time and evidence, and are never edited, only corrected by new events (PRD §5.1 invariant 3). |
| BRS-K02 | While in transit an asset is `out` with a staff or courier custodian. It is not `available` for any window until the receive event, so it cannot be double booked. |
| BRS-K03 | The reservation exclusion constraint stays global to the org, not per branch ([ADR-0001](../../architecture/adr/0001-reservation-concurrency.md)). Branch is a filter on availability, never a second source of truth. |
| BRS-K04 | Branch scoping is enforced by row-level security, not only by the UI. A user without a branch sees no rows of that branch; org-level owners see all ([ADR-0006](../../architecture/adr/0006-identity-authorization-tenancy.md)). |
| BRS-K05 | Send and receive are separate commands with `command_id` idempotency; a duplicate scan or retry produces one movement. Receiving fewer items than sent creates a typed discrepancy, not a silent adjustment. |
| BRS-K06 | A transfer may proceed offline for scan and evidence (offline-capable), but confirming availability at the destination is a server check. |
| BRS-K07 | History across branches is preserved: moving an asset never rewrites the previous location or branch on old events. |
| BRS-K08 | Retiring or merging a branch is blocked while it holds assets, open rentals or transfers in transit. |
| BRS-K09 | Money stays org-level: a ledger entry carries the branch of the rental as an attribute for filtering, but balances, deposits and numbering are not split per branch in the first release. |

## 4. Dependencies

- **Specs (P0 prerequisites):** [asset-catalog](../asset-catalog/spec.md) (stock location, asset state), [rental-golden-path](../rental-golden-path/spec.md) (custody, movement, evidence), [workspace-and-team](../workspace-and-team/spec.md) (roles, memberships), [commands-and-sync](../commands-and-sync/spec.md) (offline scan, idempotency), [evidence-video-ai](../evidence-video-ai/spec.md) (send/receive evidence).
- **ADRs:** [ADR-0001](../../architecture/adr/0001-reservation-concurrency.md), [ADR-0004](../../architecture/adr/0004-sync-powersync-and-write-paths.md) (sync scope per branch), [ADR-0006](../../architecture/adr/0006-identity-authorization-tenancy.md).
- **External:** none. Sync rules must be tested for per-branch scoping before promotion.

## 5. Non-overlap

| Drift risk | Reshape, or why it's parked |
|---|---|
| Transfers turn into generic assignable work items | A transfer is a typed movement of serialized assets between two locations with send and receive events, not a task. Reuse the typed Smart Actions model if an action wrapper is needed |
| Branch managers get a branch-wide message channel | No channels or messages. Handover facts live on the transfer record |
| Bin inventory becomes a general warehouse management system | Only serialized assets and accessory kits already in the catalog; no pick lists, waves or putaway rules |

## 6. UI sketch

- `BRS-S01` Branches list and detail (web, Settings > Branches, owner): name, address, staff, locations. Lives under the Settings item of the [app shell](../app-shell/spec.md).
- `BRS-S02` Stock locations tree (branch > warehouse > bin) with asset counts.
- `BRS-S03` Transfer detail (web) with send, in transit, received states.
- `BRS-S04` Send and receive transfer (mobile, scan-driven) using `ScanSheet`, `AccessoryChecklist`, `EvidenceCapture`.
- A branch switcher or filter in the sidebar top bar, next to the org switcher.
- Composites: `RecordHeader`, `DetailLayout`, `DataTable`, `RecordList`, `StateBadge`, `DiscrepancyList`, `ConfirmDangerous`, `EmptyState`.

## 7. Languages (H-24)

- All screens and location names in the UI locale; branch and bin names are free text stored as typed, in any script.
- Printed transfer slips and labels use Latin digits for IDs and quantities, with the labels in the user's locale (guardrails §5 rules 2 and 6).
- Notices about transfers, if added later, use approved per-locale templates through `notifications`.

## 8. Open questions

| ID | Question | Proposed default |
|---|---|---|
| BRS-OQ-01 | Are branches inside one org or separate orgs linked by a parent? | Inside one org; separate legal entities use separate orgs (multi-org users exist, H-22). Tax registration per branch is a separate question: see BRS-OQ-06 |
| BRS-OQ-02 | Does a rental belong to one branch? | Yes: the dispatching branch; lines may be fulfilled from other branches via transfer |
| BRS-OQ-03 | Can staff belong to several branches? | Yes, many-to-many with one role per membership |
| BRS-OQ-04 | Is bin-level tracking required or optional? | Optional: branch plus location is enough for most orgs |
| BRS-OQ-05 | Who confirms a transfer received short? | Receiver records the discrepancy; owner or operations resolves |
| BRS-OQ-06 | If an org holds a GSTIN per branch, does moving rental units between two of them need an invoice or challan? | Verify with the chartered accountant ([PTI-OQ-05](../payments-and-tax-invoices/spec.md#8-open-questions)) before promotion. It is not a Gearlivo rule and does not change the custody model |

## 9. Promotion criteria

- At least 3 paying orgs operate from 2 or more physical locations and request branch separation, or the Advanced plan is sold.
- P0 asset custody and sync scoping are proven in production with no reconciliation corrections caused by locations.
- A sync-scope spike for per-branch data passes.
