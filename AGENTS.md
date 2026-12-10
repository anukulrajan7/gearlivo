# AGENTS.md

Instructions for AI coding agents (Claude Code, Codex, Cursor, etc.) working in this repo.

## Spec gate (read first)

**Specs come before code.** Application code, scaffolding, package installs and framework setup for a feature start only after:
1. its spec in `docs/specs/` has status **Approved**, and
2. every ADR it depends on is **Accepted**.

Before that, the work is research, architecture and specs, following [`.claude/skills/spec-driven/SKILL.md`](.claude/skills/spec-driven/SKILL.md). The only exception is a throwaway spike in `spikes/<name>/` with a `RESULT.md`; spike code is never promoted.

## Employer non-overlap (hard rule)

The founder's employer builds task, ticket and messaging software. **Never** build:
- generic tickets, tasks, to-dos, boards, kanban or comment threads
- **email features** (inbox, threads, email intake or parsing)
- chat

Work items are typed Smart Actions tied to an asset or rental. System email is outbound OTP and transactional notices only. **Never read employer repositories or documents.**

Full rules: [`docs/product/scope-and-guardrails.md`](docs/product/scope-and-guardrails.md) §2.

## Source of truth

- Product scope: [`docs/product/PRD.md`](docs/product/PRD.md) + [`docs/product/scope-and-guardrails.md`](docs/product/scope-and-guardrails.md). Requirement IDs (e.g. `RNT-02`) are stable. Reference them in commits, PRs and ADRs.
- Feature behaviour: [`docs/specs/`](docs/specs/README.md). Spec requirement IDs (`CMD-`, `GP-`, `EVD-`, `AIC-`) are cited in commits and tests.
- Architecture: [`docs/architecture/README.md`](docs/architecture/README.md) and the ADRs in `docs/architecture/adr/`. Do not assume a stack that has no Accepted ADR.

## Hard rules

- **No generic ticketing.** No ticket object, ticket inbox, kanban board, custom ticket categories or generic SLA engine. Work items are typed Smart Actions (`DELIVER`, `COLLECT`, `RETURN`, `INSPECT`, `REPAIR`, `REPLACE`, `EXTEND`).
- **Respect the domain invariants** in PRD §5.1. Never weaken one to make a feature easier. If a requirement seems to conflict with one, stop and raise it.
- **Money and custody are append-only.** Corrections are new events or reversals, never updates in place.
- **AI never commits.** AI code paths may only produce proposals; committing inventory, money or liability requires an authorized human or validated policy.
- **Tenant isolation everywhere.** Every query, search, export, link and AI context is scoped to one organization.
- **Independent implementation.** Do not copy code, designs, specs or workflows from any employer's codebase.

## Architecture rules (see `docs/architecture/ARCHITECTURE.md`)

- **Stack:** Hono, PostgreSQL, PowerSync, React 19, React Native CLI, Turborepo. **Do not add Express, MongoDB, tRPC or a second realtime channel for DB data.**
- **Dependency direction:** `domain` imports no framework; `sdk` never imports `db`; apps never import each other.
- **UI code** never calls `fetch` or SQL directly. It uses `packages/sdk` hooks only.
- **Every write is a command** with a client-generated `command_id` (idempotency). Money, reservation and approval commands are online-only.
- **Every write handler** follows this order (CMD-008): authenticate → org check → idempotency replay lookup (a replay by a different actor, or a different payload hash or type, is rejected `IDEMPOTENCY_KEY_REUSED`) → `can()` → validate → transaction (`SET LOCAL app.org_id` → rules → writes → outbox → command_log).
- **Permissions:** defined in `packages/domain`. Never check roles by name in UI or handlers.
- **Migrations:** new tables get `org_id`, `ENABLE` + `FORCE ROW LEVEL SECURITY`, and a policy, in the same migration. Exception (ADR-0019, accepted 2026-12-01): the closed list of platform tables named in ADR-0019 may have no `org_id`; each is read only by `platform_ops` and audited.
- **PowerSync sync rules** are security code. Any change needs a matching leak test.

## Code standards

[`docs/standards/`](docs/standards/README.md) is the single source for how code is written (TypeScript, React web, React Native, Hono backend, Postgres and migrations, testing, security). Rule IDs (`STD-API-04`, `STD-DB-10`) are cited in reviews. Status: **Draft** until the founder approves them; they never override an Accepted ADR or the rules above.

## Conventions

- Record significant technical decisions as ADRs using [`docs/architecture/adr/0000-template.md`](docs/architecture/adr/0000-template.md).
- Tests for PRD §5.2 high-risk scenarios are required, not optional.
