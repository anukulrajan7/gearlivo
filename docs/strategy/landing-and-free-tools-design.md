# Landing page and free tools: design

- **Author:** Senior UI/UX designer (Wave 7 strategy review)
- **Date:** 2026-10-29
- **Status:** Low-fi design proposal. Copy slots are marked `{copy: ...}`. The drafts inside them come from [market-and-gtm.md](market-and-gtm.md) §4 and are placeholders until marketing signs them off.
- **Aligned with:** [market-and-gtm.md](market-and-gtm.md) (tools T1–T6, messaging, price display) and [launch-scope.md](launch-scope.md) (BIZ-01…08, packaging, phases). Where they disagree, the tool sections say so and §6 gives a default.
- **Gate:** B1 blocks publishing, lead collection and selling. Designing is fine.
- **Rules kept:** no ticket, inbox, board, chat or comment UI, and no marketing of them; no chat widget on the site. Composite names are used as written. New composites are listed in [ux-review.md](ux-review.md) §5. "P" means a public page.

## 1. Landing page information architecture

Route `/` (en-IN) and `/{locale}/` per published locale, inside `MarketingShell`.

| # | Section | Goal | Primary action |
|---|---|---|---|
| 1 | Hero | Say what it is and for whom, in 5 seconds | Start free trial |
| 2 | Problem | "That's us": name the daily pain | (scroll) |
| 3 | How it works in 3 steps | Show it is simple: import, reserve, hand over with proof | Start free trial |
| 4 | Proof | 90-second video and the public walkthrough (BIZ-02) | Open the walkthrough |
| 5 | Features by pillar | Detail for the evaluator, in marketing's 3 pillars | Feature pages |
| 6 | Languages and offline | The regional and field-staff edge | Change language |
| 7 | Free tools | A no-risk first step | Open a tool |
| 8 | Pricing teaser | Plans, "+ GST", trial terms | See pricing |
| 9 | FAQ | Remove the last objections | (expand) |
| 10 | Final CTA and footer | Convert; trust links | Start free trial |

### 1.1 Hero

**Slots:** headline, subhead, primary CTA, secondary CTA, "Free tools" link, one product visual (phone and laptop frame, real UI, fictional data), trust line.

```
Desktop (>=1024)                                          Mobile (360)
+ [G] Gearlivo  Product Pricing Free-tools EN v Sign in [Start free trial] +  + [G] Gearlivo    = +
|                                                       +-------------+  |  | {copy: headline}   |
| {copy: headline} "Know which laptop is where,         | phone: scan |  |  | {copy: subhead}    |
|                   and prove it."                      | > handover  |  |  | [Start free trial] |
| {copy: subhead}                                       | > done      |  |  | [See it work     ] |
| [ Start free trial ]  [ See it work (2 min) ]         +-------------+  |  | Free tools >       |
| Free tools >                                                           |  | +- phone visual -+ |
| {copy: trust} "No card. Export your data any time."                    |  | +----------------+ |
+------------------------------------------------------------------------+  +--------------------+
```

The visual is a static image with a text alternative, not a video (LCP). The CTA carries the trial length: `{copy: cta}` "Start {days}-day free trial".

### 1.2 Problem

**Slots:** title, 3 pain cards (icon, one-line pain, one-line cost), closing line. Mobile stacks the cards.

```
+ {copy: title} "Spreadsheets don't know who has unit 17" ----------------+
| +- Lost track ------+ +- Disputes ---------+ +- Month end ----------+ |
| | {copy: pain 1}    | | {copy: pain 2}     | | {copy: pain 3}       | |
| | "Which serial     | | "Damage, missing   | | "Two days to match   | |
| |  went to whom?"   | |  charger, no proof"| |  sent, back, billed" | |
| +-------------------+ +--------------------+ +----------------------+ |
| {copy: closing} "It's free until the first lost laptop."              |
+-----------------------------------------------------------------------+
```

### 1.3 How it works in 3 steps

**Slots:** 3 numbered steps (title, one line, small screenshot), CTA. Mobile: one column, CTA last.

