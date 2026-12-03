# Gearlivo: business model and what we can sell operators

- **Author role:** Business-model strategist, Wave 7 strategy review · **Date:** 2026-10-29
- **Status:** Review input for the founder. **Every price, cost, count and rate is a HYPOTHESIS.** Prices exclude 18% GST.
- **Read:** market-and-gtm, launch-scope, prd-addendum-proposal, cto-review §2.2/§8, PRD §1/§2.4/§4.10/§4.12/§7, scope-and-guardrails, PLAN §5, outlines BKS/PTI/CCA. No employer material read.

> **GATE B1 (stated once, applies to every line).** The employment/IP check must pass **before any selling**: no pre-sale, payment link, label-kit order, partner deal or public price. Planning and pricing are fine; charging money is not.

## Sources (pages I opened)

| # | Page | Used for |
|---|---|---|
| W1 | IndiaCorpLaw, "Decoding RBI's overhaul of the Payment Aggregator Directions" (2025-10-09) | Non-bank PAs need RBI authorisation (₹15 cr net worth at application); "a PA shall aggregate funds only for the merchant with whom it has a contractual relationship"; gateways sit outside licensing. **Secondary source; RBI text not opened** |
| W2 | Razorpay docs, Partners → Referral bonus | ₹1,500–3,000 per activated RazorpayX current account (after 5 payouts). **No gateway referral rate shown** |
| W3 | IRDAI policyholder portal, "Other regulated entities" | Referral Providers, Web Aggregators, Corporate Agents, Insurance Marketing Firms are regulated categories |
| W4 | Meta, WhatsApp Business Platform pricing | Per-message pricing since 2025-07-01; India accounts must move to INR billing by 2026-12-31; INR rate card not opened |
| W5 | IndiaMART, "Tamper proof labels" (Delhi) | Plain VOID/tamper labels listed at about ₹0.25–2 per piece; variable QR printing not priced |

**Unverified (not opened):** the RBI Direction text; gateway referral rates (a search summary said "0.1% of volume, up to ₹500"; not relied on); IRDAI referral rules; RBI digital-lending rules; TRAI DLT; Play/Apple template-app policies; GST on inter-state sale of goods; Resend multi-domain limits. R2 pricing, the Play testing gate and running costs come from cto-review §2.1, §8.4.

---

## 1. Revenue stream catalogue

**Verdict:** **v1** = at launch (mid-January 2027 (re-planned 2026-12-03, founder)) · **v1.x** = within about 6 months, on its trigger · **later** = after G2 (10+ paying orgs) or spec promotion · **no**. **Effort:** S days · M 1–3 weeks part-time · L more. BIZ- IDs are in §4.

### 1.1 Subscription tiers

| Stream | What they buy | Price | Margin / cost | Effort, owner | First ₹ | Risk | Verdict |
|---|---|---|---|---|---|---|---|
| Starter | Core ops, 150 assets (test 250), 3 users | ₹1,499/mo; ₹14,990/yr | ~90% gross at 30+ tenants; below that fixed infra and support dominate (CTO §2.2) | S, BIZ-11 rows | Launch | Kivotex ₹416–1,666, unlimited units | **v1** |
| Growth | 1,000 assets, 10 users, vendor links, more AI | ₹3,999/mo (test ₹5,999) | Video storage ~₹950/mo per tenant by year 3; use Infrequent Access | S, BIZ-11 | Launch | Sells on limits at launch | **v1** |
| Founding seats | 25% off 12 months, price lock 24, 15–20 seats; annual prepay optional | Blended ARPA ~₹1,800 | Lower ARPA, early cash | S, BIZ-26 | Pre-sale after B1 | Refunds if M1 slips | **v1** |
| Advanced | 2,500 assets, 25 users, L2, priority support, branches/client view when promoted | ₹7,999/mo | High; support hours, storage | S (plan data); features mostly unbuilt | v1.x | Selling unbuilt features | **v1.x**: when 2 orgs pass 1,000 assets or 3 ask for L2 |
| Enterprise / custom | Sales-led contracts, SSO, SLAs | — | Calls, procurement | — | — | Breaks PRD §7.2 no-call | **no** (2027) |
| Per-asset pricing | ₹ per active unit | — | Unpredictable bills | — | — | Confuses "plus GST" buyers | **no** (revisit if the 150 cap tests badly) |

