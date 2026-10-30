# Web flows (redesigned)

- **Owner:** lead product designer · **Date:** 2026-10-30 · **Status:** Proposal
- **Baseline ("today"):** the specs as amended in Wave 7 (2026-10-29), not the pre-Wave-7 path. Where the [UX review](../strategy/ux-review.md) gave an older count, it is shown too.
- **How counts work:** a *screen* is a distinct page, step or dialog the user sees and has to read. A state change on the same page (a button turning into "Reserved") is not a new screen. *Interactions* are clicks, taps and field entries; they are estimates for the stated example and are given to compare, not to promise.
- **Markers:** `CHANGES <screen ID>` marks every place this file changes a spec screen. Each one has a row in [spec-change-list.md](spec-change-list.md). `NEW` marks a proposed new screen ID.
- **Invariants:** every flow ends with an "Invariants kept" line. No flow here weakens PRD §5.1 (custody and money append-only, AI never commits, tenant isolation, approvals).

## Summary

| Flow | Today: screens | Redesign: screens | Today: interactions | Redesign: interactions | Devices today → redesign |
|---|---|---|---|---|---|
| (a) Signup → first rental (from a file) | 13 (≈ 29 before Wave 7) | **8** | ≈ 40 | ≈ 32 | 1 → 1 |
| (a′) Signup → first rental (one laptop by hand) | 11 | **6** | ≈ 38 | ≈ 28 | 1 → 1 |
| (b) New rental with a conflict | 7 | **3** (2 pages + 1 state) | ≈ 19 | ≈ 11 | 1 → 1 |
| (c) Counter handover, 4 laptops, 2 recipients | 4 | **4** | ≈ 35 | ≈ 31 (and 2 signatures instead of 4) | 1 → 1 |
| (d) Return at the desk + inspection, 2 laptops | ≈ 10, needs a phone | **5** | ≈ 30 | ≈ 20 | 2 → 1 |
| (e) Extend, from a customer request | 3 | **2** | ≈ 6 | ≈ 4 | 1 → 1 |
| (f1) Approve a charge from Home | 2 | **1** (sheet) | 3 | 2 | 1 → 1 |
| (f2) Record a payment from a rental | 2 | **2** | ≈ 7 | ≈ 4 | 1 → 1 |
| (g) Home: first actionable row | below 5 tiles (≈ 320 px down at xl) | **first block** (≈ 120 px down) | 1 click to act | 1 click to act | n/a |

---

## (a) Signup → first rental

**Goal:** a stranger reaches a real, proven handover in one sitting, on one laptop, with one email code (UX review §2.3, target "about 11").

### Today (Wave 7 specs), path "My file", template matched, no import issues

| # | Screen | Spec ID |
|---|---|---|
| 1 | Sign in (email) | WSP-S01 |
| 2 | Enter code | WSP-S02 |
| 3 | Create workspace | WSP-S04 |
| 4 | Setup checklist | ONB-S01 |
| 5 | Import: choose kind and upload | ONB-S03 |
| 6 | Import: map columns (collapsed when matched) | ONB-S04 |
| 7 | Import: check and review (fast lane) | ONB-S06 (S05 skipped) |
| 8 | Import: progress and report | ONB-S07 |
| 9 | First rental quick start → Reserved → "Hand over now" | ONB-S10 (+ GP-063) |
| 10 | Counter handover, step 1 | GP-S12 |
| 11 | Counter handover, step 2 | GP-S12 |
| 12 | Counter handover, done | GP-S12 |
| 13 | Back to the checklist: "You're set up" | ONB-S01 |

### Redesign: 8 screens

| # | Screen | What changed | Marker |
|---|---|---|---|
| 1 | **Sign in**: email, then the code field appears on the same page | Email and code are one page with two states. The magic link still works. Pasting 6 digits submits | `CHANGES WSP-S01, WSP-S02` |
| 2 | **Create workspace** | Unchanged fields (WSP-S04). The start choice routes straight to its first real step: "My file" → import, "One laptop by hand" → first rental, "Sample data" → demo. The checklist is not shown on first run; it lives as a Home card | `CHANGES WSP-S04, ONB-S01` |
| 3 | **Import: your file** | Upload and match on one page. Choosing a file uploads it; the detected facts and the matched mapping show inline, collapsed ("We matched all 6 columns. Change mapping"). The kind defaults to Assets when the start choice was "My file" | `CHANGES ONB-S03, ONB-S04` |
| 4 | **Import: check and confirm** | ONB-S06 fast lane as specified. After "Import 410 laptops", progress shows **on this page**. If nothing was skipped or failed, it goes straight on | `CHANGES ONB-S06, ONB-S07` |
| 5 | **First rental** | ONB-S10 as specified, with a summary strip on top: "410 laptops imported. 38 already with 6 customers. View report". After Reserve, the page shows the reserved rental and the primary "Hand over now" | `CHANGES ONB-S10` |
| 6 | **Hand over: check laptops** | GP-S12 step 1 | (flow c) |
| 7 | **Hand over: photos and signature** | GP-S12 step 2, one signature per recipient | `CHANGES GP-S12` (flow c) |
| 8 | **Receipt** | GP-S12 done step becomes the receipt (proof pack). For the first handover it adds "You're set up" and three next steps | `CHANGES GP-S12, ONB-S01` |

