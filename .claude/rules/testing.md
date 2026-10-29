---
paths:
  - "**/*.{test,spec}.{ts,tsx}"
  - "**/e2e/**"
  - "**/.maestro/**"
---

# Testing rules

Tests for PRD §5.2 high-risk scenarios are required, not optional (AGENTS.md).

Top MUST rules (full list in `docs/standards/testing.md`):

- **STD-TEST-01** Trophy shape. Stages: static, unit, integration (Postgres), e2e. Mock only clock, ids and third-party HTTP.
- **STD-TEST-02** Every requirement ID and PRD §5.2 scenario has a test citing it. Orphans fail CI.
- **STD-TEST-03** Failing test first. See it red before implementing.
- **STD-TEST-04** Test names start with the ID: `"CMD-011: ..."`.
- **STD-TEST-10** Integration tests use Testcontainers Postgres, connected as `app_user`, with real migrations.
- **STD-TEST-11** RLS two-org loop over every tenant table, generated from `pg_tables`; also the unset-setting case.
- **STD-TEST-12** `UPDATE`/`DELETE` on money and custody tables must fail as `app_user`.
- **STD-TEST-13** Sync-rule leak test per role, plus negatives for money and PII.
- **STD-TEST-14** No `vi.mock` of `packages/db` in integration tests.
- **STD-TEST-20** Idempotency: replay, payload mismatch, parallel duplicate (CMD-010..012).
- **STD-TEST-21** Concurrency tests use real parallel transactions (reserve, extension, back-to-back).
- **STD-TEST-22** Batch with one bad command still returns 2xx and completes the queue (default, pending STD-OQ-05).
- **STD-TEST-23** Contract tests from OpenAPI + zod; snapshot `openapi.json`.
- **STD-TEST-25** Outbox/job tests: rollback sends nothing, crash mid-job, duplicate webhook.
- **STD-TEST-31** Money in integer paise as `bigint` (default, pending STD-OQ-03).
- **STD-TEST-32** Date tests under `TZ=UTC` and `TZ=Pacific/Kiritimati`.
- **STD-TEST-41** Playwright: `getByRole`, web-first assertions, traces on first retry.
- **STD-TEST-42** Maestro flows for golden path and offline handover; nightly.

AVOID: `Date.now()`, `new Date()`, `Math.random()` in domain code or tests (inject `Clock` and `IdGenerator`); showing a queued change as confirmed (STD-TEST-43).

SHOULD: property tests for money, dates and payload hashing in `*.property.test.ts` (STD-TEST-30).

Use the `gearlivo-write-tests` skill for the step-by-step.

Full standard: [`docs/standards/testing.md`](../../docs/standards/testing.md)
