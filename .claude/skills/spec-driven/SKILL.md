---
name: spec-driven
description: Gearlivo's build loop (research → architecture → spec → approval → tests → code → review). Use when starting any Gearlivo feature, or before writing application code, scaffolding, or installing packages.
---

# Spec-driven loop

Every feature moves through these gates in order. A gate is passed when its completion criterion is true, not when the step feels done.

| # | Step | Done when |
|---|---|---|
| 1 | **Research** the job to be done, and run the employer non-overlap check (`docs/product/scope-and-guardrails.md` §2) | `docs/research/<feature>.md` exists with sources and a verdict: CLEAR or RESHAPE |
| 2 | **Architecture impact**: does the feature touch more than one app or package, add a dependency, or change the data model? | Either "no impact" is stated, or a Proposed ADR exists |
| 3 | **Spec**: EARS requirements + Given/When/Then tests, from `docs/specs/_template.md` | The traceability check has zero orphans; status is Draft |
| 4 | **Founder approval** | Spec status is `Approved` and the ADRs it depends on are `Accepted`. **Code starts only after this gate.** |
| 5 | **Plan** | Tasks reference requirement IDs |
| 6 | **Tests first** (`mattpocock-skills:tdd`) | The new acceptance tests run and fail (red) |
| 7 | **Implement** | Tests pass (green) |
| 8 | **Review against the spec** (`mattpocock-skills:code-review`) | Every requirement is reported as met, with evidence |
| 9 | **Close** | The spec stays `Approved`. Any divergence is written back into the spec in the same PR. |

## Rules at every step

- Throwaway **spikes** that answer a spec question are allowed before step 4, only in `spikes/<name>/` with a `RESULT.md`. Spike code is never promoted; it is rewritten behind the spec.
- When the code must differ from the spec, change the spec first, then the code.
- Commits and PRs cite requirement IDs (`CMD-004`, `GP-012`, `EVD-007`).
- Never read employer (Wokay) repositories or documents for Gearlivo work.
