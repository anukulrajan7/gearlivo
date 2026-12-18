# Specs

**Specs come before code.** A feature's application code, scaffolding or package installs start only when:
1. its spec here has status **Approved**, and
2. every ADR it depends on is **Accepted**.

The full loop is in [`.claude/skills/spec-driven/SKILL.md`](../../.claude/skills/spec-driven/SKILL.md).

**Integration pass, 2026-12-01.** Five expert writers amended the Draft specs ("(amended 2026-12-01, integration)"). The integrator then applied their cross-file asks: [_vocabulary.md](_vocabulary.md) (59 composites plus 2 IP-gated, enum overlaps closed, platform notice scope), [COVERAGE.md](COVERAGE.md) §3.4, [PLAN.md](PLAN.md) §3 and the queue bookkeeping. Asks aimed at the Approved specs (commands-and-sync, workspace-and-team, asset-catalog) are rows 115 to 117 of [INTEGRATION-QUEUE.md](INTEGRATION-QUEUE.md), pending the founder, except the tag rewording in workspace-and-team. design-system now has one approval blocker left: the spike.

**Founder approval, 2026-12-18.** The founder approved all full specs ("all specs are approved"). Every Draft full spec above is now Approved; outlines stay Outline. evidence-video-ai is Approved for its v1 subset only. Gates that are not spec status are unchanged: the IP gate (F1, F2), lawyer review (LGL), CA review (PTI), the B1 gate (MKT), and every ADR that is still Proposed. Recorded as H-38 in [PLAN.md](PLAN.md) §5.

## Programme files

| File | Purpose |
|---|---|
| **[REVIEW-GUIDE.md](REVIEW-GUIDE.md)** | **Start here:** reading order, blockers, high-impact items, spikes, how to approve. For Wave 7, read [WAVE-7-DECISIONS](../strategy/WAVE-7-DECISIONS.md) first |
| [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md) | All 484 undecided open questions with proposed defaults (generated; rebuilt by script in Wave 7) |
| [INTEGRATION-QUEUE.md](INTEGRATION-QUEUE.md) | Cross-spec changes: Wave 5 (rows 1–62), Wave 7 (rows 63–114) and the 2026-12-01 integration pass (rows 115–117, changes for Approved specs, each pending founder acceptance) |
| [PLAN.md](PLAN.md) | Accepted programme plan: waves, decisions H-1…H-30, verification |
| [COVERAGE.md](COVERAGE.md) | Owner spec for each of the 110 PRD IDs; §5.2 scenario owners; §3 proposed addendum IDs (BIZ-01…37, RNT-13, FIN-11), pending D-13 |
| [_vocabulary.md](_vocabulary.md) | Canonical states, roles, ID formats, composites, reserved command names |
| [_template.md](_template.md) | Full spec template (EARS + Given/When/Then + 9-part UI/UX) |
| [_outline-template.md](_outline-template.md) | Outline template for P1/P2 |

## Index

Status values: `Planned` (not written yet) · `Outline` · `Draft` · `Reviewed` · `Approved` · `Superseded`.

### Full specs (P0)

