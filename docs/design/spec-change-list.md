# Spec change list

- **Owner:** lead product designer · **Date:** 2026-10-30 · **Status:** Proposal for the spec writer
- **What this is:** every change a spec writer must apply so the specs match `docs/design/`. Each row names the requirement or screen ID, the change, the reason, and an invariant check.
- **What this is not:** a spec edit. No spec was changed. Behaviour stays defined by the specs until each row is applied.
- **Invariant rule:** no row weakens a PRD §5.1 invariant (custody and money append-only, AI never commits, tenant isolation, approvals and separation of duties, link scoping). The "§5.1" column says how each row keeps them. Simplifications that would have weakened one were dropped; they are listed at the end.
- **Founder decisions applied:** H-31 (D-10 Ink + Indigo) and **H-33** (2026-10-30): #1 Finder-G logo · #2 quiet normal states · #3 English + Hindi on field and link pages · #4 one-way link sharing through the OS share sheet · #5 Inter stays · #6 one-page everyday rental, wizard as narrow fallback.
- **Founder rulings on the mobile conflicts** (2026-10-30) are applied throughout and listed in §9.1.
- **Research cited:** [product-design.md](../research/product-design.md) findings F1–F25.

## Size by spec

| Spec | Rows | IDs |
|---|---|---|
| design-system | 32 | DSC-01…DSC-13, DSC-20…DSC-38 |
| app-shell | 10 | SHC-01…SHC-10 |
| rental-golden-path | 11 | SC-GP-01…SC-GP-11 |
| onboarding-and-import | 7 | SC-ONB-01…SC-ONB-07 |
| rental-finance | 5 | SC-RF-01…SC-RF-05 |
| home-and-reports | 4 | SC-HOM-01…SC-HOM-04 |
| smart-actions | 3 | SC-SA-01…SC-SA-03 |
| extensions | 2 | SC-EXN-01, SC-EXN-02 |
| evidence-video-ai | 2 | SC-EVD-01, SC-EVD-02 |
| secure-links | 2 | SC-LNK-01, SC-LNK-02 |
| workspace-and-team | 1 | SC-WSP-01 |
| search-and-history | 1 | SC-SRH-01 |
| plans-and-subscription | 1 | SC-SUB-01 |
| **Web and cross-cutting total** | **81** | |
| **Mobile spec changes** (§9, merged from the mobile designer) | **56** | `<prefix>-Cn` IDs, kept |
| **Grand total** | **137** (7 pairs describe the same change from both sides, see §9.1) | |

---

## 1. design-system

