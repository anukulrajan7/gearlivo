# Gearlivo: Market evidence, positioning and no-call go-to-market

- **Author role:** Marketing and GTM expert, Wave 7 strategy review (CTO and PM reviews run in parallel)
- **Date:** 2026-10-29
- **Status:** Review input. Every price, rate, conversion and timeline below is a **hypothesis to test**, not a fact.
- **Read:** PRD §1, §2, §7, §8.1 and scope-and-guardrails §2 and §5 (headings and rules), the specs README, and the booking-storefront and payments research notes. I did not read the onboarding-and-import or booking-storefront specs in full; feature claims below come from the PRD and the brief.
- **Not read:** any employer material. Nothing here markets ticketing, task, chat or email features. Gearlivo is never positioned as a helpdesk.

> **GATE B1 (read once, applies to everything):** the employment/IP check (B1) must clear **before any public launch, public listing, public landing page, waitlist collection or selling**. Preparing copy, designs, tools and plans is fine. Publishing, collecting leads and charging money are not, until B1 clears.

## Sources (pages actually opened)

| # | Source | Used for | Reliability |
|---|---|---|---|
| S1 | Kivotex pricing page, kivotex.com/pricing | INR plans, limits, trial | High (vendor page) for what it states; GST inclusion not stated |
| S2 | Kivotex home page, kivotex.com | Claims, features, target industries | High (vendor claims, unverified) |
| S3 | Booqable pricing, booqable.com/pricing | Plans, trial, add-ons | High; currency not shown on fetch, INR not mentioned |
| S4 | Rentman pricing, rentman.io/pricing | Plans, trial, currencies | High; page itself shows a conflicting Inventory price (EUR 14 vs EUR 24) |
| S5 | IndiaMART category page "Laptop Rental", dir.indiamart.com/impcat/laptop-rental.html | Listing count, asking rates, cities | Medium (asking prices, not contracts; seller count not shown) |
| S6 | RentInvoice.in blog, rentbill.in/Blog/Best-Rental-Management-Software-in-India-... | An Indian rental-software vendor, trial terms | Low (vendor's own marketing; no prices) |
| S7 | Tribune India / PTI press release on laptop leasing (C-Prompt) | Customer segments | Low (PTI states it takes no editorial responsibility; claims are promotional) |
| S8 | IndiaRENTALZ blog, indiarentalz.com/blog/?p=1708 | Customer segments, operational pain | Low (vendor blog, no data) |
| S9 | Gearlivo PRD, scope-and-guardrails, research/booking-storefront.md | Internal context | Internal |

**Tried but not usable:** EZRentOut's own pricing page loaded without its price content, so I have **no first-party EZRentOut figure**. Search summaries of third-party listings disagreed with each other (one set around USD 59 / 399 / 499, another around USD 79 / 149 / 299 per month); I did not open them and do not rely on them. JustDial returned 403. A search for "SPURGE Rentals" found nothing, so I cannot confirm that it exists as public software. Capterra India lists other rental tools (names seen in search: Rentsoft, RentGo, Rentalman ERP); I did not open them.

---

## 1. The Indian laptop and IT rental market

### What the evidence shows

| Question | Finding | Confidence |
|---|---|---|
| Does the market exist? | Yes. IndiaMART's laptop-rental category lists 28 visible supplier listings on one page plus a "Show more" button, and a separate "1000+ products" banner (S5). The listings cover Delhi, Mumbai, Bengaluru, Chennai, Gurugram, Hyderabad, Pune, Jaipur, Noida, Ghaziabad, Kolkata. Several are "Pan India". | Medium. Proves many sellers exist; the exact seller count is not visible. |
| How fragmented? | Many small dealers and a few branded names (for example Innovatiview and Sumo Technologies appear in a "best sellers" carousel). No share data. Listings ask for "Contact supplier" or vary from INR 800 to 3,000 per month for a standard laptop. | Medium for "fragmented", low for any number. |
| Market size in India | **No reliable public figure.** S7 quotes a global "laptop leasing" figure of USD 151.1 billion (2024) with no named source; another search result cited USD 10.5 billion for global IT equipment rental. These two disagree by 14x and neither is India-specific. | None. |
| Proxy for serviceable market | **Labelled proxy, not a measurement:** if IndiaMART shows roughly 30 to a few hundred active laptop-rental sellers across the top 10 cities, the paying-reachable universe for a 100 to 1,000 unit specialist is probably in the low thousands of businesses nationwide, not tens of thousands. I would plan for a ceiling of about 1,000 to 3,000 target businesses. This is a guess from listing density and must be tested by the waitlist. | Low |

### Typical rental rates (IndiaMART asking prices, S5)

| Per laptop per month | Examples from the page |
|---|---|
| INR 800 to 1,000 | New Delhi, Noida, Jaipur sellers (1-month minimum on at least one) |
| INR 1,500 | Innovatiview (New Delhi); Micro World IT (carousel) |
| INR 3,000 | Chennai and Delhi sellers (likely higher spec) |
| INR 9,000 | An i9 laptop (specialist) |
| Daily rates | INR 300 to 14,000 per day (event-style) |

These are asking prices, mostly excluding GST, with unclear bulk terms. I use INR 1,000 (low), 1,500 (mid) and 2,000 (high, an assumption above the page's modal range) for the maths in §3.

### Who rents

| Customer type | Evidence | Confidence |
|---|---|---|
| Startups and SMEs avoiding capex | S7, S8 (both vendor marketing) | Medium (many sources repeat it, none is neutral) |
| Events and MICE, short bursts of dozens or hundreds of devices | S8 | Low to medium |
| Corporate training programmes | S8 | Low to medium |
| Educational institutions, co-working spaces | S7, S8 | Low |
| BPOs and exam centres | **Not found in any source I opened.** Keep as hypotheses for the survey. | None |

### Why it matters for the product

S8 names the operator's pain: deliveries across cities, data wiping on return, inventory staying current. This matches the PRD's wedge (handover evidence, swaps, return reconciliation). It is a vendor blog, so it is a signal, not proof.

---

## 2. Competitor pricing and positioning

Checked 2026-10-29 from the pages I opened. Different billing cadences and tax treatment; **not like-for-like bids**.

| Product | Price (public list) | Plan limits | Trial | INR? | Main claim |
|---|---|---|---|---|---|
| **Kivotex** (India) S1, S2 | Inventory INR 416/mo (INR 4,990/yr); CRM, Booking and Finance INR 1,666/mo (INR 19,990/yr); Public and SEO INR 2,916/mo (INR 34,990/yr); Finance add-on INR 499/mo | Unlimited products and serial units on all tiers; 3 or 5 users included; extra user INR 199 or 399/mo | 30 days, no card (Public and SEO is paid-only) | Yes. GST inclusion not stated | "Rental management software that just works"; setup "in about 10 minutes"; GST and HSN invoices; swaps; deposits; apps; lists "computer/laptop rental" among industries. QR and multi-language not mentioned on the page. |
| **Booqable** S3 | Start 35 monthly / 29 yearly; Grow 87 / 69; Scale 187 / 149; Custom from 349 (currency shown as plain numbers, likely USD or EUR; INR not mentioned) | Unlimited inventory and orders; extra users only from Grow (5) | 14 days, no card | No evidence of INR | Booking pages, no commission, add-ons for POS, barcode, website |
| **EZRentOut** | **No reliable first-party figure** (page did not load its prices) | Unknown | Third-party listings disagree (7 or 15 days) | Not verified | Reservation to return, inspections, work orders (PRD §2.4, not re-verified) |
| **Rentman** S4 | EUR 39 platform fee plus EUR 14 to 24 per paid "power user" (page conflicts with itself); add-ons EUR 9 to 12 per user | Unlimited free basic users | 30 days, no card | No (EUR or USD toggle) | Event and AV crews; equipment tracking add-on |
| **RentInvoice.in** S6 | "Contact for custom pricing" | Unknown | 30 days, no card | Likely | Indian data centres, QR and barcode, Hindi and English support (vendor claims) |
| **SPURGE Rentals** | No public page found | n/a | n/a | n/a | PRD cites it as an operator-run workflow; treat as a workflow signal only |

### What this tells us

1. **A direct, funded, Indian competitor exists and is cheap.** Kivotex undercuts the PRD hypotheses on entry (INR 416 to 499 versus INR 1,499) and offers **unlimited units** and a 30-day trial. Its comparable tier (CRM, Booking and Finance, INR 1,666/mo annual) is close to Gearlivo's Starter.
2. **PRD §2.4 is stale.** It says INR 499 inventory and INR 1,999 rental ERP monthly. The page now shows INR 416 and INR 1,666 as annual-equivalents with no monthly-cycle price visible; INR 499 is now the Finance add-on. Update §2.4.
3. **Gearlivo's 150-asset cap on Starter looks weak next to "unlimited units".** A 100 to 1,000 unit buyer will compare. See §3 recommendation.
4. **Kivotex does not mention QR, video evidence or Indian-language UI on the page I read.** That is the gap to test, not a guarantee; it may exist off-page.
5. Foreign tools (Booqable, Rentman, EZRentOut) are priced in USD or EUR with no evidence of INR or GST invoicing. They are a price anchor for "serious" tools, not the main rival.

---

## 3. Price validation for PRD §7.1

### Operator revenue maths (assumptions; INR per month)

Revenue = units x rate x utilisation.

| Fleet | Rate / utilisation | Monthly rental revenue | Starter INR 1,499 as % of revenue | Growth INR 3,999 as % of revenue |
|---|---|---|---|---|
| 150 units | 1,000 / 50% (low) | 75,000 | 2.0% | 5.3% |
| 150 units | 1,500 / 65% (mid) | 146,250 | 1.0% | 2.7% |
| 150 units | 2,000 / 80% (high) | 240,000 | 0.6% | 1.7% |
| 1,000 units | 1,000 / 50% (low) | 500,000 | n/a | 0.8% |
| 1,000 units | 1,500 / 65% (mid) | 975,000 | n/a | 0.4% |
| 1,000 units | 2,000 / 80% (high) | 1,600,000 | n/a | 0.25% |

Per unit: Starter is about INR 10 per asset per month at 150 units; Growth is about INR 4 per asset at 1,000 units. Against a INR 1,500 rate that is 0.7% and 0.3%.

**Reading:** the price is tiny relative to what the operator earns. The risk is not "too expensive for the operator"; it is "why pay anything when Excel is free and Kivotex is INR 416". A single prevented lost laptop (INR 25,000 to 60,000 cost, an assumption) pays for years of Starter. The value argument is the evidence trail, not the feature list.

### Recommendation (hypothesis to test)

| Item | Recommendation | Why |
|---|---|---|
| Starter | **INR 1,499/mo**, annual INR 14,990 (2 months free, about 17% off) | Within 1% of the revenue of a mid 150-unit operator. Close to Kivotex's CRM tier at INR 1,666. |
| Growth | Test **INR 3,999 vs INR 5,999** via the pricing fake door | At 1,000 units it is 0.4% of revenue; there is probably headroom. Keep INR 3,999 as the control. |
| Asset cap | Test **Starter 250 active assets** instead of 150, or count only units currently on rent | Kivotex says unlimited. A hard 150 cap blocks the exact buyer with 100 to 200 units and growth. Ask the CTO whether the cost model allows it. |
| Users | Keep 3 (Starter) and 10 (Growth); extra user INR 199/mo (matches Kivotex's lower add-on) | Familiar anchor. |
| Free tier | None. Time-limited trial only | A free tier brings the "Excel is free" buyer and support load on a solo founder. |
| Trial | **30 days, no card**, with automatic extension to 45 if the workspace has imported at least 50 assets and logged a first handover | Rentals run monthly; 14 days (Booqable) is too short to see a return cycle. 30 days matches Kivotex and Rentman. |
| Annual discount | 2 months free, shown on the pricing page, default toggle set to monthly | Cash upfront helps a bootstrapped founder; keep it simple. |
| Display | Always **INR**, shown as "INR 1,499 per month + 18% GST", with the GST-inclusive amount in small text. Tax invoices show GSTIN and HSN/SAC; confirm with a CA | Indian B2B buyers think in "plus GST". Show no USD. |
| AI voice | Keep metered and separate; do not put it on the public price page until costs are known | PRD §7.1 |

**Test, do not trust:** run the fake door in §6 before locking any number. Gateway fees, GST on gateway fees and support cost still need modelling (PRD §7.1 closing note).

---

## 4. Positioning and messaging

### Category name

**IT rental operations software** (short form: "rental ops"). Avoid "rental ERP" (it invites a feature comparison with Kivotex and EZRentOut) and avoid "helpdesk", "ticketing" or "CRM".

### Positioning statement

**For** independent IT-equipment rental businesses in India with 100 to 1,000 laptops and monitors, **who** lose time and money when they cannot prove which device is with whom and in what condition, **Gearlivo is** rental operations software that **records and verifies every handover, swap and return**. **Unlike** spreadsheets and general rental ERPs that record bookings and invoices, **Gearlivo** captures QR-scanned, video-backed evidence in the app your staff already carry, turns each exception into one approved action, and works offline in your language.

*(Hypothesis: "evidence" is the wedge. If the survey shows operators care more about billing or GST than proof, switch the lead pillar.)*

### Three messaging pillars, with proof tied to real features

| Pillar | Message | Proof points (features) |
|---|---|---|
| **1. Prove it** | "Every laptop, every handover, on record." | QR handover with video evidence; accessories and serial matched at dispatch; verified swaps with condition comparison; custody history per serial. |
| **2. Close it** | "A problem becomes a finished job, not an open thread." | Smart Actions as typed operations (replace, extend, return, repair) with approval; return reconciliation at month end; no unbounded task queue. |
| **3. Run it your way** | "Works in your language, even without signal." | Seven languages (English, Hindi, Telugu, Tamil, Kannada, Marathi, Bengali), including code-mixed text; offline-first mobile; customer and vendor links in their own language without an app install. |

Do **not** claim: "only product with QR" (PRD §2.1 says QR requests are not unique), tax filing, accounting replacement, GPS tracking, or AI that decides money or damage (PRD §1.3).

### Landing page headline and subhead

- **Headline:** *Know which laptop is where, and prove it.*
- **Subhead:** *Gearlivo is rental operations software for Indian IT rental businesses. Scan, record a short video, hand over. Swaps, returns and month-end checks stay correct, in your language, even offline.*
- **Primary button:** "Start 30-day free trial". **Secondary:** "Try the demo workspace" and "Free tools".

### Objection handling

| Objection | Reply (plain, short) | Proof to show |
|---|---|---|
| "Excel is free." | "Excel does not know that unit 17 left without a charger, or that the same laptop was promised twice. It is free until the first lost laptop." | Demo of a duplicate-booking block; a calculator (§9) showing the cost of idle and lost units; Excel import in minutes. |
| "We use Tally." | "Keep Tally for accounts. Gearlivo is the floor system: who holds which serial, in what condition. It does not file GST or replace books." | Honest scope statement (PRD non-goal). Say "export for your accountant" only once the export outline (O1) is built. Do not promise a Tally integration. |
| "My staff won't record video." | "It is a 20-second clip at handover, done in the same scan step, and it saves your staff from being blamed for damage they did not cause." | Offline capture demo; staff-protection angle; ask product whether evidence level can be configured (see Requests R9). |
| "Kivotex is cheaper." | "Cheaper inventory and billing is a different job. We are about proof and fewer disputes." | Side-by-side of evidence and swap flows; avoid price wars. |
| "I don't trust new software with my data." | "Export anytime; data stays in India (confirm with CTO before claiming)." | Export feature; hosting statement only if true. |

---

## 5. No-call GTM plan

PRD §7.2 decision respected: no sales calls, self-serve only, no paid ads until activation is proven.

### 5.1 SEO keyword themes (no volume claims; verify each in a keyword tool before writing)

| Theme | Example intent | Landing asset |
|---|---|---|
| Laptop rental software | "laptop rental software India", "rental management software" | Product page (English first, Hindi second) |
| QR handover | "QR code laptop tracking", "asset QR label generator" | Free tool (§9, T1) |
| Inventory tracking | "laptop inventory sheet", "IT asset register format" | Free sheet (T4) |
| Return reconciliation | "rental return checklist", "month-end rental reconciliation" | Guide + sheet (T6) |
| Agreement formats | "laptop rental agreement format India" | Template (T5) |
| Pricing and ROI | "laptop rental rates India", "laptop rental business profit" | Calculators (T2, T3) |
| Comparison | "Kivotex alternative", "Booqable alternative India" | Honest comparison pages, later |
| Local pages | "laptop rental software Bengaluru / Hyderabad" | Only if demand shows in the data |

### 5.2 Marketplace and listing presence

- **IndiaMART:** the operators are sellers there (S5). Use it as a **research and outreach pool, not an ad channel**: study listings to understand rates and the buyer's world. Do not cold-message through the platform in ways its terms forbid; check terms first. A Gearlivo supplier listing for software is a low-priority test after B1.
- **Google Business Profile:** create one for the company after B1 (a "software company" listing) to capture branded search.
- **Review sites:** list on Capterra India, G2, GetApp and SaaS directories after launch; ask early users for reviews.

### 5.3 WhatsApp and LinkedIn community channels

- **LinkedIn:** the founder posts 2 times a week (a 20-second handover clip, a rental-loss story, a calculator result). Join laptop-rental, IT-asset and startup-ops groups; add value before linking.
- **WhatsApp:** operators live there. Create a public "IT Rental Operators India" community only if the founder can moderate it; it must not become a support inbox. Share free tools there; seed with 10 people from the waitlist. This is marketing, not a product chat feature.
- **Rule:** read each group's rules before posting. No spam.

### 5.4 Content and lead magnets (PRD §7.2)

1. 90-second videos: scan to handover, swap, return reconciliation.
2. Public interactive walkthrough with fictional data (demo workspace).
3. Five guides: handover checklist, how to price a laptop rental, preventing disputes, month-end reconciliation, moving from Excel.
4. Free tools in §9.

### 5.5 Referral loop

"Give one month, get one month": the referrer and the referred org each get a free month on paid conversion. Add "Powered by Gearlivo" with a link on the customer secure-link pages (small, removable on Growth). Needs product support (R5).

### 5.6 Partnerships

| Partner | Offer | Why |
|---|---|---|
| Laptop refurbishers and resellers | Co-branded "starter fleet" guide; a referral fee or free month per referred operator | They sell to new rental businesses |
| IT distributors / dealers | Same | Reach businesses at the moment they buy fleets |
| Accountants and CAs serving rental businesses | Referral plus "export for your CA" content | Trusted advisers |
| Device-wiping/ITAD firms | Cross-linked content | Shared audience |

All partnership outreach is async (email, message) and starts after B1.

### 5.7 Ninety-day launch plan (sized for 6 to 8 hours a week)

| Week | Focus | Output |
|---|---|---|
| 1 | Resolve B1 path; keyword check; collect 30 competitor screenshots | B1 status; keyword sheet |
| 2 | Landing page copy (English), brand basics, privacy notice and consent wording | Page copy v1 |
| 3 | Build landing page and waitlist form (qualifying questions) | Staged site (unpublished) |
| 4 | Build free tool T1 (QR labels) and T4 (inventory sheet + CSV checker) | Two tools ready |
| 5 | **Gate: B1 cleared?** If yes, publish page and tools. Start LinkedIn posts | Public smoke test live |
| 6 | Post in 5 communities; DM 20 operators found via public listings (once, honest, easy opt-out) | First 100 visitors |
| 7 | Record 3 videos from the demo workspace; add T2 calculator | Videos, calculator |
| 8 | Pricing fake door live; survey link in waitlist confirmation | Price data |
| 9 | Review numbers against §6 thresholds; fix copy | Go/no-go draft |
| 10 | Hindi landing page; T3 quote calculator; first comparison page | Hindi page |
| 11 | Partnerships: 10 refurbishers/CAs approached | Partner list |
| 12 | Open invite-only trials to qualified waitlist (if the product slice exists) | First trials |
| 13 | Review: activation, first rental logged, trial feedback; decide next quarter | Quarterly review |

If the product slice is not ready by week 12, keep the waitlist warm and do not extend ad-hoc features.

### 5.8 Funnel with target conversion rates (all assumptions)

| Stage | Conservative | Base | Optimistic |
|---|---|---|---|
| Qualified visitor to signup or waitlist | 2% | 3% | 4% |
| Signup to activated (import plus first handover) | 25% | 35% | 45% |
| Activated to paid | 25% | 30% | 35% |
| Signup to paid (product of the two above, rounded) | 6% | 10% | 15% |

Qualified visitor means a person at an Indian rental business, not students or foreign traffic.

---

## 6. Async validation without calls

### 6.1 Landing-page smoke test

One page, one promise, one form. Drive 300 or more unique, relevant visitors (communities, LinkedIn, listings research outreach). Measure signups and the answers to the qualifying questions.

### 6.2 Waitlist qualifying questions (all optional except email or WhatsApp number)

1. How many laptops or devices do you rent out? (under 50 / 50 to 99 / 100 to 299 / 300 to 1,000 / more)
2. What do you use today? (Excel, paper, Tally, other software, nothing)
3. City?
4. Biggest problem this year? (lost/unreturned devices, disputes about damage, overdue payments, double booking, swaps, other)
5. Preferred language?
6. Consent checkbox, unticked: "Contact me about Gearlivo" with a link to the notice (DPDP: notice before consent, purpose stated, withdrawal path; record notice version).

### 6.3 Pricing-page fake door

Show Starter and Growth with a "Start paid trial" button that leads to "Not open yet, join the list" and asks "Which price would you pay?" (A/B: Growth 3,999 vs 5,999; Starter cap 150 vs 250). Tell the visitor honestly it is not open yet.

### 6.4 Survey (max 10 questions, 4 minutes)

1. How many devices do you rent out right now? 2. What kinds of customers (startup, events, training, BPO, exam centre, other)? 3. How do you track who holds which device? 4. In the last 6 months, how many devices were lost, delayed or disputed? 5. How much time per week goes to reconciling returns? 6. Who does handover, owner or staff? 7. Would staff record a short video at handover? (yes/no/only for high-value) 8. What is the most you would pay per month for a tool that fixed this? (ranges) 9. What software have you tried and left? Why? 10. Which language do your staff prefer?

### 6.5 Go / no-go thresholds (assumptions; adjust after the first 100 visitors)

| Test | Go | Pivot | Stop |
|---|---|---|---|
| Landing page (300+ qualified visitors) | at least 4% join waitlist | 2 to 4%: rewrite headline and pillars | below 2% after two copy rounds |
| Qualification | at least 40% of the waitlist has 100+ devices | 20 to 40%: reconsider the ICP size band | below 20% |
| Waitlist volume | at least 40 qualified in 8 weeks | 15 to 40 | below 15 |
| Fake-door price click | at least 10% of pricing viewers click "Start paid trial" | 5 to 10% | below 5% |
| Survey (n at least 30) | at least 50% report a loss or dispute in 6 months; at least 50% say staff would record video, or accept "high-value only" | mixed: make evidence tiered | under 30% on both |
| Early paid trials (12 weeks later) | at least 3 of 10 invited trials import assets and log a handover | 1 to 2 | 0 of 10 |

---

## 7. What marketing needs from the product

See the "Requests to product" table at the end. In short: a public site and signup, a demo workspace, trials with in-app upgrade, referral, anonymous funnel telemetry, testimonial capture, and multilingual landing pages.

---

## 8. Path to INR 1 lakh MRR (after launch)

All numbers are assumptions. "MRR" here means subscription revenue per month.

### 8.1 Before or after GST and gateway fees?

| Definition of "INR 1 lakh" | What it means | Revenue to bill (ex-GST) |
|---|---|---|
| **(a) INR 1,00,000 ex-GST, before gateway fees** (recommended target definition) | The usual SaaS MRR number | INR 1,00,000 |
| (b) INR 1,00,000 collected including 18% GST | Customer pays 1,00,000 in total | INR 84,746 (1,00,000 / 1.18); GST of 15,254 goes to the government |
| (c) INR 1,00,000 net in hand after gateway fees | Founder keeps 1,00,000 | about INR 1,02,400 ex-GST if the fee is 2% plus 18% GST on the fee (about 2.36%, an assumption; check the provider's current rates) |

GST is a liability, not income, so (a) is the honest MRR. Track (c) separately as "net MRR". Whether GST registration is required, and when, is for a CA to confirm.

### 8.2 Paying organisations needed (ex-GST, definition a)

| Plan mix (Starter / Growth) | Average revenue per org (ARPA) | Orgs for INR 1L (a) | Orgs for (b) | Orgs for (c) |
|---|---|---|---|---|
| 100 / 0 | INR 1,499 | 67 | 57 | 69 |
| 90 / 10 | INR 1,749 | 58 | 49 | 59 |
| **70 / 30 (planning mix)** | **INR 2,249** | **45** | **38** | **46** |
| 50 / 50 | INR 2,749 | 37 | 31 | 38 |

If 30% of customers pay annually at a 17% discount, ARPA drops about 5%, adding 2 to 3 orgs. If Growth tests at INR 5,999, the 70/30 mix needs about 36 orgs.

### 8.3 Funnel needed at 45 paying orgs (base funnel: 3% visitor to signup, 10% signup to paid)

| Item | Per month, at the point of crossing INR 1L |
|---|---|
| New paid orgs needed | about 6 (45 x 4% churn replaced, plus growth to get there) |
| Trials or signups | about 58 |
| Qualified visitors | about 1,950 |
| Steady-state check | To merely hold 45 orgs at 4% churn, you need about 2 new paid orgs a month: 20 signups, about 650 visitors |

**Reality check:** 1,950 qualified visitors a month from India's rental-operator niche is a lot if the target universe is 1,000 to 3,000 businesses (§1 proxy). That is why referral, partners and the free tools are part of the plan, and why conversion matters more than traffic.

### 8.4 Months to INR 1 lakh MRR (simple model; month 1 = public launch after B1)

Assumptions per case: visitors per month = start + monthly growth; churn is monthly logo churn; 70/30 mix at INR 2,249.

| Case | Visitors start, growth/mo | Visitor to signup | Signup to paid | Monthly churn | MRR at month 6 | Month 12 | Month 18 | Month 24 | Reaches INR 1L |
|---|---|---|---|---|---|---|---|---|---|
| Conservative | 100, +40 | 2% | 6% | 6% | 3,400 | 9,200 | 16,500 | 24,900 | **Beyond 24 months** (not within the model's useful horizon; treat as not working) |
| **Base** | 150, +100 | 3% | 10% | 4% | 18,800 | 55,400 | 1,06,100 | 1,67,800 | **about month 18** |
| Optimistic | 300, +200 | 4% | 15% | 2.5% | 77,200 | 2,34,800 | n/a | n/a | **about month 8**; the model passes the plausible market ceiling after this, so ignore later months |

Notes: the model ignores the 30-day trial lag (add about 1 month), referral and partner effects, and the market ceiling. A part-time founder also spends time on support: at about 45 orgs, plan on 5 to 8 hours a week of support alone, which competes with building. The real timeline is likely 12 to 24 months after public launch, and only if activation works.

### 8.5 What must be true

1. At least 1,000 reachable target businesses exist in India (the §1 proxy holds).
2. At least 30% of signups complete an import and a first handover (the onboarding spec makes this achievable without calls).
3. Operators accept video evidence, at least in tiered form.
4. Willingness to pay at or above INR 1,499 against Kivotex's INR 416 to 1,666.
5. Monthly logo churn stays at or below 5%.
6. Support load stays under about 6 hours a week at 45 orgs (self-serve import, in-app guidance).
7. The free tools and SEO bring at least 40% of signups without paid ads.

### 8.6 Earliest signals that it will not work

| By | Signal | What it suggests |
|---|---|---|
| Week 8 | Smoke test below 2% or qualified share below 20% | Message or ICP wrong |
| Week 12 | Fake door below 5%, survey says staff will not record video | Evidence wedge fails (PRD §7.3, item 4) |
| Month 3 after launch | Fewer than 20 trials; or under 25% of trials import assets | Onboarding too costly (item 3) |
| Month 6 | Fewer than 5 paying orgs, or churn above 8% a month | Product-market fit missing |
| Month 9 | MRR under INR 15,000 | Base case unreachable; reassess |
| Any time | Buyers say "Kivotex does this for a quarter of the price" | Item 5 |

---

## 9. Free GTM tools (no login, for the landing page)

Principles for every tool: runs in the browser with **no account**; no data leaves the device unless the user opts in; downloads work without an email; email or phone is **optional**, with an unticked consent box, a stated purpose, a link to the notice and a withdrawal path (DPDP); the consent and notice version are recorded. Each tool ends with one clear button to a Gearlivo trial. None of these tools involves ticketing, chat or email features. Show "Made by Gearlivo" on every output.

### Ranked list (best attract-power for effort first)

| Rank | Tool | Attract power | Effort | Verdict |
|---|---|---|---|---|
| 1 | **T1 Asset QR label generator** | High (clear need, shareable) | S to M | Build first |
| 2 | **T4 Inventory sheet plus CSV checker** | High (every operator has a sheet) | S | Build first |
| 3 | **T2 Fleet utilisation and ROI calculator** | Medium to high | S | Build second |
| 4 | **T3 Rental quote and price calculator** | Medium to high | S | Build second |
| 5 | **T5 Rental agreement and handover checklist template** | Medium (steady search intent) | S (content), needs legal review | Build third |
| 6 | **T6 Month-end return reconciliation sheet** | Medium to low | S | Build third |

### T1. Asset QR label generator

| Field | Definition |
|---|---|
| Job | Turn a list of serial numbers into a printable sheet of QR labels. |
| Inputs | Paste or upload serials (CSV), prefix, optional business name; choose label sheet (A4 24-up, 65-up, or 50x25 mm roll). |
| Output | PDF of labels, each with a QR, the asset code and a human-readable serial. Runs fully in the browser. |
| SEO theme | "laptop asset tag QR code", "asset label generator free", "QR code laptop tracking". |
| Lead capture | Optional: "Save my list and pre-load it in a Gearlivo workspace" (email or phone, consent box unticked). |
| Hand-off | Button "Import these serials into Gearlivo" creates a demo or trial workspace with the same codes. The QR must resolve in Gearlivo, so product must define a stable public asset-code format (R6). |
| Effort | S to M. M if the QR must encode a Gearlivo-resolvable code. |

### T4. Free inventory sheet plus CSV checker

| Field | Definition |
|---|---|
| Job | Give operators a well-structured Excel/Google Sheet and check their file for errors before import. |
| Inputs | Download the template (columns: serial, make, model, spec, purchase date, cost, condition, location, accessories); or upload a CSV to check. |
| Output | Template file; an on-page report of duplicates, missing serials, bad dates (client-side, nothing uploaded). |
| SEO theme | "laptop inventory sheet Excel", "IT asset register format", "laptop stock register". |
| Lead capture | Optional email to receive the template link again; no gate on the download. |
| Hand-off | "Looks clean. Import it into Gearlivo now" opens the trial with the file pre-loaded (same columns as the import spec). |
| Effort | S (template and checker). Must match the onboarding-and-import columns exactly (R7). |

### T2. Fleet utilisation and ROI calculator

| Field | Definition |
|---|---|
| Job | Show what idle units, late returns and lost devices cost per month. |
| Inputs | Units, average monthly rate, current utilisation %, purchase cost per unit, lost or damaged per year. |
| Output | Monthly revenue, revenue lost per 10 points of idle, payback months, annual loss from missing devices, comparison to the Starter price. |
| SEO theme | "laptop rental business profit", "laptop rental ROI calculator", "rental utilisation rate". |
| Lead capture | Optional: "Email me this result" (consent). The number is shown first. |
| Hand-off | "See your idle units automatically": import and trial. |
| Effort | S. |

### T3. Rental quote and price calculator

| Field | Definition |
|---|---|
| Job | Produce a clean quote for a corporate customer: units, months, rate, deposit, delivery, 18% GST. |
| Inputs | Business name, customer name, units, rate, term, discount, deposit, delivery fee. |
| Output | Quote PDF (English, Hindi), with a "check availability" line and terms placeholder. |
| SEO theme | "laptop rental quotation format", "laptop rental price calculator India", "laptop rental rates". |
| Lead capture | Optional: save business profile for next time (consent). |
| Hand-off | "Turn this quote into a booking with proof of handover": trial. |
| Effort | S. GST wording to be reviewed by a CA. |

### T5. Rental agreement and handover checklist template

| Field | Definition |
|---|---|
| Job | A fill-in agreement and a condition checklist at handover. |
| Inputs | Parties, devices, term, rate, deposit, late fee, damage clause. |
| Output | Editable DOCX/PDF, English and Hindi. Clearly marked "template, not legal advice; get a lawyer to review". |
| SEO theme | "laptop rental agreement format India", "equipment rental agreement". |
| Lead capture | Optional: updates on template changes (consent). |
| Hand-off | "Capture this checklist as a scan-and-video handover in Gearlivo": trial. |
| Effort | S for content; the legal review is the real cost. Keep claims modest. |

### T6. Month-end return reconciliation sheet

| Field | Definition |
|---|---|
| Job | Match what was sent, returned, billed and outstanding per customer. |
| Inputs | Downloadable sheet with formulas; sample data included. |
| Output | A sheet flagging devices not returned and mismatched billing days. |
| SEO theme | "rental return reconciliation", "month-end rental checklist". |
| Lead capture | Optional, same pattern. |
| Hand-off | "Reconcile automatically": trial. |
| Effort | S. |

**Designer notes:** one shared page template for all tools (input left, live result right, hand-off panel below); no sign-in wall; mobile first (many operators use phones); Hindi toggle on T3 and T5 first. Lead capture appears after the result, never before it.

---

## Risks and kill criteria (tied to PRD §7.3)

| PRD §7.3 assumption | Marketing signal that says "it is true" | Stop or pivot rule |
|---|---|---|
| 1. Small operators only want cheap inventory and billing, not workflow | Fake-door click-through under 5%; survey answers say "price is the only criterion"; trials ask for GST billing first | After two rounds of messaging, if under 5%, drop the premium plan and consider a thin inventory/evidence product, or stop |
| 2. Demand is enterprise-led, so no-call fails | Waitlist is mostly firms with 1,000+ devices and unreachable procurement; fewer than 15 qualified signups in 8 weeks | If, after 12 weeks, no organic signups from the SMB band, stop the self-serve plan or re-scope to sales-led |
| 3. Onboarding existing serials and balances is too costly | Under 25% of trials finish an import; more than 3 support requests per trial | Fix the import path for one more cycle; if still under 25%, pause paid acquisition |
| 4. Operators refuse to capture proof | Under 30% say staff will record video, and tiered evidence still fails | The wedge is wrong; either redefine on photo plus QR or stop |
| 5. Competitors already deliver equally simple mobile actions | Prospects say Kivotex "already does swaps and QR" at a lower price, repeatedly | Re-test with a head-to-head demo; if losing on price at INR 1,499, pivot to a niche (for example event rental) or stop |

Global stops: no B1 clearance by the end of the 90 days (no launch); zero paying orgs after 6 months of public availability; MRR below INR 15,000 at month 9. A sensible fallback is to keep it as a portfolio project.

---

## Requests to product

| ID | Request | Why marketing needs it | Priority | For |
|---|---|---|---|---|
| R1 | Public marketing site and pricing page (fixed template, English plus Hindi first), served separately from the app | Everything in §5 and §6 | P0 | CTO |
| R2 | Self-serve signup with business questions (fleet size band, current tool, city, language) | Qualifies leads; ICP data (PRD §2.2) | P0 | PM |
| R3 | Demo workspace with fictional data, read-only public walkthrough, plus a one-click sample workspace in the trial | Proof without calls (PRD §7.2) | P0 | PM/CTO |
| R4 | 30-day trial, no card, auto-extend rule, in-app upgrade with INR plus GST display and annual toggle | Pricing tests (§3) | P0 | PM |
| R5 | Referral: code per org, reward on paid conversion, removable "Powered by Gearlivo" on secure-link pages | Referral loop (§5.5) | P1 | PM |
| R6 | Stable public asset-code format so pre-printed QR labels from the free tool resolve in a workspace | T1 | P0 for the tool | CTO |
| R7 | Publish the import CSV schema; support a "validate only" mode | T4 | P0 | CTO |
| R8 | Anonymous funnel and product telemetry: visit, tool use, signup, import started/finished, first asset, first handover with video, first swap, first return, day 7/30 activity, plan viewed, upgrade clicked, cancel reason. No personal data in events | Funnel and kill criteria (§5.8, §8) | P0 | CTO |
| R9 | Configurable evidence policy (video required / photo required / high-value only), so the objection "staff won't record" can be answered | Objection handling and PRD §7.3 item 4 | P1 | PM |
| R10 | Testimonial and case-study capture: in-app prompt after the 5th handover or the first month-end reconciliation, with consent | Social proof | P1 | PM |
| R11 | Multilingual landing pages for the seven languages, human-reviewed, launched in order of waitlist demand | Scope §5; reach beyond Hindi | P1 | PM |
| R12 | Consent and notice-version records for the waitlist and tools (reuse the booking-storefront approach) | DPDP | P0 | CTO |
| R13 | Decide Starter asset cap (150 vs 250 vs count-on-rent) and cost per asset including video storage | Pricing vs Kivotex "unlimited" | P0 | CTO/PM |
| R14 | Update PRD §2.4 Kivotex prices; confirm hosting-location and export wording before they are used in marketing | Accuracy | P1 | PM |
| R15 | Status of B1 and the date it will clear | Launch gate | P0 | Founder |

---

## 10. INR 20k net in 60 days (first milestone)

**Target:** launch mid-January 2027 (re-planned 2026-12-03, founder); INR 20,000 per month **net** (after running costs and gateway fees) about 2 months after launch (to re-date; was about 2027-02-28). All numbers are assumptions. **Every selling step here is B1-gated**; preparation is not.

### 10.1 Running cost: which number?

The brief said assume INR 4-6k. `cto-review.md` has since landed and puts fixed infra (2 Mumbai VPS, Sentry, transactional email) at **about INR 8-15k per month**, plus small per-tenant costs (AI checks INR 400-1,000 per tenant at the default quota). I use three cases: INR 5k (brief), INR 10k (CTO mid), INR 15k (CTO high). Net = revenue x 0.9764 (gateway about 2.36% incl. GST on the fee) minus costs.

### 10.2 Paying orgs needed (ex-GST revenue, at ARPA INR 2,249 for a 70/30 mix)

| Running cost | Revenue needed | Orgs at INR 2,249 | At a founding price (20% off, ARPA about 1,800) | Starter-only (INR 1,499) |
|---|---|---|---|---|
| INR 5k | 25,600 | 12 | 15 | 18 |
| INR 10k | 30,700 | 14 | 18 | 21 |
| INR 15k | 35,800 | 16 | 20 | 24 |

**Planning number: 14 paying orgs at full price (18 at a founding discount).** Annual prepay helps cash but not MRR; count cash and MRR separately.

### 10.3 Trials and conversations needed

Assisted funnel (founder hand-holds onboarding; assumptions): outreach to reply 8%, reply to trial 40%, trial to paid 30% (the 30-day trial means a trial started after about week 4 post-launch cannot pay by 2027-02-28).

| Stage | For 14 paid | For 18 paid |
|---|---|---|
| Qualified trials (activated) | about 47 | about 60 |
| Replies / conversations | about 117 | about 150 |
| Outreach contacts | about 1,450 | about 1,850 |

**Problem:** the proxy universe is 1,000-3,000 target businesses (§1, low confidence). Reaching 1,450-1,850 contacts means touching a large share of the whole market in 8 weeks. The pre-sale and referral paths below must supply about half of the paid orgs, or the numbers do not close.

### 10.4 Sixteen-week plan (6-8 hours a week; week 1 starts 2026-11-02)

| Week | Dates (approx.) | Focus | Output / number |
|---|---|---|---|
| P1 | 11-02 | B1 route confirmed; ICP list rules; keyword check | B1 date; list spec |
| P2 | 11-09 | Landing copy (EN), waitlist questions, consent notice | Copy v1 |
| P3 | 11-16 | Build outreach list from public sources (IndiaMART, Google Maps, LinkedIn): name, city, fleet hint | 300 contacts |
| P4 | 11-23 | Free tools T1 and T4 built; demo workspace script | 2 tools staged |
| P5 | 11-30 | Videos (3) from the demo; list to 700 | 700 contacts |
| P6 | 12-07 | **B1 gate.** If clear: publish page, tools, waitlist. Start LinkedIn posts | Public smoke test |
| P7 | 12-14 | Founding-offer page; first outreach wave (200); T2 calculator | 200 sent, about 16 replies |
| P8 | 12-21 | Wave 2 (200); founding offers to waitlist; onboarding checklist and import help doc | 15 founding commitments (target) |
| L1 | 12-28 | **Launch (2026-12-29)** (superseded 2026-12-03: mid-January 2027; P7 to L1 dates to re-date); first 10 trials started | 10 trials |
| L2 | 01-04 | Onboard founders by async help; outreach wave 3 (250) | 25 trials total |
| L3 | 01-11 | Fix top onboarding blockers; ask for first reviews/testimonials | 35 trials |
| L4 | 01-18 | Wave 4 (250); referral prompt live; partner asks (refurbishers, CAs) | 45 trials |
| L5 | 01-25 | First paid conversions arrive (trials from L1); chase stalled imports | 6 paid |
| L6 | 02-01 | Wave 5; case study from the best account | 9 paid |
| L7 | 02-08 | Last trial starts that can still convert by 02-28 | 12 paid |
| L8 | 02-15 to 02-28 | Convert, collect, review. Count MRR, net, churn | 14 paid (target) |

Cut order if short of time: videos, then Hindi page, then T3-T6, then comparison pages. Never cut onboarding support.

### 10.5 Founding-customer pre-sale options

All need: B1 clear, a visible demo, a written scope ("what is built and what is not"), a refund promise, and a GST invoice. Selling something that does not exist yet damages trust in a small market; sell only what the demo shows.

| Option | Offer | Pros | Cons |
|---|---|---|---|
| A. Founding price lock | 25% off Starter/Growth for 12 months, price locked 24 months, after the 30-day trial | Low friction; keeps ARPA near INR 1,800 | No cash upfront |
| B. Annual founding prepay | Starter INR 9,990 per year, Growth INR 26,990 per year (about 45% off monthly x12), refundable within 60 days of launch | Cash upfront: 5 Starter prepays fund 4+ months of costs | Needs trust; refund handling |
| C. Refundable reserve | INR 999 reserve against the first invoice, fully refundable | Tests real intent cheaply | Small money; payment handling pre-launch |
| D. Pilot partner | 60 days free in exchange for a testimonial, a case study and weekly async feedback; then paid | Best learning and proof | No revenue in the window; use for 3 accounts at most |
| Avoid | Lifetime deals | Damages MRR and support math | n/a |

Suggested mix: 3 pilot partners (D), 10-15 founding customers on B or A.

### 10.6 Where direct email outreach fits

The outreach playbook is separate; this section sets the role and numbers only. Outreach is a **marketing activity done from the founder's mailbox or WhatsApp**, not a Gearlivo product feature (the product has no email inbox). Role: warm, short, individual messages to publicly listed IT rental businesses, offering the free tools and a demo link first, with an easy opt-out. Volume: about 200-250 per week over 7 weeks; target 8% reply. Rules: honest sender identity, no scraped personal data beyond business contact details, check IndiaMART and email-marketing terms, respect opt-outs and DPDP. It is the main source of the "conversations" line in 10.3.

### 10.7 Honest probability call

**Reaching INR 20k net by about 2027-02-28: LOW (my estimate about 5-10%).**

| Reason | Effect |
|---|---|
| The repo is docs-only: specs are Draft and no code exists. A part-time founder shipping a usable first slice in 2 months is the largest risk, before any marketing | Launch date slips; there is nothing to trial |
| B1 not yet cleared | All selling is blocked until it is |
| Needs 14-18 paying orgs in about 8 weeks; the 30-day trial pushes real conversions into the last 4 weeks | Timing |
| Outreach load of 1,450-1,850 contacts is a large share of a small market (proxy 1,000-3,000) | Funnel does not close |
| A cheap Indian competitor with unlimited units and a 30-day trial (Kivotex) | Price pressure; low willingness to switch |
| CTO fixed cost INR 8-15k, not 4-6k, raises the bar to 14-24 orgs | Higher target |
| New, unreviewed product from an unknown founder in a trust-driven B2B niche | Slow first sales |

**More realistic outcomes:** 4-8 paying orgs by 2027-02-28, which is about INR 9-18k revenue and roughly INR 0-8k net after the CTO's fixed costs. **Medium** probability is reachable only if the work starts as a pilot-led launch: at least 6 founding prepays signed by launch, a working import and handover slice, and 15 or more qualified trials in the first 3 weeks.

**Suggested honest framing for the founder:** treat "INR 20k net by 2027-02-28" as a stretch goal. The firm milestones should be: (1) B1 cleared; (2) 15 qualified waitlist or founding commitments by launch; (3) 5 paying orgs by 2027-02-28; (4) INR 20k net by month 4-6. If milestone 2 fails (under 8 commitments at launch), re-plan, not push harder.
