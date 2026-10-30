# Web information architecture and layouts

- **Owner:** lead product designer · **Date:** 2026-10-30 · **Status:** Proposal
- **Behaviour source:** [app-shell spec](../specs/app-shell/spec.md) (navigation, roles, guards, H-9 hidden tabs). This file sets the web layout, templates, grid, keyboard model and search placement. Changes to the shell are listed in [spec-change-list.md](spec-change-list.md) (SHC-xx).
- **Mobile:** the field app is designed by the mobile designer in `docs/design/mobile-*`, using [design-language.md](design-language.md). This file covers the web admin and link pages only.

## 1. Navigation per role

### 1.1 What stays

- Sidebar items, order and gates stay as SHL-012 and the §3.1 matrix: Home, Assets, Rentals, Actions, Customers, Vendors, Finance, Reports, Settings. Items with no read scope are **hidden**, not disabled (H-9).
- The same order as the mobile tabs (Home, Assets, Rentals, Actions) so people learn one map.
- No bell, inbox, feed or unread count anywhere (SHL-016). The only count in navigation is the unsynced count, which is sync state.

### 1.2 What changes (layout only, SHC-01)

The nine items are split into three visual groups by spacing and a hairline, **without group headings** (headings are noise for 9 items):

```
 [▣ gearlivo]                 ← Finder-G horizontal lockup, 20 px high in the 56 px header row (H-33 #1)
 Acme Rentals ▾               ← org name; switcher chevron only with 2+ orgs (v1.x)

 Continue setup · 3 of 8      ← only until the workspace is activated (research F23); opens the checklist

 Home                         ← group 1: start here

 Assets                       ← group 2: the daily work
 Rentals
 Actions

 Customers                    ← group 3: people and money
 Vendors
 Finance
 Reports
 ─────────
 Settings                     ← pinned to the bottom
 Help ↗                       ← HelpLink (platform-admin-and-support §5.y), opens docs
```

Selected item: `primary-subtle` background, `primary-subtle-foreground` text, 3 px `nav-marker` bar on the left, and `aria-current="page"`. Never colour alone: the bar and weight 600 also mark it.