```
+ {copy: how title} -----------------------------------------------------+
|  1 Import your sheet     2 Reserve the units      3 Scan, photo, sign  |
|    [shot: 410 in]          [shot: no double         [shot: proof pack] |
|    {copy: step 1}           booking] {copy: 2}      {copy: step 3}     |
|                        [ Start free trial ]                            |
+------------------------------------------------------------------------+
```

### 1.4 Proof: video and interactive walkthrough

**Slots:** video (poster, captions, transcript, duration); walkthrough entry with 3 chapters; "fictional data" note.

```
Desktop                                                    Mobile
+ {copy: proof title} "See a real handover" ------------+  + {copy: title}      +
| +- poster  > 1:30  CC -----+  +- Try it yourself ---+ |  | +- poster > CC --+ |
| |                          |  | No signup. Fictional| |  | +----------------+ |
| |                          |  | ( ) Rent 3 laptops  | |  | Transcript         |
| +--------------------------+  | ( ) Swap a faulty one| |  | [Open walkthrough] |
| Transcript . Hindi captions   | ( ) Return, reconcile| |  +--------------------+
|                               | [ Open walkthrough ] | |
+-------------------------------+---------------------+-+
```

The video loads only on click (poster first), from our own host, with captions in every published locale.

### 1.5 Features by pillar

**Slots:** marketing's 3 pillars: **Prove it**, **Close it**, **Run it your way**. Each: title, promise, 3–4 feature lines with icons, "Learn more" to a keyword page (PRD §7.2). Mobile: accordion, first pillar open.

```
+- Prove it ----------+ +- Close it -----------+ +- Run it your way ---+
| {copy: promise 1}   | | {copy: promise 2}    | | {copy: promise 3}   |
| . QR scan handover  | | . Typed actions:     | | . 7 languages       |
| . Photos and video  | |   replace, extend,   | | . Works offline     |
| . Accessories match | |   repair, return     | | . Customer links,   |
| . Custody history   | | . Approval first     | |   no app needed     |
| Learn more >        | | Learn more >         | | Learn more >        |
+---------------------+ +----------------------+ +---------------------+
```

Copy rule: marketing's draft "A problem becomes a finished job, not an open thread" uses a banned word (DS Appendix G). Draft instead: `{copy: promise 2}` "Every problem ends as a finished job, with proof."

### 1.6 Languages and offline

**Slots:** language names, each in its own script with a `lang` attribute; one real screen in two languages; offline line. Show only languages that are live in the product (PM cut C2 may launch 2–3).

```
+ {copy: title} "Your staff work in their language" ----------------------+
| English . हिन्दी . తెలుగు . தமிழ் . ಕನ್ನಡ . मराठी . বাংলা                     |
| [ handover screen, en ]   [ same screen, ta ]                           |
| {copy: offline} "No signal in the basement? Handovers save on the phone |
|  and sync later."                                                       |
+-------------------------------------------------------------------------+
```

### 1.7 Free tools strip, 1.8 Pricing teaser, 1.9 FAQ, 1.10 Final CTA

- **Tools strip:** one row of tool cards (QR labels, inventory sheet, quote calculator, ROI calculator); a 2-column grid on mobile.
- **Pricing teaser:** two compact `PlanCard`s, "+ 18% GST" visible, the trial line, "See full pricing".
- **FAQ:** 6–8 questions in an Accordion, with `FAQPage` data. `{copy: faq}` drafts: "Can I import from Excel?", "Do my customers need an app?", "Does it work offline?", "Is it accounting or GST-filing software?" (no), "Do you track GPS?" (no), "Can I take my data out?", "What happens when my trial ends?". A data-location answer needs the CTO's confirmation first.
- **Final CTA and footer:**

```
+ {copy: final} "Run your next handover with proof." [Start free trial] [Open a free tool] +
| Product . Pricing . Free tools . Security . Privacy . Terms . DPA . Language: EN v        |
+------------------------------------------------------------------------------------------+
```

## 2. Pricing page

Plans and limits are **hypotheses** (PRD §7.1, launch-scope §5.1). Monthly is the default toggle. AI voice is **not** shown (IP-gated, H-23). Mobile: cards stack, the compare table becomes one accordion per plan.

