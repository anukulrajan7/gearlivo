# Spec programme plan

- **Status:** Accepted by founder, 2026-10-27. All H-1…H-22 defaults accepted. Execution: Wave 0 + 1 first, then founder review, then Waves 2–5.
- **Rule:** P0 features get **full** specs; P1/P2 features get **outline** specs. Every PRD requirement ID is owned by exactly one spec ([COVERAGE.md](COVERAGE.md)).
- **UI libraries:** shadcn/ui on web (Radix primitives); React Native Reusables + NativeWind on mobile (RN CLI). Shared tokens come from `packages/tokens`.
- **Email intake stays banned** ([scope-and-guardrails §2](../product/scope-and-guardrails.md#2-employer-non-overlap-hard-rule)).

## 1. Fixes this programme makes to existing docs

| # | Finding | Fix (wave) |
|---|---|---|
| 1 | Specs list PRD IDs as "drivers", so many IDs are claimed twice | Headers split into **PRD IDs owned** / **PRD IDs contributed** (0, 5) |
| 2 | `OQ-01` collides across specs | Namespace as `<PFX>-OQ-nn` (5) |
| 3 | AI orchestration / MVP slice are numbered #12/#13 in the log but #11/#14 elsewhere | Align to the decision log (5) |
| 4 | shadcn, RNR, NativeWind, router, i18n and workbench have no ADR | ADR-0015 UI stack + tokens, ADR-0016 i18n + content (1); ADR-0017 AI intake (3) |
| 5 | RNR is documented mainly for Expo; we use RN CLI | Spike `spikes/rn-reusables-cli/` before the design system is Approved (1) |
| 6 | GP owns RNT-09 but has no contract-PDF/terms requirement; RNT-03 belongs with pricing | GP gains GP-035+; RNT-03 moves to rental-finance (2) |
| 7 | AST-03 `reserved` / `returning` look derived | H-6: stored vs derived states, fixed in [_vocabulary.md](_vocabulary.md) (0) |
| 8 | Gate 1 needs research notes | Each writer adds `docs/research/<spec>.md`; required before Approved, not before Draft (all) |
| 9 | COM-06/07/08 and AI-07 conflict with the guardrails | Outlines record RESHAPE / PARKED verdicts (2b) |

## 2. Spec map

### 2.1 P0 full specs (19)

| # | Spec | Req / test | Platforms | Wave |
|---|---|---|---|---|
| 1 | `commands-and-sync` (exists, add UI depth) | CMD / CMT | M, W | 1 |
| 2 | `design-system` | DS / DST | M, W, L | 1 |
| 3 | `app-shell` | SHL / SHT | M, W, L | 1 |
| 4 | `workspace-and-team` | WSP / WST | W (M: profile) | 2 |
| 5 | `asset-catalog` | CAT / CTT | M, W | 2 |
| 6 | `customers` | CUR / CUT | W, M | 2 |
| 7 | `secure-links` | LNK / LNT | L, W | 2 |
| 8 | `smart-actions` | SA / SAT | M, W | 2 |
| 9 | `rental-golden-path` (exists, add UI depth) | GP / GPT | M, W, L | 2 |
| 10 | `evidence-video-ai` (exists, add UI depth) | EVD / EVT, AIC / AIT | M, W, L | 2 |
| 11 | `service-and-replacement` | SVC / SVT | L, M, W | 3 |
| 12 | `extensions` | EXN / EXT | W, M, L | 3 |
| 13 | `vendors` | VEN / VET | W, M, L | 3 |
| 14 | `rental-finance` | RF / RFT | W | 3 |
| 15 | `ai-intake` | ITK / ITT | W, M | 3 |
| 16 | `notifications` | NTF / NTT | W, M | 3 |
| 17 | `search-and-history` | SRH / SRT | M, W | 3 |
| 18 | `home-and-reports` | HOM / HMT | M, W | 4 |
| 19 | `onboarding-and-import` | ONB / ONT | W, M | 4 |

M = mobile (RN CLI) · W = web admin · L = external link page.

### 2.2 P1/P2 outline specs (13, status "Outline", Wave 2b)

| # | Spec | Prefix |
|---|---|---|
| O1 | `data-export-and-integrations` | DXI |
| O2 | `branches-and-stock-locations` | BRS |
| O3 | `asset-lifecycle-advanced` | ALA |
| O4 | `corporate-client-access` | CCA |
| O5 | `recurring-billing-and-swaps` | RBS |
| O6 | `payments-and-tax-invoices` | PTI |
| O7 | `booking-storefront` | BKS |
| O8 | `policies-templates-and-custom-roles` | PTR |
| O9 | `courier-and-bulk-handover` | CBH |
| O10 | `insights-and-analytics` | INS |
| O11 | `parts-and-purchasing` | PPU |
| O12 | `reminders-and-channels` | RCH |
| O13 | `ai-assistants-advanced` | AAD |

### 2.3 Future full specs, IP-gated (H-23)

| # | Spec | Req / test | Owns | Status |
|---|---|---|---|---|
| F1 | `rental-messaging` | MSG / MST | COM-08 | Blocked (IP gate); spec may be written, code may not |
| F2 | `ai-voice-receptionist` | AVR / AVT | AI-07 | Blocked (IP gate); spec may be written, code may not |

Ownership per PRD ID: [COVERAGE.md](COVERAGE.md). Scenario owners (PRD §5.2): COVERAGE.md §2.

## 3. Design-system composites (defined in `design-system`, referenced by feature specs)

`StatusChip` · `StateBadge` · `RecordHeader` + `DetailLayout` · `PrimaryActionBar` + `DisabledReason` · `ConfirmDangerous` · `AssetCard` · `ScanSheet` (mobile) / `ScanField` (web) · `AccessoryChecklist` · `EvidenceCapture` / `EvidenceUploader` / `EvidenceGrid` · `AISuggestionPanel` + `AIProposalCard` · `ActionTimeline` (event log, **no input box**) · `MoneyAmount` + `PriceBreakdown` · `ApprovalBanner` · `ConflictAlternatives` · `DiscrepancyList` · `OrgDate` / `DateRangeField` · `SignaturePad` (typed-name alternative mandatory) · `CountTile` · `EmptyState` / `ErrorState` / `LoadingSkeleton` / `OfflineBanner` / `StaleLabel` · `LinkPageShell` + `OtpStep` · `DataTable` (web) / `RecordList` (mobile). No board or kanban views anywhere.

**Added in Wave 5 (DS-049, DS-050; the list above missed them):** `TranscriptView` (no input) · `AudioPlayer` · `UsageMeter` · `WizardSteps` · `FileDropzone` · `FieldDiff` · `OtpInput` · `WeekHoursEditor`.

**Added in Wave 7 (DS-051, [design-system E.8](design-system/spec.md#e8-wave-7-composites-and-extensions-2026-10-29)), 11 composites:** `PlanBanner` · `UpgradeSheet` · `PlanCard` · `PlanCompare` · `BillingSummary` · `GstinField` · `ConsentNotice` · `MarketingShell` · `PublicToolShell` · `HandoffCard` · `LocaleSwitcher`. Platform list gains **P** (public pages: indexable marketing and free-tool pages), next to M, W and L. Extensions in DS-053..056: `UsageMeter`, `WizardSteps`, `FileDropzone`, `PriceBreakdown` variant `gst`, `OfflineBanner` variant `compact`.

**Added by the 2026-12-01 integration pass (DS-080…DS-085, [design-system E.9](design-system/spec.md#appendix-e-composite-specs)), 5 composites:** `PosterVideo` (native video with poster, captions, transcript link, pause, loads on click; platform P) · `SupportSessionBar` and `HelpLink` (W, M) · `MetricTile` and `FunnelBar` (W). `StateBadge` gains the groups `metricStatus` and `approvalFlag` (DS-085), not new composites. **No composite needed** (answered in [design-system §5.y](design-system/spec.md#5y-design-system-requests)): `LegalDocViewer` and `CountdownLabel` (page patterns over `MarketingShell` / `DetailLayout`, `OrgDate`) and the `UpdateSheet` variant (the app-shell re-auth sheet assembly). The count is 35 + 8 + 11 + 5 = **59 composites**, plus the 2 IP-gated `MessageList` and `MessageDraft` (DS-048). (amended 2026-12-01, integration)

Names and slot structure are identical on web and mobile; implementations are separate per platform.

## 4. Waves

| Wave | Writers | Output |
|---|---|---|
| 0 | Integrator | `_template.md`, `_outline-template.md`, `README.md` index, `COVERAGE.md`, `_vocabulary.md`, this plan |
| 1 | DS writer (+ ADR-0015/0016 + spike brief) · SHL writer · CMD UI-deepen writer | 3 specs |
| — | **Founder review of the foundation** | — |
| 2 | WSP, CAT, CUR, LNK, SA, GP-deepen, EVD-deepen | Core domain |
| 2b | Outline writer A (O1–O7) · Outline writer B (O8–O13) | 13 outlines |
| 3 | SVC, EXN, VEN, RF, ITK (+ ADR-0017), NTF, SRH | Dependent features |
| 4 | HOM, ONB | Aggregators |
| 5 | Integrator | Merge registries, rename open-question IDs, owned/contributed headers, index/coverage/AGENTS/decision log/TECH-STACK updates, run checks, grilling pass |
| 6 | Research writer A (O1–O7) · Research writer B (O8–O13) · Standards researcher, then standards writers | Gate-1 research notes for all 13 outlines (H-21); `docs/research/code-standards.md`; then `docs/standards/` (shared, React web, React Native, Hono/backend, Postgres, testing, security) + matching Claude skills / path-scoped rules. Founder reviews the design and the standards after this wave |
| 7 | CTO reviewer · Product (PM) reviewer · Marketing/GTM researcher (parallel), then integrator synthesis, then spec writers | `docs/strategy/` (cto-review, product-vision, launch-scope, prd-addendum-proposal, market-and-gtm, WAVE-7-DECISIONS). Then specs for the **sellable v1**: new specs for gaps all three agree on, promotion of launch-critical outlines. Disagreements go to the founder. `docs/product/*` stays read-only; new PRD needs are proposals |

**Single-writer files:**

| File | Writer | Rule |
|---|---|---|
| `_template.md`, `_outline-template.md`, `README.md`, `COVERAGE.md`, `_vocabulary.md`, `PLAN.md` | Integrator | Other specs propose changes in their own §5.z |
| `commands-and-sync/spec.md` §5.1, §5.2 registries | CMD writer (Wave 1), then integrator | Feature specs list additions in their §5.x |
| `workspace-and-team` role × permission matrix | WSP writer, then integrator | Feature specs list permission keys in §5.x |
| `design-system` composite inventory | DS writer, then integrator | Feature specs list needs in §5.y |
| `AGENTS.md`, `docs/architecture/*` | Integrator | — |
| `docs/product/*` | Nobody | PRD conflicts become open questions |

Writers touch only `docs/specs/<own>/`, `docs/research/<own>.md` and their assigned ADR or spike files.

## 5. Founder decisions (defaults accepted 2026-10-27)

| ID | Decision |
|---|---|
| H-1 | Each PRD ID is **owned** by exactly one spec; other specs list it as **contributed** |
| H-2 | Light and dark tokens; follow the system setting; both contrast-checked |
| H-3 | shadcn on **Radix** primitives (parity with RNR's `@rn-primitives`) |
| H-4 | Inter + Noto Sans Devanagari fallback; JetBrains Mono for serials and IDs |
| H-5 | One placeholder primary hue behind a semantic token (brand is provisional) |
| H-6 | Stored asset states: `available, out, inspection, repair, retired, lost`. `reserved` and `returning` are **derived labels** |
| H-7 | TanStack Router, TanStack Table (manual mode), react-hook-form + zod (from `packages/contracts`), Storybook workbench (in ADR-0015) |
| H-8 | i18next + ICU messages; keys `<pfx>.<screen>.<element>` (ADR-0016) |
| H-9 | Hide tabs with zero read scope (a technician has no Rentals tab) |
| H-10 | Rental creation and reservation are **web only** in P0; mobile does field work |
| H-11 | E2E tools: Maestro (mobile), Playwright (web) |
| H-12 | The QR payload is an opaque `https://<domain>/q/<public_code>`, never the serial. The staff app resolves it to the asset; a browser shows the report page |
| H-13 | A non-recipient reporter can submit, flagged "Unverified reporter". They see no customer data, and need an OTP to view status |
| H-14 | Demo data lives in a separate demo workspace |
| H-15 | Import brings units in as available or repair (retired units are skipped; amended 2026-10-28 per onboarding-and-import, CAT-011). Units already with customers go through an "opening handover" (method `opening_balance`) |
| H-16 | COM-06 RESHAPE (branding fields only) · COM-07 RESHAPE (outbound transactional only) · ~~COM-08 PARKED-DROP · AI-07 PARKED~~ → superseded by H-23 |
| H-17 | Whole billable periods in P0; proration is P1 (FIN-06) |
| H-18 | Late-return charges accrue as "estimated" and post only after approval |
| H-19 | Open-question IDs renamed to `<PFX>-OQ-nn` in Wave 5 |
| H-20 | `scripts/spec-check/` docs tooling is allowed before any spec is Approved |
| H-21 | Research notes are required before Approved, not before Draft |
| H-22 | Multi-org users are allowed; one active org at a time, with a switcher |
| H-23 | *(2026-10-28)* **Rental conversations (COM-08) and AI phone receptionist (AI-07) are un-parked** as future full specs `rental-messaging` and `ai-voice-receptionist`. They are allowed by founder decision but **IP-gated: no code until the employment/IP check passes**. Conversations are bound to one rental, asset or action; no staff-to-staff chat; email intake stays banned ([guardrails §2.4](../product/scope-and-guardrails.md#24-founder-decision-2026-10-28-h-23-un-parked-ip-gated)) |
| H-24 | *(2026-10-28)* **Seven languages everywhere:** English + Hindi, Telugu, Tamil, Kannada, Marathi, Bengali, covering UI, link pages, notices, AI text (including code-mixed and romanised) and AI voice ([guardrails §5](../product/scope-and-guardrails.md#5-languages-h-24-people-use-gearlivo-in-their-own-language), ADR-0016 amendment, ADR-0018) |
| H-25 | *(2026-10-28)* **Rent is owed from the contract start date** (RF-OQ-06). A cancellation before the start date posts nothing; there is no rent at reservation and no per-line start on delivery. |
| H-26 | *(2026-10-28)* **A unit at a repair vendor is `repair`, with custodian `vendor`** (VEN-OQ-02, HOM-OQ-01). `out` means with a customer, recipient or delivering staff only. Home's "Out" count = units earning rent. |
| H-27 | *(2026-10-29)* **One Mumbai VPS for launch** (app + Postgres + PowerSync), backups to R2 unchanged; split at ~30 paying orgs or resource/latency triggers ([ADR-0011 Amendment 1](../architecture/adr/0011-hosting-and-operations.md#amendment-1-2026-10-29-founder-decision-h-27-one-vps-for-launch)) |
| H-28 | *(2026-10-29)* **Architecture unchanged otherwise.** The CTO's proposal to defer PowerSync/offline and the React Native app for a web-only v0 ([cto-review §8](../strategy/cto-review.md)) is **rejected**: v1 keeps ADR-0004 and ADR-0007 as Accepted |
| H-29 | *(2026-10-29)* **Ship mode for the build.** Claude writes the code; the founder reviews. Every change goes through the `gearlivo-reviewer` agent; bugs go to the `gearlivo-debugger` agent. The spec gate still applies: no code before a spec is Approved |
| H-30 | *(2026-10-29)* **Code ships with human docs.** Every package has a "How it works" README and every feature an explainer in `docs/explainers/`, written after reading the official docs of the libraries used, so the founder can understand the system and find bugs ([standards: human-docs](../standards/human-docs.md)) |
| H-31 | *(2026-10-30)* **All Wave 7 recommendations accepted (D-1…D-13)** ([WAVE-7-DECISIONS §4](../strategy/WAVE-7-DECISIONS.md#4-founder-decisions-recommended-default-first)): solo-owner self-approval with reason + audit flag; 30-day trial, no card; custody-safe mode at trial end; English app at launch with English/Hindi landing (H-24's goal kept, timing moved to v1.x); org switcher deferred (H-22 → v1.x); "Powered by" badge always on vendor links, removable on customer links only with L2/Advanced; async concierge onboarding; one-off income counts toward ₹20k with a ≥ ₹10k recurring goal by month 4; Starter cap 250 assets; Ink + Indigo; opaque QR codes + claimable pool; Gearlivo never receives operators' customer money; the PRD addendum (BIZ-01…37, RNT-13, FIN-11, AI-09 → P1) is adopted. Every "(default, pending D-n)" tag in the specs is now decided |
| H-32 | *(2026-10-30)* **B1 (employment/IP check) is handled by the founder personally.** It is not a precondition for approving specs or building; the specs that list B1 as a release gate for public launch, selling or outreach keep that text as the founder's own checklist. **Brand name and Android package name are decided later:** spikes and dev builds use a placeholder application id; the permanent package name is fixed before the first Play Console upload (REL-OQ-01) |
| H-33 | *(2026-10-30)* **Product design decisions** (from [product-design research](../research/product-design.md)): (1) logo **Direction A "Finder-G"** ([docs/brand](../brand/BRAND.md)); (2) **quiet tone** for normal states in tables and lists, full colour only for exceptions and detail headers; (3) **field screens and secure-link pages ship in English + Hindi at launch**, office web in English (narrows D-4 / H-31; H-24's seven-language goal stays); (4) secure links may be shared through the OS **share sheet** (one-way link share, no in-app chat, no replies read); (5) font stays Inter (H-4); (6) everyday rental is **one page** with a sticky price summary, the wizard is the narrow-screen fallback; (7) the field app is a **job runner**: every field job finishes on the phone, owners can approve on the phone |
| H-34 | *(2026-12-01)* **Slice-audit decisions** (integration queue #115 to #120): (1) rows #115, #116, #117 accepted and applied to the Approved specs commands-and-sync, workspace-and-team and asset-catalog (registry notes and three new reads, four `admin.org.*` rows deleted, solo-eligible Home selectors, `selfApproved` badge, no `suspended` lifecycle reason, one neutral-page text), which stay Approved; (2) the `handover_ack` secure link ships in v1 (cto-review §8.6 cut 6 superseded on this point; LNK-OQ-12 stays open); (3) import revert is v1.x, a wrong v1 import is fixed through product commands under the owner's grant (launch-scope §7.1 superseded on this point; ONB-040 and CUR-047 stay v1.x); (4) v1 "server search" is the list searches (CAT-033, CUR-036, new GP-083 business-ID search on GP-S01); the ⌘K palette and the SHL-013 search button are v1.x (SRH-OQ-11) |
| H-35 | *(2026-12-01)* **Founder decisions on ADRs and open questions** (applied exactly; the pricePolicy, Setup Pack, queue #64, #65 and ADM-OQ-05 items were decided later the same day, see H-36): (A) ADR-0019 Accepted with option (c) (no operator archive access in v1; legal requests answered only from the org's own export; a request about a live org goes to its owner; ADM-OQ-16 decided; LGL-038 and LGT-038 amended), AGENTS.md migrations exception line and STD-DB-02, STD-DB-10 amended, "pending ADR-0019" tags removed from STD-API-50…55 and STD-SEC-16…20; ADR-0011 Amendment 2 Accepted (35-day backups, erasure ledger, replay after restore; LGL-OQ-14); ADR-0021 Accepted (same origin on the one VPS at launch, edge host on triggers; MKT-OQ-03, OPS-OQ-07); ADR-0020 stays Proposed with a founder direction (online customer payments planned for v1.x, money to the operator's own account per D-12, only after a CA or lawyer confirms the RBI aggregator position in writing; SUB-OQ-06, PTI-OQ-01 direction recorded, still open); architecture README rows updated; (B) GP-OQ-25 offline return clock decided (phone time corrected by the server offset, never after commit time; GP-081, GPT-102); SA-073 confirmed; proposed defaults accepted for SHL-OQ-14 (SHL-070, SHL-071, SHT-086, SHT-087), DS-OQ-16/17/18, NTF-OQ-11…14 (enabled locale set stays `en-IN` + `hi-IN`; NTF-057, NTT-067 from queue #121), GP-OQ-26, ONB-OQ-18 (WSP-058, Approved, founder-accepted), MKT-OQ-21, SUB-OQ-23/24, ADM-OQ-15, PTI-OQ-26 (`creditNote.approve` joins WSP-053; WST-078; Approved, founder-accepted), LNK-OQ-12, CUR-OQ-11 (changed-email verification back in v1: CUR-016…018, CUR-022, LNK-018, LNK-021), CUR-OQ-12, SRH-OQ-12 (screen v1.x), EXN-OQ-11, EXN-OQ-12, HOM-OQ-12/13, RF-OQ-13 and the COVERAGE REL row (option a); LGL-OQ-16 and queue #73 decided (archive hard delete only after purge and the retention period, lawyer's view kept as a release-gate note); queue #51 decided (`return.request` owned by rental-golden-path, GP-084 v1.x, registered in commands-and-sync §5.1, LNK-OQ-09 closed); queue #40 decided (CFG-04 moves to asset-catalog; COVERAGE and both headers); (C) queue rows #40, #51, #73, #121 decided, new rows #122 and #123; OPEN-QUESTIONS.md regenerated 2026-12-01 (see H-36) |
| H-36 | *(2026-12-01)* **Founder decisions on rate access** (amended 2026-12-01, founder-accepted): (1) queue #65, rate access is role-based: the owner always has `pricePolicy.manage`; in v1 the owner can switch on the org setting "Operations can set rates" (off by default), which grants it to operations for that org; warehouse and technician never get it; full per-role control comes with custom roles (v1.x). Applied to workspace-and-team (Approved, stays Approved: WSP-064, WSP-065, WST-079, WST-080, A.11), rental-finance (RF-065, RFT-082) and onboarding-and-import (ONB-050, ONT-084); (2) queue #64 and ADM-OQ-05, support never sets rates: `import_assist` cannot create or change a price policy (ADM-046, ADT-051); the owner sets rates through `set_rates`. OPEN-QUESTIONS.md regenerated 2026-12-01 after H-34..H-36: 461 open, 70 decided |
| H-37 | *(2026-12-03)* **Launch re-planned to mid-January 2027** (founder accepted): the 2026-11-20 checkpoint was missed ([cto-review §8.6](../strategy/cto-review.md)): the walking skeleton is PARTIAL (passes on desktop, web and the Android emulator; the real phone has not run) and `rn-reusables-cli` has no verdict because iOS is parked. The 2026-12-29 launch and the dates derived from it are replaced by the rule "relative to launch", marked "to re-date" in cto-review, launch-scope, market-and-gtm, business-model, product-vision, WAVE-7-DECISIONS, mobile-release-and-versioning and plans-and-subscription. The real-phone step and iOS are deferred. |
| H-38 | *(2026-12-18)* **Founder approval of all specs** ("all specs are approved"; packet: [2026-12-18-wave-2-approval-packet](../plans/2026-12-18-wave-2-approval-packet.md)): (1) every Draft full spec is Approved (founder, 2026-12-18), 25 specs: the six wave 2 specs (customers, secure-links, smart-actions, rental-golden-path, evidence-video-ai for its v1 subset only, rental-finance) and the rest of the Draft full specs including the two IP-gated ones; outlines stay Outline; non-status gates stay (IP check for rental-messaging and ai-voice-receptionist, lawyer review for privacy-terms-and-data-lifecycle, CA review for payments-and-tax-invoices, B1 for marketing-site-and-free-tools); (2) ADR-0001 Accepted, Option C; ADR-0013, 0014, 0017, 0018 and 0020 stay Proposed because each still needs a spike or a provider choice, so the spec rows that depend on them stay unbuildable; (3) every open-question default is accepted: the 80 rows of the "Proposed default 2026-12-18" tables in the seven §8.1 tables plus DS-OQ-19 (81 rows) are Decided, and every other open row of a newly Approved spec takes the spec's stated default until changed; (4) amendments A1 to A5 of the packet are accepted (A1, A2 are the GP-OQ-08 and GP-OQ-22 rows; A3 EVD-031 web inspection photos; A4 no Unsynced changes entry on the web; A5 member.acceptInvite by inviteId), to be written into the specs when the slice that builds them starts. |
| H-39 | 2026-12-18 | **PDF engine (DS-060, PTI-OQ-24): headless Chromium printing HTML in the worker**, self-hosted Noto 400/600, no network, hardened container; WeasyPrint is the fallback if the 8 GB VPS cannot spare ~250 MiB per render worker; pdfkit/react-pdf never for Indic strings (broken Bengali ZWJ conjunct). Evidence: `spikes/pdf-shaping/RESULT.md`. Applied under the 2026-12-18 "all defaults accepted" decision; founder may override. |
| H-40 | 2026-12-18 | **Legal read of `TERMS_V1` (`terms-2026-12`) before the first real contract; release gate.** The platform rental terms in `packages/domain/src/terms.ts` are a draft written by the team, not lawyer-reviewed. A lawyer reads them (loss and damage, deposit, acceptance, governing law) before any organization issues a real contract with them; until then the template is for test and demo organizations only. Same kind of gate as the lawyer review of privacy-terms-and-data-lifecycle and the CA review of payments-and-tax-invoices (H-38). Tracked as GP-OQ-27. Changing the wording after the read means a new version (`terms-YYYY-MM`), because issued contracts never change (GP-036). |

## 6. Verification (run after every wave)

| Check | Fails when |
|---|---|
| Coverage | A PRD ID has 0 or more than 1 owner, or a P0 ID is owned by an outline (exception: AI-09 in EVD) |
| Traceability | A requirement has no test and no "verified by review", or a test proves nothing |
| ID uniqueness | Duplicate IDs, an unregistered prefix, a collision with PRD prefixes, or a bare `OQ-` |
| Links | A relative file or anchor is broken |
| Registries | A command or error code used in a spec is missing from the CMD §5.1 / §5.2 registries |
| UI completeness | A screen ID is missing from the states matrix, component map, a11y, responsive or permission tables; or a composite is not in the DS inventory |
| Non-overlap lint | `ticket\|inbox\|kanban\|board\|comment\|chat\|thread\|to-?do\|reply\|email intake` appears outside Out-of-scope / non-overlap sections (warning) |
