# Security standards

- **Status:** Draft (founder review)
- **Date:** 2026-10-29 (route-kind rules added 2026-12-01)
- **Applies to:** `apps/api`, `apps/worker`, `packages/db`, `packages/sdk`, auth, link pages, PowerSync sync rules, AI paths
- **Source research:** [`docs/research/code-standards.md`](../research/code-standards.md) (HB-7, HB-8, HB-12, HB-13, HB-15, TE-4)

Decided already: [ADR-0006](../architecture/adr/0006-identity-authorization-tenancy.md) (identity, `can()`, tenancy, links) and [ARCHITECTURE §9](../architecture/ARCHITECTURE.md). This doc turns them into checks. Levels are in [`README.md`](README.md). Database detail is in [`postgres-and-migrations.md`](postgres-and-migrations.md); API detail in [`hono-backend.md`](hono-backend.md).

## Enforcement layers (ADR-0006)

UI (hide or disable; no security value) → PowerSync sync rules (reads) → API `can()` (writes; the authority) → Postgres RLS (tenant backstop). RLS covers tenant isolation only; role logic stays in `can()`.

## OWASP API Top 10 (2023) to control to test

| Risk | Gearlivo control | Test |
|---|---|---|
| BOLA | `org_id` on every row + forced RLS + `can()` with resource | Two-org suite, table by table |
| Broken authentication | Better Auth, DB sessions, OTP limits | 401 test per route group |
| Property-level authorization | Response schemas are explicit allow-lists | Response contract tests |
| Resource consumption | Rate limits, body-size limits, pagination caps | 429 and size tests |
| Function-level authorization | `can()` on every command | Permission matrix per role |
| Sensitive business flows | OTP and link limits | Link scenario tests |
| SSRF | Allow-list for any URL the server fetches | Unit test of allow-list |
| Security misconfiguration | Env validated at startup; secure headers | Startup failure test |
| Improper inventory | OpenAPI is the only route list | CI route-vs-OpenAPI diff |
| Unsafe consumption | Validate third-party responses with zod | Contract tests |

## Rules

### STD-SEC-01 (MUST) Tenant isolation everywhere

**Rule:** Every query, search, export, link and AI context is scoped to one organization. Tables carry `org_id`, `ENABLE` + `FORCE ROW LEVEL SECURITY`, and a policy, in the same migration. The app role `app_user` is not the owner and has no `BYPASSRLS`.
**Why:** Tenant leakage is a High risk (PRD §8.3).
**Enforced by:** migration lint; catalog test on `pg_class`/`pg_policies`; the CI two-org suite.

### STD-SEC-02 (MUST) Tenant context only through `SET LOCAL` in a transaction

**Rule:** Tenant tables are reached only through a `withOrgTx(orgId, fn)` helper that runs `SET LOCAL app.org_id` inside the transaction. Plain `SET` is banned. Parameterised `set_config('app.org_id', $1, true)` is acceptable **[unverified]**.
**Why:** `SET LOCAL` ends with the transaction; plain `SET` persists on a pooled connection, which is dangerous with PgBouncer transaction mode.
**Enforced by:** lint banning raw `pool.query` in `apps/api` modules; test that after commit the setting is empty on the same pooled connection.

### STD-SEC-03 (MUST) `can()` on every write; never check role names

**Rule:** Permissions live in `packages/domain`. Handlers call `can(actor, permission, resource)`. UI uses `useCan()` for UX only.
**Why:** The server is the authority (ADR-0006).
**Enforced by:** unit test that every registered command has a permission; lint against role-name string checks; review checklist.

### STD-SEC-04 (MUST) Response schemas are allow-lists

**Rule:** Never return a DB row. Every response is shaped by an explicit zod schema.
**Why:** Prevents property-level data leaks.
**Enforced by:** response contract tests; CI check that every operation declares a 2xx schema.

### STD-SEC-05 (MUST) Limits on resources

**Rule:** Rate limits (shared in Valkey) on auth, OTP, link and upload endpoints; body-size limits; pagination caps.
**Why:** ARCHITECTURE §9.4; protects against abuse and cost.
**Enforced by:** middleware-order test; 429 test per route group.

### STD-SEC-06 (MUST) Config is validated at startup; secrets never in git