```
+ Pricing ------------------------------ ( Monthly * | Annual: 2 months free ) +
| +- Starter -------------------+  +- Growth -- Recommended for 150+ laptops -+ |
| | Rs 1,499 / month + 18% GST  |  | Rs 3,999 / month + 18% GST               | |
| | Rs 1,768.82 incl. GST       |  | Rs 4,718.82 incl. GST                    | |
| | Up to {150} active laptops  |  | Up to 1,000 active laptops               | |
| | 3 staff users               |  | 10 staff users . vendor links            | |
| | [ Start free trial ]        |  | [ Start free trial ]                     | |
| +-----------------------------+  +------------------------------------------+ |
| {copy: trial} "{days}-day free trial with Growth limits. No card."            |
| People who use your customer and vendor links are free and unlimited.         |
| +- Compare plans (PlanCompare) ------------+ Starter + Growth +               |
| | Active laptops                           | {150}   | 1,000  |               |
| | Staff users                              | 3       | 10     |               |
| | AI intake runs / month                   | 100     | 500    |               |
| | Evidence storage                         | 25 GB   | 150 GB |               |
| | GST tax invoices for your customers      | yes     | yes    |               |
| +------------------------------------------+---------+--------+               |
| GST: prices exclude 18% GST. You get a GST invoice. Add your GSTIN at          |
| checkout to claim input tax credit.                                           |
| FAQ: limits, upgrade, downgrade, cancel, export                               |
+-------------------------------------------------------------------------------+
```

In the real page, "Rs" is the ₹ sign. **GST rules:** "+ 18% GST" is the same size as "/ month"; the inclusive amount sits directly below; amounts use `en-IN` grouping like `MoneyAmount`. Annual shows "₹14,990 / year + 18% GST" (marketing's hypothesis). If the founder is not GST-registered at launch, show "No GST charged" and hide `GstinField` (§6 Q6). "Active" means not retired and not lost. `{150}` is a slot because the Starter cap is being tested (150 vs 250, marketing R13).

## 3. Free tool pages

### 3.1 Shared pattern (`PublicToolShell`)

Input left, live result right, handoff below (marketing's layout). On mobile: input, result, handoff, then the optional form.

```
+ {copy: tool title}                                  EN v +
| {copy: one-line job} . [i] Stays in your browser         |
| +- Input ---------------+ +- Result (live) ------------+ |
| | fields or file        | | preview, numbers           | |
| +-----------------------+ | [ Download ]               | |
|                           +----------------------------+ |
| +- Next step (HandoffCard) -----------------------------+|
| | {copy: handoff}            [ Continue in Gearlivo > ] ||
| +-------------------------------------------------------+|
| +- Optional: save or send (ConsentNotice) --------------+|
+----------------------------------------------------------+
```

**Shared rules:**
- **No login and no email to get the result.** The download works first time.
- **Runs in the browser.** Nothing reaches our servers unless the user clicks "Continue in Gearlivo" or fills the optional form.
- **Lead capture, optional and after the result:** email (optional), phone (optional), fleet size band. One unticked box per purpose: "Send me this file once" and "Tell me about Gearlivo updates". `ConsentNotice` states the data, the purpose and how to withdraw, and links the notice; the notice version and time are stored (DPDP, marketing R12). It never blocks or hides the result, and it never feeds a product drip (vision §7.6).
- **Handoff:** the tool data stays staged and signup opens (§5). The data appears in the first-run screens, so nothing is typed twice.
- **Empty state:** a sample filled with fictional data, and "Clear and use mine". **Errors:** next to the field, saying what to do. A file error never clears other inputs.
- **Accessibility:** results in a polite live region; visible labels; keyboard; works at 320px. Outputs carry a small "Made with Gearlivo".

### 3.2 T1. Asset QR label generator (BIZ-03, v1)

**Flow:** 1 add units (paste a list, or drop CSV or XLSX) → 2 map columns (asset tag, model; serial optional, kept only for the later import) → 3 layout (CAT-027: A4 sheet of 24 with a start position, or single 50 × 25 mm) → 4 preview → 5 download PDF.

**Codes:** each QR encodes `https://<domain>/q/<public_code>` (H-12, CAT-010). The browser asks the server for N unclaimed codes from a pool and **sends only the count**: no serials, no names. The codes stay unclaimed until this batch is imported into a workspace; then they bind to those units and **the printed labels start working**. Scanning an unclaimed code in a browser shows a neutral page: "This label isn't set up yet." If the CTO rejects a pool, the fallback is PM's plain unlinked labels (§6 Q2).

**Label content** follows CAT-026: QR, the user's asset tag (in place of a business ID), business name, model. **No serial on the label**, although marketing's T1 asks for one; the page explains "Serials are not printed. Anyone can read a label."

```
Desktop                                                     Mobile
+ Free QR asset labels -----------------------------------+  + Free QR labels     +
| +- 1 Your units ---------------+ +- Preview . A4, 24 ---+ |  | [ Choose file ]    |
| | [ Choose file ] or paste     | | [Q][Q][Q][Q] ...     | |  | or paste a list    |
| | 240 rows . 3 columns found   | | [Q] AC-0012          | |  | 240 rows found     |
| | Asset tag [ Tag        v ]   | |     Dell Latitude    | |  | Tag   [Tag v]      |
| | Model     [ Model      v ]   | |     Acme Rentals     | |  | Layout [A4, 24 v]  |
| | Business  [ Acme Rentals ]   | | 10 sheets            | |  | [ preview ]        |
| | Layout (*) A4 24 ( ) 50x25   | | [ Download PDF ]     | |  | [ Download PDF ]   |
| | Start at label [ 1 ]         | +----------------------+ |  | Next step >        |
| +------------------------------+                          |  +--------------------+
| Next: "Make these labels live: import the 240 units."     |
| [ Continue in Gearlivo > ]                                |
+-----------------------------------------------------------+
```

**States:** empty (3 sample rows) · reading · no tag column ("Number them for me: AC-0001…") · duplicate tags (list; keep first or fix) · over 500 rows ("Up to 500 labels at a time") · code service down ("Try again, or download plain labels") · PDF ready.
**Handoff:** staged rows (tag, model, serial if given) plus the batch token, imported pre-mapped at first-run step 4; the codes are claimed on commit.

### 3.3 T4. Inventory sheet plus CSV checker (BIZ-04, v1)

**Flow:** A) download the sheet (XLSX, CSV, or "Copy to Google Sheets"); or B) drop a filled file to check it.

