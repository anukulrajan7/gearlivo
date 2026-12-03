# ADR-0019: Platform operator access and cross-tenant platform data

- **Status:** Accepted (founder, 2026-12-01). The review question below is answered with option (c): no operator archive access in v1.
- **Date:** 2026-12-01
- **PRD drivers:** §9.2 tenant isolation and identity; FND-06 (audit); §5.1 #3 and #9 (custody and money append-only); BIZ-17, BIZ-18 (telemetry); BIZ-19, BIZ-21, BIZ-27 (console, support access, concierge); BIZ-15 (close, purge, archive); §9.4 (privacy requests). Specs: [platform-admin-and-support](../../specs/platform-admin-and-support/spec.md) (sketch in §8.1, ADM-001…028), [product-telemetry](../../specs/product-telemetry/spec.md) (TEL-006, TEL-008, TEL-011, TEL-015, TEL-035, TEL-036, TEL-OQ-06), [privacy-terms-and-data-lifecycle](../../specs/privacy-terms-and-data-lifecycle/spec.md) (LGL-014, LGL-024, LGL-037, LGL-038), [marketing-site-and-free-tools](../../specs/marketing-site-and-free-tools/spec.md) (MKT-032, MKT-046, `public-api` commands). Integration queue #66.
- **Changes:** adds an actor kind and an enforcement layer to [ADR-0006](0006-identity-authorization-tenancy.md) (Accepted). ADR-0006 stays in force; nothing here relaxes it. Answers cto-review risk #15 (where platform data lives and which role reads it).

## Context

ADR-0006 enforces tenant isolation in Postgres: `org_id` on every row, `ENABLE` + `FORCE ROW LEVEL SECURITY`, the app connects as `app_user` with no `BYPASSRLS`, and each transaction runs `SET LOCAL app.org_id`. That model assumes every reader belongs to exactly one org.

Wave 7 adds readers and data that do not fit that assumption:

| Need | Spec | Why it is cross-tenant |
|---|---|---|
| Founder console: find an org, see plan, trial, usage counts, abuse state | ADM-005…014 | One operator looks across all orgs |
| Support access, consented by the owner, time-boxed, audited | ADM-015…028 | An operator, who is not an org member, acts inside one tenant |
| Product telemetry: `analytics.event`, `analytics.metric_snapshot`, monthly SQL | TEL-006, TEL-008, TEL-023 | Metrics are computed over all orgs |
| Anonymous site events: `analytics.site_event`, with **no `org_id`** | TEL-015, MKT-046, TEL-OQ-06 | The visitor has no org; the AGENTS migration rule requires `org_id` |
| Platform privacy queue (requests with no org context, staff users, leads) | LGL-014 | Gearlivo is the fiduciary; no org owns the request |
| Anonymised archive after purge, read only for a legal request (not built in v1, §5) | LGL-038 | The org is gone, so there is no owner to consent |
| Leads, consent records, label-kit orders, the unclaimed QR pool | MKT-028…033, LGL-039 | Public, pre-account data with no org |

Constraints:
- **No role used by application code may have `BYPASSRLS` or `SUPERUSER`.** Postgres says superusers and `BYPASSRLS` roles "always bypass the row security system", and table owners bypass it unless `FORCE ROW LEVEL SECURITY` is set (verified, PostgreSQL docs, "Row Security Policies").
- **Every cross-tenant read is audited**, and the audit write fails closed.
- A database shell on tenant tables is not a support method (launch-scope §7.1, ADM-028).
- One VPS (ADR-0011 Amendment 1), one founder, one operator in v1; a second operator is v1.x.
- Load: about 100 orgs in year one; about 0.6 million telemetry rows a month (TEL §4.2 sizing).

## Options considered

### Option A: a `BYPASSRLS` platform role

- **How it works:** the console connects as a role with `BYPASSRLS` and reads any table.
- **Pros:** trivial to build; every query works.
- **Cons:** one credential silently reads every tenant. A leaked password, an SQL-injection bug or a wrong `WHERE` clause in the console is a cross-tenant breach with no database-level trail. Contradicts ADR-0006 and STD-DB-10.
- **Failure mode:** any bug in console code becomes a full data leak. **Rejected.**

### Option B: `SECURITY DEFINER` functions owned by a privileged role

- **How it works:** the console calls functions that run "with the privileges of the user that owns it" (verified, PostgreSQL `CREATE FUNCTION`), so they can return other tenants' rows.
- **Pros:** the bypass is narrower than Option A; each function is a named entry point.
- **Cons:** it is still a bypass, hidden in function bodies; every new function is a new hole to review; `search_path` must be pinned on each one or a temporary object can hijack it (verified, same page, "Writing SECURITY DEFINER Functions Safely"). Grows hard to review as tables grow.
- **Failure mode:** one function with a missing filter or an unpinned `search_path`. **Rejected.**

