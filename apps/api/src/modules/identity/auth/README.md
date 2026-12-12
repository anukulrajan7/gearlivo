# identity/auth: How it works

Sign-in by email. The user gets one email with a 6-digit code and a magic link. Either one starts a session. A session can then ask for a short token (300 s) that the API and sync trust.

Analogy: the session is a hotel key card kept at the front desk (Postgres). The token is a day pass printed from it. Cancel the card and the desk stops printing passes and stops honouring old ones.

Requirements: WSP-001..005, WSP-028, WSP-029, CMD-028 (token side), CMD-056 (server half). Decisions: ADR-0006, STD-DB-02 Exception 2.

```
POST /auth/code/request  -> limiter (5/h/email) -> Better Auth issues code + link -> one EmailPort email
POST /auth/code/verify   -> Better Auth checks code -> session row (platform, device) -> sessionToken
POST /auth/magic-link/verify (same, with the link token)
POST /auth/token         -> Bearer sessionToken, or the web cookie (Origin must be in WEB_ORIGINS) -> slide expiry -> ES256 JWT {sub, sid, org_id, role}
GET  /auth/jwks          -> public keys only
POST /auth/sign-out      -> revoke session
authenticate(request)    -> verify JWT -> session alive? (Valkey, then Postgres) -> {userId, orgId, role}
```

## Files

| File | Job |
|---|---|
| `index.ts` | `createAuthModule(deps)`: routes + `authenticate` + revoke functions |
| `create-auth.ts` | Better Auth set-up: plugins, snake_case column map, the auth-layer pool |
| `routes.ts` | Hono routes, problem+json errors, `OTP_INVALID`, 429 |
| `session-store.ts` | Session lookup, Valkey cache, sliding expiry, revoke with tombstone |
| `token-verifier.ts` | jose verification against our own JWKS |
| `rate-limit.ts` | 5 code requests per hour per email |
| `config.ts` | Durations as config values, `parseAuthConfig(env)` |
| `ports.ts`, `adapters/` | `EmailPort`, `MembershipLookup`, capture and in-memory test adapters |

## Things to know

- Web (`platform=web`): the credential is the `gearlivo_session` cookie, never in the JSON body. SameSite=Strict because only fetch calls to `/auth` use it. A bearer header wins over the cookie; a cookie request needs an allowed `Origin` (403 otherwise).

- Better Auth tables live in schema `identity`, with no `org_id`. Policies need `app.auth_layer = 'on'`, which only this module's pool sets at connection start. Other code on `app_user` sees no rows.
- We do not use Better Auth's organization plugin. `MembershipLookup` supplies org and role; a user with no membership gets a token without `org_id`, and `authenticate` rejects it (`authenticateUser` accepts it).
- Better Auth cannot send one email with both code and link. Both are issued in the same request and one email is composed from them.
- Revoke only through `revokeSession` and `revokeAllSessions`. They write a tombstone, delete the row, then drop the cache entry.

## Run and test

`pnpm --filter @gearlivo/api test` (needs Docker: Postgres 17 and `valkey/valkey:8` via Testcontainers).
