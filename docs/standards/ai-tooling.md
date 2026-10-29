# AI tooling standards

- **Status:** Draft (founder review)
- **Date:** 2026-10-29
- **Applies to:** `AGENTS.md`, `.claude/rules/*.md`, `.claude/skills/*/SKILL.md`
- **Source research:** [`docs/research/code-standards.md`](../research/code-standards.md) (Area 7, CS-1..CS-6, and §4.2, §4.3)

This doc explains how AI instructions are packaged so they stay short, correct and in one place. Levels are in [`README.md`](README.md).

## Which container for which guidance

| Container | Use for | Loads |
|---|---|---|
| `AGENTS.md` | Short, always-true rules; cross-tool entry | Every session |
| `.claude/rules/*.md` with `paths:` | Per-area top MUSTs | Only when matching files are read or edited |
| `.claude/skills/<name>/SKILL.md` | Multi-step workflows | On invocation, or when the description matches |
| Lint, CI, hooks | Hard guarantees | Always. Prose is context, not enforcement |

## Rules-to-docs map

| Rule file | `paths:` | Doc |
|---|---|---|
| `typescript.md` | `**/*.{ts,tsx}` | [`typescript.md`](typescript.md) |
| `domain-and-contracts.md` | `packages/domain/**`, `packages/contracts/**` | [`typescript.md`](typescript.md), [`shared-conventions.md`](shared-conventions.md) |
| `react-web.md` | `apps/web/**`, `packages/ui-web/**` | [`react-web.md`](react-web.md) |
| `react-native.md` | `apps/mobile/**`, `packages/ui-native/**` | [`react-native.md`](react-native.md) |
| `sdk.md` | `packages/sdk/**` | `react-web.md`, `react-native.md` |
| `hono-backend.md` | `apps/api/**`, `apps/worker/**` | [`hono-backend.md`](hono-backend.md) |
| `database.md` | `packages/db/**`, `**/migrations/**/*.sql` | [`postgres-and-migrations.md`](postgres-and-migrations.md) |
| `testing.md` | test, e2e and Maestro globs | [`testing.md`](testing.md) |
| `security.md` | auth, links, sync-rule globs (adjust to final layout) | [`security.md`](security.md) |

## Skills-to-docs map

| Skill | Use | Doc |
|---|---|---|
| `gearlivo-standards` | Index; which standard applies | [`README.md`](README.md) |
| `gearlivo-add-command` | New or changed write command | `hono-backend.md`, `shared-conventions.md`, `testing.md` |
| `gearlivo-write-migration` | Migrations and RLS | `postgres-and-migrations.md` |
| `gearlivo-build-screen` | Web or mobile screen | `react-web.md` or `react-native.md` |
| `gearlivo-write-tests` | Tests for a requirement ID | `testing.md` |
| `gearlivo-review` | Review before "done" | all docs, PR checklist |
| `gearlivo-commit` | Commit message and PR text | `shared-conventions.md` |

## Rules

### STD-AI-01 (MUST) Docs are the single source

**Rule:** Standards are written in full only in `docs/standards/`. Rules and skills are thin pointers: the hardest MUSTs by ID plus a link. Do not copy rule text and edit it in a pointer.
**Why:** Two copies drift, and contradicting instructions confuse the agent.
**Enforced by:** review checklist; a planned script that checks every ID in a rule exists in its doc.

### STD-AI-02 (MUST) Use the right container (default, pending STD-OQ-09)

**Rule:** Short always-true rules go in `AGENTS.md`; area rules in path-scoped rules; workflows in skills; hard guarantees in lint, CI or hooks, never only in prose. `AGENTS.md` stays well under ~200 lines.
**Why:** Memory docs say instructions are context, not enforcement.
**Enforced by:** review of any new instruction file.

### STD-AI-03 (MUST) Rule file format

**Rule:** Every rule has YAML frontmatter with `paths:` as a list of quoted globs. Body is 30 to 50 lines: the top MUSTs by ID and one link to the doc. Rules without `paths` load every session, so avoid them.
**Why:** Path scoping keeps context small.
**Enforced by:** script check of frontmatter and line count (planned).

```yaml
paths:
  - "packages/domain/**"
```

### STD-AI-04 (MUST) Skill format and size

**Rule:** Frontmatter has `name` and `description`. The description says what the skill does and when to use it, key use case first, with the words a user would say. Keep it under 1,024 characters (stricter than the 1,536 characters the Claude Code docs allow for `description` + `when_to_use`, so it stays portable). `SKILL.md` stays under 500 lines; detail lives in the linked docs.
**Why:** Skill content stays in context after load, so write actions, not essays.
**Enforced by:** script check (planned); review.

### STD-AI-05 (MUST) Every skill starts with a Gate step

**Rule:** Step 1 checks that the target spec is Approved and its ADRs are Accepted, per the [`spec-driven` skill](../../.claude/skills/spec-driven/SKILL.md). If not, stop. The only exception is a spike in `spikes/<name>/` with a `RESULT.md`.
**Why:** AGENTS.md spec gate.
**Enforced by:** review of every new skill.

### STD-AI-06 (MUST) Coach-mode line in every skill

**Rule:** Every skill includes: "If the session is in coach mode, use this skill as a checklist to coach the founder; don't write the solution."
**Why:** The founder sometimes works in coach mode.
**Enforced by:** grep check (planned).

### STD-AI-07 (MUST) Instructions never weaken a hard rule

**Rule:** No rule or skill may relax tenant isolation, append-only money and custody, AI-never-commits, the no tickets/chat/email rule, or the no-UI-fetch rule. If a pointer conflicts with `AGENTS.md` or an Accepted ADR, `AGENTS.md` and the ADR win.
**Why:** These protect the product and the employer non-overlap.
**Enforced by:** review.

### STD-AI-08 (SHOULD) Side-effect skills are manual

**Rule:** A skill that changes files outside its target, or runs commands with side effects, sets `disable-model-invocation: true`. `allowed-tools` only pre-approves tools; it does not restrict them.
**Why:** Avoids surprise runs.
**Enforced by:** review. Skills here only draft text or checklists and do not run git.

### STD-AI-09 (SHOULD) Test each skill with sample prompts **[unverified]**

**Rule:** Write 3 sample prompts per skill (for example "add a command to cancel a rental"). Check the skill triggers and the output passes lint. The Anthropic skill-creator tooling mentions evals; its docs were not opened.
**Why:** A skill that never triggers is dead weight.
**Enforced by:** review when a skill is added.

### STD-AI-10 (SHOULD) AGENTS.md stays the cross-tool entry

**Rule:** Keep `AGENTS.md` as the entry for all tools. Add `apps/*/AGENTS.md` only when an app needs different rules (closest file wins). Claude Code reads `AGENTS.md` through `CLAUDE.md`'s import.
**Why:** One entry for Claude Code, Codex and Cursor.
**Enforced by:** review.

## Adding a skill

1. Confirm no existing skill covers it.
2. Write or update the doc section first; the skill only points to it.
3. Create `.claude/skills/<name>/SKILL.md` with the Gate step, the coach-mode line and a short numbered workflow.
4. Add it to the map above and to [`README.md`](README.md).
5. Try three sample prompts.
