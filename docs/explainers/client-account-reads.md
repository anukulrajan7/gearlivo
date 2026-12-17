# Web session cookie, account reads and client config: how it works

- **Status:** Current
- **Last updated:** 2026-12-12
- **Owner area:** `apps/api` (identity/auth, workspace), `packages/db`, `packages/contracts`

## 1. What it does, in simple English

The web app is like a guest who must not carry the room key in a pocket that scripts can read. So on web the session key lives in an HttpOnly cookie that only the sign-in desk (`/auth`) can use. The app then asks the desk for a short pass (the JWT) and shows it at every other door. Mobile keeps its key in the OS secure store, as before.

Three small reads let a client decide what to show before it has an organization: who am I and what do I belong to (`GET /account/me`), is this invite link alive (`GET /account/invites/:token`), and which app versions still work (`GET /client-config`).

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| CMD-055 (CMT-055) | Web credential only in an HttpOnly cookie, not in the body | `apps/api/test/identity/web-session.test.ts`, `apps/api/test/cors.test.ts` |
| CMD-056 (CMT-056) | Sign-out ends the server session and clears the cookie | `apps/api/test/identity/web-session.test.ts` |
| WSP-012 / WST-012 | A dead invite gets one neutral answer with no org data | `apps/api/test/account-reads.test.ts` |
| WSP-056, WSP-063 / WST-063 | Only invites for the verified email are listed | `apps/api/test/account-reads.test.ts` |
| SHL-OQ-03 | `min_app_version` per platform | `apps/api/test/client-config.test.ts` |
| WSP-001 | Dev-only Mailpit sender, refused in production | `apps/api/test/mailpit-email.test.ts`, `apps/api/test/client-config.test.ts` |

## 3. The step-by-step flow

1. **Screen:** web sign-in sends `platform=web` to `POST /auth/code/verify` or `/auth/magic-link/verify` (`routes.ts`).
2. **API:** `finishSignIn` sets `gearlivo_session` (HttpOnly, Secure, SameSite=Strict, Path=/auth, Max-Age = web inactivity). The body has user and session only.
3. **Token:** `POST /auth/token` reads the cookie. A cookie request must carry an `Origin` in `WEB_ORIGINS`, else 403 (CSRF). A bearer header wins and needs no Origin.
4. **Reads:** `GET /account/me` and `GET /account/invites/:token` (`modules/workspace/account-reads.ts`) call three read-only SECURITY DEFINER functions (migration `0203`) and, per organization, `withOrgTx` for the member row.
5. **Outbox:** n/a, all reads.

## 4. Where the data lives

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| `identity.invite`, `identity.organization`, `identity.member` | invites, orgs, members | `tenant_isolation` for `app_user`; new `definer_account_*` SELECT policies for `migrator`, open only inside the three functions' own `app.definer_scope` | no |
| `identity.user` | the auth user | `auth_layer_only`; `account_user` and `account_pending_invites` set `app.auth_layer` themselves | no |

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| Web `/auth/token` is 403 | `Origin` missing or not in `WEB_ORIGINS` | `credentialHeaders` in `routes.ts`, env `WEB_ORIGINS` | `request_id` |
| Cookie never sent by the browser | API and web are not same-site, or Secure on plain http | `WEB_COOKIE_SECURE`, hostnames | n/a |
| Invite preview always `valid:false` | token expired, revoked, used, or wrong | `identity.invite` row | `request_id` |
| `/account/invites` 429 | per-address limit (`invitePreviewPerMinute`) | `pipeline/rate-limit.ts` | `fail_mode` |
| API will not start | `MAIL_SINK=mailpit` or `WEB_COOKIE_SECURE=false` with `NODE_ENV=production` | `env.ts` | startup error names the field |

## 6. Local debugging

`docker compose -f infra/docker-compose.yml --env-file .env up -d mailpit`, set `MAIL_SINK=mailpit` and `SMTP_PORT=11025`, open http://localhost:18025 for the sign-in email. Tests: `pnpm --filter @gearlivo/api test` (Docker needed).

## 7. Web cookie design: Origin on issuance, sliding Max-Age

- **Origin check on issuance (login CSRF).** A web sign-in sets a cookie, so an attacker page could otherwise sign a victim's browser into the attacker's account by posting the attacker's code. `/auth/code/verify` and `/auth/magic-link/verify` with `platform=web` need an `Origin` listed in `WEB_ORIGINS`, else 403 and no `Set-Cookie`. A missing or `null` Origin is refused too. Both routes also need `Content-Type: application/json` (415 otherwise), so a plain HTML form post cannot reach them. The check runs before the code is used, so a refused request does not burn the code.
- **Sliding Max-Age (WSP-029).** The server session slides on every use, but a cookie with a fixed Max-Age would still vanish 7 days after sign-in. A successful cookie-authenticated `/auth/token` therefore sends the cookie again with a fresh Max-Age equal to the web inactivity setting. An active user keeps the cookie; an idle one lets the server session expire and gets 401.

## 8. Official docs used

Installed Hono: 4.13.23 (`apps/api/package.json`).

- Hono cookie helper: https://hono.dev/docs/helpers/cookie
- Hono CORS middleware (it returns a new Response whose headers merge with `c.res`, so credentials are removed from both): https://hono.dev/docs/middleware/builtin/cors
- RFC 5321, the SMTP flow (EHLO, MAIL, RCPT, DATA, QUIT): https://www.rfc-editor.org/rfc/rfc5321
- MDN, `SameSite` on `Set-Cookie`: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie#samesitesamesite-value
- Mailpit: https://mailpit.axllent.org/docs/