### 1.2 White-label, by level

| Level | What they buy | Price | Cost drivers | Effort, owner | Verdict |
|---|---|---|---|---|---|
| **L1 branding** | Logo + one accent colour on customer link pages, notices, PDFs | **Included in all paid plans** (table stakes, not an upsell) | Contrast check (WCAG AA) on the accent; staff app keeps Gearlivo theme | M. BIZ-30, design-system; LNK/NTF/PDF renderers contribute. Fits H-16 (COM-06 = branding fields) and NTF-OQ-09 | **v1** logo on PDFs; **v1.x** link pages + notices |
| **L2a: remove "Powered by"** | No badge on **customer** link pages | ₹999/mo add-on on Growth; in Advanced | A flag | S. BIZ-31, secure-links | **v1.x** |
| **L2b: custom link domain** | `track.operator.in` | In L2 add-on | Per-domain TLS, DNS support, hosting ADR | M. BIZ-32 | **later** (10+ orgs ask) |
| **L2c: QR on operator domain** | Labels encode their domain | — | Labels die if they churn or the domain lapses | — | **no**: QR always uses Gearlivo's neutral domain (H-12) |
| **L2d: custom sender domain** | Notices from `notices@operator.in` instead of "Org via Gearlivo" (NTF-016) | In L2 add-on | Per-domain SPF/DKIM, fallback to shared subdomain | M. BIZ-33, notifications. **Outbound transactional only**, no inbox or reply processing | **later** |
| **L3: branded client view** | L1 branding on the CUS-05 allocation view | Growth+ | Follows CCA promotion | ~0 extra once CCA + BIZ-30 exist | **later**. Never a "portal": stays read-only + typed requests (CCA reshape) |
| **L4: per-operator app** | Own Play Store listing | Would need ₹50k+ setup + ₹5k+/mo | Per operator, for ever: listing, signing key, build per release, store review, Data safety form, account-deletion path (CTO §2.1), maybe a 12-tester/14-day closed test, iOS $99/yr. Template-app policy unverified | L, recurring | **no**. The operator's customers use web links, not the staff app: zero customer value |
| **L5: reseller white-label** | Distributor resells under its brand | Wholesale 40–50% off | Partner tenancy, billing, support, full L2 | L + ADR | **no** for 2027. Use the referral programme (§1.6) |

**"Powered by" vs the referral loop (market-and-gtm §5.5, R5).** Customer link pages are seen by corporate clients' **employees**, who rarely run rental businesses, so the badge's referral power there is weak. **Vendor link pages** are seen by repair shops and refurbishers, who serve many operators: that is the audience that refers. **Recommendation:** badge always on vendor links; removable on customer links only with L2 (not "removable on Growth" as R5 says). The badge is a plain link with an org referral code and no script (SHL-037).

### 1.3 Usage add-ons

| Stream | Price | Margin / cost | Effort, owner | Verdict |
|---|---|---|---|---|
| Extra staff user | ₹199/mo (Kivotex anchor) | ~100% | S, BIZ-25 | **v1** |
| AI intake pack, +500 runs/mo | ₹499/mo | Intake ≤ ₹0.50/run (ADR-0017 target) → ~50% | S, BIZ-34 | **v1.x** (when AI intake ships; shares quota with BIZ-24, AIC-020) |
| AI condition-check pack, +100/mo | ₹699/mo | ₹2–5 per check (unverified) → margin could be zero | S, after AI-09 | **later** (price after ADR-0014 spike) |
| Storage, +100 GB | ₹299/mo | R2 ~₹130 for 100 GB → ~55% | S, BIZ-34 | **v1.x** (with video) |
| Assets, +500 (Growth only) | ₹999/mo | Storage grows with assets | S, BIZ-34 | **v1.x**. Not on Starter: it would undercut the upgrade |
| WhatsApp/SMS credits | Cost + 15%, **prepaid only** | Meta per-message (W4); templates, consent, DLT (unverified) first | M, reminders-and-channels at COM-07 + BIZ-34 | **later**. Also allow bring-your-own WhatsApp account |
| AI voice minutes | — | Telephony, speech, LLM | — | **later**, **IP-gated (H-23, B1)** |

### 1.4 Services (fastest cash)

All services are **async, no calls** (PRD §7.2). The founder works only under the owner's time-boxed, audited grant (BIZ-19/21) and never edits money, custody or state in the database (launch-scope §7.1).

