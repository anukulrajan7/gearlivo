# Field app: mobile flows (v1)

- **Status:** Draft for founder review
- **Date:** 2026-10-30
- **Patterns used:** [mobile-ia-and-patterns.md](mobile-ia-and-patterns.md) (rule IDs T-, S-, C-, F- refer to it)
- **Spec edits needed:** [spec-change-list-mobile.md](spec-change-list-mobile.md) (change IDs like GP-C3)

Seven flows asked for, plus one added by founder decision H-33: (a) Today · (b) scan a laptop · (c) delivery handover · (d) collection and return · (e) inspection · (f) the outbox · (g) first sign-in on a new phone · (h) the owner approves on the phone.

**Founder decisions applied (H-33, 2026-10-30):** English + Hindi with a switch on first run; the job runner Home (Next job + full-width Scan); 56 dp controls; last 4 serial characters in large mono on every scan, with a running count; a fixed "?" in every flow header; every field job finishes on the phone; owners approve on the phone; quiet tone for normal states; one-way link sharing through the Android share sheet; the Finder-G logo. Wireframes are drawn in English; each must also pass a Hindi (`hi-IN`) check at 360 dp (patterns §12).

## How to read this file

**Phone frame.** Wireframes are drawn at 360 dp wide (compact, the main target). `[ Button ]` is a button, `( ◯ )` the shutter, `▣` a thumbnail, `◷ ✓✓ ⚠` the three sync states (§5.2 of the patterns file). The bottom band is the `PrimaryActionBar`; the tab bar shows only on tab roots.

**How taps are counted.** One count per tap on the screen: a button, an answer, a field focus (typing a field counts as one), a system dialog. Scans are counted apart. Waiting and reading count zero. "Today's spec" means the screens as written in the specs on 2026-10-30.

**Standard job used for counts** (unless a flow says otherwise): 1 laptop, 2 required accessories (charger, bag), 4 required photos, no video (v1), typed-name acknowledgement, all answers "OK". For delivery, a 20-laptop, one-recipient job is also counted.

## Summary of tap counts

| Flow | Today's spec | Redesign | Change |
|---|---|---|---|
| (a) Launch → first scan of the next job | 4 taps | **1 tap** | −75% |
| (b) Scan a laptop → start the right job for it | 7 taps + 2 scans (and a dead end on the way) | **2 taps + 1 scan** | −71% taps, −1 scan |
| (c) Delivery handover, 1 laptop | 27 taps | **13 taps** | −52% |
| (c) Delivery handover, 20 laptops, 1 recipient | 426 taps | **184 taps** | −57% |
| (d) Collection / return, 1 laptop | 23 taps | **10 taps** | −57% |
| (e) Inspection, 1 laptop, 8 checks | 27 taps | **17 taps** | −37% |
| (f) Fix a not-accepted change (remove it) | 5 taps | **3 taps** | −40% |
| (f) See what is waiting to sync | 2 taps | **1 tap** | −50% |
| (g) First sign-in with an invite (in-app and email-app taps) | 9 taps | **5 taps** (6 if the user switches language) | −44% |
| (h) Owner approves a deposit deduction | not possible on mobile (GP-S11 is web-only) | **2 taps** from Today | new: finishes on the phone |

The big savings come from five changes: start opens the work directly (no detail-page hop); the camera takes all photos of a unit in one session with auto-keep; one customer confirmation per recipient instead of per laptop; a scan carries into the job it belongs to; and the magic link on first sign-in.

---

## (a) Field Home: Today