Logo (H-33 #1, [BRAND.md](../brand/BRAND.md) §6): horizontal lockup at 20 px when the sidebar is expanded; the mark alone at 24 px in the md icon rail and in the narrow top bar. Ink artwork on light, `-dark` artwork in dark mode. The "Continue setup" row (SHC-06) is a quiet row with a text progress, not a badge; it disappears at activation (ONB-004).

Office web screens ship in English at launch; field screens and link pages ship in English and Hindi (H-33 #3). Web composites shared with link pages are still tested with Devanagari (design-language §3.4).

### 1.3 Per-role sidebar

| Role | Group 1 | Group 2 | Group 3 | Footer | Items |
|---|---|---|---|---|---|
| owner | Home | Assets · Rentals · Actions | Customers · Vendors · Finance · Reports | Settings | 9 |
| operations | Home | Assets · Rentals · Actions | Customers · Vendors · Reports | (none) | 7 |
| warehouse | Home | Assets · Rentals (read-only) · Actions | (none) | (none) | 4 |
| technician | Home | Assets (assigned) · Actions (assigned) | (none) | (none) | 3 |

An empty group collapses with its spacing. A warehouse user sees a short, calm sidebar, not a sidebar full of locked items.

### 1.4 Top bar (SHC-02)

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ [≡]  [⌕ Search or scan a serial…                       ⌘K ]        ◉ Synced   [RK ▾]   │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

- **Search is a wide field**, left-aligned after the sidebar trigger, 480 px max. It is a button that opens the SRH-S01 palette (behaviour owned by search-and-history); it looks like a field so people find it.
- **Breadcrumbs move out of the top bar** into the page header, directly above the `h1` (SHL-013, SHL-014 change). The top bar becomes the same on every page, and the crumb sits next to the thing it describes.
- Right side: the sync indicator (icon + text, SHL-026), then the user menu (Profile & sessions, Unsynced changes, Switch organization when 2+, Sign out).
- No "New" button in the top bar: each page has its own primary. Creating from anywhere is in the ⌘K palette ("New rental", "Record payment").

### 1.5 Where each job lives (web)

| Job | Where | Primary on that page |
|---|---|---|
| See what needs me | Home | The top row's action |
| Reserve laptops | Rentals → New rental (one page; step wizard below md) | "Reserve for ₹X" |
| Hand over at the desk | Rental detail → "Hand over" → counter handover | "Complete N handovers" |
| Take a return at the desk | Rental detail → "Receive return" → counter return (proposed GP-S14) | "Receive N laptops" |
| Inspect and make ready | Asset detail or Actions → inspection | "Mark ready" |
| Change dates | Rental detail → "Change dates" (dialog) | "Apply now" / "Propose" |
| Record a payment | Rental money panel or customer statement → dialog | "Record payment" |
| Approve a charge or action | Home row → review sheet | "Approve" |
| Import a file | Assets → Import | "Check file" → "Import N laptops" |
| Plan and billing (owner) | Settings → Plan and billing | Depends on plan state |

## 2. Grid and breakpoints

| Name | Min width | Columns | Gutter | Page gutter | Sidebar |
|---|---|---|---|---|---|
| base | 0 | 4 | 16 | 16 | Off-canvas drawer |
| `sm` | 640 | 4 | 16 | 16 | Drawer |
| `md` | 768 | 8 | 24 | 24 | Icon rail 56 px with accessible names (UX review §7 risk 1) |
| `lg` | 1024 | 12 | 24 | 32 | Expanded 240 px |
| `xl` | 1280 | 12 | 24 | 40 | Expanded 240 px |
| `2xl` **NEW** (SHC-03) | 1536 | 12 | 32 | 40 | Expanded 240 px; content centred at `list-max` 1440 |

Breakpoints stay as DS-012, plus `2xl` only to stop very wide tables from stretching. Sidebar width changes from 256 to **240** (a multiple of the 8 grid that leaves room for the 12-column main at 1024).

Content widths: list and dashboard pages up to 1440; detail pages up to 1280 (main 8 columns, side 4); forms 720; long text 640; dialogs 480 (confirm), 560 (forms), 640 (review with photos). Link pages: 360–480 single column (DS-033).

## 3. Page templates

Five templates. Every web screen in every spec maps to one of them; the mapping table is at the end of this section.

### 3.1 List page

**Use:** Rentals, Assets, Actions, Customers, Vendors, Finance receivables, Import history.

**Structure:** page header (title, count, primary) → toolbar (search, up to 3 filters, up to 4 quick filters) → `DataTable` → pagination. No side panel in v1.

Desktop (xl):
```
┌────────┬───────────────────────────────────────────────────────────────────────────────────┐
│ [mark] │ [≡] [⌕ Search or scan a serial…                    ⌘K ]          ◉ Synced  [RK ▾] │
│ Acme ▾ ├───────────────────────────────────────────────────────────────────────────────────┤
│        │ Rentals                                                         [ ■ New rental ]  │
│ Home   │ 48 rentals · Updated 10:42                                                         │
│        │                                                                                   │
│ Assets │ [/ Search rentals…            ] [Status ▾] [Customer ▾] [Dates ▾]                │
│▌Rentals│ (Overdue 7) (Due this week 12) (Reserved 9)                          [Clear all]  │
│ Actions│ ┌───────────────────────────────────────────────────────────────────────────────┐ │
│        │ │ Rental ▲   Customer          Status         Dates             Laptops     Due │ │
│ Custom.│ │ R-1042     Northwind Tech    ● Active       1 Nov – 31 Jan          4      ₹0 │ │
│ Vendors│ │ R-1031     Northwind Tech    ▲ Overdue      1 Oct – 31 Oct          4 ₹1,20,000│ │
│ Finance│ │ R-1040     Helio Edu         ◷ Reserved     6 Nov – 5 Feb          10      ₹0 │ │
│ Reports│ │ …                                                                             │ │
│ ────── │ └───────────────────────────────────────────────────────────────────────────────┘ │
│Settings│ 1–50 of 48                                                [ ‹ Prev ] [ Next › ]   │
└────────┴───────────────────────────────────────────────────────────────────────────────────┘
```

Narrow (< md, 390 px):
```
┌──────────────────────────────────────┐
│ [≡] [⌕ Search…        ]  ◉   [RK]    │
├──────────────────────────────────────┤
│ Rentals                              │
│ 48 rentals · Updated 10:42           │
│ [/ Search rentals…         ] [Filter]│
│ (Overdue 7) (Due this week 12) →     │  ← chips scroll sideways
│ ┌──────────────────────────────────┐ │
│ │ ▲ Overdue                        │ │
│ │ R-1031 · Northwind Tech        › │ │
│ │ 4 laptops · ended 31 Oct  ₹1,20,000│
│ ├──────────────────────────────────┤ │
│ │ ● Active                         │ │
│ │ R-1042 · Northwind Tech        › │ │
│ │ 4 laptops · 1 Nov – 31 Jan       │ │
│ └──────────────────────────────────┘ │
│ [ Load more ]                        │
├──────────────────────────────────────┤
│ [ ■        New rental             ]  │  ← sticky-bottom primary below md
└──────────────────────────────────────┘
```

### 3.2 Detail page

**Use:** Rental, Asset, Action, Customer, Vendor, Charge.

**Structure:** `RecordHeader` (breadcrumb, mono ID + title, one solid stamp, meta line, proof line, actions) → `DetailLayout two-pane` (main: contents and money; side: next actions, custody trail, links) → History.

Desktop (xl):
```
┌────────┬───────────────────────────────────────────────────────────────────────────────────┐
│        │ [≡] [⌕ Search or scan a serial…                    ⌘K ]          ◉ Synced  [RK ▾] │
│        ├───────────────────────────────────────────────────────────────────────────────────┤
│        │ Rentals / R-1042                                                                  │
│        │ R-1042  Northwind Tech                                           [■ Reserved]     │
│        │ 1 Nov – 31 Jan 2027 · Monthly · 4 laptops · Riya Sharma receives                  │
│        │ Contract: terms v3, not accepted yet                                             │
│        │                         [ Change dates ] [ Schedule delivery ] [⋯] [ ■ Hand over ]│
│        │ ─────────────────────────────────────────────────────────────────────────────────── │
│        │ ┌ Laptops ─────────────────────────────────────┐ ┌ Next ────────────────────────┐ │
│        │ │ Laptop      Recipient     Line       Custody │ │ No delivery scheduled yet.   │ │
│        │ │ GL-000231   Riya Sharma   ◷ Reserved  Shelf  │ │ Hand over at the desk, or    │ │
│        │ │ GL-000232   Riya Sharma   ◷ Reserved  Shelf  │ │ schedule a delivery.         │ │
│        │ │ GL-000234   Kabir Mehta   ◷ Reserved  Shelf  │ ├ Who has it ──────────────────┤ │
│        │ │ GL-000236   Kabir Mehta   ◷ Reserved  Shelf  │ │ ● Warehouse, Shelf B2        │ │
│        │ └──────────────────────────────────────────────┘ │   since 12 Oct               │ │
│        │ ┌ Money ───────────────────────────────────────┐ ├ Links ───────────────────────┤ │
│        │ │ Due now                              ₹0.00   │ │ None yet                     │ │
│        │ │ Rent from 1 Nov  ₹6,000 a month · Scheduled  │ └──────────────────────────────┘ │
│        │ │ Deposit expected ₹20,000 · not received      │                                  │
│        │ │                     [ Record deposit ]       │                                  │
│        │ └──────────────────────────────────────────────┘                                  │
│        │ History                                                                           │
│        │ 1 Nov · 09:10  Priya S  Reserved 4 laptops                                        │
└────────┴───────────────────────────────────────────────────────────────────────────────────┘
```

Narrow (< lg stacks; < md shown):
```
┌──────────────────────────────────────┐
│ [≡] [⌕ Search…        ]  ◉   [RK]    │
├──────────────────────────────────────┤
│ Rentals / R-1042                     │
│ R-1042                               │
│ Northwind Tech        [■ Reserved]   │
│ 1 Nov – 31 Jan 2027 · 4 laptops      │
│ Contract: not accepted yet           │
│ [Change dates] [Schedule delivery] ⋯ │
│ ── Laptops ───────────────────────── │
│ ◷ Reserved  GL-000231 · Riya Sharma  │
│ ◷ Reserved  GL-000232 · Riya Sharma  │
│ … 2 more                             │
│ ── Next ──────────────────────────── │
│ ── Who has it ────────────────────── │
│ ── Money ─────────────────────────── │
│ ── History ───────────────────────── │
├──────────────────────────────────────┤
│ [ ■          Hand over             ] │
└──────────────────────────────────────┘
```

### 3.3 Flow page (physical steps)

**Use:** counter handover, counter return, import, inspection. Not used for forms that fit one page (New rental, quick start: those use the form layout of 3.4 with a preview column).

**Structure:** focused frame: breadcrumb + title + "Exit" (no sidebar collapse needed; the sidebar stays but the page has its own sticky footer) → `WizardSteps` → step body (two columns at lg: work area left, running list right) → sticky `PrimaryActionBar` footer.

Desktop (xl):
```
┌────────┬───────────────────────────────────────────────────────────────────────────────────┐
│        │ Rentals / R-1042 / Hand over                                                       │
│        │ Hand over R-1042 · Northwind Tech                                   [ Use my phone ]│
│        │ ✓ Check laptops ─── ● Photos and signature ─── ○ Receipt                           │
│        │ Each laptop needs 4 photos. About 2 minutes each.                                  │
│        │ ┌ Work area (7 cols) ───────────────────────────┐ ┌ Laptops (5 cols) ───────────┐  │
│        │ │                                               │ │ ✓ GL-000231  ready          │  │
│        │ │   (scan field / photo slots / signature)      │ │ ● GL-000232  2 of 4 photos  │  │
│        │ │                                               │ │ ○ GL-000234  waiting        │  │
│        │ └───────────────────────────────────────────────┘ └─────────────────────────────┘  │
│        ├───────────────────────────────────────────────────────────────────────────────────┤
│        │ ⓘ Add 2 more photos for GL-000232 to continue.                                     │
│        │ [ Exit ]                                   [ Back ]  [ ■ Next: signature ]         │
└────────┴───────────────────────────────────────────────────────────────────────────────────┘
```

Narrow:
```
┌──────────────────────────────────────┐
│ ← Hand over R-1042        [My phone] │
│ Step 2 of 3: Photos and signature    │
│ ▸ Laptops: 1 ready, 2 to go          │  ← the running list collapses to a disclosure
│ ┌──────────────────────────────────┐ │
│ │ GL-000232 · Riya Sharma          │ │
│ │ [photo] [photo] [ + ] [ + ]      │ │
│ │ 2 of 4 photos stored             │ │
│ └──────────────────────────────────┘ │
├──────────────────────────────────────┤
│ ⓘ Add 2 more photos to continue.     │
│ [ ■      Next: signature          ]  │
└──────────────────────────────────────┘
```

Rules: leaving keeps progress (everything accepted is already on the server, GP-064). "Exit" is a quiet button, not a dangerous one. Focus moves to the step heading on each change (GP-053).

### 3.4 Form page and settings

**Use:** New rental (one page), first-rental quick start, create customer, billing details, workspace settings, price policies' dialog when long.

**Structure:** title + one sentence of purpose → numbered sections in one column (720) → optional sticky preview column at lg (for anything that costs money) → sticky footer with the primary.

Settings use the same form layout with a **left settings menu** (sub-navigation) at lg: General, Team, Rates and deposits, Contract terms, Labels, AI checks, Plan and billing, Audit log. Below lg the menu becomes a list page and each item its own page.

Desktop (xl), New rental:
```
┌────────┬───────────────────────────────────────────────────────────────────────────────────┐
│        │ Rentals / New rental                                                              │
│        │ New rental                                                                        │
│        │ ┌ Form (7 cols, max 720) ───────────────────────────┐ ┌ Price (5 cols, sticky) ─┐ │
│        │ │ 1 Customer                                         │ │ 2 × Dell Latitude 5440   │ │
│        │ │ [ Northwind Tech                      ▾ ]          │ │ ₹1,500 a month × 3 × 2   │ │
│        │ │ 2 Who receives the laptops                         │ │ Total ₹9,000 excl. GST   │ │
│        │ │ (•) Riya Sharma (contact)  ( ) Someone else        │ │ Deposit (held apart)     │ │
│        │ │ 3 Dates                                            │ │              ₹10,000.00  │ │
│        │ │ [ 1 Nov 2026 ] to [ 31 Jan 2027 ]  Monthly ▾       │ │ Terms version 3 applies  │ │
│        │ │ 4 Laptops                                          │ │ (rent, whole periods)    │ │
│        │ │ [ Dell Latitude 5440 ▾ ] × [ 2 ]                   │ └──────────────────────────┘ │
│        │ │ GL-000231, GL-000232 (Grade A)   [ Change laptops ]│                              │
│        │ └────────────────────────────────────────────────────┘                              │
│        ├───────────────────────────────────────────────────────────────────────────────────┤
│        │ [ Cancel ]                                            [ ■ Reserve for ₹9,000 ]    │
└────────┴───────────────────────────────────────────────────────────────────────────────────┘
```

The sticky price card is the review: everything that will be committed is visible beside the form, so there is no separate review page at md and above (H-33 #6, research F2, F3). The button repeats the total.

Narrow (< md): **the step wizard is the fallback** (H-33 #6). The same four sections become four short steps ("Step 2 of 5: Dates"), and step 5 is a review page with "Change" links per section, then "Reserve for ₹9,000". On every step the price shows as a collapsed line above the sticky footer: "₹9,000 excl. GST · 3 months · Details ▾".

Settings (xl):
```
┌────────┬──────────────────┬────────────────────────────────────────────────────────────────┐
│        │ Settings         │ Rates and deposits                                             │
│        │ General          │ What each laptop model earns. Changes apply to new rentals.    │
│        │ Team             │ ┌ DataTable compact ───────────────────────────────────────────┐ │
│        │▌Rates & deposits │ │ Model             Rate            Deposit   Late fee  From   │ │
│        │ Contract terms   │ │ Dell Latitude 5440 ₹1,500 a month ₹5,000   100%    1 Oct   │ │
│        │ Labels           │ │ HP ProBook 440    ▲ No rate yet                    [Add rate]│ │
│        │ AI checks        │ └────────────────────────────────────────────────────────────┘ │
│        │ Plan and billing │                                                [ ■ Add rate ] │
│        │ Audit log        │                                                                │
└────────┴──────────────────┴────────────────────────────────────────────────────────────────┘
```
(Moving price policies from Finance → Pricing to Settings → Rates and deposits is proposed in SHC-04; Finance keeps money that moves, Settings keeps rules.)

### 3.5 Dashboard (Home)

**Use:** Home for owner and operations (HOM-S01), Home for warehouse and technician on web (HOM-S02), Finance home (RF-S03).

**Structure:** date line + freshness → optional `PlanBanner` (owner) → "Needs you" (the biggest block, first) → today strip or fleet tiles → due back. One primary: the top row's action.

Desktop (xl), owner:
```
┌────────┬───────────────────────────────────────────────────────────────────────────────────┐
│        │ Good morning, Priya                      Tue 28 Oct · India time · Updated 10:42  │
│        │ ⓘ Trial: 12 days left. Your data stays when you choose a plan.   [See plans]  ✕   │
│        │ ┌ Needs you (4) ─────────────────────────────────────────────┐ ┌ Due back this week┐│
│        │ │ ▲ Overdue   R-1031 · Northwind Tech · 4 laptops · 3 days    │ │ 3 Nov  R-1031  4  ││
│        │ │                                       [ ■ Schedule pickup ] │ │ 4 Nov  R-1037  2  ││
│        │ │ ◆ Approval  Deposit deduction ₹1,200 · R-1029 · by Ravi     │ │ 6 Nov  R-1040 10  ││
│        │ │                                               [ Review ]    │ │ Open due list ›   ││
│        │ │ ✦ AI        1 proposal to review                [ Review ]  │ └───────────────────┘│
│        │ │ ✉ Notice    Return reminder not delivered  [ Open notice ]  │                      │
│        │ │ Show all ›                                                  │                      │
│        │ └─────────────────────────────────────────────────────────────┘                      │
│        │ Fleet                                                                             │
│        │ ┌Available┐ ┌Out──────┐ ┌In work──┐ ┌Overdue──┐ ┌Reserved, 7 days┐                 │
│        │ │  212    │ │  168    │ │   19    │ │▲   7    │ │      24         │                 │
│        │ └─────────┘ └─────────┘ └─────────┘ └─────────┘ └─────────────────┘                 │
│        │ 412 units = 212 available + 168 out + 19 in work + 13 not in fleet                │
└────────┴───────────────────────────────────────────────────────────────────────────────────┘
```

Narrow: Needs you (rows stacked, each with its button full width below it; only the top row's button is ink), then Fleet tiles in a 2-column grid, then Due back.

### 3.6 Template mapping

| Template | Screens |
|---|---|
| List | GP-S01, GP-S06, SA-S05, CUR-S01, CAT-S01, CAT-S04, RF-S03, ONB-S08, SUB-S06, HOM-S03, HOM-S04, HOM-S05 |
| Detail | GP-S05, CAT-S02, SA-S02, CUR-S02, CUR-S04, RF-S04, RF-S08, SUB-S03 |
| Flow | GP-S12, GP-S14 (proposed), GP-S09 (web), ONB-S03…S07 |
| Form / settings | GP-S02 (one page), ONB-S10, CUR-S03, CAT-S03, RF-S11, SUB-S01, SUB-S02, SUB-S07, WSP-S06, Settings pages |
| Dashboard | HOM-S01, HOM-S02 (web), RF-S03 header |
| Dialog | RF-S02, RF-S05, RF-S06, RF-S07, EXN-S01, EXN-S04, SA-S03, SA-S06, SA-S07, SA-S08, HOM-S06, ONB-S09, SUB-S08 |
| Link page | GP-S10, EXN-S02, EVD-S07, all `/l/` pages (360–480, `LinkPageShell`) |

## 4. Keyboard model and shortcuts

Keyboard use is a first-class path (DS-036). Shortcuts are few, discoverable and safe with barcode scanners.

| Keys | Does | Where |
|---|---|---|
| `⌘K` / `Ctrl+K` | Open search and commands (find a record, or run "New rental", "Record payment", "Go to Settings") | Everywhere (SHL-013) |
| `/` | Focus the list's own search box | List pages |
| `g` then `h` · `a` · `r` · `t` · `c` · `f` | Go to Home · Assets · Rentals · Actions (`t`, because `a` is Assets) · Customers · Finance | Everywhere, only if the item is in the user's sidebar |
| `↑` `↓`, `Enter` | Move between table rows, open the row | Tables, lists |
| `⌘Enter` / `Ctrl+Enter` | Run the primary action of the open dialog or form | Dialogs, form pages, flow steps |
| `Esc` | Close the dialog, sheet, menu or palette; never cancels a flow | Overlays |
| `?` | Show the shortcut list | Everywhere |

Rules:
- **No single-letter command shortcuts.** A keyboard-wedge scanner types fast; a single letter that acts would fire by accident. `g` sequences only navigate, and the key handler **ignores keystrokes arriving faster than 30 ms apart** (scanner speed) and treats such a burst ending in Enter as a scan (SHC-05).
- **Scan anywhere (SHC-05, v1.x):** a scanner burst when focus is not in a text field opens the scanned asset (the same lookup as the ⌘K palette's scan result, CAT-S07). Inside a flow, the burst goes to that flow's `ScanField`.
- Shortcuts appear in the ⌘K list next to each command and in tooltips (as `kbd` hints), never as the only way to do something.
- Focus order = visual order; skip link first (SHL-045); on route change focus goes to the `h1` (SHL-047).

## 5. Search placement

| Surface | Placement | Notes |
|---|---|---|
| Global (web) | Wide field in the top bar, "Search or scan a serial… ⌘K". Opens SRH-S01 | Opens with **Recent** records before typing (research F5). Accepts the last 4 characters of a serial (CAT-028), rental IDs, customer and recipient names. Results grouped by type, scan results first |
| Below md | Search icon in the top bar opens the same palette full-width | |
| List pages | Their own search box at the left of the toolbar (`/`) scoped to that list | Server-side query (DS-021) |
| Inside flows | The `ScanField` is the search: expected units first | |
| Link pages | None | One task per link |

## 6. Responsive rules (summary)

- Sidebar: expanded ≥ lg, icon rail md–lg (every rail item has a visible tooltip **and** an accessible name), drawer < md.
- `DetailLayout` stacks below lg; the side panel goes after Main, before History.
- `DataTable` becomes `RecordList` rows below md with the same query state.
- `PrimaryActionBar` is `inline-top` on record pages ≥ md, `sticky-bottom` on flows and forms always, and on everything below md.
- Dialogs become full-height sheets below sm.
- No horizontal page scroll at any width ≥ 320 (WCAG 1.4.10); wide tables scroll inside their own frame only at md, and turn into rows below.
