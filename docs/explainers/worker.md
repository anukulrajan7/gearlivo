# Worker and outbox relay: how it works

- **Status:** Current
- **Last updated:** 2026-12-23
- **Owner area:** `apps/worker`, `packages/db` (migrations 0103, 0501)

## 1. What it does, in simple English

A command in the API never sends an email or calls a provider. It writes a row in `platform.outbox` in the same transaction as the business change. Think of a shop that writes every parcel in a ledger at the moment of the sale; a courier walks the ledger later. Unlike a courier on foot, the worker can be killed at any moment, so the design makes "deliver again" safe.

The worker finds unpublished rows, queues one pg-boss job per row, delivers it through a port (a small interface, so Mailpit in dev and a real provider later look the same) and ticks the row as published. A rolled-back transaction has no row, so nothing is sent.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| ADR-0010 | Outbox relay via pg-boss on a direct connection; crash mid-job, rollback sends nothing | `apps/worker/test/outbox-relay.test.ts` |
| STD-API-32 | Every job is idempotent, keyed by a business id (`org_id:outbox_id`) | `apps/worker/test/outbox-relay.test.ts` |
| STD-API-41 | Config is read only in `env.ts`, fail fast | `apps/worker/test/env.test.ts` |
| STD-API-42 | Graceful shutdown on SIGTERM; `/healthz` | `apps/worker/test/outbox-relay.test.ts`, `apps/worker/test/health.test.ts` |
| CMD-009 | Side effects are outbox rows written in the command transaction | `apps/worker/test/outbox-relay.test.ts` |
| STD-DB-10 | The relay lookup is a narrow SECURITY DEFINER function; it does not widen `app_user` | `packages/db/test/outbox-relay-refs.test.ts` |

## 3. The step-by-step flow

1. **Screen / SDK:** n/a. The worker has no client.
2. **API:** `apps/api/src/pipeline/process-command.ts` inserts the outbox row inside the command transaction.
3. **Poll:** `apps/worker/src/worker.ts` calls `platform.pending_outbox_refs(limit, max_attempts, topics)` every `RELAY_POLL_SECONDS`, with the topic allowlist `RELAY_TOPICS` (`src/notifications.ts`; email topics are dropped from the list while `MAIL_SINK=none`). It returns `(org_id, id)` pairs only, across all organizations, for rows with a listed topic.
4. **Queue:** one job per pair on queue `outbox-relay`, `singletonKey = org_id:id`. Queue policy `short` keeps one queued job per key.
5. **Claim and deliver:** `apps/worker/src/outbox-relay.ts` opens a transaction, runs `set_config('app.org_id', …)`, then `SELECT … FOR UPDATE SKIP LOCKED` on that row. The row lock is the claim. It calls the `NotificationPort`.
6. **Mark:** in the same transaction it sets `published_at` and removes secret keys (`inviteUrl` for `member.invite.email`) from the payload, then commits.
7. **Failure:** the transaction rolls back, a second short transaction does `attempts = attempts + 1`, the error is rethrown and pg-boss retries with backoff. The cap is enforced inside the job: the claim `SELECT` adds `attempts < RELAY_MAX_ATTEMPTS`, and the queue `retryLimit` is `RELAY_MAX_ATTEMPTS - 1`, so the provider is called at most `RELAY_MAX_ATTEMPTS` times. A job that finds the row at the cap returns the outcome `abandoned` (no throw, no provider call, one `warn` log line) and completes. The row is no longer polled and stays visible in the table.
8. **Crash:** the database connection drops, the lock is released, the row is still unpublished. The next poll queues a new job. pg-boss also expires the dead job after `JOB_EXPIRE_SECONDS` and retries it; that retry finds the row published and finishes without sending.

Delivery guarantee: at least once, with a stable `Message-ID` of `outbox-<id>` so a provider or inbox can drop a duplicate. The one gap is a crash after the provider accepted the mail and before the commit. That is the standard limit of any relay; ADR-0010 relies on idempotent consumers for it.

## 4. Where the data lives

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| `platform.outbox` | One row per side effect: topic, payload, idempotency key, attempts, `published_at` | `tenant_isolation` (`app.org_id`); `definer_outbox_refs` for `migrator` while `app.definer_scope = 'outbox_refs'` | No: the relay updates `published_at`, `attempts`, `payload` |
| `pgboss.*` | pg-boss queue and job tables. No tenant data: payloads are `{ orgId, id }` | none (not a tenant schema); schema owned by `app_user` | No |