| ID | Applies to | Change | Reason | §5.1 |
|---|---|---|---|---|
| DSC-01 | Appendix A.4, A.5 | Add surface tokens `canvas` (light sand 2 / dark sand 1) for the app page behind cards, and `sunken` (sand 2 / sand 1) for table headers and read-only wells | Tone instead of shadow (design-language §3.1, §3.3) | n/a |
| DSC-02 | A.5 `--popover` | Add `raised` (alias of `popover`); dark value moves from sand 2 to **sand 3** so menus separate from cards by tone, not shadow | Dark elevation by tone (C.3 already says so) | n/a |
| DSC-03 | A.5 | Add `nav-marker` = indigo 9 (both themes) for the 3 px selected marker in the sidebar and selected rows | Names a use DS-057 already allows | n/a |
| DSC-04 | A.5 feedback table, A.6 | Light theme: `<role>-subtle-foreground` becomes **step 12** (was step 11). Add `<role>-icon` = step 11 (UI, 3:1). Add pairs `<role>-icon`/`<role>-subtle` (3:1) to A.6. Dark unchanged | **Contrast failure in the current values:** step 11 on step 3 in light is ≈ 4.3:1 for tomato, blue and amber (below 4.5:1); grass passes by 0.04. The contrast script would fail the build | n/a |
| DSC-05 | Appendix C.2 | Add layout tokens `page-gutter`, `section-gap`, `card-padding`, `field-gap`, `form-max` 720, `read-max` 640, `detail-max` 1280, `list-max` 1440 | Screens stop inventing gaps | n/a |
| DSC-06 | **DS-035**, C.3, §6.6 | Web minimum target **32 px** (was 24); web primary in a `PrimaryActionBar` **48 px** (was 44, now on the 8 px grid); mobile 48 dp minimum and 56 dp primary unchanged. Inline text links keep WCAG's inline exception. Update DST-046 | Founder quality bar: ≥ 32 px on web; grid alignment | n/a |
| DSC-07 | C.3 radius | `radius-xs` 4 (stamps, checkboxes), `radius-sm` 6 (controls), `radius-md` 8 (cards), `radius-lg` 12 (dialogs); `radius-full` only for avatars, switches, scan reticle. No pill badges | The "ledger" look; stamps, not tags | n/a |
| DSC-08 | C.3 elevation | `elev-0` cards: border only, **no shadow** (was "border + soft shadow"). Shadows only on popovers (light) and dialogs. No blur anywhere | Calm look; low-end Android (ux-review §4.4) | n/a |
| DSC-09 | **DS-009**, C.1, DS-OQ-15 | Inter with `cv05` and `cv08` on Latin UI, `tnum` on numbers, JetBrains Mono slashed zero. Web: Inter variable. Noto scripts **400 and 600 only** (closes DS-OQ-15 after the binary measurement); a 500 label in Indic renders at 600. No display face (H-33 #5) | "Il1" never confused; smaller binary | n/a |
| DSC-10 | C.1 type table | Add role tokens (`display-number`, `title-page`, `title-section`, `title-card`, `body`, `body-lg`, `label`, `caption`, `mono-sm`, `mono-lg`, and the mobile-only `mono-xl` 24/32 for the scan-result serial plate, founder ruling #3 / mobile DS-C2) with **web and mobile sizes**, and the resolved per-script line-height table of design-language §3.4. Review rule: at most 3 text sizes per screen plus mono (F9) | One scale for web and the mobile designer; fewer styles | n/a |
| DSC-11 | C.6 | Stroke 1.75 at 20/24/32 px, 2 at 16 px (`absoluteStrokeWidth`); empty and error state icons 32 px (was 24) | Calmer line, legible small icons | n/a |
| DSC-12 | C.4, **DS-011** | Add `duration-instant` (state word swaps) and `duration-settle` 600 ms (scan or completion row tint). Skeletons are **static on every device**, not only under reduced motion | Calm; battery on cheap phones | n/a |
| DSC-13 | Appendix B rules, **E.1 StateBadge**, DS-014 note | Add appearance **`quiet`** (no tint: muted role icon + ink word). In row contexts (`DataTable`, `RecordList`, `AssetCard`, pickers), `success` and `info` states render `quiet`; `warning`, `danger`, `ai` render `subtle`. `RecordHeader`, review sheets and receipts use full colour. The composite decides from a `context` prop, not the screen. DS-014 and DST-017 unchanged (icons and words still differ); add a visual test that a row of normal states has no tint | **H-33 #2**, research F8: colour means "look here" | n/a |
| DSC-20 | E.2 PrimaryActionBar | Add slot `.Status` (the `StatusChip` of the primary's last command) | Status sits next to the action that caused it | n/a |
| DSC-21 | E.1 StateBadge | Add appearance `outline` for `neutral` categories (types, rate basis) so they never look like state | Categories are not states (Appendix B rule) | n/a |
| DSC-22 | Appendix B command status, `common.state.command.*`, CMD vocabulary §6 (ask) | The queued label becomes **"Saved on this phone"**, the one wording everywhere (shared with the mobile design). Queued work exists only in the phone app; the web never queues (GP-064). The rejected label becomes **"Not accepted: {reason}" on web and mobile** (founder ruling #4; mobile DS-C9, CMD-C1). Add a copy test that no other queued or rejected wording exists (F16) | Plainer than "Queued: saved on this device", still an honest fact (CMD-016) | Keeps "never show queued as done" |
| DSC-23 | E.2 RecordHeader | Add slots `.Proof` (one line linking contract, signature or last inspection) and `.Presence` (the SHL-033 text request) | Proof-first; closes SHL §5.y | n/a |
| DSC-24 | E.1 EmptyState | Add variant `all-clear` ("Nothing needs you right now.", no action) and `blocked` (names the prerequisite and links to it) | Home and queues; hidden prerequisites (ux-review §1) | n/a |
| DSC-25 | E.4 ActionTimeline | Add variant `custody`: the same component filtered to custody movements, drawn as a spine (Warehouse → staff → recipient) | "Who has it" at a glance on detail pages | Read-only; no input (DS-020) |
| DSC-26 | PLAN §3, GP §6.3 | `StepHeader` (named in GP §6.3, not in the DS inventory) is **`WizardSteps`**. Rename in GP §6.3; no new composite | Inventory consistency (DS-019) | n/a |
| DSC-27 | E.4 ActionTimeline | Order by **when the event happened** (org time), not when received; mark late entries inline ("recorded 2 h later from Arjun's phone"); show a reversal directly under the entry it reverses | Research F22 (Khatabook complaint, S40) | Strengthens append-only display |
| DSC-28 | DS-OQ-01, DS-007, DS-057 | Close DS-OQ-01: D-10 is decided (H-31: Ink + Indigo). Logo is Finder-G (H-33 #1); add the logo placements of design-language §6 to `MarketingShell` and the app frame | Founder decisions | n/a |
| DSC-29 | **DS-044**, E (form fields) | Mark **both** required and optional fields in words ("Required", "Optional"), never an asterisk alone; validate fixed-length fields (GSTIN 15, OTP 6) on the last character, others on blur; clear errors as soon as valid | Research F7 (Baymard S16, S17) | n/a |
| DSC-30 | E.2 RecordHeader | Add slot `.Breadcrumb` (the crumb moves from the top bar into the page header, see SHC-02) | Crumb next to what it describes | n/a |
| DSC-31 | §6.7 (rule for every spec) | Write the density rule once: phones and link pages show **one step per screen**; web office pages may group related fields on one page with a live summary (F1, F2) | Each spec stops deciding it | n/a |
| DSC-32 | Appendix G, §6.5 | Add the **share-link pattern** (components §16): `common.share.share` "Share link", `common.share.copy` "Copy link", `common.share.forWhom` "Works once, until {date}. Share it only with {name}." It opens the OS or browser share sheet; no message field; not a composite. Add to DS-043 notes: share is allowed, chat is not | **H-33 #4** | Same scoped, expiring link (§5.1 #10) |
| DSC-33 | **DS-052** denylist | Add GP-S14 (counter return, new) to `plan-surface.denylist.json`; state that the GP-S12 receipt step is on the denylist (it is part of GP-S12) | New custody screen | Keeps plan UI off custody |
| DSC-34 | DS-030, DS-040, Appendix G | `MoneyAmount`, serials, dates and times get `white-space: nowrap`; never break "10,000" or "12:59" (W3C ILREQ) | Research F19; Hindi at launch (H-33 #3) | n/a |
| DSC-35 | DS-039, F.1, Appendix G | Real-locale snapshots: add **`hi-IN`** to the ten busiest screens now (Hindi ships at launch on field and link pages, H-33 #3), keep `ta-IN`/`te-IN` for when they ship; add a "keep in English" glossary step (laptop, charger, serial, GST, QR, OTP) to be tested with staff (F19, research Q6) | Launch languages changed | n/a |
| DSC-37 | E.1 ConfirmDangerous, DS-029, DS-034 | Offline rule: **local-only** dangerous actions are exempt and work offline (for example "Remove from phone" for a queued change); every server-affecting dangerous action stays disabled with "Needs connection" | Founder ruling 2026-10-30 (#7) | Nothing on the server changes offline |
| DSC-38 | Appendix G (word list), §6.5 | Add the field word list with a **Hindi column** (design-language §4.2) and make **"Job"** the official field word for one typed action (never "task"); the Hindi is a draft confirmed by a translator and 3–5 staff before launch | Founder ruling (#8); H-33 #3; research F19 | n/a |
| DSC-36 | E.4 AISuggestionPanel | Look: `card` with a dashed `ai-border` and sparkle title (no tinted panel); per-finding buttons are secondary/quiet, never the screen's ink primary; confirmed or dismissed findings collapse to one line with the human's name and move to the human list | The human decision stays primary | AI never commits (unchanged) |

## 2. app-shell

| ID | Applies to | Change | Reason | §5.1 |
|---|---|---|---|---|
| SHC-01 | SHL-012, SHL-S03 | Keep items, order and gates; group visually: Home · (Assets, Rentals, Actions) · (Customers, Vendors, Finance, Reports) · Settings pinned at the bottom. No group headings. Help link (HelpLink, ADM §5.y) under Settings | Scannable sidebar; empty groups collapse for field roles | Gates unchanged |
| SHC-02 | **SHL-013, SHL-014**, SHL-S03 wireframe | Top bar: sidebar trigger, **wide search field** ("Search or scan a serial… ⌘K"), sync indicator, user menu. **Breadcrumbs move into the page header** (`RecordHeader.Breadcrumb`, DSC-30). No "New" button in the top bar | Search is found; crumbs sit with the title | n/a |
| SHC-03 | SHL-015, §6.7, DS-012 | Sidebar 240 px (was 256); add `2xl` 1536 with content centred at 1440. Icon-rail items have accessible names and visible tooltips (never tooltip-only) | 8 grid; wide screens; ux-review §7 risk 1 | n/a |
| SHC-04 | SHL-012 Finance sub-nav, RF-S01 route | Price policies move from Finance → Pricing to **Settings → Rates and deposits** (`/settings/rates`). Finance keeps money that moves; Settings keeps rules. Gate unchanged (`pricePolicy.manage`) | Owners look for rates in settings; Finance is for balances | n/a |
| SHC-05 | new SHL requirement (v1.x), SRH-S01, CAT-S07 | Keyboard model of web-ia §4: ⌘K, `/`, `g` + letter, `?` sheet, ⌘Enter. **No single-letter command shortcuts.** Keystrokes under 30 ms apart are a scanner burst, not shortcuts. **Scan anywhere:** a burst ending in Enter outside a text field opens the scanned asset (CAT-S07 lookup); inside a flow it goes to that flow's `ScanField` | Desk speed (F25, Tally users); scanner safety | Lookup only; tenant-scoped local replica (SHL-007) |
| SHC-06 | SHL-012, ONB-S01 | Add a sidebar row "Continue setup · n of 8" until activation (ONB-004), opening the checklist | Research F23 (Booqable S47) | n/a |
| SHC-07 | SHL-S03 wireframe, §6.3 | Logo: Finder-G horizontal lockup 20 px high in the 56 px header row when expanded; mark alone 24 px in the rail and narrow top bar; `-dark` artwork in dark mode | **H-33 #1**, BRAND.md §6 | n/a |
| SHC-08 | SHL-025, SHL-S08, SHL-S12 | One global banner slot, by priority: update required > re-auth > offline > held commands. Never two banners stacked; the lower ones wait | Calm; one message at a time | Queue untouched |
| SHC-09 | SHL-041, SHL-054, SHL-OQ-05 | Launch locales: field screens and link pages **en + hi**; office web **en** (H-33 #3). Link shell language: the recipient's preferred language if set, else the org default, with a `LocaleSwitcher` (en, हिन्दी) in the link header (answers SHL-OQ-05) | Founder decision | Link scope unchanged |
| SHC-10 | SHL-S03 §6.2 | Route change on web keeps the frame; page header pattern (crumb, mono ID + title, one solid stamp, meta, proof line, actions) is the shell's standard header for every detail page | One header everywhere | n/a |

## 3. rental-golden-path

| ID | Applies to | Change | Reason | §5.1 |
|---|---|---|---|---|
| SC-GP-01 | **GP-S02**, GP-066 | At `md` and above, the everyday new rental is **one page** (sections: customer, who receives, dates and rate basis, laptops) with a sticky `PriceBreakdown` and the primary **"Reserve for ₹X"** (total, with "excl. GST" beside it). Below `md`, the 5-step wizard stays as the fallback and ends on a review step with "Change" links. Same commands and order as today | **H-33 #6**, research F2, F3 | Nothing held until Reserve (GP-003); preview hash and stale-price block kept (GP-040) |
| SC-GP-02 | **GP-S03** | The unit picker opens as a side sheet ("Change laptops") over the page; lowest-numbered eligible units are pre-picked (as GP-066) | One page, fewer steps | Server re-checks (GP-005, GP-006) |
| SC-GP-03 | **GP-S04** | Conflict is a **state of the same page**: the conflicting line shows its reason inline with up to 3 alternatives ("Use this one"), or nearest free dates; the price card shows "out of date" until resolved | No navigation after a lost race | "No units were reserved" stays true; only the conflicting line changes (GP-041) |
| SC-GP-04 | **GP-S05**, GP-063, gp copy | Labels: "Create DELIVER" → **"Schedule delivery"**, "Create COLLECT" → **"Schedule pickup"**. Primary: **"Hand over"** when the rental starts today or tomorrow and the user can hand over, else "Schedule delivery"; on an active rental due within 7 days or overdue, **"Receive return"** (SC-GP-07), else "Schedule pickup" | Plain words; the likely next step is primary | Same commands and auto-approval reasons (GP-049) |
| SC-GP-05 | **GP-S12** | Step names "Check laptops" · "Photos and signature" · "Receipt"; preflight as one line; laptops list on the right; the done step becomes the **receipt** (per recipient: laptops, photo count, signature method and time, contract link) | Proof-first; UX review moment A2 | No rule changes (GP-062) |
| SC-GP-06 | **GP-016, GP-047, GP-S07, GP-S12** | The recipient acknowledges **once for all the laptops they receive** in this handover; the screen lists every serial and accessory they confirm. **Accepted by the founder only on this condition:** each laptop still gets its **own acknowledgement record and its own custody movement** (one `handover.acknowledgeOnDevice` per line, same signer, method and time, own idempotency). The typed path keeps the "I confirm" checkbox. Same change as mobile GP-C3 | 2 signatures instead of 4 for a 4-laptop, 2-person handover | Each custody movement is still its own event with actor, asset, custodians, time and proof (§5.1 #3) |
| SC-GP-07 | **NEW GP-S14** Counter return (web; `GP-S13` is taken by the mobile deposit-approval sheet, GP-C12), new requirements mirroring GP-062…064 | Web route `/actions/:actionId/return` (guard `action.read` + `return.scanIn`). "Receive return" on GP-S05 proposes a RETURN (auto-approved `active_rental`, GP-021), assigns it to the user and starts it, like GP-063. Steps: check laptops (scan in + accessories received) → receipt ("2 of 4 received, 2 still out") → "Inspect now". Online-only like GP-064; "Use my phone" offered offline. Commands: `return.scanIn`, `return.recordAccessories` (no new command) | Desk returns without a phone (research F24 "finish where you started") | Partial return completes nothing else and releases no deposit (GP-024, §5.1 #6); missing items become discrepancies (GP-023) |
| SC-GP-08 | **GP-S09** (web) | Inspection page: checks and grade left, handover-vs-return photos right, AI panel after human findings, blockers listed with a link to the item that clears each; a pager "Laptop 1 of 2 · Next" after a return | One place to finish inspection | Mark ready still blocked by discrepancies and undecided findings (GP-027, GP-054) |
| SC-GP-09 | gp copy (§6.5) | Action types appear as words (Delivery, Pickup, Return, Inspection), never `DELIVER`/`COLLECT` codes, in every `gp.*` string | Plain language | n/a |
| SC-GP-10 | GP-S12 step 2, GP-S07 step 4, LNK | Next to "Send acknowledgement link" (email), add **"Share link"** and **"Copy link"** (components §16) | **H-33 #4** | Same single-purpose, expiring link (§5.1 #10) |
| SC-GP-11 | GP-S12, GP-044 | **Open item for the GP writer:** on the web each accepted scan is a committed `handover.scanOut`; define how a wrongly accepted scan is undone (a typed release or reversal), so the screen can offer it | Research F4 (recovery instead of confirms) | Must be a new event, never a delete |

## 4. onboarding-and-import

| ID | Applies to | Change | Reason | §5.1 |
|---|---|---|---|---|
| SC-ONB-01 | **ONB-S01**, WSP-058 | On first run the start choice routes straight to its first step (My file → import; One laptop by hand → first rental; Sample data → demo). The checklist is not an intermediate screen; it lives as a Home card, at `/welcome`, and behind the sidebar "Continue setup" row (SHC-06) | One fewer screen (flow a) | n/a |
| SC-ONB-02 | **ONB-S03, ONB-S04** | Upload and map are **one page**: choosing a file uploads it; detected facts and the matched mapping show inline, collapsed; an unmatched mapping expands in place. Kind defaults to Assets after "My file" | One fewer screen | Nothing saved until confirm |
| SC-ONB-03 | **ONB-001**, ONB-S01 | Keep the 8 items and their order; group them under **Set up · Add your laptops · First rental**, with a time estimate per group and plain statuses ("Completed", "Incomplete", "Cannot start yet" in grey, unlinked); show the free async setup help (D-7) on the card | Research F23 (GOV.UK S5, Booqable S46, myBillBook S39) | n/a |
| SC-ONB-04 | **ONB-S06, ONB-S07** | Commit progress shows on the review page; if nothing was skipped or failed, continue straight to ONB-S10 with a summary strip. ONB-S07 opens from "View report", from history, and automatically when anything was skipped or failed | One fewer screen | Revert still available (ONB-038) |
| SC-ONB-05 | ONB-S10, GP-S12 receipt, SUB `UpgradeSheet`/`PlanBanner` placement | The soft upgrade moment after the first handover (UX review A2) appears **on Home on the next visit**, not on the receipt (GP-S12 is denylisted, DS-052). The receipt shows "You're set up" and three next steps only | DS-052 compliance | Plan UI stays off custody screens |
| SC-ONB-06 | **ONB-S10**, ONB-049 | When the workspace has no assets ("One laptop by hand"), the quick start shows a **"Your laptop"** section first (model, serial, accessories). Command order gains `assetModel.create`, `asset.create` before `customer.create` | Flow a′: 11 → 6 screens | Same commands as the catalog; same checks |
| SC-ONB-07 | ONB-S10 | Primary label "Reserve for ₹X" (same as SC-GP-01); after success, the same page shows the reserved rental with "Hand over now" | **H-33 #6** | n/a |

## 5. rental-finance

| ID | Applies to | Change | Reason | §5.1 |
|---|---|---|---|---|
| SC-RF-01 | **RF-S09, RF-S04** | One "ledger sum" layout for the money panel and the statement: "Due now ₹X = Billed − Collected", then grouped lines (Billed, Collected, Estimated "not in due", Scheduled, Deposit "not part of the balance"). On the rental page "Record payment" is secondary; on the statement it is primary | One picture of money; proof-first | Estimated never in due (H-18); deposits apart; entries append-only |
| SC-RF-02 | **RF-S08**, Home | Charge review opens as a **side sheet over Home** (and over the rental); the route `/finance/charges/:chargeId` stays for links | 2 screens → 1 | Separation of duties and solo-owner reason kept (RF-026, RF-027, WSP-053…055) |
| SC-RF-03 | **RF-S05** | Amount defaults to a "Full due ₹X" chip with "Other amount"; method as a segmented control; the primary repeats the amount ("Record ₹1,20,000.00") | ≈ 7 → 4 interactions; see what you commit (F3) | Duplicate-reference and overpayment checks kept (RF-031, RF-032) |
| SC-RF-04 | **RF-S01** route, RF-S02 | Price policies move to Settings → Rates and deposits (with SHC-04); dialog unchanged | Rules live in Settings | Supersede, never edit (unchanged) |
| SC-RF-05 | rf copy, RF-S04, RF-S09, RF-S10 | Every **total** shows its GST status beside it ("excl. GST"); never a bare total that could be either | Research F21 | n/a |

## 6. home-and-reports

| ID | Applies to | Change | Reason | §5.1 |
|---|---|---|---|---|
| SC-HOM-01 | **HOM-S01** content priority (owner and operations) | Order: greeting and freshness → `PlanBanner` (owner) → **Needs you** → Fleet tiles (owner) or Today strip (operations) → Due back. Operations' fleet shrinks to one ledger line. Empty Needs you collapses to "Nothing needs you right now." | Exceptions first (EZRentOut "one screen for the day", Stripe urgent items, F25) | Rows still derived and not dismissible (GP-051) |
| SC-HOM-02 | HOM Needs you row types, SA-049 | Add the row type "Extension requested" (from EXTEND actions in `requested`), opening EXN-S01 over Home | Flow e: 3 → 2 screens | Approval rules unchanged |
| SC-HOM-03 | HOM-S01, HOM-S03 | Approval rows open their review as a **sheet over Home** (RF-S08, SA-S04) | Keep the owner's place | Server decides; proposer cannot approve |
| SC-HOM-04 | HOM-S01 first run | Before activation, the grouped checklist card (SC-ONB-03) takes the Needs you slot | Teach in place (F23) | n/a |

## 7. smart-actions

| ID | Applies to | Change | Reason | §5.1 |
|---|---|---|---|---|
| SC-SA-01 | **SA-S04** | Approval review also opens as a side sheet over Home and over the record (route kept) | Same as SC-RF-02 | Separation of duties kept (SA-025) |
| SC-SA-02 | sa copy, SA-S01, SA-S05 | Action types as words (Delivery, Pickup, Return, Inspection, Repair, Replacement, Extension) in UI copy; the codes stay in data | Plain language | n/a |
| SC-SA-03 | SA-S05 | Rows use quiet stamps for normal states; quick filter chips with counts; active filters as removable chips | DSC-13, F10 | n/a |

## 8. Other specs

| ID | Spec · applies to | Change | Reason | §5.1 |
|---|---|---|---|---|
| SC-EXN-01 | extensions · **EXN-S01** | Quick date chips (+1 week, +1 month, the requested date, Pick a date); primary names the outcome: "Extend to {date}" or "Ask approval to extend"; conflict inline per line | ≈ 6 → 4 interactions | Approval preview stays a preview; server decides |
| SC-EXN-02 | extensions · EXN-S03 | From a Home row the dialog opens over Home, preset with the request | Flow e | n/a |
| SC-EVD-01 | evidence-video-ai · **EVD-S06** | At `lg` and above the finding review is **inline** in the AI panel row (frames side by side); dialog below `lg` | One less layer in inspection | AI never commits (unchanged) |
| SC-EVD-02 | evidence-video-ai · EVD-S05 | Panel look per DSC-36 | Human decision stays primary | unchanged |
| SC-LNK-01 | secure-links · link issue screens (LNK §6) | Add **"Share link"** (OS or browser share sheet) and **"Copy link"** wherever a link is issued, with "Works once, until {date}. Share it only with {name}." One-way: Gearlivo sends nothing via WhatsApp, reads no replies, stores no share target | **H-33 #4** | Same scoped, expiring, revocable link (§5.1 #10) |
| SC-LNK-02 | secure-links · all `/l/` pages | Ship in **English and Hindi** at launch with a header `LocaleSwitcher` (SHC-09); layouts tested at Devanagari length and 1.6 line height | **H-33 #3** | n/a |
| SC-WSP-01 | workspace-and-team · **WSP-S01, WSP-S02** | Sign in is one page with two states: email, then the code cells appear below ("Change" to edit the email). Pasting or typing the 6th digit submits. Magic link unchanged | One fewer screen | OTP rules unchanged |
| SC-SRH-01 | search-and-history · SRH-S01 | Palette opens with **Recent** records before typing; scan bursts from SHC-05 land here as a lookup | Research F5 | Tenant-scoped |
| SC-SUB-01 | plans-and-subscription · SUB-051, PlanBanner placement | `PlanBanner` sits below the Home greeting, one line, `secondary` action so Home keeps its own primary; the A2 soft card appears on Home after the first handover (SC-ONB-05) | DS-052; one primary | Custody-safe mode unchanged |

---

## 9. Mobile spec changes

Merged on 2026-10-30 from the mobile designer's `spec-change-list-mobile.md` (now a pointer to this section). Sources: [mobile-ia-and-patterns.md](mobile-ia-and-patterns.md), [flows-mobile.md](flows-mobile.md). IDs keep the mobile prefix form `<prefix>-Cn` (for example `GP-C3`), so they never collide with `DSC-`, `SHC-`, `SC-` or requirement IDs. **No row adds a command, state, enum value, permission key or error code**; CMD-C2 adds one optional problem-body field.

### 9.1 Founder rulings applied (2026-10-30)

| # | Ruling | Rows affected |
|---|---|---|
| 1 | The full-width Scan button is the single **ink primary** on the field Today screen; everywhere else it stays the secondary Scan dock (SHL-004) | SHL-C2, HOM-C3, SA-C2; design-language §3.3 |
| 2 | Keep the "I confirm" checkbox on the staff-phone typed confirmation | GP-C4 not accepted; DS-C4 partly accepted; components §15 |
| 3 | `mono-xl` 24 sp for the scan-result serial | DS-C2; DSC-10; design-language §3.4 |
| 4 | "Not accepted: {reason}" replaces "Rejected" on web and mobile | DS-C9, CMD-C1; DSC-22; components §1, §5 |
| 5 | Context words on accessory buttons: "Packed / Missing" at delivery, "Came back / Missing" at return, "Present / Missing" only where neutral | DS-C7, GP-C8; components §15; flows-web c, d |
| 6 | Manual-scan reason is one tap from a fixed list | GP-C11; components §14 |
| 7 | `ConfirmDangerous` offline: local-only actions exempt; server-affecting ones stay disabled with a reason | DSC-37; components §8 |
| 8 | Word list gets a Hindi column; "Job" is an official field word | DSC-38; design-language §4.2 |
| Custody | One confirmation per recipient only if each laptop keeps its own acknowledgement record and custody movement | GP-C3, SC-GP-06 |
| Custody | Reusing a lookup scan in a handover or return only if it is from the same session and under 2 minutes old; otherwise re-scan | GP-C6 |
| CMD | commands-and-sync (Approved): the discrepancy reference in the problem response is accepted as an amendment; the copy and entry-point changes are accepted | CMD-C1, CMD-C2, CMD-C3 |

**Same change, two IDs** (apply once): DSC-04 = DS-C6 · DSC-13 ⟷ HOM-C6 · DSC-22 ⟷ DS-C9, CMD-C1, EVD-C5 · SC-GP-06 = GP-C3 · SC-GP-10, SC-LNK-01 ⟷ GP-C5, LNK-C1 · SC-WSP-01 (web) ⟷ WSP-C1 (mobile sign-in) · DSC-10 ⟷ DS-C2.

### 9.2 Rows by spec

#### app-shell

| ID | Requirement / screen | Change | Reason |
|---|---|---|---|
| SHL-C1 | SHL-001, SHL-002, SHL-048, SHL-S01, §3.1 matrix | Mobile v1 tabs: **Today · Due · More** (technician: Today · More). "Home" is labelled "Today". Assets, Rentals and Actions tabs move to v1.x. `role="tab"` labels use the real count ("Today, tab 1 of 3") | cto-review §8.6 cut 1 (field work only); Home and My actions showed the same work twice |
| SHL-C2 | SHL-004 | **Accepted (ruling #1).** On Today, the full-width Scan button ("Scan a laptop", 56 dp, icon and text) is the screen's **primary** (ink), not a secondary dock; the separate "Start" bar is removed (Start moves into the Next job card). The header Scan control stays only on the Due tab. Still opens `ScanSheet` lookup `single` with the manual path; still hides with the keyboard; still works offline | H-33 job runner ("Home opens on Next job with a full-width Scan button"); one primary per screen (DS-027); two bottom bands instead of three on a 640 dp screen |
| SHL-C3 | SHL-010, SHL-051, SHL-S02 | More on mobile v1: Waiting to send (CMD-S02, with the Uploads section), This phone (SHL-C6), Profile and language, Help, Sign out. Customers, Vendors and Settings are not on mobile in v1 | v1 scope; fewer places |
| SHL-C4 | SHL-026, SHL-S12 | On mobile the sync indicator is a **pill** in the Today header and in every flow header, with the states All synced · Sending N… · N waiting · N not accepted · Sign in to send; it opens CMD-S02 | One tap to the outbox from where the work is (flow f: 2 taps → 1) |
| SHL-C5 | new requirement (focus mode) | While a field flow is open (GP-S07, GP-S08, GP-S09, GP-S13, EVD-S01, `ScanSheet`), the tab bar is hidden; the header shows back, "Step n of N", the sync pill and "?"; back never discards saved work | The bottom belongs to the step's primary; fewer mis-taps |
| SHL-C6 | new screen **SHL-S15 This phone** | Scan sounds on/off, vibration on/off, Upload on Wi-Fi only (EVD-021), storage used by evidence, and "Ready to work offline" status | EVD-021 needs a home; sound must be switchable (DS-025) |
| SHL-C7 | SHL-050 | First sync shows "Getting your jobs ready · n of N"; when the first full checkpoint is reached, Today shows "✓ Ready to work offline" once, inline. Before that, no offline promise is made | Honest offline (HOM-029); flow g |
| SHL-C8 | SHL-041, SHL-054 | Field app launches with **en-IN and hi-IN** (H-33). A language switch (English · हिन्दी, each in its own script) on the sign-in screen and in Profile; default Hindi when the device language is Hindi. Other five locales v1.x | H-33; research F18 |
| SHL-C9 | new shell slot | A fixed "?" help control (48 dp) at the top right of every field flow header, opening a picture-plus-text card for the current step; never needed to finish | H-33; research F17 |
| SHL-C10 | SHL-S01 (brand) | Launcher: Android adaptive icon from `docs/brand/app-icon-background.svg`, `app-icon-foreground.svg`, `app-icon-monochrome.svg`. Splash: static stacked lockup while the database opens. No logo in app chrome | H-33 (Finder-G); design-language §6 |

#### home-and-reports

| ID | Requirement / screen | Change | Reason |
|---|---|---|---|
| HOM-C1 | HOM-S02, HOM-022, HOM-023 | Mobile HOM-S02 becomes **Today**, the job runner: header (date, sync pill, "?"), Fix first, Needs your approval (when allowed), **Next job card** (Start / Continue as secondary), My jobs grouped Overdue · Today · Later (absorbs SA-S01), Team today (read-only), scope line; primary = Scan a laptop | H-33; one list instead of two; flow a: 4 taps → 1 |
| HOM-C2 | HOM-024, HOM-S04 (mobile) | On mobile the Today tiles become **count chips** that filter the list in place. Each count still equals its rows. HOM-S04 stays on web; mobile v1 does not need it | One screen fewer; "tap a count" is familiar (research §3.1) |
| HOM-C3 | HOM-046 | Replace "below the Start action … secondary appearance" with SHL-C2: the Scan button is Today's primary; Start lives in the Next job card | Follows SHL-C2 |
| HOM-C4 | HOM-020, HOM-021, HOM-S01 (mobile) | Owner and operations on mobile v1 get Today plus **Needs your approval** (HOM-013 rows). Fleet tiles, Due back this week and the full Needs you stay on web | v1 scope; H-33 "owners can approve on the phone" |
| HOM-C5 | Appendix A (new row type) | Add a derived row "{n} laptops passed inspection · Mark ready" for users who may mark ready; source `inspection.markReady` is online-only, so HOM-030 omits it offline and lists it in "Some items need a connection" | Mark ready is online-only; the job must not be forgotten after offline inspection (flow e) |
| HOM-C6 | HOM-S02 rows | Normal rows use the `quiet` stamp (the lead designer's DSC-13); only exceptions (overdue, not accepted, blocked, approvals) carry a state colour | H-33 quiet tone; research change #1 |

#### smart-actions

| ID | Requirement / screen | Change | Reason |
|---|---|---|---|
| SA-C1 | SA-S01, SA-047 | On mobile v1, My actions is shown inside Today (HOM-C1); there is no Actions tab. Grouping (Overdue / Today / Upcoming → "Later"), "no New button" and "no free title" are unchanged | One list, not two |
| SA-C2 | SA-065 | The Scan dock moves with the list to Today (SHL-C2, HOM-C3) | Follows SHL-C2 |
| SA-C3 | SA-S02, SA-056 (mobile) | For the assignee of an `assigned` or `executing` DELIVER, COLLECT, RETURN or INSPECT, "Start" / "Continue" on Today and on a scan result sends `action.start` (when needed) and opens the type's step directly. SA-S02 stays reachable as "Job details" in the flow header. **SA-040 is unchanged:** the tap is the explicit start | Removes the detail-page hop (flows a, c, d, e) |
| SA-C4 | SA-S04 (mobile, v1) | Keep SA-S04 on mobile in v1 for owner and operations approvals, opened from Today "Needs your approval". Online-only; separation of duties and the solo-owner rule unchanged | H-33 "owners can approve on the phone" |

#### rental-golden-path

| ID | Requirement / screen | Change | Reason | Flag |
|---|---|---|---|---|
| GP-C1 | GP-S07 steps | Four steps: **1 Scan · 2 Check each laptop** (accessories → guided photos → grade, per laptop) **· 3 Customer confirms · 4 Receipt**. Same commands, same order of facts; GP-053 announcements unchanged | 27 → 13 taps for 1 laptop; 426 → 184 for 20 | |
| GP-C2 | GP-068, GP-S07 step 0 | The preflight is **one line** at the top of step 1, shown before the first scan, blocking nothing; not a separate screen | Saves a tap; EVD-030 is still met | |
| GP-C3 | GP-S07 step 3, GP-016, GP-047 | **Accepted only if each laptop still gets its own acknowledgement record and custody movement** (custody ruling). **One confirmation per recipient.** The recipient sees every laptop of theirs (last 4 serials and accessories) and confirms once; the app sends one `handover.acknowledgeOnDevice` **per line**, each with the same signer name and method. Each line keeps its own custody movement (GP-019) and its own idempotency (GP-043). The name is never pre-filled | 20 signatures → 1 for a 20-laptop delivery | **Custody review** |
| GP-C4 | GP-S07 typed-name path | **Not accepted (ruling #2): keep the "I confirm this is my signature" checkbox; evidence strength beats one tap.** The button may still name what is confirmed ("I received these 4 laptops") | One tap fewer; same as GP-S10 | |
| GP-C5 | GP-S07 "Send acknowledgement link" | Replace with the shared **"Share link"** pattern (components §16) for a customer who is not present: `link.issue` (online-only, purpose `handover_ack`), then the **Android share sheet** (WhatsApp, SMS, email), "Copy link" as fallback, and a line naming the recipient and expiry. One-way: the app reads no replies. GP-017 and GP-018 unchanged. Offline: issuing is disabled with "Needs connection"; an issued link can still be shared | H-33 sharing decision | |
| GP-C6 | GP-S07 / GP-S08 entry from a scan (CAT-C1) | **Accepted only if the lookup scan is from the same session and under 2 minutes old; otherwise the laptop is scanned again** (custody ruling). **Scan carry.** When the user taps "Hand over this laptop" or "Receive this laptop" on a lookup result, the app sends `action.start` if needed and then records that laptop as `handover.scanOut` / `return.scanIn` (method `scan`, client time = the tap). Lookup itself still records nothing (CAT-030). GP-010 local and server checks apply | Removes a second scan of the same laptop (flow b: 7 taps + 2 scans → 2 taps + 1 scan) | **Custody review** |
| GP-C7 | GP-S07 step 5 copy, GP-048 | The end screen is the **receipt**: "◷ {n} waiting · ✓✓ {m} synced · ⚠ {k} not accepted", and each laptop shows its own status. Replace "18 handed over · 1 queued · 1 needs attention" | "Handed over" for queued lines contradicts GP-048 and CMD-016 | |
| GP-C8 | GP-S08, GP-067 | Return: 1 Scan in (**continuous by default**, extend GP-067 to `return.scanIn`) · 2 Check each laptop (accessories "Came back / Missing", then guided return photos per the org's policy) · 3 Receipt with "Problems to check" and "No charge is made" (GP-023). Preflight line as GP-C2 | 23 → 10 taps; return photos were not a visible step | |
| GP-C9 | GP-S09 (mobile) | Inspection as a short wizard: Checks (Pass / Fail each) → What's wrong? (choices, only for failed checks) → guided photos → Grade and "Save inspection" (offline) → Result with "Mark ready to rent" (online-only, blockers as text, GP-054) | 27 → 17 taps; one question per screen where it matters | |
| GP-C10 | GP-S06, GP-S01, GP-S05 (mobile) | GP-S06 is the mobile **Due** tab (read-only; hidden for technician). GP-S01 and GP-S05 on mobile move to v1.x | v1 scope (cto-review §8.6) | |
| GP-C11 | GP-011 (mobile) | **Accepted (ruling #6): one tap from a fixed list.** Manual entry in a batch picks only from the **expected** laptops; the confirm button is the reason ("Label can't be scanned · use GL-000126"), recording `label unreadable` and method `manual`. No free text | One tap; DS-026 still met | |
| GP-C12 | new screen **GP-S13** (mobile) | "Approve deposit deduction" sheet for owner (and approvers allowed by policy): amount, deposit held shown apart, reason, linked discrepancy or finding, proposer and time; primary "Approve ₹{amount}", "Reject" away from it. Online-only. GP-031, GP-055 and the solo-owner rule (WSP-053) unchanged | H-33 "owners can approve on the phone"; GP-S11 is web-only today | |

#### evidence-video-ai

| ID | Requirement / screen | Change | Reason |
|---|---|---|---|
| EVD-C1 | EVD-S01 (mobile) | One **guided camera session** per laptop takes every required angle in order and closes itself after the last; the checklist view is for review only | 3 taps per photo → 1 |
| EVD-C2 | EVD-S02 | **Auto-keep** after the shutter; "Saved on this phone · Retake" on the new thumbnail for 3 s, a "Retake last" control, and any thumbnail opens with "Retake". EVD-026 retake and supersede rules unchanged | Removes the Keep tap per photo |
| EVD-C3 | EVD-030 (mobile) | On mobile the preflight is one line at the top of the flow's first step (with GP-C2) | Same content, no tap |
| EVD-C4 | EVD-023, EVD-S01 | Add "Tap the label to focus" on the serial-label angle; the torch stays on for the rest of the session and turns off when the camera closes | ux-review §4.3; battery |
| EVD-C5 | EVD-S03 copy | Item states read "Saved on this phone" (`captured`) and "Uploaded" (`stored`); the screen is the Uploads section of "Waiting to send" | Plain words; matches CMD-C1 and DSC-22 |
| EVD-C6 | EVD-S01 overlay | Each angle shows a simple line illustration plus its name ("Charger, plug visible") | Research F15 |

#### design-system

| ID | Composite / requirement | Change | Reason | Note |
|---|---|---|---|---|
| DS-C1 | `ScanSheet` (E.3), DS-025, GP-046 | Camera detects **QR only**; accept a value only after consistent reads in consecutive frames; hold ~150 ms on the result. The result shows the **last 4 serial characters** in large mono, the business ID and model, and the running count ("3 of 4"). Add a duplicate state ("already scanned", light haptic, not an error). `continuous` closes itself after the last expected unit | H-33; research F14 | |
| DS-C2 | Appendix C.1 (mobile) | Add `mono-xl` 24/32 for the serial plate on scan results and on the unit card of a flow | H-33 "large mono"; research F15 (`text-2xl` or larger) | **Accepted (ruling #3)**; in design-language §3.4 as `mono-xl` |
| DS-C3 | `PrimaryActionBar` (E.2) | On mobile the bar rides above the keyboard; dangerous actions are never in the bar and sit at least 64 dp above it | H-33 "dangerous actions away from the thumb"; research F13 | |
| DS-C4 | `SignaturePad` (E.3), DS-024 | **Partly accepted:** the `.TypedConfirm` checkbox **stays** (ruling #2); `.Submit` may state the confirmation. Add a `.Units` slot to list several units for one recipient (GP-C3) | Group confirmation | Resolved: components §15 keeps the checkbox |
| DS-C5 | `EvidenceCapture` (E.3) | Slots and states for auto-keep, "Retake last", a thumbnail strip, a per-angle illustration, and the always-dark camera surface | EVD-C1, EVD-C2, EVD-C6 | |
| DS-C6 | Appendix A.6, `StateBadge` | Supports the lead designer's **DSC-04**: tomato 11 on tomato 3 measures 4.33:1 (fails AA for text). Field state words use step 12 on tints | Sunlight legibility | Same as DSC-04 |
| DS-C7 | `AccessoryChecklist` (E.3) | 56 dp two-option segmented control per item; variant labels "Packed / Missing" (`handover`) and "Came back / Missing" (`return`); nothing pre-selected | Clear words at a doorstep | **Accepted (ruling #5)**; "Present / Missing" only where context is neutral |
| DS-C8 | `OfflineBanner` `compact` (DS-056) | The "What works?" text lists exactly: scan, delivery, pickup, return, inspection, photos work offline; mark ready, approvals, sharing a link and sign-in need connection | The current banner copy omits return and photos | |
| DS-C9 | `StatusChip` (E.1), DS-016 | Field labels: "Saving…", "Saved on this phone", "Synced", "Not accepted: {reason}" (see CMD-C1) | Plain words for non-fluent readers | **Accepted on web and mobile (ruling #4)**, see DSC-22 |

#### commands-and-sync (Approved: every row is flagged)

| ID | Requirement / screen | Change | Reason | Essential? |
|---|---|---|---|---|
| CMD-C1 | §6.5 copy only | `cmd.status.queued` → "Saved on this phone" (also DSC-22); `cmd.status.rejected` → "Not accepted: {reason}"; `cmd.outbox.title` → "Waiting to send"; `cmd.outbox.needsAttention` → "Not accepted"; `cmd.rejected.action.discard` → "Remove from phone"; `cmd.banner.offline` adds returns and photos. **No behaviour change**: the four CMD-014 statuses, their order and their rules stay | Plain words for staff with little English; Hindi translation is easier from plain English | **Accepted** (copy only) |
| CMD-C2 | CMD-S03, CMD-043, `cmd.discard.bodyFact`, §5.2 problem body | (a) In v1, while CMD-042 is v1.x, CMD-S03's primary is **"Open the job"** when the action is open and in scope: navigation only; redoing the step creates a new command through the feature screen, and the old item is removed only after the new one is durably saved (the CMD-042 rule). (b) When a physical-fact rejection created a CMD-022 discrepancy, the problem body carries its reference (`discrepancy_id`), and the discard dialog says "The office already has a record of {unit} to check" instead of "The physical event it describes won't be recorded" | (a) Without it, Discard is the only action in v1, which nudges staff to throw work away. (b) The current copy can state something false, which breaks "state only verified facts" (§6.5 rules) | **Accepted as an amendment to the Approved spec**: (b) is essential (the problem response carries the discrepancy reference); (a) accepted |
| CMD-C3 | CMD-S02 entry points; §6.2 wireframe | Add entry points: the sync pill (SHL-C4) and the Today "Fix first" row. Section headers in sentence case (the wireframe's "NEEDS ATTENTION" must not be built in caps, DS-059) | Reach; Indic rules | **Accepted** (entry points and copy) |

**Invariant check for CMD:** queue order (CMD-018), per-device creation order, idempotency, `synced` only after server commit **and** replica rows (CMD-014), never drop silently (CMD-015), last server-confirmed state plus marker (CMD-016), and the discrepancy rule (CMD-022) are all unchanged.

#### workspace-and-team

| ID | Requirement / screen | Change | Reason |
|---|---|---|---|
| WSP-C1 | WSP-S01, WSP-S02 (mobile) | Primary "Send sign-in link" (the email carries the magic link `/auth/link/:token` and the code); "Open email app" button; the code auto-verifies on the 6th digit; horizontal lockup on top; the language switch of SHL-C8 | Flow g: 9 → 5 taps; H-33 |
| WSP-C2 | WSP-S04 (mobile v1) | Invite-first: with a pending invite, "Join {org}" is the only primary. Creating a workspace is web-only in v1: with no invite, show "There is no workspace for {email}. Ask your owner to invite this email." and "Use a different email" | Field staff must not land on "Create workspace" |
| WSP-C3 | WSP-S11 language picker | At launch the field app offers English and हिन्दी (H-33); SHL-054's seven-locale list applies when each locale ships | H-33 |

#### asset-catalog

| ID | Requirement / screen | Change | Reason |
|---|---|---|---|
| CAT-C1 | CAT-S07 (mobile) | The mobile scan result is the field **unit card**: last 4 serial in large mono, business ID and model, state stamp and custodian (CAT-034 order), then **one primary from the user's own open jobs on this laptop** ("Hand over this laptop", "Receive this laptop", "Inspect this laptop") or none with "Not on your jobs today". It no longer opens CAT-S02 on mobile v1. Not-found copy unchanged (CAT-029) | Flow b; scan-first; no dead end |
| CAT-C2 | CAT-S01, CAT-S02, CAT-S03, CAT-S06 (mobile) | Move to v1.x | v1 scope (cto-review §8.6) |

#### secure-links

| ID | Requirement / screen | Change | Reason |
|---|---|---|---|
| LNK-C1 | `handover_ack` link delivery | Besides email, a staff user may hand the link to the **Android share sheet** (GP-C5). One-way: no reply is read, no thread is created, no contact list is read. The link stays single-use, scoped to one handover, expiring and revocable, with the purpose's OTP rule (GP-017, LNK rules); a forwarded link is covered by the same rules | H-33; WhatsApp is how documents travel (research §3.1 point 6) |

---


### 9.3 PRD §5.1 invariant check (mobile rows)

| Invariant | Effect of this list |
|---|---|
| Custody moves only through recorded events with evidence (#3) | Unchanged. GP-C3 still writes one acknowledgement and one movement per line, with the signer's typed name. GP-C6 still records a scan through `handover.scanOut` / `return.scanIn` after an explicit start. `EVIDENCE_MISSING` (GP-013) and "only `stored` evidence counts" (EVD-016) are untouched. Both rows are flagged for the founder's review |
| Append-only money and custody (#9) | Unchanged. "Remove from phone" only deletes a local, rejected command (CMD-043); nothing on the server is edited |
| Approvals and separation of duties | Unchanged. Mobile approvals (SA-C4, GP-C12) use the same online-only commands and the same proposer and solo-owner rules |
| Tenant isolation and links (#10) | Unchanged. The scan result keeps the neutral not-found text (CAT-029); shared links keep their single-use, scoped, expiring rules |
| Retries give one outcome (#7) | Unchanged. GP-043 applies to every per-line command, including grouped confirmations |
| CMD outbox rules (Approved spec) | Unchanged in behaviour. CMD-C1 and CMD-C3 are copy and entry points; CMD-C2 adds one optional problem-body field and a navigation action |

---

## Simplifications deliberately not proposed

| Idea | Why it was dropped |
|---|---|
| "All present" button on the accessory checklist | Weakens the proof exactly where discrepancies are most common; DS says never default to present |
| Manual serial without a reason | Breaks the audit trail of a custody movement (§5.1 #3, DS-026) |
| Removing `ConfirmDangerous` from reversals, cancel rental, shorten dates, self-approval | Append-only money and custody (§5.1 #9); a mistaken click is permanent |
| Letting the proposer approve to save a step (other than the existing solo-owner path) | Separation of duties (§5.1 #5) |
| Queuing web handovers or payments to "work offline" on the desk | Online-only by architecture (ADR-0004, GP-064); would risk duplicate or unconfirmed custody and money |
| "Accept all AI findings" | AI never commits (PRD §6, DS-023) |
| Lowering the evidence count per laptop | Org policy (GP-013); we show the time cost instead |
| Letting staff reply to a customer through a shared link | Chat is out of scope; sharing is one-way only (H-33 #4, guardrails §2) |
| A separate "review" page before Reserve at `md`+ | The sticky price card already shows everything that will be committed; the narrow-screen wizard keeps a review step (H-33 #6) |
