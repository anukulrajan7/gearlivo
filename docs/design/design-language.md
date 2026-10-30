# Design language

- **Owner:** lead product designer
- **Date:** 2026-10-30
- **Status:** Proposal. The token values here replace Appendix A.5 and Appendix C of the [design-system spec](../specs/design-system/spec.md) once the spec writer applies [spec-change-list.md](spec-change-list.md). Until then the spec is the source of truth for behaviour, and this file is the source of truth for look and feel.
- **Builds on:** ADR-0015 amendment (Ink + Indigo on Radix Colors v3), ADR-0016 amendments (per-script typography), [UX review](../strategy/ux-review.md), founder decisions H-31 (D-10 decided: Ink + Indigo) and **H-33** (2026-10-30: Finder-G logo, quiet normal states, English + Hindi on field and link pages, one-way link sharing, Inter stays, one-page rental), and the [product design research](../research/product-design.md) (findings F1–F25, market §3).
- **Used by:** every web screen in this folder, and the mobile designer's field-app design (`docs/design/mobile-*`).

## 1. The idea in one paragraph: "the ledger"

Gearlivo is where a rental business keeps its proof: who has which laptop, since when, in what condition, and what is owed. The product should feel like a **well-kept ledger on warm paper**: quiet ink, thin rules, numbers that line up, serial numbers set in a typewriter face, and colour that appears only when something needs you. Most screens are almost monochrome. When a red "Overdue" stamp appears, it is the loudest thing in the room, because nothing else is shouting.

Four signature details make it ours, not an admin template:

| Signature | What it looks like | Why |
|---|---|---|
| **The serial is the hero** | Serials, rental IDs and codes are always JetBrains Mono, never truncated in the middle, slightly larger than the text around them in headers | The serial is how a warehouse finds the laptop. It should read like a stamped label |
| **State stamps** | Status badges are small squared stamps (4 px radius, icon + word), not round pills. One solid stamp per record at most; the rest are tinted | A stamp says "this was decided"; pills look like tags you can click |
| **Ledger sums** | Totals show their working in one mono line: `412 units = 212 available + 168 out + 19 in work + 13 not in fleet` | Proof-first. Numbers you can check build trust |
| **The receipt** | Every handover, return and payment ends on a receipt card: what moved, to whom, when, with what proof | The moment of proof is the moment of value (UX review A2) |

No gradients, no glass, no illustrations, no shadows on cards. Depth comes from tone (paper behind, white cards on top) and 1 px rules.

## 2. Product design principles

Ten rules. When two conflict, the lower number wins.

