# Wave 7 decisions memo

- **Date:** 2026-10-29
- **Inputs:** [cto-review](cto-review.md) · [product-vision](product-vision.md) · [launch-scope](launch-scope.md) · [prd-addendum-proposal](prd-addendum-proposal.md) · [market-and-gtm](market-and-gtm.md) · [business-model](business-model.md) · [ux-review](ux-review.md) · [landing-and-free-tools-design](landing-and-free-tools-design.md) · [outreach-playbook](outreach-playbook.md) · [outreach-agent-design](outreach-agent-design.md)
- **Purpose:** one page that says what the experts agree on (this goes straight into spec work), what they disagree on (the founder decides), and what is already decided.

> **B1 gates everything outward.** No public launch, listing, waitlist, outreach send, pre-sale or payment until the employment/IP check clears in writing. Preparing is fine.

## 1. Already decided by the founder

| ID | Decision |
|---|---|
| H-27 | One Mumbai VPS at launch (ADR-0011 Amendment 1) |
| H-28 | Architecture unchanged otherwise: PowerSync + RN CLI app stay in v1 |
| H-29 | Ship mode: Claude writes the code, the founder reviews; `gearlivo-reviewer` and `gearlivo-debugger` agents |
| H-30 | Every feature ships a human explainer ([human-docs](../standards/human-docs.md)) |
| Targets | M1 launch mid-January 2027 (re-planned 2026-12-03, founder) (was ≈ 2026-12-29) · M2 ₹20k/month net about 2 months after launch (to re-date; was ≈ 2027-02-28) · M3 ₹1L/month later |

## 2. Reality check (all experts agree)

| Question | Answer |
|---|---|
| Realistic launch with H-28 + H-29 | **Mid-January 2027 at 20 h/week**; mid-Feb to early March at 12 h/week. 2026-12-29 only on the optimistic end ([cto-review §8.6](cto-review.md)). *(2026-12-03, founder: mid-January 2027 accepted as the launch target.)* |
| What sets the date | Founder review time, device testing, the Play closed test (12 testers × 14 days), B1 |
| ₹20k net in 60 days on subscriptions alone | **Low (~5–10%)**: needs 14–18 paying orgs ([market-and-gtm §10](market-and-gtm.md)) |
| ₹20k net with services | **Plausible**: 6 orgs + 3 Setup Packs + 2 label kits ≈ ₹23.8k net, but about two thirds one-off ([business-model §2](business-model.md)) |
| Cold email alone | Cannot close it; it is one of four channels with free tools, communities and referrals ([outreach-playbook](outreach-playbook.md)) |

**Checkpoints:** 2026-11-20 (walking skeleton on a real phone + RN UI spike verdict; missed, see H-37 in [PLAN](../specs/PLAN.md)) · go/no-go about 3 weeks before launch (to re-date; was 2026-12-08) (closed-track build, no-double-booking + duplicate offline handover tests on a device, B1 outcome known).

## 3. Agreed: goes straight into Wave 7 spec work

| # | Spec work | Kind | Why everyone agrees |
|---|---|---|---|
| 1 | `plans-and-subscription` (SUB) | New | Nothing lets an operator pay Gearlivo. Plans, trial, limits, founding offer, add-ons, one-offs, manual invoicing first |
| 2 | `privacy-terms-and-data-lifecycle` (LGL) + workspace-and-team amendments | New + amend | Terms/Privacy acceptance, account deletion (Play requires it), close → export → delete, DPDP mapping, org lifecycle states |
| 3 | `platform-admin-and-support` (ADM) | New | Founder console, consented and audited support access (new ADR), concierge onboarding. No in-product tickets or inbox |
| 4 | `product-telemetry` (TEL) | New | Funnel + north-star metrics; the only feedback loop under "no calls" |
| 5 | `platform-operations-and-trust` (OPS) + `mobile-release-and-versioning` (REL) | New | Backup/restore drill before launch, status page, security page, Play closed test, minimum supported version |
| 6 | `marketing-site-and-free-tools` (MKT) | New | Landing + pricing + T1 QR labels, T4 inventory sheet, T3 quote calculator; label-kit order form |
| 7 | Promote the narrow v1 slices of `recurring-billing-and-swaps` (RNT-13 monthly schedule) and `payments-and-tax-invoices` (FIN-11 GST tax invoice, CA-gated) | Promote | Long rentals can't be invoiced monthly today; operators need GST invoices (manual CSV until the CA signs off) |
| 8 | UX amendments: web counter handover (GP-S12), first-rental quick start (ONB-S10), `set_rates` checklist item, import fast lane + `.xlsx`, new composites (DS-051) | Amend | Activation drops from ~29 screens on 2 devices to ~11 on 1 ([ux-review](ux-review.md)) |
| 9 | Tag every P0 requirement `v1` or `v1.x` | Integrator | So the build plan can follow the cut in [cto-review §8.6](cto-review.md) |

