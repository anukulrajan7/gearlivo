# Courier evidence and bulk handover — outline spec

- **Kind:** Outline
- **Status:** Outline
- **Date:** 2026-10-29
- **Research:** [notes](../../research/courier-and-bulk-handover.md)
- **PRD IDs owned:** HND-07 (P1), HND-08 (P2), per [COVERAGE.md](../COVERAGE.md)
- **Reserved prefix:** `CBH-` (requirements, when promoted) · key rules `CBH-K`
- **Non-overlap verdict:** **CLEAR with limits.** Both features are typed handover operations on serialized assets. The courier is **not** a user and not a participant in a conversation. Limits are in §5.

An outline records intent, rules and risks so nothing is forgotten. It is **not** buildable: promote it to a full spec ([_template.md](../_template.md)) first.

## 1. Job to be done

- **Courier (HND-07, P1):** a rental business in Hyderabad ships 4 laptops to a branch office in Pune by courier. Today the proof is a WhatsApp photo of the AWB slip and a phone call to arrange the return collection. The operator wants the courier's proof attached to the DELIVER or COLLECT action, attributed to the courier, and the collection window recorded.
- **Bulk (HND-08, P2):** a corporate customer takes 50 laptops for a new batch of joiners. The warehouse team cannot run 50 separate dispatch flows, but each serial still needs its own proof of custody.

**Evidence that would show the need:**
- share of DELIVER and COLLECT actions that mention a courier in the reason or note (a free-text signal in P0);
- rentals with 20 or more lines (RNT-05 partial dispatch usage);
- time taken for the largest handover in P0 pilots;
- a rise in manual-method custody movements (`manual` with reason) on large batches.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| **Courier proof (HND-07):** courier or partner name, AWB/tracking number, pickup photo, delivery proof photo or signature image, timestamps, attached to a DELIVER, COLLECT or RETURN action and attributed "Courier: \<name\>, attached by \<staff\>" | Courier API integration (rate quotes, label printing, live tracking feed) → later, only if demanded. P1 stores the AWB and a tracking URL. Every operator needs their own courier account, so a later integration is a per-operator credential feature. |
| **Collection window (HND-07):** a requested collection window on a COLLECT action, proposed by staff, confirmed by the recipient through a secure link, rescheduled by a new proposal | Free-form scheduling messages, calendar sync, route planning → not built. Two-way conversation → [rental-messaging](../rental-messaging/spec.md) (COM-08, IP-gated) |
| **Bulk handover (HND-08):** one batch operation over many serials of one rental, with continuous scanning, a per-serial proof row, partial completion and one recipient acknowledgment that lists every serial | Bulk **return** inspection of mixed condition (done serial by serial, as in P0), bulk pricing changes → [rental-finance](../rental-finance/spec.md) |
| Discrepancy handling inside a batch: wrong unit, missing accessory, serial not on the rental | Branch-to-branch stock transfer with courier → [branches-and-stock-locations](../branches-and-stock-locations/spec.md) (AST-11) uses the same courier-proof fields |

## 3. Key rules and invariants