`platform.pending_outbox_refs` is the only cross-organization read. It is owned by `migrator`, pins `search_path`, is revoked from PUBLIC, granted to `app_user`, and returns two ids per row. This is a founder-review item (migration 0103).

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| `permission denied for database …` when the worker starts | pg-boss tried `CREATE SCHEMA`; `createSchema: false` missing | `apps/worker/src/worker.ts` | `error` |
| Email rows never leave `published_at IS NULL`, no errors | `MAIL_SINK=none`: email topics are deliberately not polled | worker start log "No email sender is configured" | `topic` |
| A row has `attempts = RELAY_MAX_ATTEMPTS` and is unpublished | Sender kept failing; the row is parked | `SELECT id, topic, attempts FROM platform.outbox WHERE published_at IS NULL AND attempts >= 10` | `outboxId`, `orgId` |
| Log line `outbox row abandoned: attempts cap reached, nothing sent` | A job was queued or retried for a row already at the cap; it did nothing, by design | the row's `attempts`, the provider's outage window | `orgId`, `outboxId`, `maxAttempts` |
| A row with a new topic stays unpublished and is never queued | The topic is not in `RELAY_TOPICS`, so it has no consumer yet (CMD-009) | `src/notifications.ts` `RELAY_TOPICS` | n/a |
| A job stays `active` for minutes after a worker died | The monitor pass that expires it has not run; check `SUPERVISE_SECONDS` (both timers use it) and `JOB_EXPIRE_SECONDS` | `SELECT state, started_on FROM pgboss.job WHERE name = 'outbox-relay'` | n/a |
| `/healthz` returns 503 `database_unavailable` | Postgres unreachable or wrong `DATABASE_URL` | `src/health.ts`, Postgres logs | n/a |
| Duplicate mail after a crash | Crash between provider accept and commit (known gap) | match `Message-ID` `outbox-<id>` | `outboxId` |
| `No email template for topic …` | A new `.email` topic has no template yet | `src/notifications.ts` | `topic` |

Contract PDFs (S2-T10) add a second queue, `contract-render`, fed by the outbox topic `rental.contract.render`. See [`contract-pdf.md`](contract-pdf.md).

## 6. How to debug it locally

```sh
docker compose -f infra/docker-compose.yml --env-file .env up -d postgres mailpit
MIGRATOR_DATABASE_URL=postgres://postgres:…@localhost:15432/gearlivo pnpm --filter @gearlivo/db migrate
DATABASE_URL=postgres://app_user:…@localhost:15432/gearlivo MAIL_SINK=mailpit SMTP_PORT=11025 PORT=3100 pnpm --filter @gearlivo/worker dev
curl -s localhost:3100/healthz
pnpm --filter @gearlivo/worker test        # starts Postgres with Testcontainers; includes the kill-and-restart test
```

Mail shows in the Mailpit inbox at `http://localhost:18025`. Example log line: `{"msg":"outbox row relayed","orgId":"…","outboxId":"…","topic":"member.invite.email","result":"delivered"}`.

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| pg-boss | 12.42.1 (latest 12.43.0 was one day old, so one patch back) | https://pgboss.io/ and the package types in `node_modules/pg-boss/dist/types.d.ts` | `new PgBoss({ connectionString, schema, createSchema })`; `start()` installs or upgrades the schema; `createQueue(name, { policy: 'short', retryLimit, retryDelay, retryBackoff, expireInSeconds })`; `send(name, data, { singletonKey })`; `work(name, { batchSize, pollingIntervalSeconds }, async (jobs) => …)` receives an array; `stop({ graceful, timeout })`. Expiry of a dead worker's job runs in the monitor pass (`monitorIntervalSeconds`, default 60) as well as `superviseIntervalSeconds`. Verified from the shipped types and by the kill test. Node 22.12+ and Postgres 13+ required. |
| PostgreSQL | 17 | https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE | `FOR UPDATE SKIP LOCKED` skips rows locked by another transaction; a lock is released when the session ends. |
| SMTP (RFC 5321) | n/a | https://www.rfc-editor.org/rfc/rfc5321 | Conversation EHLO, MAIL FROM, RCPT TO, DATA, QUIT; dot-stuffing in DATA. |

