---
paths:
  - "apps/api/src/**/auth/**"
  - "**/links/**"
  - "**/*sync-rules*"
---

# Security rules (pointer)

Full text, OWASP table and enforcement: [`docs/standards/security.md`](../../docs/standards/security.md). Docs win over this file. These globs are provisional; adjust them to the final layout.

Sync rules are security code. Auth and link code is High risk (PRD §8.3).

## Top MUSTs

- **STD-SEC-01:** every query, search, export, link and AI context is scoped to one org. New tables get `org_id`, `ENABLE` + `FORCE ROW LEVEL SECURITY` and a policy in the same migration. `app_user` is not the owner and has no `BYPASSRLS`.
- **STD-SEC-02:** tenant context only via `SET LOCAL app.org_id` inside a transaction (`withOrgTx`). Never plain `SET`.
- **STD-SEC-03:** `can(actor, permission, resource)` on every write. No role-name checks.
- **STD-SEC-04:** responses are explicit allow-lists. Never return a DB row.
- **STD-SEC-05:** rate limits (Valkey), body-size limits and pagination caps on auth, OTP, link and upload endpoints.
- **STD-SEC-06:** config parsed once in `env.ts`; no secrets in git.
- **STD-SEC-07:** one logger; redact `password`, `token`, `authorization` by path.
- **STD-SEC-10:** capability links: 32 random bytes, SHA-256 hash stored, `scope`, `expires_at`, `revoked_at`, `use_count`, `max_uses`; OTP for sensitive operations; rate-limited and audited. No JWT links.
- **STD-SEC-11:** any sync-rule change needs a leak test per role, including money and customer PII.
- **STD-SEC-12:** audit log is append-only and records denied attempts; money and custody tables are insert-only for `app_user`.
- **STD-SEC-13:** AI only proposes. AI tools run under the acting user's `can()`; PII is redacted before provider calls.
- **STD-SEC-15:** never add inbound email, tickets or chat.

## SHOULD

- **STD-SEC-14:** list ASVS 5.0.0 item IDs in PRs for security-sensitive changes.

## Before you finish

- Tests present: two-org isolation, role permission matrix, expired/revoked/forwarded links, sync-leak per role.
- The `gearlivo-review` skill walks the full checklist.

If the session is in coach mode, coach the founder against these rules; don't write the solution.