| ID | Rule |
|---|---|
| CBH-K01 | **One custody proof per serial.** A bulk handover writes one movement event per serial with actor, asset, previous and new custodian, timestamp, method and proof metadata (PRD §5.1 #3, HND-08). A batch is a grouping of events, never one event for many assets. |
| CBH-K02 | A batch can be **completed in parts** (37 of 50 scanned). Unscanned lines stay `reserved`. A partial batch never completes the rental or releases the deposit (PRD §5.1 #6, RNT-05). |
| CBH-K03 | Every batch item is **idempotent** per (batch, serial). A repeat scan, a retry after a bad network, or the same batch from two devices creates no second outcome (PRD §5.1 #7, CMD idempotency). |
| CBH-K04 | The serial scanned must be a line of that rental, or the item is flagged: `serial_mismatch_override` or `wrong_unit_returned` discrepancy with a typed resolution. No silent substitution (GP wrong-serial rules). |
| CBH-K05 | Accessory reconciliation (HND-01, HND-04) still happens **per serial**. A template may speed it up (one tap to accept the standard kit), but a missing accessory still creates an `accessory_missing` discrepancy for that serial. |
| CBH-K06 | Photos or video may be captured per batch, per box or per serial, according to the org's evidence setting, but the **serial label evidence** for each unit is required unless the owner has set a stricter or equal rule. Video follows [evidence-video-ai](../evidence-video-ai/spec.md). |
| CBH-K07 | **One acknowledgment, many rows.** A recipient (or an authorised signer) acknowledges once, but the record lists every serial and accessory count, and the signed document names the exact serials (HND-03). A serial missing from the list is not acknowledged. |
| CBH-K08 | **Courier proof is evidence, not custody.** Attaching a courier AWB or delivery photo does not move custody to the recipient. An external courier status is never written as a custody event; it may be shown as an unverified hint beside the AWB. Custody moves with the recipient's acknowledgment (`link_ack` or `signature`), or by a staff `manual` movement with a reason. While in transit, custody stays with the dispatching staff, which is already the derived label `awaiting acknowledgement`. |
| CBH-K09 | Courier details are **attributed**: the evidence shows the courier name, who attached it and when. A courier never gets a login or a secure link in P1 (external actors are recipient and vendor only). |
| CBH-K10 | A collection window is a **proposal** until the recipient confirms through a secure link. It changes no state. It is shown as a due window on the COLLECT action. A confirmation never promises a replacement date (PRD §6.3). The term "collection window" is used on purpose: "pickup" also means a courier's pickup request, and mixing the two would confuse screens, translations and notices. |
| CBH-K11 | Bulk handover works **offline** on mobile. Items are `queued` until sync and may be rejected individually with a reason, without voiding the rest of the batch (CMD-014 states per item). |
| CBH-K12 | Batch size has a default cap of 100 serials per batch to keep sync and acknowledgment pages usable. Larger moves use several batches under the same rental. |
| CBH-K13 | Courier proof has two optional reference fields, `eway_bill_no` and `delivery_challan_no`, shown on the proof card and the batch acknowledgment. Gearlivo does not generate or validate them in P1, and never claims GST compliance from them. |

## 4. Dependencies

- **Specs (P0 prerequisites):** [rental-golden-path](../rental-golden-path/spec.md) (outbound and inbound scan, accessories, acknowledgment, partial dispatch), [smart-actions](../smart-actions/spec.md) (DELIVER, COLLECT, RETURN, evidence), [secure-links](../secure-links/spec.md) (recipient confirmation, `handover_ack`), [commands-and-sync](../commands-and-sync/spec.md) (idempotency, offline queue, per-item rejection), [evidence-video-ai](../evidence-video-ai/spec.md), [notifications](../notifications/spec.md) (outbound collection-window notice), [customers](../customers/spec.md) (recipients and addresses).
- **ADRs:** [0004 sync and write paths](../../architecture/adr/0004-sync-powersync-and-write-paths.md), [0009 object storage](../../architecture/adr/0009-object-storage-r2.md), [0013 video multipart upload](../../architecture/adr/0013-video-evidence-multipart-upload.md).
- **External:** courier partners (no integration in P1; AWB and tracking URL only; per-operator courier accounts are the reason integration is deferred). For collection-window notices over WhatsApp or SMS, the consent and DLT gates in [reminders-and-channels](../reminders-and-channels/spec.md). Email is enough for P1. Legal review of e-way bill and delivery challan use for rented goods (CBH-OQ-07).

## 5. Non-overlap

| Drift risk | Reshape, or why it's parked |
|---|---|
| Courier becomes a **user with a login** and a task queue | Not a user. Staff attach the courier's proof. A courier link, if ever needed, is a new `link.purpose` with one action and one upload, like vendors, and goes through promotion. |
| Collection-window coordination turns into **messaging with the recipient** | A window is proposed and confirmed through a secure link page with fixed choices (accept, pick another window). No free text is sent back. Real conversation is [rental-messaging](../rental-messaging/spec.md), IP-gated. |
| A batch becomes a **generic task list** ("50 things to do") | A batch exists only for serials of one rental and one operation (DELIVER, COLLECT, RETURN). It has no title, no assignee list and no due-date field of its own. |
| Bulk handover becomes **mass check-in with no proof** to save time | CBH-K01 and CBH-K05 forbid it. If proof per serial slows the team beyond the target, promotion criteria are re-examined; the rule is not relaxed. |
| Courier tracking becomes a **live location feature** | Not built. Gearlivo tracks custody, not location ([guardrails §1](../../product/scope-and-guardrails.md#1-who-we-serve-and-what-tracking-means)). The tracking URL opens the courier's own page. |
| Courier proof is read as **acceptance of condition** | It is not. Condition is accepted only through recipient acknowledgment or a human finding (HND-05). |

## 6. UI sketch

Prototype: `bulk-handover` (mobile, continuous scan, courier proof card, per-serial proof list).

| Screen (proposed ID) | Place in the [app shell](../app-shell/spec.md) | Composites reused |
|---|---|---|
| CBH-S01 Start bulk handover | Mobile: Actions → action → "Bulk handover" (only on a rental with 2+ lines) | `RecordHeader`, `PrimaryActionBar`, `DisabledReason` |
| CBH-S02 Bulk scan | Mobile: full screen | `ScanSheet`, `CountTile` (scanned n/N), `OfflineBanner`, `AccessoryChecklist`, `EvidenceCapture`, `DiscrepancyList` |
| CBH-S03 Courier proof card | Mobile and web: section on the DELIVER or COLLECT action | `EvidenceUploader`, `EvidenceGrid`, `ActionTimeline` |
| CBH-S04 Collection window | Web and mobile: section on COLLECT; recipient side on a link page | `DateRangeField`, `OrgDate`, `ApprovalBanner`, `LinkPageShell` |
| CBH-S05 Batch acknowledgment | Recipient link page (`handover_ack`) | `LinkPageShell`, `SignaturePad` (typed-name alternative), `RecordList` of serials |
| CBH-S06 Batch review | Web: rental detail → Batch tab | `DataTable` with per-serial proof status, `StateBadge`, `DiscrepancyList` |

Continuous scan gives haptic and audio confirmation per serial and a clear rejected row with its reason. A long list uses virtualised rows.

### 6.1 Languages (H-24)

- Staff screens, the recipient confirmation page and the collection-window notice are shown in the viewer's language across all 7 locales ([guardrails §5](../../product/scope-and-guardrails.md#5-languages-h-24-people-use-gearlivo-in-their-own-language)). Serials, AWB numbers, counts and dates stay in Latin digits.
- Courier names and addresses are stored as typed; they are never translated or transliterated by the system.
- The acknowledgment text is the human-reviewed contract wording for that locale (GP terms versioning). No machine translation of legal text. The serial list is data, shown unchanged.
- The collection-window notice uses the approved template for the recipient's locale (see [reminders-and-channels](../reminders-and-channels/spec.md)). Window times show in the org timezone with the recipient's locale format.

## 7. Open questions

| ID | Question | Proposed default |
|---|---|---|
| CBH-OQ-01 | Should courier in-transit be a custodian type (`carrier`) in the vocabulary? | No. Keep custody with the dispatching staff until acknowledgment (CBH-K08). Revisit if disputes about "lost in transit" are frequent. |
| CBH-OQ-02 | Is a courier's own delivery signature acceptable as recipient acknowledgment? | No. It is evidence only. Acknowledgment stays with the recipient (HND-03). |
| CBH-OQ-03 | Should bulk handover allow one photo per box instead of per serial? | Yes, as an org setting, but the serial label proof per unit remains required (CBH-K06). |
| CBH-OQ-04 | Do we need a new `link.purpose` `collection_window`? | Reuse `recipient_device_page` with a fixed-choice collection-window section in P1. Add a purpose on promotion if separate expiry is needed. |
| CBH-OQ-05 | New command names? | Proposed `handover.bulk.start`, `handover.bulk.scanItem`, `handover.bulk.finish`, `courierProof.attach`, `collection.propose`, `collection.confirm`. For the integrator's registry on promotion. |
| CBH-OQ-06 | Cap per batch? | 100 serials (CBH-K12). Measure sync time on a low-end device before promotion. |
| CBH-OQ-07 | Does moving rented laptops by courier need an e-way bill or a delivery challan, and when (value above Rs 50,000, exemptions, state rules)? | Verify with legal / the chartered accountant before promotion; the source read is an undated, older flyer. Meanwhile CBH-K13 holds optional reference fields only |

## 8. Promotion criteria

- **HND-07:** at least 5 paying orgs use couriers for more than 20% of handovers, or 3 orgs report disputes over courier delivery that proof would have settled.
- **HND-08:** at least 3 orgs regularly dispatch batches of 20 or more units, and P0 per-rental handover time is shown to be the bottleneck. Promotion needs the P0 scan and acknowledgment flow stable and at least one real batch measured on device.
- The sync engine decision (ADR-0012) must allow per-item rejection, or CBH-K11 is redesigned first.