**Who:** everyone on mobile; the content shown is the user's own work first.
**Screen IDs changed:** HOM-S02 (becomes "Today"; absorbs SA-S01 on mobile v1), HOM-S01 mobile (replaced by Today in v1), HOM-S04 mobile (not needed: chips filter in place), SHL-S01 (three-tab bar, full-width Scan button as Today's primary, sync pill, "?" help).

```
 ┌────────────────────────────────────┐
 │ Today · Thu 30 Oct  ◷ 3 waiting  ? │  sync pill → Waiting to send; ? help
 ├────────────────────────────────────┤
 │ ☁ Offline. Scans and handovers     │  OfflineBanner compact (offline only)
 │   save on this phone. What works? ▾│
 ├────────────────────────────────────┤
 │ ⚠ 1 change was not accepted     ›  │  Fix first (SA-049); colour = exception
 ├────────────────────────────────────┤
 │ Next job                           │  the job runner card
 │ ┌────────────────────────────────┐ │
 │ │ ⛟ Delivery · R-1042            │ │
 │ │ Northwind · 4 laptops · 3 pm   │ │
 │ │ 3 of 4 scanned                 │ │
 │ │ [ Continue                 › ] │ │  secondary (outline), 56 dp
 │ └────────────────────────────────┘ │
 │ [All 6] [Delivery 2] [Pickup 3]    │  count chips: count = rows (HOM-024)
 │ [Inspection 1]                     │
 │ Overdue                            │
 │ ⚠ Pickup · R-1031 Zephyr        ›  │  exception: tomato stamp
 │   4 laptops · 2 days overdue       │
 │ Today                              │
 │ ⛟ Delivery · R-1050 Helio       ›  │  normal: quiet ink
 │   10 laptops · 5 pm · 0 of 10      │
 │ Team today                         │
 │ ↩ Pickup · R-1040 · Meera       ›  │  read-only: someone else's job
 │ Counts include all work in your    │  scope line (HOM-025)
 │ workspace. Updated 2 min ago       │
 ├────────────────────────────────────┤
 │ [       ⌗  Scan a laptop       ]   │  the primary: full-width, 56 dp, ink
 ├────────────────────────────────────┤
 │    ▣ Today     ◷ Due     ≡ More    │  tab bar 64 dp; More badge (3)
 │                            (3)     │
 └────────────────────────────────────┘
```

**Steps**
1. Open the app. Today renders from the local database (HOM-027, CMD-041).
2. The primary is always **Scan a laptop** (full width, ink, 56 dp). The Next job card holds a secondary "Continue" (a flow is open) or "Start" (the first job the user may act on); with no job, the card is replaced by "No jobs for you today".
2a. In Hindi the same screen reads "आज", "अगला काम", "लैपटॉप स्कैन करें"; serials, counts and times stay in Latin digits. Rows grow to the Devanagari line height; nothing truncates.
3. Tapping a job row opens that job's flow if it is mine (sends `action.start` when the job is `assigned`), or a read-only job view if it is someone else's.
4. Chips filter the list in place.

**States**

| State | What shows |
|---|---|
| First sync not done | Skeleton plus "Getting your jobs ready · 23 of 40" (SHL-050, HOM-029). No counts |
| No jobs | "No jobs for you today." plus "Updated 2 min ago". The Scan button still works |
| Offline | Banner; last numbers with "Updated 2 h ago" (HOM-028); online-only rows replaced by "Some items need a connection: Mark ready" (HOM-030) |
| Stale | `StaleLabel` under the list |
| Job queued | Row chip "◷ Saved on this phone" and the last confirmed state (CMD-016) |

**Taps, launch → scanning the next delivery**

| Today's spec | Redesign |
|---|---|
| Home "Start DELIVER R-1042" (opens SA-S02) 1 · SA-S02 "Start" 1 · "Scan out" (open step) 1 · preflight screen 1 = **4** | "Start" in the Next job card 1 (sends `action.start`, opens step 1 with the camera live and the preflight line on top) = **1**. Or: Scan a laptop of that job (flow b) |

**Offline:** every step works. `action.start` queues (SA-039); the job shows "◷ Started · saved on this phone" until synced.

---

## (b) Scan a laptop → what can I do with it

**Who:** anyone with `asset.read` (technician: assigned scope).
**Screen IDs changed:** CAT-S07 (mobile: becomes the field "scan result" with the job for this laptop), SHL-S13 (QR links land on the same result), CAT-S02 mobile (not shown in v1).

```
 ┌──────────────────────────────────┐   ┌──────────────────────────────────┐
 │ ✕ Scan a laptop     ☀ Torch   ?  │   │ ✕                              ? │  last 4 serial, mono 24 sp
 │ ┌──────────────────────────────┐ │   │ ┌──────────────────────────────┐ │
 │ │                              │ │   │ │ …3192                        │ │
 │ │      ┌──────────────┐        │ │   │ │ GL-000126 · Latitude 5440    │ │
 │ │      │   QR frame   │        │ │   │ └──────────────────────────────┘ │
 │ │      └──────────────┘        │ │   │ [■ Reserved] for R-1042          │  stamp + plain words
 │ │ Point at the QR label        │ │   │ In the warehouse · Northwind     │
 │ └──────────────────────────────┘ │   │                                  │
 │                                  │   │ On your delivery today           │
 │ [ Type serial instead ]          │   │ ⛟ Delivery · R-1042 · 3 pm       │
 │                                  │   │   3 of 4 laptops scanned         │
 │                                  │   ├──────────────────────────────────┤
 │                                  │   │ [  Hand over this laptop     › ] │  the one primary
 └──────────────────────────────────┘   └──────────────────────────────────┘
```

**What the scan shows (H-33, F14):** the last 4 serial characters in 24 sp mono, the business ID and model under it, a haptic tick and the tone, and a ~150 ms hold before anything else moves.

**The "what you can do now" rule.** The result shows the laptop's state and custodian (CAT-034 order), then **one** primary chosen from the user's own open jobs on this laptop:

| Laptop is… | And the user has… | Primary |
|---|---|---|
| reserved, on a DELIVER | that DELIVER assigned or executing | "Hand over this laptop" |
| out, on a COLLECT or RETURN | that job assigned or executing | "Receive this laptop" |
| in inspection | an INSPECT assigned | "Inspect this laptop" |
| anything else | no open job on it | none. Text: "Not on your jobs today." and the state line ("With Riya Sharma · due 3 Nov") |
| not found | — | "We can't find this code. Check the label or type the serial." (CAT-029, neutral) |

**Scan carry.** When the user taps "Hand over this laptop" (or "Receive"), the app sends `action.start` if needed, opens the flow, and records **this** laptop as the first scan of the batch (`handover.scanOut` / `return.scanIn`, method `scan`) without asking to scan it again (change GP-C6). Lookup itself records nothing (CAT-030); the record is made by the explicit tap.

**Taps**

| Today's spec | Redesign |
|---|---|
| Header Scan (top right) 1 · scan · CAT-S02 opens · "Open rental" 1 · GP-S05 is read-only with no way to start (dead end) · Actions tab 1 · row 1 · Start 1 · Scan out 1 · preflight 1 · scan the same laptop again = **7 taps + 2 scans** | Scan a laptop 1 · scan · "Hand over this laptop" 1 = **2 taps + 1 scan** |

**Offline:** lookup works on the local replica (CAT-028). Starting and the carried scan queue.

---

## (c) Delivery handover

**Who:** owner, operations, warehouse on an assigned DELIVER (GP-S07).
**Screen IDs changed:** GP-S07 (5 steps → 4: Scan · Check each laptop · Customer confirms · Receipt), EVD-S01 (guided camera session), EVD-S02 (auto-keep, no Keep step), SA-S02 (skipped on the way in; reachable as "Job details").
**Offline-capable commands used:** `action.start`, `handover.scanOut`, `handover.recordCondition`, `evidence.capture`, `handover.complete` (one per line), `handover.acknowledgeOnDevice`.

### Step 1 of 4 · Scan

```
 ┌────────────────────────────────────┐
 │ ← Delivery R-1042  ◷ 2 waiting  ?  │
 │ Step 1 of 4: Scan laptops          │  WizardSteps compact
 │ ⏱ 4 photos each · about 1 min      │  preflight line (GP-068, EVD-030)
 │   each · storage OK                │
 │ ┌────────────────────────────────┐ │
 │ │         camera (40%)           │ │  continuous by default (GP-067)
 │ └────────────────────────────────┘ │
 │ ✓ …3192 · Latitude 5440 · 3 of 4   │  last 4 serial large + model + count
 │ ✗ Wrong laptop. GL-000140 is not   │
 │   on this delivery. Scan GL-000126.│
 │ ○ GL-000126  Waiting           ›   │  waiting first
 │ ✓ GL-000123  Scanned               │
 │ ✓ GL-000124  Scanned               │
 │ ✓ GL-000125  Scanned               │
 │ [ Type serial instead ]            │  secondary, above the bar
 ├────────────────────────────────────┤
 │ [   Next: check 4 laptops    › ]   │  disabled until 1 scanned
 └────────────────────────────────────┘
```
After the last expected laptop the camera closes itself, announces "4 of 4 scanned", and moves to step 2 (GP-067). The user can also go on with only some scanned; the unscanned ones stay "Waiting".

### Step 2 of 4 · Check each laptop (per laptop, three short screens)

```
 2a · Accessories                        2b · Photos (guided camera, always dark)
 ┌──────────────────────────────────┐   ┌──────────────────────────────────┐
 │ ← Delivery R-1042                │   │ ✕        Left ports      ☀ Torch │
 │ Step 2 of 4 · Laptop 1 of 4      │   │ ● ● ◐ ○                   3 of 4 │
 │ ┌──────────────────────────────┐ │   │                                  │
 │ │ GL-000123                    │ │   │    ┌ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┐         │
 │ └──────────────────────────────┘ │   │    │  laptop left side │         │
 │ Is each item packed?             │   │    └ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘         │
 │ Charger 65W                      │   │ ☾ Too dark. [ Turn on torch ]    │
 │ [ ✓ Packed  ] [ ✗ Missing   ]    │   │                                  │
 │ Laptop bag                       │   │ [▣][▣]       ( ◯ )        [↺]    │
 │ [ ✓ Packed  ] [ ✗ Missing   ]    │   │ Saved on this phone · Retake     │
 ├──────────────────────────────────┤   │                                  │
 │ [   Next: take 4 photos    › ]   │   └──────────────────────────────────┘
 └──────────────────────────────────┘
 after photo 4 the camera closes: "4 of 4 photos · Saved on this phone"

 2c · Condition (one question)
 ┌──────────────────────────────────┐
 │ ← Delivery R-1042                │
 │ Step 2 of 4 · Laptop 1 of 4      │
 │ How does GL-000123 look?         │
 │ [ A · Like new                 ] │  56 dp choices, words not letters
 │ [ B · Minor marks              ] │
 │ [ C · Visible wear             ] │
 │ [ D · Damaged                  ] │
 │ ▣▣▣▣ 4 photos · saved       ›    │  tap to review or retake
 ├──────────────────────────────────┤
 │ [   Next: laptop 2 of 4     › ]  │  last laptop: "Next: customer confirms"
 └──────────────────────────────────┘
```
- Answers use the shared `AccessoryChecklist` control with the handover words "Packed / Missing" (nothing selected at start). The "Next" on 2a opens the camera directly (C-1, C-8). The org's condition checklist (GP-013) is the grade plus the guided photos.
- A required accessory marked "Missing": warehouse sees "Charger is required. Ask operations to waive it." and that laptop cannot complete (GP-012); operations sees "Waive with reason" (choice list). The other laptops go on.

### Step 3 of 4 · Customer confirms (once per recipient)

```
 ┌────────────────────────────────────┐
 │ ← Delivery R-1042                ? │
 │ Step 3 of 4: Customer confirms     │
 │ Hand the phone to Riya Sharma.     │
 │ I received these 4 laptops:        │
 │ …3192 · …0871 · …5520 · …7714      │  last 4 serials, mono
 │ with: ✓ Charger 65W ✓ Laptop bag   │
 │ Your full name                     │
 │ [ Riya Sharma                  ]   │  typed by the recipient; never pre-filled
 │ [ Draw signature instead ]         │  equal method (GP-047)
 │ Customer not here?                 │  components §16 share-link pattern
 │ [ Share link ]  [ Copy link ]      │  OS share sheet, one-way (H-33)
 │ Works once, until 6 Nov. Share     │
 │ it only with Riya.                 │
 ├────────────────────────────────────┤
 │ [  I received these 4 laptops  ]   │  the button is the confirmation
 └────────────────────────────────────┘
```
- Laptops are grouped by their recipient (GP-S02 assigns one per line). One confirmation per recipient sends **one `handover.acknowledgeOnDevice` per line**, each with the same signer name and method, and each line keeps its own custody movement (GP-016, GP-019). Change GP-C3.
- The name is never pre-filled. The button itself is the confirmation; there is no extra checkbox (change DS-C4).
- Drawn path: name field plus canvas, same button.
- **Customer not here?** The shared share-link pattern ([components §16](components.md#16-share-link-pattern-not-a-new-composite)): "Share link" issues the `handover_ack` link (`link.issue`, online-only, GP-017) and opens the **Android share sheet** (WhatsApp, SMS, email); "Copy link" is the fallback; a line names the recipient and the expiry. It is one-way (H-33): the app never reads replies and shows no thread. The laptop then shows "Waiting for the customer to confirm" (derived label `awaiting acknowledgement`) until the recipient confirms on the link page (GP-S10). Offline, issuing a new link is disabled with "Needs connection" (an already issued link can still be shared); the on-phone confirmation always works. Change GP-C5.

### Step 4 of 4 · Receipt (honest)

```
 Offline                                  Back online, a minute later
 ┌──────────────────────────────────┐   ┌──────────────────────────────────┐
 │ Delivery R-1042 · Receipt        │   │ Delivery R-1042 · Receipt        │
 │ Step 4 of 4: Receipt             │   │ Step 4 of 4: Receipt             │
 │ ◷ 4 waiting · 0 synced           │   │ ✓✓ 3 synced · ⚠ 1 not accepted   │
 │ Not sent yet. They send by       │   │                                  │
 │ themselves when there is signal. │   │                                  │
 │ GL-000123 ◷ Saved on this phone  │   │ GL-000123 ✓✓ With Riya Sharma    │
 │ GL-000124 ◷ Saved on this phone  │   │ GL-000124 ✓✓ With Riya Sharma    │
 │ GL-000125 ◷ Saved on this phone  │   │ GL-000125 ✓✓ With Riya Sharma    │
 │ GL-000126 ◷ Saved on this phone  │   │ GL-000126 ⚠ Not accepted: the    │
 │ Riya Sharma confirmed (typed)    │   │   office changed the job [Review]│
 ├──────────────────────────────────┤   ├──────────────────────────────────┤
 │ [        Back to Today         ] │   │ [        Back to Today         ] │
 └──────────────────────────────────┘   └──────────────────────────────────┘
```
This is the shared **receipt** card (design-language §1). Never "4 handed over" while queued (GP-048, rule S-1; change GP-C7).

**Taps (1 laptop)**

| Part | Today's spec | Redesign |
|---|---|---|
| Get to scanning | 4 (Home Start, SA-S02 Start, Scan out, preflight) | 1 |
| Leave the scan step | 1 (Next) | 0 (auto after the last laptop) |
| Accessories | 2 + Next 1 = 3 | 2 + Next 1 = 3 |
| Condition | grade 1 + 4 × (Capture, shutter, Keep) 12 + Next 1 = 14 | photos 4 (camera opens from Next) + grade 1 + Next 1 = 6 |
| Acknowledge | "Type full name instead" 1 + name 1 + confirm checkbox 1 + Confirm 1 = 4 | name 1 + "I received" 1 = 2 |
| Finish | 1 | 1 ("Back to Today") |
| **Total** | **27** | **13** |

**20 laptops, one recipient:** today 4 + 1 + 20 × (3 + 14) + 20 × 4 + 1 = **426**. Redesign 1 + 0 + 20 × (3 + 6) + 2 + 1 = **184**. Any retake adds 1 tap per photo in both versions.

**Offline at each step:** step 1 scans are saved before feedback (GP-044); step 2 answers and photos save locally (`captured`); step 3 queues the acknowledgements; step 4 shows "Saved on this phone". Every step works with no signal. If the app is killed, Today shows "Continue: Delivery R-1042 · Laptop 2 of 4" and reopens on that screen (GP-044).

---

## (d) Collection and return

**Who:** owner, operations, warehouse on an assigned COLLECT or RETURN (GP-S08).
**Screen IDs changed:** GP-S08 (3 steps: Scan in · Check each laptop · Receipt with problems to check), EVD-S01 and EVD-S02 (as in c).
**Assumption for counts:** the organization requires 4 return photos (EVD-001 lists return capture; GP-S08 does not show it as a step today, so it is counted as a separate capture visit).

```
 Step 2 · Accessories back                Step 3 · Receipt
 ┌──────────────────────────────────┐   ┌──────────────────────────────────┐
 │ ← Pickup R-1031                  │   │ Pickup R-1031 · Receipt          │
 │ Step 2 of 3 · Laptop 1 of 1      │   │ Step 3 of 3: Receipt             │
 │ ┌──────────────────────────────┐ │   │ ◷ 1 waiting                      │
 │ │ GL-000123                    │ │   │ GL-000123 ◷ Saved on this phone  │
 │ └──────────────────────────────┘ │   │   Goes to inspection after sync  │
 │ Did these come back?             │   │ Problems to check                │
 │ Charger 65W (given 2 Nov)        │   │ ▌⚠ Charger 65W missing           │
 │ [ ✓ Came back ] [ ✗ Missing  ]   │   │ ▌  The office will check it.     │
 │ Laptop bag (given 2 Nov)         │   │ ▌  No charge is made.            │
 │ [ ✓ Came back ] [ ✗ Missing  ]   │   │ 2 of 3 laptops back · 1 still out│
 ├──────────────────────────────────┤   ├──────────────────────────────────┤
 │ [   Next: take 4 photos    › ]   │   │ [        Back to Today         ] │
 └──────────────────────────────────┘   └──────────────────────────────────┘
```

**Steps**
1. **Scan in** (continuous by default, like delivery; change GP-C8). Wrong laptop: same pattern as delivery. A laptop already returned: "GL-000123 is already back" (`gp.return.alreadyIn`).
2. **Check each laptop:** accessories against what was given at dispatch, then the guided photos.
3. **Receipt:** each missing item is an `accessory_missing` discrepancy (GP-023), listed as "Problems to check" with "No charge is made". Partial returns: "2 of 3 laptops back · 1 still out" (GP-024). Damage is judged at inspection (GP-S09); the return photos are the "after" set.

**Taps (1 laptop)**

| Today's spec | Redesign |
|---|---|
| Home Start 1 · SA-S02 Start 1 · Scan in 1 · preflight 1 · open scan 1 · Next 1 · accessories 2 · Next 1 · photos 4 × 3 = 12 · Next 1 · Done 1 = **23** | Start 1 · scan (auto-close) 0 · accessories 2 · Next (opens camera) 1 · photos 4 · Next 1 · Back to Today 1 = **10** |

From a scan (flow b): Scan a laptop 1 + "Receive this laptop" 1, and the scan step is already done.

**Offline:** all steps (GP-S08 "works fully offline"). The discrepancy is created by the server when `return.recordAccessories` syncs, so offline the receipt says "Problems to check (sent with the return)" and the row chip shows "◷ Saved on this phone". The laptop shows "With customer · ◷ Return saved on this phone" until synced (CMD-016), not "In inspection".

---

## (e) Inspection

**Who:** owner, operations, technician on an assigned INSPECT (GP-S09, mobile).
**Screen IDs changed:** GP-S09 mobile (a short wizard: Checks · What's wrong? (only if needed) · Photos · Grade and save · Result), EVD-S01 and EVD-S02 (as in c).
**Assumption for counts:** 8 checks, all pass, 4 photos, then Mark ready while online.

```
 1 · Checks                               5 · Result
 ┌──────────────────────────────────┐   ┌──────────────────────────────────┐
 │ ← Inspect GL-000118              │   │ Inspect GL-000118                │
 │ Step 1 of 4: Checks              │   │ ◷ Inspection saved on this phone │
 │ Answer each one · 5 of 8         │   │ Result: passed · Grade B         │
 │ Powers on                        │   │                                  │
 │ [ ✓ Pass ]       [ ✗ Fail ]      │   │ Mark ready to rent?              │
 │ Screen: no lines or spots        │   │ Blockers: none                   │
 │ [ ✓ Pass ]       [ ✗ Fail ]      │   │                                  │
 │ Keyboard and trackpad            │   │ Offline variant: button disabled,│
 │ [ ✓ Pass ]       [ ✗ Fail ]      │   │ "Needs connection. It will be on │
 │ …                                │   │ Today when you're back online."  │
 │ Next is off: answer 3 more       │   │                                  │
 ├──────────────────────────────────┤   ├──────────────────────────────────┤
 │ [   Next: take 4 photos    › ]   │   │ [      Mark ready to rent      ] │  online-only
 └──────────────────────────────────┘   └──────────────────────────────────┘
```

**Steps**
1. **Checks:** Pass / Fail per check, nothing pre-filled (F-2).
2. **What's wrong?** (only for failed checks): one screen per failed check, a choice list of finding types; no free text (F-3). Each becomes an `undecided` finding (GP-026).
3. **Photos:** the guided camera (C-1).
4. **Grade and save:** "How does it look?" A–D in words; the primary is "Save inspection" (`inspection.record`, offline-capable).
5. **Result:** passed and online → "Mark ready to rent" (`inspection.markReady`, online-only). Blockers are listed as text (GP-054). Offline → the disabled button with "Needs connection", and the job stays on Today; once online, Today shows "2 laptops passed inspection · Mark ready" (change HOM-C5).

**Taps**

| Today's spec | Redesign |
|---|---|
| row 1 · SA-S02 Start 1 · Open step 1 · preflight 1 · 8 checks · grade 1 · photos 12 · Record inspection 1 · Mark ready 1 = **27** | Start 1 · 8 checks · Next 1 · photos 4 (camera opens from Next) · grade 1 · Save 1 · Mark ready 1 = **17** |

**Offline:** steps 1–4 work and queue. Mark ready says honestly that it needs a connection (DS-034). A technician never sees an AI panel in v1 (AI is cut).

---

## (f) The outbox: what is waiting, and fixing a not-accepted change

**Who:** everyone (own items).
**Screen IDs changed:** CMD-S02 (title and section copy; reached from the sync pill), CMD-S03 (v1 actions "Open the job" and "Remove from phone"), EVD-S03 (stays a section of CMD-S02, SHL-051). Commands-and-sync is **Approved**: the changes here are copy and navigation only, flagged in the change list (CMD-C1…C3).

```
 Waiting to send (CMD-S02)                Not accepted (CMD-S03)
 ┌──────────────────────────────────┐   ┌──────────────────────────────────┐
 │ ← Waiting to send                │   │ ← Not accepted                   │
 │ ☁ Offline. Scans and handovers   │   │ ⚠ Not accepted                   │
 │   save on this phone. What works?│   │ The office changed this job      │
 │ Not accepted (1)                 │   │ after you started it. The office │
 │ ▌⚠ Handover · GL-000126       ›  │   │ has a record of GL-000126 to     │
 │ ▌  Delivery R-1042 · 2 h ago     │   │ check. Your photos are kept.     │
 │ ▌  Not accepted: job changed     │   │                                  │
 │ Waiting to send (3)              │   │ What you did                     │
 │   Delivery R-1042                │   │ Handover · Delivery R-1042       │
 │   ◷ Handover · GL-000123  40 min │   │ GL-000126 · saved 2 h ago        │
 │   ◷ Handover · GL-000124  40 min │   │ Charger ✓ · Bag ✓ · 4 photos     │
 │   ◷ Photos (4)            40 min │   │                                  │
 │ Uploads                          │   │ [ Remove from phone ]            │  danger, above the bar
 │   ▣ 4 photos · Waiting for Wi-Fi │   │                                  │
 │   [ Upload now on mobile data ]  │   │                                  │
 │ Last synced 2 h ago              │   │                                  │
 ├──────────────────────────────────┤   ├──────────────────────────────────┤
 │ [ Sync now ]  Needs connection   │   │ [       Open the job        › ]  │  primary
 └──────────────────────────────────┘   └──────────────────────────────────┘
```

**Steps (fix)**
1. Tap the Today row "1 change was not accepted" (or the sync pill, or More → Waiting to send).
2. Read what happened (reason copy from the CMD error registry) and what it means for the laptop.
3. Choose:
   - **Open the job** (shown only while the job is open and in scope): goes to the flow; redoing the step creates a **new** command with a new `command_id`. The old item leaves the list only after the new one is saved (the CMD-042 rule, without prefill, because CMD-042 is v1.x).
   - **Remove from phone**: `ConfirmDangerous` names the change and the laptop (CMD-043). If the server already recorded the physical fact as a discrepancy (CMD-022), the copy says so instead of "won't be recorded" (change CMD-C2).
4. When the record is gone or out of scope: type, age and reason only, and "Remove from phone" as the only action (CMD-039).

**Taps**

| Task | Today's spec | Redesign |
|---|---|---|
| See what is waiting | More 1 · Unsynced changes 1 = **2** | Sync pill 1 = **1** |
| Remove a not-accepted change | More 1 · Unsynced changes 1 · row 1 · Discard 1 · confirm 1 = **5** | Today row 1 · Remove from phone 1 · confirm 1 = **3** |
| Redo the step | not possible in v1 (Edit and resubmit is v1.x) | Today row 1 · Open the job 1 = **2**, then the step |

**Offline:** the list works fully (CMD-S02). "Sync now" is disabled with "Needs connection". Removing works offline.

**Conflict cases** follow the table in the patterns file §5.4: same facts on two phones → both "Synced", no error; different facts → "Not accepted" with "The office has a record of GL-000126 to check".

---

## (g) First sign-in on a new phone

**Who:** a warehouse or technician user who was invited by email.
**Screen IDs changed:** WSP-S01 (mobile copy, language switch, lockup), WSP-S02 ("Open email app"; the magic link as the main path; auto-verify on the 6th digit), WSP-S04 on mobile (invite-first; no "create workspace" on mobile v1), SHL-S01 first-sync state (SHL-050), new SHL-S15 "This phone" (camera, sounds, Wi-Fi uploads).

```
 1 · Sign in                  2 · Check your email         3 · Join
 ┌──────────────────────────┐  ┌──────────────────────────┐  ┌──────────────────────────┐
 │ [G] Gearlivo             │  │ ← Back                   │  │ You're invited           │
 │ [ English ] [ हिन्दी  ]  │  │ Check your email         │  │ ┌────────────────────┐   │
 │                          │  │ We sent a sign-in link   │  │ │ Acme Rentals       │   │
 │ Your work email          │  │ and a code to            │  │ │ Role: Warehouse    │   │
 │ [ ravi@acme.in         ] │  │ ravi@acme.in             │  │ │ Invited by Anil    │   │
 │ Needs internet for       │  │ [ Open email app      ]  │  │ └────────────────────┘   │
 │ first sign-in.           │  │ Or type the code:        │  │ Not you? Use a           │
 │                          │  │ [ _ _ _ _ _ _ ]          │  │ different email          │
 ├──────────────────────────┤  │ Resend in 0:42           │  │                          │
 │ [  Send sign-in link  ]  │  ├──────────────────────────┤  ├──────────────────────────┤
 └──────────────────────────┘  │ (checks on 6th digit)    │  │ [ Join Acme Rentals   ]  │
                               └──────────────────────────┘  └──────────────────────────┘

 4 · Getting ready (first sync)           5 · Today, first time
 ┌──────────────────────────┐                 ┌──────────────────────────┐
 │ Getting your jobs ready  │                 │ Today · Thu 30 Oct  ✓✓   │
 │ ▓▓▓▓▓▓▓░░░  23 of 40     │                 │ ✓ Ready to work offline  │
 │ Keep the app open and    │                 │   Scans, deliveries,     │
 │ stay on signal.          │                 │   returns and photos     │
 │ Offline: "Paused.        │                 │   work without signal.   │
 │ Waiting for signal."     │                 │ Today                    │
 └──────────────────────────┘                 │ ⛟ Delivery · R-1042  ›   │
                                              └──────────────────────────┘
```

**Steps**
1. Open the app → Sign in, with the horizontal Finder-G lockup on top. Language: **English | हिन्दी** as two 56 dp buttons, preselected from the phone's language (H-33); switching is one tap and changes the screen at once. Email field is focused, keyboard `email-address`.
2. "Send sign-in link" sends the code email, which also carries the magic link (`/auth/link/:token`, WSP-S02 route). "Open email app" opens the mail app.
3. Tapping the link in the email opens Gearlivo through the App Link and signs in. Typing the code works too and verifies on the 6th digit (no Verify tap).
4. With a pending invite and no membership: **Join {org}** is the only primary (WSP-S05 behaviour). With no invite: "There is no workspace for ravi@acme.in. Ask your owner to invite this email." and "Use a different email". Creating a workspace is web-only in v1 (change WSP-C2).
5. First sync with progress. The app does **not** promise offline work until the first full checkpoint (HOM-029, SHL-050). Then Today shows "✓ Ready to work offline" once, inline (no tap needed).
6. The camera permission is asked by the system the first time the user scans or takes a photo. If denied, the scan sheet opens on manual entry and the camera screen explains (EVD-018).

**Taps (in Gearlivo and the email app)**

| Today's spec | Redesign |
|---|---|
| email field 1 · Send code 1 · switch to email app 1 · open the message 1 · switch back 1 · code field 1 · Verify 1 · WSP-S04 shows "Create workspace" with an invite card · Join on the card 1 · (Terms tick 1 when needed, not counted) = **8–9** (counted 9) | Send sign-in link 1 · Open email app 1 · open the message 1 · tap "Sign in" link 1 · Join 1 = **5** |

**Offline at each step:** steps 1–4 need a connection, and each says so ("Needs internet for first sign-in"). Step 5 can pause and resume; it shows "Paused. Waiting for signal." and never shows partial counts as final.

---

## (h) The owner approves on the phone

**Who:** owner (and operations where the approval policy allows, not the proposer; HOM-013, SA-025, GP-031).
**Screen IDs changed:** HOM-S02 / Today ("Needs your approval" section), SA-S04 on mobile (already M and W; kept in v1), new mobile approval sheet for a deposit deduction (proposed **GP-S13**, the approval part of GP-S11; change GP-C12).

```
 1 · Today: Needs your approval        2 · Approve deposit deduction
 ┌──────────────────────────────────┐   ┌──────────────────────────────────┐
 │ Today · Thu 30 Oct   ✓✓ Synced  ?│   │ ← Deposit deduction             ?│
 │ Needs your approval              │   │ R-1031 · Zephyr Labs             │
 │ ◆ Deposit deduction · R-1031    ›│   │ Deduct ₹1,200.00 from deposit    │
 │   ₹1,200 · proposed by Meera     │   │ Deposit held ₹10,000.00          │
 │ ◆ Replacement · GL-000118       ›│   │ Reason: Charger 65W missing      │
 │   needs approval (policy v3)     │   │ Linked: problem to check (return)│
 │ Next job                         │   │ Proposed by Meera · 30 Oct 11 am │
 │ …                                │   │                                  │
 ├──────────────────────────────────┤   │ [ Reject ]                       │
 │ [       ⌗  Scan a laptop       ] │   ├──────────────────────────────────┤
 └──────────────────────────────────┘   │ [     Approve ₹1,200.00       ]  │
                                        └──────────────────────────────────┘
```

**Steps**
1. Today shows "Needs your approval" rows for things this user may approve (HOM-013). Online-only: offline the rows are left out and "Some items need a connection: approvals" shows (HOM-030).
2. Tap a row. Deposit deduction → GP-S13 sheet: amount, deposit held (shown apart, design-language §4.5), reason, the linked problem or finding, who proposed it and when. Action approval → SA-S04 as specified.
3. "Approve ₹1,200.00" (the button names the amount, research principle 6). "Reject" is an outline button in the content, away from the primary, and opens `ConfirmDangerous` with a reason code (SA-058).
4. Solo owner (WSP-053): Approve opens `ConfirmDangerous` with the required reason, 10 to 200 characters (GP-055). The proposer who is not a solo owner sees `DisabledReason` "Another person must approve" (GP-055).

**Taps:** today's spec has no mobile path (GP-S11 is web-only), so the owner must find a computer. Redesign: row 1 · Approve 1 = **2 taps**, online.
**Offline:** approval needs a connection (`deposit.adjust.approve`, `action.approve` are online-only). The button is disabled with "Needs connection"; nothing is queued.
**Money:** shown only to the owner and to roles with `finance.read` for that rental (SA-054), with `MoneyAmount`, exact paise, en-IN grouping.

---

## Cross-flow notes

- **Focus mode.** In every flow the tab bar hides and the header shows the step and the sync pill (T-4). Back never loses work; leaving a flow puts "Continue" on Today.
- **Job details.** SA-S02 is still there: "Job details" in the flow header opens it (timeline, notes, assignee). It is no longer a stop on the way in.
- **No new commands, states, permissions or error codes** are needed by any flow. Every change is a screen, a step order, copy, or a navigation path. Two changes need a careful review because they touch custody evidence: GP-C3 (one confirmation per recipient) and GP-C6 (scan carry). Both keep one command and one movement per line.