| # | Spec | Req / test prefix | Wave | Status |
|---|---|---|---|---|
| 1 | [commands-and-sync](commands-and-sync/spec.md) | `CMD` / `CMT` | 1 ✓ | **Approved** (2026-10-30) |
| 2 | [design-system](design-system/spec.md) | `DS` / `DST` | 1 ✓ | Approved (founder, 2026-12-12; spike verdict RNR + NativeWind, Android) |
| 3 | [app-shell](app-shell/spec.md) | `SHL` / `SHT` | 1 ✓ | Approved (founder, 2026-12-12) |
| 4 | [workspace-and-team](workspace-and-team/spec.md) | `WSP` / `WST` | 2 ✓ | **Approved** (2026-10-30) |
| 5 | [asset-catalog](asset-catalog/spec.md) | `CAT` / `CTT` | 2 ✓ | **Approved** (2026-10-30) |
| 6 | [customers](customers/spec.md) | `CUR` / `CUT` | 2 ✓ | Approved (founder, 2026-12-18) |
| 7 | [secure-links](secure-links/spec.md) | `LNK` / `LNT` | 2 ✓ | Approved (founder, 2026-12-18) |
| 8 | [smart-actions](smart-actions/spec.md) | `SA` / `SAT` | 2 ✓ | Approved (founder, 2026-12-18) |
| 9 | [rental-golden-path](rental-golden-path/spec.md) | `GP` / `GPT` | 2 ✓ | Approved (founder, 2026-12-18) |
| 10 | [evidence-video-ai](evidence-video-ai/spec.md) | `EVD` / `EVT`, `AIC` / `AIT` | 2 ✓ | Approved (founder, 2026-12-18) for the v1 subset only; v1.x rows and AIC rows wait for ADR-0013 and ADR-0014 |
| 11 | [service-and-replacement](service-and-replacement/spec.md) | `SVC` / `SVT` | 3 ✓ | Approved (founder, 2026-12-18) |
| 12 | [extensions](extensions/spec.md) | `EXN` / `EXT` | 3 ✓ | Approved (founder, 2026-12-18) |
| 13 | [vendors](vendors/spec.md) | `VEN` / `VET` | 3 ✓ | Approved (founder, 2026-12-18) |
| 14 | [rental-finance](rental-finance/spec.md) | `RF` / `RFT` | 3 ✓ | Approved (founder, 2026-12-18) |
| 15 | [ai-intake](ai-intake/spec.md) | `ITK` / `ITT` | 3 ✓ | Approved (founder, 2026-12-18) |
| 16 | [notifications](notifications/spec.md) | `NTF` / `NTT` | 3 ✓ | Approved (founder, 2026-12-18) |
| 17 | [search-and-history](search-and-history/spec.md) | `SRH` / `SRT` | 3 ✓ | Approved (founder, 2026-12-18) |
| 18 | [home-and-reports](home-and-reports/spec.md) | `HOM` / `HMT` | 4 ✓ | Approved (founder, 2026-12-18) |
| 19 | [onboarding-and-import](onboarding-and-import/spec.md) | `ONB` / `ONT` | 4 ✓ | Approved (founder, 2026-12-18) |

### Outline specs (P1/P2)

| # | Spec | Reserved prefix | Status |
|---|---|---|---|
| O1 | [data-export-and-integrations](data-export-and-integrations/spec.md) | `DXI` | Outline |
| O2 | [branches-and-stock-locations](branches-and-stock-locations/spec.md) | `BRS` | Outline |
| O3 | [asset-lifecycle-advanced](asset-lifecycle-advanced/spec.md) | `ALA` | Outline |
| O4 | [corporate-client-access](corporate-client-access/spec.md) | `CCA` | Outline |
| O5 | recurring-billing-and-swaps | `RBS` | **Promoted in Wave 7** to a full spec (now Approved) for the v1 slice (see the Wave 7 table below) |
| O6 | payments-and-tax-invoices | `PTI` | **Promoted in Wave 7** to a full spec (now Approved) for the v1 slice (see the Wave 7 table below) |
| O7 | [booking-storefront](booking-storefront/spec.md) | `BKS` | Outline |
| O8 | [policies-templates-and-custom-roles](policies-templates-and-custom-roles/spec.md) | `PTR` | Outline |
| O9 | [courier-and-bulk-handover](courier-and-bulk-handover/spec.md) | `CBH` | Outline |
| O10 | [insights-and-analytics](insights-and-analytics/spec.md) | `INS` | Outline |
| O11 | [parts-and-purchasing](parts-and-purchasing/spec.md) | `PPU` | Outline |
| O12 | [reminders-and-channels](reminders-and-channels/spec.md) | `RCH` | Outline |
| O13 | [ai-assistants-advanced](ai-assistants-advanced/spec.md) | `AAD` | Outline |

### Wave 7: sellability specs (Approved, founder, 2026-12-18)

Read [WAVE-7-DECISIONS](../strategy/WAVE-7-DECISIONS.md) first. Each spec tags requirements `v1` or `v1.x`; a spec can be Approved for its `v1` subset. B1 gates every outward-facing or money-taking part.