### Option C: support stays in the tenant path; platform data lives in named platform tables read by `platform_ops` (recommended)

- **How it works:** three rules.
  1. **Support and legal-request reads use the tenant path (not built in v1, §5).** An operator never reads tenant tables under any role other than `app_user`. A grant row names the org and scope; each request runs as `app_user` with `SET LOCAL app.org_id` = the grant's org, forced RLS applies, and `can()` adds a scope allowlist.
  2. **Platform data lives in a closed list of platform tables** in the `platform` and `analytics` schemas. Each has RLS enabled and forced, a policy for `app_user` where the app needs it, and a separate policy `TO platform_ops`. Postgres allows policies per role ("Row security policies can be specific to commands, or to roles, or to both", verified).
  3. **`platform_ops` is a login role with no `BYPASSRLS`, no `SUPERUSER`, owns nothing, and has no grant on any tenant schema.** It can only reach the platform tables it is granted.
- **Pros:** RLS is never relaxed; the owner can see and stop support access; one tenant code path for staff and support; platform tables are few and listed, so review stays small.
- **Cons:** a new actor kind and an extra check in the pipeline; the console cannot read tenant business data at all (by design); an exception to the `org_id` migration rule for a few platform-only tables; a second database role and connection pool to operate.
- **Failure mode:** a tenant table is accidentally granted to `platform_ops`, or a platform table holds tenant business content. Caught by the catalog test (Consequences).

### Option D: a separate database for platform data

- **How it works:** platform tables live in another Postgres database (or cluster); the console never connects to the tenant database.
- **Pros:** the strongest separation; a customer security review reads it easily.
- **Cons:** a second database to run, back up, restore-drill and monitor on one VPS; usage rollups and support grants then cross databases (two-phase writes or a sync job); the audit-in-the-same-transaction rule (ADM-023) becomes impossible for support reads.
- **Failure mode:** rollups drift between the databases; backups of the two drift apart on restore. **Deferred** (revisit triggers below).

## Decision (accepted, founder, 2026-12-01)

**Option C.** It keeps ADR-0006's rule that no application role bypasses RLS, and it gives the owner evidence of every support action.

### 1. Database roles (adds to ARCHITECTURE §5.2)

| Role | Attributes | Can | Used by |
|---|---|---|---|
| `app_user` | unchanged: no `BYPASSRLS`, no owner | Tenant DML under RLS; the `app_user` policies on platform tables below | tenant API, worker, support sessions, legal-request sessions (not built in v1, §5) |
| `platform_ops` | `LOGIN`, `NOSUPERUSER`, `NOBYPASSRLS`, owns no object | Only the grants in the table in §3; no grant on any tenant schema (`identity` tenant tables, `catalog`, `customer`, `rental`, `custody`, `action`, `finance`, `comms`, `ai`) | the **admin API instance** (§2) and the operator-scoped jobs (metrics) |
| `migrator`, `powersync_repl`, `backup` | unchanged | unchanged | unchanged |

`platform_ops` gets column-level `UPDATE` grants only (for example `org_directory.abuse_state`), never a table-wide `UPDATE`. No platform table is `DELETE`-able by `platform_ops` except where §3 says so.

### 2. Where the console runs

- The console API is the **same image** as `apps/api`, started as a separate container with `API_MODE=admin`. That container mounts only the `admin.*` and `metrics.*` routes and receives only the `platform_ops` credentials. Tenant API containers never receive the `platform_ops` password, so a tenant-path bug cannot reach it.
- Caddy routes `/v1/admin/*` to the admin container. Operator sign-in follows ADM-002 (email code + TOTP, 8-hour session, lockout).
- An operator session calling a tenant command, or a tenant session calling `admin.*`, gets `FORBIDDEN` and a denied row in the platform audit (ADM-003).

### 3. Platform tables (closed list; additions need a migration review and an update of this table)

**Kind P1: platform tables keyed by org (`org_id` present, forced RLS).**

| Table | `app_user` (own org via `app.org_id`) | `platform_ops` |
|---|---|---|
| `platform.org_directory`, `platform.org_usage_daily` | insert, update own org (filled org by org, ADM-007) | select; column update on abuse fields |
| `platform.support_grant` | owner creates and revokes (`can()`), select own org | select (org, scope, state, times only); insert only for kind `legal_request` (§5; **not built in v1**, no such grant kind exists in v1) |
| `platform.support_session` | select own org (token check per request) | insert, column update `closed_at` |
| `platform.support_access_log` | insert, select own org; **no update or delete** | none |
| `platform.service_order` (+ deliverables) | select, owner confirm / request changes | select, insert, column update on state fields |
| Plan and subscription records owned by plans-and-subscription (names set there) | per SUB | per SUB, through SUB's domain functions only |
| `analytics.event` (partitioned by month) | **insert only**, own org; no select (TEL-006) | select only |
| `analytics.metric_snapshot` | none | select, insert (TEL-023 re-runs add nothing) |
| `platform.privacy_request` rows routed to an org | owner handles (LGL-014) | none |

