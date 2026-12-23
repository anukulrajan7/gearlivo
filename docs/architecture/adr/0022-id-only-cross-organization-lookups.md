# ADR-0022: ID-only cross-organization lookups for background work

- **Status:** Accepted (founder, 2026-12-23): covers the two functions already in `main` and the three in migration 0701.
- **Date:** 2026-12-23
- **PRD drivers:** COM-01..05, §5.1 (tenant isolation), §9.2 communication delivery. Spec: notifications NTF-005, NTF-019, NTF-023, NTF-041. Related: ADR-0006, ADR-0010, ADR-0019, STD-SEC-16

## Context

Every tenant table has forced row-level security (RLS): a query sees rows only after it names one organization. Background work has the opposite problem. It must first find out **which** organization has work:

- the email sender needs the jobs that are due;
- the reminder scan needs the organizations with laptops out;
- a delivery webhook names only the provider's message ID.

Two functions already solve this in `main`: `platform.pending_outbox_refs` (migration 0103) and `evidence.expired_upload_refs` (0590). Both were marked "founder review required", and no ADR recorded an approval before this one. ADR-0006 allows one such function, for accepting an invite. STD-SEC-16 says no `SECURITY DEFINER` function returns another tenant's rows; it does not say whether an ID counts as a row.

## Options considered

### Option A: ID-only definer functions, under fixed rules (recommended)

- **How it works:** a function owned by `migrator` returns only IDs. The caller then sets that organization and works under normal RLS.
- **Pros:** the pattern is already in use and tested; no role can read across organizations directly; no address, amount, name or secret leaves the function.
- **Cons:** each function is still an exception to review. The API and the worker share `app_user` today, so API code could call them too, and learn which organizations have work.
- **What breaks it:** a function that returns more than IDs, or a policy opened to a role other than `migrator`.

### Option B: loop over every organization

- **How it works:** the worker reads a list of organizations and queries each in turn.
- **Pros:** no new function per feature.
- **Cons:** the list itself needs a cross-organization read; the work grows with the number of organizations, not with the work due; a webhook would search every organization for one message ID.
- **What breaks it:** many organizations and a sender that must react within seconds.

### Option C: a worker role that bypasses RLS

- **Pros:** simplest queries.
- **Cons:** one mistake or leaked credential exposes every tenant. STD-SEC-16 and ADR-0019 already reject this.

## Decision

Option A, because the caller learns only where work is, and all real reading stays under RLS. A lookup is allowed only if it meets every rule:

1. It returns IDs only. Never a name, address, amount, status, secret or free text.
2. It is owned by `migrator`, pins `search_path`, is revoked from `PUBLIC` and is granted only to the role that runs the job.
3. It reads through a `SELECT` policy `TO migrator` that opens only while that function runs.
4. It limits how many rows it returns.
5. Tests prove its exact columns, its grants, and that `app_user` cannot open the policy by setting the scope itself.
6. It is on the list below. A new one is added here and approved by the founder.

| Function | Returns | Status |
|---|---|---|
| `platform.pending_outbox_refs` | organization ID, outbox row ID | in `main` (0103) |
| `evidence.expired_upload_refs` | organization ID, evidence ID | in `main` (0590) |
| `comms.due_send_jobs` | organization ID, notice ID | approved here (0701) |
| `comms.orgs_with_lines_out` | organization ID | approved here (0701) |
| `comms.attempt_by_provider_message` | organization ID, attempt ID | approved here (0701) |

STD-SEC-16 names this list: IDs returned by a function on it are not "rows".

## Consequences

- **Easier:** email sending, reminders and delivery status can be built.
- **Harder:** each new lookup needs a founder decision and its own tests.
- **Must test:** rules 1 to 5 for each function.
- **Revisit when:** the worker gets its own database role (planned in `docs/explainers/worker.md`). Execute rights then move from `app_user` to that role, so API code can no longer call these functions.

## Notes

- This ADR covers background lookups only. The other `SECURITY DEFINER` functions (invites and workspaces in 0202 and 0402, account reads in 0203, link opening in 0580) serve one signed-in person or one link. They are not on this list, and this ADR does not approve them.
