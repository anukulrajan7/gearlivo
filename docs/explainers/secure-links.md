# Secure links: how they work

- **Status:** Current
- **Last updated:** 2026-12-18 (update with every behaviour change, STD-DOC-09)
- **Owner area:** `apps/api/src/modules/links`, `packages/domain/src/link.ts`, `packages/db/migrations/0580-0582`, `apps/worker`

## 1. What it does, in simple English

A secure link is like a coat-check ticket. The ticket proves nothing about who you are. It only opens one locker (one handover), once, until it expires. If someone else picks the ticket up, they can open that same locker, so for stronger cases the desk also asks for a code sent to your email.

Staff issue a link for one handover. The recipient opens it, sees only that handover, and can act on it once. We keep only a fingerprint (hash) of the token, so a database leak cannot reopen a link. A bad, expired, revoked or used link always gets the same neutral answer, so nobody can probe which tokens exist.

This slice builds the mechanism. The `handover.acknowledge` action is built by S2-T7 (`modules/handover/link-acknowledge.ts`, see [`handover.md`](handover.md)): it acknowledges only the link's own line, and the view also shows the accessories and the pinned terms version.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| LNK-001 | Only the token hash is stored; the URL is shown once and never logged | `apps/api/test/links/links-staff.test.ts` |
| LNK-002 to LNK-005, LNK-007 | Purpose, resource, expiry, uses and verified-contact rules at issue time | `apps/api/test/links/links-staff.test.ts`, `packages/domain/test/link.test.ts` |
| LNK-008 | One active link per resource; issuing again revokes the old one, race-safe | `apps/api/test/links/links-staff.test.ts` |
| LNK-009, LNK-010 | "Email it" sends the URL encrypted in the outbox; a replay never shows the URL again | `apps/api/test/links/links-staff.test.ts`, `apps/worker/test/link-emails.test.ts` |
| LNK-011 | GET is safe: a prefetcher cannot spend a use | `apps/api/test/links/links-api.test.ts` |
| LNK-012 | Invalid, expired, revoked and used links look identical | `apps/api/test/links/links-api.test.ts` |
| LNK-014 to LNK-016 | Code gate, per-link scope, forwarding signal | `apps/api/test/links/links-api.test.ts` |
| LNK-017 to LNK-021 | OTP request, verify, lockout, grant, changed email | `apps/api/test/links/links-api.test.ts`, `links-limits.test.ts` |
| LNK-022 to LNK-026 | Check order, one-use race, rollback, idempotent retry | `apps/api/test/links/links-api.test.ts` |
| LNK-028 | A link can never call a staff route | `apps/api/test/links/links-api.test.ts` |
| LNK-030, LNK-031 | Revoke takes effect on the next request | `apps/api/test/links/links-staff.test.ts`, `links-api.test.ts` |
| LNK-032 | Every access is an append-only audit row | `apps/api/test/links/links-staff.test.ts`, `packages/db/test/links-resolve.test.ts` |
| LNK-033, LNK-034 | No secret in logs; no-store, no-referrer, noindex, strict CSP | `apps/api/test/links/links-api.test.ts` |
| LNK-036 | Rate limits per network, token and link; fail closed | `apps/api/test/links/links-limits.test.ts` |
| LNK-037, LNK-038 | Tenant isolation; expiry day ends at midnight in the org timezone | `apps/api/test/links/*.test.ts` |

## 3. The step-by-step flow