**Kind P2: platform-only tables (no `org_id`): the recorded exception to the AGENTS migration rule and STD-DB-02.** Each still has `ENABLE` + `FORCE ROW LEVEL SECURITY` and explicit policies, so a missing policy denies.

| Table | Why no `org_id` | `app_user` | `platform_ops` |
|---|---|---|---|
| `platform.operator` | operators are not org members (ADM-001) | none | select own row |
| `platform.admin_audit` | holds the target org ref as data, not as a tenant key | none | insert, select; **no update or delete**. A unique key `(operator_id, command_id)` on write rows gives operator commands the CMD-010…012 idempotency, because `platform_ops` cannot reach the org-keyed `command_log` |
| `analytics.site_event` (partitioned by month) | anonymous visitors have no org (TEL-015, TEL-OQ-06) | insert only, through `telemetry.site` | select only |
| `platform.privacy_request_queue` | requests with no org context; Gearlivo is fiduciary (LGL-014) | insert only, through `privacyRequest.verify` | select; column update on status and outcome |
| Leads and consent records (`lead.submit`, `consent.*`) | pre-account; Gearlivo is fiduciary | insert only, through `public-api` | select; column update for withdrawal and pseudonymisation |
| `platform.label_kit_order`, unclaimed QR pool codes | pre-account purchase and pool | insert only, through `public-api` | select; column update on status and allocation |
| Platform notice and delivery-attempt tables (names set by notifications; NTF-051…053, NTF-055, amended 2026-12-01, integration) | notices with no organization: a label-kit buyer (`kit_order_status`), a request in the platform queue, user-level account or terms notices, `org_deleted` after purge; no link to any tenant row; addresses pseudonymised by the LGL retention rows (NTF-044) | none | select; insert through the notification planner only; column update for pseudonymisation. Notices with an org subject stay in the org-keyed notice table under forced RLS (NTF-041) |

A table without `org_id` is legal only if it is in this list **and** in a code registry (`packages/db/platform-tables.ts`); the catalog test fails otherwise.

**Partitioned tables.** Grants and policies live on the parent only; no role gets a grant on a partition. For table inheritance, Postgres applies the parent's policies to child rows "during an inherited query" and applies only the child's own policies when the child is named directly (verified, PostgreSQL docs, "Inheritance"). That declarative partitions behave the same is **inferred**; the catalog test asserts it. Partition creation and the 13-month drop (TEL-035) run as `migrator` from a scheduled ops job, not from an application role.

### 4. Every cross-tenant read is audited, fail-closed

- The admin API reaches the database only through `withPlatformTx(operator, fn)`. It runs `SET LOCAL app.operator_id` and writes one `platform.admin_audit` row (operator, kind, org ref or list filter, result count) **in the same transaction** as the read. If the audit insert fails, the read rolls back (same rule as ADM-023).
- Every `TO platform_ops` policy requires `current_setting('app.operator_id', true)` to be set, so a query outside the helper sees no rows (defence in depth).
- Operator-scoped jobs (`metrics.snapshot.run`) set `app.operator_id = 'job:<name>'` and write one audit row per run with period and counts.
- Support and legal-request reads (not built in v1, §5) are logged in `platform.support_access_log` (org-keyed, readable by the owner) in the same transaction (ADM-023), plus the session open and close in `platform.admin_audit`.
- The usage rollup worker (ADM-007) reads one org at a time as `app_user`; it is not a cross-tenant read.

### 5. Support, privacy queue and archive access

