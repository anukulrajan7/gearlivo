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

## Conventions

- Record significant technical decisions as ADRs using [`docs/architecture/adr/0000-template.md`](docs/architecture/adr/0000-template.md).
- Tests for PRD §5.2 high-risk scenarios are required, not optional.