1. **Issue (staff):** `apps/api/src/modules/links/commands/issue.ts`. `can(link.issue)`, validate, then one transaction: advisory lock on the resource, revoke the older link as `reissued`, insert the hash, write audit, and (if asked) enqueue the sealed email. The URL comes back once through a transient result key that `process-command.ts` strips before `command_log` is written.
2. **Open:** `GET /l/:token` returns a static shell with no database access. The page then calls `GET /link/resolve` with `Authorization: Link <token>`. The token is never in a URL the API reads or logs.
3. **Look up:** `apps/api/src/modules/links/access.ts` runs the fixed check order: rate limit, token format, hash lookup through `links.resolve_link` (SECURITY DEFINER, `0580`), state, purpose and scope, grant, payload, consume. Failures at the first five give one `404 LINK_INVALID`.
4. **Code step (optional):** `otp.ts`. Request sends a 6-digit code to the contact's current verified email; verify returns a 15 minute grant bound to that email version.
5. **Act:** `define-link-command.ts`. The command runs with the org and resource taken from the link, never from the body. The use is consumed in the same transaction as the effects. A domain rejection rolls both back.
6. **Outbox:** `apps/worker/src/notifications.ts` opens the sealed value with `sealed-secret.ts` and sends the fixed-template email; the secret keys are redacted from the stored payload.

## 4. Where the data lives

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| `links.secure_link` | One row per link: token hash, purpose, resource, scope, expiry, uses, revoke state | tenant policy by `org_id`; a migrator-only SELECT policy serves `resolve_link` | no (only `use_count`, `revoked_at`, `revoke_reason` change) |
| `links.link_otp` | Code hash (HMAC), attempts, used and invalidated times, bound contact version | tenant policy by `org_id` | no (attempts and two timestamps only) |
| `links.link_grant` | Grant hash, expiry, bound contact version | tenant policy by `org_id` | no (only `revoked_at`) |
| `links.link_audit` | One row per access, issue, revoke, OTP event, rate limit | tenant policy by `org_id` | yes |

`links.resolve_link(token_hash, now)` is the only way to find a link without an org. It returns four columns (org, link id, purpose, state), has a pinned `search_path`, and `EXECUTE` goes to `app_user` only. The API then reloads the full row under normal org RLS.

**Token and encryption design**

1. The token is 32 random bytes, base64url (43 chars). Only `SHA-256(bytes)` is stored, globally unique.
2. The hash is compared with `timingSafeEqual` after lookup.
3. URLs and OTP codes that must travel through the outbox are sealed with AES-256-GCM, format `v1.<iv>.<ciphertext+tag>`, AAD `gearlivo:link:v1:<url|code>`.
4. Subkeys come from `LINK_SEAL_KEY` by HKDF-SHA256 (info `gearlivo:link:<seal|otp|network>:v1`), so one secret never serves two jobs.
5. OTP codes are stored as HMAC-SHA256 (not plain SHA) because six digits would fall to brute force; grants are random and stored hashed.

**Threat notes**

- Leaked database: hashes and sealed values only. Without `LINK_SEAL_KEY` nothing is usable.
- Link scanners and unfurl bots: GET never consumes; the token is not in the URL the API sees.
- Forwarded link: a single-use link is spent by the first actor. A multi-use link without a code needs one after three networks in a day (LNK-016, signal only, best effort in Valkey).
- Enumeration and timing: one neutral answer, the same database round trips for every failure class.
- Brute force: per-network, per-token and per-link limits in Valkey. If Valkey fails the API answers 429, never 200 (fail closed).
- Replay of a submit: `platform.command_log` keyed by the link id and `command_id`; a used link still returns the stored result for a retry.
- Email change after issue: codes and grants carry the contact version and die with it (LNK-021).
- The seal AAD binds the field name (`url` or `code`) only, not the outbox idempotency key, so a sealed value copied between outbox rows of the same field would still open. Follow-up: bind the outbox idempotency key into the AAD.
- Not covered yet: key rotation (the sealed format has `v1` but no key id), retention deletes (LNK-053), a staff read path for the forwarding flag.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| Every link answers 429 | Valkey is down (fail closed) or a limit is hit | API logs, `links.link_audit` kind `rate_limited` | `request_id`, `path` |
| Link email never arrives | `LINK_SEAL_KEY` differs between API and worker, or `MAIL_SINK=none` | `platform.outbox` row status and attempts | `request_id`, `org_id` |
| API refuses to start in production | `LINK_SEAL_KEY` missing or not 32 bytes | `apps/api/src/env.ts` | none |
| Recipient gets "code required" again | Verified email changed since the grant | `links.link_grant.contact_version_id` | `request_id`, `org_id` |
| Valid link answers `LINK_INVALID` | Handover line moved or returned, or link revoked as `reissued` | `links.secure_link.revoke_reason` | `request_id`, `org_id` |
| 403 `FORBIDDEN` on `handover.acknowledge` | The payload `rental_line_id` is not the line the link was issued for, or its recipient changed | `links.secure_link.scope`, `handover/link-acknowledge.ts` | `request_id`, `link_ref` |

