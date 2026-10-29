---
name: gearlivo-write-tests
description: Write tests for a Gearlivo requirement ID or PRD section 5.2 scenario. Use for integration tests against real Postgres, RLS two-org loops, sync-rule leak tests per role, idempotency and concurrency tests, property tests for money and dates, selector tests, Playwright and Maestro flows. Picks the test level, names tests by ID, and gets them red first.
---

# Write Gearlivo tests

Standard: `docs/standards/testing.md` (STD-TEST-01..43). Scenario owners: `docs/specs/COVERAGE.md` §2.

If the session is in coach mode, use this skill as a checklist to coach the founder; don't write the solution.

## Steps

1. **Gate.** Confirm the target spec is `Approved` and its ADRs `Accepted`. Otherwise stop, unless this is a spike in `spikes/` (spike tests are never promoted).
2. **Pick a requirement ID.** One `CMD-`, `GP-`, ... ID, or a PRD §5.2 scenario number. Read its Given/When/Then in the spec. If none exists, raise it: the spec is missing a test row.
3. **Choose the level** (trophy, STD-TEST-01):

   | Behaviour | Level |
   |---|---|
   | Pure rule, state machine, `can()`, selector | unit (Vitest, no React) |
   | Command, constraint, RLS, grants, idempotency, outbox | integration (Testcontainers, as `app_user`) |
   | Role sees only its rows | sync-leak test per role |
   | Money, dates, payload hash | property test (fast-check) |
   | Web user journey | Playwright |
   | Offline handover on device | Maestro (nightly) |

4. **Name it.** `"<ID>: <behaviour>"` so the traceability script finds it.
5. **Set up honestly.** Real migrations, `app_user` connection, two seeded orgs, injected `Clock` and `IdGenerator`. No mocked DB. Run date tests under `TZ=UTC` and `TZ=Pacific/Kiritimati`. Money is `bigint` paise (default, pending STD-OQ-03).
6. **Cover the risk set** where relevant: replay, payload mismatch, parallel duplicate (CMD-010..012); two-org RLS loop; append-only `UPDATE` fails; batch with one bad command returns 2xx (default, pending STD-OQ-05); rollback sends no outbox row.
7. **Red first.** Run the test and confirm it fails for the right reason before any implementation. Record the red run in the PR.
8. **Green, then refactor.** Implement the smallest change, rerun, then run the traceability check for orphans.
9. **Never** show a queued change as confirmed in a fixture; assert `Queued` until `synced`.
