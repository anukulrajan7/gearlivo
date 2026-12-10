---
name: gearlivo-add-command
description: Add or change a Gearlivo write command (reserve, handover, approve, refund, and similar). Use for new command endpoints, defineCommand handlers, command_id and idempotency, permission keys, online-only vs offline-capable classification, error codes, and outbox events. Walks the registry entry, handler skeleton, errors, outbox and tests-first steps.
---

# Add a Gearlivo command

Standards: `docs/standards/hono-backend.md` (STD-API-10..32), `docs/standards/testing.md`, spec `docs/specs/commands-and-sync/spec.md` §4-§5.

If the session is in coach mode, use this skill as a checklist to coach the founder; don't write the solution.

## Steps

1. **Gate.** Confirm the owning feature spec is `Approved` and every ADR it depends on is `Accepted` (AGENTS.md). If not, stop and say which one blocks. Exception: a throwaway spike in `spikes/<name>/` with a `RESULT.md`.
2. **Find the requirement.** Name the spec requirement ID(s) (`CMD-`, `GP-`, ...) and PRD §5.2 scenario, if any. No ID, no command.
3. **Registry entry.** The command exists in the spec §5.1 path registry with one path kind. If not, request it in the spec's §5.x first; do not invent it in code.
4. **Permission key.** Use a `resource.action` key from the catalog in `packages/domain` (`rental.reserve`). Add attribute rules (assignment, separation of duties) inside `can()`, never role-name checks.
5. **Classify.** `online-only` for money, reservation, approval, authorization, uniqueness (disabled offline, "Reserving..."). `offline-capable` only for a physical fact recorded where it happened (queued, `Queued` status). Say why.
6. **Errors.** List expected rejections. Reuse registry codes; any new code goes into the spec §5.2 with HTTP status and copy key first. Domain outcomes are `Result` values mapped through the registry (STD-API-21, STD-API-23).
7. **Tests first.** Use `gearlivo-write-tests`: idempotency replay, payload mismatch, parallel duplicate, permission denied, RLS, plus the scenario test. Run them and see them red.
8. **Handler skeleton.** `defineCommand({ permission, schema, rules })`. Order (CMD-008; STD-OQ-04 resolved 2026-12-10 by the founder): authenticate → org check → idempotency replay lookup (a replay by a different actor, or a different payload hash or type, is rejected `IDEMPOTENCY_KEY_REUSED`) → `can()` → validate → `withOrgTx` (`SET LOCAL app.org_id` → rules → writes → outbox → `command_log`).
9. **Outbox.** Side effects (email, PDF, reminder) are `platform.outbox` rows in the same transaction. Consumers are idempotent by business id. No `pg-boss` import in the API.
10. **Batch path.** If offline-capable, a rejection is a per-command result inside a 2xx (default, pending STD-OQ-05).
11. **Contracts and docs.** zod schema in `packages/contracts`; OpenAPI route under `/v1`; copy keys exist for each error code.
12. **Green and review.** Tests pass; lint passes; every touched requirement ID is cited in the commit `Refs:` footer.

## Stop and ask when

- The command touches money or custody and the spec does not say append-only or reversal.
- An AI path would commit rather than propose.
- The spec and AGENTS.md disagree on order or classification.