### The recipient pages (web, S2-T19)

`apps/web/link.html` is a second Vite entry (`src/link-main.tsx`, components in `src/routes/link/-*.tsx`). A host serves it for `/l` and `/l/*`; the dev server does the same. It loads no staff router, no SDK sync and no local database (SHL-035), and `apps/web/scripts/check-link-bundle.mjs` fails the web build when that entry passes 150 KB gzipped JavaScript.

1. The page reads the token from `/l/:token` once, keeps it in memory, and rewrites the address bar to `/l` (LNK-001). A reload at `/l` has no token and shows the neutral page.
2. `packages/sdk/src/link` (`@gearlivo/sdk/link`) is the only client: it sends `Authorization: Link <token>` (and `X-Link-Grant` after the code step), with no cookies, no queue and no retry of its own.
3. States: loading, code step (the code is requested once on first show), acknowledgement form, done, neutral invalid, rate-limited, and "No connection" with a retry button (SHL-040). The language switch (English and हिन्दी) is on every state; the page starts in Hindi when the browser prefers it.
4. The acknowledgement sends the line id from the view (`rental_line_id`, added to the `handover_ack` view), the typed full name and `accept_terms: true`, sent only after the recipient ticks "I accept the terms (version X)" (GP-018: the button stays disabled until the box is ticked and the name is filled). The "Read the terms" link opens `/l/terms/<version>` (GP-052), a token-free page of the clauses from `termsTemplateFor`. The page formats the expiry in the `time_zone` of the view (the organization setting, no personal data). Prod: Caddy serves `/l` and `/l/*` as `link.html` with `no-store` (`infra/deploy/Caddyfile`). The command id is made once per page, so a retry after a lost answer replays the stored result (LNK-026). The signature pad is not used: the link command takes a name only (method `link_ack`).

| Symptom | Likely cause | Where to look |
|---|---|---|
| Link page always shows the neutral page in dev | The browser reached `/link/resolve` on another origin than `WEB_ORIGINS` allows, or the token was lost by a reload at `/l` | `apps/api/src/pipeline/middleware.ts` (CORS allows `authorization` and `x-link-grant`) |
| No code email in the e2e stack | The worker is not running or has a different `LINK_SEAL_KEY` than the API | `tests/e2e-web/src/stack.ts` `startWorker` |

## 6. How to debug it locally

```sh
pnpm install --frozen-lockfile
openssl rand -base64 32          # put in LINK_SEAL_KEY (API and worker)
pnpm --filter @gearlivo/api exec vitest run test/links test/links-env.test.ts
pnpm --filter @gearlivo/db exec vitest run test/links-resolve.test.ts
pnpm --filter @gearlivo/worker exec vitest run test/sealed-secret.test.ts test/link-emails.test.ts
```

The access log prints `/l/:token` in place of the real path. Find a request by `request_id`, then read `links.link_audit` for the link.

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| Node.js crypto | 22 | https://nodejs.org/api/crypto.html | `createCipheriv('aes-256-gcm')` with a 12 byte IV and `setAAD`; `hkdfSync`; `timingSafeEqual` needs equal length buffers |
| RFC 5869 | n/a | https://www.rfc-editor.org/rfc/rfc5869 | HKDF-SHA256 extract and expand; `info` separates subkeys |
| PostgreSQL | 17 | https://www.postgresql.org/docs/17/sql-createfunction.html | SECURITY DEFINER needs a pinned `search_path`; revoke `EXECUTE` from PUBLIC |
| OWASP Cheat Sheet | n/a | https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html | Neutral responses and one-use tokens stored hashed |
