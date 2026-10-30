# Components

- **Owner:** lead product designer · **Date:** 2026-10-30 · **Status:** Proposal
- **Behaviour source:** [design-system spec](../specs/design-system/spec.md) Appendix E (slots, a11y contracts, tests). This file adds the **look, layout and interaction**: anatomy, variants, the seven standard states, do and don't. Where this file changes a slot or a rule, the change is listed in [spec-change-list.md](spec-change-list.md).
- **Tokens:** [design-language.md](design-language.md) §3.

## 0. Conventions for every component

**Composition, not props.** Every composite is a root plus named parts (DS Appendix E "Compound API pattern"). A screen arranges parts; it does not pass twenty props. Same names and slots on web and mobile (DS-019).

```tsx
<PrimaryActionBar>
  <PrimaryActionBar.Secondary onPress={openPhoneLink}>Use my phone</PrimaryActionBar.Secondary>
  <PrimaryActionBar.Primary pendingLabel={t('gp.counter.completing')}>
    {t('gp.counter.complete', { count: 2 })}
  </PrimaryActionBar.Primary>
  <PrimaryActionBar.Reason>{t('gp.handover.condMissing')}</PrimaryActionBar.Reason>
</PrimaryActionBar>
```

**The seven standard states.** Every interactive composite has a story for each, in light and dark (DS-019, DS-042):

| State | Rule |
|---|---|
| Default | As drawn in the anatomy |
| Hover (web) | Background moves one step (`card` → `muted`, ink → `primary-hover`). No colour change on text. No movement |
| Focus | 2 px `ring` (indigo) with a 2 px `ring-offset` gap, outside the element, on every focusable thing. Never removed. Visible on keyboard focus only (`:focus-visible`) |
| Disabled with reason | `muted` fill, `muted-foreground` text, still focusable (`aria-disabled`), and a `DisabledReason` line in visible text below or beside it (DS-028). Never opacity alone |
| Loading | Static skeleton in the final shape, or for an action: spinner + pending verb, width kept |
| Error | `danger` icon + sentence that says what to do, tied to the control (`aria-describedby`) |
| Offline | Online-only actions become "Disabled with reason: Needs connection". Offline-capable actions stay live and show "Saved on this phone" after use |

