# Gearlivo coding standards

- **Status:** Draft (founder review)
- **Date:** 2026-10-29
- **Applies to:** all code under `apps/*` and `packages/*` once the spec gate opens for a feature
- **Source research:** [`docs/research/code-standards.md`](../research/code-standards.md)

## Purpose

These standards say how Gearlivo code is written, so a solo founder and AI agents produce the same kind of code. They sit under [`AGENTS.md`](../../AGENTS.md) and the Accepted ADRs. They never override either. If a standard seems to conflict with an Accepted ADR, stop and raise it (see "Changing a standard").

The spec gate still applies: no application code before the spec is Approved and its ADRs are Accepted ([`spec-driven` skill](../../.claude/skills/spec-driven/SKILL.md)). Until code exists, these docs are specs for the checks that will enforce them.

## What MUST / SHOULD / AVOID mean

| Level | Meaning | Breaking it |
|---|---|---|
| **MUST** | Required. The check should fail the build or block review. | Needs an ADR or an approved spec change |
| **SHOULD** | The default. Deviation is fine with a reason in the PR. | Reviewer asks "why?" |
| **AVOID** | Usually wrong. Allowed only with a short written reason (for example `@ts-expect-error: reason`). | Reviewer asks "why?" |

Every rule has a stable ID (`STD-TS-03`). IDs are never reused. Rules may carry these tags:
- **(default, pending STD-OQ-nn)**: the rule follows the default answer to an open question below, which the founder has not decided yet.
- **[unverified]**: the research note could not confirm the claim in a primary source. Treat as a proposal.

## Hard rules these standards never weaken

Tenant isolation everywhere. Money and custody are append-only. AI never commits (proposals only). No tickets, chat or email features. UI never calls `fetch` or SQL. Full text: [`AGENTS.md`](../../AGENTS.md).

## Index

| Doc | Prefix | Owner area | Rules / skill |
|---|---|---|---|
| [`README.md`](README.md) | n/a | this index, open questions | `gearlivo-standards` |
| [`typescript.md`](typescript.md) | `STD-TS` | tsconfig, ESLint, types, module boundaries | rules `typescript.md`, `domain-and-contracts.md` |
| [`react-web.md`](react-web.md) | `STD-WEB`, `STD-SDK` | React 19 web, forms, tables, a11y | rule `react-web.md`; skill `gearlivo-build-screen` |
| [`react-native.md`](react-native.md) | `STD-RN` | React Native CLI, lists, offline UI | rule `react-native.md`; skill `gearlivo-build-screen` |
| [`hono-backend.md`](hono-backend.md) | `STD-API` | Hono, commands, errors, jobs, logs | rule `hono-backend.md`; skill `gearlivo-add-command` |
| [`postgres-and-migrations.md`](postgres-and-migrations.md) | `STD-DB` | RLS, grants, migrations | rule `database.md`; skill `gearlivo-write-migration` |
| [`testing.md`](testing.md) | `STD-TEST` | test shape, leak tests, e2e | rule `testing.md`; skill `gearlivo-write-tests` |
| [`security.md`](security.md) | `STD-SEC` | OWASP mapping, secrets, AI limits | rule `security.md` |
| [`shared-conventions.md`](shared-conventions.md) | `STD-SHR` | naming, errors, money, dates, i18n, commits, checklists | skills `gearlivo-review`, `gearlivo-commit` |
| [`human-docs.md`](human-docs.md) | `STD-DOC` | READMEs, feature explainers, comments, research-first | rule `human-docs.md`; agents `gearlivo-reviewer`, `gearlivo-debugger` |
| [`ai-tooling.md`](ai-tooling.md) | `STD-AI` | how rules and skills map to docs | all skills |

The `sdk` rule (`.claude/rules/sdk.md`) points to `react-web.md` and `react-native.md`.

## Docs are the single source

The docs in `docs/standards/` are the only place a standard is written in full. Files in `.claude/rules/` and `.claude/skills/` are thin pointers: a short list of the hardest MUSTs by ID, plus a link. Never copy rule text into a rule or skill and edit it there. Change the doc, then adjust the pointer. See [`ai-tooling.md`](ai-tooling.md).

## Changing a standard