| # | Spec | Req / test prefix | Wave | Status |
|---|---|---|---|---|
| 20 | [plans-and-subscription](plans-and-subscription/spec.md) | `SUB` / `SBT` | 7 | Approved (founder, 2026-12-18) |
| 21 | [privacy-terms-and-data-lifecycle](privacy-terms-and-data-lifecycle/spec.md) | `LGL` / `LGT` | 7 | Approved (founder, 2026-12-18). Lawyer review still required before release |
| 22 | [platform-admin-and-support](platform-admin-and-support/spec.md) | `ADM` / `ADT` | 7 | Approved (founder, 2026-12-18). ADR-0019 Accepted 2026-12-01 (amended 2026-12-01, review) |
| 23 | [product-telemetry](product-telemetry/spec.md) | `TEL` / `TLT` | 7 | Approved (founder, 2026-12-18) |
| 24 | [platform-operations-and-trust](platform-operations-and-trust/spec.md) | `OPS` / `OPT` | 7 | Approved (founder, 2026-12-18) |
| 25 | [mobile-release-and-versioning](mobile-release-and-versioning/spec.md) | `REL` / `RLT` | 7 | Approved (founder, 2026-12-18) |
| 26 | [marketing-site-and-free-tools](marketing-site-and-free-tools/spec.md) | `MKT` / `MKS` | 7 | Approved (founder, 2026-12-18). Gate unchanged: B1 gate |
| 27 | [recurring-billing-and-swaps](recurring-billing-and-swaps/spec.md) (v1 slice: monthly schedule, RNT-13) | `RBS` / `RBT` | 7 (promoted from outline O5) | Approved (founder, 2026-12-18) |
| 28 | [payments-and-tax-invoices](payments-and-tax-invoices/spec.md) (v1 slice: GST tax invoice and credit note, FIN-11) | `PTI` / `PTT` | 7 (promoted from outline O6) | Approved (founder, 2026-12-18). CA review still required before release |

Amended in Wave 7: workspace-and-team, rental-golden-path, onboarding-and-import, design-system, evidence-video-ai, app-shell, home-and-reports, smart-actions. Feature-spec content changes to rental-finance, extensions, customers, asset-catalog, notifications and secure-links are tracked in [INTEGRATION-QUEUE](INTEGRATION-QUEUE.md).

### Future full specs, IP-gated (H-23)

The spec may be written now. **Code is blocked until the employment/IP check passes.**

| # | Spec | Req / test prefix | Status |
|---|---|---|---|
| F1 | [rental-messaging](rental-messaging/spec.md) | `MSG` / `MST` | Approved (founder, 2026-12-18). Gate unchanged: IP gate, no code until the employment/IP check passes |
| F2 | [ai-voice-receptionist](ai-voice-receptionist/spec.md) | `AVR` / `AVT` | Approved (founder, 2026-12-18). Gate unchanged: IP gate, no code until the employment/IP check passes |

Each spec lives at `docs/specs/<name>/spec.md`. A row is linked here once the spec exists.

### Registered prefixes (Wave 7 additions)

Requirement / test prefixes added in Wave 7. None collides with a PRD prefix (`FND AST CUS RNT ACT HND SRV VND FIN COM AI RPT CFG`, plus the proposed `BIZ`).

| Spec | Requirement | Test | Screen | Open question | Copy namespace |
|---|---|---|---|---|---|
| plans-and-subscription | `SUB-` | `SBT-` | `SUB-S` | `SUB-OQ-` | `sub.` |
| privacy-terms-and-data-lifecycle | `LGL-` | `LGT-` | `LGL-S` | `LGL-OQ-` | `lgl.` |
| platform-admin-and-support | `ADM-` | `ADT-` | `ADM-S` | `ADM-OQ-` | `adm.` |
| product-telemetry | `TEL-` | `TLT-` | `TEL-S` | `TEL-OQ-` | `tel.` |
| platform-operations-and-trust | `OPS-` | `OPT-` | `OPS-S` | `OPS-OQ-` | `ops.` |
| mobile-release-and-versioning | `REL-` | `RLT-` | `REL-S` | `REL-OQ-` | `rel.` |
| marketing-site-and-free-tools | `MKT-` | `MKS-` | `MKT-S` | `MKT-OQ-` | `mkt.` |
| recurring-billing-and-swaps (promoted) | `RBS-` | `RBT-` | `RBS-S` | `RBS-OQ-` | `rbs.` |
| payments-and-tax-invoices (promoted) | `PTI-` | `PTT-` | `PTI-S` | `PTI-OQ-` | `pti.` |

## Rules

- **Format:** [_template.md](_template.md) or [_outline-template.md](_outline-template.md). Requirements use EARS form (*When / While / If … then / Where … the system shall …*). Acceptance tests use Given / When / Then.
- **Ownership:** each PRD ID has exactly one owner ([COVERAGE.md](COVERAGE.md)). Other specs list it as *contributed*.
- **Traceability:** every requirement has a test, or is marked *verified by review* / *verified by design review*. Every test proves at least one requirement.
- **Vocabulary:** use [_vocabulary.md](_vocabulary.md) names exactly.
- **Non-overlap:** every spec fills its §2.1 check against [scope-and-guardrails](../product/scope-and-guardrails.md) §2 before it can be Approved.
- **Shared files** have a single writer (see [PLAN.md §4](PLAN.md#4-waves)).