- **Support (owner-consented):** exactly ADM-015…027. Grant row (P1), session token bound to grant, org and operator; every request re-checks the grant in the same transaction, so revoke takes effect on the next request; no PowerSync token (ADM-022); masked contacts, no evidence media (ADM-021); scope allowlist denies every money, custody-fact, approval, member, settings-write, link, notice, export and deletion key (ADM-020).
- **Privacy queue:** the operator reads and resolves `platform.privacy_request_queue` through the admin API. Executing an erasure never runs as `platform_ops`: the existing jobs (LGL-018, LGL-032) do the work per org as `app_user` under `SET LOCAL`, or, for platform-only rows (leads), as a `platform_ops` column update that pseudonymises.
- **Archive and legal requests (LGL-038): not built in v1 (founder, 2026-12-01, option (c)).** No operator reads the anonymised archive in v1, and there is no `legal_request` grant kind, no `archive_read` scope, no legal-contact notice and no monthly register. A legal request is answered only from the organisation's own export (the owner's `workspace_bundle`, privacy-terms-and-data-lifecycle). A legal request about a **live** org always goes to its owner, never to the operator. The archive is kept and hard-deleted by the retention function only (LGL-038). The design that stood here (a legal-request grant on a purged org: typed legal basis of at most 140 characters, TOTP re-check within 5 minutes, at most 24 hours, read-only `archive_read` scope over the Appendix D kept set, per-read log, fixed report file with a recorded hash, fixed notice to a legal contact address, monthly founder review of the register) is **dropped, not deferred**; revisit it when a second operator joins (see Revisit when). Any future version needs a new ADR amendment.
- **Retention and purge jobs** (`retention.run`, `org.purge.execute`, `analytics.purgeOrg`) need `DELETE` or pseudonymising `UPDATE` that `app_user` lacks on append-only tables. They are out of scope here; privacy-terms-and-data-lifecycle's implementation plan must propose the role before LGL-037 is built. The constraint from this ADR: no `BYPASSRLS`, one org per transaction under `SET LOCAL`, named-table grants, and an audit row with counts.

### 6. Enforcement layers (adds to ADR-0006)

UI (no security value) → PowerSync sync rules (reads; no token for support or operators) → API `can()` (staff) **or** `platform.can()` with `platform.*` keys (operators) **or** `can()` + grant check + scope allowlist (support and legal-request actors) → Postgres RLS (tenant backstop; per-role policies on platform tables).

## Consequences

- **Easier:** the founder answers "who is this org and are they using it" without a database shell; owners get proof of every support read and write; one code path for staff and support.
- **Harder:**
  - A third actor kind in the pipeline, and a second DB role and connection pool.
  - The migration standard needs two amendments once this ADR is Accepted: STD-DB-10 ("the app connects as `app_user` only") gains "and the admin API instance as `platform_ops`"; STD-DB-02 gains the P2 exception with the registry check. The standards rules added on 2026-12-01 (STD-API-50…55, STD-SEC-16…20) now apply; the "pending ADR-0019" tags are removed.
  - The console can never show tenant business content (ADM-006). Debugging that needs it requires a grant.
- **Must test:**
  - **Role attributes:** `platform_ops` and `app_user` have `rolbypassrls = false`, `rolsuper = false`, own nothing (ADT-004, TLT-006).
  - **Grant catalog:** `platform_ops` has no privilege on any table outside §3; every table without `org_id` is in the P2 registry; no grant on any partition.
  - **Two-org support isolation:** a support session for org A cannot read or write org B (ADT-019, ADT-044); a revoked grant fails the next request.
  - **Fail-closed audit:** a forced audit-insert failure rolls back the read (ADT-023 and an admin-audit twin).
  - **Policy without helper:** a `platform_ops` query without `app.operator_id` returns no rows.
  - **Telemetry:** TLT-006, TLT-009, TLT-043; site events hold no IP or user agent (TLT-004).
  - **Archive:** LGT-038; no operator or tenant role can read the archive in v1 (no `legal_request` grant kind exists, so none can be opened on a live or a purged org).
  - PRD §5.2 "Vendor link forwarded" and the tenancy suite are unchanged and must stay green.
- **Revisit when:** a second operator or delegated support staff is added (v1.x `platform_support`; this is also when operator archive access for legal requests is reconsidered, ADM-OQ-16); the console needs tenant business data; a customer security review asks for physical separation (then Option D); the VPS is split (ADR-0011 Amendment 1 trigger); telemetry volume needs its own store.

## Review question for the founder (answered 2026-12-01)

> With one operator (you), the legal-request archive path in §5 has no second person in the loop: you open the grant, read, and review the register yourself. Decide: (a) accept that, with the fixed notice going to a legal contact address you do not personally read alone (for example your lawyer or CA); (b) require a written request from that person before the grant can be opened; or (c) drop operator archive access in v1 and answer legal requests only from the org's own export. Also confirm that a legal request about a **live** org always goes to its owner and never through this path.
>
> **Answer (founder, 2026-12-01): option (c).** No operator archive access in v1. Legal requests are answered only from the org's own export; revisit when a second operator joins. A legal request about a live org always goes to its owner, never through the operator.
>
> **On acceptance (done 2026-12-01):** the AGENTS.md migrations rule ("new tables get `org_id`, ENABLE + FORCE RLS and a policy") needs an exception line for the closed list of platform tables without `org_id` named here (including `analytics.site_event` and the platform notice table, notifications NTF-041/NTF-053), and STD-DB-02 and STD-DB-10 are amended to match. The standards tagged "pending ADR-0019" now apply. (added 2026-12-01, review; applied 2026-12-01)
