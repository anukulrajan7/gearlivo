# Standard: Hono backend

- **Status:** Draft (founder review)
- **Date:** 2026-10-29 (route-kind rules added 2026-12-01)
- **Applies to:** `apps/api`, `apps/worker`, and the server-side use of `packages/contracts`
- **Source research:** [`../research/code-standards.md`](../research/code-standards.md) (Area 4, §3, §5)
- **Related:** [README](README.md) · [postgres-and-migrations](postgres-and-migrations.md) · [testing](testing.md) · [typescript](typescript.md) · [shared-conventions](shared-conventions.md) · [security](security.md)

Levels: **MUST** is a blocker, **SHOULD** needs a reason to skip, **AVOID** needs a reason to do. Rules marked `(default, pending STD-OQ-nn)` use the research default until the founder answers the open question in the README. Claims marked **[unverified]** were not confirmed in a source the research opened.

This doc restates decisions from ADR-0004, 0005, 0006, 0008 and 0010 and `docs/specs/commands-and-sync/spec.md`. It does not override them. Hono only: no Express, tRPC, or second realtime channel for DB data.

## 1. Rules

### 1.1 Modules and routes

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-API-01 | MUST | Organise by module: `apps/api/src/modules/<module>/{routes.ts, commands/, queries/, index.ts}`. Only `index.ts` is importable from another module. | Keeps the modular monolith honest (ADR-0003). | lint (boundaries), review |
| STD-API-02 | MUST | One `new Hono()` (or `OpenAPIHono`) per module, mounted with `app.route()`. Handlers are inline on the route. No controller classes. | Hono loses path-param inference with controllers. | lint (`no-restricted-syntax` on `class .*Controller`), review |
| STD-API-03 | MUST | Every route has a zod validator from `packages/contracts` and a typed status on every `c.json(..., status)`. Avoid `c.notFound()` (untyped). | RPC client types exist only if a validator is attached. | CI script (OpenAPI walk), tsc |
| STD-API-04 | MUST | Routes are defined with `@hono/zod-openapi`, prefixed `/v1`. Every operation lists a request schema, at least one 2xx, and the problem+json default. The running route list must equal the OpenAPI list. | One list of routes (OWASP API9 inventory); ADR-0005. | CI script, contract test |
| STD-API-05 | SHOULD | Chain route definitions and export `typeof app` per module. Same Hono version and `"strict": true` on server and client. | Mismatch breaks inferred RPC types; per-module split keeps the IDE fast. | tsc, review |
| STD-API-06 | AVOID | `.then` chains, `try/catch` around `next()`, `c.text(`, or `c.json({ error ... })` in route files. | Errors go to `onError`; one response shape. | lint |