## 8. Decisions

- **2026-12-18, topics with no consumer stay pending (ADR-0010, CMD-009).** The relay used to mark a row published when no consumer handled its topic. That would lose a committed side effect the day its consumer ships: the row would already say "done". Now the worker polls only `RELAY_TOPICS`, through the `p_topics` argument of `platform.pending_outbox_refs`; every other row stays `published_at IS NULL` with `attempts = 0` until a consumer is added to the list. If a job still reaches such a row, the port returns `ignored` and the relay commits without marking it. Cost: unconsumed rows pile up in the table, which is the intended signal. Because the function now filters by topic, the old `p_include_email` flag is gone.
- **2026-12-18, the attempts cap is enforced inside the job (ADR-0010, STD-API-32).** Filtering only at poll time left a gap: a job already queued, or a pg-boss retry, ran after the cap and called the provider again.

## 9. Follow-ups

- **Dedicated `worker` database role.** For slice 2 the worker connects as `app_user`, so `app_user` holds EXECUTE on the five background lookups in [ADR-0022](../architecture/adr/0022-id-only-cross-organization-lookups.md), the worker's only cross-organization reads, and owns the `pgboss` schema (migration 0501). The API runs as the same role. It never needs the first four; the provider webhook (notifications part G) will need `comms.attempt_by_provider_message`. The target is a separate `worker` role. Moving to it needs:
  - a migration that creates the role (`NOLOGIN NOSUPERUSER NOBYPASSRLS`, like the others in `0001`);
  - grants: EXECUTE on the lookups moved from `app_user` to `worker`, except `comms.attempt_by_provider_message`, which the API keeps for the webhook; ownership of schema `pgboss` moved to `worker`; the tenant-table grants the relay uses (`SELECT`, `UPDATE (published_at, attempts, payload)` on `platform.outbox`) and the `tenant_isolation` policy extended to the role;
  - compose credentials: a `WORKER_DB_PASSWORD` in `infra/docker-compose.yml`, `infra/deploy/docker-compose.yml` and both `.env.example` files, and the worker's `DATABASE_URL` pointed at that role;
  - `infra/deploy/bootstrap.sh`: set the role's LOGIN and password next to the other role passwords;
  - the tests that assert `app_user` can execute the function (`packages/db/test/outbox-relay-refs.test.ts`, `evidence-expired-refs.test.ts`, `comms-lookups.test.ts`) updated to the new role.

## 10. Notice planner (built, not connected yet)

