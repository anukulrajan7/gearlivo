# ADR-0006: Identity, authorization and tenant isolation

- **Status:** Accepted
- **Date:** 2026-10-22
- **PRD drivers:** FND-01/02, CFG-02, ACT-04, CUS-04, VND-03, §5.1 #10, §5.2 "Vendor link forwarded", §9.2 tenant isolation + identity

## Context

There are three kinds of actor:
- **Internal staff:** role-based.
- **Customer recipients:** no account.
- **External vendors:** no account.

Tenant leakage and unauthorized money or custody changes are High risks (PRD §8.3).

## Decision

### Authentication: Better Auth (self-hosted, inside the API)

- Sessions are stored in Postgres and cached in Valkey. Revocation is immediate.
- Email OTP or magic link via Resend. SMS OTP is deferred because it needs TRAI DLT registration.
- The organizations plugin covers orgs, memberships and invites.
- PowerSync JWTs are short-lived and asymmetric-signed; the API serves the JWKS.
- *Rejected:* Clerk (hosted, per-user cost, less control); hand-rolled auth.

### Authorization: RBAC + ABAC through one `can(actor, permission, resource)`

- The permission catalog lives in code (`packages/domain`).
- Roles live in the DB per org: system roles are seeded, and owners can compose custom roles from existing permissions.
- Attribute rules: assignment scope, and separation of duties (a proposer cannot approve).
- The same `can()` runs on the server (the authority) and in the SDK (`useCan`, UX only).

### Tenant isolation

- `org_id` on every row; `ENABLE` + `FORCE ROW LEVEL SECURITY`.
- The app connects as `app_user` (not the owner, no `BYPASSRLS`).
- Each transaction runs `SET LOCAL app.org_id`.
- RLS covers **tenant isolation only**. Role logic stays in `can()`.

### External capability links

- Tokens are 32 random bytes in the URL, stored as a SHA-256 hash.
- Columns: `scope`, `expires_at`, `revoked_at`, `use_count`, `max_uses`.
- Sensitive operations require an OTP to the registered contact.
- Links are rate-limited and audited.
- *Rejected:* JWT links, because they can't be revoked.

### Enforcement layers

UI (hide or disable; no security value) → PowerSync sync rules (reads) → API `can()` (writes; the authority) → Postgres RLS (tenant backstop).

## Consequences

- **Must test:**
  - A permission matrix per role × permission.
  - A two-org isolation suite in CI.
  - A sync-rule leak test per role.
  - Expired, revoked and forwarded link scenarios.
  - Denied attempts appearing in the audit log.
- **Harder:** custom roles need a UI and audit trail; sync rules must stay in step with `can()`.