The import report (ONB-S07) still exists: it opens from "View report", from Import history, and automatically when any row was skipped or failed. The checklist (ONB-S01) still exists on Home and at `/welcome`.

### Wireframes

**1. Sign in (two states, one page)**
```
                         [Gearlivo lockup]
┌ Sign in ──────────────────────────────────────┐   ┌ Sign in ──────────────────────────────────────┐
│ Work email                                    │   │ Work email                                    │
│ [ priya@acmerentals.in                     ]  │   │ priya@acmerentals.in              Change      │
│                                               │   │ Enter the 6-digit code we emailed you.        │
│ [ ■          Email me a code               ]  │ → │ [ 4 ] [ 7 ] [ 1 ] [   ] [   ] [   ]           │
│ New here? This also creates your account.     │   │ Didn't get it? Send again in 24 s             │
└───────────────────────────────────────────────┘   │ [ ■               Sign in                  ]  │
                                                    └───────────────────────────────────────────────┘
```

**3. Import: your file**
```
Assets / Import
Bring in your laptops                                            Step 1 of 2: Your file
┌───────────────────────────────────────────────────────────────────────────────────────┐
│ laptops.xlsx · 412 rows · Sheet "Fleet"                                  Choose another │
│ ✓ We matched all 6 columns to Gearlivo fields.                          Change mapping ▾│
│   Serial No. → Serial · Model → Model · Status → State · Customer → Opening handover …  │
└───────────────────────────────────────────────────────────────────────────────────────┘
CSV or Excel (.xlsx), up to 10,000 rows. Nothing is saved until you confirm.
──────────────────────────────────────────────────────────────────────────────────────────
[ Cancel ]                                                            [ ■ Check file ]
```
(Before a file is chosen the frame shows the `FileDropzone`: "Choose a file" button first, drop area second, accepted types as text.)

**5. First rental (after import)**
```
Welcome / First rental
✓ 410 laptops imported. 38 already with 6 customers.                          View report
Reserve your first rental                                         Needs: a customer
┌ 1 Customer ───────────────────────────────────┐  ┌ Price ───────────────────────────┐
│ [ Search or add a customer…           ]       │  │ 2 × Dell Latitude 5440            │
│ Legal name [ Northwind Tech           ]       │  │ ₹1,500 a month × 3 months × 2     │
│ Contact    [ Riya Sharma ] [riya@northwind.in]│  │                       ₹9,000.00   │
├ 2 Who receives the laptops ───────────────────┤  │ Deposit (held apart) ₹10,000.00   │
│ (•) Riya Sharma  ( ) Someone else             │  │ Terms version 1 applies           │
├ 3 Rate ───────────────────────────────────────┤  │ Total ₹9,000 excl. GST            │
│ Dell Latitude 5440   [ ₹ 1,500 ] a month      │  └───────────────────────────────────┘
├ 4 Dates and laptops ──────────────────────────┤
│ [ 1 Nov 2026 ] to [ 31 Jan 2027 ]             │
│ Dell Latitude 5440 × [ 2 ]  GL-000231, GL-000232  Change laptops                     │
└───────────────────────────────────────────────┘
──────────────────────────────────────────────────────────────────────────────────────────
[ Cancel ]                                                          [ ■ Reserve for ₹9,000 ]

after success, same page:
✓ R-1042 reserved: 2 laptops for Northwind Tech, 1 Nov – 31 Jan.
[ Later ]                                                             [ ■ Hand over now ]
```

**8. Receipt** (shown in flow c).

### Variant (a′): "One laptop by hand", 6 screens (today 11)

Today: WSP-S01, S02, S04, ONB-S01, CAT-S05 model editor, CAT-S03 create asset, ONB-S10, GP-S12 ×3, ONB-S01 = 11.

Redesign: Sign in → Create workspace → **First rental with a "Your laptop" section** (model name, serial, accessories; creates the model and asset before the customer) → Hand over ×2 → Receipt = **6**. `CHANGES ONB-S10` (adds `assetModel.create` and `asset.create` to the quick start command order, ONB-049).

### Variant: "Sample data", 3 screens

Sign in → Create workspace → Demo Home (seeded at signup, UX review §2.4). The demo banner keeps "Start with my real data", which opens step 3.

### States to design

