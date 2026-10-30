# Field app: mobile IA and patterns

- **Status:** Draft for founder review
- **Date:** 2026-10-30
- **Owner:** mobile product design (field app)
- **Scope:** the React Native CLI staff app in **v1**: scan, delivery handover, collection and return, inspection, the due list, the outbox, and (H-33) approvals for the owner. Rentals, assets, customers, settings and reports stay web-only in v1 ([cto-review §8.6](../strategy/cto-review.md#86-re-estimate-with-full-architecture--ship-mode), cut 1; H-10).
- **Founder decisions applied:** H-31 (Ink + Indigo) and **H-33** (2026-10-30: English + Hindi field app, job runner model, quiet tone, one-way share sheet, Finder-G logo).
- **Research:** [product-design.md](../research/product-design.md) (finding IDs F-nn cited inline).
- **Companion:** [flows-mobile.md](flows-mobile.md) (wireframes and tap counts) · [spec-change-list-mobile.md](spec-change-list-mobile.md) (the spec edits this design needs)
- **Builds on:** [app-shell](../specs/app-shell/spec.md) · [design-system](../specs/design-system/spec.md) · [commands-and-sync](../specs/commands-and-sync/spec.md) §6 (Approved) · [rental-golden-path](../specs/rental-golden-path/spec.md) §6 · [evidence-video-ai](../specs/evidence-video-ai/spec.md) §6 · [smart-actions](../specs/smart-actions/spec.md) §6 · [home-and-reports](../specs/home-and-reports/spec.md) §6 · [ux-review](../strategy/ux-review.md) §4 · [react-native standards](../standards/react-native.md) · ADR-0015 and ADR-0016 amendments
- **Shared design language:** [design-language.md](design-language.md) ("the ledger") and [components.md](components.md) by the lead product designer. This file applies them to the field app. Where it differs, §14 lists the conflict and a recommendation.

This file does not change a spec. Every change it needs is listed, with its reason, in the spec-change list.

---

## 0. Who we design for, and the one idea

**The person.** Ravi is a warehouse hand in a godown in Hyderabad. He has a ₹9,000 Android phone (3 GB RAM, 6.5" screen, 360 × 800 dp), a cracked screen protector and a weak signal. He holds a laptop in one hand and the phone in the other. He reads English slowly and prefers Telugu. He uses WhatsApp, PhonePe and maybe Khatabook every day. He has never used "enterprise software" and does not want to.

**The one idea: the field ledger.** This is the shared "ledger" language ([design-language §1](design-language.md#1-the-idea-in-one-paragraph-the-ledger)) carried into a godown. The app should feel like a good paper delivery book, not like software. Each laptop is a **serial plate**: its ID in large mono type, its state in plain words, and the one thing to do next. Colour is kept for state, so a problem is the loudest thing on the screen. Ink on sand reads in sunlight. One big button sits under the thumb. Nothing on the screen pretends: "Saved on this phone" never looks like "Done".

**The design direction, in practice** (the palette and fonts are fixed by ADR-0015 and DS-009; character comes from how we use them):

| Element | Choice | Why |
|---|---|---|
| Serial plate | Business ID in JetBrains Mono `mono-lg` (17 sp, design-language §3.4) in rows, and **24 sp** (`text-2xl`, research F15) on the scan result and the unit card of a flow, set on a `sunken` plate with a 1 px `border`, with the model name and "Serial …3192" (last 4 of the maker serial) under it | "The serial is the hero" (design-language §1). Numbers are the anchor for low-literacy readers (research F14, F17). The worker compares it with the sticker |
| Ink weight | Primary buttons are solid ink (sand 12) with sand 1 text, 16:1 | Strongest contrast we have. Reads in sun |
| State | State **stamps** (squared, icon + word, design-language §1). On a tint, the word is role step 12 and the icon role step 11 (DSC-04): colour marks, dark words speak | Status text in tomato 11 on tomato 3 measures 4.33:1 (fails AA). Step 12 words pass with a wide margin (§11.3) |
| Camera screens | Always dark, whatever the theme | Preview colours stay true; overlays read on top |
| Motion | One moment only: the shared **settle** (a scanned or completed row tints `success-subtle` and fades back in 600 ms, `duration-settle`), together with the haptic. Nothing else moves except sheets and the native stack transition | Low-end phones, and motion must not carry meaning (DS-011, design-language §3.6) |

---

## 1. Mobile information architecture (v1)

**Founder decisions applied (H-33, 2026-10-30):** English + Hindi in the field app at launch; the **job runner** model (Home opens on "Next job" with a full-width Scan button; 56 dp controls; primary at the bottom; dangerous actions away from the thumb; model + last 4 serial characters in large mono on scan; a running count; a fixed "?" help; every field job finishes on the phone; owners approve on the phone); quiet tone for normal states; one-way link sharing through the Android share sheet; the Finder-G logo and `app-icon-*.svg`.

### 1.1 Principles

1. **A job runner, not an admin.** The app answers "what is my next job, and what do I do with this laptop?" It does not try to be the web admin on a small screen.
2. **Scan is the way in.** Picking up a laptop and scanning it is the fastest way to the right job.
3. **Fewer places.** Three tabs at most, two for a technician.
4. **Finish where you started.** Every field job finishes on the phone. The owner can approve on the phone. No "continue on the web" inside a job (research F24, principle 9).
5. **Flows are full screen.** Inside a handover, return or inspection, the tab bar hides. The bottom of the screen belongs to the one primary button.

### 1.2 Tabs per role

The spec's mobile frame (SHL-001) has Home, Assets, Rentals, Actions, More. In v1, Assets and Rentals have no field job (no asset or rental screens on mobile, cto-review §8.6), and Home and "My actions" show the same work twice (HOM-S02 "Next" and SA-S01). The v1 bar is:

| Tab | **Today** | **Due** | **More** |
|---|---|---|---|
| What it is | The job runner Home: Next job, the full-width Scan button, my jobs, things to fix, approvals for those who may approve (merges HOM-S02 and SA-S01) | The due and overdue list (GP-S06, read-only) | Waiting to send (CMD-S02, with Uploads), This phone, Profile and language, Help, Sign out |
| Gate | always | `rental.read` | always |
| owner | ● | ● | ● |
| operations | ● | ● | ● |
| warehouse | ● | ● | ● |
| technician | ● | — | ● |
| **Tab count** | | | **3** (owner, operations, warehouse) · **2** (technician) |

```
 ┌────────────────────────────────────┐
 │ Today · Thu 30 Oct   ✓✓ Synced   ? │  header: sync pill, help
 │                                    │
 │  Next job card · my jobs · fix     │  content (quiet rows)
 │                                    │
 ├────────────────────────────────────┤
 │ [        ⌗  Scan a laptop        ] │  full-width Scan button, 56 dp,
 ├────────────────────────────────────┤  the primary of Today
 │    ▣ Today      ◷ Due      ≡ More  │  tab bar 64 dp, icon + label;
 │                            (3)     │  More badge = waiting count
 └────────────────────────────────────┘
 Technician:     ▣ Today       ≡ More
```

- **Scan on Today is the primary.** The full-width Scan button (the SHL-004 / HOM-046 "Scan dock") is the one ink button on Today, directly above the tab bar. Start buttons inside the Next job card are secondary (outline). This keeps one primary per screen and only **two** bottom bands (Scan 56 + tab bar 64), instead of the three in the Wave 7 layout (Start bar + Scan dock + tab bar). Scanning any laptop of the next job also starts it (flow b), so the two ways in lead to the same place.
- **Scan elsewhere.** On the Due tab, a 48 dp Scan icon sits in the header (SHL-004 header control). Inside flows, scanning is part of the step. The Scan button hides while the keyboard is open.
- **Familiar:** bottom navigation with three labelled icons and one big scan action is what Ravi knows from UPI and billing apps (research §3.1).
- **Search.** No search icon in v1 (SHL-052 is v1.x). Scan, plus "type the last 4 of the serial" in the sheet, is the field search.
- **Badge.** More keeps the only badge: the count of waiting and not-accepted changes (SHL-011, CMD-045).
- **Owner and operations** get the same Today, plus a **Needs your approval** section when they may approve something (HOM-013): action approvals (SA-S04, already M and W) and deposit deductions (a mobile approval sheet, change GP-C12). Approvals are online-only and show money with `MoneyAmount`. Fleet tiles and reports stay on the web.

### 1.3 Today: the job runner Home

Today is the Home slot (SHL-021) and the "My actions" list of the signed-in user. Content, top to bottom:

1. **Header:** "Today" and the date (org timezone), the **sync pill** (§5.2, opens Waiting to send), and "?" help.
2. **Fix first** (only when it applies): one row per not-accepted change (SA-049), and, while online, "2 laptops passed inspection. Mark ready" (new derived row, change HOM-C5). Offline, that row follows HOM-030: it is left out and "Some items need a connection: Mark ready" shows instead. Derived rows have no dismiss and no unread state (HOM-008).
3. **Needs your approval** (owner and operations who may approve; online-only rows, HOM-030 offline rule).
4. **Next job** card: the open flow ("Continue: Delivery R-1042 · 3 of 4 scanned") or the first job I may act on ("Delivery R-1042 · Northwind · 4 laptops · 3 pm"), with a secondary "Start" (or "Continue") button. Starting sends `action.start` on that tap; starting is never implicit (SA-040).
5. **My jobs:** grouped **Overdue · Today · Later** (SA-047). Each row: type icon and word, the rental, the customer short name, due time, and a running count ("0 of 4"). Normal rows use the `quiet` stamp (ink word, muted icon, no tint; DSC-13); colour appears only on exceptions: overdue, not accepted, blocked, needs approval (H-33 quiet tone; research change #1).
6. **Filter chips** with counts: All · Delivery · Pickup · Inspection. They replace the HOM-S02 tiles: each count equals the rows it shows (HOM-024), and the chip filters in place (the "tap a count, get the list" pattern users know from IndiaMART, research §3.1).
7. **Team today** (warehouse, owner, operations; read-only): jobs assigned to others, "Assigned to Meera".
8. The scope line (HOM-025), small, at the end.

**Primary action:** the full-width **Scan a laptop** button.

### 1.4 What the app does not have

No create button (H-10, SA-047). No bell, inbox, feed or chat (SHL-016). No board view (DS-043). No reading of replies to a shared link (H-33: sharing is one-way). No money for warehouse or technician; owner and operations see money only inside approvals.

### 1.5 Brand on the phone

- Launcher: the Android adaptive icon from `docs/brand/app-icon-background.svg`, `app-icon-foreground.svg` and `app-icon-monochrome.svg` (Android 13+ themed icon). Finder-G mark, ink background.
- Splash: the stacked lockup (`logo-lockup-stacked.svg`, dark variant in dark theme) on `background`, static, shown only while the database opens. No animation.
- Sign-in: the horizontal lockup, 24 dp high, above the form (design-language §6). No logo inside the app chrome; the header shows the screen title.

---

## 2. The thumb-zone layout

### 2.1 Zones on a 360 × 640 dp screen (compact is the main target, ux-review §4.4)

```
 ┌────────────────────────────────────┐  0
 │ HARD   header: back, title, sync, ?│      info, back arrow, help
 ├────────────────────────────────────┤  56
 │ OK     offline banner (compact)    │      2 lines max
 │        content: read, scroll       │
 │        lists, cards, serial plates │
 │ EASY   secondary actions           │  ~420  "Type serial instead", "Retake"
 │        (above the bar, not in ⋯)   │
 ├────────────────────────────────────┤  ~504
 │ EASY   primary, 56 dp, full width  │      Scan (Today) or the flow step
 ├────────────────────────────────────┤  ~576
 │ EASY   tab bar (tab roots only)    │      hidden inside flows
 └────────────────────────────────────┘  640
```

Dangerous actions ("Remove from phone", "Missing", "Fail") never sit next to the primary button. They live in the content area, at least 64 dp above the bar, as outline buttons (research F13; H-33).

### 2.2 Rules

| # | Rule |
|---|---|
| T-1 | One primary action per screen, always at the bottom (DS-027), 56 dp tall (`control-xl`), full width, ink fill, verb + object ("Hand over 4 laptops", not "Submit"). On Today the primary is "Scan a laptop"; in flows it is the `PrimaryActionBar`. |
| T-2 | Secondary actions sit **above** the bar as 48 dp outline or text buttons, never in an overflow menu (ux-review §4.1). At most two. |
| T-3 | Dangerous actions (discard a change, leave with unsaved local work) are never in the bar. They live in a sheet behind a secondary button and use `ConfirmDangerous` (DS-029). |
| T-4 | Inside a flow (handover, return, inspection, scan sheet, camera) the tab bar hides. The flow header shows "Step n of N: name" and a back arrow; back never loses saved work. |
| T-5 | Every **action control** in the field app is 56 dp tall (H-33). Icon-only header controls (back, "?", torch) are at least 48 × 48 dp. 8 dp between targets. Rows are at least 64 dp because field rows carry two lines. |
| T-6 | Choices people make often (Packed / Missing, Pass / Fail, grade A–D) are big segmented buttons, at least 56 dp tall, spread across the full width, never small checkboxes. |
| T-7 | The keyboard hides the tab bar and the Scan button; the `PrimaryActionBar` rides above the keyboard so the next step is still one thumb away. |
| T-8 | Safe-area insets and the Android gesture bar are added below the bar, never taken from it. |

---

## 3. Gestures

Keep gestures few and never required. Every gesture has a visible button that does the same thing.

| Gesture | Use | Visible alternative |
|---|---|---|
| Tap | Everything | — |
| Android back (button or edge swipe) | Go back one step in a flow; close a sheet | The header back arrow |
| Pull to refresh | Ask to sync now on Today, Due and Unsynced changes | "Sync now" in the sync sheet (online only) |
| Drag down on a sheet | Close the sheet | "Close" button in the sheet |
| Draw | Signature only | "Type full name instead" is equal and one tap away (DS-024, GP-047) |
| Pinch | Zoom a photo preview | Not needed for any decision |
| Volume-down key | Optional shutter on the camera screen (glove-friendly) | The 72 dp on-screen shutter |

**Not used:** swipe-to-act on rows (easy to trigger by mistake, hidden), long-press for anything that matters (hard to discover on touch, DS Appendix D), shake, double-tap, multi-finger gestures.

---

## 4. Feedback patterns

### 4.1 The rule

**Text always. Haptic and sound add to the text; they never replace it** (DS-025, GP-046). Feedback appears **where the eye already is**: on the row, in the sheet, under the field. Toasts are for nothing that matters.

### 4.2 Haptics (Android `HapticFeedbackConstants`, iOS later)

| Event | Pattern | Text shown |
|---|---|---|
| Scan accepted | One short tick (`CONFIRM`) | "✓ …3192 · Latitude 5440 · 3 of 4": the last 4 serial characters in large mono, the model, the running count (H-33, F14) |
| Already scanned | One very light tick (`CLOCK_TICK`) | "GL-000125 is already scanned" (not an error) |
| Wrong unit / not found | Two strong pulses (`REJECT`) | "✗ Wrong laptop. GL-000140 is not on this delivery. Scan GL-000126." |
| Step saved | None | Inline "Saved on this phone" |
| Not accepted (rejected) | None at upload time (it may happen in the background); the row and Today show it | "Not accepted: {reason}" |

Haptics follow the system setting. Users can turn them off in More → This phone.

### 4.3 Sound

- Scan sounds are **on by default** in scan sheets (godowns are noisy and eyes are on the laptop), off everywhere else.
- Two tones only: a short high "accepted" tone and a low double "wrong" tone. They differ in pitch **and** rhythm, so they are clear to people who cannot hear pitch well.
- One switch in More → This phone: "Scan sounds". Silent mode on the phone wins.

### 4.4 Toast, inline or sheet

| Use | Pattern | Example |
|---|---|---|
| State of a record or command | **Inline** `StatusChip` on the row and the header (never a toast; DS Appendix D toast policy, ux-review §4.2) | "◷ Saved on this phone" under GL-000126 |
| Result of a scan | **Inline** in the sheet's result row, plus a polite announcement | "✓ GL-000125 · 3 of 4" |
| Field error | **Inline** under the field, plus an error summary when the step is submitted (DS-044) | "Type the customer's full name" |
| Blocking problem in a flow | **Inline** card above the primary button, the primary disabled with `DisabledReason` | "Charger is required. Ask operations to waive it." |
| Short, non-essential confirmation | **Toast**, 3 s, bottom, above the bar, never covering the primary | "Link copied" |
| A decision with consequences | **Sheet** (`ConfirmDangerous`) | "Remove this change from the phone?" |
| Connection changed | **Banner** (`OfflineBanner` `compact`, DS-056) | "Offline. Scans and handovers save on this phone." |

Live regions: every inline status change is announced once, politely, merged within 1 s (CMD-036). The scan sheet announces each result.

---

## 5. Offline and sync patterns

### 5.1 The promise

> **The field commands work without signal. The app never says a thing is done until the server has it.**

v1 offline-capable commands (cto-review §8.6): `action.start`, `handover.scanOut`, `handover.recordCondition`, `handover.complete`, `handover.acknowledgeOnDevice`, `return.scanIn`, `return.recordAccessories`, `inspection.record`, `evidence.capture`. Everything else is online-only and shows "Needs connection" (DS-034, STD-RN-10). In the field app that means: **Mark ready**, **Sign in**, **approvals** (owner, operations) and **issuing a share link** (`link.issue`, online-only).

### 5.2 Three states, shown the same way everywhere

The four CMD-014 statuses map to what the field worker sees. Labels are copy proposals (the enum values do not change; see the change list, CMD-C1).

| CMD-014 status | Icon | Label on a row (proposed copy) | Meaning in plain words |
|---|---|---|---|
| `pending` | static ◌ (spinner unless reduced motion) | "Saving…" | Waiting for the server right now (online only) |
| `queued` | ◷ clock | **"Saved on this phone"** | Safe on this phone. Not sent yet. Not done yet |
| `synced` | ✓✓ double check | **"Synced"** | The office has it. This is the only "done" |
| `rejected` | ⚠ triangle | **"Not accepted: {reason}"** | The server said no. Open it to see what to do |

**Per item.** Every unit row in a flow, every job row on Today and every outbox row shows its own chip. A queued handover shows the **last server-confirmed** state plus the marker (CMD-016, GP-048): "In warehouse · ◷ Handover saved on this phone". It never says "Handed over" or "With customer" until `synced`.

**Globally.** One **sync pill** in the Today header and in every flow header (it is the mobile form of SHL-026):

| Pill | When |
|---|---|
| ✓✓ All synced | Queue empty, online |
| ↻ Sending 3… | Online, uploading |
| ◷ 3 waiting | Offline or waiting, nothing rejected |
| ⚠ 1 not accepted | At least one rejected (wins over the others) |
| 🔒 Sign in to send | Session expired; work still saves (CMD-019) |

Tapping the pill opens Unsynced changes (CMD-S02). The More badge shows the same count (CMD-045).

**Never fake success.** Specific rules:

| # | Rule |
|---|---|
| S-1 | The end of a flow says "Saved on this phone" when anything is queued. "Done" appears only for lines that are `synced`. The handover receipt (the shared "receipt" card, design-language §1) reads "◷ 4 waiting · 0 synced", each laptop "Saved on this phone", then updates live (change GP-C7). |
| S-2 | No success sound or haptic for a command being queued. The scan tick confirms the **scan was read and saved locally** (GP-044), and its text says so. |
| S-3 | `synced` shows for 3 s on a row, then the row leaves the outbox (CMD-S02 states). On a record it stays as plain state ("With Riya Sharma"). |
| S-4 | A photo is "Saved on this phone" until `stored`, then "Uploaded". Only `stored` evidence counts (EVD-016); a step waiting for photos says "Waiting for 2 photos to upload" on the job row (EVD-028). |
| S-5 | Counts never fill gaps with guesses. While offline, Today keeps the last synced numbers with "Updated 2 h ago" (HOM-028, `StaleLabel`). |

### 5.3 The offline banner

The `compact` banner (DS-056): "Offline. Scans and handovers save on this phone." plus "What works?". The disclosure reads: "Works offline: scan, deliver, collect, return, inspect, photos. Needs connection: mark ready, sign in, first setup." On reconnect: "Back online. Sending 3 changes…", then "All synced" for 2 s (CMD-047).

### 5.4 What happens on conflict

| Situation | What the server does (spec) | What the worker sees |
|---|---|---|
| Two phones hand over the same laptop with the same facts | One movement; the second gets the original result (GP-043) | Both show "Synced". No error |
| Same laptop, **different** facts (other person, other time) | Rejected `INVALID_TRANSITION`; a custody discrepancy is created (GP-043, CMD-022) | "Not accepted: someone else already recorded this laptop. The office has been told." Photos are kept. Actions: "Open the job", "Remove from phone" |
| The rental was cancelled or the job reassigned while offline | Rejected (`INVALID_TRANSITION`, `FORBIDDEN`, `STALE_STATE`); physical facts become a discrepancy (CMD-022, SA-041) | "Not accepted: this job was changed in the office. The office has been told about the laptop." |
| Saved too long ago | `COMMAND_EXPIRED`, discrepancy for physical facts (CMD-023) | "Not accepted: saved too long ago. The office has been told." |
| A later step depends on a rejected one | Each per-line command stands alone (GP-045) | The other lines still sync; only the failed line shows the reason and "Review" |

The worker never resolves a conflict by editing data. The physical fact is kept on the server as a discrepancy for operations (CMD-022); the worker's choices are "Open the job" (redo the step with a **new** command, when the job is still open) or "Remove from phone" (`ConfirmDangerous`, CMD-043). "Edit and resubmit" (CMD-042) is v1.x.

### 5.5 Session, update, sign-out

- **Session expired:** a sheet "Sign in again to send your 3 saved changes" over the current screen; work keeps saving meanwhile (CMD-048). Dismissed → pill "🔒 Sign in to send".
- **Update required:** blocking screen "Update Gearlivo to send your 3 saved changes. They are safe on this phone." One button "Update app" (CMD-049). No discard.
- **Sign out with saved changes:** "Sync now" first; "Sign out and delete 3 changes" only after a second confirm that repeats the count (CMD-050).

---

## 6. Camera and capture patterns

v1 captures **photos only** (video is cut, cto-review §8.6). The video rules at the end are for v1.x.

### 6.1 Before the camera: the preflight line

Shown once, at the top of the first step of a handover, return or inspection, before the first scan (EVD-030, GP-068). It is a line, not a screen, so it costs no tap:

```
 ⏱ 4 photos per laptop · about 1 min each · storage OK
```

If storage is short: "⚠ 310 MB free. This job needs about 120 MB. Photos still work." (EVD-020; in v1 there is no video to block). Wi-Fi-only uploads, when on: "Photos upload on Wi-Fi" (EVD-021).

### 6.2 The guided camera

One camera session takes **all** the photos of one unit in order. The worker does not go back to a checklist between photos.

```
 ┌────────────────────────────────────┐   always dark
 │ ✕            Left ports     ☀ Torch│   item name; torch toggle (48 dp)
 │ ● ● ◐ ○                     3 of 4 │   progress dots + text
 │                                    │
 │      ┌ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┐       │   angle silhouette (laptop left side)
 │      │   ▭▭▭  ▭  ▭         │        │
 │      └ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘       │
 │ ┌────────────────────────────────┐ │
 │ │ ☾ Too dark. [ Turn on torch ]  │ │   EVD-023 hint, one-tap torch
 │ └────────────────────────────────┘ │
 │ [▣][▣]           ( ◯ )        [↺]  │   last thumbs · shutter 72 dp · retake last
 │  Gallery                           │   only where the org allows it (EVD-019)
 └────────────────────────────────────┘
```

| # | Rule |
|---|---|
| C-1 | **Auto-keep, easy retake.** After the shutter, the photo is kept and the overlay moves to the next angle. The new thumbnail shows "Saved on this phone · Retake" for 3 s, and "↺ Retake last" stays on screen. Tapping any thumbnail opens it full size with "Retake". This replaces the Keep tap per photo of EVD-S02 (change EVD-C2). |
| C-2 | **Guidance overlay.** A silhouette per angle (lid, screen on, keyboard, left ports, right ports, bottom, serial label, charger and bag; EVD-001), plus the item name in words. |
| C-3 | **Serial label:** the overlay says "Tap the label to focus" and shows a small frame (ux-review §4.3). |
| C-4 | **Low light:** the hint has a one-tap "Turn on torch"; after one tap it reads "Torch is on" and does not repeat (EVD-023). The torch toggle at the top stays. Capture is never blocked by darkness. |
| C-5 | **Torch remembers** within one camera session and turns off when the camera closes (battery). |
| C-6 | **Permission denied:** one sentence ("Gearlivo needs the camera to photograph the laptop"), "Open settings", "Choose from gallery" (only where allowed), and the checklist progress is kept (EVD-018). |
| C-7 | **Portrait first.** Photos work in portrait. Landscape is allowed, never required (EVD-022 is v1.x for rotation normalisation). |
| C-8 | **Done means done locally.** After the last angle the camera closes itself and the unit shows "4 of 4 photos · Saved on this phone". |
| C-9 | **Never upload silently on mobile data** when Wi-Fi-only is on; show "Waiting for Wi-Fi" and the per-file "Upload now on mobile data" in Uploads (EVD-021). |
| C-10 | **v1.x video:** 720p default, 30–45 s cap with a visible countdown, landscape suggested (ux-review §4.3). |

### 6.3 Storage and files

Photos are scaled to 1600 px long edge and stripped of location before upload (EVD-003, STD-RN-28). On the phone, lists show 160 px thumbnails only (§10). If the phone runs out of space mid-job, the camera says so before the shutter, not after.

---

## 7. Scanning patterns

### 7.1 The sheet

`ScanSheet` is a full-height sheet with the camera at the top 45% (40% on compact, GP-S07 §6.7) and the results below. Codes: the camera detects **QR only** (the opaque Gearlivo QR, H-12), which is faster and more reliable on cheap cameras (research F14). A value is accepted only after the same value is read in consecutive frames. Typed input (business ID, asset tag, serial, last 4) is resolved in the CAT-028 order.

On a lookup success the sheet holds for about **150 ms** on the result (model name and the serial plate in large mono, with haptic and sound) before it moves on, so the user sees what was captured (research F14).

### 7.2 Modes

| Mode | Opened from | Behaviour |
|---|---|---|
| **Lookup** (`single`) | The Scan button on Today (or the Due header icon) | One scan opens the **scan result** (flows-mobile flow b). Records nothing (CAT-030) |
| **Batch** (`continuous`) | Step 1 of a delivery or return | Opens by default (GP-067). Each scan is saved locally, then gives feedback (GP-044). The sheet closes itself after the last expected laptop: "4 of 4 scanned" |

### 7.3 Results in a batch

```
 ✓ …3192  Latitude 5440 · 3 of 4      accepted (tick + tone + settle)
   GL-000125                           last 4 serial in large mono, model, count
 GL-000125 is already scanned         duplicate (light tick, no error)
 ✗ Wrong laptop. GL-000140 is not     wrong unit (two pulses + low tone;
   on this delivery. Scan GL-000126.   names scanned and expected; sheet stays open)
 ? We can't find this code.           not found (neutral; no hint about
   Check the label or type the serial.  other organizations, CAT-029)
```

Below the results, the **expected list**: every laptop of the job with "✓ Scanned" or "○ Waiting", waiting ones first. Tapping a waiting row offers "Type serial instead" for that row.

### 7.4 Manual entry fallback

Always visible as a 48 dp button under the camera: **"Type serial instead"** (DS-026). For TalkBack users it is first in focus order.

1. A numeric-first field: "Last 4 characters of the serial" (ux-review §4.1). Matches appear as compact cards with the serial plate.
2. In batch mode a manual pick needs a reason (DS-026). It is **one tap, not free text**: the confirm button itself reads "Label can't be scanned · use GL-000126", which records the GP-011 reason `label unreadable` and movement method `manual`. No new reason values are added. Lookup needs no reason (CAT-030).
3. If the camera is denied, the sheet opens straight on manual entry (STD-RN-27).

### 7.5 Wrong serial handling

The SDK checks locally first (GP-010). A wrong laptop is **never** added to the job. The text names both laptops. The sheet stays open so the worker just scans the right one. The server checks again; if it still disagrees after sync, the line is "Not accepted" with `SERIAL_MISMATCH` copy.

---

## 8. Form patterns

| # | Rule |
|---|---|
| F-1 | **One question per screen** when the answer changes what comes next, or when the question needs full attention: condition grade, the customer's confirmation, "What's wrong?" on a failed check. |
| F-2 | **One list per screen** when the questions have the same shape: accessories (Packed / Missing at handover, Came back / Missing at return), inspection checks (Pass / Fail). Each row needs an explicit answer; nothing is pre-filled (DS AccessoryChecklist). |
| F-3 | **No free text where a choice works.** Reasons, grades, findings and manual-scan reasons are choices. The only free text in v1 field flows is the recipient's typed name, and the optional observation note (SA-043, 500 characters). |
| F-4 | **Big inputs:** 56 dp tall, 18 sp text, label above (never placeholder-only), the right keyboard (`email-address`, `number-pad`, `name` with `autoCapitalize="words"`). |
| F-5 | **Grades in words:** "A · Like new", "B · Minor marks", "C · Visible wear", "D · Damaged". Never letters alone. |
| F-6 | **Next is disabled with a reason**, not hidden: "Answer 1 more item" (`DisabledReason`, DS-028). |
| F-7 | **Back keeps answers.** Leaving a flow keeps every answer and photo (GP-044); Today shows "Continue". |
| F-8 | **Errors** are tied to their field and summarised at the top on submit, with focus moved to the summary (DS-044). |

---

## 9. Error and recovery

| Problem | Where it shows | Recovery offered | Never |
|---|---|---|---|
| Wrong or unknown scan | Scan sheet result row | Scan again; Type serial instead | Close the sheet; add the wrong laptop |
| Missing required answer | Inline under the list; Next disabled with reason | Answer it | Hide the Next button |
| Required accessory not given | Inline card | Warehouse: "Ask operations to waive it" (`DisabledReason`). Operations: "Waive with reason" (choices) (GP-012) | Let the handover complete |
| Camera denied | Camera screen | Open settings; Gallery (where allowed); manual for scan | Block the whole flow |
| Low storage | Preflight line, again before the shutter | Free space hint; photos that fit still work | Lose taken photos |
| App killed or phone restarted | Today "Continue" row | Resume on the same step with every scan restored (GP-044) | Ask to scan again |
| Command not accepted | Row chip, Today "Fix first", outbox, More badge | Open the job; Remove from phone (CMD-043) | Drop it silently (CMD-015) |
| Upload failed / expired / integrity | Uploads section | Retry upload; Take again (DS-032) | Show it as proof |
| Screen failed to load | `ErrorState` | "Try again", "Go to Today", and "Your saved work is safe" | Show a stack trace |
| Session expired | Sheet | Sign in; keep working meanwhile | Clear the queue |
| Update required | Blocking screen | Update app | Offer discard |

Error copy follows one shape: **what happened · what it means for the laptop · what to do**. Example: "Not accepted. This rental was cancelled in the office. The office has been told about GL-000126. [Open the job] [Remove from phone]".

---

## 10. Low-end device performance budgets

**Reference phone:** Android 10+, 2–3 GB RAM, 360 × 640 dp, mid-range 2020 SoC (ux-review §4.4). Measured in release builds only (STD-RN-02).

| Budget | Target | Source / note |
|---|---|---|
| Cold start to Today usable | ≤ 2.5 s (p95); Today content ≤ 300 ms after the DB opens | HOM-027 (300 ms with 5,000 units, 500 open actions) |
| Warm start | ≤ 1 s | |
| Status and count from the local queue | before any network call | CMD-041 |
| Scan → feedback | ≤ 300 ms p95, including the local save | CAT-028; GP-044 (save before feedback) |
| Scan sheet open (camera live) | ≤ 800 ms; keep the camera warm inside a batch | vision-camera spike |
| Camera shutter → next angle | ≤ 500 ms | auto-keep (C-1) |
| Lists | FlashList for every data list; light memoised rows; no `ScrollView` + `map` | STD-RN-12, CMD-040 (200+ rows, 500 ms first render, 60 fps) |
| Row height | fixed minimum (64 dp), grows with text, never fixed max | DS-040 |
| Thumbnails in lists | 160 px long edge, ~15 KB, decoded at display size | |
| Upload size | 1600 px long edge, JPEG quality ~0.8, ~300–500 KB | EVD-003 |
| Photos in memory | Never decode full size in a list; one full-size image at a time | |
| App download size | ≤ 30 MB. Fonts at launch: Inter 400/500/600, JetBrains Mono 500, Noto Sans Devanagari 400/600 (H-33). Other Noto scripts added with each language in v1.x | ux-review §4.4, ADR-0016, design-language §3.4 |
| Animations | Transform and opacity only, ≤ 200 ms, native driver; no blur, no large shadows, static skeletons on lists | STD-RN-04, DS-011, ux-review §4.4 |
| Battery | Camera `isActive` only while focused; torch off when the camera closes | STD-RN-26 |

---

## 11. Accessibility

### 11.1 TalkBack

- Every control has role, label and state (STD-RN-18). Rows are one focus target: "Delivery, R-1042, Northwind, due 3 pm, 0 of 4 scanned".
- Status changes are announced once, politely; merged within 1 s (CMD-036). Scan results are announced ("Accepted GL-000125, 3 of 4").
- The camera viewfinder is hidden from TalkBack with an announced instruction; "Type serial instead" is first in focus order (DS ScanSheet).
- Steps announce "Step 2 of 4: Accessories" and move focus to the step heading (GP-053).
- The signature has the typed-name path, equal and first for screen-reader users (DS-024).
- Release check: TalkBack run on one low-end phone each release (STD-RN-21).

### 11.2 Font scaling to 200%

- Respect system font scale everywhere except the scan-frame overlay text (DS Appendix C.1).
- At 200%: rows grow; serial plates wrap to two lines rather than truncate; tab labels wrap to two lines (max 10 English characters, so "Today", "Due", "More", "Scan" are short); the `PrimaryActionBar` label wraps to two lines and the bar grows; the step header shows "2 of 4" and moves the step name below.
- A state label never truncates (DS C.1).

### 11.3 Contrast outdoors

Measured with the Ink + Indigo values (ADR-0015 amendment):

| Pair | Ratio | Field use |
|---|---|---|
| Ink sand 12 on sand 1 | **16.0 : 1** | All key text: serials, button text, job rows (AAA) |
| sand 1 on ink (primary button) | **16.0 : 1** | Primary button (AAA) |
| Ink on sand 3 (serial plate) | **14.3 : 1** | Serial plate (AAA) |
| Muted sand 11 on sand 1 | 5.9 : 1 | Secondary lines only (AA, not AAA). Never for a state, a serial or an instruction |
| Amber 12 on amber 9 | 7.2 : 1 | Warning fill (AAA) |
| Grass 11 on grass 3 | 4.54 : 1 | Barely AA. Not used for words: DSC-04 puts step 12 words on the tint |
| Tomato 11 on tomato 3 | **4.33 : 1** | **Fails AA for normal text.** Fixed by the lead designer's DSC-04 (step 12 words, step 11 icon); the field app adopts it |

Rules: light theme is the field default outdoors (dark theme follows the system setting, but camera screens are always dark); **state words are role step 12 on the tint, or white on a step 11 solid stamp**, colour is on the icon and the stamp (DSC-04); body text is at least 16 sp, key text 18 sp; no thin weights (400 minimum, 600 for labels on plates).

---

## 12. Language

- **English + Hindi at launch** (H-33). A language switch on first run (the sign-in screen, flow g) and in More → Profile and language. Default: Hindi when the phone's language is Hindi, otherwise English. The other five languages of H-24 follow in v1.x. Every string is a copy key, so each new language is a translation job, not a redesign.
- **Devanagari layout rules:** Noto Sans Devanagari 400 and 600 are bundled (design-language §3.4); line height `lh-devanagari` ×1.6 (16 sp → 28, 24 sp → 40); no letter-spacing, no case transforms (DS-059); every row, button, stamp and tab grows with the text (DS-040). Hindi labels are often 20–40% longer than English: tab labels may wrap to two lines, buttons wrap rather than truncate, and the step header moves the step name below "2 of 4" when it does not fit.
- **Keep in English inside Hindi** (a glossary to test with real staff, research F19): laptop, charger, serial, QR, OTP, GST. Serials, IDs, counts, times and money stay in **Latin digits** in both languages (ADR-0016).
- **Every visual must be checked in Hindi.** The wireframes in flows-mobile.md are drawn in English at 360 dp; each one also has to pass a `hi-IN` snapshot at 360 dp and at 200% font scale before it is built (DS-039).
- **Help in the same place:** every field flow header has one "?" at the top right that opens a short picture-plus-text card for *this step* (research F17, H-33). It is never needed to finish a step.
- **Voice confirmation** ("4 laptops saved on this phone", spoken in the user's language) is a v1.x idea (research F20). It never replaces the on-screen status.
- **Icon + text, always**, for state, tabs and actions (DS-014). The icon helps a slow reader; the word removes doubt.
- **Plain field words.** Proposed English for the field app (copy keys keep their names):

| Spec word | Field word | Where |
|---|---|---|
| Queued: saved on this device | Saved on this phone (same as DSC-22) | `StatusChip` |
| Rejected | Not accepted | `StatusChip`, outbox |
| Smart Action / action | Job, as the generic noun ("1 job today"); the type words are the shared ones: Delivery, Pickup, Return, Inspection (design-language §4.2) | Today, rows |
| Acknowledge | Customer confirms | Handover step |
| Discrepancy | Problem to check | Return receipt |
| Discard | Remove from phone | Outbox |
| Unsynced changes | Waiting to send | More row, screen title |

- **Short sentences**, at most about 8 words on field screens. No idioms.
- **Room for Indic scripts:** design every label for +40% (DS-039) and +80% on tab labels and buttons (ux-review §4.5); use per-script line heights (DS-040); no letter-spacing and no uppercase styling on copy text (DS-059). Section headers are sentence case, not caps (the CMD-S02 wireframe's "NEEDS ATTENTION" must not be built in caps).
- **Digits:** serials, IDs, counts and times in Latin digits in every locale. Money (owner and operations only, rarely on mobile) as ₹ with `en-IN` grouping via `MoneyAmount` (₹1,50,000), the format Ravi sees in Khatabook and UPI apps.

---

## 13. Familiar conventions from apps people already use

Grounded in [research §3](../research/product-design.md#3-market-what-our-users-already-know) (Vyapar, Khatabook, myBillBook, WhatsApp Business, the IndiaMART seller app, PhonePe for Business; Booqable, Kivotex, EZRentOut and Rentman for rental check-in and check-out).

| Convention users know | Where they know it from | Our use | Guardrail |
|---|---|---|---|
| Bottom navigation, labelled icons | Every app in research §3.1 | Today · Due · More | Labels always shown (research principle 7) |
| One big scan action | UPI and billing apps (scan to pay, barcode billing) | Full-width "Scan a laptop" on Today | QR only, consistent reads, ~150 ms hold on the result (F14) |
| A count you tap to get its list | IndiaMART summary bars, Khatabook balances (§3.1 point 5) | Filter chips with counts on Today | Count always equals the rows shown (HOM-024) |
| Works offline, syncs later | Vyapar, IndiaMART (§3.1 point 4) | The field commands | We go further: queued vs synced **per laptop** ("Do better: honest sync state") |
| ₹ with Indian grouping, never "1.5 L" | Vyapar, myBillBook, Khatabook | `MoneyAmount` in owner approvals (₹1,50,000) | Hidden for warehouse and technician; GST stated where a price could include it (F21) |
| Share a link or PDF to WhatsApp | Vyapar and myBillBook bill sharing (§3.1 point 6) | "Share link" in the handover (Android share sheet, H-33; components §16) | **One-way only.** The app hands a secure link to the share sheet and never reads replies; no chat, no thread, no contact list access. The link stays single-use, scoped to one handover and expiring (GP-017) |
| Today / tomorrow / late grouping | Booqable dashboard (§3.2) | Overdue · Today · Later on Today | Derived, never stored (GP-051) |
| Scan out, scan in, damage photos on the phone | Booqable POS, EZRentOut, Rentman (§3.2) | Flows c, d, e | Every job finishes on the phone (F24); their 2.6–3.4 star apps are what we avoid |
| Language picker on first run | Vyapar, Khatabook, PhonePe (F18) | English / हिन्दी on the sign-in screen | Each language name in its own script (SHL-054) |
| Big green "success" ticks | Payment apps | **Not copied.** ✓✓ means "synced" only | Never celebrate a queued command |

## 14. Alignment with the shared design language

Checked against [design-language.md](design-language.md) and [components.md](components.md) as they stood on 2026-10-30.

**Adopted from the lead designer (no conflict):** "the ledger" idea; ink primary and indigo only for focus and links; squared state stamps; the DSC-04 fix (step 12 words on tints); "Saved on this phone" (DSC-22); `duration-settle` as the only motion moment; static skeletons; no blur; tone instead of shadow; `control-lg` 48 and `control-xl` 56 on mobile; the Touch density mode; sentence case and no uppercase eyebrows; the receipt card at the end of every handover and return; `PrimaryActionBar.Status` (DSC-20) for the status of the last command; `WizardSteps` compact for "Step n of N" (DSC-26); the `quiet` stamp for normal states in rows (DSC-13, H-33); the share-link pattern (components §16, H-33); English + Hindi sizing for field composites (design-language §3.4); action type words (Delivery, Pickup, Return, Inspection); times as "3 pm".

**Conflicts** (the field app's recommendation first; the lead designer decides the shared parts):

| # | Field app | Design language / components | Recommendation |
|---|---|---|---|
| A-1 | Full-width Scan button on Today is the screen's **primary** (ink) and replaces a separate "Start" bar | `control-xl` names "Mobile primary and the Scan dock" (design-language §3.3), and SHL-004 gives the dock the **secondary** appearance | Resolved by H-33 (full-width Scan on Home). The field app makes it the ink primary so Today keeps one primary and two bottom bands; "Start" moves into the Next job card as a secondary |
| A-2 | Typed-name path: name field, and the primary button **is** the confirmation ("I received these 4 laptops") | `SignaturePad` typed path: full name + "I confirm this is my signature" checkbox (components §15) | Drop the checkbox on the device path: the recipient types their own name and presses a button that states what they confirm. The link page (GP-S10) already works this way. Keep the checkbox only where a spec needs it |
| A-3 | Serial plate at **24 sp** on the scan result and the flow's unit card (research F15: the key fact at `text-2xl` or larger) | `mono-lg` 17 sp on mobile for serials in headers and scan results | Add a mobile-only `mono-xl` 24/32 for these two places; rows keep `mono-sm` / `mono-lg` |
| A-4 | "**Not accepted**: {reason}" for a rejected command | "Rejected: {reason}" (components §5) | "Not accepted" is plainer for a reader with little English and does not sound like blame. If the lead designer keeps "Rejected", the field app follows |
| A-5 | Outbox title "**Waiting to send**"; "Remove from phone" for discard | Not specified ("Unsynced changes" in specs) | Use the field words on mobile; web has no outbox |
| A-6 | Handover accessories "**Packed / Missing**"; return "**Came back / Missing**" | `AccessoryChecklist` "Present · Missing" (components §15) | Keep the shared control and default words; allow the two variant labels as copy keys, because "present" is unclear at a doorstep |
| A-7 | Manual scan reason is **one tap**: "Label can't be scanned · use GL-000126" | `ScanField` (web): inline picker of expected units + a required reason, "Label unreadable" preselected as the first option | Same rule, fewer taps: on a phone the reason is the button. Both record `label unreadable` and method `manual` |
| A-8 | "Remove from phone" for a not-accepted change works **offline** (it only touches the local queue, CMD-043) | `ConfirmDangerous` offline row: "Confirm disabled, all dangerous commands are online-only" (components §8) | Add an exception: local-only confirms (discard a queued change, sign out) work offline |
| A-9 | Camera screens are **always dark** | Themes follow the system | Camera screens only; everything else follows the theme |
| A-10 | Auto-keep after the shutter, with "Retake last" | `EvidenceCapture` not detailed in components.md | Add auto-keep to the shared `EvidenceCapture` anatomy (change DS-C5) |
| A-11 | "Job" as the generic field noun ("1 job today") | Word list has no generic noun; "Smart Action" is internal | Add "job" to the word list for mobile copy only; the web nav stays "Actions" |
| A-12 | Owner approvals on the phone in v1 | cto-review §8.6 cut 1 had approvals web-only | Resolved by H-33: owners approve on the phone (§1.2, flow h) |
| A-13 | Hindi in the field app at launch | Design-language §3.4 now sizes shared composites for Devanagari (H-33); the §4 word list is still English-only | Aligned on layout. Open: add a Hindi column and the "keep in English" glossary (§12) to the word list |
