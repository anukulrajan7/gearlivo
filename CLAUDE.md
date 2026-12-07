@AGENTS.md

## Claude Code routing

| Stage | Use |
|---|---|
| Any new feature, or before writing code | the `spec-driven` skill, which runs the gates |
| Stress-test a spec or ADR | `mattpocock-skills:grilling` |
| Glossary / domain language | `mattpocock-skills:domain-modeling` |
| Approved spec → task plan | `writing-plans` |
| Tests first | `mattpocock-skills:tdd` |
| Review: standards + spec | `mattpocock-skills:code-review` + `gearlivo-review` |
| Which coding standard applies | `gearlivo-standards` (index of `docs/standards/`) |
| Add a write command | `gearlivo-add-command` |
| Write a migration or RLS policy | `gearlivo-write-migration` |
| Build a web or mobile screen | `gearlivo-build-screen` |
| Marketing hero, feature card, product demo or walkthrough animation (faux UI, not real screens) | `stageshow` (see note below) |
| Write tests for a requirement ID | `gearlivo-write-tests` |
| Review a change | `gearlivo-reviewer` agent |
| Review open PRs into `main` (review-only; the founder merges) | `gearlivo-pr-merger` agent |
| Bug, failing test or slow path | `gearlivo-debugger` agent |
| Commit message / PR description | `gearlivo-commit` |

Path-scoped rules in `.claude/rules/` load automatically when matching files are touched.

**`stageshow` in Gearlivo** (third-party, MIT, source in `.claude/skills/stageshow/SOURCE.txt`): for illustrations of Gearlivo on the public site (marketing-site-and-free-tools, BIZ-01/02), never for real app screens. Map its tokens to [`docs/design/design-language.md`](docs/design/design-language.md) (Ink + Indigo, "the ledger") and use the Finder-G logo from `docs/brand/`. Show only Gearlivo features that exist in an Approved spec: no chat, ticket, inbox, board or comment UI, even as decoration. Never ship its app icons or brand marks (not MIT). Self-hosted fonts only (DS-009). Its kit targets React 18; check it on React 19 before use.