| Stream | What they buy | Price | Margin / cost | Effort, owner | First ₹ | Risk | Verdict |
|---|---|---|---|---|---|---|---|
| **Concierge onboarding + import** | Founder maps their sheets, runs import (dry run, revert), opening handovers, models and rates, invites. Done in 5 working days | ₹4,999 (≤ 300 assets) / ₹9,999 (≤ 1,000) | Founder time: ~3–4 h small, 6–8 h large (CTO §8.1: ~3 h) | S, BIZ-27 | First founding customer | Founder hours; cap 4/month | **v1** |
| **QR label kit** | Polyester tamper-evident VOID labels pre-printed with **Gearlivo-resolvable** codes (H-12), shipped; bind on first scan | ₹2,999 / 300; ₹8,999 / 1,000 | ~₹2–3 per label with variable QR (plain VOID ₹0.25–2, W5; QR premium unverified) + ~₹250 pack and courier → 300-kit COGS ~₹1,200, ~60% margin | M. BIZ-28 (order) + BIZ-29 (binding); needs R6 code format | 2–3 weeks after first order (lead time unverified) | Print errors; **GST on goods** (ask a CA) | **v1** |
| **Founding Setup Pack** | Concierge import + label kit | ₹6,999 (≤ 300, 300 labels) / ₹14,999 (≤ 1,000, 1,000 labels) | Contribution ~₹5,800 / ~₹11,500 | The two above | Pre-sale | As above | **v1** (lead offer) |
| Free tool → paid kit | BIZ-03 plain paper labels stay free; one button: "durable labels, live on first scan" | — | — | S | — | — | **v1** |
| On-site fleet audit + tagging | Someone tags every unit and reconciles | ₹15/asset, ₹7,500 min + travel | Founder day plus travel | S | — | Part-time founder can't travel; looks sales-led | **later**, partner-delivered only (refurbisher or ITAD firm, 70/30 to partner) |
| Live staff training | Sessions | — | Calls | — | — | Breaks no-call | **no**. Free Hindi/English videos in help (BIZ-20) |
| **Priority support plan** | 4-business-hour response on the channel **outside** the product + monthly automated data-health report (duplicate serials, overdue with no action, stale repairs) | ₹1,999/mo on Growth; in Advanced | Support hours | M, BIZ-35 | v1.x | Must never become an in-product ticket queue (BIZ-21) | **v1.x** (after 10 orgs) |

### 1.5 Payments, insurance and financing

**RBI rule (W1, verify against the Direction):** collecting and settling funds for merchants is payment aggregation and needs RBI authorisation. **Gearlivo never collects, holds, pools or routes an operator's customer money.** Money goes to the operator's own gateway account (PTI-OQ-02, PTI-K11); Gearlivo only integrates.

| Stream | Rule | Revenue | Verdict |
|---|---|---|---|
| Gearlivo collects rent and pays out | PA activity: needs a licence | — | **no** |
| Cut from settlements via split payments | Only under the licensed gateway's own partner/platform terms, with legal review | — | **no** (2027) |
| **Gateway partner referral** (operator opens their own account via our link) | Allowed under gateway partner terms; **disclose it to operators** | Small. W2 confirms ₹1,500–3,000 per current account; gateway rates unverified | **later**, with FIN-07; plan ₹0 |
| **Payment-link platform fee** | Billed on Gearlivo's own invoice, never taken from settlements | In Growth, or ₹499/mo on Starter | **later** (FIN-07 needs 5 orgs asking) |
| **Device insurance referral** | IRDAI regulates "Referral Providers" and "Web Aggregators" (W3), so even a paid referral may be regulated. Only shape: a **licensed** broker or corporate agent does all solicitation on its own page; Gearlivo passes a lead only if the operator opts in; any fee needs a lawyer's sign-off; no quotes in the product | Plan ₹0 | **later**, lawyer-gated |
| **Equipment financing referral** (NBFC lends to the operator) | RBI digital-lending / LSP rules likely apply (unverified); drifts from rental ops | — | **later** (after ₹1L), lawyer-gated |

### 1.6 Marketplace, partners, data, others