**Nothing calls the planner or the sender ([section 11](#11-notice-sender-built-not-connected-yet)).** `worker.ts` and the relay topics are unchanged, so the running worker sends exactly what it sent before. Connecting them is a separate task.

`planNotice` in `apps/worker/src/notices/planner.ts` turns one outbox event into at most one `comms.notice` and its `comms.send_job`. Think of a clerk who fills in the envelope but does not post it: unlike a clerk, it looks up no address, because that is read on the day of posting.

| Outbox topic | Result in v1 |
|---|---|
| `rental.reserved` | `rental_reserved` to the customer's billing contact; fields `ref`, `count`, `startDate`, `endDate` |
| `contact.changed.email` | `contact_changed`; fields `customerName`, `date` (the day in the organization's time zone). The previous address stays in the outbox row, found through `notice.event_id` |
| `notice.handover_done.email`, `notice.return_received.email`, `action.state_changed` | Nothing is written: v1 does not send these types (NTF-057, NTT-067) |
| Any other topic | Nothing |

It also writes nothing when the send-by time has passed, when the older `notice.reservation_confirmed.email` row exists for the rental, or when a name has nothing visible left (logged as an error). It never suppresses for opt-outs, missing contacts or a changed fact: those are decided at send time.

The notice and the job are written in one transaction under `app.org_id`, and the unique keys of `comms.notice` keep a second or parallel call from adding another. Tests: `apps/worker/test/notice-planner.test.ts` (NTF-001, 002, 004, 006 to 009, 017, 041, 057).

| Symptom | Likely cause | Log fields |
|---|---|---|
| `NoticePayloadError` | An event writer changed its payload, or `contact.verify` changed the shape of its outbox key | the message names the topic and fields, never values |
| `NoticeSourceError` | The event names a rental or contact version that this organization does not have | the message names the topic and what is missing |
| `notice plan` with `reason: past_send_by` | The event is older than its send-by, for example reservations from before the first deployment | `orgId`, `outboxId`, `topic`, `noticeType` |

## 11. Notice sender (built, not connected yet)

**Nothing calls the sender.** No `EmailSender` is configured, no environment variable is read and no job loop runs it.

`apps/worker/src/notices/sender.ts` takes one due `comms.send_job` and posts the envelope the planner filled in. Think of a clerk who checks on the day of posting that the letter is still true and the address still right, and writes both in a register. Unlike a paper register, a line is never corrected: the next stamp is added below.

```ts
await sendDueNotices(deps); // listDueSendJobs, then sendNotice for each, one at a time
```

One `sendNotice` call:

1. **Claim** (transaction under `app.org_id`): lock the job (`FOR UPDATE SKIP LOCKED`), hide it for a 2 minute lease, run the checks, record the attempt and a `send.started` event, commit.
2. **Send:** call the provider with the key `{notice_id}:{attempt_no}`. No transaction is open.
3. **Record** (second transaction): add the outcome, then finish or reschedule the job.

Checks, in order, on every try: send-by, the "Still true if" fact of Appendix A, recipient still active, verified address (the previous one from the outbox row for `contact_changed`), opt-out for optional types.

| Result | Job | Attempt and events |
|---|---|---|
| `sent` | done, secret removed | `queued` (`send.started`), then `sent` with the provider message ID |
| `suppressed` | done, secret removed | `suppressed` with the reason; an audit row `notice.suppressed` |
| `failed` | done, secret removed | `failed` with `expired_unsent`, `provider_unavailable`, `provider_rejected` or `invalid_recipient` |
| `retry` | `tries` counted, `next_try_at` moved | `queued` (`send.started`), then `queued` with `send.refused`, `send.unknown` or `send.setup` |
| `blocked` (our setup) | `next_try_at` moved, at most to send-by | nothing added |
| `waiting` (no stop link function) | unchanged, still due | nothing added |

**At most once.** A timeout, a `5xx` or a dead worker leaves the outcome unknown: the provider may have the email. Only the same key with the same content is then safe, and only for 23 hours, because the provider forgets a key after 24. If the address or the content changed in between, or the time is up, the job ends `failed` (`provider_unavailable`) and nothing more is sent. After a clear refusal (`429`, quota, `401`, `403`) a change closes the attempt and opens the next number. The content is compared by a keyed hash stored in the `send.started` event, so no content is kept.

**Retries** use `planSendRetry` with a 2 minute base: 5 retries span at least 31 and at most 62 minutes, never past send-by. `401` and `403` do not count towards the 5.

Not sent yet: `member_invite`, `link_issued` and `action_status_changed` (no fact check, `no_fact_check`), codes to an address with no contact (`unsupported_recipient`), and `return_due_soon` (draft template).

**Before connecting it:**

- Pass `stopLink`. Without it optional notices stay due, sit at the front of the 500 job page until their send-by, and can crowd out newer jobs.
- Call the loop from one scheduled job. Several workers are safe, but each pass sends one email at a time.
- `sendNotice` throws `NoticeSendError` only when the database or the stop link function fails; the job is retried after its lease.
- The interim `notice.*.email` topics still send. They must stop for a type before both paths run for it.
- Keep the provider timeout (10 seconds) far below the lease.

Tests: `apps/worker/test/notice-sender.test.ts` (NTF-002, 004, 006 to 020, 033, 035, 036, 038, 039, 041), `packages/domain/test/notice-send-rules.test.ts`.

| Symptom | Likely cause | Log fields |
|---|---|---|
| `blocked` with `no_reply_to` | Neither the sender row nor the organization has a valid email | `orgId`, `noticeId`, `reason` |
| `retry` with `setup_rejected` | Wrong API key or unverified sending domain | `status`, `code` |
| `blocked` with `secret_unreadable` | `LINK_SEAL_KEY` differs from the one that sealed the job | `orgId`, `noticeId` |
| `failed` with `provider_unavailable` after one try | The outcome was unknown and the address or sender details changed | `orgId`, `noticeId`; compare the attempt with the contact |
| `notice send threw` | Database or stop link function error | `orgId`, `noticeId`, `failure` (error class only) |
