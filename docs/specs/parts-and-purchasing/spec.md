# Parts inventory, warranty repair and purchasing — outline spec

- **Kind:** Outline
- **Status:** Outline
- **Date:** 2026-10-29
- **Amended:** Wave 7 integration 2026-10-29: PPU-OQ-07 note on the solo-owner approval default (WSP-053..055).
- **Research:** [notes](../../research/parts-and-purchasing.md)
- **PRD IDs owned:** SRV-08 (P2), VND-08 (P2), per [COVERAGE.md](../COVERAGE.md)
- **Reserved prefix:** `PPU-` (requirements, when promoted) · key rules `PPU-K`
- **Non-overlap verdict:** **CLEAR with limits.** Parts, warranty claims and purchase orders exist only to serve rental repair and fleet purchase. This is not a procurement suite, an ERP or accounting. Limits are in §5.

An outline records intent, rules and risks so nothing is forgotten. It is **not** buildable: promote it to a full spec ([_template.md](../_template.md)) first.

## 1. Job to be done

A rental business with a workshop (or a trusted repair vendor) wants to know which batteries, chargers and SSDs are in stock, which were used on which repair, which repairs are covered by the manufacturer's warranty, and what it agreed to pay each vendor.

**Evidence that would show the need:**
- repair actions that wait in `blocked` with `awaiting_parts` for more than 3 days (P0 data);
- repair costs entered as one lump sum where the parts cost is typed in notes;
- warranty-eligible faults repaired and paid for by the business (warranty end date, AST-07, later than the fault date);
- the same vendor quoting different prices for the same job across months.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| **Parts catalog and stock (SRV-08):** parts by SKU (not serialized), quantity on hand per stock location, append-only stock movements, consumption against a REPAIR action, reorder level | Rentable asset stock and bins → [branches-and-stock-locations](../branches-and-stock-locations/spec.md) (AST-11). Parts are never rentable. |
| **Warranty claim (SRV-08):** a REPAIR action marked as warranty with claim number, service centre, dates and outcome, linked to the asset's warranty metadata | Direct OEM or service-centre APIs → only if a partner offers one; P2 default is manual claim reference |
| **Purchase orders (VND-08):** draft, approve, send, receive (in whole or in parts), short-close a line with a reason, close, cancel. A PO is for parts, a fleet purchase or a vendor service | A general purchase-request or approval workflow for anything else → banned (generic task) |
| **Negotiated rates (VND-08):** per vendor, per service or part, effective dates, used as the suggested cost on an assignment | Automatic invoice approval, 3-way match engine → not built |
| **Vendor payable reference (VND-08):** each PO and received amount carries references so it reconciles with the external accounting record, and exports go through [data-export-and-integrations](../data-export-and-integrations/spec.md) | Making payments, bank integrations, tax filing → not built; accounting tools remain the books |
| Receiving purchased laptops into the fleet | Batch asset creation and label sheets → [asset-lifecycle-advanced](../asset-lifecycle-advanced/spec.md) (AST-09) |

## 3. Key rules and invariants