| Stream | Notes | Verdict |
|---|---|---|
| Cross-operator marketplace, lead fees, featured listings | **PRD §1.4 non-goal.** Selling one customer's enquiry to its competitor, while we hold everyone's prices and stock, destroys trust in a 1,000–3,000-business market | **no** |
| Single-org booking storefront (RNT-12, P2) | Included in Growth+, or ₹999/mo; needs 10 paying orgs and FIN-07 | **later** |
| **Partner / referral programme** (refurbishers, IT distributors, CAs, ITAD firms, repair vendors) | **20% of the first 12 months' subscription, paid monthly after we are paid; 10% on kits** (hypothesis). Org-to-org "give a month, get a month" stays. Disclosed; no commission on discounts; partners never see tenant data; TDS treatment unverified (CA) | **v1.x** (after 5 orgs), BIZ-36 |
| Aggregated benchmark report ("State of IT rental") | **DPDP:** operators' customer and recipient data is personal data we only *process*; it never leaves the tenant. Business figures are confidential under our terms. Rules: opt-in in terms, aggregates only, ≥ 10 orgs per cell, no cell that exposes one operator, no personal data. Below ~50 orgs the cells are too small | **later**, **free** lead magnet (BIZ-37). **Selling operator data: no, ever** |
| Lifetime deals · hardware resale · paid legal templates · GPS/remote-lock add-on | MRR damage · inventory risk (phone camera suffices, H-12) · legal-advice risk (BIZ-08 stays free, lawyer-gated) · PRD §1.4 non-goal | **no** |
| Second workspace at 50% off · Tally export add-on | Waits for H-22 switcher · goes inside Growth with FIN-08 | **later** |

---

## 2. Recommended business model

### 2.1 One-page canvas

| Block | Content |
|---|---|
| **Customer segments** | Independent Indian B2B IT-rental operators with 100–1,000 units. Buyer: owner. Users: warehouse and field staff. Reached through links: their corporate clients and repair vendors |
| **Value proposition** | "Know which laptop is where, and prove it." No double booking, evidence at handover, monthly billing that reconciles, **set up for you in 5 days with labels that work on first scan** |
| **Channels** | SEO and free tools (BIZ-01…08), founder outreach (market-and-gtm §10.6), vendor-link badge, partners, the label kit as a physical door-opener |
| **Revenue streams** | Subscriptions (Starter, Growth, later Advanced); one-off Setup Pack, concierge import, label kits; add-ons (users, packs, L2, priority support); later and small: payment-link fee, gateway referral, partner-delivered tagging |
| **Key costs** | Fixed infra ₹3,000–6,500/mo lean, ₹8–15k full stack (CTO); label COGS; gateway ~2.36%; partner commission; **founder hours** (the scarcest cost) |
| **Unfair advantage (to prove)** | IT-rental opinions (serials, chargers, swaps); verified custody evidence; seven-language direction (H-24); **physical labels and software from one vendor** (no Indian rival is known to bundle this; unverified) |

### 2.2 Mix for ₹20k net in 60 days (February 2027)

**Switch on three non-subscription levers before launch:**
1. founding seats, with optional annual prepay;
2. the Founding Setup Pack;
3. standalone label kits.

**Principle:** discount the subscription once (founding seats) and **sell setup at full price**. That moves cash forward without lowering MRR further.

**Assumptions:** founding ARPA ₹1,800 (annual counted as 1/12); variable ₹100 per org; COGS ₹1,200 per 300-label kit; gateway 2.36%; fixed running cost ₹6,500 (CTO lean, high end).

| Stream (Feb 2027) | Price | Count | Revenue | Direct cost | Contribution |
|---|---|---|---|---|---|
| Subscriptions (founding) | ₹1,800 | 6 orgs | ₹10,800 | ₹600 | ₹10,200 |
| Founding Setup Pack | ₹6,999 | 3 | ₹20,997 | ₹3,600 | ₹17,397 |
| Extra label kits (300) | ₹2,999 | 2 | ₹5,998 | ₹2,400 | ₹3,598 |
| **Total** | | | **₹37,795** | | **₹31,195** |
| − gateway (2.36%) | | | | | −₹892 |
| − fixed running cost | | | | | −₹6,500 |
| **Net, February** | | | | | **≈ ₹23,800** |

| Sensitivity | Net |
|---|---|
| Same counts, CTO mid cost ₹10k | ≈ ₹20,300 (just hits) |
| Floor: 4 orgs, 2 packs, 1 kit | ≈ ₹13,100 (misses) |
| Subscriptions only (old model) | needs 14–18 orgs; LOW probability (market-and-gtm §10.7) |

