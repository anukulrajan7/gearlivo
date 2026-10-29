---
name: gearlivo-commit
description: Write a Gearlivo commit message or pull request description with a Conventional Commit header and a requirement-ID footer (Refs: CMD-008, RNT-02). Use when asked to "write a commit message", "commit this", "describe this PR", or "draft a PR title". Drafts text only; it does not run git.
---

# Gearlivo commit

If the session is in coach mode, use this skill as a checklist to coach the founder; don't write the solution.

## 1. Gate

Check that the target spec is **Approved** and its ADRs are **Accepted**, per [`spec-driven`](../spec-driven/SKILL.md). If not, stop. Exception: a spike in `spikes/`, which may use `chore(spikes):` and cite the spec question it answers.

## 2. Header

`type(scope): description`
- `type`: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `build`, `ci`.
- `scope`: the module or package (`rentals`, `sdk`, `db`, `api`, `standards`).
- Imperative, lower case, no trailing period, short.
- Breaking change: add `!` after the scope, and a `BREAKING CHANGE:` footer.

## 3. Footer

- `feat` and `fix` need `Refs:` with requirement IDs, comma separated: `Refs: RNT-02, CMD-008`. Use IDs from the spec and PRD; never invent one.
- Docs-only or chore commits may use `Refs:` when an ID applies.
- If the user's or session's instructions name a `Co-Authored-By` line (or other attribution), end the message with exactly that line. Otherwise add none.

```text
feat(rentals): reserve asset command

Refs: RNT-02, CMD-008
```

## 4. PR description

Use the PR checklist in [`docs/standards/shared-conventions.md`](../../../docs/standards/shared-conventions.md) (STD-SHR-09 and the PR checklist). Include: what and why in two lines, the requirement IDs, the tests that cover them, "did sync rules change?", the migration phase if any, ASVS IDs for security-sensitive changes. End with any attribution line the instructions require.

## 5. Check before returning

- Header follows the format; footer cites real IDs.
- No secrets, tokens or employer material in the text.
- Do not run git commands unless the user asked.
