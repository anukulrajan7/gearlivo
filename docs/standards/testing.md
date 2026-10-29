# Standard: testing

- **Status:** Draft (founder review)
- **Date:** 2026-10-29
- **Applies to:** all test code; CI stages; `packages/domain`, `packages/sdk`, `apps/*`, `packages/db`
- **Source research:** [`../research/code-standards.md`](../research/code-standards.md) (Area 5, RN-6, HB-6, HB-8, X-4, X-5, §5)
- **Related:** [README](README.md) · [hono-backend](hono-backend.md) · [postgres-and-migrations](postgres-and-migrations.md) · [typescript](typescript.md) · [react-web](react-web.md) · [react-native](react-native.md) · [security](security.md)

Levels: **MUST** is a blocker, **SHOULD** needs a reason to skip, **AVOID** needs a reason to do. `(default, pending STD-OQ-nn)` means the research default applies until the founder answers. **[unverified]** means the research did not confirm it in an opened source.

Source of truth for strategy: `docs/architecture/ARCHITECTURE.md` §12 and AGENTS.md ("tests for PRD §5.2 high-risk scenarios are required"). Tests come first and must be seen failing (spec-driven step 6).

## 1. Shape and CI stages

A trophy, not a pyramid: static checks at the base, many integration tests against a real database, fewer unit tests for pure logic, few end-to-end tests.

| Stage | What runs | Gate |
|---|---|---|
| 1. Static | `tsc --noEmit`, ESLint `--max-warnings 0`, boundaries, migration lint | every PR |
| 2. Unit | Vitest: `packages/domain` (state machines, `can()` matrix), selectors, property tests | every PR |
| 3. Integration | Vitest + Testcontainers Postgres: commands, RLS, grants, idempotency, outbox, contract tests, `sync-leak` | every PR |
| 4. E2E web | Playwright, golden path | every PR (or merge queue) |
| 5. E2E mobile | Maestro flows in `apps/mobile/.maestro/`, emulator | nightly, not per PR |

Coverage percentage is not a gate. The scenario matrix (STD-TEST-02) is.

## 2. Rules

### 2.1 Traceability

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-TEST-01 | MUST | Tests follow the trophy and CI stages above. Mock only at system edges (clock, ids, third-party HTTP). | Closer to real use gives more confidence. | CI stages, review |
| STD-TEST-02 | MUST | Every spec requirement ID (`CMD-`, `GP-`, ...) and every PRD §5.2 scenario has at least one test whose name or tag cites it. Orphans fail CI. | The spec-driven loop requires zero orphans. | `scripts/check-traceability.ts` |
| STD-TEST-03 | MUST | Write the failing test first, from the spec's Given/When/Then; confirm red before implementing. | Proves the test can fail. | review (commit order), PR checklist |
| STD-TEST-04 | MUST | Name tests `"<ID>: <behaviour>"` (for example `"CMD-011: reused command_id with another payload is rejected"`). | Greppable by the traceability script. | script |

The 12 PRD §5.2 scenarios and their owner specs (from `docs/specs/COVERAGE.md` §2):

| # | Scenario | Owner spec (test) |
|---|---|---|
| 1 | Two staff reserve same device | rental-golden-path (GPT-004) |
| 2 | Offline handover submitted twice | commands-and-sync (CMT-012) |
| 3 | Wrong serial scanned on pickup | rental-golden-path (GPT-009, GPT-021) |
| 4 | Customer returns laptop without charger | rental-golden-path (GPT-022) |
| 5 | Fault discovered during active rental | service-and-replacement |
| 6 | Replacement dispatched, faulty unit not collected | service-and-replacement |
| 7 | Repair vendor marks complete but inspection fails | vendors |
| 8 | AI extracts wrong serial/date from photo | ai-intake |
| 9 | Rent extended while unit reserved for next renter | extensions |
| 10 | Deposit refund attempt repeated | rental-golden-path (GPT-031) |
| 11 | Vendor link forwarded to third party | secure-links |
| 12 | Customer contact data amended mid-rental | customers |

### 2.2 Database, tenancy, sync

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-TEST-10 | MUST | Integration tests run against Testcontainers Postgres, connected as `app_user` (not owner, no `BYPASSRLS`), with the real migrations applied. | Owner or superuser would hide RLS bugs. | test setup helper, review |
| STD-TEST-11 | MUST | RLS two-org loop: for every tenant table, seed orgs A and B, set `app.org_id` to A, assert zero B rows on `SELECT`, and that `INSERT`/`UPDATE` with B's `org_id` fail. Also assert zero rows when the setting is unset. The loop is generated from `pg_tables`, so new tables are covered automatically. | ARCHITECTURE §9.4; HB-8. | generated test, catalog test (FORCE RLS) |
| STD-TEST-12 | MUST | Append-only grants: `UPDATE` and `DELETE` on money and custody tables fail as `app_user`. | PRD §5.1 #3, #9. | test |
| STD-TEST-13 | MUST | Sync-rule leak test per role (`owner`, `operations`, `warehouse`, `technician`, and custom roles): run the sync definitions on seeded multi-org data and assert the synced set equals the expected set from `can()`. Add a negative test per sensitive table (money, customer PII). Sync-rule files are under CODEOWNERS. The harness design is **[unverified]** (no primary source). | ADR-0004, ADR-0006; sync rules are security code. | CI job `sync-leak`, PR template question |
| STD-TEST-14 | MUST | `vi.mock` of `packages/db` is banned in integration folders. | Mocked DB hides constraint and RLS behaviour. | lint |