**Reading.** The mix needs **6 paying orgs + 3 Setup Packs in the month**, not 14–18 orgs. Six orgs sits inside market-and-gtm's "realistic" 4–8.

**What it costs:**
- About 12–14 founder hours in February.
- A first label print run of about ₹5–10k before launch.

**Honest caveats:**
- About two thirds of the net is **one-off**. **Recurring net is only about ₹3,400** (₹10,200 − ₹255 fees − ₹6,500).
- So ₹20k is reachable as **cash net**, not recurring net (see Q1).
- Cash: 5 annual Starter founding prepays (₹14,990 − 25% ≈ ₹11,240 each) bring about ₹56k in December–January. That funds the label stock and running costs, but it counts as only about ₹4,700 a month of MRR.

### 2.3 Mix at ₹1 lakh a month (about month 12–18)

**Assumptions:** 30 orgs; fixed infra ₹15k (VPS split at ~30 orgs, CTO §8.2); variable ₹150 per org; a third of new orgs come via partners.

| Stream | Price × count | ₹/mo |
|---|---|---|
| Starter | ₹1,499 × 16 | 23,984 |
| Growth | ₹3,999 × 11 | 43,989 |
| Advanced | ₹7,999 × 3 | 23,997 |
| Extra users | ₹199 × 10 | 1,990 |
| Usage packs | ₹499 × 8 | 3,992 |
| L2 add-on | ₹999 × 4 | 3,996 |
| Priority support | ₹1,999 × 3 | 5,997 |
| WhatsApp credits (cost + 15%) | — | 9,200 |
| **Recurring revenue** | | **1,17,145** |
| Setup Packs | ₹6,999 × 3 | 20,997 |
| Label kits | ₹2,999 × 4 | 11,996 |
| **Total revenue** | | **1,50,138** |
| Costs: infra 15,000 · variable 4,500 · WhatsApp 8,000 · label COGS 8,400 · partner commission 3,000 · gateway 3,543 | | −42,443 |
| **Net** | | **≈ 1,07,700** (recurring-only net ≈ 83,900) |

**Reading.**
- **₹1L MRR** (G3) arrives at about 30 orgs if add-ons and Advanced sell. Without them it takes about 40 orgs (launch-scope §5.4).
- **₹1L net** still needs services on top.
- Services should shrink as a share over time. Their job is to fund the founder's time early; Gearlivo must not turn into an agency.

---

## 3. Packaging update (hypotheses, excluding 18% GST)

| | Trial | Starter | Growth | Advanced (v1.x) |
|---|---|---|---|---|
| Price | Free, 30 days, no card (see Q2) | ₹1,499/mo · ₹14,990/yr | ₹3,999/mo (test ₹5,999) · ₹39,990/yr | ₹7,999/mo · ₹79,990/yr |
| Active assets | 1,000 | 150 (test 250) | 1,000 (+500 for ₹999) | 2,500 |
| Staff users (+₹199 each) | 10 | 3 | 10 | 25 |
| Core P0, RNT-13, FIN-11 when shipped | ✓ | ✓ | ✓ | ✓ |
| Vendor links (when shipped) | ✓ | — | ✓ | ✓ |
| AI intake runs/mo (v1.1) | 100 | 100 | 500 | 1,500 |
| Evidence storage | 5 GB | 25 GB | 150 GB | 500 GB |
| Usage packs (AI ₹499, storage ₹299) | — | ✓ | ✓ | ✓ |
| **L1:** logo on PDFs (v1); logo and accent on links and notices (v1.x) | ✓ | ✓ | ✓ | ✓ |
| Badge on **vendor** links | shown | shown | shown | shown |
| Badge on **customer** links | shown | shown | removable with L2 | removable |
| **L2:** badge removal (v1.x); custom link and sender domains (later) | — | — | ₹999/mo add-on | included |
| **L3:** branded client view (when CCA is promoted) | — | — | ✓ | ✓ |
| **L4 / L5** | not offered | not offered | not offered | not offered |
| Priority support | — | — | ₹1,999/mo | included |
| WhatsApp/SMS credits (with COM-07) | — | — | prepaid, cost + 15% | prepaid, cost + 15% |
| AI voice (H-23) | not offered until B1 and the IP gate clear | — | — | — |
| **One-off, any plan:** Setup Pack ₹6,999 / ₹14,999 · import only ₹4,999 / ₹9,999 · kit ₹2,999 (300) / ₹8,999 (1,000) | ✓ | ✓ | ✓ | ✓ |
| Demo workspace, exports, help | free | free | free | free |

