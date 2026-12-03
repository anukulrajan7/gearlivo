# CTO review: is the spec set buildable into a sellable product?

- **Wave:** 7 (strategy review)
- **Author role:** CTO reviewer
- **Date:** 2026-10-29
- **Scope:** technical only. Vision, pricing, positioning and GTM belong to the PM and Marketing reviews.
- **Timing update:** the founder now targets launch in mid-January 2027 (re-planned 2026-12-03, founder); the original target was 2026-12-29 (superseded 2026-12-03). See **§8** for the 8-week v0 plan. §5 stays the plan for the full architecture.
- **Status:** Input to the Wave 7 integrator synthesis. **Every recommendation here is a recommendation. The founder decides.**
- **Read:** the programme files, architecture and all ADRs, standards README, PRD, guardrails, and §1/§2/§4/§8 of ten specs.

---

## 1. Verdict

**With gaps.** A stranger can **sign up** (WSP-001..006) and **use** the product, because the operations core is specified in unusual depth. A stranger **cannot pay**, and the founder cannot **run the product as a business**. No spec owns subscription billing, platform operations, legal acceptance or the data lifecycle.

The bigger problem is size, not gaps. As written, P0 is not buildable by one part-time developer in a reasonable time.

**The 5 biggest reasons**

| # | Reason | Evidence |
|---|---|---|
| 1 | **Nobody can pay Gearlivo.** There are no plans, trials, entitlements, invoices to the operator or cancel flow. The spec set itself puts this out of scope. | workspace-and-team §2: "Billing for the Gearlivo subscription → not in product scope yet"; WSP-OQ-07 defers plan limits; AVR-OQ-11 waits on "plan limits later" |
| 2 | **P0 is too big for a solo part-time builder.** It has about 1,000 requirements across 19 full specs, 174 commands, 7 languages everywhere, resumable video, two AI pipelines and on-device Indic search. At ~12 hours a week that is years of work, not months (see §5). | REVIEW-GUIDE §1; H-24; ADR-0013/0014/0017/0018 |
| 3 | **There is no platform-operator surface.** The founder cannot look up a tenant, help a customer with consent, suspend abuse or override a plan. ADR-0006 says `app_user` has no `BYPASSRLS`, so today the only way in would be raw database access with no audit trail. | ADR-0006; ARCHITECTURE §5.2 |
| 4 | **Legal and data-lifecycle surfaces are missing.** There is no record of Terms/Privacy/DPA acceptance and no account deletion (Google Play requires it). There is no "close workspace → export → delete" flow. DPDP processor duties are not mapped. Retention rules are spread across five OQs. | CUR-034, CUR-OQ-04, EVD-OQ-06, NTF-OQ-06, CMD-013; SHL-OQ-08 (privacy page has no owner) |
| 5 | **We can't measure or price safely.** Every spec lists §6.9 funnel events, but nothing collects them. There is no cost model, which PRD §9.3 #8 requires. The default AI quota (200 checks/month, EVD-OQ-14) could cost a large share of the Starter price. Separation of duties also blocks the smallest customers: a solo owner can never approve a deposit deduction (WSP-023/024, SA-OQ-01). | PRD §7.2, §8.1, §9.3 #8; ONB §6.9; SAT-068 |

---

## 2. Sellability gaps (technical)

Severity: **Blocker** = can't take money from a stranger or pass store or legal review without it. **First-paid** = needed before the first paying customer, but a manual version is fine. **Later** = after product-market signal.

| Area | Owner today | Severity | Should own it |
|---|---|---|---|
| **Gearlivo subscription billing**: plans, trial, entitlements and limits, GST invoice to the operator, payment collection, dunning, cancel, export | **GAP.** WSP §2 excludes it; WSP-OQ-07 and AVR-OQ-11 defer limits. rental-finance and payments-and-tax-invoices cover the *operator's* customers, not Gearlivo's own revenue. | **Blocker** (the entitlement model and org lifecycle states). **First-paid** (collection can be manual). | **New `platform-billing-and-plans`.** Choosing a payment gateway needs a new ADR. |
| **Signup, trial, demo workspace (H-14)** | Partly. Signup: WSP-001..006, WSP-035. Demo: ONB-007..012. **Trial state, trial expiry and conversion: GAP.** | **Blocker** | Amend **workspace-and-team** with org lifecycle states (`trial`, `active`, `past_due`, `read_only`, `closed`). Billing rules live in platform-billing. |
| **Platform / super-admin and support console**: tenant lookup, consented support access with audit, plan overrides, abuse | **GAP** | **First-paid.** A break-glass runbook is enough at first, but support access must be specified before any real tenant data exists. | **New `platform-admin-and-support`.** Needs a **new ADR** for the operator access model, because it changes the ADR-0006 enforcement layers. |
| **Product telemetry** (PRD §7.2 funnel, §8.1 north star), separate from operator insights | **GAP.** The events are listed in each spec's §6.9, but there is no pipeline, catalogue, storage, retention or PII rule. SHL-037 bans third-party scripts on link pages. | **First-paid.** You can't tell whether activation works without it. | **New `product-telemetry`.** First-party events in Postgres (a separate schema with no PII) need no new service. A hosted analytics tool would need an ADR. |
| **Backups, restore drills, DR, RPO/RTO** | Partly. ADR-0011 sets RPO ≈ 1 min and RTO ≤ 2 h; ARCHITECTURE §5.4 sets monthly drills. **GAP:** no runbook, and no restore for a single tenant (point-in-time restore replaces the whole cluster). R2 evidence has no second copy. PowerSync bucket storage has no recovery path. | **Blocker** (one drill done before the first paid customer) | **New `platform-operations-and-trust`**, plus an **ADR-0011 amendment** if the targets change |
| **Uptime and status page** | **GAP.** PRD §9.4 asks for "an explicit availability objective". ADR-0011 has uptime checks but no SLO and no status page. | **First-paid** | platform-operations-and-trust. Use a hosted status page; it needs no ADR because it holds no product data. |
| **Data residency (India) and DPDP** | Partly. Mumbai hosting (ADR-0011); erasure by pseudonymisation (CUR-034); AI provider region is still open (ADR-0017 §7). **GAP:** Gearlivo's role (processor for operators' end users, fiduciary for its own users), DPA, rights-request flow, breach notice, one retention schedule, deletion on cancel. | **Blocker** for the DPA and deletion on cancel. **First-paid** for the rest. | **New `privacy-terms-and-data-lifecycle`** |
| **Security trust posture**: security page, pen-test, secrets, SSO later | Partly. The controls are strong (ARCHITECTURE §9, STD-SEC). **GAP:** no public security page, no vulnerability-disclosure address, no pen-test plan, no secrets-rotation runbook. SSO is a P1 question (WSP-OQ-01). | **First-paid** for the page and disclosure address. **Later** for the pen-test and SSO. | platform-operations-and-trust |
| **Email/SMS deliverability (DLT)** | Partly. Email: NTF-016 (SPF/DKIM/DMARC, one shared sending subdomain), NTF-025/026 bounces and complaints. SMS/WhatsApp: deferred to RCH plus DLT. **GAP:** shared sender reputation across tenants, a fallback provider for sign-in OTP, and volume limits per tenant. | **First-paid.** Sign-in is email-only, so an email outage locks everyone out. | Amend **notifications** (platform deliverability section). SMS waits for RCH promotion. |
| **Rate limits and abuse controls** | Partly. WSP-003 (OTP), LNK-036 (links), CMD-025 (commands), SVC-013 (public report page). **GAP:** no single catalogue; nothing covers signup or demo spam, invite email abuse, storage abuse or a tenant sending at volume. | **First-paid** | Amend **commands-and-sync** (one rate-limit catalogue). Abuse actions go to platform-admin. |
| **Cost per tenant** | **GAP.** PRD §9.3 #8 requires "estimated monthly costs at three usage levels". | **First-paid** (needed before prices are fixed) | New architecture doc `docs/architecture/COST-MODEL.md`. The estimate below is a starting point. |
| **Mobile release process**: stores, minimum supported version | Partly. The update-required screen and `min_app_version` exist (SHL-029); CMD-024 accepts the current and previous `schema_version`; ADR-0007 has no OTA. **GAP:** store accounts, testing tracks, staged rollout, version-support policy, Data safety form. | **Blocker** for listing on Play | **New `mobile-release-and-versioning`** |
| **Support tooling and in-app help** | **GAP** (only the help-menu entry in ONB-006) | **First-paid** | platform-admin-and-support. It must not become a ticket object (guardrails §2.1); see §6. |
| **Terms/Privacy/DPA as product surfaces**: acceptance records, versioning | **GAP.** Rental *contract* terms are versioned (GP-035/036), but Gearlivo's own Terms are not. The link-page privacy link has no owner (SHL-OQ-08). | **Blocker** | privacy-terms-and-data-lifecycle |

