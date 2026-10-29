# Research: courier evidence and bulk handover

- **Spec:** [courier-and-bulk-handover](../specs/courier-and-bulk-handover/spec.md) (outline)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **CLEAR with limits.** Courier proof is evidence attached to a typed DELIVER, COLLECT or RETURN action on serialized assets. The courier is not a user and takes part in no conversation. A bulk batch exists only for serials of one rental and one operation, with no title, assignee list or due date of its own. Research found no reason to change the verdict, but it found one missing compliance field (e-way bill and delivery challan numbers). No employer material was read or used.

## Job to be done

A Hyderabad operator ships 4 laptops to a customer's Pune office by courier, today proving it with a WhatsApp photo of the AWB slip. Another customer takes 50 laptops for new joiners, and 50 separate dispatch flows are too slow while each serial still needs its own proof (PRD HND-07, HND-08).

## Public sources consulted

| Source | Used for |
|---|---|
| GST Council flyer, Chapter 18 "Electronic Way Bill in GST" (gstcouncil.gov.in, undated, written for Rule 138 CGST Rules 2017) | E-way bill is needed when a registered person moves goods with consignment value above Rs 50,000, "whether the movement is in relation to a supply or for reasons other than supply". Part A holds recipient GSTIN, PIN, invoice or challan number, value, HSN, the transport document number (for example an Airway Bill or Goods Receipt number) and the reason. A delivery challan is the document when goods move for reasons other than supply. Exceptions exist (Annexure to Rule 138, non-motorised transport, value under Rs 50,000) |
| Shiprocket "API Document Helpsheet" (shiprocket.in knowledge base, page marked last updated 8 years ago) | A token from an API user, create order, assign AWB, generate label, track by AWB or shipment id. Shows an aggregator API is possible and that every operator needs their own courier account |
| Delhivery "Client Developer Portal" help page (help.delhivery.com) | 11 APIs including Fetch Waybill, Shipment Tracking and Pickup Request Creation. Documentation and the staging tool are behind a Delhivery One login, so request shapes are not public |
| PRD §2.4 competitor table (EZRentOut lists partial returns and drivers, Rentman lists equipment movements), public positioning only | Contrast. We did not open their courier pages |
| Rental-golden-path, secure-links and notifications research; PRD §5.1 #3, #6, #7, §5.2; scope-and-guardrails §1 and §2 | Custody events, partial dispatch, idempotency, "tracking means custody, not GPS", banned list |

## Findings that shaped the spec

1. **A courier AWB is evidence, not custody.** Both courier APIs hand back an AWB and tracking status, and anyone can type one. Keeping custody with the dispatching staff until the recipient acknowledges (CBH-K08) is right, and a courier "delivered" status must only ever be a hint shown next to the AWB.
2. **Operators cannot all be integrated in P1.** Shiprocket needs an API user and token per account. Delhivery documentation sits behind login. So P1 stores courier name, AWB and a tracking URL, as the outline says. A later integration is a per-operator credential feature, not a platform one.
3. **E-way bill is a real gap.** Rule 138 applies to movement of goods above Rs 50,000 even when it is not a supply, and 4 business laptops can pass that value. A rental is a service, so goods likely move on a delivery challan, and the AWB is a field on the e-way bill, not a replacement for it. The outline mentions courier AWB only. Gearlivo should not generate e-way bills in P1, but it should hold optional reference fields so the operator can attach the number (CBH-OQ-07). Whether a given rental movement is exempt, and how the rule applies today, is unverified: the flyer is undated and older than current rules.
4. **"Pickup" means two things.** Delhivery has a Pickup Request Creation API for the courier collecting a parcel. The outline's pickup appointment is the recipient confirming a window for Gearlivo's COLLECT action. Mixing the two will confuse screens, translations and notices (CBH-K10).
5. **Per-serial proof is the product's edge.** Public courier tooling works at order and parcel level (an order with an AWB). Nothing we opened tracks each serial inside a parcel, so CBH-K01 (one movement event per serial) stays the core of HND-08.
6. **Tracking stays out.** Both APIs offer live tracking, and the guardrails ban location tracking. Showing the courier's own page through a URL is the safe line (CBH-K09, outline §5).

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| Courier gets a login and a task queue | Not a user. Staff attach proof. A courier link, if ever, is a new `link.purpose` | CBH-K09 |
| Pickup coordination as messaging | Fixed choices on a secure link page. No free text | CBH-K10 |
| Batch as a "50 things to do" task list | One rental, one operation, serials only. No title, assignee or due date | CBH-K01, K12 |
| Mass check-in with no per-serial proof | Forbidden. One event and one proof row per serial | CBH-K01, K05 |
| Live courier location | Not built. Open the courier's page by URL | outline §5 |
| Courier delivery read as acceptance of condition | Evidence only. Condition is accepted by the recipient or a human | CBH-K08 |

## Open points carried into the spec

CBH-OQ-01 (carrier custodian), CBH-OQ-06 (batch cap, measure on a low-end device). Unverified: Shiprocket's current official endpoints and webhook payloads (the helpsheet is old and the official API site did not render), Delhivery request shapes, current e-way bill exemptions for rented goods, and state-level rules.

## Proposed changes for the integrator

1. **New CBH-OQ-07 / CBH-K.** Courier proof gets two optional reference fields, `eway_bill_no` and `delivery_challan_no`, shown on the proof card and the batch acknowledgment. Gearlivo does not generate or validate them in P1. Needs legal review before any claim of GST compliance (touches CBH-K08 evidence list and the §4 External list).
2. **CBH-K10 and CBH-S04 naming.** Rename "pickup appointment" to "collection window" and the commands `pickup.propose` and `pickup.confirm` (CBH-OQ-05) to `collection.propose` and `collection.confirm`, to avoid clashing with a courier pickup request.
3. **CBH-K08 (add a line).** An external courier status is never written as a custody event. It may be shown as an unverified hint beside the AWB.
4. **§4 External.** Add "per-operator courier accounts" as the reason integration is deferred.