**Rule:** Parse `process.env` once with a zod schema in `apps/*/src/env.ts`. No other file reads `process.env`. Secrets live in env files on hosts. A secret scanner runs in CI and pre-commit (gitleaks **[unverified]**, not opened).
**Why:** Fail fast on bad config; keep secrets out of history.
**Enforced by:** `no-restricted-properties` on `process.env` outside `env.ts`; scanner job (planned).

### STD-SEC-07 (MUST) Structured logs with redaction

**Rule:** One logger wrapper (pino) is the only logger. Fields: `request_id`, `org_id`, `user_id`, `command_id`, `trace_id`. Redact `password`, `token`, `authorization` and other secrets by explicit path, set at init and never from user input.
**Why:** Logs outlive requests. Linking logs to trace IDs is **[unverified]**.
**Enforced by:** `no-console` lint; test that logging such keys gives `[Redacted]` or removes them; Sentry scrub config reviewed.

### STD-SEC-08 (MUST) SSRF allow-list

**Rule:** Any server-side URL fetch (webhook, media) checks the target against an allow-list.
**Why:** OWASP API7.
**Enforced by:** unit test; review checklist.

### STD-SEC-09 (MUST) OpenAPI is the only route inventory

**Rule:** Routes in the running app equal routes in OpenAPI. Unregistered routes fail CI.
**Why:** Improper-inventory risk.
**Enforced by:** CI route-vs-OpenAPI check (planned).

### STD-SEC-10 (MUST) Capability links follow ADR-0006

**Rule:** Tokens are 32 random bytes in the URL and stored as a SHA-256 hash, with `scope`, `expires_at`, `revoked_at`, `use_count`, `max_uses`. Sensitive operations need an OTP to the registered contact. Links are rate-limited and audited. No JWT links.
**Why:** JWT links cannot be revoked.
**Enforced by:** expired, revoked and forwarded link tests (ADR-0006 "Must test").

### STD-SEC-11 (MUST) Sync rules are security code

**Rule:** Any sync-rule change needs a matching leak test per role, with a negative test for money and customer PII. Sync-rule files sit under a CODEOWNERS entry.
**Why:** AGENTS.md. No primary source exists for sync-rule test tooling, so the harness design is a proposal **[unverified]**.
**Enforced by:** CI job `sync-leak`; PR template question "did sync rules change?".

### STD-SEC-12 (MUST) Audit log is append-only and includes denied attempts

**Rule:** Denied attempts are written to the audit log. Money and custody tables are append-only: `app_user` gets INSERT and SELECT only.
**Why:** ADR-0006 and ARCHITECTURE §9.4; corrections are new events or reversals.
**Enforced by:** catalog test on `information_schema.role_table_grants`; test that `UPDATE` fails for `app_user`.

### STD-SEC-13 (MUST) AI proposes, humans commit

**Rule:** AI code paths only produce proposals. Committing inventory, money or liability needs an authorized human or a validated policy. AI tools run under the acting user's `can()`. PII is redacted before provider calls.
**Why:** AGENTS.md hard rule; ARCHITECTURE §9.4.
**Enforced by:** tests that AI tool calls fail without permission; review checklist item 10.

### STD-SEC-14 (SHOULD) Cite ASVS items for security-sensitive changes

**Rule:** PR descriptions for security-sensitive changes list ASVS 5.0.0 items as `v5.0.0-<chapter>.<section>.<req>`.
**Why:** Gives a shared checklist. ASVS levels were not on the page opened **[unverified]**.
**Enforced by:** PR template (planned); review.

### STD-SEC-15 (MUST) No inbound email, tickets or chat

**Rule:** Never add inbound email parsing, email intake, ticket objects or chat. System email is outbound OTP and transactional notices only.
**Why:** Employer non-overlap hard rule ([`AGENTS.md`](../../AGENTS.md), guardrails §2).
**Enforced by:** review checklist item 11; ADR review.

## Routes that are not staff commands (added 2026-12-01)

