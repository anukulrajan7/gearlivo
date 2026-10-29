---
paths:
  - "apps/**"
  - "packages/**"
---

# Human-readable docs rules

The founder reviews AI-written code, so every change must be easy to understand and debug.

Top MUST rules (full list in `docs/standards/human-docs.md`):

- **STD-DOC-01** Every app and package has a `README.md` "How it works": plain-English purpose, an analogy, a flow diagram, main files, how to run and test.
- **STD-DOC-02** Every feature or command ships `docs/explainers/<feature>.md` in the same PR, from `docs/explainers/_template.md`.
- **STD-DOC-03** The explainer has all seven sections: what it does, requirement IDs, flow (screen → SDK → API → DB → outbox), where data lives (tables and RLS), known failure modes, local debugging, official docs used.
- **STD-DOC-05** "Known failure modes" is a table: symptom, likely cause, where to look, log fields. Every bug fix adds a row.
- **STD-DOC-06** Comments explain why, not what. Every non-obvious rule cites its requirement ID.
- **STD-DOC-07** Research first. Before using a library API, read its official docs and record the version and key facts in the explainer. No guessing APIs.
- **STD-DOC-09** Behaviour changed? Update the explainer, README and diagrams in the same PR.
- **STD-DOC-10** The `gearlivo-reviewer` agent fails a PR whose explainer is missing or stale.
- **STD-DOC-11** Simple English: short sentences, define each jargon term once.

Before you finish:

1. Create or update `docs/explainers/<feature>.md` and the package `README.md`.
2. Check the requirement IDs in the explainer match the test names.
3. Run the `gearlivo-reviewer` agent.

When something breaks, use the `gearlivo-debugger` agent. It adds the bug to the explainer's failure-modes table.

AVOID: pasting long code into explainers (link the file); explaining what the code does in comments instead of why.

Full standard: [`docs/standards/human-docs.md`](../../docs/standards/human-docs.md)