1. Open a PR that edits the doc. Keep rule IDs stable; retire a rule by marking it "Retired" rather than deleting its ID.
2. If the change contradicts an **Accepted** ADR or `AGENTS.md`, the PR must also add a new ADR (Proposed, then Accepted) that supersedes the old decision. The standard changes only after that ADR is Accepted.
3. If the change adds or moves an enforcement check, update the "Enforced by" cell in the same PR.
4. Update the pointer rules and skills if the MUST list changed.
5. The founder approves. Status stays "Draft (founder review)" until then.

## Planned enforcement files

Planned, created by the first approved spec's tasks (STD-OQ-10). Do not create them before that. Until then, the docs state the intended check.

- `packages/config/tsconfig.base.json`
- `packages/config/eslint.config.js`
- `.dependency-cruiser.cjs`
- `scripts/check-migrations.ts`
- `scripts/check-traceability.ts`
- `scripts/check-rls-catalog.ts`
- commitlint config
- PR template

## Open questions

Renumbered from research §5. Each default is what the docs assume today. The founder fills the last column.

| ID | Question | Proposed default | Founder decision |
|---|---|---|---|
| STD-OQ-01 | Allow zod in `packages/domain`? | Zod only in `contracts`; domain stays dependency-free and `contracts` wraps it | |
| STD-OQ-02 | Own `Result` type or a library? | Own 20-line type, no library | |
| STD-OQ-03 | Money type: `number` vs `bigint` | `bigint` in domain, string in JSON, `bigint` in DB; revisit after the Hermes spike | |
| STD-OQ-04 | Idempotency lookup order and replay visibility | Lookup keyed `(org_id, command_id)`, store `actor_id`; a replay by a different actor gets an `IDEMPOTENCY_KEY_REUSED`-style rejection | Resolved 2026-12-10 (founder): follow CMD-008; lookup before `can()`; a different actor, payload hash or type is rejected `IDEMPOTENCY_KEY_REUSED` |
| STD-OQ-05 | Batch endpoint rejection model | Always 2xx with per-command results; 5xx only for temporary faults | |
| STD-OQ-06 | React Compiler on? | Lint diagnostics now; compiler in web after the spike; in mobile only after the RNR/NativeWind spike passes | |
| STD-OQ-07 | Boundary tooling | `no-restricted-imports` + `eslint-plugin-boundaries` for rules, `dependency-cruiser` for cycles, `turbo boundaries` informational only | |
| STD-OQ-08 | Migration rollback policy | Forward-only; expand/contract; contract step only after the minimum supported mobile version moves past it | |
| STD-OQ-09 | Rules vs skills split | Path-scoped rules per area (short), skills for the workflows, docs as the single source | |
| STD-OQ-10 | Who owns enforcement scripts while no code exists? | Written as part of the first approved spec's task list; docs state the intended check until then | |

## Points to confirm

Research §3 found no hard conflict with an Accepted ADR. These five need the founder to confirm. None is overridden.

| # | Point | Touches |
|---|---|---|
| 1 | **Resolved 2026-12-10 (founder).** One canonical order for the idempotency lookup versus `can()`; a replay must not reveal another actor's stored result (STD-OQ-04) | `docs/specs/commands-and-sync/spec.md` (CMD-008), [`AGENTS.md`](../../AGENTS.md) write-handler order, [ARCHITECTURE §7](../architecture/ARCHITECTURE.md) |
| 2 | The batch endpoint must answer 2xx with per-command `rejected` results; a whole-batch 4xx would block the PowerSync queue forever (STD-OQ-05) | [ADR-0004](../architecture/adr/0004-sync-powersync-and-write-paths.md), `docs/specs/commands-and-sync/spec.md` |
| 3 | `turbo boundaries` is experimental, so ESLint rules and dependency-cruiser are the real enforcement (STD-OQ-07) | [ADR-0003](../architecture/adr/0003-modular-monolith-turborepo.md) |
| 4 | A concurrent duplicate command returns the stored result (CMD-012), not 409 as the IETF draft suggests. A deliberate difference to document | `docs/specs/commands-and-sync/spec.md` (CMD-012), [ADR-0004](../architecture/adr/0004-sync-powersync-and-write-paths.md) |
| 5 | The React Compiler must not be assumed to cover SDK selectors; keep selector memoization (STD-OQ-06) | [ADR-0007](../architecture/adr/0007-clients-and-sdk.md) |