**Targets.** Web ≥ 32 px for every control, 48 px for the web primary; mobile ≥ 48 dp, primary 56 dp ([design-language §3.3](design-language.md#33-size-radius-and-elevation)).

---

## 1. Button and PrimaryActionBar (with DisabledReason)

### Button

**Anatomy:** `[icon? 20] Label [trailing count or kbd hint?]` · height `control-md` (40) web, `control-lg` (48) mobile · radius 6 · horizontal padding 16 · icon gap 8.

| Variant | Look | Use |
|---|---|---|
| `primary` | Ink fill, sand 1 text | The one main action. **Max one per screen** |
| `secondary` | `card` fill, 1 px `input` border, ink text | Other real actions ("Use my phone", "Download") |
| `quiet` | No fill, ink text, `muted` on hover | Low-weight actions in toolbars and rows ("Change units") |
| `danger` | `danger` fill (tomato 11), white text | Only as the confirm button inside `ConfirmDangerous` |
| `link` | Indigo text, underline on hover | Navigation inside text only. Never for a command |

Sizes: `sm` 32 (tables, toolbars), `md` 40 (default web), `lg` 48 (web primary in a bar, all mobile), `xl` 56 (mobile primary).

| State | Look |
|---|---|
| Hover | primary → sand 11; secondary and quiet → `muted` |
| Pressed | primary → sand 11; others → `accent` |
| Focus | indigo ring |
| Disabled with reason | `muted` fill, `muted-foreground` text, reason text below (web) or in the bar (mobile) |
| Pending | Spinner 16 + pending verb ("Reserving…"); width locked; not clickable twice (CMD idempotency still holds) |
| Error | Button returns to default; the error shows near the cause, not on the button |
| Offline | If online-only: disabled with "Needs connection" |

**Do:** write the outcome on the button ("Reserve for ₹13,500", "Hand over 4 laptops"). Put the primary at the end of the reading order (right on web, bottom on mobile). **Don't:** use a danger fill outside a confirm; use two ink buttons; use an icon-only primary.

**A11y:** native `<button>`; `aria-disabled` not `disabled`, so the reason is reachable; pending state announced through the screen's `StatusChip`, not the button.

### PrimaryActionBar

**Anatomy (web, inline-top in a page header):**
```
                         [ Secondary ] [ Secondary ] [ ⋯ ]  [ ■ Primary action ]
                                                  ⓘ Reason text when primary is disabled
```
**Anatomy (web flow footer and mobile sticky-bottom):**
```
┌──────────────────────────────────────────────────────────────────────────┐ ← 1 px border-strong
│ ⓘ Add 2 more photos for GL-000126 to continue.                            │
│ [ Cancel ]                      [ Use my phone ]  [ ■ Complete 2 handovers ]│
└──────────────────────────────────────────────────────────────────────────┘
```

| Variant | Where |
|---|---|
| `inline-top` | Record pages (detail, list) at ≥ md: right side of the page header |
| `sticky-bottom` | Flows, forms and dialogs on web; every mobile screen; web below md |

Slots: `.Primary` (one), `.Secondary` (0–2), `.Overflow` (menu for the rest), `.Reason` (`DisabledReason`), **`.Status`** (NEW, DSC-20: hosts the `StatusChip` of the primary's last command, so "Saved on this phone" or "Not accepted: …" sits next to the button that caused it).

| State | Behaviour |
|---|---|
| Primary available | As drawn |
| Primary disabled | `.Reason` shows above the buttons on one line, `info` icon; the primary is `aria-disabled` and describes itself by the reason |
| Pending | Primary shows the pending verb; secondaries stay usable unless they conflict |
| Not accepted | `.Status` shows "Not accepted: {reason}" with its action ("Review") |
| Offline | Online-only primary disabled "Needs connection"; offline-capable primary live |
| Hidden | When the user has no permission and the spec says `hidden` |

**Do:** keep "Enter serial instead" style escape hatches as visible secondaries above the bar on mobile, not in the overflow (UX review §4.1). **Don't:** put a plan prompt in the bar (DS-052); let the sticky bar cover the focused field (scroll padding = bar height).

**A11y:** the bar is a `region` named by the screen title + "actions"; primary is first in tab order inside the bar on mobile and last on web (reading order matches visual order); safe-area insets on mobile.

---

## 2. Form fields

One field anatomy for every input type:
```
Label                         Optional        ← label 14/20 500; "Optional" in muted, never "*"
[ ₹ │ 60,000.00                         ]    ← control 40 (web) / 48 (mobile), radius 6, 1 px input border
Hint: 12 digits, from the bank app.          ← caption, muted
ⓧ Enter a 12-digit UPI reference.           ← error, danger icon + text, replaces the hint
```

Rules:
- Labels sit **above** the control (never placeholder-as-label, never floating labels). Mark **both** kinds in words after the label, in muted `caption`: "Required" and "Optional" (research F7: only marking one causes skipped fields on mobile). Never an asterisk alone.
- Fixed-length fields validate when the last character is entered (GSTIN at 15, OTP at 6, UPI reference at 12); others on blur. Clear the error as soon as the input is valid (F7).
- Use the right keyboard: numeric for phone, amount, OTP; email for email.
- Field gap 16; label to control 8; hint to control 4.
- Width follows content: amounts and dates are short, names are long. Do not stretch a date across 720 px.
- Errors appear on blur (`mode: 'onTouched'`, STD-WEB-11) and on submit; a failed submit moves focus to an error summary at the top (DS-044).

| Field | Pattern | Notes |
|---|---|---|
| Text | `Input` | Max length shown as a counter only when ≤ 200 |
| Money | `Input` with `.Prefix` "₹", right-aligned `tnum`, accepts `60000`, `60,000` or `60000.5`; formats on blur to `60,000.50` | Parsed to integer paise in the schema (STD-WEB-12). Not a new composite |
| Choice of 2–5 | Segmented control (`RadioGroup` styled as joined buttons) | e.g. UPI · NEFT · Cash · Cheque. Ink fill on the chosen segment |
| Choice of 6+ | `Select`; with search when > 10 (`Combobox`) | |
| Record picker | `Combobox` with recent items first and "Create {typed text}" as the last option | Customer, recipient, model |
| Date | `DateRangeField` / single date: typed entry first, calendar as help (DS-031) | Quick picks as chips when useful: "+1 week", "+1 month" (EXN) |
| Reason | `Select` of typed codes, plus optional note ≤ 200 | Never a free-text-only reason |
| GSTIN | `GstinField` (mono, uppercase, inline "✓ format and state OK") | |
| Yes/no setting | `Switch` with the effect in words beside it ("On: recipients get a link") | |
| Agreement | `Checkbox`, never pre-ticked | Terms, refund terms, typed-signature confirm |

| State | Look |
|---|---|
| Default | 1 px `input` border on `card` |
| Hover | border `foreground` at 1 px |
| Focus | indigo ring outside the border |
| Disabled with reason | `sunken` fill, reason as the hint text |
| Read-only | No border, `sunken` well, text selectable (shows derived values like "Applies from 1 Nov") |
| Loading | Skeleton bar the size of the control |
| Error | `danger` border 1 px **plus** icon + text (never border alone) |
| Offline | Fields stay editable; the submit is what gets disabled |

**Do:** prefill what you know (today's date, "same person receives"); show the unit of a number (₹, months, %). **Don't:** split a phone number or GSTIN into boxes; validate on every keystroke; clear the form on error.

**A11y:** `<label for>`; `aria-invalid` + `aria-describedby` to the error; the hint is also in `aria-describedby`; segmented controls are a `radiogroup` with arrow keys.

---

## 3. DataTable (web)

**Anatomy:**
```
┌ Toolbar ───────────────────────────────────────────────────────────────────┐
│ [/ Search rentals…        ] [Status: Any ▾] [Customer ▾] [Dates ▾]  412 rows │
│ Quick filters: (Overdue 7) (Due this week 12) (Mine)            [Clear all] │
├──────────────────────────────────────────────────────────────────────────── ┤
│ Rental ▲      Customer         Status          Dates            Units   Due │ ← sunken header, sticky
│ R-1042        Northwind Tech   [● Active]      1 Nov – 31 Jan       4  ₹0    │
│ R-1031        Northwind Tech   [▲ Overdue]     1 Oct – 31 Oct       4  ₹1,20,000│
│ ...                                                                         │
├──────────────────────────────────────────────────────────────────────────── ┤
│ 1–50 of 412                                          [ ‹ Previous ] [ Next › ]│
└─────────────────────────────────────────────────────────────────────────────┘
```

| Variant | Use |
|---|---|
| `comfortable` | Default, row 48 |
| `compact` (DS `dense`) | Long operational lists, row 40 |

Rules:
- Manual mode only: sort, filter, page are query state in the URL (DS-021, STD-WEB-13).
- First column is the identifier in mono and is the row link. The **whole row is one link target** to the record; secondary row actions sit in a trailing `⋯` (max one visible action button per row, used only when the spec gives the row a primary such as "Schedule pickup").
- Numbers and money right-aligned, `tnum`. Dates left-aligned. Status column uses `StateBadge size="sm"` with the row context: normal states `quiet`, exceptions `subtle` (DSC-13), so the exceptions are the only colour in the table.
- Quick filters are toggle chips with counts (counts are server-provided). Max four. Active filters show as removable chips above the table (research F10).
- Batch selection (leading checkboxes and a selection bar) only where the job is real: print labels, export (F10). No column chooser, no inline edit. No grouping by drag, no board toggle (DS-021).
- Below `md` the table becomes stacked rows using the `RecordList` row layout with the same query state (DS §6.7).

| State | Look |
|---|---|
| Hover (row) | `muted` background, cursor pointer |
| Focus (row) | ring inset around the row; arrow up/down moves between rows, Enter opens |
| Selected (row, when a side panel shows it) | `accent` + 3 px `nav-marker` on the left edge |
| Disabled row | Not used. A row that cannot be opened is not shown |
| Loading | Header + 8 static skeleton rows |
| Empty, first run | `EmptyState first-run` inside the table frame |
| Empty, filtered | `EmptyState filtered` with "Clear filters" |
| Error | `ErrorState inline` with Retry, toolbar kept |
| Offline / stale | Toolbar shows `StaleLabel` "Updated 10:42"; rows stay; online-only quick actions disabled |

**Do:** answer one question per table ("what's out", "what's due"). **Don't:** add more than 7 columns at lg; truncate an ID; use colour on a whole row to mean state.

**A11y:** semantic `<table>`; sort headers are buttons with `aria-sort`, change announced (DS-022); row count announced (`common.table.rows`); the row link is the first cell's link, and the row click is a pointer convenience only.

---

## 4. RecordList and rows

`RecordList` is the mobile list (FlashList) and, in its `inline` variant, the short web list on Home and inside cards (DS-050).

**Row anatomy (one row = one tap target):**
```
┌──────────────────────────────────────────────────────────┐
│ [■ Overdue]  R-1031 · Northwind Tech              3 days  │  ← leading stamp, title (mono id + name), trailing meta
│              4 laptops · due 3 Nov                     ›  │  ← context line, muted; chevron
└──────────────────────────────────────────────────────────┘
```
Slots: `.Leading` (stamp or icon), `.Title`, `.Context`, `.Trailing` (meta or `MoneyAmount`), `.Action` (one button, `inline` only), `.SectionHeader` (a label with a count: "Overdue (1)").

| Variant | Use |
|---|---|
| `plain` | Most lists |
| `grouped` | Sections by state or time ("Overdue · Today · Upcoming"). Section headers are labels, not lanes |
| `inline` (web) | Max 8 rows in a `Card`, with "Show all" as the footer link (Home, panels) |
| `selectable` | Pickers: leading checkbox; ineligible rows disabled with their reason as the context line (GP-039) |

| State | Look |
|---|---|
| Hover / pressed | `muted` / `accent` |
| Focus | ring inset |
| Disabled with reason (selectable) | Text `muted-foreground`, reason in the context line ("Reserved 15 Nov – 30 Dec, R-1044") |
| Loading | 6 static skeleton rows |
| Empty | `EmptyState` (first run) or "No matches" (filtered) |
| Error | `ErrorState inline` |
| Offline | Rows from the replica; on the phone, a row with a queued command shows "Saved on this phone" as its context line (never only a toast) |

**Do:** put the state first (left), `quiet` for normal states and `subtle` for exceptions (DSC-13), so a scan down the left edge finds the problems. **Don't:** nest buttons inside a tappable row (except the single `.Action` of `inline`, which then makes the row itself non-tappable); make swipe the only way to act.

**A11y:** each row is one element whose name is "state, title, context, meta"; the list announces its count; rows grow at 200% text.

---

## 5. StateBadge and StatusChip ("stamps")

**StateBadge anatomy:** `[icon 16] Word` · min height 24 (`sm`) / 28 (`md`) · padding 4 × 8 · radius 4 · `caption` (sm) or `label` (md).

| Appearance | Look | Use |
|---|---|---|
| `quiet` **NEW** (DSC-13, H-33 #2) | No tint, no border; role icon in `muted-foreground`, word in `foreground` | **Default in rows** (`DataTable`, `RecordList`, `AssetCard`, pickers) for `success` and `info` states: Available, Active, Out, Reserved, Returning, Returned, Synced |
| `subtle` | `<role>-subtle` tint, `<role>-icon` icon, `<role>-subtle-foreground` (step 12) text, no border | **Default in rows** for exceptions (`warning`, `danger`, `ai`): Overdue, Missing, Damaged, Failed, In inspection, Needs approval. Also every state in `RecordHeader`, review sheets and receipts |
| `solid` | `<role>` fill, `<role>-foreground` text and icon | The single most important exception on a record, in `RecordHeader` only. Max one per screen region |
| `outline` **NEW** (DSC-21) | `card` fill, 1 px `border`, ink text, role icon | Categories (`neutral` types like "Delivery", "Monthly") so they never look like state |

The composite picks `quiet` or `subtle` from its **context** (a `context="row" | "header"` prop set by `DataTable`, `RecordList` and `RecordHeader`), not from each screen, so no screen can colour a normal state by mistake.

**StatusChip** (command status) uses the same stamp shape with fixed words: "Reserving…" / "Saving…", "Saved on this phone" (replaces "Queued: saved on this device" as the one queued wording, DSC-22; queued only happens in the phone app), "Synced", "Not accepted: {reason}" + action ("Not accepted" replaces "Rejected" on web and mobile: plainer, and it does not sound like blame; founder ruling, mobile DS-C9, CMD-C1). It sits next to the record or in `PrimaryActionBar.Status`, never in a toast.

| State | Behaviour |
|---|---|
| Mapped | Icon + word from DS Appendix B |
| Unmapped | Neutral "Unknown status" (DS-018) |
| Change | The word swaps instantly (`duration-instant`); a polite live region announces it (DS-015). No colour fade |
| Wrap | Badges wrap to two lines, never truncate a state (Indic) |
| `synced` | Shown for 3 s after sync, then the chip disappears; the record's own StateBadge carries on |

**Do:** one stamp per fact. **Don't:** make a stamp clickable; colour a stamp by hand; use red for "offline" (offline is expected, `neutral`/`warning`).

**A11y:** text is the meaning; icon `aria-hidden`; static badges have no live region (avoids chatter); grayscale test must still tell states apart (DST-017).

---

## 6. RecordHeader and DetailLayout

**RecordHeader anatomy (web):**
```
Rentals / R-1042                                                       ← breadcrumb, caption, muted (moved here from the top bar, DSC-30)
R-1042  Northwind Tech                                   [■ Active]    ← mono id (mono-lg) + title-page + one solid stamp
1 Nov – 31 Jan 2027 · Monthly · 4 laptops · Riya Sharma receives       ← meta line (who has it)
Contract: terms v3, accepted by Riya Sharma, 2 Nov 11:42  ↗ PDF        ← proof line
                                  [ Change dates ] [ ⋯ ]  [ ■ Hand over ] ← PrimaryActionBar inline-top
─────────────────────────────────────────────────────────────────────── ← border-strong
```
Slots (DS): `.Title`, `.Identifier`, `.State`, `.Custodian`, `.Meta`, `.Queued`, `.Actions`; plus **`.Proof`** (NEW, DSC-23: one line linking the strongest proof: contract, signature, last inspection) and **`.Presence`** (the SHL-033 request, as a text slot).

**DetailLayout** (`two-pane` ≥ lg; `stacked` below):
```
┌ Header (full width) ──────────────────────────────────────────────────┐
├ Main (8 of 12 columns) ───────────────────┬ Side (4 of 12) ───────────┤
│ 1 What's in it (lines table)              │ Next (open actions)       │
│ 2 Money (money panel, owner/ops)          │ Custody (custody trail)   │
│                                           │ Links                     │
├ History (full width of Main) ─────────────┴───────────────────────────┤
│ ActionTimeline                                                        │
└───────────────────────────────────────────────────────────────────────┘
```
Rules: the order is the five questions (state → custodian → next → money → history). No tabs that hide state; a `?tab=history` tab is allowed only for long history (SRH-S03). Side panels are cards; main sections are plain sections divided by `section-gap`, not cards inside cards.

| State | Look |
|---|---|
| Queued | Last server state stamp + "Saved on this phone" chip next to it, never the intended state (DS-017) |
| Loading | Skeleton of the header and two section blocks |
| Not found / no access | Shell's SHL-S09 page (same for both) |
| Stale | `StaleLabel` in the meta line |
| Offline | Header readable; online-only actions disabled with reason |
| Error | `ErrorState page` keeps the breadcrumb |

**Do:** keep the header under 4 lines at lg. **Don't:** put two solid stamps in a header; put money above custody.

**A11y:** `.Title` is the `h1`; landmarks `main` and `aside`; skip link to History.

---

## 7. EmptyState (with ErrorState and LoadingSkeleton)

**Anatomy:**
```
        [icon 32, muted]
        No rentals yet                      ← title-section
        Reserve laptops for a customer.     ← body-lg, one sentence, says what goes here
        It takes about 2 minutes.
        [ ■ New rental ]                    ← one action (the screen's primary)
```
| Variant | Rule |
|---|---|
| `first-run` | What goes here + the one create action |
| `filtered` | "No matches" + "Clear filters" |
| `all-clear` **NEW** (DSC-24) | For Home and queues: "Nothing needs you right now." No action. Calm, `success` icon. (Home already has `hom.needs.empty`; this names the look) |
| `blocked` | Explains the prerequisite and links to it ("Add a rate for Dell Latitude 5440 first") |

`ErrorState`: same layout, `danger` icon, "We couldn't load this." + Retry + mono reference. `LoadingSkeleton`: static `muted` blocks in the final shape; one "Loading" label per region.

**Do:** one action, one sentence. **Don't:** illustrations, jokes, "Get started!" banners, invite-your-team nudges.

**A11y:** heading level from the page; the action is a normal button; skeleton region `aria-busy`.

---

## 8. ConfirmDangerous

**Anatomy (web dialog 480, mobile bottom sheet):**
```
┌ Reverse payment? ────────────────────────────────────────┐
│ This adds ₹60,000.00 back to Northwind Tech's balance.    │ ← consequence first, with numbers
│ The payment stays in the history as reversed.             │ ← what does not change (append-only)
│ Reason  [ Bounced cheque                       ▾ ]        │ ← typed reason when the command needs one
│                                                           │
│                       [ Cancel ]  [ ■ Reverse payment ]    │ ← focus starts on Cancel; danger fill
└───────────────────────────────────────────────────────────┘
```
| Variant | Use |
|---|---|
| `standard` | Reversal, cancel rental, retire, discard queued changes, sign out |
| `typed` | Irreversible and rare: type the ID to confirm (only where a spec requires) |
| `with-reason` | The solo-owner self-approval (WSP-053): required reason 10–200 characters with a counter |

| State | Behaviour |
|---|---|
| Default | Focus on Cancel; Esc and back gesture cancel (DS-029) |
| Disabled with reason | Confirm disabled until the reason is chosen: reason text under the button row |
| Pending | Confirm shows "Reversing…"; Cancel disabled; dialog cannot close by Esc while pending |
| Error | Dialog stays open with the error sentence above the buttons |
| Offline | Server-affecting dangerous actions (reversal, cancel rental, retire, self-approval) stay disabled "Needs connection". **Local-only** dangerous actions are exempt and work offline, for example "Remove from phone" for a queued change (founder ruling; CMD-029 sign-out rules still apply) |

**Do:** say what changes and what stays ("stays in the history"). **Don't:** use it for routine saves; put a plan or upgrade prompt inside (DS-052); write "Are you sure?".

**A11y:** `role="alertdialog"`, title = the question, description = consequence; focus trap and return.

---

## 9. MoneyAmount and PriceBreakdown

**MoneyAmount:** `₹1,20,000.00` in `tnum`, right-aligned in columns; qualifier as a stamp after the figure: `₹4,500 [◷ Estimated]`. Variants `compact` (drops zero paise), `exact`, `emphasis` (`display-number` size for the one figure that matters: "Due").

**PriceBreakdown anatomy (the "ledger sum"):**
```
3 × Dell Latitude 5440
  ₹1,500 a month × 3 months × 3                   ₹13,500.00
Expected deposit (held apart)                      ₹15,000.00
─────────────────────────────────────────────────────────────
Rent for this rental                               ₹13,500.00   ← total, title-card weight
Monthly rate from 1 Nov · whole periods · amounts exclude GST    ← .Note, caption
```
`gst` variant: Taxable value → CGST 9% + SGST 9% **or** IGST 18% → Total (DS-055).

| State | Look |
|---|---|
| `preview` | Qualifier "Estimated", note "Recalculates when you change dates or units" |
| Stale preview | Figures dimmed to `muted-foreground` + `warning` line "Price out of date. Updating…"; Reserve disabled with that reason (GP-040) |
| `final` | Qualifier "Billed" |
| Loading | Skeleton lines, same count |
| Error | "We couldn't price this. {reason}" e.g. `NO_PRICE_POLICY` → "Dell Latitude 5440 has no rate. Add one below." with a link to the rate field |
| Offline | Last preview kept, marked stale; online-only commit disabled |

**Do:** show the working (rate × periods × units). Keep the deposit visibly separate from rent. **Don't:** compute in the UI (server or shared domain function only); round differently per line; hide GST status.

**A11y:** a definition list or table; total read last; spoken amounts in full (`common.money.spoken`).

---

## 10. ActionTimeline (an event log, NOT a chat)

**Anatomy:**
```
History                                                     [ Show older ]
2 Nov · 11:42   Riya Sharma (recipient)   Acknowledged handover · GL-000123   Signature ↗
2 Nov · 10:05   Arjun K                   Handed over GL-000123 · 4 photos     Photos ↗
                  Note: "Charger box was opened"                               ← typed note of that event
1 Nov · 09:10   System                    Reserved 4 laptops
```
- A ruled ledger: three aligned columns (time in `tnum`, actor, what happened) plus a proof link. Not bubbles, not avatars in a column, not left/right alignment, nothing that reads as a conversation.
- Newest first **by when the event happened** in org time, not by when the server received it, grouped by day when longer than 10 events (DSC-27, research F22). An event recorded later than it happened says so inline: "Handed over 2 Nov 10:05 · recorded 2 h later from Arjun's phone". A reversal sits directly under the entry it reverses, with its reason.
- Variants: `full`, `compact` (last 3 + "See all history"), **`custody`** (NEW, DSC-25: the same component filtered to custody movements, drawn as a vertical spine: Warehouse → Arjun K (staff) → Riya Sharma (recipient), each node with time and method. Used in the detail side panel as "Who has it").

| State | Look |
|---|---|
| Loading | 3 skeleton rows |
| Empty | "No history yet" (`common.timeline.empty`) |
| Queued event | Row shows "Saved on this phone" in the proof column; time is the device time marked "(this phone)" |
| Offline | Local events shown; "Show older" disabled "Needs connection" |
| Error | Inline error with Retry for older pages |

**Do:** link every event to its proof. **Don't:** add any text input, reply, reaction, mention, unread marker, or "Add comment" (DS-020, DS-043). The only note is the typed note added from the event's own form (SA-S08).

**A11y:** ordered list; each item reads "time, actor, what happened"; "Show older" is a button.

---

## 11. AISuggestionPanel and AIProposalCard

**AISuggestionPanel anatomy** (always after, never mixed into, the human findings):
```
┌ ✦ AI suggestion: needs your review ───────────────────────────── (dashed violet border) ┐
│ Nothing changes until you confirm.                                                     │
│ [◇ Possible new damage]  Lid, top-left corner · return photo 3 vs handover photo 3      │
│   [before thumb] [after thumb]                         [ Dismiss ] [ Edit ] [ Confirm ]│
│ [◇ Possible missing item]  Charger not visible in return photos                        │
│                                                        [ Dismiss ] [ Edit ] [ Confirm ]│
└────────────────────────────────────────────────────────────────────────────────────────┘
```
- Container: `ai-subtle` tint is **not** used for the whole panel (too loud); the panel is `card` with a 1 px dashed `ai-border` and a violet sparkle icon in the title. Each finding uses an `ai` subtle stamp.
- Buttons per finding are `secondary`/`quiet`, never the screen's ink primary: the screen's primary stays the human decision ("Mark ready" or "Save inspection").
- `AIProposalCard`: same frame; `.Source` (what was typed, quoted, read-only), `.Proposal` (definition list of typed fields), then Reject · Edit and accept · Accept.

| State | Look |
|---|---|
| Analysing | "Checking photos…" with a static icon; the human flow is never blocked by it |
| Undecided | As drawn |
| Confirmed / dismissed | The finding collapses to one line with the human's name and time ("Confirmed by Ravi, 3 Nov 10:12") and moves to the human findings list |
| Failed | "AI check didn't run. Compare the photos yourself." and the compare view |
| Offline | Cached findings shown; Confirm/Dismiss disabled "Needs connection" |
| Disabled with reason | Technician sees findings only for assigned work |

**Do:** link every finding to the exact frames; place the panel in the right column at lg, below findings when narrow (EVD-S05). **Don't:** show a confidence percentage as a verdict; auto-apply; offer a free-text prompt box; use AI wording like "AI found".

**A11y:** labelled region; decisions announced politely; no auto-focus.

---

## 12. OfflineBanner and StaleLabel

**OfflineBanner** (web `app` variant, below the top bar, full width of main):
```
│▌ ⊘ Offline. You can still view everything. Reservations, approvals and payments need connection. │
```
- `neutral`-tinted (`muted` background) with a 3 px `warning-border` left edge and a `wifi-off` icon. Not red: offline is expected.
- One line on web. Mobile uses the `compact` variant (DS-056) with "What works?".
- When back online: "Back online. Syncing 3 changes…" for 3 s, then hides.

**StaleLabel:** `Updated 10:42` in caption muted next to the page title or table toolbar; becomes `warning` icon + "May be out of date: last updated 9:05" past the SDK threshold.

| State | Look |
|---|---|
| Hidden | Online and fresh |
| Offline | Banner visible, once per transition announced |
| Reconnecting | Banner text "Reconnecting…" with static icon |
| Stale | Label shown; nothing else changes |
| Error (sync failed) | Banner "Sync paused. {reason}" + action ("Sign in again") |

**Do:** pair online-only actions with "Needs connection". **Don't:** stack banners (max one global banner; the held-commands notice goes into the same slot by priority: update-required > re-auth > offline > held); block the screen; use a toast.

**A11y:** `role="status"`, polite; not repeated on route change.

---

## 13. PlanBanner and UpgradeSheet

**Placement rule first** (DS-052): owner only, entry-point screens only (Home, Settings → Plan and billing, import review, new-rental entry, invite entry). Never on handover, return, inspection, deposit, capture, uploads, an executing action, the outbox, any `/l/` page, any `ConfirmDangerous`, and never to warehouse or technician (they see the one line "Your workspace plan needs attention. Ask your owner.").

**PlanBanner anatomy** (one quiet line at the top of Home's content, below the page title):
```
│ ⓘ Trial: 12 days left. Your data stays when you choose a plan.        [ See plans ]  [ ✕ ] │
```
- `card` with a 1 px `border`; `info` icon; text in ink. `ending` uses `warning` icon; `custody_safe` and `past_due` use `warning` icon and cannot be dismissed. Never red, never animated, never two banners.
- The action is a `secondary` button so Home keeps its own primary.

**UpgradeSheet** (web dialog 560, mobile sheet):
```
┌ You've reached 250 laptops on Starter ─────────────────────────┐
│ Import of 410 laptops would take you to 410 of 250.            │ ← .Reason with numbers
│ Current: Starter · ₹1,499 a month + 18% GST                    │ ← .Current
│ ┌ Growth · Recommended ─────────────┐                          │ ← .Options (PlanCard)
│ │ ₹3,999 a month + 18% GST          │                          │
│ │ 1,000 laptops · 10 users          │                          │
│ └───────────────────────────────────┘                          │
│                        [ Not now ]  [ ■ See plans ]            │ ← .Later always present
└────────────────────────────────────────────────────────────────┘
```
| State | Behaviour |
|---|---|
| `limit_warning` (80%) | Informational; the user's own action continues after "Not now" |
| `limit_reached` | Explains; the entry action is disabled with reason; "Not now" returns to where they were |
| `trial_ending` | Days left; never blocks returns or payments (custody-safe) |
| Price loading | Primary disabled "Loading price…" |
| Offline | Primary disabled "Needs connection"; "Not now" works |

**Do:** open only when the user starts something that hits a limit. **Don't:** open on page load; block an import in a trial; show it mid-task.

**A11y:** dialog with focus trap, heading first, Esc = Not now.

---

## 14. ScanField (web) and the scan pattern

**Anatomy:**
```
Scan or type a serial
[ ⌖ │ GL-000125▍                               │ Webcam ]   ← autofocused in flows; 48 px tall
✓ GL-000125 matched. 3 of 4 scanned.                       ← result line, success icon + text, polite
✗ Wrong laptop. GL-000140 is not on this handover. Scan GL-000126.   ← danger icon + text, names both
Can't scan? [ Enter serial instead ]                        ← always visible, never in a menu
```
- Accepts a keyboard-wedge burst (USB scanner), typing (last 4 characters search first, CAT-028), or the webcam.
- `continuous` variant in handover and return (GP-067): the field clears and stays focused after each accepted scan; the unit list beside it updates and the row "settles" (600 ms `success-subtle` tint). The result line leads with the model and the **last 4 serial characters in `mono-lg`** ("Dell Latitude 5440 · …0125"), and the running count "3 of 4 scanned" (research F14, F17).
- Where a scan is only a list entry until the step completes, the row has an inline "Remove" (quiet button) with no confirm dialog (research F4). Where each accepted scan is already a committed command (the web counter handover sends `handover.scanOut` per scan, GP-S12), there is no "Remove"; how to undo a wrong committed scan is an open item for the rental-golden-path writer (SC-GP-11).
- Manual path: "Enter serial instead" opens an inline picker of the expected units (not all units, last-4 search first). The required reason is **one tap from a fixed list** ("Label can't be scanned", "Label missing", "Label damaged"), shown as buttons; nothing is chosen for the user (founder ruling). Method recorded as `manual` (DS-026).
- Sound: a short tick on success, a low double tone on mismatch, if enabled. Text always.

| State | Look |
|---|---|
| Ready | Hint "Ready to scan" in the result line |
| Matched | Success line; field clears (continuous) |
| No match | "No laptop with serial …" + "Search by last 4 characters" |
| Wrong unit | Danger line naming scanned and expected units; field stays (continuous) |
| Already scanned | `neutral` "GL-000125 is already scanned." No sound error |
| Disabled with reason | "Needs connection" (web flows are online-only, GP-064) with "Use my phone" beside it |
| Webcam denied | "Camera is off. Use a USB scanner or type the serial." |
| Loading | "Checking…" for lookups that go to the server |

**Do:** keep focus in the field during a batch; show the expected list next to it. **Don't:** require the webcam; auto-submit a manual entry without a reason; show only a coloured flash.

**A11y:** results in a polite live region; the field has a visible label; webcam preview is decorative with an equivalent text instruction.

---

## 15. Other composites (short notes)

| Composite | Look and interaction notes |
|---|---|
| `WizardSteps` | Used only for physical step flows (handover, return, import). A thin line of step names: done = check icon + name, current = ink name + `aria-current`, later = muted. `compact` below md: "Step 2 of 3: Photos and signature". **Replaces the `StepHeader` name used in GP §6.3** (DSC-26) |
| `CountTile` | Card 1 px border; label (`label`), value (`display-number`), caption; `attention` adds a 3 px `<role>-border` top edge + role icon by the label. The whole tile is one link |
| `ConflictAlternatives` | Inline under the conflicting line, not a separate page: reason sentence, then up to 3 options as `RecordList selectable` rows with "Use this one" buttons (`secondary`) |
| `AccessoryChecklist` | One row per item: name, then a two-option segmented control with nothing selected at start, in **context words**: "Packed · Missing" at delivery (`handover`), "Came back · Missing" at return (`return`); "Present · Missing" only where the context is neutral (founder ruling, mobile DS-C7). Progress "2 of 3 checked" (polite). No "all present" shortcut (see flows-web "not simplified") |
| `SignaturePad` | Two equal tabs at the top: "Draw" · "Type name". Typed path: full name + the unticked "I confirm this is my signature" checkbox, on every platform, including the staff phone (founder ruling: evidence strength beats one tap). New slot `.Units` lists every laptop the recipient confirms (SC-GP-06). Pad 2:1 ratio, `sunken` well, baseline rule, "Clear" quiet button |
| `EvidenceUploader` / `EvidenceGrid` | Thumbnails 4:3 with the evidence stamp on each; counter "3 of 4 photos stored" above; failed items keep their slot with Retry. `compare` variant puts handover and return photos of the same angle side by side |
| `ApprovalBanner` | `info` banner at the top of the record's main column: "Waiting for approval: deposit deduction ₹1,200, proposed by Ravi." Approve/Reject only when `can()` allows; proposer sees the reason line |
| `OrgDate` | Plain text; `.Tz` appears only when device and org timezone differ: "28 Oct 2026 (India time)" |
| `UsageMeter` | Thin bar (4 px, `sand 9` fill on `muted`) + "212 of 250" in `tnum` + text level ("Close to limit" with warning icon at 80%) |

## 16. Share link (pattern, not a new composite)

Founder decision H-33 #4. A secure link (handover acknowledgement, device page, extension request, vendor upload) can be handed to a person through the channel they already use, usually WhatsApp.

```
Riya Sharma can confirm on her own phone.
[ Share link ]   [ Copy link ]   Email it to riya@northwind.in
Works once, until 6 Nov (the link's own expiry). Share it only with Riya.
```

| Rule | Detail |
|---|---|
| One-way only | "Share link" opens the **operating system's share sheet** (mobile) or the browser's Web Share sheet where available; otherwise it falls back to "Copy link". Gearlivo sends nothing through WhatsApp itself, reads no replies, shows no conversation, and stores nothing about where it was shared |
| Same link, same rules | The shared URL is the same capability link (single purpose, expiry, revocable, OTP step-up where required; §5.1 #10, secure-links). Sharing does not widen what the link can do |
| Say who it is for | The line under the buttons names the recipient and the expiry, so staff do not forward it to a group by habit |
| Email stays | The existing outbound email notice stays as the third option (`notifications`), unchanged |
| Built from | `Button` (secondary) + `DisabledReason` + copy keys. Not a new composite; no message text field (DS-043) |
| States | Offline: "Share link" still works if the link was already issued; issuing a new link needs connection. Revoked or used: the buttons are replaced by the link's `StateBadge` |

## 17. Things no component may become

No board, kanban, inbox, bell, unread count, chat, comment thread, reply box, mention, reaction, activity feed (DS-043, SHL-016, guardrails §2). If a design needs "talk about this", the answer is a typed reason field in the form that makes the change.