The BIZ-11 rules stay as they are: billing never blocks custody or money on existing rentals; warn at 80% and block at 100% with a reason; checks run on the server.

---

## 4. What must change in specs

### 4.1 New BIZ- IDs (continuing from BIZ-24)

| ID | Phase | Requirement | Guardrail | Owner |
|---|---|---|---|---|
| BIZ-25 | P0 | Catalogue of add-ons and one-off products (extra users, Setup Pack, import, kit), sold by payment link or invoice; founder records the purchase; entitlements update | One-offs never change limits; Gearlivo's own invoice (BIZ-13) | plans-and-subscription |
| BIZ-26 | P0 | Founding offer: seat cap, discount term, price lock, annual prepay, pro-rata refund if M1 slips, prepay held as unearned and recognised at 1/12 a month | Refund rule published before the first rupee | plans-and-subscription |
| BIZ-27 | P0 | Concierge onboarding: written scope, owner's time-boxed audited grant, import only via ONB commands, completion record, no calls | No manual DB change (fails G1-8w); grant expires itself | platform-admin-and-support (ONB contributes) |
| BIZ-28 | P0 | Label-kit order form: size, address, GSTIN, payment link, dispatch status by a fixed notice | No account needed; an order allocates a batch of public codes to the buyer's org | marketing-site-and-free-tools |
| BIZ-29 | P0 | Pre-printed codes can be **unbound**. A staff scan of an unbound code from the org's batch offers "attach to unit"; a browser shows a neutral "label not in use yet" page | Unguessable, allocated to one org, bind once, rebind is an audited reassignment; another org's code is refused | asset-catalog |
| BIZ-30 | P1 | Org branding L1: logo and one accent, on external surfaces only (link pages, notice header, PDFs) | Accent must pass WCAG AA or is refused; staff app unthemed; no text or template editing (H-16) | design-system (LNK, NTF, PDF renderers contribute) |
| BIZ-31 | P1 | "Powered by" badge with org referral code; removable on customer links only with L2; always on vendor links | Plain link, no script (SHL-037), no visitor personal data | secure-links |
| BIZ-32 | P2 | Custom domain for link pages (CNAME, managed TLS) | **QR codes never use a custom domain**; needs a hosting ADR | secure-links |
| BIZ-33 | P2 | Custom sender domain for notices, operator-verified SPF/DKIM, fallback to the shared subdomain | Outbound transactional only; **no inbound mail, reply processing or template editing** (guardrails §2.1/2.2) | notifications |
| BIZ-34 | P1 | Prepaid usage packs (AI runs, storage, +500 assets) | Shares quota with BIZ-24/AIC-020; running out never blocks custody | plans-and-subscription |
| BIZ-35 | P1 | Priority support entitlement: published response target on the off-product channel; monthly automated data-health report | **No in-product ticket, thread or inbox** (BIZ-21); read-only counts linking to existing screens | platform-admin-and-support |
| BIZ-36 | P1 | Referral and partner programme: codes, attribution via the BIZ-09 signup source, commission ledger from paid Gearlivo invoices, manual payout | Disclosed; no commission on discounts; partners get no tenant data | plans-and-subscription |
| BIZ-37 | P2 | Aggregated benchmark report | Opt-in; aggregates only; ≥ 10 orgs per cell; no personal data; **never row-level, never sold** | insights-and-analytics |

**Totals:** 37 BIZ IDs. No new spec is needed; the four specs proposed in prd-addendum-proposal absorb them.

### 4.2 Changes to existing specs, and conflicts

