---
name: gearlivo-review
description: Review Gearlivo changes against the standards checklist and requirement-ID traceability (tenant scope, can(), idempotency, boundaries, money and dates, a11y, i18n, migration phase, sync-rule leak tests). Use before declaring work complete, when asked to "review this PR/diff/change", or when checking that every spec requirement has evidence.
---

# Gearlivo review

If the session is in coach mode, use this skill as a checklist to coach the founder; don't write the solution.

## 1. Gate

Check that the target spec is **Approved** and its ADRs are **Accepted**, per [`spec-driven`](../spec-driven/SKILL.md). If not, stop: code for that spec should not exist yet. Spikes in `spikes/` with a `RESULT.md` are reviewed for the spike question only.

## 2. Traceability

1. List the requirement IDs the change claims (`CMD-`, `GP-`, `EVD-`, `AIC-`, PRD IDs) from the commit, PR and spec.
2. For each ID, find the test that cites it and say whether it passes.
3. Report each requirement as **met with evidence**, **partly met**, or **not met**.
4. Flag orphans: behaviour with no ID, or an ID with no test. If code must differ from the spec, the spec changes first (same PR).

## 3. Standards checklist

Walk the **Code-review checklist** in [`docs/standards/shared-conventions.md`](../../../docs/standards/shared-conventions.md) item by item, then the **PR checklist**. Open the area doc only for items that apply:

- types and boundaries: [`typescript.md`](../../../docs/standards/typescript.md)
- security, tenancy, links, sync rules, AI: [`security.md`](../../../docs/standards/security.md)
- other areas: the doc named in [`README.md`](../../../docs/standards/README.md)

## 4. Hard-rule sweep

Fail the review on any of these, whatever else is good:
- a cross-tenant read, or a query without org scope
- money or custody updated in place
- an AI path that commits
- UI code that calls `fetch` or SQL
- anything resembling tickets, chat or email intake
- a sync-rule change with no leak test

## 5. Explainer and agent

Check STD-DOC ([`human-docs.md`](../../../docs/standards/human-docs.md)): `docs/explainers/<feature>.md` and the package README exist, are current, and list the official docs used. A missing or stale explainer is a Blocker (STD-DOC-10). Then run the `gearlivo-reviewer` agent for an independent pass and merge its findings into the report.

## 6. Report

Group findings as **Blocker**, **Should fix** and **Nit:** (optional, prefixed). Cite rule IDs (for example `STD-TS-03`). Approve when the change clearly improves code health, even if not perfect. Mention any rule that depends on an open question as "(default, pending STD-OQ-nn)" and do not block on it.
