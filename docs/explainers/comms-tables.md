# Comms tables: how they work

- **Status:** Current (tables and lookups only; nothing writes to them yet)
- **Last updated:** 2026-12-23
- **Owner area:** `packages/db` (schema `comms`)

## 1. What it does, in simple English

These tables are the post room's register for system emails. A **notice** says "this message is owed". An **attempt** is one try to send it. A **delivery event** is a stamp added later, such as "delivered" or "bounced". Unlike a paper register, nothing is ever crossed out: the current status is worked out from the stamps.

This is part B of [the notifications plan](../plans/2026-12-22-notifications.md). The planner, sender and webhook come in later parts. Until then the older receipt emails work as described in [notices.md](notices.md).

## 2. Requirement IDs

Tests are in `packages/db/test/comms-tables.test.ts`, `comms-lookups.test.ts` beside it, and `apps/api/test/comms-catalogue.test.ts`, which checks that the database lists match the code.

| ID | What these tables do for it |
|---|---|
| NTF-002 | One notice per organization, event and recipient kind |
| NTF-005 | One return reminder per dedupe key |
| NTF-007 | A notice keeps a recipient reference, never an address; the address is on the attempt |
| NTF-019 | A job has a lane, priority or normal |
| NTF-020 | The job holds a secret only sealed, and not after it is done |
| NTF-023 | One event per organization and `svix_id` (the webhook's own message ID); a provider message ID belongs to one organization |
| NTF-028 | `app_user` cannot update or delete notices, attempts or events; no open or click event can be stored |
| NTF-033 | Only optional notice types can be opted out |
| NTF-038 | `quiet_hours` exists and `app_user` may not write it |
| NTF-039 | Length and line-break limits on sender details |
| NTF-041 | Forced row-level security (RLS) on every table; no sync to devices |

## 3. The step-by-step flow

This is the intended flow. Only the DB step exists now.

1. **Screen, SDK:** n/a, no screen or command in this part.
2. **Outbox:** a business command writes its event, for example `rental.reserved` in `apps/api/src/modules/rentals/commands/reserve.ts`.
3. **Worker, planner (part D):** turns the event into a `comms.notice` and a `comms.send_job`.
4. **Worker, sender (part D):** finds due jobs, sets `app.org_id`, adds an attempt and its events, marks the job done.
5. **API, webhook (part G):** finds the attempt for the provider's message ID, sets `app.org_id`, adds a delivery event.

Steps 4 and 5 must find work before they know any organization. They use a **definer function** (`SECURITY DEFINER`), which runs with its owner's rights. Each returns IDs only ([ADR-0022](../architecture/adr/0022-id-only-cross-organization-lookups.md)). Tests: `packages/db/test/comms-lookups.test.ts`.

| Function | Returns |
|---|---|
| `comms.due_send_jobs(limit)` | `(org_id, notice_id)` of unfinished jobs that are due, priority first, then oldest first |
| `comms.orgs_with_lines_out(limit, after)` | organization IDs that have a line `out`, paged |
| `comms.attempt_by_provider_message(id)` | `(org_id, attempt_id)` |

## 4. Where the data lives

Every table has the policy `tenant_isolation`: `org_id` must equal `app.org_id`. Migrations: `0700_comms_tables.sql`, `0701_comms_definer_refs.sql`.

`0701` also adds one read-only policy `TO migrator` on each table a lookup reads: `comms.send_job`, `comms.delivery_event` and **`rental.rental_line`**, which belongs to the rental module. Each opens only while its function runs. `app_user` gains no access to these tables.

| Table | What it holds | `app_user` may | Append-only? |
|---|---|---|---|
| `comms.notice` | Type, subject, recipient reference, send window, dedupe key | read, add | yes |
| `comms.delivery_attempt` | Attempt number, address, locale, template version, reply-to | read, add | yes |
| `comms.delivery_event` | Status, reason, provider event and message IDs | read, add | yes |
| `comms.send_job` | Queue state and sealed secret | read, add, update the queue columns | no |
| `comms.org_sender` | Display name, reply-to, footer, phone | read, add, update (not `quiet_hours`) | no |
| `comms.preference_event` | Each email on or off change | read, add | yes |
| `comms.org_hold_event` | Operator hold set or cleared | read | yes |
| `comms.send_daily_count` | Sent, bounce and complaint counts per day | read, add, update the counts, delete | no |

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| A query returns no rows in the worker | `app.org_id` was not set in the transaction | The caller; use `withOrgTx` | `org_id` |
| Insert fails on `delivery_event_check1` | A `svix_id` was given without `provider_event_type`; only webhook events have a `svix_id` | The insert | `org_id` |
| Insert fails on `notice_org_id_event_id_recipient_kind_key` or `notice_org_id_dedupe_key_key` | The event or reminder was already planned | The planner should treat it as done | `org_id`, `event_id` |
| Insert fails on `delivery_event_message_one_org` | Another organization already has this provider message ID, so one of the two rows is wrong | The sender's insert | `org_id` |
| Migration `0701` stops with a lock timeout | Rental queries held `rental.rental_line` for more than 5 seconds; nothing was changed | Run the migration again | none |
| A job is never picked up | `done_at` is set, or `next_try_at` is in the future | `comms.send_job` | `org_id`, `notice_id` |

## 6. How to debug it locally

Docker must be running.

```sh
pnpm --filter @gearlivo/db exec vitest run test/comms-tables.test.ts
```

As a superuser: `SELECT org_id, notice_id, lane, tries, next_try_at, done_at FROM comms.send_job;`

## 7. Official docs used

No new library. The exclusion constraint uses `btree_gist`, already installed by `0500_extension_btree_gist.sql`.

## 8. Follow-ups for later parts

| What | Part |
|---|---|
| `contact_changed` goes to the previous address and some `otp` codes go to an address with no verified contact. A notice holds no address and has no recipient kind for "address typed in", so the sender needs a sealed place for it, or a new migration | D, E |
| The interim `notice.*.email` outbox topics must stop when the planner starts, or customers get two emails | D |
