# Founder review guide

- **Date:** 2026-10-29
- **State:** All specs written and integrated (Waves 0–7). Wave 6 added Gate-1 research notes for the 13 outlines and Draft code standards in [`docs/standards/`](../standards/README.md). Wave 7 added the sellability specs (7 new, 2 promoted outlines, 8 amended) and the founder decisions memo. **Nothing is Approved yet**, so no product code may start (spec gate, AGENTS.md).
- **Read first:** [`docs/strategy/WAVE-7-DECISIONS.md`](../strategy/WAVE-7-DECISIONS.md). It lists what is already decided (H-27…H-30), what all the experts agree on, and the 13 decisions (D-1…D-13) that need you. Every Wave 7 spec assumes the recommended default for now.
- **Your job:** read, decide, and move specs from **Draft → Approved**.

## 1. What exists

| | Count |
|---|---|
| Specs in total | 41 (30 full or promoted, 11 outline) |
| Full specs: P0 (19) · Wave 7 new (7) · Wave 7 promoted from outline (2, v1 slice only) · future, IP-gated (2) | 30 |
| Outline specs (P1/P2) | 11 |
| Requirements (EARS), total / `v1` / `v1.x` / later (IP-gated) | 1,557 / 1,135 / 315 / 107 (every one tagged; the Slice column in each spec) |
| Acceptance tests (Given/When/Then) | 1,812 |
| PRD IDs with exactly one owner | 110 / 110 ([COVERAGE](COVERAGE.md) §1) |
| Proposed addendum IDs (BIZ-01…37, RNT-13, FIN-11), one owner each, pending D-13 | 39 ([COVERAGE](COVERAGE.md) §3) |
| Commands in the registry / error codes | 276 / 130, plus 13 system jobs ([commands-and-sync §5](commands-and-sync/spec.md)) |
| Permission keys | 123 organization keys in the role matrix (A.1–A.20) and 11 platform operator keys (A.21) ([workspace-and-team Appendix A](workspace-and-team/spec.md)) |
| Open questions | 497 defined in the specs; 484 still open with a proposed default ([OPEN-QUESTIONS](OPEN-QUESTIONS.md)); the other 13 are decided or answered |
| Research notes (Gate 1) | 41 / 41 specs ([docs/research](../research/)) |
| Code standards (Draft) | 10 docs, 186 `STD-` rules, 9 path rules, 7 skills; 10 `STD-OQ` + 5 points to confirm ([standards README](../standards/README.md)) |
| Founder decisions recorded | H-1 … H-30 ([PLAN §5](PLAN.md#5-founder-decisions-defaults-accepted-2026-10-27)); D-1 … D-13 waiting ([WAVE-7-DECISIONS](../strategy/WAVE-7-DECISIONS.md)) |
| Integration queue | 100 rows ([INTEGRATION-QUEUE](INTEGRATION-QUEUE.md)); Wave 7 rows #63–#100 |
| Clickable prototype (57 screens) | `cd docs/prototype && pnpm dev` → http://localhost:5180 (not updated in Wave 7) |

v1 = the cut in cto-review §8.6 with H-27…H-30; see the Slice column in each spec.

Counts come from a script over `docs/specs/*/spec.md` (definitions in the requirements and test sections; the traceability table is not counted), run in the Wave 7 final pass on 2026-10-29. Existing tags are counted as written: `v1.1` as `v1.x`, `v1 / v1.x` as `v1`, `v1.1 / later` as later (marketing-site-and-free-tools MKT-026, MKT-036, MKT-027).

**Integrity checks** (2026-10-29, Wave 7 final pass, a script over specs, standards, strategy, research and architecture):
- 0 duplicate requirement, test, open-question, screen, command or error IDs
- 0 requirements without a test (DS-046, DS-047 and VEN-058 are marked verified by review), 0 tests citing an unknown requirement
- 0 bare open-question IDs (the 3 matches are the format examples in PLAN and the integration queue)
- 0 broken relative links or anchors; 0 table column-count mismatches (5 found and fixed)
- 100% of the 1,557 full-spec requirements carry a `v1`, `v1.x` or later tag
- Registry: every command in a spec section 5 table is in [commands-and-sync §5.1](commands-and-sync/spec.md#51-path-registry) or is a named alias or permission key; every row of §5.1 now has a gate class. Error codes named in specs are all in §5.2 except the aliases listed in its resolutions (`PLAN_LIMIT`, queue #83) and the import row codes `ROW_*`
- Non-overlap lint: 281 matches outside §2 (248 outside the two IP-gated specs), counted with a wider pattern than before (plurals and suffixes); the earlier 37 were the Wave 7 specs only

## 2. Blockers before ANY code

| # | Blocker | Who | Unblocks |
|---|---|---|---|
| B1 | **Employment/IP agreement check** (side-project clause; overlap with the employer's task/ticket/chat product) | You (legal) | Everything. Also the IP gate for rental-messaging and ai-voice-receptionist (H-23). |
| B2 | **ADR-0001 review question:** explain why the exclusion constraint is safe under `READ COMMITTED` | You (learning) | ADR-0001 → Accepted, so rental-golden-path can be Approved |
| B3 | **Spikes** (§5) for Proposed ADRs that specs depend on | You + Claude | design-system, evidence-video-ai, ai-intake, search-and-history Approved |

## 3. Recommended reading order (about 6–8 hours total; one tier per sitting)

| Tier | Specs | Why this order |
|---|---|---|
| 1. Foundation | [design-system](design-system/spec.md), [app-shell](app-shell/spec.md), [commands-and-sync](commands-and-sync/spec.md) | Everything else uses their components, navigation and status contract |
| 2. Setup | [workspace-and-team](workspace-and-team/spec.md) (read **Appendix A**), [asset-catalog](asset-catalog/spec.md), [customers](customers/spec.md), [secure-links](secure-links/spec.md) | Who can do what, and to which records |
| 3. Core operations | [smart-actions](smart-actions/spec.md), [rental-golden-path](rental-golden-path/spec.md), [evidence-video-ai](evidence-video-ai/spec.md) | The product's main loop |
| 4. Service and money | [service-and-replacement](service-and-replacement/spec.md), [extensions](extensions/spec.md), [vendors](vendors/spec.md), [rental-finance](rental-finance/spec.md) | Where rules about money and custody bite |
| 5. AI, comms, views | [ai-intake](ai-intake/spec.md), [notifications](notifications/spec.md), [search-and-history](search-and-history/spec.md), [home-and-reports](home-and-reports/spec.md), [onboarding-and-import](onboarding-and-import/spec.md) | These depend on all the above |
| 6. IP-gated future | [rental-messaging](rental-messaging/spec.md), [ai-voice-receptionist](ai-voice-receptionist/spec.md) | Review the shape now; code waits for B1 |
| 7. Outlines | The 11 remaining outline specs in the [index](README.md) (recurring-billing-and-swaps and payments-and-tax-invoices were promoted in Wave 7) | Check intent and verdicts only; new OQs and queue rows 54–62 came from Wave 6 research |
| 8. Code standards | [standards README](../standards/README.md) first (STD-OQ-01..10, points to confirm), then the doc for the stack you will build first | Approve before the first build slice; rules and skills point at these docs |
| 9. Sellability (Wave 7) | **First:** [WAVE-7-DECISIONS](../strategy/WAVE-7-DECISIONS.md), then [plans-and-subscription](plans-and-subscription/spec.md), [privacy-terms-and-data-lifecycle](privacy-terms-and-data-lifecycle/spec.md), [platform-admin-and-support](platform-admin-and-support/spec.md), [product-telemetry](product-telemetry/spec.md), [platform-operations-and-trust](platform-operations-and-trust/spec.md), [mobile-release-and-versioning](mobile-release-and-versioning/spec.md), [marketing-site-and-free-tools](marketing-site-and-free-tools/spec.md), then the two promoted v1 slices [recurring-billing-and-swaps](recurring-billing-and-swaps/spec.md) and [payments-and-tax-invoices](payments-and-tax-invoices/spec.md), and last the Wave 7 amendments (look for "Wave 7" in workspace-and-team §4.8–4.14, rental-golden-path §4.15, onboarding-and-import §4.11, design-system E.8, evidence-video-ai §4.7, app-shell, home-and-reports, smart-actions) | These are what make Gearlivo sellable: plans, legal, support, metrics, backups, the Play release and the public site. Each requirement is tagged `v1` or `v1.x`, so you can approve the `v1` subset. B1 gates every outward-facing or money-taking part |

**For each spec, read in this order:**
1. §1 job
2. §2.1 non-overlap
3. §4 requirements
4. §6.2 wireframes
5. §8 open questions

Then open the matching prototype screen.

## 4. Look at these first (highest impact, or invented by a writer)

| Item | Where | Why it matters |
|---|---|---|
| Rent posting mechanics (a start-date job + `effective_from`) | rental-finance RF-018, RF-056 | The writer designed this for H-25. Money correctness depends on it. |
| EXTEND executes inside `action.approve` | smart-actions, extensions EXN-042 | There is no separate execution step. Check this matches how you run extensions. |
| A vendor-held unit is `repair` | H-26 · asset-catalog CAT-047 · vendors | Home counts and availability follow from this |
| Separation of duties on every `*.approve` key (owners included) | workspace-and-team Appendix A resolutions | A solo owner can't approve their own proposal (SA-OQ-01 asks for a UI hint) |
| Phone verification gated on TRAI DLT; email OTP is the P0 path | customers CUR-041..047 | Affects WhatsApp consent and receptionist identity |
| Import revert *voids* records rather than deleting them | onboarding-and-import · vocabulary §16 | Keeps custody history append-only |
| Messaging exceptions (`MessageList`, conversation links, vendor conversations) | design-system DS-043, secure-links LNK-043, vendors | They exist only inside rental-messaging (IP-gated) |
| Queue #40: move CFG-04 (extra equipment categories) to asset-catalog? | [INTEGRATION-QUEUE](INTEGRATION-QUEUE.md) | A COVERAGE ownership change |
| Queue #51: who owns `return.request` (a recipient's "Request return")? Proposed: rental-golden-path | INTEGRATION-QUEUE | A command without an owner |
| D-1 solo-owner approval (WSP-053…055, owner cells in Appendix A) | workspace-and-team §4.12 · [WAVE-7-DECISIONS](../strategy/WAVE-7-DECISIONS.md) | Without it a one-person org can never adjust a deposit. Default: self-approve with a reason and a visible flag. Queue #97 lists what reverts if you say no |
| Activation definition (setup complete vs first real handover) | queue #63 · ONB-004 · TEL-OQ-03 | Drives the trial banner, the 14-day window and your north-star metric |
| Concierge rate-setting, `pricePolicy.manage` role-based, archive hard delete (all decided 2026-12-01) | queue #64, #65, #73 | Three small decisions that change what a Setup Pack promises and what the first-rental page can do |
| New ADRs and amendments before the sellable specs can be Approved | queue #66–#70 (ADR-0019 support access, 0015/0016 amendments, 0010 amendment, payment gateway, hosting) | Several Wave 7 specs depend on them |

## 5. Spikes (throwaway code in `spikes/<name>/`, each with a `RESULT.md`)

| Spike | Answers | Gates |
|---|---|---|
| `rn-reusables-cli` (brief written) | Do RN Reusables + NativeWind + vision-camera work on RN CLI with the New Architecture? | ADR-0015 → design-system |
| `rn-multipart-upload` | R2 part limits; presigned UploadPart from RN; background upload; resume after an app kill | ADR-0013 → evidence-video-ai |
| `ai-condition-compare` | Before/after accuracy and cost on about 50 laptop pairs | ADR-0014 → AI comparison |
| `indic-language-eval` | ASR, translation and extraction quality per locale (7), including code-mixed input | ADR-0018 → AI in each language |
| `ai-intake-eval` | Intent and field accuracy, cost per intake, prompt-injection resistance | ADR-0017 → ai-intake |
| SQLite FTS5 trigram + Indic marks | Can on-device search handle all 7 scripts? | search-and-history |
| *(behind B1)* WhatsApp access path; telephony + speech provider | Provider choice | rental-messaging, ai-voice-receptionist |

## 6. How to approve a spec

1. Answer or accept its §8 open questions. Leave a cell empty to accept the proposed default, or write your decision.
2. Confirm that the ADRs it depends on are Accepted (decision log: [architecture/README](../architecture/README.md)).
3. Change the spec's header to `Status: Approved`, and update the [index](README.md).
4. Claude then runs the checks (traceability, links, registries) and pushes.

After that comes the build loop (`.claude/skills/spec-driven`):

```
plan → tests first (red) → implement (green) → review against spec
```

Claude writes the code in ship mode; you review it (H-29). The `gearlivo-reviewer` agent checks every change, the `gearlivo-debugger` agent handles bugs, and every feature ships a human explainer (H-30).

**Suggested first build slice once approved:**
1. commands-and-sync
2. workspace-and-team
3. asset-catalog
4. the rental-golden-path "reserve" path

That proves the exclusion constraint, offline queue and RLS end to end.
