# Standard: human-readable docs

- **Status:** Draft (founder review)
- **Date:** 2026-10-29
- **Applies to:** every app, package, feature and command under `apps/*` and `packages/*`; `docs/explainers/`
- **Source research:** founder decision of 2026-10-29 (Claude writes the code, the founder reviews it, so every change must be easy to understand)
- **Related:** [README](README.md) · [shared-conventions](shared-conventions.md) · [testing](testing.md) · [hono-backend](hono-backend.md) · [`docs/explainers/_template.md`](../explainers/_template.md)

Levels: **MUST** is a blocker, **SHOULD** needs a reason to skip, **AVOID** needs a reason to do. `(default, pending STD-OQ-nn)` means the research default applies until the founder answers. **[unverified]** means the research did not confirm it in an opened source.

## 1. Why this exists

In this project an AI agent writes most of the code and the founder reviews it. The founder can only review and debug what they understand. So every code change ships with a short note in simple English: what it does, how the data flows, and where to look when it breaks.

Model to copy: a beginner-friendly "HOW-IT-WORKS" note with an analogy, a plain-language flow and a "where to look when it breaks" section.

## 2. Rules

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-DOC-01 | MUST | Every app and package has a `README.md` with a "How it works" section: a one-paragraph purpose in plain English, an analogy, a flow diagram (Mermaid or ASCII), the main files and what each does, and how to run and test it. | A new reader can learn a package in five minutes without opening the code. | review (`gearlivo-reviewer`), PR checklist |
| STD-DOC-02 | MUST | Every feature or command ships `docs/explainers/<feature>.md` in the same PR, written from `docs/explainers/_template.md`. | Understanding must arrive with the code, not later. | review, PR checklist |
| STD-DOC-03 | MUST | An explainer has all seven template sections: what it does; requirement IDs; the step-by-step flow (screen → SDK → API → DB → outbox); where the data lives (tables and RLS); known failure modes; how to debug locally; links to the official docs used. Say "n/a" with a reason for a layer that does not apply. | A fixed shape makes every note easy to scan. | review, `scripts/check-explainers.ts` (planned) |
| STD-DOC-04 | MUST | The explainer lists every requirement ID the feature covers (`CMD-`, `GP-`, `EVD-`, `AIC-`, PRD IDs), the same IDs as the tests. | Links the plain-English note to the spec and the tests. | review, traceability script (planned) |
| STD-DOC-05 | MUST | "Known failure modes" is a table with the columns: symptom, likely cause, where to look, log fields (`request_id`, `org_id`, `command_id`, ...). Every bug fix adds a row. | Turns each bug into a faster next diagnosis. | review, `gearlivo-debugger` agent |
| STD-DOC-06 | MUST | Comments explain why, not what. Every non-obvious rule in code cites its requirement ID (for example `// CMD-011: same command_id with another payload is a conflict`). | Code already says what it does; only the reason is lost. | review, lint (planned) |
| STD-DOC-07 | MUST | Research first: before using a library API, read its official docs. Record the library, its version, and the key facts in the explainer's references. Do not guess APIs. | Guessed APIs break at runtime and hide wrong assumptions. | review |
| STD-DOC-08 | MUST | Use official sources only for the references (vendor docs, RFCs, standards). Mark anything not confirmed in a primary source as **[unverified]**. | The founder must be able to trust and re-check each fact. | review |
| STD-DOC-09 | MUST | When behaviour changes, update the explainer, the package README and any diagram in the same PR. | A stale note is worse than none: it misleads. | review |
| STD-DOC-10 | MUST | The reviewer agent fails a PR whose explainer is missing or stale (verdict CHANGES REQUESTED, severity Blocker). | Gives the rule a real consequence. | `gearlivo-reviewer` agent, `gearlivo-review` skill |
| STD-DOC-11 | MUST | Write in simple English: short sentences, active voice, and define each jargon term once (first use, or in a glossary link). | The reader is a busy founder, not a specialist. | review |
| STD-DOC-12 | SHOULD | The explainer's flow section uses a numbered list or a Mermaid sequence diagram, and names the real file for each step. | Lets the reader jump from the note to the code. | review |
| STD-DOC-13 | SHOULD | Start each explainer with an everyday analogy (one or two sentences) and say where the analogy breaks down. | Analogies help understanding but can mislead if taken too far. | review |
| STD-DOC-14 | SHOULD | The debug section gives copy-paste commands and an example log line with the expected fields. | Shortens the time from symptom to cause. | review |
| STD-DOC-15 | AVOID | Pasting long code into explainers or READMEs; link to the file instead. | Pasted code goes stale quickly. | review |

## 3. Notes

- **Where files live:** package notes in `apps/<app>/README.md` and `packages/<pkg>/README.md`; feature notes in `docs/explainers/<feature>.md`.
- **Spike code:** a spike's `RESULT.md` replaces the explainer; spike code is never promoted (AGENTS.md).
- **Docs-only changes** (specs, ADRs, standards) need no explainer; they are already documents.
- **Same-PR rule:** the explainer is part of the definition of done, next to the tests (STD-TEST-02).