| ID | Rule |
|---|---|
| PPU-K01 | **Parts are not rentable assets.** Availability for rent (PRD §5.1 #2) is never computed from parts. Parts quantity is a count by SKU and location, derived from movements. |
| PPU-K02 | **Stock is append-only.** Quantity on hand is the sum of movements (`received`, `consumed`, `returned_to_stock`, `adjusted` with reason, `written_off`). A correction is a new movement, not an edit (PRD §5.1 #9). |
| PPU-K03 | **Service record and stock movement stay consistent** (PRD SRV-08). Consuming a part is recorded once and writes both the repair cost line (SRV-04) and the stock movement in one transaction. It is idempotent per (action, part line) (PRD §5.1 #7). |
| PPU-K04 | Stock cannot go below zero by consumption. An attempt is rejected with a reason, or the action is set `blocked` with `awaiting_parts`. An `adjusted` movement needs a reason and the `parts.adjust` permission. |
| PPU-K05 | A **warranty claim** never decides coverage by itself. Eligibility is shown from the warranty end date (AST-07) and a human marks the claim. A warranty repair can still change asset state only through the normal REPAIR action and its verification (PRD §5.1 #4). |
| PPU-K06 | A **purchase order** is a record with a fixed state machine, owned by a vendor, with line items and amounts. It must be linked to a vendor, and every line to a part, a service or a fleet purchase. A PO without a vendor and a purpose cannot be created. |
| PPU-K07 | **Approval and execution are separate.** A PO above the org's threshold needs a second authorised person (owner by default) before it can be `sent`. The creator cannot approve their own PO. Sending a PO commits nothing in rental state or money until goods or work are received (PRD §5.1 #5). |
| PPU-K08 | **Receiving is per line and per quantity.** A partial receipt does not close the PO. A PO line can be **short-closed**: the remaining quantity is closed with a required reason (vendor short-supply, cancelled, wrong item), and the unreceived quantity stays visible in history. A receipt of laptops creates assets only through the asset spec (serials captured at receipt), never by editing quantity. |
| PPU-K09 | **Negotiated rates suggest, they do not bind.** They prefill the cost on a vendor assignment. The actual cost recorded at completion (VND-04) is what is stored. A difference is highlighted, not overwritten. |
| PPU-K10 | **Money is append-only and reconcilable.** Amounts are integer paise. A PO amount change after `sent` is a new revision with a reason, not an edit in place. Each PO and each receipt carries an external reference field so totals can be matched to the accounting record (VND-08 acceptance). |
| PPU-K11 | A vendor sees a PO only through a one-time capability link bound to that PO, with an expiry and revocation (PRD §5.1 #10). The vendor can acknowledge or decline, and cannot see other POs or rates. No messaging. |
| PPU-K12 | Vendor payable is a **view** (what is owed and what is received) with exports. Gearlivo does not hold funds or record bank detail. A PO can carry optional "agreed payment terms (days)", and the view shows the due date and days outstanding. Gearlivo shows dates only and builds no tax logic. |

## 4. Dependencies

- **Specs (P0 prerequisites):** [vendors](../vendors/spec.md) (directory, assignment, promised date, cost, verification), [service-and-replacement](../service-and-replacement/spec.md) (REPAIR flow, parts and labour costs, SRV-04), [smart-actions](../smart-actions/spec.md) (`blocked` with `awaiting_parts`, approval), [asset-catalog](../asset-catalog/spec.md) (warranty metadata, purchase metadata), [rental-finance](../rental-finance/spec.md) (money formatting, append-only rules), [secure-links](../secure-links/spec.md) (vendor PO link), [workspace-and-team](../workspace-and-team/spec.md) (permissions), [commands-and-sync](../commands-and-sync/spec.md) (idempotent writes).
- **Related outlines:** [branches-and-stock-locations](../branches-and-stock-locations/spec.md) (locations), [asset-lifecycle-advanced](../asset-lifecycle-advanced/spec.md) (batch asset creation, warranty reminders), [data-export-and-integrations](../data-export-and-integrations/spec.md) (accounting export), [insights-and-analytics](../insights-and-analytics/spec.md) (repair cost and cohort cost use this data).
- **ADRs:** [0004 sync and write paths](../../architecture/adr/0004-sync-powersync-and-write-paths.md), [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md), [0009 object storage](../../architecture/adr/0009-object-storage-r2.md) (PO PDFs, warranty documents).
- **External:** manufacturer or service-centre warranty processes (manual in P2), accounting tools (Tally, Zoho) for payable reconciliation, GST treatment of purchases (legal review, with [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md)).

## 5. Non-overlap

| Drift risk | Reshape, or why it's parked |
|---|---|
| Purchase orders become a **generic procurement or request workflow** | Every PO needs a vendor and a rental-domain purpose: parts for repair, a fleet purchase or a vendor service (PPU-K06). No "request anything" form, no internal purchase requests between staff. |
| Parts inventory becomes a **general inventory or warehouse system** | Parts are non-rentable SKUs used by REPAIR actions only. Rentable stock stays in the asset model. No bins or transfers for parts in the first release. |
| Warranty claims become a **ticket queue with the manufacturer** | A claim is an attribute and a few dates on one REPAIR action. No claim inbox, no conversation. Status moves with the action. |
| Vendor payable becomes **accounting or payments** | A reconcilable view plus export. No ledger of the business, no payment execution (PPU-K12). |
| PO sending becomes **email correspondence** | The system sends a one-time link and an outbound notice. Replies are not read ([guardrails §2](../../product/scope-and-guardrails.md#2-employer-non-overlap-hard-rule)). |
| Negotiated rates become a **quote and contract negotiation tool** | A rate list with effective dates. Negotiation happens outside the product. |
| Stock edits **hide missing parts** | Adjustments need a reason and a permission, and show in the audit (PPU-K02, K04). |

## 6. UI sketch

No prototype screen yet; the P2 roadmap lists it under vendors and repairs. Web admin first; mobile gets part consumption on the REPAIR action only.

| Screen (proposed ID) | Place in the [app shell](../app-shell/spec.md) | Composites reused |
|---|---|---|
| PPU-S01 Parts list and stock | Web: Vendors & repairs → Parts | `DataTable`, `CountTile`, `StateBadge` (low stock), `EmptyState` |
| PPU-S02 Part detail with movements | Web: Parts → part | `RecordHeader`, `DetailLayout`, `ActionTimeline` (movement log, no input), `ConfirmDangerous` (adjust) |
| PPU-S03 Add parts to a repair | Web and mobile: REPAIR action → "Parts used" | `ScanField`/`ScanSheet` (optional bin or part label), `PriceBreakdown`, `DisabledReason` |
| PPU-S04 Warranty claim panel | REPAIR action detail | `RecordHeader`, `StatusChip`, `EvidenceUploader` (claim documents) |
| PPU-S05 Purchase order list and editor | Web: Vendors & repairs → Purchase orders | `DataTable`, `DetailLayout`, `PriceBreakdown`, `ApprovalBanner`, `MoneyAmount`, `ConfirmDangerous` (send) |
| PPU-S06 Receive goods | Web and mobile | `ScanSheet`/`ScanField`, `CountTile`, `DiscrepancyList` (short or damaged on receipt) |
| PPU-S07 Rate card | Vendor detail → Rates | `DataTable`, `DateRangeField`, `MoneyAmount` |
| PPU-S08 Vendor PO page (vendor link) | `LinkPageShell` | `LinkPageShell`, `OtpStep`, `MoneyAmount` |

### 6.1 Languages (H-24)

- Staff screens and the vendor PO page are localised in all 7 locales; the vendor opens the PO in their preferred language with a switch ([guardrails §5](../../product/scope-and-guardrails.md#5-languages-h-24-people-use-gearlivo-in-their-own-language)).
- Part names, SKUs, service-centre names and notes are stored as typed. A part can carry an optional local-language display name for staff; the SKU and Latin-digit quantities are the source of truth.
- The PO PDF has a fixed layout of human-reviewed labels per locale; amounts use `en-IN` grouping in every language and dates use the org timezone.
- Terms printed on a PO are the human-translated version for that locale, versioned. No machine translation of terms.
- Warranty documents are kept in the original language; AI extraction from them is [ai-assistants-advanced](../ai-assistants-advanced/spec.md) (AI-06) and needs human confirmation.

## 7. Open questions

| ID | Question | Proposed default |
|---|---|---|
| PPU-OQ-01 | Are parts ever serialized (for example batteries by serial)? | No. Count-based only. Serialized parts would be tracked as assets of a part category. |
| PPU-OQ-02 | Which PO approval threshold? | Owner sets an amount. Default: every PO needs owner approval until set. |
| PPU-OQ-03 | Can a vendor invoice be uploaded against a PO? | Yes, as a `document` evidence file with an external reference. No automatic matching. |
| PPU-OQ-04 | Where do the PO and vendor payable permissions sit? | Proposed keys `po.create`, `po.approve`, `po.receive`, `parts.adjust`, `rate.manage`. Owner has all; operations has create and receive; technician can consume parts only. |
| PPU-OQ-05 | Which warranty-integration partners are in scope? | None named. Revisit when a manufacturer or an authorised service centre offers an API. |
| PPU-OQ-06 | Do we need a vendor-side acknowledgment of a PO? | Yes, a simple accept or decline on the link, recorded as an event. No free text back. |
| PPU-OQ-07 | Solo-owner approval: when the creator is the only person who can approve a PO above the threshold, what is the rule? | Follow whatever Smart Actions decides for a solo owner (SA-OQ-01 currently keeps separation of duties and warns). If self-approval is ever allowed, only for the `owner`, with a mandatory reason and an audit entry. **Note 2026-10-29 (Wave 7; default, pending D-1):** SA-OQ-01 is now answered by [workspace-and-team](../workspace-and-team/spec.md) WSP-053..055: an `owner` who is the only active member able to approve may approve their own proposal with `soloApproval { reason, confirmed }` (reason 10 to 200 characters), flagged `self_approved` in audit and history. When this outline is promoted, `po.approve` follows the same rule; PPU-K07 stays the norm for every other case. |
| PPU-OQ-08 | Should a vendor carry an optional self-declared "micro or small enterprise" flag, and does a late-payment tax rule (reported as section 43B(h) with a 45-day limit) apply to the buyer? | Verify with legal and the chartered accountant before promotion; the only source is a secondary news summary. Gearlivo builds no tax logic. The flag, if added, is optional and self-declared |

## 8. Promotion criteria

- At least 3 paying orgs run their own workshop or buy parts regularly, and repair `awaiting_parts` blocks are a measurable cause of downtime in P0 data.
- Vendor assignment and repair cost capture (VND-04, SRV-04) are stable for one release.
- The accounting export direction in [data-export-and-integrations](../data-export-and-integrations/spec.md) is settled, so payable references have a target.
- Legal review of GST treatment of purchase documents is done with [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md).
