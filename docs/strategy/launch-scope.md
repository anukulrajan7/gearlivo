# Launch scope: the sellable v1

- **Author:** Head of Product (Wave 7 strategy review)
- **Date:** 2026-10-29
- **Status:** Proposal for the founder. Prices and limits are **HYPOTHESES** (PRD §7.1). The marketing review owns price and funnel maths.
- **Read with:** [product-vision.md](product-vision.md), [prd-addendum-proposal.md](prd-addendum-proposal.md).

> **B1 gates everything public.** No landing page, free tool, public demo, signup, trial or sale goes live until the employment/IP agreement check (B1, [REVIEW-GUIDE §2](../specs/REVIEW-GUIDE.md#2-blockers-before-any-code)) has passed. B1 also blocks all code. This document does not plan around B1. It describes what ships **after** B1 passes.

**Milestones (founder targets, updated 2026-10-29):**

| # | Milestone | Target date | Scope |
|---|---|---|---|
| M1 | **Launch the 8-week cut** | mid-January 2027 (re-planned 2026-12-03, founder) | [§7](#7-first-milestone-v1-in-8-weeks) |
| M2 | **₹20,000 a month NET** (MRR after running costs). This is the **first** business milestone | about 2027-02-28 | [§7.4](#74-paying-orgs-needed-for-20000-net) |
| M3 | ₹1,00,000 MRR (later goal) | not dated | §5.4, gate G3 |

Sections 2–6 describe the **full** sellable v1. §7 is the thinnest cut of it that can be sold first.

## 1. Definition of a sellable v1

A stranger with no personal connection to the founder can do all of this, with no call and no manual database work:

**discover → try → sign up → trial → first real rental → run a month → pay Gearlivo → renew.**

Two things must stay true while they do it: the PRD §5.1 invariants hold, and the founder can support about 40 orgs in a few hours a week (PRD §8.3, solo-founder risk).

## 2. The journey, mapped to specs

**GAP** means that no spec or PRD ID covers the step today. Proposed IDs are in [prd-addendum-proposal.md](prd-addendum-proposal.md).

| # | Step | What the stranger does | Covered by | Status |
|---|---|---|---|---|
| 0a | **Find us** | Lands on a page for a search such as "laptop rental software" or "QR laptop handover". Reads the value, the pricing and the trust pages (PRD §7.2) | none | **GAP** → BIZ-01 |
| 0b | **Use a free tool, no login** | Makes QR labels, a rental quote or an inventory sheet. Each tool offers one next step: "Do this in Gearlivo" | ONB links to the free sheet but does not host it (onboarding-and-import §2) | **GAP** → BIZ-03…08 (see §2.1) |
| 0c | **See it work, no login** | Clicks through a public walkthrough with fictional data (PRD §7.2 "proof") | Demo workspace needs signup (H-14, ONB) | **GAP** → BIZ-02 |
| 1 | **Sign up** | Email OTP or magic link, creates the workspace (name, INR, timezone) | FND-01, workspace-and-team | Covered |
| 1a | Accept terms | Accepts the ToS, privacy policy and data-processing terms. The accepted version is recorded | SHL-OQ-08 (privacy page only) | **GAP** → BIZ-16 |
| 1b | Trial starts | Trial clock, trial plan limits, trial banner, signup source recorded | WSP-OQ-07 defers plan limits | **GAP** → BIZ-09, BIZ-10, BIZ-17 |
| 2 | **Explore safely** | Opens the demo workspace to practise | FND-03, H-14, ONB | Covered |
| 3 | **Set up** | Setup checklist, CSV import with dry run and revert, invites staff, adds models and rates, prints labels *(Superseded 2026-12-01 (founder decision H-34, docs/specs/PLAN.md): import revert is v1.x.)* | FND-02…04, AST-01/04, RNT-03; ONB, WSP, CAT, RF | Covered |
| 3a | Get help | Help articles in context. A support contact outside the product (no in-product inbox) | none | **GAP** → BIZ-20, BIZ-21 |
| 4 | **First real rental** | Adds a customer and recipients, drafts and reserves units, hands over with scan, evidence and acknowledgement, gets a contract PDF; notices go out. The workspace becomes **activated** | CUS-01/02, RNT-01/02/04/09, AST-05/06/08, HND-01…03, COM-01; ONB-004 | Covered |
| 5 | **Run the first month** | Returns, inspection, QR issue reports, swaps, extensions, vendors, charges, deposits, payments, Home, search | HND-04…06, SRV-01…06, RNT-05…08, VND-01…05, FIN-01…05, RPT-01…03, FND-05/06 | Covered |
| 5a | Bill a long rental monthly | A 6-month rental is invoiced month by month | P0 posts the **whole term's rent** at the start date (RF-018) and invoices only posted charges (RF-044). Recurring schedule is RNT-10 (P1 outline) | **GAP** → RNT-13 (promote RBS slice) |
| 5b | Give the client a GST tax invoice | The corporate client needs a tax invoice to claim input tax credit | P0 invoices are watermarked DRAFT and compute no tax (RF-048, RF-055). FIN-10 is P2 | **GAP** → FIN-11 (promote PTI slice) |
| 6 | **Pay Gearlivo** | Picks a plan, pays by UPI, card or netbanking, gets Gearlivo's GST invoice; limits apply | WSP §2: "Billing for the Gearlivo subscription → not in product scope yet" | **GAP** → BIZ-11…13 |
| 7 | **Renew, change or leave** | Auto-renews, or pays a renewal reminder. Handles a failed payment with a grace period. Upgrades or downgrades. Cancels and takes the data out | RPT-03 export only; FND-07 is P1 | **GAP** → BIZ-14, BIZ-15, BIZ-23 |
| x | **Founder runs the business** | Sees orgs, trials and plans; extends a trial; sees funnel and north-star numbers | ONB funnel events only (ONB §9) | **GAP** → BIZ-17…19 |

**What the table shows:** the rental product (steps 1–5) is specified in depth. The business around it is not: steps 0, 1a/1b, 3a, 5a, 5b, 6, 7 and x are gaps. Without steps 6 and 7 there is no revenue at all.

### 2.1 Step 0: the landing page and free tools

A UI/UX designer will design these pages. This section defines only **what they must do**.

**Rules for every free tool:**
- No login and no email needed. Any email field is optional, shows a DPDP notice, records consent and never feeds a drip campaign (vision §7).
- Stores nothing on our servers by default; runs in the browser where it can.
- Output uses the **product's formats** (CAT label layout, ONB import columns, RF-009 period maths), so the next step is real.
- One call to action: start a trial with this data. Anonymous funnel events only (BIZ-17).
- Names in any script (UTF-8). Site language is a marketing decision; H-24 covers product surfaces.

| Tool | Must do | Phase |
|---|---|---|
| **Landing page and site** (BIZ-01) | Value pages for the PRD §7.2 keywords, a pricing page (prices labelled as current offer), trust pages (security, data, privacy, terms), a signup entry, and "what we are not" (no GPS tracking) | **v1** |
| **Public walkthrough** (BIZ-02) | Click through rent → swap → return on fictional data, read-only, no login. Uses the same fictional data set as the demo workspace | **v1** |
| **QR asset label generator** (BIZ-03) | Paste or upload serials, get a printable PDF label sheet. The labels are plain and **not** linked to any workspace. A "make these live labels" button imports the serials into a trial | **v1** |
| **Importable inventory sheet** (BIZ-04) | A downloadable spreadsheet whose columns match the ONB asset and customer templates, with an example row and Indian date and number formats. The PRD §7.2 lead magnet | **v1** |
| **Rental quote calculator** (BIZ-05) | Enter models, quantity, dates, rate basis, deposit; get periods and totals by RF-009, and a PDF quote. Tax is a user-entered rate, clearly labelled as an estimate | **v1** |
| **Fleet ROI / payback calculator** (BIZ-06) | Enter purchase cost, monthly rate, utilization and repair cost; get payback months and yearly margin per unit. All assumptions are shown | Later (v1.1) |
| **Handover and return checklist** (BIZ-07) | A printable condition and accessory checklist per category, matching the EVD capture checklist | Later (v1.1) |
| **Rental agreement template** (BIZ-08) | A downloadable B2B laptop rental agreement. **Lawyer review is a hard gate.** English only until human-reviewed translations exist (guardrails §5 rule 4) | Later, gated |

## 3. The 13 outline specs: verdicts

**Promote for v1** means a paying Indian B2B operator truly cannot run without it. **Promote later** means we expect its §8 criteria to be met within a year of launch. **Keep as outline** means we expect no promotion in year 1.

| # | Outline | Verdict | Reason, against its own §8 criteria |
|---|---|---|---|
| O1 | data-export-and-integrations | **Promote later** | §8 needs 5 paying orgs asking and a stable ledger. FIN-08 (Tally) is the likely first slice, and the **fallback** if FIN-11 misses CA review. Takeout at cancel is BIZ-15 |
| O2 | branches-and-stock-locations | **Keep as outline** | P2. §8 needs 3 paying orgs with 2+ locations and a sync-scope spike |
| O3 | asset-lifecycle-advanced | **Promote later** (AST-09/10 only) | P0 already prints QR label sheets. §8 needs 3 orgs creating 50+ units at once, or warranty loss in 2 orgs. AST-12, CFG-04 stay outline |
| O4 | corporate-client-access | **Promote later** (CUS-05 only) | Clients with 20+ devices will ask "where are our laptops?". §8 needs 5 paying orgs with such clients. CUS-06 stays outline |
| O5 | recurring-billing-and-swaps | **Promote for v1: one slice** | §8 wants 5 paying orgs first. But the ICP *is* recurring business rentals (PRD §2.2), and P0 posts a long rental's whole term as one charge at the start (RF-018), so no monthly invoice is possible. Promote only the **whole-period monthly schedule** (new RNT-13). Proration and swap pricing (RNT-11, FIN-06) stay P1 (H-17) |
| O6 | payments-and-tax-invoices | **Promote for v1: one slice** | §8 needs a GST expert review, 3 orgs needing compliant invoices, and settled recurring billing. Corporate clients need tax invoices for input tax credit, and a ₹1,999 competitor issues them (PRD §2.4). Promote only **tax invoice + credit note + gapless numbering + "e-invoice applies" flag, no IRN** (new FIN-11; PTI-K07…K09, K12). CA review is a hard gate. Payment links (FIN-07): promote later |
| O7 | booking-storefront | **Keep as outline** | P2. §8 needs 10 paying orgs and live payment links. It is the *operator's* page, not Gearlivo's site (BIZ-01) |
| O8 | policies-templates-and-custom-roles | **Keep as outline** | §8 needs 5 paying orgs and a stable state machine. Highest drift risk (SLA engine). Re-check custom roles at 10 orgs |
| O9 | courier-and-bulk-handover | **Keep as outline** | §8 needs courier use above 20% of handovers in 5 orgs. Partial dispatch (RNT-05) covers batches |
| O10 | insights-and-analytics | **Promote later** | §8 needs a quarter of history from 5 orgs, so it can't come sooner. RPT-06 is the likely first slice |
| O11 | parts-and-purchasing | **Keep as outline** | P2. §8 needs 3 orgs with workshops and `awaiting_parts` downtime data |
| O12 | reminders-and-channels | **Promote later** | Likely the first P1 (WhatsApp). §8 needs a quarter of P0 notices, DLT and consent done once, legal review and a provider spike. Email (COM-01…04) is enough for v1 |
| O13 | ai-assistants-advanced | **Keep as outline** | §8 needs ai-intake quality data, per-language evaluation sets and voice-consent legal review. Watch AI-06 |

Both v1 promotions are narrow money slices. That keeps the spec work small and respects the PRD's "evidence before P1" rule everywhere else.

## 4. Cut list: deferring P0 work to reach first revenue faster

These cuts leave every PRD §5.1 invariant in place. Items marked **H-** change a founder decision and need the founder's explicit yes.

| # | Cut | Saves | Cost of cutting |
|---|---|---|---|
| C1 | **AI condition comparison** (AI-09, AIC requirements in evidence-video-ai). Keep the evidence capture and upload | ADR-0014 spike, the AI pipeline, the evaluation work | Loses a demo "wow". AI-09 is a P2 that was pulled forward |
| C2 | **Launch in 2–3 locales** (en-IN, hi-IN, perhaps te-IN). The other 4 stay behind the same per-locale gate ITK-009 uses (**H-24**) | Human translation of UI, notices and contract terms ×4, plus FTS and Indic evaluation per script | Weaker regional pitch. Stored meaning is unaffected |
| C3 | **Photos first; video only if the `rn-multipart-upload` spike passes** (guardrails §4) | A launch blocker if the spike struggles | Weaker damage-dispute proof for video-heavy operators |
| C4 | **Vendor links in v1.1** (VND-03 page, vendor uploads). Keep the directory, the assignment and staff-entered promise and cost | One link purpose, its OTP and its uploads | Staff type what the vendor said. Growth loses one gate (see §5) |
| C5 | Presence ("Ravi is viewing", SHL-033/034) | A realtime channel | None that operators would notice |
| C6 | Multi-org switcher (**H-22**) | Session and sync complexity | Consultants running two businesses wait |
| C7 | Customer self-service extension request by link (`extension.request`). Staff create extensions | One link purpose | Customers phone instead of tapping |
| C8 | Owner export of one record's history (`history.export`) and server paging of older history | Two online reads | Disputes rely on the on-screen history |
| C9 | AI intake limited to en-IN and hi-IN, staff note plus link form (keep AI-01…04) | Evaluation sets for 5 locales | "AI-native" claim narrower at launch |

**Do not cut from the full v1:** offline handover, the exclusion constraint, the append-only ledger, the scoped links, CSV import with dry run and revert, or the setup checklist. They *are* the product. *Superseded 2026-12-01 (founder decision H-34, docs/specs/PLAN.md): import revert is v1.x.* The 8-week cut in §7 delays only offline handover (to v1.1) and says so openly. It never touches the other five.

## 5. Packaging

### 5.1 Plans mapped to features

The PRD §7.1 plans, made concrete. ✓ means included; a number is a limit (HYPOTHESIS).

| | Trial | Starter (₹1,499/mo) | Growth (₹3,999/mo) | AI add-on |
|---|---|---|---|---|
| Length | 14 days, no card | Monthly or annual | Monthly or annual | Monthly, on Starter or Growth |
| **Active assets** (units not retired and not lost) | 1,000 | 150 | 1,000 | n/a |
| **Staff users** (members) | 10 | 3 | 10 | n/a |
| Customers, recipients, vendors, link users | Unlimited | Unlimited | Unlimited | n/a |
| Core: catalog, customers, links, Smart Actions, golden path, service and replacement, extensions, finance, notices, search, Home, import (all P0 full specs) | ✓ | ✓ | ✓ | n/a |
| Monthly billing schedule (RNT-13), GST tax invoices (FIN-11) | ✓ | ✓ | ✓ | n/a |
| Vendor links and vendor uploads (VND-03) | ✓ | not included | ✓ | n/a |
| AI intake runs per month (shared quota, EVD-OQ-14) | 100 | 100 | 500 | Packs of extra runs |
| AI condition comparison (when shipped, C1) | not included | not included | ✓ | n/a |
| Evidence storage | 5 GB | 25 GB | 150 GB | n/a |
| P1 automation as it is promoted (reminders, WhatsApp, payment links) | not included | not included | ✓ (WhatsApp at cost) | n/a |
| AI voice receptionist (AI-07, IP-gated) | not included | not included | not included | Metered per minute, **after B1 + H-23** |
| Demo workspace (H-14) | Free, always, does not count against limits | Free | Free | n/a |

**What's metered:** AI runs, evidence storage, and later WhatsApp messages and voice minutes. **What's gated:** asset and user counts, vendor links, AI comparison, P1 automation. **What's free:** the demo workspace, external parties, exports and help. Staff users are the people who log in; the client employees and vendors who use links are unlimited.

**Rules that keep packaging safe (propose for BIZ-11):**
1. **Billing state never blocks custody or money on existing rentals.** Over a limit, or after a failed payment, users can still return, collect, inspect and record payments. Only *new* assets, users and reservations are blocked.
2. Show a warning at 80% of any limit. Block only at 100%, and always say why using `DisabledReason`.
3. When a trial ends unpaid, the workspace becomes read-only with export allowed for 30 days. Nothing is silently deleted (BIZ-15).
4. Limits are checked on the server, in the command pipeline, like any permission. A hidden button is not a limit.

### 5.2 Why these gates

The PRD says Growth = "vendors and automation". Automation is all P1, so at launch Growth sells on **limits** (the ICP's 100–1,000 devices push most orgs above 150 assets) plus vendor links and the AI quota. If cut C4 is taken, Growth sells on limits alone for the first release. That is acceptable.

### 5.3 Prices

Prices stay **HYPOTHESES**. Show them excluding 18% GST. An annual discount is the marketing expert's call.

### 5.4 What ₹1 lakh MRR implies

| Mix (Starter / Growth) | Average revenue per org | Paying orgs for ₹1,00,000 MRR |
|---|---|---|
| 100 / 0 | ₹1,499 | 67 |
| 60 / 40 (base case) | ₹2,499 | **≈ 40** |
| 40 / 60 | ₹2,999 | 34 |
| 0 / 100 | ₹3,999 | 25 |

MRR here excludes GST and gateway fees; annual plans count as one-twelfth. AI add-on revenue is ignored until it is real. About 40 orgs is reachable for a solo founder only if activation is self-serve and support stays at a few hours a week. That is why BIZ-19…21 are v1.

## 6. Launch exit criteria (PRD §8.2, sharpened)

All thresholds are **HYPOTHESES** for the founder to confirm. "Paying org" means an independent business with no personal link to the founder.

| Gate | Passes when **all** are true |
|---|---|
| **G0: allowed to build** | B1 passed. v1 specs Approved (P0 full specs + RBS/PTI slices + new BIZ specs). Their ADRs Accepted. B2 and B3 spikes have a RESULT.md |
| **G1: allowed to launch publicly** (MVP core exit) | All 12 PRD §5.2 scenarios pass as automated tests. The golden path, including an offline handover, passes on one low-end Android phone and one web browser. A 14-day dogfood on the demo data set needs **zero** manual DB changes. A restore drill meets the RPO/RTO set in the hosting ADR. A real ₹1 subscription payment, renewal and cancellation work end to end. A FIN-11 invoice is signed off by a CA. ToS, privacy policy and DPA are published. Brand and domain checks are done |
| **G1-8w: allowed to launch the 8-week cut (M1)** | Same as G1, but limited to the §7 scope. The §5.2 scenarios that apply pass: #2 is tested as an *online* retry, #8 waits for AI intake, and #11 is tested on the acknowledgement link. The real ₹1 payment is a gateway payment link. The CA sign-off moves to v1.1 with FIN-11 |
| **M2: first business milestone** | By about 2027-02-28: MRR (annual counted as one-twelfth) minus monthly running costs and gateway fees ≥ ₹20,000, from independent paying orgs (§7.4) |
| **G2: product-market signal** | Within 120 days of launch: **≥ 10 paying orgs**; at least 6 of them with weekly business activity in 6 of their first 8 paid weeks; activation ≥ 40% of non-demo signups within 14 days; trial→paid ≥ 15% of activated orgs; verified handover rate ≥ 90%; month-2 logo retention ≥ 80%; **zero** invariant breaches (double booking, ledger edit, cross-tenant read); founder support ≤ 5 hours a week |
| **G3: business goal** | ₹1,00,000 MRR (about 40 orgs, §5.4) with net MRR retention ≥ 100% over 3 months |
| **G4: P1 expansion** | One outline at a time, only when its own §8 criteria are met with data from G2 orgs |

### 6.1 Risk from "GTM without customer calls"

We respect PRD §7.2 and plan no customer calls. This makes three PRD §7.3 risks harder to see early: "will not pay for workflow" (watch G2 trial→paid and retention), "demand is enterprise-led" (watch activation and asset counts at signup), and "onboarding is too costly for a solo founder" (watch the G2 support-hours limit). Telemetry (BIZ-17/18) and BIZ-14 cancellation reasons are the only ways to hear these risks, so both are v1.

## 7. First milestone: v1 in 8 weeks

**Goal:** sell something real by mid-January 2027 (re-planned 2026-12-03, founder), and reach ₹20,000 a month net about 2 months after launch (to re-date; was about 2027-02-28) (M1, M2).

**Honest timing.** B1 blocks all code, and the cut's specs must be Approved before building starts (AGENTS.md). For the date to hold, B1 has to pass and the §7.1 specs have to be Approved by about **2026-11-12**. That leaves roughly 6 part-time weeks to build. The CTO owns the effort estimate. This section defines the *thinnest product* that is still honest to sell. It does not promise that 6 weeks is enough.

### 7.1 What is in, what is manual, what waits

**Build** = in the product at M1. **Concierge** = the founder or the operator does it by hand, outside the product or through normal product screens. **Deferred** = v1.1, inside the M2 window, unless marked "later".

| Area (spec) | Build at M1 | Concierge | Deferred |
|---|---|---|---|
| Platform (commands-and-sync, app-shell, design-system) | **Web app only**, responsive so staff can use a phone browser. Writes are online-only with `command_id` idempotency. The screen always shows sent, done or failed (principle 7). English (en-IN) only | — | Offline queue and the RN mobile app (v1.1; the CTO must confirm against ADR-0004). hi-IN next, then the other 5 locales (**H-24**). Presence. Org switcher (**H-22**) |
| workspace-and-team | Email OTP sign-in, create workspace, invites, 4 default roles, approval points with the D-1 solo-owner rule | Ownership transfer on request | Session list, holiday calendar |
| asset-catalog | Models, serialized units, serial uniqueness, stored states, QR label PDF, asset detail. QR opens in the phone's own camera (H-12), with manual serial search as the fallback | — | Batch tools (P1) |
| customers | Customer orgs, recipients, addresses. Contact changes are versioned and append-only | — | OTP verification of a changed email (CUS-03). Until then a changed contact shows "unverified" |
| secure-links | **One purpose:** the handover acknowledgement link. It expires, can be revoked and is scoped (invariant 10) | — | Recipient device page (CUS-04), issue-report, vendor and extension links |
| rental-golden-path | The whole loop: draft → reserve (exclusion constraint) → deliver (scan or select, accessories, photos, acknowledgement) → due list → full or partial return → inspection → ready. Deposits. English contract PDF | — | Contract terms in other locales |
| rental-finance + RNT-13 | Price policies, preview, charges with approval, manual payments, balance, statement, DRAFT invoice. **Monthly whole-period schedule (RNT-13)** | The operator issues statutory GST invoices in Tally or Zoho from a monthly CSV of posted charges | FIN-11 tax invoice (v1.1, after CA sign-off) |
| smart-actions, service-and-replacement, extensions | All 7 action types with approvals, assignment and timeline. Staff record faults and choose REPAIR (in-house) or REPLACE, with the two-chain swap. Staff-side extend or shorten with delta preview and conflict check | Customers report faults by phone or WhatsApp to the operator, as today | Public QR report page (SRV-01), suggested next actions (ACT-06), customer extension request |
| vendors | Directory. Assignment from an approved REPAIR. Staff enter the promise, actual date and cost. Internal verification | Staff type in what the vendor tells them | Vendor link and vendor uploads |
| evidence-video-ai | Photo capture and upload from the browser, with hash, immutable records and the checklist | — | Video, resumable background upload, all AI checks |
| ai-intake | — (the manual path, AI-04, *is* the M1 product) | — | AI-01…03 in en-IN and hi-IN (v1.1) |
| notifications | Fixed system emails: OTP, invite, acknowledgement link, reservation confirmed, return due soon, return overdue. Opt-out honoured. Delivery status shown | The founder watches bounces | Retry UI, org-wide delivery log |
| search-and-history, home-and-reports | Server search by serial, business ID or customer *(Superseded 2026-12-01, founder decision H-34, docs/specs/PLAN.md: v1 server search is the list searches; global search is v1.x)*. Read-only history tab. Count tiles, "Needs you" rows, rental-line CSV export | — | Local FTS, Indic search, history export, per-role Home |
| onboarding-and-import | CSV import of assets and customers with preflight, dry run, duplicate policy and **revert** *(Superseded 2026-12-01, founder decision H-34, docs/specs/PLAN.md: import revert is v1.x)*. Opening handover (`opening_balance`). Activation event (ONB-004) and the checklist | **Concierge import:** for founding customers, the founder maps messy sheets asynchronously, under owner-granted access (BIZ-19/21). No calls | Demo workspace (a recorded walkthrough video stands in) |
| BIZ | BIZ-01 (one landing page + pricing + legal pages), BIZ-03 QR labels, BIZ-04 inventory sheet, BIZ-09 signup + trial, BIZ-11 (asset and user limits only), BIZ-16 legal acceptance, BIZ-17 (signup, activation and weekly activity events), BIZ-19 (set plan, extend trial) | BIZ-12…14: the founder sends a gateway payment or subscription link, issues the invoice from an accounting tool, and sets the plan in the console. BIZ-18: a monthly query. BIZ-20/21: a few help pages plus a support email or WhatsApp number outside the product. BIZ-15: takeout via exports. BIZ-02: a recorded video | BIZ-05 quote calculator and the interactive BIZ-02 (v1.1). BIZ-06…08, BIZ-22, automated BIZ-23/24 (later) |

**Concierge rule:** the founder never edits money, custody or state in the database. Concierge work goes through product commands under the owner's time-boxed, audited grant, or happens outside the product. A manual DB change fails G1-8w.

### 7.2 What this cut changes elsewhere in this document

- **O6 (payments-and-tax-invoices):** the FIN-11 slice moves from M1 to v1.1. The Tally CSV is the stand-in until then.
- **O5 (recurring-billing-and-swaps):** the RNT-13 slice stays in M1, because long rentals can't be billed monthly without it.
- **Cut list:** C1, C2, C3, C4, C5, C6, C7, C8 are all taken. C9 becomes "AI intake in v1.1".
- **Selling message at M1:** "Run every rental with proof and no double booking." Do not claim "AI-assisted" until v1.1 ships AI intake.

### 7.3 Founding-customer pre-sales

**Recommendation: yes, but only after B1 passes, and as a capped, self-serve offer.**

- **Why:** M2 is a short window. Paid commitments from strangers are the strongest evidence the PRD accepts (§7.2), and they fund running costs early.
- **Offer shape:** a limited number of "founding operator" seats (for example 15–20), paid **annually in advance** at a founding discount, with the price locked for a fixed term. The marketing expert sets the discount, seat count and term.
- **Self-serve, no calls:** a founding page on the landing site with a gateway payment link. Onboarding is the concierge import (§7.1).
- **Protect the buyer:** a written pro-rata refund if M1 slips past a stated date, or if the product is withdrawn (for example for legal reasons). Treat prepaid cash as unearned until each month is delivered.
- **Gates before the first rupee:** B1 passed. Legal entity and GST registration decided (D-3). ToS, refund policy and privacy policy published (BIZ-16). A working walkthrough to show, at least as a recorded video.
- **How it counts toward M2:** an annual prepay counts as **one-twelfth per month** of MRR, never as one month's cash. Report cash separately. A founding discount *lowers* revenue per org, so it raises the number of orgs M2 needs (§7.4). Pre-sales help M2 through certainty and cash, not through higher revenue per org.

### 7.4 Paying orgs needed for ₹20,000 net

Formula: **orgs = (₹20,000 + fixed monthly running costs) ÷ net contribution per org.**

- **ARPA:** ₹2,249 a month excluding GST (marketing estimate).
- **Net contribution:** about **₹2,100** per org. That is ARPA minus about 2% gateway fee, minus about ₹100 a month variable cost per org (AI, storage and email; a HYPOTHESIS for the CTO to replace).
- **Fixed running costs:** the CTO is estimating them. The table shows a range.

| Fixed running costs a month | Orgs at full price (₹2,100 each) | Orgs if half are founding seats at 30% off (≈ ₹1,770 blended) |
|---|---|---|
| ₹5,000 | **12** | 15 |
| ₹10,000 | **15** | 17 |
| ₹15,000 | **17** | 20 |
| ₹20,000 | **20** | 23 |

**Reading the table:** M2 needs roughly **12–20 paying orgs within 2 months of launch**. That is about a third to a half of the 40 orgs for ₹1L MRR. It is aggressive for no-call, organic acquisition from zero. Founding pre-sales before M1 are the most realistic way to start M1 with several orgs already paying. The marketing review owns the funnel behind these numbers.
