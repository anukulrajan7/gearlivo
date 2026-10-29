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
| Write tests for a requirement ID | `gearlivo-write-tests` |
| Review a change | `gearlivo-reviewer` agent |
| Bug, failing test or slow path | `gearlivo-debugger` agent |
| Commit message / PR description | `gearlivo-commit` |

Path-scoped rules in `.claude/rules/` load automatically when matching files are touched.