The sheet's columns are **exactly** the ONB asset template plus the opening-handover columns (customer, recipient, start date, due date), with an instructions tab, an example row with an Indian date (15/08/2025) and amount (1,50,000), and drop-downs for grade and status. The checker runs in the browser with the ONB preflight rules it can apply alone: missing serial, duplicate serial (CAT-009 normalising), DD/MM dates only (ONB-016), Indian or Western grouping (ONB-017), unknown grade.

```
+ Free laptop inventory sheet ------------------------------------+
| +- Get the sheet -----------+ +- Check your file -------------+ |
| | [ Download XLSX ]         | | [ Choose file ]               | |
| | CSV . Google Sheets       | | 415 rows checked              | |
| | Columns match Gearlivo    | | ok  412 ready                 | |
| | import. Help in tab 1.    | | (!) 2 duplicate serials       | |
| +---------------------------+ | (x) 1 bad date, row 88        | |
|                               | [ See all issues ]            | |
|                               +-------------------------------+ |
| Next: "Looks good. Import it into Gearlivo."  [ Continue > ]    |
+-----------------------------------------------------------------+
Mobile: the two cards stack; issues open as a list of cards.
```

**States:** no file · reading · not a sheet ("Save it as CSV or XLSX") · all clear · issues (row, column, value, issue; filter by issue) · too big (over 10,000 rows, ONB-013).
**Handoff:** the checked file, staged. First-run import uses a **system mapping template** for these headers (an ONB-020 addition), so mapping is collapsed. **T6** (month-end reconciliation sheet) is a later second download card on this page.

### 3.4 T3. Rental quote calculator (BIZ-05, v1)