Wave 7 adds anonymous routes, an operator console, support access and cross-org jobs (integration queue #98). The per-kind API rules are [hono-backend §1.6](hono-backend.md#16-routes-that-are-not-staff-commands-added-2026-12-01) (STD-API-50…55). The rules below are the security invariants behind them. Rules tagged "(ADR-0019)" follow [ADR-0019](../architecture/adr/0019-platform-operator-access.md), which is **Accepted** (founder, 2026-12-01); they apply.

### STD-SEC-16 (MUST) No application role bypasses RLS, including for platform data (added 2026-12-01; ADR-0019 accepted 2026-12-01)

**Rule:** No role used by `apps/api` or `apps/worker` has `BYPASSRLS` or `SUPERUSER` or owns a table. Cross-org platform data is read only by `platform_ops`, only on the closed list of platform tables in ADR-0019 §3, with per-role policies. `platform_ops` has no grant on any tenant schema. A table without `org_id` exists only if it is on the ADR-0019 P2 list and in the platform-table registry. No `SECURITY DEFINER` function returns another tenant's rows. Exception: the background lookups listed in ADR-0022 (accepted 2026-12-23) may return another tenant's IDs, and nothing else.
**Why:** Postgres skips RLS for superusers, `BYPASSRLS` roles and non-forced owners; one such credential is a full cross-tenant leak (ADR-0019 Option A).
**Enforced by:** catalog test on `pg_roles` (`rolbypassrls`, `rolsuper`), `information_schema.role_table_grants` and `pg_proc.prosecdef`; the table-without-`org_id` check against the registry.

### STD-SEC-17 (MUST) Every cross-tenant read is audited, failing closed (added 2026-12-01; ADR-0019 accepted 2026-12-01)

**Rule:** Any read that can return more than one org's data (operator lookups, org detail, metrics jobs) writes an audit row in the same transaction: actor or job name, kind, org ref or list filter, result count. If the audit write fails, the read fails. Policies for `platform_ops` require `app.operator_id` to be set, so a query outside the audited helper returns nothing.
**Why:** The founder can see every org's metadata; the trail is the control (ADM-005, ADM-023).
**Enforced by:** forced audit-failure test; a `platform_ops` query without `app.operator_id` returns zero rows.

### STD-SEC-18 (MUST) Anonymous routes leak nothing and store nothing about the caller (added 2026-12-01)

**Rule:** `public-api` routes and `telemetry.site`: rate-limited per IP (fail closed), gate-checked, with a honeypot on forms; answers are identical whether an email, code or person exists; no IP address, user agent, cookie or persistent visitor identifier is stored or logged; CSP allows no third-party origin (MKT-044). They write no tenant table except through a signed token that names the org (STD-API-51).
**Why:** OWASP API4 (resource consumption) and API6 (sensitive business flows); DPDP data minimisation; LGL-013, TEL-015.
**Enforced by:** STD-API-51 and STD-API-54 tests; a log-scan test with canary IPs and user agents.

### STD-SEC-19 (MUST) Outsiders reach tenant data only through an owner grant and the tenant path (added 2026-12-01; ADR-0019 accepted 2026-12-01)

**Rule:** A platform operator reads or writes tenant data only inside an active owner grant (a legal-request grant on a purged org is not built in v1, ADR-0019 §5). Each request runs as `app_user` under `SET LOCAL app.org_id` for that org, re-checks the grant, applies the scope allowlist (no money, custody-fact, approval, member, settings-write, link, notice, export or deletion key), masks contact values, and writes the owner-readable access log in the same transaction. No PowerSync token is issued to a support actor. A database shell on tenant tables is never a support method (ADM-028).
**Why:** Consent and evidence for the owner; one code path that RLS already protects.
**Enforced by:** two-org support test (ADT-019, ADT-044); revoke-then-request test; scope-deny tests; runbook review.

### STD-SEC-20 (MUST) Operator identity and credentials are separate from tenant identity (added 2026-12-01; ADR-0019 accepted 2026-12-01)

**Rule:** Operators live in `platform.operator`, not in org memberships; they sign in with an email code plus TOTP, sessions last at most 8 hours, and sign-in locks after 5 failures (ADM-001, ADM-002). `platform.*` keys are never evaluated for org members and cannot be added to a custom role. The `platform_ops` database credentials exist only in the environment of the admin API instance and of the worker that runs operator-scoped jobs, never in a tenant API container.
**Why:** A tenant-path bug or a stolen tenant session must not reach operator powers.
**Enforced by:** permission-registry test (no `platform.*` key in any role); environment check in CI deploy config; operator sign-in tests.