### 2.3 Commands and API

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-TEST-20 | MUST | Idempotency tests: same id + same hash returns the stored result (CMD-010); same id + different hash gives `IDEMPOTENCY_KEY_REUSED` (CMD-011); two parallel requests with one id commit once (CMD-012). | PRD §5.1 #7, scenario 2. | test |
| STD-TEST-21 | MUST | Concurrency tests use real parallel transactions: two parallel reserves of one unit (one wins, one gets `RESERVATION_CONFLICT` with alternatives); back-to-back rentals do not conflict; an extension into the next range conflicts. ADR-0001 is Proposed, so keep these tests as its acceptance suite. | Scenarios 1 and 9. | test |
| STD-TEST-22 | MUST | Batch test: a batch with one invalid command still returns 2xx, completes the queue, and surfaces the rejection per command. `(default, pending STD-OQ-05)` | A whole-batch 4xx blocks the PowerSync queue (RN-6). | integration test, contract test |
| STD-TEST-23 | MUST | Contract tests generate requests from OpenAPI + zod and check responses against declared schemas and problem+json. Keep an `openapi.json` snapshot; unreviewed breaking changes in `/v1` fail CI. The breaking-change tool is **[unverified]**. | ADR-0005 versioning. | CI diff |
| STD-TEST-24 | MUST | Error registry tests: codes unique; every code has an `en` copy key; every `DomainError` maps to a code; each code is hit by a contract test. | Shared registry (STD-API-21). | test |
| STD-TEST-25 | MUST | Outbox and job tests: a rolled-back transaction sends nothing; a worker crash mid-job does not lose or double the effect; a duplicate webhook applies once. | ADR-0010. | test |
| STD-TEST-26 | MUST | Per route group: 401, 403 and 429 tests; a test asserts the middleware order. Denied commands appear in the audit log. | STD-API-24; CMD-021. | test |
| STD-TEST-27 | MUST | A SIGTERM during a request lets it finish. | STD-API-42. | integration test |

### 2.4 Property tests, clock and ids

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-TEST-30 | SHOULD | Property tests (fast-check) live in `packages/domain/**/*.property.test.ts`. Properties: split payments sum to the total in paise; format-then-parse money round-trips; rental end is not before start in any timezone; the overdue boundary is the same instant in org time; payload hash ignores key order. The failing seed is printed in CI. Vitest wiring is **[unverified]**. | Shrinking finds the smallest failing case. | convention, CI logs |
| STD-TEST-31 | MUST | Money tests use integer paise as `bigint`. `(default, pending STD-OQ-03)` | Matches STD-DB-22. | test, lint |
| STD-TEST-32 | MUST | Date tests run under `TZ=UTC` and `TZ=Pacific/Kiritimati` and use the org timezone. | X-5; off-by-one-day bugs. | CI matrix |
| STD-TEST-33 | AVOID | `Date.now()`, `new Date()`, `Math.random()` and random ids in domain code or tests. Inject `Clock` and `IdGenerator` ports and use fixed fakes. | Deterministic, replayable tests. | lint (`no-restricted-globals`) |

### 2.5 UI and end-to-end

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-TEST-40 | SHOULD | Selector and SDK tests need no React: pure functions, plus command-status tests (offline to online) with a fake `SyncAdapter`. `react` is not imported in `packages/sdk/core` or `*.selector.ts`. | ADR-0007, CMD-014. | lint |
| STD-TEST-41 | MUST | Playwright: test user-visible behaviour with `getByRole` locators and web-first assertions; isolated tests; traces on first retry; third-party calls via the Network API; axe checks. | Playwright best practice; WCAG 2.1 AA. | eslint-plugin-playwright **[unverified]**, `no-floating-promises` |
| STD-TEST-42 | MUST | Maestro YAML flows cover the golden path and the offline handover (queued, then synced; rejected path), plus camera permission denied. Select by accessibility label or text first; `testID` only when needed (policy to confirm after a spike). | Mobile e2e is the only check of the offline UI states. | nightly run |
| STD-TEST-43 | AVOID | Showing a queued custody or money change as confirmed in any test fixture or story. Assert `Queued` until `synced` (CMD-014, CMD-016). | PRD §9.4. | e2e, review |

## 3. Test helper contract

- `withTestDb()` starts the container, runs migrations as `migrator`, returns a client connected as `app_user`.
- `seedOrgs(2)` creates two orgs with users in each role.
- `fakeClock`, `fakeIds`: injected through the ports above.