| Moment | State |
|---|---|
| Code | Wrong code: error under the cells, cells keep the digits. Resend countdown as disabled-with-reason |
| Import file | Mapping not matched: the mapping table expands in place with the unmapped required field first; "Check file" disabled with "Choose a column for Serial" |
| Import check | Issues found: the page is ONB-S05 as specified (count tiles, duplicate decisions, issue table); fast lane only with zero issues |
| Import running | Progress inline "Importing… 6,200 of 10,000"; survives reload; the user may leave |
| First rental | No rate permission: "Ask an owner to set the rate" (ONB-050). Conflict: as flow (b), inline |
| Offline (web) | Every commit disabled "Needs connection"; typed data stays |
| Plan | A trial import is never blocked (DS-052). No plan UI on screens 6–8 |

**Invariants kept:** the import still needs an explicit confirm and can be reverted (ONB-038); the quick start runs the same commands in the same order as the normal flow (GP-066); the handover runs every check (GP-062).

---

## (b) New rental → reserve, with a conflict and alternatives

### Today

| # | Screen | Spec ID |
|---|---|---|
| 1 | Wizard step 1: Customer | GP-S02 |
| 2 | Step 2: Recipients | GP-S02 |
| 3 | Step 3: Dates and rate | GP-S02 |
| 4 | Step 4: Units (picker) | GP-S03 |
| 5 | Step 5: Preview and reserve | GP-S02 |
| 6 | Conflict state | GP-S04 |
| 7 | Rental detail | GP-S05 |

### Redesign: one page, conflict inline

