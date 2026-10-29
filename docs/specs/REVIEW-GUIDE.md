# Founder review guide

- **Date:** 2026-10-29
- **State:** All specs written and integrated (Waves 0–6). Wave 6 added Gate-1 research notes for all 13 outlines and Draft code standards in [`docs/standards/`](../standards/README.md). **Nothing is Approved yet**, so no product code may start (spec gate, AGENTS.md).
- **Your job:** read, decide, and move specs from **Draft → Approved**.

## 1. What exists

| | Count |
|---|---|
| Full specs (P0 + 2 future, IP-gated) | 21 |
| Outline specs (P1/P2) | 13 |
| Requirements (EARS) | 1,072 |
| Acceptance tests (Given/When/Then) | 1,207 |
| PRD IDs with exactly one owner | 110 / 110 ([COVERAGE](COVERAGE.md)) |
| Commands in the registry / error codes | 174 / 92 ([commands-and-sync §5](commands-and-sync/spec.md)) |
| Permission keys in the role matrix | ~104 ([workspace-and-team Appendix A](workspace-and-team/spec.md)) |
| Open questions with a proposed default | 288 ([OPEN-QUESTIONS](OPEN-QUESTIONS.md)) |
| Research notes (Gate 1) | 34 / 34 specs ([docs/research](../research/)) |
| Code standards (Draft) | 10 docs, 186 `STD-` rules, 9 path rules, 7 skills; 10 `STD-OQ` + 5 points to confirm ([standards README](../standards/README.md)) |
| Founder decisions recorded | H-1 … H-26 ([PLAN §5](PLAN.md#5-founder-decisions-defaults-accepted-2026-10-27)) |
| Clickable prototype (57 screens) | `cd docs/prototype && pnpm dev` → http://localhost:5180 |

**Integrity checks** (2026-10-28):
- 0 duplicate IDs
- 0 untested requirements
- 0 tests citing unknown requirements
- 0 bare `OQ-`
- 0 broken links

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
| 7. Outlines | The 13 outline specs in the [index](README.md) | Check intent and verdicts only; new OQs and queue rows 54–62 came from Wave 6 research |
| 8. Code standards | [standards README](../standards/README.md) first (STD-OQ-01..10, points to confirm), then the doc for the stack you will build first | Approve before the first build slice; rules and skills point at these docs |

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
