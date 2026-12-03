# Gearlivo product vision

- **Author:** Head of Product (Wave 7 strategy review)
- **Date:** 2026-10-29
- **Status:** Proposal for the founder. It adds no new rules. Everything here comes from [PRD.md](../product/PRD.md), [scope-and-guardrails.md](../product/scope-and-guardrails.md) and the founder decisions H-1…H-26 ([PLAN §5](../specs/PLAN.md#5-founder-decisions-defaults-accepted-2026-10-27)).
- **Read with:** [launch-scope.md](launch-scope.md) (what we sell first) and [prd-addendum-proposal.md](prd-addendum-proposal.md) (new PRD IDs).

## 1. Vision statement

> **Every device an independent IT-rental business owns is always known, proven and paid for, from booking to return, in one simple system where AI does the typing and people make the calls.**

## 2. The operator's world, before and after

**Before.** Priya runs a 300-laptop rental business in Hyderabad. Her stock lives in a spreadsheet. Two rows have the same serial with different spacing, and nobody notices until a customer has the wrong unit. Rates are in her head. Late fees get argued on WhatsApp. Ravi, her operations lead, keeps a shared sheet with a "status" column that nobody trusts. When a client's employee says "my charger stopped working", the message arrives on a personal phone, gets forwarded twice, and turns into a sticky note. A laptop goes to a repair shop on a bike with "ready by Friday". Three weeks later nobody knows who has it, what was promised, or whether the "fixed" laptop was ever checked before it went out again. At month end Priya rebuilds invoices in Tally by hand. Handover photos are in someone's gallery. When a customer disputes damage, she has no proof. She can't tell how many laptops are earning rent today without phoning the warehouse.

**After.** Priya opens Home at 8:30. She sees how many units are out, available and late, what is waiting for her decision, and what quietly went wrong overnight. Each of those has one button. Every laptop has a QR label and one record: its state, who holds it, what happens next, and its full history with photos. Arjun scans the unit out in a basement with no signal. His phone says "Queued", then "Synced", and the client's employee taps a link to confirm receipt. When the charger fails, the employee scans the sticker and types two lines in Telugu-English. AI turns that into a proposed REPLACE for that exact unit, and Ravi accepts it in one tap. Priya approves the swap. Only then is a replacement reserved. Nobody was promised a date that nobody confirmed. The repair shop gets one link and uploads its proof, but its "done" is only a claim until the laptop is back, inspected and verified. Deposits, late fees and payments are previewed before anyone approves them, and they are never edited after the fact. The monthly invoice comes out of the same records. Priya's staff use the app in their own language. Her business runs the same way when she is not in the room.

**What changed is not "more software". It is fewer places to look, and one source of truth for every unit and every rupee.**

## 3. Who it is for, and who it is not for

| For (ideal customer, PRD §2.2) | Not for |
|---|---|
| Independent **B2B** rental businesses in India renting laptops, desktops, monitors and accessories to companies for their employees | Consumer or peer-to-peer rental, public marketplaces, property management (PRD §1.4) |
| Fleets of about **100–1,000 serialized units** (HYPOTHESIS) | Enterprises that need an implementation partner, custom integrations or bespoke workflows from day one |
| Recurring business rentals, plus delivery, swaps, repairs and returns | Operators who only want the cheapest inventory list or a billing tool (PRD §7.3 risk 1) |
| Owners and operations heads who buy self-serve, without a sales call (PRD §7.2) | Businesses that need GPS tracking, remote lock or employee monitoring (guardrails §1) |
| Teams of 1–10 staff working across web (office) and mobile (warehouse and field) | Cameras, AV and tools rental before P2 (CFG-04) |

**Users inside one customer:** owner, operations, warehouse, technician (FND-02). **Outside parties** (client employees, client admins, repair vendors) never install an app or create an account. They use scoped links (PRD §1.4, invariant 10).

## 4. The three product pillars

| Pillar | Promise to the operator | Where it lives |
|---|---|---|
| **1. Know every unit** | One record per serialized device. No double booking. Custody comes from verified movements. "Available" means ready, not just "in the building". | asset-catalog, rental-golden-path, search-and-history, home-and-reports |
| **2. Act with proof** | Every piece of work is a typed Smart Action on a real asset or rental: DELIVER, COLLECT, RETURN, INSPECT, REPAIR, REPLACE, EXTEND. It completes only with the required evidence. It is never a ticket. | smart-actions, evidence-video-ai, service-and-replacement, extensions, vendors, secure-links |
| **3. Money that reconciles** | Rates, deposits, charges and payments live in one append-only ledger. Every change is previewed before approval and is corrected only by a new entry. Invoices come from the same records. | rental-finance, rental-golden-path (deposits), payments-and-tax-invoices (when promoted) |

AI is **not** a fourth pillar. It is how the three pillars get cheaper to run: it turns free text into typed proposals and flags evidence for review (ai-intake, evidence-video-ai).

## 5. Product principles

Each principle restates an existing invariant, guardrail or founder decision. None is new.

1. **Serials, not counts.** A unit is one physical device with one record. Availability means the right state, no date conflict and readiness passed (PRD §5.1 #1–2, AST-02, AST-08).
2. **Proof at the physical moment.** Capture evidence at handover, receipt and inspection, not later in the back office (PRD §3.4, §5.1 #3, guardrails §4).
3. **Typed actions, never tickets.** Work is one of seven Smart Actions tied to an asset or rental. No ticket, task, board, comment thread, inbox or chat (guardrails §2.1, PRD §4.13).
4. **AI proposes, people commit.** AI may classify, extract, summarize and flag. It never commits money, inventory, dates or liability (PRD §6.3, AGENTS.md).
5. **Money and custody are append-only.** Corrections are new events or reversals with a reason. Nothing is edited in place (PRD §5.1 #3, #9).
6. **Approval is not execution.** A proposal allocates nothing until it is authorized, and a vendor's "done" is only a claim until it is verified internally (PRD §5.1 #4–5).
7. **Never lie about state.** The screen always shows whether a change is queued, synced, rejected or in conflict. A queued custody change is never shown as confirmed (PRD §3.4, §9.4, commands-and-sync).
8. **The manual path always works.** QR is a speed path, AI is a helper, and both have a first-class manual fallback (PRD §3.4, AI-04).
9. **Scoped by default.** One organization's data never reaches another's. Outsiders get expiring, revocable links scoped to one record, not portals (PRD §5.1 #10, §9.2).
10. **Their language, one meaning.** Everyone works in their own language. The stored meaning, numbers and legal text stay language-neutral, and a human confirms critical facts (H-24, guardrails §5).
11. **Opinionated for IT rental, not configurable for everything.** Fixed types, fixed approval points and fixed notice wording. No form, workflow, template or automation builders (PRD §2.5, the RESHAPE verdicts in the outlines).
12. **Self-serve first.** A stranger can reach a first real rental without a call (FND-03, PRD §7.2).

## 6. Where it goes: years 1–3 as outcomes

| Horizon | Phase | Outcome (what is true for operators) | Evidence needed to move on (PRD §8.2) |
|---|---|---|---|
| **Year 1** | P0 → sellable v1 | A stranger with 100–1,000 laptops finds Gearlivo, moves off spreadsheets within a week without a call, runs every rental with proof, bills monthly and pays us. First comes the 8-week cut, then ₹20k a month net within 2 months of launch. Within the year the founder works toward about **40 paying orgs and ₹1 lakh MRR** (see §8). | Real-device flow passes every PRD §5.2 scenario with no manual DB changes. Independent paying businesses use verified workflows week after week. |
| **Year 2** | P1, promoted one outline at a time | Operators stop chasing. Reminders arrive on the channel people read. Customers pay through a link. Invoices reach Tally without retyping. Large clients see their own fleet. Staff time per rental goes down, and Growth plans and add-ons grow revenue per org. If B1 clears, rental conversations and the AI receptionist become possible (H-23). | Each outline's own §8 promotion criteria, met with data from paying orgs. |
| **Year 3** | P2 | Multi-location operators run branches in one workspace. Owners decide which models to buy, which units to retire and which vendors to drop, using Gearlivo data. Adjacent categories (AV, cameras, tools) and a booking storefront open new segments. | Retention and expansion justify the deeper scope (PRD §8.2). |

## 7. What we will never be

The first six items are the employer non-overlap rules (guardrails §2.1). They are hard rules, not preferences.

1. **Never a ticketing or helpdesk tool.** No ticket object, ticket queue, SLA engine, escalation tree or customer helpdesk portal.
2. **Never a task manager.** No to-dos, task lists, kanban, boards, project or checklist builders, and no "assign anything to anyone".
3. **Never team chat.** No staff-to-staff messages, channels, @mentions, DMs or comment threads on records.
4. **Never an email product.** No inbox, threads, email-to-request intake, email parsing, shared mailboxes or email template editor. System email is outbound OTP and transactional notices only.
5. **Never a general inbox.** No conversation that is not bound to one rental, asset or action. (The two H-23 features, rental conversations and the AI receptionist, are bound to a record and stay IP-gated until B1 passes.)
6. **Never a marketing-message tool.** No campaigns, promotions or drip sequences through the product (RCH-K07).
7. **Never surveillance.** No GPS tracking, device monitoring or remote locking. "Tracking" means custody and status (guardrails §1).
8. **Never accounting or tax-filing software.** No chart of accounts, GST filing or payroll. External accounting stays the statutory book (PRD §1.4, FIN-08).
9. **Never a marketplace.** No cross-business public rental marketplace or peer-to-peer network (PRD §1.4).
10. **Never an AI that decides.** AI never charges, refunds, assigns liability, promises dates or pretends to be human (PRD §6.3).
11. **Never a builder.** No workflow, form, report, website or automation builder.

## 8. How we will know it works

### 8.1 Founder business goals (added Wave 7)

> **First milestone (M2):** ₹20,000 a month **net** (MRR minus running costs) within 2 months of launching the 8-week cut (mid-January 2027 (re-planned 2026-12-03, founder)); the date is to re-date (was about 2027-02-28). That is roughly **12–20 paying orgs**, depending on running costs ([launch-scope §7.4](launch-scope.md#74-paying-orgs-needed-for-20000-net)).
>
> **Later goal (M3):** ₹1,00,000 monthly recurring revenue (MRR) from paying operators.

- MRR is counted **excluding GST and gateway fees**, and annual plans count as one-twelfth per month.
- At the HYPOTHESIS prices in PRD §7.1, ₹1L MRR means about **40 paying orgs** at a 60% Starter / 40% Growth mix. The range is 25 orgs if all are on Growth and 67 if all are on Starter ([launch-scope §5.4](launch-scope.md#54-what-1-lakh-mrr-implies)). The marketing review owns the funnel maths.
- This goal sits **next to** the north star, not above it. Revenue without verified workflows would mean we sold a spreadsheet replacement, and PRD §7.3 says that market is cheap and crowded.

### 8.2 North star (PRD §8.1)

> **Verified rental lifecycle events per active organization per month:** dispatches, returns, inspections, swaps and completed Smart Actions recorded with verified asset and custody state, and **not** later corrected by a manual reconciliation (a reversal with an error reason, a `manual` custody correction, or an import revert) within 30 days.

It counts real work done right. It grows when operators use Gearlivo more and when the data stays trustworthy.

### 8.3 Five supporting metrics

Chosen from the eight measures in PRD §8.1. The other three (return timeliness, asset utilization, automation assistance) are **customer-value metrics**. We report them to operators and use them in marketing proof. Each metric excludes demo workspaces (ONB-012).

| # | Metric | Definition | Why this one |
|---|---|---|---|
| 1 | **Activation** | Share of new non-demo workspaces that import or create assets **and** complete a first handover by a method other than `opening_balance`, within 14 days of signup (ONB-004, ONB-OQ-04) | Shows that self-serve works without calls |
| 2 | **Weekly business activity** | Orgs with at least one real rental or Smart Action event in a rolling 7 days, divided by paying plus trialling orgs | Shows that operators come back |
| 3 | **Verified handover rate** | Dispatch and return events with the required scan, evidence and acknowledgement, divided by all eligible dispatch and return events | Shows that the proof promise holds in the field (PRD §7.3 risk 4) |
| 4 | **Action completion rate** | Approved Smart Actions completed with required proof, divided by approved actions, excluding cancellations | Shows that the "action to outcome" wedge works (PRD §1.2) |
| 5 | **Paid conversion and retention** | Trial to paid within 30 days; monthly logo retention; net MRR retention, net of refunds | Ties the product to the ₹1L MRR goal |

The founder reviews these monthly. Measuring them requires the telemetry proposed as BIZ-17 and BIZ-18 in [prd-addendum-proposal.md](prd-addendum-proposal.md).