**Inputs:** your business name; customer (optional); lines (model, quantity, rate, basis monthly, weekly or daily); start and end date; deposit (per unit, or months of rent); delivery fee; GST rate (default 18%, editable, labelled "estimate"), with "Same state (CGST + SGST)" or "Other state (IGST)". **Maths:** whole billable periods (RF-009, H-17), so the quote matches what Gearlivo bills later. No discount line in v1, because P0 has no discounts.

```
Desktop                                                     Mobile
+ Free rental quote calculator ---------------------------+  + Rental quote       +
| +- Quote details --------------+ +- Quote -------------+ |  | Model [Lat. 5440]  |
| | Model [ Dell Latitude 5440 ] | | 3 x Latitude 5440   | |  | Qty [3] Rate[1500] |
| | Qty [ 3 ]  Rate [ 1,500 ]    | | 1,500 x 3 months    | |  | 01/11 - 31/01      |
| | Basis [ Monthly v ]          | |         13,500.00   | |  | - Quote ---------- |
| | + Add line                   | | Delivery    500.00  | |  | Total 16,520.00    |
| | Dates [01/11/2026]-[31/01/27]| | CGST 9%   1,260.00  | |  | Deposit 4,500.00   |
| | Deposit [ 1 month v ]        | | SGST 9%   1,260.00  | |  | [ Download PDF ]   |
| | Delivery fee [ 500 ]         | | Total    16,520.00  | |  +--------------------+
| | GST [18]% (*)Same ( )Other   | | Deposit   4,500.00  | |
| +------------------------------+ | (refundable)        | |
|                                  | [ Download PDF ]    | |
|                                  +---------------------+ |
| Next: "Turn this quote into a booking with proof."  [ Continue > ] |
+-----------------------------------------------------------+
```

**States:** empty (sample quote) · end before start (`common.date.endBeforeStart` wording) · missing rate · bad amount ("Use rupees and up to 2 decimals") · PDF ready. Layout follows `PriceBreakdown` (`gst` variant). PDF is English at v1; Hindi after human review (PM C2).
**Handoff:** models and rates become price policies; customer, dates and quantities pre-fill the first-rental quick start.

### 3.5 T2. Fleet utilisation and ROI calculator (BIZ-06, v1.1)

**Inputs:** units; average monthly rate; utilisation %; purchase cost per unit; repair cost per unit per month; laptops lost per year. **Outputs:** monthly revenue; value of 5 and 10 more utilisation points; payback months per unit = cost ÷ (rate × utilisation − repair); yearly margin per unit; yearly cost of lost laptops; Starter price as % of revenue. Formulas are shown under "How we calculate". It makes **no claim** that Gearlivo raises utilisation.

```
+ Laptop rental ROI calculator -----------------------------------+
| +- Your fleet --------------+ +- Results -------------------+   |
| | Units         [ 300 ]     | | Revenue / month   2,92,500  |   |
| | Rate / month  [ 1,500 ]   | | +5 points       22,500 / mo |   |
| | Utilisation   [ 65 ] %    | | Payback / laptop  50 months |   |
| | Cost / laptop [ 45,000 ]  | | Lost laptops  1,80,000 / yr |   |
| | Repair / month[ 75 ]      | | How we calculate >          |   |
| | Lost / year   [ 4 ]       | +-----------------------------+   |
| +---------------------------+                                   |
| Next: "See your real utilisation every day."  [ Continue > ]    |
+-----------------------------------------------------------------+
Mobile: inputs, then results, then "How we calculate".
```

**States:** empty (sample) · invalid (utilisation over 100, cost of zero) · result. **Handoff:** fleet size band and rate pre-fill workspace creation and the quick-start rate.

### 3.6 T5. Agreement template and handover checklist (BIZ-07 v1.1, BIZ-08 later)

A **fixed** template with a few choices, not a clause editor (vision principle 11: "never a builder"). Choices: parties, term and rate basis, deposit, late return, damage and loss, accessories, data wiping on return, governing state. Output: DOCX and PDF, **English only** until a human-reviewed translation exists. The handover checklist is a printable sheet per category that matches the EVD capture checklist. **Lawyer review is a hard gate** before publishing.

