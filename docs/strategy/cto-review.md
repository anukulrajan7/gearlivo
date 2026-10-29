# CTO review: is the spec set buildable into a sellable product?

- **Wave:** 7 (strategy review)
- **Author role:** CTO reviewer
- **Date:** 2026-10-29
- **Scope:** technical only. Vision, pricing, positioning and GTM belong to the PM and Marketing reviews.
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
