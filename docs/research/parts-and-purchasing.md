# Research: parts and purchasing

- **Spec:** [parts-and-purchasing](../specs/parts-and-purchasing/spec.md) (outline)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **CLEAR with limits.** Parts stock, warranty claims and purchase orders exist only to serve rental repair and fleet purchase. A PO needs a vendor and a purpose, there is no general purchase-request or approval workflow, no payments and no accounting. Gearlivo stays an operations system and exports references to the books (Tally, Zoho). No employer material was read or used.

## Job to be done

A rental business with a workshop or a trusted repair vendor wants to know which batteries, chargers and SSDs are in stock, which were used on which repair, which repairs the manufacturer's warranty should cover, and what it agreed to pay each vendor (PRD SRV-08, VND-08).

## Public sources consulted

| Source | Used for |
|---|---|
| Zoho Inventory help, "Purchase receives" (zoho.com/inventory/help) | Receiving against a PO by entering a quantity per item, receiving only some items, "Save as In Transit" versus "Save as Received", and receives feeding an item's stock on hand. The page does not describe the PO status after a receive |
| TallyPrime help, "Purchase order" (help.tallysolutions.com) | Tally is the books many Indian SMBs use. Outstanding orders are tracked in a report, and a leftover quantity is **pre-closed**, partly (a quantity and a reason per stock item) or completely, so reports stay accurate. A purchase invoice can be recorded straight against an order |
| TaxGuru report of a Rajya Sabha reply (Unstarred Question 242, 21 July 2026), secondary source | Section 43B(h) (now corresponding to section 37(2)(g) of the Income-tax Act, 2025) allows a buyer's deduction for sums owed to micro and small enterprises on actual payment basis if paid late. The reply links the limit to section 15 of the MSMED Act 2006, "shall not exceed 45 days". The page is a news summary and not the statute |
| GST Council flyer, Chapter 18 (see courier research) | E-way bill applies to goods moving above Rs 50,000 even when not a supply. Relevant to fleet purchases between states, and it is the vendor's or transporter's duty, not a Gearlivo feature |
| PRD §2.4 competitor table, public positioning only | Contrast. EZRentOut lists maintenance, service workshops and work orders. We tried its maintenance page but the fetch returned only a title, so we make no claim about its parts or PO features |
| PRD §5.1 #5, #9, #10; smart-actions and vendors research; scope-and-guardrails §2 | Approval versus execution, append-only money, vendor capability links, banned generic tasks |

## Findings that shaped the spec

1. **Receive per line and per quantity is normal.** Zoho lets you receive some items and set quantities, and a receive moves stock on hand. That matches PPU-K08 and PPU-K02 (stock is the sum of movements, partial receipt does not close the PO).
2. **A PO must be closable with a reason.** Tally's pre-close lets a user close a partly received order with a quantity and a reason, so "pending" reports are not polluted forever. The outline has "close" and "cancel" but no reason for a PO closed with an unreceived quantity. A vendor that short-ships a battery batch is an everyday case. See proposed change 1.
3. **Books stay elsewhere.** Both Zoho and Tally convert orders into bills and payments, which is accounting. The outline stops at an external reference on each PO and receipt (PPU-K10, K12). That is the right line and avoids competing with tools the operator already has.
4. **Payable timing matters for small vendors.** Repair shops and parts sellers are often micro or small enterprises. Under the reported rule, late payment to them has a tax cost for the buyer. A payable view that shows only "owed" misses the useful number, which is days outstanding against agreed terms. Because the source is secondary, the legal detail is unverified and should go through the legal review already listed with GST (outline §4). Gearlivo only shows dates. It gives no tax advice (PPU-K12).
5. **Solo-owner approval is a real case.** PPU-K07 says the creator cannot approve their own PO above a threshold, with the owner as the default approver. In a one-person business the owner is both. Smart Actions already carries this as an open point. The PO rule needs the same answer (see proposed change 3).
6. **Warranty is manual.** We found no public OEM or service-centre API in the sources opened, so warranty claims stay a human-entered reference (PPU-K05). Warranty rules by manufacturer are unverified.
7. **PO scope is the drift risk.** Any PO without a vendor and purpose, or any approval flow for non-rental purchases (stationery, rent), would be a generic purchase-request tool. PPU-K06 and the scope table block it.

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| General purchase-request and approval workflow | PO only for parts, a fleet purchase or a vendor service. Needs a vendor and a purpose | PPU-K06 |
| Procurement suite or ERP (3-way match, invoice approval) | Not built. External reference fields and export | PPU-K10, K12 |
| Parts as rentable inventory | Parts are SKUs counted by movement. Never part of availability | PPU-K01 |
| Editing stock or PO amounts in place | Append-only movements. A PO change after `sent` is a new revision | PPU-K02, K10 |
| Vendor chat on a PO | Capability link, acknowledge or decline only | PPU-K11 |
| Payments and bank detail | Not held. Payable is a view with export | PPU-K12 |

## Open points carried into the spec

Warranty claim rules by manufacturer (unverified). GST treatment of purchases and of the MSME payment rule (needs legal review; source here is secondary). EZRentOut's parts and PO features (not verified).

## Proposed changes for the integrator

1. **PPU-K08.** A PO line can be **short-closed**: close the remaining quantity with a required reason (vendor short-supply, cancelled, wrong item). The remaining quantity stays visible in history. Touches the PO state machine in the outline scope table (close, cancel).
2. **PPU-K12 and VND-08.** Add optional "agreed payment terms (days)" on a PO and show "days outstanding" and "due date" in the payable view. Treat any "micro or small enterprise" flag on a vendor as a self-declared optional field and as an open question for legal review. Do not build tax logic.
3. **New PPU-OQ.** "Solo-owner approval: when the creator is the only person who can approve, what is the rule?" Proposed default: allow self-approval above the threshold only for an `owner` with a mandatory reason and an audit entry, matching whatever Smart Actions decides (SA-OQ solo-owner case).
