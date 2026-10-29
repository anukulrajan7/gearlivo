---
paths:
  - "apps/api/**"
  - "apps/worker/**"
---

# Hono backend rules

Spec gate first: no code until the spec is Approved and its ADRs Accepted (AGENTS.md). Hono only: no Express, tRPC or second realtime channel.

Top MUST rules (full list and reasons in `docs/standards/hono-backend.md`):

- **STD-API-01** Module layout `modules/<m>/{routes.ts, commands/, queries/, index.ts}`; only `index.ts` crosses modules.
- **STD-API-02** One `new Hono()` per module, `app.route()`, inline handlers, no controller classes.
- **STD-API-03** Every route has a zod validator from `packages/contracts` and typed statuses on `c.json`.
- **STD-API-04** Routes via `@hono/zod-openapi` under `/v1`; running routes must equal the OpenAPI list.
- **STD-API-10** Writes only through `defineCommand({ permission, schema, rules })`.
- **STD-API-11** Every command is in the registry with a permission key and one path kind. Money, reservation and approval are `online-only`.
- **STD-API-12** Idempotency exactly per CMD-010..012: same hash returns stored result; different hash gives `422 IDEMPOTENCY_KEY_REUSED`; concurrent duplicates commit once.
- **STD-API-14** The batch endpoint returns 2xx with per-command results (default, pending STD-OQ-05).
- **STD-API-15** Use `can()` from `packages/domain`; never check role names. Denials go to the audit log.
- **STD-API-20** One `onError` returns RFC 9457 problem+json with a stable `code` and `request_id`.
- **STD-API-21** Error codes come only from the registry (spec §5.2); every code has a copy key. Never change a code's meaning.
- **STD-API-24** `createApp()` is the only caller of `app.use`; fixed middleware order.
- **STD-API-30** Tenant data only via `withOrgTx` (`SET LOCAL app.org_id`); no raw `pool.query`.
- **STD-API-31** Side effects only by inserting `platform.outbox` in the same transaction; no `pg-boss` import in the API.
- **STD-API-32** Every job is idempotent, keyed by a business id.
- **STD-API-40** Use the pino wrapper only; redact secrets; no `console`.
- **STD-API-41** Read config only in `env.ts` (zod, fail fast).
- **STD-API-42** Graceful shutdown on SIGTERM.

Handler order (AGENTS.md): `can()` → validate → transaction (`SET LOCAL app.org_id` → rules → writes → outbox → `command_log`). Where the idempotency lookup sits is **Point to confirm 1** (STD-OQ-04); do not pick silently.

AVOID: Valkey as a lock or source of truth; stack traces in responses; returning a raw DB row.

Tests first, citing requirement IDs: see `.claude/rules/testing.md`.

Full standard: [`docs/standards/hono-backend.md`](../../docs/standards/hono-backend.md)
