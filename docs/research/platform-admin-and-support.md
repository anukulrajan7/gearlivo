# Research: platform admin and support

- **Spec:** [platform-admin-and-support](../specs/platform-admin-and-support/spec.md)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **RESHAPE.** The first draft shape of "support" is a helpdesk (tickets, inbox, chat, comments). All four are removed by name. What stays: a founder console of typed account actions, an owner-granted and logged support session, a typed service order with fixed states, static help articles, and a phone or WhatsApp number outside the product. The service order is the one place a "work item" appears; it has one kind per purchase, fixed states, no assignee, no free text and no thread. Built from public sources and the repo's own strategy documents; no employer material used.

## Job to be done

Two people, one problem.
- **The founder** (the only platform operator, with a day job) must answer "who is this org, what plan, is the trial ending, are they using it, is anyone abusing it" without opening a database shell. He must also be able to help a customer, and run a paid Setup Pack, without ever seeing more of the customer's data than the customer agreed to.
- **The owner of a rental business** must be able to say "yes, Gearlivo may look at my workspace until tomorrow evening" and later see exactly what was looked at or changed, and stop it at any moment.

ADR-0006 gives `app_user` no `BYPASSRLS`, so today the only way in would be raw database access with no audit trail (cto-review §1 reason 3). The launch plan also says the founder never edits money, custody or state in the database (launch-scope §7.1).

## Public sources consulted (each page opened on 2026-10-29)

| Source | Used for |
|---|---|
| PostgreSQL docs, "Row Security Policies" (`ddl-rowsecurity`) | Superusers and roles with `BYPASSRLS` always bypass row security. Table owners bypass it unless the table is `FORCE`d. Policy expressions run with the privileges of the querying user, but security-definer functions can read data the caller cannot. This is why a "super-admin" role or a definer function is a hidden bypass, and why the design keeps support inside the tenant path |
| PostgreSQL docs, `CREATE POLICY` | A policy can be limited `TO` a named role, and permissive policies combine with OR. So one table can have a tenant policy for `app_user` and a separate read-only policy for a `platform_ops` role, with no `BYPASSRLS` anywhere |
| PostgreSQL docs, `CREATE FUNCTION` | `SECURITY DEFINER` runs with the privileges of the function's owner. Used to reject "definer functions that return other tenants' rows" as the console's data route |
| OWASP Logging Cheat Sheet | Each log entry must record when, where, who and what; logs must be protected from tampering and unauthorized deletion; configuration changes and privileged actions are events to log. Shapes the access-log fields and the append-only rule |
| Google Cloud, "Access Transparency" overview | A precedent from a large provider: customers can see a log of provider-staff access to their data, with the resource, action, time, reason and accessor, and can require approval before access. Gearlivo's version is much smaller but has the same three parts: customer approval first, a customer-visible log, a stated reason |
| Better Auth docs, two-factor plugin | Supports TOTP and backup codes. Used for the operator's second factor (the tenant sign-in stays email code only, WSP-OQ-01) |
| Repo: PRD §5.1, §7.2, §9.2; scope-and-guardrails §2; ADR-0006, 0010, 0011; cto-review §1, §2, §6 (#3), §7 (#9), §8; launch-scope §5.1, §7.1; business-model §1.4; prd-addendum-proposal BIZ-19…22, 27, 35; WAVE-7-DECISIONS D-7 | Requirements, limits, services and prices |

Not found in public sources: a standard design for a **consented, time-boxed, tenant-scoped support session on Postgres RLS**. The mechanism in the spec is our own design and needs its own ADR.

## Findings that shaped the spec

1. **Never give `app_user` a bypass, and never add a bypass role for support.** Every cross-tenant route in Postgres (a `BYPASSRLS` role, a table-owner connection, a security-definer function) is a silent bypass by construction. The spec keeps support access **inside** the normal request path: same role, same `SET LOCAL app.org_id`, same RLS, with the org taken from a grant the owner created.
2. **The grant lives in the tenant's own data.** A grant row has an `org_id` and forced RLS, so the owner sees, revokes and reads its log through ordinary screens and sync-free API reads. No special viewer is needed, and no platform table is the only record of what happened.
3. **Audit in the same transaction, fail closed.** If the access-log row cannot be written, the read or write does not happen. This follows the OWASP "when, where, who, what" shape and avoids the classic gap of logging after the fact.
4. **Allowlist, not denylist.** A new permission key added next year must not become reachable by support by accident. Scopes list what is allowed; a test walks the whole permission registry to prove nothing else passes.
5. **Cross-tenant metadata (plans, usage) is a different thing from tenant data.** The console reads small `platform` tables that a worker fills one tenant at a time. No query ever joins tenant tables across orgs, so no bypass is needed even for the org list.
6. **Break-glass in v1 is a cost decision, not a design shortcut.** At the 8-week cut the founder opens a support session from a runbook script. The grant, log, scopes and notices are built in v1 so the first real tenant is protected; only the console button waits (v1.x).
7. **A Setup Pack is a purchase with five deliverables, not a task.** Making it a typed order with fixed states, system-referenced deliverables and an owner confirmation keeps it from becoming a ticket. Clarifying questions go over the phone or WhatsApp number outside the product.
8. **Help is a static site section, not a feature.** Articles are files in the repo, reviewed per locale, linked from empty states and checklist items by a registry that CI checks. There is no search service, rating comment or "contact us" form.
9. **Abuse suspension must be custody-safe.** Suspending a renter's business that has laptops out with customers must not trap returns, collections, payment recording or export. Suspension therefore blocks growth and outbound volume, not custody.
10. **Priority support is a label.** Its only product effects are a badge, a published response target and a console filter. The response itself happens on the outside channel.
