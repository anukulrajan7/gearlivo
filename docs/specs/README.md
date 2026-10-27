# Specs

**Specs come before code.** A feature's application code, scaffolding or package installs start only when:
1. its spec here has status **Approved**, and
2. every ADR it depends on is **Accepted**.

The full loop is in [`.claude/skills/spec-driven/SKILL.md`](../../.claude/skills/spec-driven/SKILL.md).

## Index

| Spec | Requirement / test prefix | Status | Depends on |
|---|---|---|---|
| [Commands & sync](commands-and-sync/spec.md) | `CMD-` / `CMT-` | Draft | ADR-0004, ADR-0006, ADR-0012 |
| [Rental golden path: rent → handover → return](rental-golden-path/spec.md) | `GP-` / `GPT-` | Draft | Commands & sync; ADR-0001, ADR-0002, ADR-0006 |
| [Evidence, video upload & AI condition comparison](evidence-video-ai/spec.md) | `EVD-`, `AIC-` / `EVT-`, `AIT-` | Draft | Commands & sync; ADR-0009, ADR-0013, ADR-0014 |

## Rules

- **Format:** [`_template.md`](_template.md). Requirements are written in EARS form (*When / While / If … then / Where … the system shall …*). Acceptance tests are written as Given / When / Then.
- **Traceability:** every requirement has at least one test or is marked *verified by review*. Every test proves at least one requirement. Zero orphans.
- **PRD IDs** (`RNT-02`, `HND-04`) are cited in each requirement row, so product scope stays traceable.
- **Non-overlap:** every spec passes the check in [`../product/scope-and-guardrails.md`](../product/scope-and-guardrails.md) §2 before it can be Approved.
