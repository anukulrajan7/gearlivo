# PRD addendum proposal

- **Author:** Head of Product (Wave 7 strategy review)
- **Date:** 2026-10-29
- **Status:** **Proposal.** `docs/product/*` is read-only by rule ([PLAN §4](../specs/PLAN.md#4-waves)). Nothing here is in force until the founder adopts it. On adoption, the integrator adds these IDs to the PRD (or to a PRD appendix the founder approves) and to [COVERAGE.md](../specs/COVERAGE.md), with one owner each (H-1).
- **Why:** the PRD specifies the rental product in depth, but not the business of selling it. [launch-scope.md §2](launch-scope.md#2-the-journey-mapped-to-specs) lists the gaps. This file turns each gap into a requirement ID.

## 1. New prefix: `BIZ-` (business of Gearlivo)

`BIZ-` covers what Gearlivo needs to be sold, paid for and run as a business. It is not about the operator's rental business. The prefix does not collide with the PRD prefixes or the registered spec prefixes (`_vocabulary.md` §ID formats).

**Phases** use the PRD meanings, with one note: **P0 here means "required for the sellable v1"** ([launch-scope §1](launch-scope.md#1-definition-of-a-sellable-v1)).

**B1 applies to every BIZ- ID**, including founding-customer pre-sales. None goes live before the employment/IP check passes.

**For the 8-week cut (M1),** several P0 BIZ- IDs are done by hand at first: BIZ-02 as a recorded video, BIZ-12…15, BIZ-18, BIZ-20/21. BIZ-05 moves to v1.1. They stay P0 for the full v1. See [launch-scope §7.1](launch-scope.md#71-what-is-in-what-is-manual-what-waits).

### 1.1 Marketing site, public demo and free tools

Owner for all rows: new spec **`marketing-site-and-free-tools`** (proposed prefix `MKT`). The UI/UX designer designs these surfaces. The spec defines behaviour only.

| ID | Phase | Requirement | Acceptance or guardrail |
|---|---|---|---|
| BIZ-01 | P0 | Public marketing site: value pages for the PRD §7.2 search topics, pricing page, trust pages (security, data handling, privacy, terms), signup entry | Prices are shown as the current offer, excluding GST. Pages make no claim the product can't back (no GPS tracking, no "AI decides"). Anonymous events only (BIZ-17) |
| BIZ-02 | P0 | Public interactive walkthrough of rent → swap → return on fictional data, no login | Read-only. Uses the same fictional data set as the demo workspace (H-14). No real tenant data, ever |
| BIZ-03 | P0 | Free QR asset label generator | No login, no storage by default. Output follows the CAT label layout. Labels are not live until the serials are imported into a workspace. One call to action: import into a trial |
| BIZ-04 | P0 | Free importable inventory sheet (PRD §7.2 lead magnet) | Columns match the onboarding-and-import templates exactly. A file filled in by the user passes ONB preflight with no remapping |
| BIZ-05 | P0 | Free rental quote calculator with PDF quote | Period maths equals RF-009 (whole periods, H-17). Tax is a user-entered rate labelled as an estimate. The PDF says it is a quote, not an invoice |
| BIZ-06 | P1 | Free fleet ROI / payback calculator | Every assumption (utilization, repair cost, rate) is shown and editable. No hidden defaults presented as market facts |
| BIZ-07 | P1 | Free printable handover and return condition checklist per category | Matches the evidence-video-ai capture checklist, so paper users can move to the app without relearning |
| BIZ-08 | P1 | Free B2B laptop rental agreement template | **Lawyer review is a hard gate.** English first; translations only as human-reviewed versions (guardrails §5 rule 4). Shows a "not legal advice" line |

Guardrails for the MKT spec:
- Any email capture is optional. It shows a DPDP notice and records consent.
- No newsletter, drip or campaign feature is built into Gearlivo (vision §7).
- The site is Gearlivo's own. The operator-facing public booking page stays [booking-storefront](../specs/booking-storefront/spec.md) (RNT-12, P2).

### 1.2 Signup, trial, plans and subscription

Owner: new spec **`plans-and-subscription`** (proposed prefix `SUB`), unless the row says otherwise.

| ID | Phase | Requirement | Acceptance or guardrail |
|---|---|---|---|
| BIZ-09 | P0 | Self-serve signup starts a trial and records the signup source (campaign, free tool used) | Reuses the FND-01 sign-in and workspace creation. The source holds no personal data beyond the account itself. Demo orgs are excluded (ONB-012) |
| BIZ-10 | P0 | Trial lifecycle: length, banner with days left, expiry to read-only with export, founder can extend | When a trial ends, nothing is deleted. Returns, collections and payment recording on existing rentals still work (launch-scope §5.1 rule 1) |
| BIZ-11 | P0 | Plan catalogue and entitlements: asset and user limits, feature gates, quotas; 80% warning; block at 100% with a reason | Checked on the server in the command pipeline. **Billing state never blocks custody or money flows on existing rentals.** A limit blocks only new assets, users and reservations |
| BIZ-12 | P0 | Subscription checkout and payment by UPI, card or netbanking; monthly and annual | The gateway hosts the payment form (no card data stored). Callbacks are idempotent on the provider id (same pattern as PTI-K01, K04). Any auto-debit follows the RBI e-mandate framework |
| BIZ-13 | P0 | Gearlivo's own invoice or receipt to the operator, with GST when Gearlivo is registered | Founder decision: GST registration and the legal entity. The invoice is immutable once issued and gapless per financial year |
| BIZ-14 | P0 | Renewal, failed payment with grace period, upgrade, downgrade, cancel; a typed cancellation reason | Downgrade above a limit keeps existing data and blocks new adds (BIZ-11). The cancellation reason comes from a fixed list plus one optional short field. It is never a conversation |
| BIZ-15 | P0 | Account closure and data takeout: on cancel or trial end, the owner can download their core records; erasure follows the DPDP policy | Uses RPT-03 exports plus an owner bundle. Money and custody history are pseudonymized, never rewritten (CUR erasure rule). Full workspace export remains FND-07 (P1) |
| BIZ-16 | P0 | Legal acceptance: ToS, privacy policy and data-processing terms accepted at signup and again on material change; the version is recorded per user | **Owner: workspace-and-team** (signup lives there). Texts are lawyer-reviewed. The accepted version, time and locale are append-only |
| BIZ-23 | P0 | Lifecycle notices to the org owner: trial ending, payment failed, payment received, limit near, plan changed | **Owner: plans-and-subscription; delivered by notifications.** Fixed notice types with code-defined wording, outbound only. No promotional content (RCH-K07 logic applies) |
| BIZ-24 | P0 | Usage view for the owner: assets, users, AI runs and storage against the plan | Numbers reconcile with BIZ-11 enforcement. Shares the AI quota with AIC-020 / EVD-OQ-14 |

### 1.3 Telemetry, founder admin and support

| ID | Phase | Requirement | Acceptance or guardrail | Owner |
|---|---|---|---|---|
| BIZ-17 | P0 | Privacy-safe product telemetry: anonymous site funnel, and in-product events (signup, demo, import, activation, first rental, plan events, cancellation) | No names, emails, serials, file contents or free text. Demo orgs excluded. Disclosed in the privacy policy. Builds on the ONB §9 funnel events | new spec **`product-telemetry`** (prefix `TEL`) |
| BIZ-18 | P0 | Metrics: compute the north star and the 5 supporting metrics per org per month, plus MRR, on a founder-only dashboard | Definitions exactly as [product-vision §8](product-vision.md#8-how-we-will-know-it-works). Each metric shows its denominator | `product-telemetry` |
| BIZ-19 | P0 | Founder platform console: org list, plan, trial and usage; extend a trial; grant a complimentary plan; suspend for abuse | **No reading tenant business data** by default. Support access needs the owner's time-boxed grant and is audited (tenant isolation, AGENTS.md) | new spec **`platform-admin-and-support`** (prefix `ADM`) |
| BIZ-20 | P0 | Help centre: help articles, linked in context from the setup checklist and empty states | Static content. English and Hindi at launch, matching the launch locales (cut C2) | `platform-admin-and-support` |
| BIZ-21 | P0 | Support contact: a published support channel **outside** the product, plus an owner-granted support-access switch | **No in-product ticket inbox, chat, comment thread or email intake** (guardrails §2.1). Support is how the founder answers, not a feature we build | `platform-admin-and-support` |
| BIZ-22 | P1 | Service status page and planned-maintenance notices to org owners | Fixed notice type. A status page is read-only. No subscriber comments | `platform-admin-and-support` |

### 1.4 Non-overlap check for the BIZ- set

| Question (guardrails §2.3) | Answer |
|---|---|
| Could any object exist without a specific asset or rental? | Yes: plans, subscriptions, invoices to operators and telemetry events. They are **account administration**, like orgs and members in workspace-and-team §2.1. None can be assigned, discussed or tracked as a to-do |
| Can people send free-form messages to each other? | No. Support happens outside the product (BIZ-21). Notices are fixed types (BIZ-23). The cancellation reason is a typed field (BIZ-14) |
| Would it look at home in a helpdesk or project tool? | Helpdesk features are the risk, and BIZ-21 rules them out by name. Billing and plan pages exist in every SaaS and carry no ticket, task or chat shape |

## 2. New rental-product IDs (not BIZ)

These split a launch-critical slice out of a P1/P2 ID. Existing IDs stay stable (AGENTS.md), so new IDs are cleaner than redefining old ones.

| ID | Phase | Requirement | Acceptance or guardrail | Owner |
|---|---|---|---|---|
| RNT-13 | P0 | Per-period billing schedule for long rentals in **whole** periods: each month's rent is posted and invoiceable on its own | Periods never overlap or duplicate (the RNT-10 acceptance). They are visible at least 24 hours before they fall due (RBS research finding 2). No proration (H-17 holds). Never debits a customer | **recurring-billing-and-swaps**, promoted to a full spec for this ID only |
| FIN-11 | P0 | GST tax invoice and credit note for B2B rentals: GST fields, SAC per category, gapless series per financial year, locale PDF; **no IRN** | Rules PTI-K07, K08, K09, K12. **A CA review signed before release** (the FIN-10 guardrail). Orgs with "e-invoice applies" get no final invoice from Gearlivo | **payments-and-tax-invoices**, promoted to a full spec for this ID only |

**Why these two are P0:**
- **RNT-13:** today rent for the whole term posts once at the start date (RF-018). Invoices take only posted charges (RF-044), so a 6-month rental can't be invoiced monthly. The PRD's ICP runs "recurring business rentals" (§2.2).
- **FIN-11:** P0 invoices are watermarked DRAFT and carry no tax (RF-048, RF-055). Corporate clients need tax invoices for input tax credit, and a direct competitor sells this at ₹1,999 (PRD §2.4).
- **Fallback for FIN-11** if the CA review can't be done before launch: keep DRAFT invoices and pull a Tally-importable invoice export (a FIN-08 slice) into v1 instead.

The CTO should confirm the RF-018 reading. If P0 can already post per month, RNT-13 shrinks to the invoice-per-period view.

## 3. Existing PRD IDs whose phase would change

| ID | Today | Proposed | Reason |
|---|---|---|---|
| AI-09 | P2 (pulled forward into evidence-video-ai) | **P1**, after launch | Cut C1. It depends on the ADR-0014 spike and an evaluation set, and no paying operator needs AI comparison to run. Evidence capture stays P0. Ownership stays with evidence-video-ai (no COVERAGE change) |
| RNT-10 | P1 | P1 (unchanged), scope narrowed to proration and mid-term changes | Its whole-period schedule moves to the new RNT-13 |
| FIN-10 | P2 | P2 (unchanged), scope narrowed to e-invoice (IRN), QR and full compliance | Basic tax invoice and credit note move to the new FIN-11 |
| COM-07 | P1 | P1 (unchanged); **first in the P1 queue** | WhatsApp is the channel Indian customers read. It still waits for its §8 criteria, DLT setup and legal review |
| FND-07 | P1 | P1 (unchanged) | BIZ-15 covers the minimum takeout at cancellation, so the full export can wait for evidence |

No P0 ID moves to a later phase by this proposal. The other cuts in [launch-scope §4](launch-scope.md#4-cut-list-deferring-p0-work-to-reach-first-revenue-faster) are inside specs (C4, C5, C7, C8) or change founder decisions (C2 → H-24, C6 → H-22). They are not PRD phase changes.

## 4. Related decisions to adopt with this addendum

These are not PRD IDs, but the sellable v1 depends on them.

| # | Decision | Why |
|---|---|---|
| D-1 | **Solo-owner approvals.** WSP-024 bans self-approval with no exception, and the deposit adjustment point is always on (WSP-023). So an org with one owner can **never** adjust a deposit. Propose: where an org has exactly one eligible approver, that owner may self-approve with a mandatory reason, a confirm step and an audit flag (the shape suggested in PPU-OQ-07). Separation of duties applies again as soon as a second eligible approver exists | Many Starter orgs (up to 3 users) are run by one owner. PRD invariant 5 needs authorization before allocation, not two people. Founder decision, because it changes a spec rule |
| D-2 | Replace workspace-and-team §2 "Billing for the Gearlivo subscription → not in product scope yet" with a pointer to `plans-and-subscription` | Removes the stated scope gap |
| D-3 | Settle the Gearlivo legal entity, GST registration and the support channel before G1 | BIZ-13, BIZ-16 and BIZ-21 depend on them |
| D-4 | Register the prefixes `MKT`, `SUB`, `TEL`, `ADM` in the spec index, and add the 4 new specs + 2 promotions to the Wave 7 writer plan | PLAN §4 Wave 7 |

## 5. Summary for COVERAGE (on adoption)

- **New specs:** `marketing-site-and-free-tools` (BIZ-01…08), `plans-and-subscription` (BIZ-09…15, 23, 24), `product-telemetry` (BIZ-17, 18), `platform-admin-and-support` (BIZ-19…22).
- **Existing spec gains an owned ID:** workspace-and-team (BIZ-16).
- **Promotions:** recurring-billing-and-swaps owns RNT-13 (P0). payments-and-tax-invoices owns FIN-11 (P0). The COVERAGE check "a P0 ID is owned by an outline" fails until both are promoted to full specs, which is intended.
- **Totals after adoption:** 110 + 24 BIZ + 2 = **136 IDs**.
