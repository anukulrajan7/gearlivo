# Specs

**Specs come before code.** A feature's application code, scaffolding or package installs start only when:
1. its spec here has status **Approved**, and
2. every ADR it depends on is **Accepted**.

The full loop is in [`.claude/skills/spec-driven/SKILL.md`](../../.claude/skills/spec-driven/SKILL.md).

## Programme files

| File | Purpose |
|---|---|
| **[REVIEW-GUIDE.md](REVIEW-GUIDE.md)** | **Start here:** reading order, blockers, high-impact items, spikes, how to approve |
| [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md) | All 288 undecided open questions with proposed defaults (generated) |
| [INTEGRATION-QUEUE.md](INTEGRATION-QUEUE.md) | Cross-spec changes applied in Wave 5 (53 items; 4 left for founder or approval) |
| [PLAN.md](PLAN.md) | Accepted programme plan: waves, decisions H-1…H-26, verification |
| [COVERAGE.md](COVERAGE.md) | Owner spec for each of the 110 PRD IDs; §5.2 scenario owners |
| [_vocabulary.md](_vocabulary.md) | Canonical states, roles, ID formats, composites, reserved command names |
| [_template.md](_template.md) | Full spec template (EARS + Given/When/Then + 9-part UI/UX) |
| [_outline-template.md](_outline-template.md) | Outline template for P1/P2 |

## Index

Status values: `Planned` (not written yet) · `Outline` · `Draft` · `Reviewed` · `Approved` · `Superseded`.

### Full specs (P0)

| # | Spec | Req / test prefix | Wave | Status |
|---|---|---|---|---|
| 1 | [commands-and-sync](commands-and-sync/spec.md) | `CMD` / `CMT` | 1 ✓ | Draft |
| 2 | [design-system](design-system/spec.md) | `DS` / `DST` | 1 ✓ | Draft (blocked: ADR-0015/0016, spike) |
| 3 | [app-shell](app-shell/spec.md) | `SHL` / `SHT` | 1 ✓ | Draft |
| 4 | [workspace-and-team](workspace-and-team/spec.md) | `WSP` / `WST` | 2 ✓ | Draft |
| 5 | [asset-catalog](asset-catalog/spec.md) | `CAT` / `CTT` | 2 ✓ | Draft |
| 6 | [customers](customers/spec.md) | `CUR` / `CUT` | 2 ✓ | Draft |
| 7 | [secure-links](secure-links/spec.md) | `LNK` / `LNT` | 2 ✓ | Draft |
| 8 | [smart-actions](smart-actions/spec.md) | `SA` / `SAT` | 2 ✓ | Draft |
| 9 | [rental-golden-path](rental-golden-path/spec.md) | `GP` / `GPT` | 2 ✓ | Draft |
| 10 | [evidence-video-ai](evidence-video-ai/spec.md) | `EVD` / `EVT`, `AIC` / `AIT` | 2 ✓ | Draft |
| 11 | [service-and-replacement](service-and-replacement/spec.md) | `SVC` / `SVT` | 3 ✓ | Draft |
| 12 | [extensions](extensions/spec.md) | `EXN` / `EXT` | 3 ✓ | Draft |
| 13 | [vendors](vendors/spec.md) | `VEN` / `VET` | 3 ✓ | Draft |
| 14 | [rental-finance](rental-finance/spec.md) | `RF` / `RFT` | 3 ✓ | Draft |
| 15 | [ai-intake](ai-intake/spec.md) | `ITK` / `ITT` | 3 ✓ | Draft |
| 16 | [notifications](notifications/spec.md) | `NTF` / `NTT` | 3 ✓ | Draft |
| 17 | [search-and-history](search-and-history/spec.md) | `SRH` / `SRT` | 3 ✓ | Draft |
| 18 | [home-and-reports](home-and-reports/spec.md) | `HOM` / `HMT` | 4 ✓ | Draft |
| 19 | [onboarding-and-import](onboarding-and-import/spec.md) | `ONB` / `ONT` | 4 ✓ | Draft |

### Outline specs (P1/P2)

| # | Spec | Reserved prefix | Status |
|---|---|---|---|
| O1 | [data-export-and-integrations](data-export-and-integrations/spec.md) | `DXI` | Outline |
| O2 | [branches-and-stock-locations](branches-and-stock-locations/spec.md) | `BRS` | Outline |
| O3 | [asset-lifecycle-advanced](asset-lifecycle-advanced/spec.md) | `ALA` | Outline |
| O4 | [corporate-client-access](corporate-client-access/spec.md) | `CCA` | Outline |
| O5 | [recurring-billing-and-swaps](recurring-billing-and-swaps/spec.md) | `RBS` | Outline |
| O6 | [payments-and-tax-invoices](payments-and-tax-invoices/spec.md) | `PTI` | Outline |
| O7 | [booking-storefront](booking-storefront/spec.md) | `BKS` | Outline |
| O8 | [policies-templates-and-custom-roles](policies-templates-and-custom-roles/spec.md) | `PTR` | Outline |
| O9 | [courier-and-bulk-handover](courier-and-bulk-handover/spec.md) | `CBH` | Outline |
| O10 | [insights-and-analytics](insights-and-analytics/spec.md) | `INS` | Outline |
| O11 | [parts-and-purchasing](parts-and-purchasing/spec.md) | `PPU` | Outline |
| O12 | [reminders-and-channels](reminders-and-channels/spec.md) | `RCH` | Outline |
| O13 | [ai-assistants-advanced](ai-assistants-advanced/spec.md) | `AAD` | Outline |

### Future full specs, IP-gated (H-23)

The spec may be written now. **Code is blocked until the employment/IP check passes.**

| # | Spec | Req / test prefix | Status |
|---|---|---|---|
| F1 | [rental-messaging](rental-messaging/spec.md) | `MSG` / `MST` | Draft (IP gate) |
| F2 | [ai-voice-receptionist](ai-voice-receptionist/spec.md) | `AVR` / `AVT` | Draft (IP gate) |

Each spec lives at `docs/specs/<name>/spec.md`. A row is linked here once the spec exists.

## Rules

- **Format:** [_template.md](_template.md) or [_outline-template.md](_outline-template.md). Requirements use EARS form (*When / While / If … then / Where … the system shall …*). Acceptance tests use Given / When / Then.
- **Ownership:** each PRD ID has exactly one owner ([COVERAGE.md](COVERAGE.md)). Other specs list it as *contributed*.
- **Traceability:** every requirement has a test, or is marked *verified by review* / *verified by design review*. Every test proves at least one requirement.
- **Vocabulary:** use [_vocabulary.md](_vocabulary.md) names exactly.
- **Non-overlap:** every spec fills its §2.1 check against [scope-and-guardrails](../product/scope-and-guardrails.md) §2 before it can be Approved.
- **Shared files** have a single writer (see [PLAN.md §4](PLAN.md#4-waves)).
