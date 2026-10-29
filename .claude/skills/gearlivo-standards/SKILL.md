---
name: gearlivo-standards
description: Index of Gearlivo coding standards. Use when starting to write, review or refactor any Gearlivo application code, or when asked "which standard applies", "what are our TypeScript/React/Hono/Postgres/testing/security rules", or "how should I name or structure this". Routes to the right doc in docs/standards/, the path-scoped rule, and the right workflow skill.
---

# Gearlivo standards index

If the session is in coach mode, use this skill as a checklist to coach the founder; don't write the solution.

## 1. Gate

Check that the target spec in `docs/specs/` is **Approved** and every ADR it depends on is **Accepted**, per [`spec-driven`](../spec-driven/SKILL.md). If not, stop and say so. The only exception is a throwaway spike in `spikes/<name>/` with a `RESULT.md`.

## 2. Route

Read only the doc for the area you touch. Docs are the single source; rules and skills are pointers.

| Working on | Doc (in `docs/standards/`) | Rule (`.claude/rules/`) | Skill |
|---|---|---|---|
| Types, tsconfig, lint, module boundaries | `typescript.md` | `typescript.md`, `domain-and-contracts.md` | n/a |
| Web screens, forms, tables | `react-web.md` | `react-web.md` | `gearlivo-build-screen` |
| Mobile screens, lists, offline UI | `react-native.md` | `react-native.md` | `gearlivo-build-screen` |
| SDK (`packages/sdk`) | `react-web.md`, `react-native.md` | `sdk.md` | n/a |
| Write command, API route, jobs, logs | `hono-backend.md` | `hono-backend.md` | `gearlivo-add-command` |
| Migration, RLS, grants | `postgres-and-migrations.md` | `database.md` | `gearlivo-write-migration` |
| Tests | `testing.md` | `testing.md` | `gearlivo-write-tests` |
| Auth, links, sync rules, AI limits | `security.md` | `security.md` | n/a |
| Naming, errors, money, dates, i18n, flags | `shared-conventions.md` | `domain-and-contracts.md` | n/a |
| Review before "done" | `shared-conventions.md` (checklists) | n/a | `gearlivo-review` |
| Commit or PR text | `shared-conventions.md` (STD-SHR-09) | n/a | `gearlivo-commit` |
| Changing a standard, rules or skills | `README.md`, `ai-tooling.md` | n/a | n/a |

## 3. Always true

- Tenant isolation everywhere; money and custody are append-only; AI never commits; no tickets, chat or email features; UI never calls `fetch` or SQL.
- Write handlers follow: `can()` → validate → transaction (`SET LOCAL app.org_id` → rules → writes → outbox → `command_log`).
- Cite requirement IDs (`CMD-`, `GP-`, `EVD-`, `AIC-`, PRD IDs) in tests, commits and PRs.
- Open questions (`STD-OQ-01..10`) are in `docs/standards/README.md`. A rule tagged "pending STD-OQ-nn" uses the stated default until the founder decides.

## 4. If a standard seems wrong

Do not work around it. Raise it; changes go through a PR, plus an ADR if an Accepted decision changes.
