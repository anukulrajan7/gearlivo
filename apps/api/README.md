# @gearlivo/api: How it works

The Hono HTTP server.

- `src/env.ts`: zod-validated environment. Bad values are named, never echoed. Keep `.env.example` in sync.
- `src/app.ts`: `createApp()` builds the app: `/health`, a problem+json 404 and the error handler.
- `src/problem.ts`: the `onError` handler. Every error becomes RFC 9457 `application/problem+json` with `code` and `request_id`. Unknown errors are logged and answered as a generic 500 with no internals.
- `src/server.ts`: reads env and serves `createApp()` with `@hono/node-server`.

Run: `pnpm --filter @gearlivo/api dev`. Tests: `pnpm --filter @gearlivo/api test`.

Container: `apps/api/Dockerfile` (build context is the repo root) has two targets, `api` (the esbuild bundle, non-root) and `migrator` (packages/db + tsx). The production stack that uses them is [`infra/deploy/`](../../infra/deploy/README.md).

## Command pipeline (task T1)

Analogy: a post office counter. The clerk checks your ID, looks in the ledger for a parcel with the same number (replay), checks you may send it, checks the label, and only then walks to the back room (one transaction) to ship it and write the ledger line.

```
POST /v1/commands/batch
  request-id > logger > secure-headers > cors > body-limit > rate-limit > auth > org   (createApp, STD-API-24)
  per command, in order (process-command.ts, CMD-008):
    envelope parse > org check > replay lookup > can() > validate > transaction
    transaction: set_config(app.org_id) > advisory lock > replay re-check > rules > outbox > command_log
    rule rejection: rollback, then command_log in a second transaction
    denied can(): platform.audit_log in its own transaction
```

- `src/pipeline/define-command.ts`: `defineCommand({ type, permission, schemaVersion, schema, rules })`, the only way to write a handler. `rules` returns a `Result`; an `err` is a rejection with a registry code.
- `src/pipeline/command-book.ts`: refuses at startup a handler with no registry entry or a path kind that is not `online-only` or `offline-capable`.
- `src/pipeline/db.ts`: `withOrgTx`, the only door to tenant tables.
- `src/pipeline/idempotency.ts`: advisory lock on `(org_id, command_id)`, the `command_log` read and write, replay rules (same actor, same hash, same type, else `IDEMPOTENCY_KEY_REUSED`).
- `src/pipeline/rate-limit.ts`: Valkey fixed-window counters. The command route fails open when Valkey is down; `failMode: 'closed'` exists for auth routes.
- `src/pipeline/authenticator.ts`: the seam. `authenticate(request)` returns `{ userId, orgId, role }` or `null`. A `null` is a 401 for the whole batch and is never stored.
- `src/logger.ts`: the one pino wrapper, with explicit redaction paths.

A command in the batch that is invalid, forbidden, expired or from another org is a per-command `rejected` result inside a 200. Only an unauthenticated, rate-limited, oversized or unknown-fault request is a non-2xx.

The tests start Postgres and Valkey with Testcontainers (Docker must be running).

## Client gaps (task T4a)

Analogy: the web app is a guest who may not carry the room key in a pocket scripts can read. The key stays in a locked box (an HttpOnly cookie) that only the front desk (`/auth`) can open.

| Route | Who | What |
|---|---|---|
| `POST /auth/code/verify`, `/auth/magic-link/verify` with `platform=web` | anyone with a code | Sets the `gearlivo_session` cookie (HttpOnly, Secure, SameSite=Strict, Path=/auth, Max-Age = web inactivity). The body has no credential. Mobile still gets `sessionToken` in the body. |
| `POST /auth/token`, `/auth/sign-out` | cookie or bearer | A cookie request must carry an `Origin` listed in `WEB_ORIGINS`, else 403 (CSRF). Sign-out clears the cookie. |
| `GET /account/me` | signed-in user (JWT) | User, active memberships, pending invites for the verified email only. |
| `GET /account/invites/:token` | anyone | Org name, role, inviter, or the same `{"valid": false}` for any dead token. Per-address limit. |
| `GET /client-config` | anyone | `min_app_version` per platform; cacheable 5 minutes. |

Env (all read in `src/env.ts`): `WEB_ORIGINS`, `WEB_COOKIE_SECURE` (must be true in production), `MIN_APP_VERSION_ANDROID|IOS|WEB`, `MAIL_SINK` (`none` or `mailpit`; `mailpit` refuses to start in production), `SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM`. See `.env.example`.

Files: `src/client-config.ts`, `src/modules/workspace/account-reads.ts`, `src/modules/identity/auth/adapters/mailpit-email.ts`, migration `0203_account_read_definer_functions.sql`. Mailpit runs from `infra/docker-compose.yml` (inbox at http://localhost:18025).

## Evidence uploads (S2-T4)

`src/modules/evidence/` adds `evidence.createUpload`, `evidence.completeUpload` and `GET /v1/evidence/{evidence_id}/download`. Files go from the client straight to object storage by presigned URL; the API only signs, checks and records. It reaches storage through `StoragePort` (`ports.ts`) and its S3 adapter (`s3-storage.ts`, RustFS in dev, R2 in production). Set `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` to turn it on. Full flow and failure modes: [`docs/explainers/evidence.md`](../../docs/explainers/evidence.md).