`CHANGES GP-S02` (founder decision H-33 #6, research F2, F3: at `md` and above the everyday new rental is one page with a sticky price summary and "Reserve for ₹X", as GP-066 already does for the first rental; **below `md` the five-step wizard stays as the fallback**, ending on a review step with "Change" links), `CHANGES GP-S03` (the picker becomes a "Change laptops" side sheet over the page), `CHANGES GP-S04` (the conflict becomes a state of the same page, inline at the conflicting line).

| # | Screen | Notes |
|---|---|---|
| 1 | **New rental** (one page, sections 1–4, sticky price column) | Laptops auto-picked: the lowest-numbered eligible units, with "Change laptops". Recipients: "Riya Sharma (contact)" by default; "Different people receive different laptops" opens a small assignment table |
| 1′ | **Same page, conflict state** | After "Reserve", a line was taken by someone else. Nothing was reserved. The conflicting line shows its reason and up to 3 alternatives inline |
| 2 | **Rental detail** | GP-S05 |

```
Rentals / New rental
New rental
┌ Form ─────────────────────────────────────────────────────┐ ┌ Price ───────────────────────────┐
│ 1 Customer   [ Northwind Tech                       ▾ ]   │ │ 3 × Dell Latitude 5440            │
│ 2 Who receives   (•) Riya Sharma (contact)                │ │ ₹1,500 a month × 3 × 3 ₹13,500.00 │
│                  ( ) Different people receive laptops     │ │ Deposit (held apart)   ₹15,000.00 │
│ 3 Dates  [ 1 Nov 2026 ] to [ 31 Jan 2027 ]  [Monthly ▾]   │ │ ⚠ Price out of date: one laptop   │
│ 4 Laptops [ Dell Latitude 5440 ▾ ] × [ 3 ]                │ │   changed. Choose a replacement.  │
│ ┌──────────────────────────────────────────────────────┐  │ └───────────────────────────────────┘
│ │ ✓ GL-000231  Grade A · Shelf B2                      │  │
│ │ ✓ GL-000232  Grade A · Shelf B2                      │  │
│ │ ✗ GL-000233  Taken: reserved by R-1051 a moment ago  │  │
│ │              (15 Feb – 30 Mar). Nothing was reserved.│  │
│ │   Use instead:                                       │  │
│ │   ( ) GL-000244  Grade A · Shelf B3   [ Use this one ]│  │
│ │   ( ) GL-000250  Grade B · Shelf C1   [ Use this one ]│  │
│ │   No good? Change dates or model.                    │  │
│ └──────────────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────────────┘
────────────────────────────────────────────────────────────────────────────────────────────────
ⓘ Choose a replacement for GL-000233 to continue.
[ Cancel ]                                                            [ ■ Reserve for ₹13,500 ]
```

**Interactions (3 laptops, one conflict):** today ≈ 19 (customer 2, Next, recipient 1, Next, dates 3, rate basis 1, Next, model and count 2, pick 3 units 3, Next, Reserve, choose alternative 1, Reserve). Redesign ≈ 11 (customer 2, dates 3, model and count 2, Reserve, "Use this one" 1, Reserve 1, plus recipient only when not the contact).

### States

| State | Design |
|---|---|
| Typing | Preview recalculates on change; while recalculating, figures show `muted-foreground` and the primary is disabled "Updating price…" (GP-040) |
| No rate for the model | Price card: "Dell Latitude 5440 has no rate." with "Add rate" (owner) or "Ask an owner to set the rate" (others) |
| Not enough free laptops | Count field error: "Only 2 Dell Latitude 5440 are free for these dates." + "Change dates" |
| Conflict with alternatives | As drawn; `role="alert"` on the line; focus moves to the line's heading |
| Conflict, no alternative | "No other Dell Latitude 5440 is free for these dates." + nearest free dates as a chip ("Free from 1 Apr") + "Change model" |
| `PRICE_CHANGED` | Price card shows old → new with a "Price changed" warning stamp; Reserve label stays; one more click confirms the new price |
| Offline | Sections usable from the replica; Reserve disabled "Needs connection" |
| Leaving with data | `ConfirmDangerous` "Leave without reserving? Nothing is held." (GP-S02 rule kept) |

**Invariants kept:** nothing is held until Reserve (GP-003); the server re-checks every unit and replaces only the conflicting line (GP-005, GP-041); the stale-price block stays (GP-040); creation stays web-only (H-10).

---

## (c) Web counter handover

### Today

| # | Screen | Spec ID |
|---|---|---|
| 1 | Rental detail, secondary "Hand over now" (primary is "Create DELIVER") | GP-S05 |
| 2 | Step 1 of 3: Units and accessories (with preflight) | GP-S12 |
| 3 | Step 2 of 3: Photos and acknowledgement (one acknowledgement per unit) | GP-S12 |
| 4 | Step 3 of 3: Done | GP-S12 |

### Redesign: same 4 screens, faster inside

| # | Screen | Change | Marker |
|---|---|---|---|
| 1 | **Rental detail**: "Hand over" is the **primary** when the rental starts today or tomorrow and the user can hand over; "Schedule delivery" is primary for later starts | Plain labels: "Create DELIVER" → "Schedule delivery", "Create COLLECT" → "Schedule pickup" | `CHANGES GP-S05` |
| 2 | **Check laptops**: scan field left, laptops list right; each scanned laptop opens its accessory checklist in place. Preflight is one line above the steps | unchanged behaviour | `CHANGES GP-S12` (layout and labels only) |
| 3 | **Photos and signature**: photos per laptop, then **one signature per recipient** listing every laptop and accessory they receive | One acknowledgement covers all of that recipient's laptops; the client still sends one `handover.acknowledgeOnDevice` per line with the same signer, method and time | `CHANGES GP-S12, GP-S07` (spec rule GP-016, GP-047) |
| 4 | **Receipt**: what moved, to whom, when, with what proof | The done step becomes a receipt card per recipient | `CHANGES GP-S12` |

**Step 2: Check laptops**
```
Rentals / R-1042 / Hand over
Hand over R-1042 · Northwind Tech                                        [ Use my phone ]
● Check laptops ─── ○ Photos and signature ─── ○ Receipt
4 photos per laptop, about 2 minutes each. Storage is fine.
┌ Scan ───────────────────────────────────────────┐ ┌ Laptops (3 of 4 scanned) ─────────────────┐
│ Scan or type a serial                           │ │ ✓ GL-000231  Riya Sharma                  │
│ [ ⌖ │                                │ Webcam ] │ │    Charger 65W  (•) Packed  ( ) Missing   │
│ ✓ GL-000234 matched. 3 of 4 scanned.            │ │    Laptop bag   (•) Packed  ( ) Missing   │
│ Can't scan? Enter serial instead                │ │ ✓ GL-000232  Riya Sharma       2 of 2 ✓   │
│                                                 │ │ ● GL-000234  Kabir Mehta                  │
│                                                 │ │    Charger 65W  ( ) Packed  ( ) Missing   │
│                                                 │ │ ○ GL-000236  Kabir Mehta  waiting         │
└─────────────────────────────────────────────────┘ └───────────────────────────────────────────┘
──────────────────────────────────────────────────────────────────────────────────────────────────
ⓘ Scan GL-000236 and check accessories for GL-000234 to continue.
[ Exit ]                                                    [ ■ Next: photos and signature ]
```

**Step 3: Photos and signature**
```
Hand over R-1042 · Northwind Tech                                        [ Use my phone ]
✓ Check laptops ─── ● Photos and signature ─── ○ Receipt
┌ GL-000231 · Riya Sharma ────────────────────────────────────── 4 of 4 photos stored ✓ ┐
│ [front] [back] [lid] [serial label]                       Webcam · Choose files       │
├ GL-000232 · Riya Sharma ────────────────────────────────────── 2 of 4 photos stored   ┤
│ [front] [back] [ + lid ] [ + serial label ]               Webcam · Choose files       │
└───────────────────────────────────────────────────────────────────────────────────────┘
┌ Riya Sharma confirms she received ─────────────────────────────────────────────────────┐
│ GL-000231 Dell Latitude 5440 · Charger 65W · Laptop bag                               │
│ GL-000232 Dell Latitude 5440 · Charger 65W · Laptop bag                               │
│ [ Draw ] [ Type name ]                                                                │
│ Full name [ Riya Sharma            ]  [x] I confirm this is my signature              │
│ Or let her confirm on her own phone: [ Share link ] [ Copy link ] Email it            │
└───────────────────────────────────────────────────────────────────────────────────────┘
┌ Kabir Mehta confirms he received ─ … ─────────────────────────────────────────────────┐
──────────────────────────────────────────────────────────────────────────────────────────────────
ⓘ Add 2 photos for GL-000232. Kabir Mehta has not signed yet.
[ Back ]                                                         [ ■ Complete 4 handovers ]
```

**Step 4: Receipt (the proof pack)**
```
✓ Check laptops ─── ✓ Photos and signature ─── ● Receipt
┌ Handed over ─────────────────────────────────────────────────── 30 Oct 2026 · 11:42 am ┐
│ R-1042 · Northwind Tech · terms v3                                                      │
│ ─────────────────────────────────────────────────────────────────────────────────────── │
│ To Riya Sharma         GL-000231, GL-000232   8 photos stored   Signed (typed) 11:40 am │
│ To Kabir Mehta         GL-000234, GL-000236   8 photos stored   Link sent, waiting      │
│ ─────────────────────────────────────────────────────────────────────────────────────── │
│ By Priya S at the desk                                       Contract PDF ↗  Photos ↗  │
└────────────────────────────────────────────────────────────────────────────────────────┘
[■ Awaiting acknowledgement] GL-000234, GL-000236: Kabir has not confirmed yet.
                                                                       [ ■ Back to R-1042 ]
```
For the workspace's first real handover the receipt adds: "You're set up. Next: print labels · invite your team · get the phone app" as quiet links, and an owner-only soft card (UX review moment A2) **outside** the receipt frame and only after it (DS-052: the receipt step is GP-S12, which is on the plan denylist, so the card is not allowed here. It moves to Home on the next visit instead; see SC-ONB-05).

"Share link" opens the browser's share sheet (or copies the link where the browser has none), so the desk can send the acknowledgement link to the recipient on WhatsApp. It is a one-way share of the same single-purpose link; Gearlivo reads no replies (H-33 #4, components §16). `CHANGES GP-S12` (adds Share and Copy next to the emailed link).

### States

| State | Design |
|---|---|
| Wrong laptop | Danger line naming scanned and expected serials; field stays focused (GP-046) |
| Missing required accessory | That laptop shows "Charger 65W is required. Needs operations to waive." with "Waive with reason" for operations (GP-012); others see the reason |
| Photos uploading | Per-photo stamp "Uploading" → "Stored"; Complete stays disabled until all are stored (GP-064) |
| Video required by policy | Complete disabled: "Your policy needs a video. Use your phone for this step." + "Use my phone" (GP-064) |
| One line not accepted | Receipt shows "3 handed over · 1 not accepted" with the reason and "Review" (GP-045) |
| Done on another device | Line shows "Handed over on another device" (GP-065) |
| Offline | Actions disabled "Needs connection"; "Use my phone" stays enabled |

**Interactions (4 laptops, 2 recipients, wedge scanner, typed names):** today ≈ 35 (entry 1, accessories 8, Next 1, photos 16, 4 acknowledgements × 2, Complete 1); redesign ≈ 31 (2 acknowledgements × 2). The bigger win is time: the customer signs once.

**Invariants kept:** every laptop is still scanned or entered with a reason; every custody movement is still one event per laptop with actor, recipient, time and proof (§5.1 #3); the web still never queues (GP-064); evidence rules are the same as mobile (GP-013).

---

## (d) Return at the desk + inspection review

### Today

The return step exists only on the phone (GP-S08 is mobile only). A customer who walks in with laptops needs a staff phone.

| # | Screen | Spec ID | Device |
|---|---|---|---|
| 1 | Rental detail → "Create COLLECT" | GP-S05 | web |
| 2 | Propose dialog (auto-approved, assigned) | SA-S03 / GP-021 | web |
| 3 | My actions | SA-S01 | phone |
| 4 | Action detail → Start | SA-S02 | phone |
| 5–7 | Return: scan in, accessories, moved to inspection | GP-S08 | phone |
| 8 | Inspection (per laptop) | GP-S09 | web |
| 9 | Finding review dialog (per AI finding) | EVD-S06 | web |
| 10 | Inspection of the second laptop | GP-S09 | web |

### Redesign: 5 screens, one device

| # | Screen | Marker |
|---|---|---|
| 1 | **Rental detail**: "Receive return" (primary when the rental is due within 7 days or overdue; secondary otherwise). It proposes a RETURN (auto-approved, `active_rental`), assigns it to me and starts it, exactly like GP-063 does for DELIVER | `CHANGES GP-S05` |
| 2 | **Counter return: check laptops** (new web screen): scan in + accessories received, same layout as handover step 2 | `NEW GP-S14` |
| 3 | **Return receipt**: "2 of 4 received. 2 still out." Missing items listed as discrepancies. Primary "Inspect now" | `NEW GP-S14` (done step) |
| 4 | **Inspection, laptop 1 of 2**: checklist and grade, before/after photos, human findings, AI panel with inline review, blockers, "Mark ready". A pager: "Next laptop to inspect" | `CHANGES GP-S09, EVD-S05, EVD-S06` |
| 5 | **Inspection, laptop 2 of 2** | same |

**Counter return: check laptops**
```
Rentals / R-1031 / Receive return
Receive return R-1031 · Northwind Tech · 4 laptops out · ▲ 3 days overdue
● Check laptops ─── ○ Receipt
┌ Scan ──────────────────────────────────────┐ ┌ Laptops (2 of 4 received) ─────────────────────┐
│ [ ⌖ │                           │ Webcam ] │ │ ✓ GL-000123  Charger (•) Came back ( ) Missing │
│ ✓ GL-000124 received. 2 of 4.              │ │ ✓ GL-000124  Charger ( ) Came back (•) Missing │
│ Can't scan? Enter serial instead           │ │      → Recorded as a discrepancy. No charge yet│
│                                            │ │ ○ GL-000125  still out                         │
│                                            │ │ ○ GL-000126  still out                         │
└────────────────────────────────────────────┘ └────────────────────────────────────────────────┘
──────────────────────────────────────────────────────────────────────────────────────────────────
[ Exit ]                                                         [ ■ Receive 2 laptops ]
```

**Inspection (web)**
```
Assets / GL-000124 / Inspection                                          Laptop 1 of 2 · Next ›
GL-000124  Dell Latitude 5440                                           [■ In inspection]
Back from R-1031 · Northwind Tech · received 30 Oct 11:58 am by Priya S
┌ Checks ─────────────────────────────────────┐ ┌ Photos: handover vs return ──────────────────┐
│ Powers on        (•) Pass ( ) Fail          │ │ [handover lid] [return lid]                  │
│ Screen           (•) Pass ( ) Fail          │ │ [handover back] [return back]   Compare all ›│
│ Keyboard         ( ) Pass (•) Fail          │ └──────────────────────────────────────────────┘
│ Grade  ( ) A  ( ) B  (•) C  ( ) D           │ ┌ ✦ AI suggestion: needs your review ─ ─ ─ ─ ─ ┐
├ Your findings ──────────────────────────────┤ │ Nothing changes until you confirm.           │
│ ▲ Keyboard: 2 keys missing        Confirmed │ │ ◇ Possible new damage: lid, top-left         │
│ [ Add finding ]                             │ │   [before][after]  Dismiss · Edit · Confirm  │
└─────────────────────────────────────────────┘ └ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘
Can't mark ready yet:
 • 1 open discrepancy: Charger 65W missing        Resolve ›
 • 1 AI suggestion not decided                    Review ↑
 • Inspection failed (Keyboard)                   Start repair ›
──────────────────────────────────────────────────────────────────────────────────────────────────
[ Save inspection ]                                              [ ■ Mark ready ] (disabled, reasons above)
```

### States

| State | Design |
|---|---|
| Partial return | Receipt: "2 of 4 received. 2 still out." Deposit for the 2 still out is untouched (GP-024) |
| Missing accessory | Becomes a typed discrepancy on save; no charge, no deposit change (GP-023) |
| Wrong laptop | "GL-000140 is not on this rental." (GP-022 `SERIAL_MISMATCH`) |
| AI running | "Checking photos…" in the panel; the human checklist works meanwhile |
| AI finding review | Inline at lg (frames side by side in the panel row), dialog below lg (EVD-S06) |
| Failed inspection | Laptop stays "In inspection"; "Start repair" goes to the repair path (GP-028) |
| Offline | Return actions disabled "Needs connection" with "Use my phone"; "Save inspection" also online on web; "Mark ready" online-only everywhere |

**Invariants kept:** a partial return completes nothing else and releases no deposit for unreturned laptops (§5.1 #6); "Mark ready" stays blocked by open discrepancies and undecided findings (GP-027, §5.1 #2); AI findings never count as decisions (GP-054, DS-023); every return is a custody event per laptop (§5.1 #3).

---

## (e) Extend

### Today

Entry from the due list or rental detail: GP-S06 or GP-S05 → EXN-S01 dialog → "Apply now" or "Propose" → if approval is needed, another person reviews in SA-S04. From a customer request: Home count → rental detail → EXN-S03 panel "Review" → EXN-S01 preset. **3 screens** from Home.

### Redesign: 2 screens

| # | Screen | Marker |
|---|---|---|
| 1 | **Home "Needs you" row**: "Extension requested · R-1042 · to 28 Feb · by Riya Sharma" [Review] | `CHANGES HOM-S01` (a row type for EXTEND requests, reusing SA-049's count) |
| 2 | **Change dates dialog** opens over Home, preset with the request. Quick picks for the date | `CHANGES EXN-S01` |

```
┌ Change dates · R-1042 · Northwind Tech ───────────────────────────────────────────────┐
│ Riya Sharma asked for 28 Feb 2027.                                                   │
│ New end date   (+1 week) (+1 month) (Till 28 Feb ✓) (Pick a date…)                    │
│                Dates are in India time                                               │
│ Laptops  [x] GL-000233  [x] GL-000241   GL-000250 returned 20 Jan                     │
│ ┌ Price change (estimated) ─────────────┐  ┌ Approval ───────────────────────────────┐ │
│ │ 2 laptops × 1 more month   + ₹3,000.00│  │ ✓ Applies now (your policy allows it)   │ │
│ │ Deposit is not changed here           │  └─────────────────────────────────────────┘ │
│ └───────────────────────────────────────┘                                              │
│ [ Decline request ]                                   [ Cancel ] [ ■ Extend to 28 Feb ] │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

- The primary names the outcome: "Extend to 28 Feb" (no approval) or "Ask approval to extend" (approval needed). Shortening keeps `ConfirmDangerous`.
- Conflict: inline per line, as in flow (b): "GL-000233 is reserved from 15 Feb (R-1051)." with "Extend the other laptop only" and "Swap GL-000233 for GL-000244".

**Interactions:** today ≈ 6 (open rental, Review, pick date 2–3, primary); redesign ≈ 4 (Review, one chip, primary).

**Invariants kept:** the approval preview is still only a preview (the server decides); a proposer cannot approve their own change (SA-025); the deposit is untouched; conflicts are re-checked on the server.

---

## (f) Charges, payments and balance

### The money panel (rental detail) and the statement

`CHANGES RF-S09` and `CHANGES RF-S04`: the same "ledger sum" layout in both, so owners learn one picture of money.

```
┌ Money ─────────────────────────────────────────────────────────────────────────────────┐
│ Due now                                                                 ₹1,20,000.00   │
│ = Billed ₹3,60,000.00 − Collected ₹2,40,000.00                                         │
│ ─────────────────────────────────────────────────────────────────────────────────────── │
│ Billed      Rent, 1–30 Nov · 4 laptops                        ₹1,20,000.00            │
│             Rent, 1–31 Oct · 4 laptops                        ₹1,20,000.00            │
│ Collected   12 Oct · UPI 447112345678                        −₹1,20,000.00            │
│ Estimated   Late fee, GL-000123, 3 days      ₹4,500.00 [◷ Estimated]  Propose charge ›│
│             (not in due until approved)                                               │
│ Scheduled   Rent, 1–31 Dec                    ₹1,20,000.00 [◷ Scheduled]               │
│ Deposit     Held ₹40,000.00 · not part of the balance                  Open deposit ›  │
│                                                                    [ Record payment ]  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
On the rental detail the button is `secondary` (the page's primary is the custody step). On the statement (RF-S04) "Record payment" is the page primary.

### (f1) Approve a charge from Home

Today: Home row "Review" → RF-S08 page → Approve and bill → back. **2 screens.**
Redesign: Home row "Review" opens RF-S08 as a **side sheet over Home** (the route stays for links). Approve → the sheet closes, the row leaves Home. **1 screen.** `CHANGES RF-S08, SA-S04` (same sheet pattern for action approvals).

```
                                         ┌ Late fee for R-1031 ─────────────────────────┐
  Home (dimmed)                          │ Proposed by Ravi, 30 Oct · policy v2          │
                                         │ GL-000123 returned 3 days late                │
                                         │ Estimate  ₹1,500 × 3 days        ₹4,500.00    │
                                         │ Proposed                         ₹4,500.00    │
                                         │ Evidence: return 30 Oct 11:58 ↗               │
                                         │ ───────────────────────────────────────────── │
                                         │ [ Reject ]               [ ■ Approve and bill ]│
                                         └───────────────────────────────────────────────┘
```
Proposer viewing: Approve replaced by "You proposed this. Another person must approve." Solo owner: Approve opens `ConfirmDangerous` with the required reason (WSP-053..055), and the decided charge shows "Self-approved" with icon and text.

### (f2) Record a payment

Today: rental detail → RF-S05 dialog: amount, method, reference, date, note → Record. **2 screens, ≈ 7 interactions.**
Redesign: same 2 screens, **≈ 4 interactions**: `CHANGES RF-S05`.

```
┌ Record payment · Northwind Tech · R-1031 ─────────────────────────────────┐
│ Amount        (Full due ₹1,20,000.00 ✓)  (Other amount)                    │
│ Method        [ UPI ] [ NEFT ] [ Cash ] [ Cheque ]                          │
│ UPI reference [ 447112345678 ]   12 digits, from the bank app               │
│ Received on   [ Today, 30 Oct ]                                             │
│ Note          Optional                                                      │
│ After this payment: ₹0.00 due                                              │
│                                         [ Cancel ] [ ■ Record ₹1,20,000.00 ]│
└────────────────────────────────────────────────────────────────────────────┘
```
- The amount defaults to "Full due" (one chip), so the common case is: method, reference, Record.
- The primary repeats the amount ("Record ₹1,20,000.00"): the user sees what they commit.
- Duplicate reference and overpayment prompts stay as specified (RF-S05).

### Reverse (unchanged count)

Statement row ⋯ → "Reverse payment" → `ConfirmDangerous` with the consequence in numbers and a typed reason. 2 screens. Not simplified on purpose.

**Invariants kept:** estimated amounts never enter "Due now" (H-18); deposits stay outside the balance; reversals are new entries (§5.1 #9); separation of duties stays (RF-026, RF-027); all money commands are online-only; no plan UI anywhere on money screens (DS-052).

---

## (g) Home for owner and operations

### Today (HOM-S01)

Owner: date line → 5 fleet tiles + reconciliation line → Needs you (6 rows) → Due back this week. Operations: Today strip → Needs you → Due back → fleet tiles. The first thing an owner can act on sits below the tiles.

### Redesign: exceptions first

`CHANGES HOM-S01`. Order for **both** roles: greeting and freshness → `PlanBanner` (owner only, one line) → **Needs you** → Today (operations) or Fleet (owner) → Due back this week. When Needs you is empty it collapses to one calm line, "Nothing needs you right now.", and the next block moves up.

**Owner (xl):** see [web-ia-and-layouts §3.5](web-ia-and-layouts.md#35-dashboard-home).

**Operations (xl):**
```
Good morning, Ravi                                         Tue 28 Oct · India time · Updated 10:42
┌ Needs you (3) ──────────────────────────────────────────────────────┐ ┌ Today ───────────────────┐
│ ▲ Overdue     R-1031 · Northwind Tech · 4 laptops · 3 days            │ │ Deliveries   6  › │
│                                              [ ■ Schedule pickup ]   │ │ Returns      3  › │
│ ◆ Approval    Replacement for GL-000088 · by Arjun      [ Review ]   │ │ Inspections  5  › │
│ ⧗ Extension   R-1042 · to 28 Feb · by Riya Sharma       [ Review ]   │ └───────────────────┘
│ Show all ›                                                           │
└──────────────────────────────────────────────────────────────────────┘
Due back this week
 3 Nov  R-1031 Northwind Tech   4 laptops   ▲ Overdue
 4 Nov  R-1037 Zephyr Labs      2 laptops
 Open due list ›
Fleet   212 available · 168 out · 19 in work · 7 overdue                     Open assets ›
```
- Only the top row's button is ink (HOM-S01 "one primary: the top row's action"). Other rows have `secondary` buttons.
- Approvals and extension requests open as **sheets over Home** (flows e, f1), so the owner never loses their place.
- Fleet numbers for operations shrink to one ledger line; owners keep the tiles.
- The reconciliation line stays and reads as a sum: "412 units = 212 available + 168 out + 19 in work + 13 not in fleet".

### States

| State | Design |
|---|---|
| First run | Checklist card replaces Needs you: "3 steps to your first rental" (see SC-ONB-03) |
| All clear | "Nothing needs you right now." (`EmptyState all-clear`) |
| Stale | "Updated 9:05. May be out of date." (warning icon) in the date line |
| Offline | Numbers kept; offline banner; row actions that are online-only show "Needs connection" |
| Owner, trial ending | `PlanBanner ending` (one line, not dismissible in `custody_safe` and `past_due`) |
| Warehouse, technician | HOM-S02 unchanged (they never see plan UI) |

**Invariants kept:** rows are derived at read time and cannot be dismissed, assigned or commented on (GP-051); no plan UI for field roles.

---

## Deliberately not simplified

| Kept as is | Why |
|---|---|
| Per-item accessory choice (no "All present" button) | Missing chargers are the most common discrepancy. A one-click "all present" would make the proof weaker exactly where it is most needed (DS `AccessoryChecklist`: never default to present) |
| Manual serial entry needs a reason | It is the audit trail for "label unreadable" (DS-026). We only make the reason one tap ("Label unreadable" first in the list), never automatic |
| `ConfirmDangerous` on reversals, cancel rental, shorten dates, self-approval | Money and custody are append-only; a mistaken click is a new event forever. The confirm states the consequence in numbers |
| Separate approver for charges and approval-needed actions | Separation of duties (§5.1 #5, RF-026). The solo-owner path keeps its reason and "Self-approved" mark |
| Import confirm and the "I have reviewed this" box when opening-handover rows exist | Opening handovers create custody facts for laptops already with customers (ONB-054) |
| Web never queues money, reservation or handover commands | Online-only by architecture (ADR-0004, GP-064). The web shows "Needs connection" and "Use my phone" instead of a queue |
| AI findings need one click each to confirm or dismiss | AI never commits (§6 PRD, DS-023). No "accept all AI findings" |
| Evidence count per laptop | Org policy (GP-013). We show the time cost up front instead of lowering the count |
| Rental creation on mobile | H-10. The field app does field work |