```
+ Rental agreement template --------------------------------------+
| (!) Template, not legal advice. Have a lawyer review it.        |
| +- Choices --------------------+ +- Preview -----------------+  |
| | Deposit  (*) 1 month         | | 5. Deposit: one month of  |  |
| | Late fee (*) per day         | |    rent, refundable ...   |  |
| | Data wipe on return [x]      | | [ DOCX ] [ PDF ]          |  |
| +------------------------------+ | [ Handover checklist ]    |  |
|                                  +---------------------------+  |
| Next: "Use this as your contract in Gearlivo."  [ Continue > ]  |
+-----------------------------------------------------------------+
Mobile: one question per screen (WizardSteps), preview last.
```

**Handoff:** the text becomes the workspace's terms template version 1, pinned to rentals as GP-036 requires. No spec clearly owns terms-template editing today; PM should name one.

## 4. Shared public-site components and SEO and performance rules

**Components:** `MarketingShell` (header, footer, `LocaleSwitcher` with each language in its own script), `PublicToolShell`, `HandoffCard`, `ConsentNotice`, `PlanCard`, `PlanCompare`, `GstinField`, plus `FileDropzone`, `WizardSteps`, `EmptyState`, `ErrorState` and `PriceBreakdown` (`gst`). Same tokens as the app (Direction A, ux-review §6).

| Area | Rule |
|---|---|
| Rendering | Static pages, built ahead, for landing, pricing, feature pages and FAQ. Tools are static pages with one client-side island. No SSR needed. Separate from the app bundle (marketing R1) |
| Core Web Vitals (p75, mobile, 4G, low-end Android) | LCP ≤ 2.0 s, INP ≤ 200 ms, CLS ≤ 0.05: stricter than Google's "good" lines, because our users use cheap phones |
| Budgets | Landing ≤ 90 KB JS gzipped. Tools ≤ 150 KB at first load; PDF, XLSX and QR libraries load only when the user acts. Hero image ≤ 120 KB (AVIF or WebP, width and height set) |
| Fonts | Self-hosted and subset. Preload Inter Latin only. Load a Noto script only on its locale's pages. `font-display: swap` |
| URLs | `/` = en-IN; `/hi/`, `/te/`, `/ta/`, `/kn/`, `/mr/`, `/bn/`. English slugs. `<html lang>` per page |
| hreflang | Every page lists all **published** locales (`en-IN`, `hi-IN`, …), itself included, plus `x-default` → `/`. Reciprocal on every version. Unpublished locales never appear. One sitemap per locale |
| Canonical | Self-canonical per locale. Tool URLs with result query strings point canonical to the clean tool URL |
| Structured data | `SoftwareApplication` with an INR `Offer`, `FAQPage`, `BreadcrumbList` |
| Trackers | **No third-party scripts by default.** First-party, cookieless, aggregate funnel events only (BIZ-17), no personal data. No ad pixels, no chat widget, no session replay, no third-party font or video host. If marketing ever adds one, a consent banner with equal "Accept" and "Reject" buttons loads first, and nothing runs before the choice |
| Security | Strict CSP, no inline scripts, HTTPS only. File contents leave the browser only after "Continue" |
| Accessibility | WCAG 2.1 AA, reflow at 320px, keyboard, captions, `lang` on mixed-script text (ux-review §7) |

## 5. Signup and first-run flow, continuing from a tool handoff

**Staging:** the tool keeps its data in browser storage. Tools and the `/start` signup page share one origin, so the data survives signup; it uploads as the first import (`import.upload`) only once the account exists. If the app must live on another origin, use a one-time handoff token that expires in 24 hours and is created only on "Continue" (§6 Q5).