### 2.1 Facts checked on the web (only pages I opened)

- **Google Play testing gate:** a personal developer account created after 13 Nov 2023 must run a closed test with **at least 12 testers opted in for 14 consecutive days** before it can apply for production. This adds calendar time to the launch plan. ([Play Console Help: app testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465))
- **Google Play account deletion:** an app that lets users create accounts must offer **an in-app path and a web link** to delete the account and its data. ([Play Console Help: account deletion](https://support.google.com/googleplay/android-developer/answer/13327111)) No spec covers this today. Check Apple's equivalent rule before any iOS release.
- **DPDP Rules 2025:** notified November 2025 and phased in. Most duties start 18 months after publication: notices, security safeguards, breach notification and retention. Breach duties: tell affected users promptly, tell the Board immediately, and file a detailed report within 72 hours. Contracts with data processors must include security clauses. ([Storyboard18 summary](https://www.storyboard18.com/digital/breaking-govt-notifies-final-dpdp-rules-sets-staggered-rollout-with-key-obligations-for-data-fiduciaries-84201.htm)) This is a secondary source; confirm against the Gazette text. **This is not legal advice.**
- **R2 pricing:** Standard storage $0.015/GB-month, Infrequent Access $0.01/GB-month, egress free, 10 GB-month free. ([Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/))

### 2.2 Cost per tenant (order of magnitude)

**Assumptions:**
- ₹85 to the dollar.
- 60% utilisation, average rental of 3 months.
- One video per handover, return or inspection, about 40 MB at 720p and about 2 minutes (EVD-OQ-01/02), plus 6 photos at about 0.3 MB each.
- Evidence kept until rental completion + 3 years (EVD-OQ-06).
- Intake costs ≤ ₹0.50 (ADR-0017 §7 target).
- AI condition check **₹2–5 per run.** This is unverified, and the spike owns the real number.
- Email is cheap at these volumes.
- WhatsApp and SMS are P1, at roughly ₹0.1–0.3 per message. Unverified.

| Monthly, per tenant | Starter (~150 assets) | Growth (~1,000 assets) |
|---|---|---|
| Evidence events | ~70 | ~470 |
| New storage | ~3 GB | ~20 GB |
| Storage at steady state (about 3 years in) | ~120 GB → **~₹150** | ~750 GB → **~₹950** (~₹650 on Infrequent Access) |
| AI intake (50 / 300 intakes) | ~₹25 | ~₹150 |
| AI condition checks at the default quota of 200 | **₹400–1,000** | **₹400–1,000** |
| Email | < ₹50 | < ₹100 |
| WhatsApp/SMS (P1, 300 / 2,000 messages) | ₹30–90 | ₹200–600 |
| Gateway fee on the subscription (~2%) | ~₹30 | ~₹80 |
| Share of fixed infra (2 Mumbai VPS + Sentry + Resend, ~₹8–15k/month) | ₹1,000+ at 10 tenants; ₹100 at 100 | same |

**Takeaways:** make the AI quota depend on the plan (a flat 200 can eat half of a ₹1,499 Starter plan). Move old evidence to Infrequent Access. Until about 30 tenants, the real costs are fixed infra and support time.

---

## 3. Cross-spec risks (15)

| # | Risk | Cited |
|---|---|---|
| 1 | **A solo owner gets stuck.** Deposit adjustment is always on, and the proposer can never approve. An org with one person can never deduct a deposit, and is blocked on extensions and cancellations if those approval points are on. Starter has "up to 3 users", and many targets are 1–2 people. | WSP-023, WSP-024, GP-031, EXN-042, GP-OQ-08, SA-OQ-01, SAT-068, PPU-OQ-07 |
| 2 | **Owner of `return.request` is contested.** LNK-OQ-09 says extensions. Queue #51 says rental-golden-path. | LNK-OQ-09, INTEGRATION-QUEUE #51 |
| 3 | **Language scope contradicts itself.** H-24 says seven languages "everywhere". GP-OQ-14 says the contract PDF is English-only in P0. RF-047 requires human-translated legal text per locale, with an English fallback. ADR-0016's context still says "P0 ships an English UI". | H-24, GP-OQ-14, RF-047, RF-OQ-08, ADR-0016 |
| 4 | **QR domain is printed before it is cleared.** Labels encode `https://<domain>/q/<code>` for good. The trademark and domain check is still open, so a rename means reprinting every customer's labels. | H-12, CAT-027, decision-log blocking questions |
| 5 | **Idempotency lookup runs before `can()`.** A replay could return another actor's stored result. AGENTS.md lists `can()` first, so the two orders disagree. | CMD-008, STD-OQ-04, standards point 1, AGENTS.md |
| 6 | **The version window is too narrow without OTA.** The server accepts only the current and previous `schema_version`. With store review and users who don't update, two quick releases block old phones. Nothing owns the version policy. | CMD-024, SHL-029, ADR-0007, STD-OQ-08 |
| 7 | **Retention rules conflict, and none covers cancel.** Evidence is kept 3 years after completion, delivery logs 24 months, `command_log` ≥ 72 h + 7 days. Erasure is by pseudonymisation. When a tenant cancels, which one wins? | EVD-OQ-06, NTF-OQ-06, CMD-013, CUR-034 |
| 8 | **No single-tenant restore.** Point-in-time restore is cluster-wide. Recovering one tenant's mistake means restoring to a side copy and replaying by hand. Import revert (void) helps only for imports. | ADR-0011, ARCHITECTURE §5.4, ONB revert |
| 9 | **One replication slot can stop every tenant.** If PowerSync lag fills the disk, the database stops. The alert exists, but no runbook says who answers it while the founder is at his job. | ARCHITECTURE §5.4, ADR-0004 |
| 10 | **Shared email reputation; email-only sign-in.** All tenants send from one subdomain. One tenant's bounces or complaints hurt everyone's OTP mail. There is no second login factor or provider. | NTF-016, NTF-025/026, WSP-001, WSP-OQ-01 |
| 11 | **Presence ships without a use.** WebSocket presence ("Ravi is viewing") is in the P0 shell, and the ADR-0008 review question ("should WS ship in P0 at all?") is still open. It adds a stateful channel for no sales value. | SHL-033/034, ADR-0008 |
| 12 | **Four specs are too big for one slice.** design-system (~100 requirements), ai-intake (~100), search-and-history (~88, including on-device FTS for 7 scripts) and extensions (~84). Each needs a v1 subset. | spec requirement counts; spike list |
| 13 | **Video is in the core loop but its ADR is Proposed.** It needs a native background-upload module on RN CLI, and the golden path depends on evidence-video-ai. Photos (ADR-0009, Accepted) are enough for v1. | ADR-0013, EVD-003..011, GP depends on EVD |
| 14 | **Telemetry is listed but has no owner.** Every spec defines §6.9 events. SHL-037 bans third-party analytics on link pages, so collection must be first-party, and no spec says how. Activation (ONB-004) can't be reported. | ONB §6.9, SHL-037, PRD §8.1 |
| 15 | **There is no route for platform data.** ADR-0006 enforces every query through org RLS. Billing, plans and support grants are cross-tenant platform data, and no ADR says where they live or which role reads them. | ADR-0006, ARCHITECTURE §4 (`platform` schema holds only outbox, command_log, audit_log) |

---

## 4. Blockers and points to confirm (recommendations; the founder decides)

### B1: Employment/IP check (legal; not mine to decide)

**Impact:** it gates all code, including spikes in my view, because spike code is still written by the founder. It also gates rental-messaging and ai-voice-receptionist (H-23). If the clause gives the employer rights over side projects or bars competing work, every founder-week in §5 is at risk. Do it first: it is the cheapest item on the plan and has the largest downside. Do the **trademark/domain check** at the same time (risk #4).

### B2: ADR-0001 review question

I am not answering it. **Why it matters:**
- The no-double-booking guarantee is the product's headline invariant, and the first build slice exists to prove it.
- When a `23P01` or a false conflict on back-to-back rentals turns up in production, the founder must debug it alone, at night, with no one to ask.
- The same reasoning applies to extensions into the next renter's range (§5.2 #9) and to every future write path, including bulk import.
- If the founder can't explain it, he can't review an AI agent's code that touches it.

### B3: Spikes

| Spike | Recommendation | Tradeoff |
|---|---|---|
| **New: `walking-skeleton`** (Better Auth → PowerSync JWT/JWKS → RLS → one offline command → result syncs back; two-org leak test) | **Do first, after B1.** It is missing from the list, and it is the riskiest integration. | 2–3 founder-weeks before any feature. It de-risks ADR-0004/0006 together. |
| `rn-reusables-cli` | **Do second.** It blocks all mobile UI. Time-box to 2 founder-weeks, then take the written fallback. | The fallback (our own wrappers over `@rn-primitives`) costs more UI work but removes the risk. |
| `rn-multipart-upload` | **Defer until after v1.** Ship photos via single presigned PUT (ADR-0009). | Operators who already film videos lose that in v1. |
| `ai-condition-compare` | **Defer** until after the first paid customer | Manual inspection is the fallback anyway (AI-04). |
| `ai-intake-eval` | **Defer** unless PM/Marketing say AI intake is what sells. Then do English + Hindi only. | Manual action creation covers the job. |
| `indic-language-eval` | **Defer** | Ties in with question 5. |
| FTS5 trigram + Indic | **Defer.** v1 search: serials, IDs and Latin names through indexed local SQLite. | Names in Indian scripts won't match well in v1. |

### Code standards: points to confirm 1–5

| # | Recommendation | Tradeoff |
|---|---|---|
| 1 | Keep the idempotency lookup early, but key it `(org_id, command_id)`. Return the stored result **only if `actor_id` matches**; otherwise reject without revealing anything (STD-OQ-04). Then align the AGENTS.md and CMD-008 wording. | A retry after the actor's permission is revoked still gets its earlier result. That's correct, because it was committed while allowed. |
| 2 | Agree: the batch endpoint returns 2xx with per-command results. | Clients parse each result. A whole-batch 4xx would wedge the upload queue. |
| 3 | Agree: ESLint boundaries + dependency-cruiser enforce the rules; `turbo boundaries` is informational. | Two tools to configure, but neither is experimental. |
| 4 | Agree: a concurrent duplicate gets the stored result. Implement it by inserting the `command_log` row first, so the second request blocks until the first commits. | Slight extra wait on a race. Record the deliberate difference from the IETF draft. |
| 5 | Agree: keep explicit memoization for selectors. | A little boilerplate, and selectors stay testable without React. |

**Other ADRs (recommendation):**
- Accept ADR-0016 with the language scope from question 5.
- Accept ADR-0015 after its spike.
- Keep 0013, 0014, 0017 and 0018 Proposed and outside v1.
- Answer the ADR-0004 and ADR-0008 review questions as learning exercises. Like B2, I don't answer them.

---

## 5. Build plan to the first paid customer

**Assumptions:**
- 1 **founder-week (fw) = ~12 focused hours** next to a full-time job, with AI coding help, tests first, using the spec-driven loop.
- Android + web admin + link pages. iOS comes later (question 1).
- English UI, with i18n wiring from day one.
- Photos only; AI off.
- Estimates are ±40%.

| # | Slice | Specs and requirement subsets | fw |
|---|---|---|---|
| S0 | **Gates + walking skeleton** | B1, the B2 answer, the `walking-skeleton` and `rn-reusables-cli` spikes. Infra on 2 VPS, CI, migrations as `migrator`, enforcement scripts (STD-OQ-10), pgBackRest + **first restore drill** | 7–9 |
| S1 | **Identity and frame** | commands-and-sync (CMD-001..033, outbox UI without presence). workspace-and-team (sign-in, workspace, invites, 4 fixed roles, settings, Appendix A keys for v1 only). app-shell (navigation, offline, update-required; **no presence**). design-system (tokens + only the composites v1 screens use) | 10–13 |
| S2 | **Inventory and customers** | asset-catalog (models, units, states, QR labels, scan). customers (customer, recipient, verified email contact). onboarding-and-import (CSV assets + customers, preflight, dry run, commit, revert; opening handover H-15; checklist) | 8–10 |
| S3 | **Golden path** | rental-golden-path: draft, reserve (exclusion constraint), handover with photos + checklist + on-device signature, return, accessory reconciliation, inspection/quarantine, deposit record/release, due list, contract PDF (English). smart-actions: DELIVER, COLLECT, RETURN, INSPECT only. secure-links: `handover_ack` only | 13–16 |
| S4 | **Money and extend** | rental-finance: price policies, rent from start date (H-25), charges propose/approve, manual payments, balance, draft invoice PDF. extensions: amend end date with price delta and conflict check only | 9–11 |
| S5 | **Notices and home** | notifications: email, the 3 GP notices + overdue + OTP/invite, delivery log, retry. home-and-reports: counts, due/overdue, approvals, CSV export | 5–7 |
| S6 | **Sellability** | The new specs from §6: org lifecycle + trial + plan limits (enforced), Terms/Privacy acceptance, account and workspace deletion, workspace export (DXI subset), first-party telemetry, support-access grant + platform console (read-only), status page, security page | 7–9 |
| S7 | **Launch hardening** | §5.2 scenario suite, tenancy suite, E2E golden path (Playwright + Maestro), second restore drill, Play closed test (**14 days of calendar time, 12 testers**), Data safety form | 4–6 |
| | **Total** | | **63–81 fw ≈ 14–19 months** at one fw per calendar week |

**Cut from v1 (rebuild after the first paid customers):**
- Video and AI condition comparison
- AI intake
- Seven languages (English first)
- On-device Indic search
- Presence
- Full service-and-replacement and vendors (record a REPAIR as an internal action without vendor links)
- REPLACE/swap
- iOS
- Link acknowledgement for every purpose except `handover_ack`
  *Superseded 2026-12-01 (founder decision H-34, docs/specs/PLAN.md): secure links stay in v1 for `handover_ack` only.*
- Demo workspace (see below)

**Fake or do by hand at first (concierge):**
- **Onboarding:** the founder runs the import with the operator on a screen share, using the real import tool.
- **Billing:** a GST invoice from the founder's accounting tool, paid by UPI or bank transfer. In-product: plan state and limits only.
- **Dunning:** a manual reminder. The org moves to `read_only` by hand from the console.
- **Support:** a phone or WhatsApp business number outside the product, plus "Copy diagnostics" in the app.
- **Status page:** a hosted service.
- **Demo:** the existing prototype walkthrough or a public demo video replaces ONB-007 until S6+.
- **Break-glass writes:** a written, logged runbook, not a UI.

---

## 6. Spec work list for Wave 7

| # | Spec | Kind | Priority | Scope |
|---|---|---|---|---|
| 1 | `platform-billing-and-plans` | New | **Blocker** | Plans as data (Starter, Growth, custom) with **entitlements**: assets, users, AI checks, storage, notice volume. Enforcement points: invite, asset create, import, AI gate, with clear `PLAN_LIMIT` errors. Trial (length, what is unlocked, conversion). **Org lifecycle states and their effects:** `trial → active → past_due → read_only → closed → deleted`. Read-only still allows returns and exports, so custody is never trapped. Subscription invoices to the operator (GST fields, numbering): manual-first, and the gateway later through a **new ADR**. Cancel → export → deletion schedule. Must state that it is separate from rental-finance (the operator's own money) and lives in a platform schema (see #3's ADR). |
| 2 | `privacy-terms-and-data-lifecycle` | New | **Blocker** | Versioned Terms, Privacy and DPA; acceptance records (who, version, time, IP) at signup and on change. Gearlivo's DPDP roles (processor for operators' recipients, fiduciary for its own users). Rights requests through the CUR-034 procedure. One **retention schedule** that resolves EVD-OQ-06, NTF-OQ-06, CMD-013 and CUR-OQ-04. Deletion on workspace close with warnings. Account deletion in the app and on the web (Play rule). Breach-notice runbook. Data residency statement (Mumbai; AI providers in-region or none). Owner of the link-page privacy page (SHL-OQ-08). Needs legal review before Approved. |
| 3 | `platform-admin-and-support` | New, plus a **new ADR** (platform operator access) | **First-paid** | A separate platform-operator identity (not an org role). Tenant lookup (metadata and usage only). **Owner-granted, time-boxed, read-only support access**, written to the tenant's own audit log and shown to the owner. Plan overrides, suspend for abuse, a viewer for the telemetry funnel. In-app help: static help pages, contextual "Learn more", "Copy diagnostics" (app version, org ref, recent error codes, outbox count), and a support contact **outside the product**. **No support ticket object, no in-product inbox or chat** (guardrails §2.1). The ADR must say how platform tables sit outside org RLS without giving `app_user` `BYPASSRLS`. |
| 4 | `product-telemetry` | New | **First-party in-product version: First-paid** | One event catalogue merged from every spec's §6.9. First-party ingestion (an `analytics` schema with no personal data, and demo orgs excluded per ONB-012). Definitions of activation, weekly activity and the **north-star** metric (PRD §8.1), computed server-side from domain events where possible. Anonymous marketing-site events stay separate. Retention period. Opt-out stance. A hosted tool needs an ADR. |
| 5 | `platform-operations-and-trust` | New, plus an ADR-0011 amendment | **Blocker** for backup/restore; **First-paid** for the rest | Backup and restore runbooks, a monthly drill log, **single-tenant recovery procedure**, R2 evidence protection (versioning or a second bucket), PowerSync recovery. SLO (proposed 99.5% monthly) and a status page. Incident process for a founder with a day job (alert routing, what can wait until evening). Secrets inventory and rotation. Security page, `security.txt`, pen-test before scale. SSO as a P1 placeholder. |
| 6 | `mobile-release-and-versioning` | New | **Blocker** for the Play listing | Store accounts and the closed-testing gate. Tracks (internal → closed → production) and staged rollout. Signing keys. Crash-free gate (Sentry). **Version-support policy**: how long an old app works, how it ties to CMD-024 `schema_version` and STD-OQ-08 expand/contract, and when `min_app_version` moves. Data safety form. iOS later. |
| 7 | `workspace-and-team` | Amend | **Blocker** | Org lifecycle hooks, trial at creation, Terms acceptance in WSP-006, account deletion, plan-limit checks on invite (WSP-OQ-07). **Solo-owner rule** (question 4). Queue #57 (new keys off for custom roles). |
| 8 | All P0 specs (integrator) | Amend | **Blocker** | Tag each requirement `v1` or `v1.x` per §5. A spec can be Approved for its v1 subset only. Without this, the spec gate effectively requires all ~1,000 requirements. |
| 9 | `commands-and-sync` | Amend | **First-paid** | A single rate-limit and abuse catalogue (signup, demo, invites, uploads, exports); the `PLAN_LIMIT` and `ORG_READ_ONLY` errors; the idempotency/`can()` order (point 1); queue #52. |
| 10 | `notifications` | Amend | **First-paid** | Platform deliverability: per-tenant volume caps, suppression lists, monitoring of the shared sender reputation, an OTP fallback provider (an ADR-0010 amendment). Platform notices to owners (trial ending, payment due, read-only, deletion warning). These are transactional and outbound only. |
| 11 | `data-export-and-integrations` | Promote the FND-07 part only | **First-paid** | Workspace export bundle (DXI-K01..04), needed for cancel and for trust. Tally and webhooks stay as an outline. |
| 12 | `docs/architecture/COST-MODEL.md` | New (architecture doc) | **First-paid** | Cost at three usage levels (PRD §9.3 #8), updated with spike numbers. Feeds the entitlements in #1. |
| 13 | rental-golden-path / extensions / secure-links | Amend | **First-paid** | Settle the `return.request` owner (risk #2). Settle the language scope of contracts and legal text (risk #3). |
| 14 | `reminders-and-channels` (DLT, WhatsApp) | Keep as outline | **Later** | Promote when customers ask for WhatsApp. DLT registration has lead time, so start the paperwork early. |

---

## 7. Open questions for the founder (each with a proposed default)

| # | Question | Proposed default |
|---|---|---|
| 1 | Is the mobile app Android-only at launch? | Yes. Android + web admin + link pages; iOS after ~5 paying orgs ask for it. |
| 2 | How is the Gearlivo subscription collected for the first customers? | Manually: a GST invoice from your accounting tool, paid by UPI/NEFT. The product enforces plan state and limits. A gateway, with an ADR, at ~10 paying orgs. |
| 3 | Approve a "v1 subset" model, so a spec can be Approved for part of its requirements? | Yes. Each requirement is tagged `v1` or `v1.x`. The gate checks only `v1` requirements for the first build. |
| 4 | Solo owner and separation of duties (SA-OQ-01): keep it strict, or allow a single-approver mode? | Allow it **only while the org has exactly one member who could approve**. The approval needs a mandatory reason, shows a visible "Self-approved" badge, and writes an audit flag. The mode ends automatically when a second approver joins. |
| 5 | Launch languages | English UI first, built i18n-ready. Hindi is the first added locale after launch. The other five follow demand. Contract and legal text English-only until a human translation is approved. |
| 6 | Video evidence in v1? | No. Photos only. Video in v1.x after `rn-multipart-upload`. |
| 7 | AI in v1? | Off at launch; manual paths only. AI intake (English + Hindi) is the first AI feature after the spike. Condition comparison comes later. AI quotas depend on the plan. |
| 8 | Trial and the end of a subscription | 14-day trial. Then `read_only` for 30 days (returns and exports still work). Then deletion warnings at 30, 7 and 1 days before deletion at 90 days. The evidence retention exception is set in spec #2. |
| 9 | Support access model | Owner-granted, 24-hour, read-only, and logged in the tenant's audit log. Writes happen only through a logged break-glass runbook, and the owner is told afterwards. |
| 10 | Where telemetry lives | A first-party `analytics` schema in the same Postgres with no personal data, read through SQL views. No new service and no ADR until volume demands it. |

---

## 8. 8-week launch plan (founder target added 2026-10-29)

**Target:** public launch in **mid-January 2027 (re-planned 2026-12-03, founder)** (originally 2026-12-29, superseded 2026-12-03), and **₹20,000/month net** of running costs by around **2027-02-28**. This overrides the timing in §5. §5 is still the right plan for the full architecture. This section is a thinner "v0" that comes before it.

**Hard gate:** **B1 (the employment/IP check) must be cleared before launch.** Book the review this week. Until it clears, every line of code is at risk (§4). If B1 is not clear by about 9 days before launch (to re-date), the launch moves. Run the trademark/domain check at the same time, before any QR label is printed (risk #4).

### 8.1 Is 8 weeks realistic?

**At ~12 hours a week: no. At ~25 hours a week, for a web-only, online-only v0: just possible, with no slack.**

| Work (v0 slice below) | Hours |
|---|---|
| Approve the v0 subsets, answer their OQs, write 2 ADR amendments (§8.2), B1 paperwork | 12–16 |
| Repo, CI, Postgres + RLS + Better Auth, command pipeline, deploy, pgBackRest, two-org tenancy test | 20–25 |
| Workspace, invites, roles (subset) | 12–15 |
| Models, units, states, QR label PDF, phone-browser scan | 15–20 |
| Customers and recipients | 6–8 |
| CSV import with preflight and dry run (no revert UI) | 15–20 |
| Rental: draft, reserve (exclusion constraint), handover, partial return, inspection, deposit, due/overdue list, contract PDF | 35–45 |
| Money: price policies, rent from start date, manual payments, balance, draft invoice PDF; extend end date with price delta | 20–25 |
| Home counts, the essential emails | 8–10 |
| Sellability surfaces (plan state, Terms acceptance, deletion request, privacy page, events table) | 8–12 |
| §5.2 tests for v0, restore drill, pilot fixes | 15–20 |
| **Total** | **~166–216 hours** |

- **At 12 h/week:** 14–18 weeks. That is a March 2027 launch, not December.
- **At 20 h/week:** 8–11 weeks.
- **At 25 h/week:** 7–9 weeks.

So 8 weeks needs about 25 focused hours a week next to a full-time job, with AI coding help, no illness and no scope creep. There is a second time sink after launch: concierge onboarding of 15–20 orgs at ~3 h each is ~50–60 h in Jan–Feb, on top of bug fixing.

**Recommendation (the founder decides):** commit to the cut in §8.2. Set a **go/no-go check about 3 weeks before launch (to re-date; was 2026-12-08)**: reserve, handover and return must work end to end on the server. If they don't, move the launch rather than cut tests on reservation or money.

### 8.2 The thinnest slice a stranger would pay for: "v0, web-only, online-only"

**What a buyer gets:** "Know every laptop's state, who has it, what's due back and what's owed, from your phone browser or laptop. No double booking. Photos at handover and return."

**Two stack changes. Each needs an ADR amendment before code. Recommendations only:**
1. **Defer PowerSync and offline (ADR-0004), and defer the RN CLI app (ADR-0007).**
   - v0 is the React web admin, responsive for phones, with an online-only command path.
   - The SDK stays the only data layer, behind the `SyncAdapter` boundary (ADR-0012). Adapter #0 is "online fetch". PowerSync comes back as adapter #1 later, so screens don't change.
   - **Tradeoff:** no basement handovers without signal, and no native camera app.
2. **One Mumbai VPS (app + Postgres together) instead of two (ADR-0011).** pgBackRest still goes to R2.
   - **Tradeoff:** cheaper and simpler, but the database shares a box with the app. Split it at ~30 orgs or on the first performance problem.

| Spec | In v0 (subset) | Out of v0 |
|---|---|---|
| commands-and-sync | Envelope, idempotency, `can()`, transaction order, error registry (CMD-001, 004, 006, 008–012, 017, 025, 026, 031, 032) | Offline queue, outbox UI, sync rules (CMD-007, 014–016, 018–023, 027–030, 033–050) |
| workspace-and-team | WSP-001..016, 019–021, 023–025 (with the solo-owner rule from question 4), 030–032 | Sessions UI beyond sign-out, mobile profile |
| app-shell / design-system | Web frame, shadcn defaults + tokens, `StatusChip`, `ConfirmDangerous`, `MoneyAmount`, `DataTable` | Mobile shell, presence, workbench, Storybook gates |
| asset-catalog | Models, units, stored states (H-6), QR label PDF, browser-camera scan, manual serial entry | Photos on asset record beyond one, batch tools |
| customers | Customer, recipient, one email contact | Contact verification flows beyond email, DLT |
| onboarding-and-import | CSV assets + customers, mapping, preflight, dry run, commit, opening handover (H-15), checklist | Demo workspace, revert UI, saved templates |
| rental-golden-path | Draft, reserve (exclusion), handover with checklist + photos + **typed-name acknowledgement on the device**, partial return, accessory reconciliation, inspection → available/repair, deposit record/release, due/overdue list, one platform contract PDF | Link acknowledgement, video, batch scan of 100 |
| smart-actions | DELIVER, COLLECT, RETURN, INSPECT created already approved and assigned (lifecycle stored, UI collapsed) | REPAIR/REPLACE flows, suggestions, approvals UI beyond deposit/charge |
| rental-finance | Monthly price policy per model, rent from start date (H-25), charges with approval, manual payments, balance, draft invoice PDF | Statements in 7 locales, receivables views |
| extensions | Extend or shorten end date, price delta, conflict check | Customer extension requests, links |
| notifications | Sign-in OTP, invite, "return due" and "overdue" emails | Delivery-log UI, retries UI, preferences UI |
| home-and-reports | Counts (available, out, reserved, overdue, repair), due list, CSV export | Exceptions panel, severity |
| New sellability bits | Org `plan_state` (trial/active/read_only) set by the founder, plan limits checked on asset create and invite, Terms + Privacy acceptance record at signup, web deletion-request page, first-party `analytics` events table | Billing UI, gateway, console |
| **Entirely out** | — | secure-links, vendors, service-and-replacement, evidence video + AI, ai-intake, search-and-history UI (list filters only), 6 extra languages, rental-messaging, ai-voice-receptionist, all outlines |

**v0 §5.2 tests that must pass:** #1 two staff reserve the same device, #3 wrong serial, #4 missing charger, #9 extension into the next renter, #10 repeated deposit refund and payment retry, plus the two-org tenancy suite. #2 and #11 are not reachable in v0.

**Week plan** (starting 2026-11-02; code freeze 2026-12-22 *(superseded 2026-12-03: re-date from the mid-January 2027 launch)*):

| Week | Goal |
|---|---|
| 0 (now) | Book B1, approve v0 subsets, write the 2 ADR amendments |
| 1 | Skeleton: auth, RLS, one command, deploy, backup |
| 2 | Workspace, team, assets, labels |
| 3 | Customers, CSV import |
| 4 | Draft, price policy, reserve |
| 5 | Handover, return, inspection, photos |
| 6 | Deposit, payments, invoice PDF, extend |
| 7 | Home, emails, plan state, Terms, events; 3 friendly pilots |
| 8 | Tests, restore drill, fixes, go-live only if B1 is clear |

### 8.3 Do it by hand instead of building it

| Need | Manual or concierge way |
|---|---|
| Onboarding | The founder runs the import with the operator on a screen share, and prints labels for them |
| Subscription billing | A GST invoice from an accounting tool, paid by UPI/NEFT. The founder sets `plan_state` |
| Dunning, cancel | A phone call or WhatsApp from the founder's business number. Export by CSV, then deletion by runbook |
| Support | A phone or WhatsApp number outside the product, plus a help page. No in-product ticket or chat |
| Support access | Owner consent in writing; a logged break-glass runbook |
| Customer acknowledgement links | A typed name and signature on the staff device |
| Vendor repairs | Unit set to `repair` with a note; the founder adds vendor links later |
| Demo | The clickable prototype and a walkthrough video |
| Reminders beyond "due" and "overdue" | The operator calls, using the due list |
| Status page and monitoring | Hosted free tiers |

### 8.4 Monthly running cost at about 15 orgs

**Assumptions:**
- v0 as in §8.2. Photos only, AI off, email only.
- Each org is Starter-sized: ~70 handover/return/inspection events a month × 6 photos × 0.3 MB ≈ 130 MB.
- ₹85 to the dollar.
- VPS, email, monitoring and gateway prices are **unverified estimates**; only the R2 prices were checked (§2.1).

| Item | v0 (lean) | If kept to ADR-0011 + paid tiers | Notes |
|---|---|---|---|
| App server(s) | ₹2,500–4,500 (1 Mumbai VPS, 4 vCPU / 8–16 GB) | ₹5,000–9,000 (2 VPS) | Unverified typical prices |
| Postgres | ₹0 (on the VPS) | ₹4,000–8,000 if managed | Self-hosted per ADR-0002 |
| PowerSync | ₹0 (deferred) | ₹0 licence; compute on VPS-db | Self-hosted Open Edition |
| R2 photos | ₹0 (15 × 130 MB ≈ 2 GB/month; inside the 10 GB free tier for ~4 months) | ~₹15/month for every extra 10 GB | $0.015/GB-month |
| R2 backups | ~₹30–60 (~20–40 GB WAL + full backups) | same | |
| Video (not in v0) | ₹0 | 15 × 3 GB = 45 GB/month, so about +₹55 per month, growing each month | Grows with retention |
| AI | ₹0 (off) | ~₹375 intake (15 × 50 × ₹0.5); condition checks ₹2–5 each | ADR-0017 target; spike decides |
| SMS / WhatsApp | ₹0 (email only) | ~₹900 (15 × 300 × ~₹0.2) + DLT setup | P1, unverified |
| Email (Resend) | ₹0–1,700 (~1,500 emails/month; free tier may suffice) | ~₹1,700 | Unverified tiers |
| Domain | ~₹100–200 (.com + .in, yearly cost spread) | same | |
| Monitoring (Sentry, uptime, status page) | ₹0 (free tiers) | ₹2,000–4,000 | Unverified |
| Payment gateway | ₹0 (direct UPI/NEFT) | ~₹450–500 (~2% of ~₹24k) | Unverified rate |
| Play Store / Apple | ₹0 (web-only v0) | $25 once / $99 a year later | |
| **Total** | **~₹3,000–6,500 / month** | **~₹14,000–25,000 / month** | |

**What this means for ₹20,000 net:**
- **Gross needed:** at lean costs, ₹20k net needs ~₹23–27k gross per month before tax.
- **Starter only:** at ₹1,499, that's **~16–18 paying orgs**. 15 orgs gives ~₹22.5k gross and ~₹16–19.5k net, just short.
- **Some Growth:** a few Growth plans at ₹3,999 close the gap.
- **GST:** if Gearlivo is GST-registered, the price may include 18% GST, which shrinks net further.

This is a pricing and sales question for the PM and Marketing reviews. The technical point: **keep the lean column** until there are more than ~30 orgs. With the full architecture and paid tiers, running costs alone could eat most of the target.

### 8.5 Founder decisions that change §8.1–§8.4 (2026-10-29)

| Decision | Effect on this section |
|---|---|
| **Single VPS: accepted** (ADR-0011 is being amended) | §8.2 change 2 stands. PowerSync Service and its storage DB now share the box too, so size it up: roughly 8 vCPU / 16–32 GB, **~₹4,000–7,000/month** (unverified). That replaces the server line in §8.4; the lean total becomes ~₹4,500–9,000/month. Watch replication-slot lag even more closely (risk #9): a full disk now stops the API as well. |
| **Deferring PowerSync and the RN app: rejected** (ADR-0004/0007 unchanged) | §8.2 change 1 is withdrawn. v1 includes the offline-first RN CLI app, sync rules and the offline queue. The §8.1 hour table (web-only) no longer applies; §8.6 replaces it. Add the Play developer fee ($25, once). |
| **Ship mode:** Claude writes the code; the founder reviews; a reviewer agent and a debugger agent help; every change ships a human explainer doc | The founder's hours move from writing to **deciding, reviewing, testing on devices and debugging**. Those hours shrink but do not disappear (§8.6). |

### 8.6 Re-estimate with full architecture + ship mode

**Everything here is an estimate (±30–40%).**

**What AI-written code still costs the founder.** These hours do not go away in ship mode:

| Human-only work | Why the agents can't absorb it |
|---|---|
| **Review** of invariant code: RLS policies, sync rules, idempotency, the exclusion constraint, ledger writes | AGENTS.md makes these security and money code. A reviewer agent catches patterns, but the founder must understand every line, because he is the only on-call. Budget ~40–50% of hand-writing time for this code, ~20% for UI. |
| **Explainer docs** | Reading and checking one per change is ~10% on top of review. Batch them per slice, not per commit. |
| **Real Android device testing** | Camera, QR scan, airplane-mode handovers, app kill while queued, SQLCipher, a low-end phone. Someone has to hold the phone. |
| **Spikes that need hardware** | `walking-skeleton` and `rn-reusables-cli` need builds on a real device and a pass/fail call (B3). |
| **Debugging sync** | Ordering, replay, token expiry and slot-lag bugs depend on timing. The debugger agent can read logs and `adb` output, but someone has to reproduce the bug on a device. This is the biggest overrun risk. |
| **Accounts and credentials** | VPS, DNS, R2, Resend, Sentry, Play Console, the signing key. Never give these to an agent. |
| **Play closed testing** | Recruit **12 testers opted in for 14 consecutive days** (§2.1), then apply for production and wait for review. This is **calendar time** that no amount of coding shortens. |
| **Decisions and learning** | B1 (legal), the B2 answer (ADR-0001, the founder's own learning exercise), approving v1 subsets and their OQs. |

**Founder hours per slice (ship mode).** The scope is the §8.2 v0 subset plus the offline RN app for scan, handover, return and inspection.

| Slice | Claude builds | Founder: decide + review + test (h) | For comparison: hand-written (h) |
|---|---|---|---|
| S0 | Infra on 1 VPS, CI, backups; `walking-skeleton` (Better Auth → PowerSync JWT → RLS → one offline command → result syncs back; two-org leak test); `rn-reusables-cli` spike | **22–30** (credentials, device runs, spike verdicts, approving subsets, B2) | 55–70 |
| S1 | commands-and-sync (online + offline paths, batch endpoint, status contract, minimal outbox), workspace-and-team subset, app-shell web + mobile, design-system subset | **24–32** (idempotency and sync-rule review) | 75–95 |
| S2 | Assets, labels, customers, CSV import; mobile scan with vision-camera | **14–18** | 45–60 |
| S3 | Golden path: web draft/reserve; mobile handover, return and inspection offline; photo upload queue (single presigned PUT); discrepancies | **28–38** (offline device testing, reservation review) | 80–100 |
| S4 | Money + extend (web, online-only) | **12–16** (strict ledger review) | 30–40 |
| S5 | 4 emails, home counts, plan state, Terms acceptance, deletion request, events table | **10–14** | 25–35 |
| S6 | §5.2 suite (#1–#4, #9, #10), tenancy + per-role sync leak tests, Playwright + Maestro, restore drill | **18–26** (incl. a sync-debugging buffer) | 40–55 |
| S7 | Signed release, listing, Data safety form, closed test | **6–10**, plus **≥14 days of calendar time** | 10–15 |
| | **Total** | **~134–184 h**; **~160–220 h** with 20% contingency for sync debugging | ~360–470 h |

**Realistic launch date (estimate, starting 2026-11-02):**

| Founder hours a week | Founder work done (160–220 h) | Play gate | **Realistic public launch** |
|---|---|---|---|
| **12 h/week** | 13–18 weeks → early Feb to early Mar 2027 | The closed test overlaps the last 2–3 weeks | **~mid-February to early March 2027** |
| **20 h/week** | 8–11 weeks → late Dec 2026 to mid-Jan 2027 | The closed test must start about 3 weeks before launch (to re-date) | **~mid-January 2027** (2026-12-29 only at the optimistic end) |

The binding constraints are the founder's review queue and the Play calendar, not Claude's throughput. Even if the code were instant, the founder's hours for S0 + S7 + device testing alone would land around mid-December.

**What must still be cut to get closest to the original 2026-12-29 target *(superseded 2026-12-03: mid-January 2027)* (recommendation; the founder decides):**
1. **Mobile does field work only** (H-10 already says this): scan, handover, return, inspection, due list. No asset, customer, rental, money or settings screens on mobile.
2. **Offline only where it matters.** Offline-capable commands are handover, return, inspection, scan and photo. Everything else is online-only.
3. **Thin outbox.** Keep the status contract (queued / synced / rejected) and Discard (CMD-014..016, 043). Cut "Edit and resubmit" (CMD-042) and held commands from another user (CMD-020/046): v1 is one user per device, and sign-out warns before wiping (CMD-029/050).
4. **Two sync scopes.** Owner and operations see the whole org; warehouse and technician see their assigned actions and those assets. Leak tests per role stay mandatory.
5. **Take the RNR fallback quickly.** If `rn-reusables-cli` fails a check by its third session, switch to our own wrappers over `@rn-primitives` (ADR-0015 fallback). Don't debug the spike for weeks.
6. **Still out:**
   - Video, AI, the 6 extra languages, iOS
   - Secure links (use the typed-name acknowledgement on the device)
   - Vendors, service, demo workspace, presence, search UI
   - Import revert UI, invoice template editing, delivery-log UI
     *Superseded 2026-12-01 (founder decision H-34, docs/specs/PLAN.md): import revert UI deferral confirmed.*
7. **Explainer docs are one page per slice,** not per commit, so the founder reads them in one sitting.
8. **Use the closed track as the pilot channel.** The first paying pilots can install the app as closed testers. The web admin can launch publicly at the launch date (mid-January 2027 (re-planned 2026-12-03, founder)) even if the Play production listing comes in January. This is the most realistic way to "launch on the target date".

**Does the go/no-go (originally 2026-12-08; now about 3 weeks before launch, to re-date) still make sense?** **Yes, but with new criteria and an earlier checkpoint:**
- **Checkpoint 2026-11-20:** walking skeleton passes on a real Android phone (offline command → sync → server state, two-org leak test). `rn-reusables-cli` has a written verdict. If either fails, 2026-12-29 is off. Re-plan for mid-January.
  - *(2026-12-03, founder)* The checkpoint was missed: the walking skeleton is PARTIAL (desktop, web and Android emulator pass; the real phone has not run) and `rn-reusables-cli` has no verdict because iOS is parked. The re-plan was accepted: launch is now mid-January 2027 (re-planned 2026-12-03, founder). Real phone and iOS are deferred. See H-37 in [PLAN](../specs/PLAN.md).
- **Go/no-go about 3 weeks before launch (to re-date; was 2026-12-08).** All of these must hold:
  - (a) A signed build is on the closed track with **≥12 testers opted in**. Without this, the 14-day rule makes a Play launch at the target date impossible.
  - (b) Reserve with the exclusion constraint works, and the duplicate offline handover test (§5.2 #2) passes on a real device.
  - (c) The B1 outcome is known.
  - If (a) fails: launch the web admin on the launch date with the app on the closed track for pilots only.
  - If (b) or (c) fails: **move the launch.** Do not cut reservation, money or tenancy tests to hold the date.

**Start recruiting the 12 testers now** (friendly operators and their staff, friends with Android phones). It costs nothing and removes a hard calendar blocker.
