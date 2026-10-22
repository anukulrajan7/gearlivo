# AGENTS.md

Instructions for AI coding agents (Claude Code, Codex, Cursor, etc.) working in this repo.

## Source of truth

- Product scope: [`docs/product/PRD.md`](docs/product/PRD.md). Requirement IDs (e.g. `RNT-02`) are stable. Reference them in commits, PRs and ADRs.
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
- **Every write handler** follows this order: `can()` → validate → transaction (`SET LOCAL app.org_id` → rules → writes → outbox → command_log).
- **Permissions:** defined in `packages/domain`. Never check roles by name in UI or handlers.
- **Migrations:** new tables get `org_id`, `ENABLE` + `FORCE ROW LEVEL SECURITY`, and a policy, in the same migration.
- **PowerSync sync rules** are security code. Any change needs a matching leak test.

## Conventions

- Record significant technical decisions as ADRs using [`docs/architecture/adr/0000-template.md`](docs/architecture/adr/0000-template.md).
- Tests for PRD §5.2 high-risk scenarios are required, not optional.