## 4. Founder decisions (recommended default first)

> **Decided 2026-10-30 (H-31): the founder accepted every recommendation below, D-1…D-13.** Spec text tagged "(default, pending D-n)" is now decided; the tag wording is cleaned up when each spec is next edited or approved.

> **Label note (added 2026-12-01, integration queue #72).** A bare "D-n" in a spec, ADR or queue row means **this table**. [prd-addendum-proposal §4](prd-addendum-proposal.md#4-related-decisions-to-adopt-with-this-addendum) has its own list D-1…D-4, and only D-1 (solo-owner approvals) means the same thing in both. The others differ: here D-2 is trial length, D-3 trial-end behaviour, D-4 launch languages; there D-2 is the workspace-and-team billing pointer, D-3 the legal entity, GST and support channel, D-4 the prefix registration. When citing the addendum's list, write "addendum D-n" (for example "addendum D-3" for the legal entity). Known uses: workspace-and-team "Default, pending D-3" and WSP-OQ-09 mean trial-end behaviour (custody-safe), from this memo; [launch-scope](launch-scope.md) "Legal entity and GST registration decided (D-3)" and platform-admin-and-support ADM-OQ-10 "launch-scope D-3" mean **addendum D-3** (legal entity, GST, support channel). Those files are not edited by this note.

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D-1 | Solo owner approving their own deposit/charge | Ban (today, WSP-024) · self-approve with mandatory reason + audit flag when only one eligible approver | **Self-approve with reason + audit flag** (PM). Without it a solo Starter org can never adjust a deposit |
| D-2 | Trial length | 14 days (PM) · 30 days (marketing, designer, business model) | **30 days, no card** |
| D-3 | Trial end behaviour | Read-only (PM) · custody-safe mode (designer) | **Custody-safe:** returns, collections, payments and export keep working; no new rentals |
| D-4 | Launch languages | All 7 (H-24) · English app + English/Hindi landing at launch, rest in v1.x | **English at launch**, Hindi landing; amend H-24 timing, not its goal |
| D-5 | Multi-org switcher (H-22) | Keep · defer to v1.x | **Defer** |
| D-6 | "Powered by" badge | Removable on Growth (marketing) · only with L2/Advanced, always on vendor links (business model) | **Business model's rule** (vendors are the referral audience) |
| D-7 | Concierge onboarding format | Screen-share (CTO) · async only (no-call rule, PRD §7.2) | **Async by default**; optional screen-share only if the customer asks |
| D-8 | Does one-off income count toward ₹20k? | Yes as cash net · recurring only | **Yes**, and track a second goal: ≥ ₹10k recurring net by month 4 |
| D-9 | Starter asset cap | 150 · 250 · count only units on rent | **Test 250** against Kivotex's "unlimited" |
| D-10 | Brand palette | Ink + Indigo · Sand + Jade · Graphite + Iris | **Ink + Indigo** |
| D-11 | QR labels | Serial printed (marketing) · opaque code only (CAT-026) + claimable pre-printed pool (BIZ-29) | **Opaque only + claimable pool** |
| D-12 | Gearlivo never receives operators' customer money | Adopt as a rule · leave open | **Adopt** (RBI payment aggregator licence) |
| D-13 | Adopt the PRD addendum (BIZ-01…37, RNT-13, FIN-11, AI-09 → P1) | Adopt · adopt with edits | **Adopt**; required for COVERAGE ownership |

Also still open from before: **B1** (book it this week), **B2** (the ADR-0001 question, yours to answer), STD-OQ-01..10 and the 5 points to confirm ([standards README](../standards/README.md)), queue items 40, 51, 52, 54–62.

## 5. Do this week (founder, outside the repo)

1. Book the employment/IP legal check (B1).
2. Start recruiting 12 Android testers for the Play closed test.
3. Ask a CA: GST registration before the first sale, SAC/rate for rental, GST on label kits shipped across states.
4. Get 3 print quotes for tamper-evident QR label kits.