### 1.2 Commands, idempotency, batch

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-API-10 | MUST | Write handlers exist only through `defineCommand({ permission, schema, rules })`, which builds the skeleton (section 2). `db.transaction(` is banned outside that helper. | The order in AGENTS.md cannot be forgotten. | lint, unit test |
| STD-API-11 | MUST | Every command type is registered in `packages/contracts` with a permission key and one path kind (`online-only`, `offline-capable`, `link-api`, `public-api`, `inbound-webhook`, `read`). Build fails on an unclassified command (CMD-004, CMD-051). Money, reservation and approval commands are `online-only`. *(Amended 2026-12-01: adds `public-api`, following CMD-051 as amended in Wave 7.)* | Offline safety depends on the classification. | unit test |
| STD-API-12 | MUST | Idempotency is exactly CMD-010..012: same `command_id` and same `payload_hash` returns the stored result; same id with a different hash returns `422 IDEMPOTENCY_KEY_REUSED`; two concurrent requests with the same id commit at most one and the other gets the stored result. | Retries must never double-commit (PRD §5.1 #7). | test (parallel + hash mismatch), unique index |
| STD-API-13 | MUST | `payload_hash` is SHA-256 over canonical JSON (key order does not change it). `command_log` retention is at least max offline age + 7 days (CMD-013). | A non-canonical hash gives false `IDEMPOTENCY_KEY_REUSED`. | property test |
| STD-API-14 | MUST | `POST /v1/commands/batch` always answers 2xx with a per-command result (`synced` or `rejected` with registry code). 5xx only for temporary faults. `(default, pending STD-OQ-05)` | A 4xx for the whole batch makes PowerSync retry forever and block the queue. | integration test, contract test |
| STD-API-15 | MUST | `can()` comes from `packages/domain`. Never check a role name in a handler. A denied command is written to the audit log (CMD-021, CMD-026). | ADR-0006: `can()` is the authority. | lint, review |

### 1.3 Errors and middleware

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-API-20 | MUST | One `app.onError` maps every error to RFC 9457 `application/problem+json`: `type`, `title`, `status`, `detail`, `instance`, plus extension members `code` and `request_id`. `status` equals the HTTP status. | CMD-017; clients branch on `code`, never on `detail`. | contract test per code |
| STD-API-21 | MUST | Codes, HTTP status, problem `type` URI, copy key and retryable flag come from one error registry in `packages/contracts` (spec §5.2 owns the list). Codes never change meaning. New codes are requested in the spec first. | Server, SDK, UI and tests share one list. | registry tests (unique codes, copy key exists, every `DomainError` maps) |
| STD-API-22 | MUST | Unknown errors: log with `request_id`, return generic `500 INTERNAL`. No stack, SQL or internals in the body. Copy headers set on the context when using `HTTPException.getResponse()`. | RFC 9457 guidance; avoids leaking internals. | test, review |
| STD-API-23 | SHOULD | Domain functions return a typed `Result<T, DomainError>` for expected outcomes (`RESERVATION_CONFLICT`, `INVALID_TRANSITION`). Throw only for bugs and infra faults; throwing inside the transaction is how rollback happens (CMD-009). `(default, pending STD-OQ-02)` | Expected outcomes are not exceptions. | lint, unit test |
| STD-API-24 | MUST | `createApp()` is the only place that calls `app.use`. Order: request id, logger, secure headers/CORS, body-size limit, rate limit, auth, org resolution, then route (validator, handler). A test asserts the order. | Onion order; limits must run before auth cost. | test, lint |
| STD-API-25 | MUST | Rate limits (Valkey, fail closed on auth endpoints, ADR-0008), body-size limits and pagination caps apply to every route group. Response schemas are explicit allow-lists, never a raw DB row. | OWASP API3/API4. | contract test, 429 test per group |

### 1.4 Data access, outbox, jobs

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-API-30 | MUST | Tenant tables are reached only through `withOrgTx(orgId, fn)`, which runs `SET LOCAL app.org_id` and `app.user_id` in a transaction. Raw `pool.query` is banned in `apps/api` modules. See STD-DB-05. | Plain `SET` leaks across PgBouncer connections. | lint, test |
| STD-API-31 | MUST | Handlers enqueue side effects only by inserting `platform.outbox` rows in the business transaction. `pg-boss` is not imported in `apps/api`. | Sent if and only if committed (ADR-0010). | lint, test (rollback sends nothing) |
| STD-API-32 | MUST | Every job declares `idempotencyKey(payload)` from a business id. The relay may publish twice; consumers are idempotent. Failures dead-letter and show in the UI. | At-least-once delivery. | test (crash mid-job, duplicate webhook) |
| STD-API-33 | MUST | Webhooks (Resend and others) verify the signature before any processing and apply each provider event once, keyed by provider event id (CMD-051). | Spoofed or replayed events. | test |
| STD-API-34 | AVOID | Valkey as a lock, source of truth or queue (ADR-0008). | A lost key must not break correctness. | review |

### 1.5 Operations

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-API-40 | MUST | One pino logger wrapper; no `console`. Every command logs `request_id`, `org_id`, `user_id`, `command_id`, `type`, outcome, latency (CMD-026), plus `trace_id` when tracing is on. Redact `password`, `token`, `authorization` by explicit path. | ADR-0011; secrets never in logs. | lint, redaction test |
| STD-API-41 | MUST | Config is parsed once with a zod schema in `apps/*/src/env.ts`; the process fails at startup on bad config. `process.env` is read nowhere else. No secrets in git. | Fail fast. | lint, secret scanner **[unverified tool choice]** |
| STD-API-42 | MUST | On SIGTERM: stop accepting, drain in-flight transactions, stop pg-boss, close pools. After an unknown error: log, close, exit, let Docker restart. | No half-committed work on deploy. | integration test (SIGTERM mid-request) |
| STD-API-43 | SHOULD | Add OpenTelemetry traces and metrics after the first spec ships. Linking logs to trace ids is **[unverified]**. | Research opened only the OTel overview. | review |

### 1.6 Routes that are not staff commands (added 2026-12-01)

Wave 7 adds routes that do not run the CMD-008 staff pipeline (integration queue #98). Every route still belongs to exactly one kind, and the kind fixes five things: who is authenticated, how it is rate-limited, how retries are made safe, how tenant scope is set, and what is audited. Rules that depend on the platform role or platform tables follow [ADR-0019](../architecture/adr/0019-platform-operator-access.md), which is **Accepted** (founder, 2026-12-01); they apply.

**Route-kind matrix.** Rate-limit numbers live only in the OPS catalogue ([platform-operations-and-trust Appendix B](../specs/platform-operations-and-trust/spec.md#appendix-b-rate-limit-and-abuse-catalogue)); routes cite the row ID, never a number (OPS-032).

| Kind | Auth | Rate limit | Idempotency | Tenant scope | Audit | Gate class |
|---|---|---|---|---|---|---|
| Staff command (`online-only`, `offline-capable`) | Tenant session | RB-17…19 | `command_id`, CMD-010…012 | `withOrgTx` from the session | `command_log` + audit, denials too | WSP-040 class |
| `link-api` | Capability token (+ OTP) | RB-08…10 | Link envelope (LNK-022…027) | Org from the token row | Link audit (STD-SEC-10) | Per registry |
| `inbound-webhook` | Provider signature on the raw body | RB-16 | Provider event id, unique (STD-API-33) | Org from the verified route or secret, never from an unverified field | One row per applied event | `exempt` |
| `public-api` | None (signed withdrawal token allowed) | Per IP and per email rows (RB-13…16; LGL-013) | Client `request_key`, unique | None; writes platform-only rows | Rejection counters; no personal data | `exempt` |
| Operator (`admin.*`, `metrics.*`) | Operator session (ADM-002) | Per operator (row to add) | `(operator_id, command_id)` | No tenant scope; `platform_ops` on listed tables | `platform.admin_audit` on every read and write | `exempt` |
| Support and legal-request actor (legal-request part not built in v1, ADR-0019 §5) | Tenant pipeline + grant session | Per session (row to add) | `command_id` as staff | `withOrgTx` with the grant's org | `support_access_log` + `command_log` | WSP-040 class |
| Telemetry (`telemetry.track`, `telemetry.site`) | Tenant session / none | TEL-011 | `event_id` / none | Org from the session / none | Daily counts only (TEL-012) | `exempt` |
| System job (worker, no route) | None (no external caller) | Per-queue concurrency cap | `idempotencyKey` (STD-API-32) | One org per transaction | One row per run that deletes, pseudonymises or reads across orgs | n/a |

| ID | Level | Rule | Why | Enforced by |
|---|---|---|---|---|
| STD-API-50 | MUST | Every route is built by the one builder for its kind (`defineCommand`, `defineLinkCommand`, `defineWebhook`, `definePublic`, `defineOperatorCommand`, `defineTelemetryRoute`; `defineJob` in the worker). The builder fixes the middleware chain from the matrix above. Hand-assembled chains on a route are banned. Every OpenAPI operation carries its kind as `x-route-kind`. | The kind, not the author, decides auth, limits and audit; a forgotten step is impossible. | lint (`app.post(` outside builders), CI check that every operation has `x-route-kind` and matches the registry path kind |
| STD-API-51 | MUST | **`public-api`:** no session, no org, no capability token; a signed withdrawal token is verified with a rotating key. In order: body-size limit, IP rate limit (fail closed if Valkey is down), the surface gate (`503 PUBLIC_SURFACE_CLOSED`, MKT-001) before any write, honeypot, schema validation. Each write is idempotent on a client `request_key` (UUID) with a unique index in its table; a replay returns the first result. No `command_log` row. It inserts only into platform-only tables (ADR-0019) and never sets `app.org_id`; the one exception is a request that carries a signed token naming an org (LGL-014 recipient-notice path), which runs `withOrgTx` for that org and only inserts. Answers are uniform: the response never reveals whether an email, code or person exists (LGL-013, LGL-015). The client IP is used in memory for the limiter only and never logged or stored (TEL-011). | Anonymous routes are the cheapest to abuse and the easiest place to leak existence. | integration tests per route: 429 one over the limit, 503 with the gate closed and nothing stored, replay returns the same result, identical answers for known and unknown emails, no IP in logs or tables |
| STD-API-52 | MUST | **Operator pipeline** (ADR-0019, accepted 2026-12-01): routes under `/v1/admin/*` are mounted only in the admin API instance (`API_MODE=admin`), which alone holds the `platform_ops` credentials. Auth is an operator session (email code + TOTP, ADM-002); a tenant session gets `403 FORBIDDEN` and a denied row (ADM-003). Authorization is `platform.can()` with `platform.*` keys from the operator-only catalog; tenant `can()` is never used. Every read and write runs in `withPlatformTx`, which sets `app.operator_id` and writes `platform.admin_audit` in the same transaction, failing closed. Writes are idempotent on `(operator_id, command_id)`. A change to tenant-visible state (plan, trial, suspension) calls the owning spec's domain function and also writes a tenant history entry (ADM-008, ADM-009). Online-only; no PowerSync token. | Operators see every org; every look must leave a trail. | integration tests: tenant session on `admin.*` is 403 + audit; forced audit failure rolls back; tenant container env has no `platform_ops` secret |
| STD-API-53 | MUST | **Support actors** (ADR-0019, accepted 2026-12-01; the legal-request grant is not built in v1, ADR-0019 §5) use the staff pipeline with three added steps after authentication: re-check the grant in the same transaction (`SUPPORT_GRANT_REQUIRED`, `SUPPORT_GRANT_EXPIRED`); check the scope allowlist before `can()` (`SUPPORT_SCOPE_DENIED`); write `platform.support_access_log` in the same transaction, failing closed (ADM-023). The database role stays `app_user` with `withOrgTx` for the grant's org (ADM-019). Response schemas mask contact values and omit evidence media for this actor (ADM-021). No PowerSync token; web and online only (ADM-022). | Support is the only way an outsider touches a tenant; it must look exactly like the tenant path plus more checks. | two-org support test; revoke-then-request test; scope-deny test per forbidden key family |
| STD-API-54 | MUST | **Telemetry exception.** `telemetry.track`: tenant session; the org comes from the session, never the payload (TEL-006); not built with `defineCommand`: no `command_id`, no `command_log`; idempotent on `event_id` (unique); answers 2xx with accepted and rejected counts and never an error toast; limits per TEL-011; inserts into `analytics.event` in **its own transaction**, never inside a business transaction (TEL-008). `telemetry.site`: all of STD-API-51, plus it always answers `204`, honours `Sec-GPC: 1` and `DNT: 1` (TEL-016), sets and reads no cookie, and stores no IP or user agent (TEL-015). Neither route writes a per-event audit row; daily counts replace it (TEL-012). | Telemetry must never slow or fail a business write, and must never become a tracking channel. | TLT-009 (forced analytics failure, handover still commits), TLT-012, TLT-016 |
| STD-API-55 | MUST | **System jobs** have no HTTP route; anything a person triggers is an operator or staff command that enqueues the job. Each job declares `idempotencyKey` (STD-API-32) and a per-queue concurrency cap so one org cannot starve the others. A job that touches tenant data processes **one org per transaction** through `withOrgTx`; no job queries tenant tables across orgs (ADM-007). A job that reads platform tables across orgs uses `platform_ops` with `app.operator_id = 'job:<name>'` (ADR-0019). Every run that deletes, pseudonymises or reads across orgs writes one audit row with counts and no personal data (TEL-036, LGL-037). A job started from a command carries the actor id from the outbox row into its audit row. | Jobs run without a caller to blame; scope and audit must be built in. | integration tests: purge of org A leaves org B untouched (TLT-037, LGT-045); crash mid-job then rerun gives the same counts |

## 2. The `defineCommand` skeleton

AGENTS.md order: `can()` → validate → transaction (`SET LOCAL app.org_id` → rules → writes → outbox → `command_log`). The pipeline in CMD-008 also places the **idempotency lookup** before `can()`.

**Point to confirm 1 (see README; STD-OQ-04).** AGENTS.md omits the lookup; CMD-008 puts it before `can()`. Research default: look up by `(org_id, command_id)`, store `actor_id` in `command_log`, and return a replay only to the same actor after `can()` passes. A different actor gets an `IDEMPOTENCY_KEY_REUSED`-style rejection. Until the founder decides, write the skeleton with the lookup as an isolated step so moving it is one line.

```ts
export const reserveAsset = defineCommand({
  permission: 'rental.reserve', path: 'online-only', schema: reserveAssetSchema,
  rules: ({ tx, input, actor }) => reserve(tx, input, actor), // returns Result; outbox rows via ctx
});
```

Pipeline, in order:

1. Authenticate, resolve org (`ORG_MISMATCH` if envelope org differs).
2. Idempotency lookup (position: **Point to confirm 1**).
3. `can(actor, permission, resource)`; deny writes an audit row.
4. Validate with the contracts schema (`VALIDATION_FAILED`).
5. `withOrgTx`: domain rules, writes, outbox rows, `command_log` row. Any failure rolls back everything.
6. Map `Result` or error to the response through the registry.

Exclusion violation `23P01` maps to `409 RESERVATION_CONFLICT` with alternatives (ADR-0001, still **Proposed**; do not treat the constraint design as final until it is Accepted).

## 3. Review checklist for backend PRs

- Spec requirement IDs cited; tests written first (see [testing](testing.md)).
- New command is in the registry with permission key and path kind.
- A route that is not a staff command uses its kind's builder and follows the matrix in section 1.6 (STD-API-50…55).
- New error code exists in the spec registry with a copy key.
- No raw `pool.query`, no `pg-boss` import, no `process.env`, no `console`.
- Response schema is an allow-list; route appears in OpenAPI.