1. **State is the loudest thing, and normal is quiet.** Colour is reserved for state, and in lists only for *exceptions*. Healthy, expected states (Available, Active, Out on time, Reserved) are quiet ink in tables and lists; Overdue, Missing, Damaged, Failed and Needs approval get full colour (H-33 #2, research F8). Buttons are ink, links are indigo, everything else is sand. If a screen has a coloured element that is not an exception, remove the colour.
2. **One primary action per screen.** Exactly one ink button. Everything else is secondary (outline), quiet (text) or in an overflow. If you cannot pick one, the screen is doing two jobs: split it. (DS-027)
3. **Proof first.** Show the evidence next to the claim: the signature next to "Handed over", the photo next to the grade, the formula next to the total. Never show a queued change as done. (CMD-016)
4. **Answer the five questions in order.** Every record page reads top to bottom: current state, who has it, what to do next, money impact, history. (PRD §3.4)
5. **Plain words, real verbs.** Buttons say what happens: "Reserve for ₹13,500", "Hand over", "Record payment". No "Submit", "OK", "Process" or internal names like `DELIVER`.
6. **Calm by default.** No animation that loops, no badges that count up, no banners stacked on banners, no toasts for anything important. The screen should feel the same at 9 am and at 7 pm on a bad day.
7. **Fewer screens, not smaller steps.** Prefer one page with clear sections over a wizard. Use a stepper only when the physical world has steps (scan, then photos, then signature).
8. **Never a dead end.** A disabled action always says why and what fixes it, in visible text. An empty list always offers the one next step. (DS-028)
9. **Same thing, same look, everywhere.** "Overdue" looks the same on Home, in a table, on a phone and in a PDF. Composite names and slots are the same on web and mobile. (DS-013, DS-019)
10. **Built for the worst day.** Cheap Android, bright sunlight, a basement with no signal, Tamil text 60% longer than English, a user who has never used software like this. Design there first; the good day takes care of itself.

## 3. Token system (refined)

Tokens keep the three tiers of DS Appendix A.1 (primitive → semantic → component). Components use semantic tokens only. Changes against the current DS spec are marked **CHANGED** or **NEW**, and each one is listed in [spec-change-list.md](spec-change-list.md) (DSC-xx).

### 3.1 Colour roles mapped to Radix Colors v3

Primitives: `sand` (neutral), `indigo` (accent), `grass`, `amber`, `tomato`, `blue`, `violet`. Dark theme uses the Radix dark scales (`sandDark` and so on). Hex values are the Radix reference values; the contrast script is authoritative (DS-005).

**Surfaces.** We use tone, not shadow, to separate layers.

| Token | Light | Dark | Use | Change |
|---|---|---|---|---|
| `canvas` | sand 2 `#f9f9f8` | sand 1 `#111110` | The page behind cards in the web app and mobile screens | **NEW** (DSC-01) |
| `background` | sand 1 `#fdfdfc` | sand 1 `#111110` | Link pages, sign-in, full-bleed pages with no cards | unchanged |
| `card` | white | sand 2 `#191918` | Cards, panels, table bodies | unchanged |
| `raised` | white | sand 3 `#222221` | Popovers, menus, dialogs, sheets (dark gets a lighter tone instead of a shadow) | **NEW** (alias of `popover`, dark value CHANGED from sand 2) (DSC-02) |
| `sunken` | sand 2 | sand 1 | Table header row, read-only field wells, code blocks inside a card | **NEW** (DSC-01) |
| `muted` | sand 3 `#f1f0ef` | sand 3 `#222221` | Hover on rows and quiet buttons, disabled fills | unchanged |
| `accent` | sand 4 | sand 4 | Selected row, pressed quiet button | unchanged |
| `scrim` | black 50% | black 70% | Behind dialogs and sheets | unchanged |

**Text and lines.**

| Token | Light | Dark | Use |
|---|---|---|---|
| `foreground` | sand 12 `#21201c` | sand 12 `#eeeeec` | Body text, headings, ink |
| `muted-foreground` | sand 11 `#63635e` | sand 11 `#b5b3ad` | Secondary text, captions, table meta |
| `link` | indigo 11 `#3a5bc7` | indigo 11 `#9eb1ff` | Text links only |
| `foreground-inverse` | sand 1 | sand 1 | Text on ink |
| `border` | sand 6 `#dad9d6` | sand 6 `#3b3a37` | Card edges, table rules, dividers (decorative) |
| `border-strong` | sand 7 | sand 7 | Section rule under a page header, sticky bar top edge |
| `input` | sand 9 `#8d8d86` | sand 9 `#6f6d66` | Edges of inputs, checkboxes, radio (≥ 3:1) |

**Ink (primary) and focus.**

| Token | Light | Dark | Use |
|---|---|---|---|
| `primary` / `primary-foreground` | sand 12 / sand 1 | sand 12 / sand 1 | The one primary button, the selected segment of a segmented control |
| `primary-hover` / `primary-active` | sand 11 | sand 11 | Hover and pressed |
| `primary-subtle` / `-foreground` | indigo 3 / indigo 11 | indigo 3 / indigo 11 | Selected navigation item background and text |
| `nav-marker` | indigo 9 `#3e63dd` | indigo 9 | 3 px bar on the selected sidebar item and selected table row | **NEW** (DSC-03) |
| `ring` | indigo 9 | indigo 10 `#5472e4` | Focus ring: 2 px ring, 2 px offset in `ring-offset` |

Indigo appears in exactly five places: focus ring, links, selected-navigation marker and background, chart series, and the marketing hero band. Never on a state, never on a button fill.

**State (feedback) roles.** Each role has six tokens. The **CHANGED** row fixes a real contrast failure in the current spec.

| Token | Light | Dark | Use |
|---|---|---|---|
| `<role>` | step 11 (amber: step 9) | step 11 (amber: step 9) | Solid stamp fill (at most one per record) |
| `<role>-foreground` | white (amber: amber 12) | step 1 (amber: amber 12 light value) | Text on the solid fill |
| `<role>-subtle` | step 3 | step 3 | Tinted stamp, banner and row tint |
| `<role>-subtle-foreground` | **step 12** | step 11 | Text on the tint. **CHANGED** (DSC-04): step 11 on step 3 fails 4.5:1 in light for `tomato` (≈ 4.3:1), `blue` (≈ 4.3:1) and `amber` (≈ 4.3:1); `grass` passes by 0.04. Step 12 passes with a wide margin. Dark is unaffected |
| `<role>-icon` | step 11 | step 11 | The icon inside a tinted stamp or banner (UI, ≥ 3:1). **NEW** (DSC-04). This keeps the hue visible while the words stay readable |
| `<role>-border` | step 11 (amber 11) | step 9 | Only the 3 px left edge of a banner and the edge of an attention `CountTile`. Tinted stamps have no border |

| Role | Scale | Means | Example states |
|---|---|---|---|
| `success` | grass | Done, healthy, ready | Available, Returned, Synced, Collected |
| `warning` | amber | Needs attention, not failed | In inspection, Queued, Estimated, Needs review |
| `danger` | tomato | Failed, late, lost, destructive | Overdue, Lost, Not accepted, Wrong unit |
| `info` | blue | In progress or informational | Out, Reserved, Uploading |
| `neutral` | sand | Category, inactive, closed | Cancelled, Retired, types and kinds |
| `ai` | violet | Made by AI, needs a human | AI suggestion panel only |

Rules that do not change: a state is always icon + text (DS-014); role means urgency, not good or bad value (DS Appendix B); `ai` never marks anything a human decided.

**Quiet normal** (founder decision H-33 #2, research F8; **NEW** DSC-13). A state's role says what it *means*; the context decides how *loud* it is.

| Context | `success` and `info` states (Available, Active, Out, Reserved, Returning, Returned, Synced, Stored, Completed) | `warning`, `danger` and `ai` states (Overdue, Lost, Missing, Damaged, Wrong unit, Failed, Not accepted, In inspection, In repair, Needs approval, Needs review, Saved on this phone) | `neutral` (types, kinds, Cancelled, Retired) |
|---|---|---|---|
| Rows of `DataTable`, `RecordList`, `AssetCard` lists, pickers | **`quiet`**: role icon in `muted-foreground`, word in `foreground`, no tint | `subtle` (tint + role icon + step-12 word) | `outline` |
| `RecordHeader`, review sheets, receipts | `subtle` (full role colour) | `solid` for the single most important exception, else `subtle` | `outline` |
| `CountTile` | neutral tile | `attention` tile (role edge + icon) | neutral tile |

So a 400-row fleet table is ink on paper with a few red and amber stamps, and the exceptions are what you see first. The icon and the word still differ for every state (DS-014 and the grayscale test DST-017 are unchanged); only the tint is dropped.

**Charts.** One series: indigo 9. Two to four series: indigo 9, sand 9, indigo 6, sand 7, each with a direct label (no colour-only legend). Status colours only when the series *is* a state (for example overdue lines in red). Charts are rare in v1; Home uses numbers, not charts.

### 3.2 Spacing on the 8 px grid

The DS scale stays (DS-008). This adds named layout tokens so screens do not invent their own gaps.

| Token | px | Use |
|---|---|---|
| `space-half` | 4 | Icon to label, inside stamps. Inline only |
| `space-1` | 8 | Label to field, between stacked lines in a row |
| `space-2` | 16 | Between fields, card padding on mobile, table cell horizontal padding |
| `space-3` | 24 | Card padding on web, gap between cards |
| `space-4` | 32 | Between page sections |
| `space-5` | 40 | Page side padding at xl |
| `space-6` | 48 | Top of page to first section on empty states |
| `space-8` | 64 | Large empty-state padding |

| Layout token **NEW** (DSC-05) | Value | Use |
|---|---|---|
| `page-gutter` | 16 (< md) · 24 (md) · 32 (lg) · 40 (xl) | Left and right padding of the main area |
| `section-gap` | 32 web · 24 mobile | Between page sections |
| `card-padding` | 24 web · 16 mobile and link pages | Inside cards |
| `field-gap` | 16 | Between form fields |
| `form-max` | 720 | Max width of a single-column form |
| `read-max` | 640 | Max width of long text (help, terms preview) |
| `detail-max` | 1280 | Max width of a detail page |
| `list-max` | 1440 | Max width of list and dashboard pages; centred above |

### 3.3 Size, radius and elevation

**Control heights** (CHANGED, DSC-06). The founder's bar is 32 px minimum on web and 48 px on mobile. The current DS minimum on web is 24 px.

| Token | px | Web use | Mobile use |
|---|---|---|---|
| `control-sm` | 32 | Dense table controls, toolbar buttons, icon buttons, filters. **Web minimum for any interactive element** except inline text links | not used |
| `control-md` | 40 | Default web buttons and inputs | not used |
| `control-lg` | 48 | The primary button in a web `PrimaryActionBar`; every mobile control | default |
| `control-xl` | 56 | Link-page primary on phones | Mobile primary and the Scan button. On the field **Today** screen the full-width Scan button is the screen's single ink primary; on every other screen it is the secondary Scan dock (SHL-004) (founder ruling) |

Inline text links inside a sentence keep WCAG's inline exception. Every other target obeys the table. Heights are minimums: text that wraps (Telugu, 200% zoom) makes the control taller (DS-040).

**Radius** (CHANGED, DSC-07). Tighter than today, to read as "ledger" rather than "app store".

| Token | px | Use |
|---|---|---|
| `radius-xs` | 4 | State stamps, checkboxes, keyboard hint boxes |
| `radius-sm` | 6 | Buttons, inputs, selects, segmented controls |
| `radius-md` | 8 | Cards, panels, banners, table container |
| `radius-lg` | 12 | Dialogs, sheets, popovers |
| `radius-full` | 9999 | Avatars, switches, the scan reticle only. **No pill badges** |

**Elevation** (CHANGED, DSC-08). Tone and border first; shadow only for things that float over other content.

| Level | Light | Dark | Use |
|---|---|---|---|
| `elev-0` | `card` on `canvas`, 1 px `border` | same | Cards, panels, tables. **No shadow** (was "1 px border + soft shadow") |
| `elev-1` | `card`, 1 px `border-strong`, top edge only | `card`, 1 px `border-strong` | Sticky action bar and sticky table header |
| `elev-2` | `raised`, 1 px `border`, shadow `0 4px 16px rgb(0 0 0 / 0.08)` | `raised` (sand 3), 1 px `border`, no shadow | Menus, popovers, combobox lists |
| `elev-3` | `raised`, shadow `0 16px 48px rgb(0 0 0 / 0.16)` over `scrim` | `raised`, 1 px `border-strong`, over `scrim` | Dialogs and sheets |

No blur, ever (low-end Android, UX review §4.4).

### 3.4 Type

**Families** (H-4, DS-009, confirmed by H-33 #5; kept on purpose): Inter for Latin UI; Noto Sans Devanagari, Bengali, Tamil, Telugu and Kannada per script, loaded on demand; JetBrains Mono for serials, IDs, codes, references (UTR, GSTIN). All self-hosted. No display face: character comes from the scale (a big `display-number`, a small `caption`, little in between), weight (600 against 400, never 700+), tabular numbers and the mono serials (research F9: at most 3 text sizes per screen, plus mono).

**Languages at launch** (H-33 #3). Field screens (the mobile app's field roles) and secure-link pages ship in **English and Hindi**. Office web screens ship in English. So every web screen in this folder is drawn in English, but the composites they share with field and link pages (stamps, buttons, `PrimaryActionBar`, `ScanField`, `SignaturePad`, `OfflineBanner`, `LinkPageShell`) must take Devanagari at +40% length and the 1.6 line height below without clipping. Serials, amounts, dates and counts stay Latin digits and never break across lines (`white-space: nowrap` on `MoneyAmount`, serials and times; research F19).

Refinements (DSC-09):
- Inter is set with the stylistic features `cv05` (lowercase l with a tail) and `cv08` (capital I with serifs) on all Latin UI text, so "Il1" is never confused in names and IDs. Verify the feature tags in the font build.
- Numbers in tables, money, counts, dates and times use `tnum` (tabular), right-aligned in columns.
- JetBrains Mono uses its slashed zero, so `O` and `0` differ in serials.
- Web uses the Inter variable font (one file, weights 400 to 600). Mobile ships static 400, 500, 600.
- Noto scripts ship **400 and 600 only** (resolves DS-OQ-15 in favour of binary size). Where a Latin style asks for 500 (labels), Indic text renders at 600 for labels and 400 for body. Measure the binary in the spike before closing.
- Headings ≥ 24 px in Latin may use −1% tracking. Indic text never gets tracking or case transforms (DS-059). We use no uppercase eyebrows anywhere, in any script.

**Type scale by role** (CHANGED, DSC-10: role names on top of the DS size tokens, plus a mobile column).

| Role token | Web size / Latin line height | Mobile size / Latin line height | Weight | Use |
|---|---|---|---|---|
| `display-number` | 32 / 40 | 28 / 36 | 600, `tnum` | `CountTile` value, the "Due" figure on a statement |
| `title-page` | 24 / 32 | 22 / 28 | 600 | Page `h1`, `RecordHeader.Title` |
| `title-section` | 18 / 28 | 18 / 24 | 600 | Section headings, dialog titles |
| `title-card` | 16 / 24 | 16 / 24 | 600 | Card titles, table group headers |
| `body` | 14 / 20 | 16 / 24 | 400 | Web body in tables and dense forms; mobile body (minimum) |
| `body-lg` | 16 / 24 | 17 / 24 | 400 | Forms, link pages, empty states, flow instructions on web |
| `label` | 14 / 20 | 15 / 20 | 500 | Field labels, button text, tab labels |
| `caption` | 12 / 16 | 13 / 20 | 500 | Stamps in dense tables, helper text, timestamps. Never body |
| `mono-sm` | 13 / 20 | 14 / 20 | 500 | Serials and IDs in rows |
| `mono-lg` | 16 / 24 | 17 / 24 | 500 | Serials in headers, scan results, receipts |
| `mono-xl` **NEW** (mobile only) | n/a | 24 / 32 | 600 | The serial plate on a mobile scan result and on the unit card of a field flow (founder ruling; research F14, F15: the key fact at 24 or larger). Rows keep `mono-sm` / `mono-lg` |

Mobile sizes respect the system font scale; web uses `rem` and survives 200% zoom (DS-038).

**Per-script line heights** (DS-040 multipliers, resolved and rounded up to a multiple of 4). Use the column for the script of the text node, not the UI locale.

| Size | Latin | Devanagari, Bengali, Tamil (×1.6) | Telugu, Kannada (×1.7) |
|---|---|---|---|
| 12 | 16 | 20 | 24 |
| 13 | 20 | 24 | 24 |
| 14 | 20 | 24 | 24 |
| 15 | 20 | 24 | 28 |
| 16 | 24 | 28 | 28 |
| 17 | 24 | 28 | 32 |
| 18 | 28 (web), 24 (mobile title) | 32 | 32 |
| 22 | 28 | 36 | 40 |
| 24 | 32 | 40 | 44 |
| 28 | 36 | 48 | 48 |
| 32 | 40 | 52 | 56 |

Serials, amounts and dates keep Latin digits in every locale and use the Latin line height inside their own element.

### 3.5 Icons

- lucide only (DS-041). No second set, no emoji, no bell.
- **Sizes:** 16 (inside `caption`/`body` text and stamps), 20 (buttons, inputs, nav), 24 (page header actions, mobile tab bar), 32 (empty and error states, replaces the 24 of today, DSC-11).
- **Stroke** (CHANGED, DSC-11): 1.75 at 20, 24 and 32 for a calmer line; 2 at 16 so small icons stay legible. Use lucide's `absoluteStrokeWidth`.
- An icon next to a word is decorative (`aria-hidden`). An icon-only button needs an accessible name and a tooltip, and is never the only way to do something important.
- Every state icon comes from the DS Appendix B map. Do not pick icons per screen.

### 3.6 Motion

Motion explains a change of place; it never decorates.

| Token | Value | Use |
|---|---|---|
| `duration-instant` | 0 ms | State stamp changes: swap the word, do not animate it **NEW** (DSC-12) |
| `duration-fast` | 100 ms | Hover, press, checkbox, focus ring |
| `duration-base` | 200 ms | Popover, accordion, row expand |
| `duration-slow` | 300 ms | Dialog and sheet enter |
| `duration-settle` | 600 ms | The one "settle" moment: a scanned or completed row tints `success-subtle` and fades back **NEW** (DSC-12) |
| `ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Default, and entering elements |
| `ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | Leaving elements (75% of the enter duration) |

Rules:
- Skeletons are **static tone blocks on every device**, not only under reduced motion (DSC-12). Shimmer costs battery on cheap phones and adds nothing.
- Only a spinner may loop, and only next to a pending verb ("Reserving…").
- Under reduced motion (DS-011): all durations are 0, the settle tint is skipped, and spinners become a static clock icon with the text.
- No page-transition animation on web. Mobile uses the platform's native stack transition.

### 3.7 Density modes

Three modes, chosen by the screen, not by a user setting (simpler; a user toggle can come later).

| Mode | Where | Control | Table row | Cell padding | Body text |
|---|---|---|---|---|---|
| **Comfortable** (default) | Web forms, detail pages, Home, flows | 40 (primary 48) | 48 | 12 × 16 | `body` 14/20, `body-lg` in flows |
| **Compact** | Web data tables with many rows: Actions table, statement entries, import issues, audit log | 32 | 40 | 8 × 16 | `body` 14/20, stamps `sm` |
| **Touch** | Mobile app, link pages, any web screen below `md` | 48 (primary 56) | 56 min | 12 × 16 | 16/24 |

Rows are minimum heights; wrapped Indic text grows them.

## 4. Voice and microcopy

### 4.1 Tone

Write like a calm, competent warehouse manager talking to a new colleague: short, specific, never cute. Sentence case everywhere. No exclamation marks. No "Oops", no "Awesome!", no emoji.

### 4.2 Words we use and words we avoid

The Hindi column is for **field screens and link pages**, which ship in English and Hindi at launch (H-33 #3); office web screens are English. It is a **draft**: a native translator and 3–5 warehouse staff confirm it before launch (research F19, Q6). Loanwords people already say stay as they are (laptop, charger, serial, QR, OTP, GST); whether they are written in Devanagari or Latin letters is part of that test. Serials, IDs, counts, times and money are always Latin digits.

| Use (English) | Hindi (draft) | Avoid | Note |
|---|---|---|---|
| laptop, unit | लैपटॉप, यूनिट | asset (in sentences), SKU, item | "Assets" stays as the web nav label. In sentences say "laptop" when the model is a laptop, otherwise "unit" |
| **job** (field app) | जॉब | task, ticket, work item, Smart Action | **Official field word** for one typed action ("1 job today"), founder ruling. Web keeps "Actions" as the nav label and the type words in rows. Never "task" |
| delivery, pickup, return, inspection, repair | डिलीवरी, पिकअप, वापसी, जाँच, मरम्मत | DELIVER, COLLECT, Smart Action | Action types appear as words, never the uppercase code. "Smart Action" is an internal term only |
| customer (the business), recipient (the person who holds it) | ग्राहक, लेने वाले | client, user, end user | |
| hand over, handover | सौंपें, हैंडओवर | dispatch (in buttons), deliver (as a noun) | "Hand over" is the verb on buttons; "Handover" is the noun |
| customer confirms (acknowledgement) | ग्राहक पुष्टि करें | acknowledge, ack | Field and link pages; the web may say "Acknowledgement" in tables |
| reserve, reserved | रिज़र्व करें, रिज़र्व है | book, hold, block | |
| scan | स्कैन करें | read, capture (for codes) | |
| needs connection | इंटरनेट चाहिए | offline mode, network error | |
| Saved on this phone | इस फ़ोन में सेव है | cached, pending sync, "Queued: saved on this device" | **The one wording for the queued state** (DSC-22, shared with the mobile design). Queued work exists only in the phone app; the web never queues (GP-064). A copy test keeps it the only wording (research F16) |
| synced | भेज दिया गया | uploaded (for commands) | |
| waiting to send (the outbox) | भेजना बाकी है | unsynced changes, outbox | Field app; mobile CMD-C1 |
| Not accepted: {reason} | स्वीकार नहीं हुआ: {कारण} | Rejected, failed, error | **Everywhere, web and mobile** (founder ruling) |
| problem to check (discrepancy) | जाँचने वाली समस्या | discrepancy, exception, issue | Field and receipts; the web may keep "Discrepancy" as a column name |
| remove from phone (discard a queued change) | फ़ोन से हटाएँ | discard, delete | Local-only; see `ConfirmDangerous` offline rule |
| share link | लिंक शेयर करें | send, message, chat | Opens the phone's or browser's own share sheet (for example to WhatsApp). One-way: Gearlivo sends nothing itself and reads no replies (H-33 #4) |
| needs your review | आपकी जाँच चाहिए | AI found, AI detected | DS Appendix G |
| history | इतिहास | activity, feed, thread, timeline (in copy) | |
| ask your owner | मालिक से पूछें | contact your administrator | |

Banned in UI copy (lint warns): ticket, inbox, thread, chat, reply, kanban, board (DS Appendix G).

### 4.3 Buttons

- A button is a verb, plus an object or amount when it helps: "Reserve for ₹13,500", "Hand over 4 laptops", "Record payment", "Approve and bill", "Mark ready".
- The primary button says the outcome, not the mechanics: "Reserve for ₹13,500", not "Next" on the last step. "Next" is allowed only inside a physical stepper, and then as "Next: photos".
- Dangerous buttons name the thing: "Reverse payment", "Cancel rental", "Retire GL-000231". Never "Yes", "OK", "Confirm".
- The safe way out is "Cancel" in dialogs and "Not now" for offers. "Back" only moves within a flow.
- Pending text uses the verb: "Reserving…", "Recording…", "Handing over…". Do not change the button width when the label changes (reserve the space).

### 4.4 Errors and disabled reasons

Every error answers: **what happened, and what to do next.** Lead with the fix when it is short.

| Situation | Write | Not |
|---|---|---|
| Field error | "Enter a 12-digit UPI reference." | "Invalid input" |
| Reservation conflict | "GL-000233 is reserved from 15 Feb (R-1051). Choose another laptop or change dates." | "Conflict error" |
| Offline action | "Needs connection" (as `DisabledReason`) | greyed out with nothing |
| Permission | "Only an owner can approve this. Ask Priya." | "403 Forbidden" |
| Unknown failure | "We couldn't save this. Try again. Reference: 7F3K-21." | "Something went wrong" alone |
| Queued (phone) | "Saved on this phone" next to the item, with the last confirmed state | "Done", or a toast that disappears |
| Validation | No apology: "Enter the end date." ("Sorry" is kept for real outages, research F6) | "Sorry, the end date is invalid" |

Codes may appear as small mono text after the sentence, never alone (DS Appendix G). Errors stay until fixed; they never time out.

### 4.5 Numbers, money, GST and dates

| Thing | Format | Rules |
|---|---|---|
| Money, exact | `₹1,50,000.00` | Indian grouping (lakh, crore), Latin digits, `tnum`, two decimals in ledgers, statements, breakdowns and dialogs. Always `MoneyAmount` (DS-030) |
| Money, compact | `₹1,50,000` | Lists and tiles drop `.00` only when the paise are zero. **Do not abbreviate** ("1.5L", "₹2 Cr"): proof-first means the exact figure. Research Q7 asks whether `CountTile` may say "₹4.2 lakh"; until an owner test says so, the full figure stays |
| Negative | `−₹500.00` | True minus sign; spoken "minus" |
| Not final | `₹4,500 Estimated` | The qualifier word goes after the amount, as a stamp. Estimated amounts never sit inside a total of billed money |
| Deposit | "Deposit held ₹10,000 (not part of the balance)" | Deposits are always shown apart from what is due |
| GST on Gearlivo plans | `₹1,499 a month + 18% GST` | DS-OQ-14 default. The total with GST appears on the order and invoice |
| GST breakdown | Taxable value, then CGST 9% + SGST 9% **or** IGST 18%, then Total | Never both sets. `PriceBreakdown gst` (DS-055). Rate as a label, amount as `MoneyAmount` |
| Operator rental amounts | `₹1,500 a month`; every **total** carries its GST status beside it: "Total ₹13,500 excl. GST" (research F21: never a bare total that could be either) | Gearlivo drafts carry no tax (RF-048); GST lines appear only on a tax invoice (PTI). Draft invoices say "DRAFT, not a tax invoice" |
| Commit button with money | "Reserve for ₹13,500", "Record ₹60,000.00" | The button repeats the total shown beside it, so people see what they commit (H-33 #6, research F3) |
| GSTIN, UPI ref, UTR | `36AAAAA0000A1Z5` | Mono, uppercase, no spaces, never translated |
| Count | "3 laptops", "1 laptop" | ICU plural; never "laptop(s)" |
| Date | `28 Oct 2026`; in tables in the current year `28 Oct` | Org timezone (`OrgDate`, DS-031). Weekday only when it helps planning: "Tue 28 Oct" |
| Time | `3:30 pm` | 12-hour, lowercase am/pm |
| Range | `1 Nov – 31 Jan 2027` | En dash with spaces; year once if shared |
| Relative | "2 days overdue", "due today", "due in 3 days" | Computed in org time. Past events in history use exact times, not "2 hours ago" |
| Phone | `+91 98765 43210` | Grouped 5 + 5 |
| Percent | `18%`, `80% of your limit` | No space before % |
| Serial in a sentence | "Scan GL-000126" | Mono span, never split across lines |

### 4.6 Plain-language checklist for every string

1. Could a new warehouse hire understand it without training?
2. Does the button say what will happen?
3. Does the error say what to do next?
4. Is the most important word first? ("Overdue: 3 laptops", not "There are 3 laptops which are overdue")
5. Is it under the DS max length, so Tamil and Telugu still fit?

## 5. Familiar vs better

Grounded in [`docs/research/product-design.md`](../research/product-design.md) §3 "Market: what our users already know". IDs: **F** = finding, **M** = §3.1 "what these teach" item (M1 speed, M2 own language, M3 free setup, M4 offline, M5 tap a count, M6 WhatsApp for documents), **S** = source. Our users already run their shop on Vyapar, Khatabook, myBillBook, Tally, Zoho, WhatsApp Business and PhonePe; anything those apps taught them, we match so Gearlivo feels known on day one. Where they fall short, we do better on purpose.

**Familiar: we match the convention**

| Convention they know | Where they learned it | How Gearlivo matches it |
|---|---|---|
| ₹ with Indian grouping (₹1,50,000) and GST spelled out | Vyapar "GST-Ready Billing", myBillBook, Tally (S38, S39, S42; F21) | `MoneyAmount` en-IN grouping; every total says "excl. GST", "+ 18% GST" or shows CGST + SGST / IGST (§4.5) |
| Fast to the first bill: "8 seconds", "10 seconds" | myBillBook, Vyapar (M1, S38, S39) | One-page new rental with a sticky price and "Reserve for ₹X" (H-33 #6, F2); keyboard-wedge scanning; ⌘K |
| Their own language on the phone | Vyapar 9+, Khatabook 13, PhonePe 11 languages (M2, F18) | English + Hindi on field screens and link pages at launch (H-33 #3); layouts sized for Devanagari |
| Free help to set up | myBillBook "100% Free Complete Account Setup" (M3, F23) | The setup checklist offers the async concierge on the card itself (D-7) |
| Works without signal, syncs later | Vyapar offline billing, IndiaMART offline actions (M4, F16, S44) | Field work is offline-first; the same "Saved on this phone" words everywhere |
| Tap a count to see the list | IndiaMART summary bars, Khatabook balances (M5) | Every `CountTile` and Home row is one link to its filtered list |
| Share a document over WhatsApp | Vyapar, myBillBook bill sharing (M6, Q4) | "Share link" opens the OS share sheet (H-33 #4). One-way only |
| One task, same pattern everywhere; keyboard speed | TallyPrime "simple and consistent", function keys (S42, F25) | Five page templates only; `?` shortcut sheet, ⌘K, ⌘Enter (web-ia §4) |
| Today / tomorrow / late grouping; one screen for the day | Booqable, EZRentOut (§3.2) | Home "Needs you" and Today's queue (HOM-S01, HOM-S04) |
| Table-first units list with counts on top, serial in column 1 | Kivotex (§3.2, F10) | `CountTile` row above `DataTable`, mono serial first |

**Better: where we deliberately go further**

| Where they fall short | Evidence | What Gearlivo does instead |
|---|---|---|
| No proof of custody: no scan, photo and acknowledgement trail | §3.1 "Do better: Proof" | Every handover and return ends on a **receipt** with scans, photos, signature and time (flows-web c, d) |
| "Instant Cloud Sync" with no per-record truth | Vyapar (S38), §3.1 "Honest sync state" | "Saved on this phone", "Synced" and "Not accepted" shown on the row, never a toast (DS-014, F16) |
| Busy screens: mega-menus, many modules, chat widgets | Zoho, Vyapar marketing (S38, S41), Rentman add-ons (S51) | Nine fixed sidebar items in three quiet groups; no widgets, no chat, no bell; colour only for exceptions (F8, F25) |
| Back-dated entries shown as the newest | Khatabook review (S40, F22) | `ActionTimeline` sorts by when the event happened, and marks late entries ("recorded 2 h later on Arjun's phone") |
| Every row coloured, so nothing stands out | DS Appendix B as written; Fluent, GOV.UK (F8, S5, S21) | Quiet normal (§3.1): ink rows, coloured exceptions |
| Mobile apps that cannot finish a job ("finish on desktop") | Booqable POS 2.6/5, Rentman 3.4/5 (F24, S48, S52) | Finish where you started: web counter handover and counter return, phone approvals for owners |
| Specialist-led rollouts and long setup checklists | EZRentOut, Rentman, Booqable 14 sub-steps (§3.2, F23) | 8 screens from signup to a proven first handover; checklist grouped into 3 with time estimates |
| Drag-and-drop boards for scheduling | Rentman (§3.2, §5) | None. Typed actions in lists (banned scope anyway, DS-021) |

## 6. Logo slot

The brand designer owns `docs/brand/`. Founder decision H-33 #1: **Direction A, "Finder-G"** ([BRAND.md](../brand/BRAND.md)). This language places it; it does not redraw it.

| Place | Slot | Asset (from `docs/brand/`) |
|---|---|---|
| Web app header (sidebar expanded, ≥ lg) | Horizontal lockup, **20 px high** in the 56 px header row, left-aligned with the sidebar edge, 2-module clear space (≈ 6 px) | `logo-lockup-horizontal.svg` / `-dark.svg` |
| Collapsed icon rail (md) and narrow top bar (< md) | Mark alone, **24 px**, centred in the 56 px rail | `logo-mark.svg` / `-dark.svg` |
| Organization name | Below the lockup in the sidebar, `title-card`, with the switcher chevron when 2+ orgs (v1.x) | text |
| Sign-in and create workspace | Stacked lockup, 48 px high, above the card | `logo-lockup-stacked*.svg` |
| Marketing hero band (indigo 9) | Light artwork only (4.48:1); ink on indigo is not allowed | `*-dark.svg` |
| Link pages | No product logo in the header: the operator's organization name leads (SHL-036). Footer: "Powered by" badge, 24 px high, neutral (LNK-051) | `powered-by-badge*.svg` |
| PDFs (receipt, contract) | Horizontal lockup in the footer as a vector, after the operator's own name | `logo-lockup-horizontal-black.svg` |
| Favicon and app icon | As supplied | `favicon.svg`, `app-icon-*.svg` |

The logo is ink only. Never recolour it (indigo, a state colour, violet), never animate it, never put it in a container shape (BRAND.md §7).