| Item | Where | Resolution |
|---|---|---|
| Unbound codes | asset-catalog, BIZ-03 | **H-12** holds (an opaque URL that is never the serial); add an "unbound" state. BIZ-03 output stays plain and unbound |
| QR on a custom domain | secure-links | Would break H-12 portability: **rejected** |
| Tenant accent colour | design-system | DS-007 makes the brand a build-time ramp. Add one **runtime** slot for external surfaces with a contrast gate, plus a test like DST-008 |
| Logo on notices | notifications | Matches NTF-OQ-09's default (logo in P1) |
| Custom sender domain | NTF-016 | Changes the "Org via Gearlivo" From line. **Allowed:** outbound transactional notices only, reply-to stays outside Gearlivo (NTF-040), not an email feature |
| Badge policy | market-and-gtm R5 ("removable on Growth") | This review proposes L2 or Advanced only, and never on vendor links. **The founder picks** (Q4) |
| Trial length | launch-scope (14 days) vs market-and-gtm (30 days) | **The founder picks** (Q2) |
| Concierge by screen share | cto-review §8.3 vs PRD §7.2 | All services are **async**; drop screen share |
| Gearlivo fees on payments | payments-and-tax-invoices | Add a PTI rule: "Gearlivo never receives or settles operator customer funds; any Gearlivo fee is billed on Gearlivo's own invoice" |
| Marketplace | booking-storefront §5, PRD §1.4 | Firm **no** |
| Advanced tier | BIZ-11 | Add a hidden Advanced row and the add-on entitlements |

---

## 5. Risks and the "no" list

| We will not sell | Why |
|---|---|
| Helpdesk, ticketing, task or kanban add-ons; a "support desk" for operators' clients | **Employer non-overlap** (guardrails §2.1) |
| Chat, team messaging, a WhatsApp team inbox, a shared enquiry inbox | Non-overlap. COM-08 stays bound to one rental and IP-gated (H-23) |
| Email inbox, intake, campaigns, newsletters, template editing | Non-overlap; L2 sender domains are outbound notices only |
| AI voice receptionist before B1 and the IP gate | H-23, B1 |
| Per-operator apps (L4); reseller white-label (L5) in 2027 | Release work multiplied by N, no customer value; small market, our name disappears |
| Marketplace, lead selling, featured listings | PRD §1.4; conflict with our own customers |
| Selling operator or customer data | DPDP processor duties and trust |
| Holding or routing customer money, wallets, lending | RBI PA authorisation (W1) |
| Insurance or loans, or commission on them, without licensed partners and a lawyer | IRDAI (W3); RBI lending rules (unverified) |
| GPS or remote lock; lifetime deals; enterprise sales; paid live training | PRD §1.4; MRR maths; no-call rule |

| Top risk | Mitigation |
|---|---|
| Services eat build time | Cap Setup Packs at 4 a month; raise the price before the cap |
| Revenue looks good but is mostly one-off | Report recurring net and cash net separately every month |
| Label kits bring GST and logistics work (goods, not services) | CA opinion before the first order; a print vendor ships direct; the founder ships only the first 5 by hand |
| Labels printed before the product is stable | Ship only after BIZ-29 and R6 are tested; codes are reserved per org, so a label never resolves to the wrong tenant |
| Founding refunds if M1 slips | Written pro-rata rule; prepay held as unearned (BIZ-26) |
| Advanced sold on unbuilt features | Hidden until its trigger; sell only what the demo shows |

---

## 6. Open questions for the founder

| # | Question | Proposed default |
|---|---|---|
| Q1 | Does "₹20k net by 2027-02-28" count one-off services? | **Yes, as cash net**, with recurring net reported beside it. Second bar: recurring net ≥ ₹10k by month 4 |
| Q2 | Trial: 14 or 30 days? | **30 days**; the Setup Pack founding price holds only if bought within 14 days |
| Q3 | Setup Pack price and cap? | **₹6,999 / ₹14,999, max 4 a month**, after B1 only |
| Q4 | "Powered by" policy? | **Always on vendor links; removable on customer links only with L2 (₹999) or Advanced** |
| Q5 | Kit fulfilment? | **Print vendor ships direct** (variable QR on polyester VOID stock); founder ships the first 5; 3 supplier quotes before final pricing |
| Q6 | GST registration before the first sale? | **Yes, if the CA confirms that inter-state goods require it**; B2B buyers want input tax credit anyway (D-3) |
| Q7 | When does Advanced appear? | **When 2 orgs pass 1,000 assets or 3 ask for L2**; until then, the +500-asset pack |
| Q8 | Partner commission? | **20% of the first 12 months' subscription, paid monthly after we are paid, plus 10% on kits**; ₹500 minimum payout; TDS confirmed with the CA |