```
1 /start (P)                  2 Code (WSP-S02)          3 Workspace (WSP-S04 + start choice)
+ Start your free trial ---+  + Enter the code -----+  + Create your workspace ---------+
| From QR labels: 240 units|  | Sent to a@acme.in   |  | Business name [Acme Rentals ]   |
| are ready to import.     |  | [ ][ ][ ] [ ][ ][ ] |  | How many laptops? [100-299 v]   |
| Work email [a@acme.in  ] |  | [ Verify ]          |  | Language [English v]            |
| [x] I accept the Terms   |  | Resend in 0:42      |  | Start with:                     |
|     and Privacy notice   |  +---------------------+  | (*) My 240 units from QR labels |
| [ Send code ]            |                           | ( ) Sample data (demo)          |
+--------------------------+                           | ( ) One laptop by hand          |
                                                       | [ Create workspace ]            |
                                                       +---------------------------------+
4 Import, pre-mapped (fast lane)        5 First rental quick start (ONB-S10, new)
+ Import 240 units ------------------+  + Your first rental -------------------------+
| Columns matched from QR labels     |  | Customer [ Northwind Tech              ]   |
|   [Edit]                           |  | Contact  [ Riya Sharma ] [ r@nw.in     ]   |
| ok 238 ready . (!) 2 duplicate tags|  | [x] Riya also receives the laptops         |
|   [Decide]                         |  | Rate  Latitude 5440 [ 1,500 ] / month      |
| Nothing is saved until you import. |  | Dates [ 01/11/2026 ] - [ 31/01/2027 ]      |
| [ Import 238 units ]               |  | Units [ 3 ] > AC-0012, AC-0013, AC-0014    |
+------------------------------------+  | [ Reserve 3 laptops ]                      |
                                        +--------------------------------------------+
6 Counter handover (GP-S12, new)        7 Activated
+ Hand over . R-1001 . 1 of 3 -------+  + Your first handover is on record ---------+
| Scan or type the label [AC-0012 ]  |  | Contract PDF . 4 photos . signature       |
| ok AC-0012 matched                 |  | Next: invite staff . get the phone app    |
| Charger (*) present ( ) missing    |  | {days} days left in your trial            |
| Photos 2 of 4 [Webcam] [Use phone] |  +-------------------------------------------+
| Signature [ Type full name instead]|
| [ Complete handover ]              |
+------------------------------------+
```

**Where staged data lands:** T1 → step 4 (units and label codes); T4 → step 4 (the checked file); T3 → step 5 (customer, rates, dates, quantities); T2 → step 3 (fleet size) and step 5 (rate); T5 → terms template v1, shown at step 7. Without a tool, step 1 shows no staged line and step 3 defaults to "My file".

**Rules:** if the user picks "Sample data", the staged data waits, and the demo offers "Start with my real data". Step 3 sends fleet size and source as anonymous events (BIZ-17). The trial banner first appears at step 7, never during import or handover.

## 6. Open design questions

| # | Question | Proposed default |
|---|---|---|
| Q1 | Which brand direction? | **A, Ink + Indigo** (ux-review §6). The founder confirms DS-OQ-01 |
| Q2 | Do T1 labels use claimable opaque codes from a server pool, or plain unlinked labels? | **Claimable pool:** count-only request, up to 500 codes per batch, rate-limited, bound on import. Plain labels only if the CTO rejects it. Either way CAT-010 and CAT-026 need an amendment |
| Q3 | Trial length? | **30 days, no card**, so one monthly rental cycle fits. The UI uses `{days}`, so either works |
| Q4 | What happens when a trial ends unpaid? | **Custody-safe mode** for 30 days: returns, collections, inspections, payments, deposit releases, link pages and export keep working; new rentals, imports, assets and invites are blocked with a reason |
| Q5 | How does tool data reach the new workspace? | **Same origin** for tools and `/start`; data stays in the browser until the account exists. Fallback: a 24-hour one-time handoff token, made only on "Continue" |
| Q6 | How are prices shown, and is the founder GST-registered? | **"₹1,499 / month + 18% GST"** with the inclusive amount below. If not registered at launch: "No GST charged" and no GSTIN field. A CA confirms |
| Q7 | Which public-site languages at launch? | **en-IN and hi-IN**, then others by waitlist demand, each after human review. hreflang lists only published locales |
| Q8 | Which contact fields may tools collect? | **Email and phone, both optional**, after the result, one unticked box per purpose. No product drip; any updates go from a separate marketing sender, not the product's system email |
