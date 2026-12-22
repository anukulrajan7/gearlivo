# @gearlivo/worker: How it works

The background worker. It sends the side effects that commands record in `platform.outbox`, so a command never talks to the outside world itself.

Analogy: the API is a shop counter that writes every parcel in a ledger (the outbox) in the same moment as the sale. The worker is the courier who walks the ledger, delivers each parcel once and ticks it off. If the courier faints half-way, the next courier sees the parcel is not ticked and delivers it. If the sale was cancelled, no parcel was ever written.

```
command transaction (apps/api)          worker (this app)                         outside
  INSERT platform.outbox  ──commit──>  poll: platform.pending_outbox_refs()
                                          │  (ids only, every organization)
                                          ▼
                                       pg-boss queue "outbox-relay"  (one job per row, key = org:row)
                                          │
                                          ▼
                                       relayOutboxRow: BEGIN, SET app.org_id,
                                         SELECT … FOR UPDATE SKIP LOCKED  ──deliver──> NotificationPort ─> EmailPort ─> Mailpit (dev)
                                         UPDATE published_at, strip secret keys
                                       COMMIT
```

Main files:

- `src/main.ts`: reads env, picks the sender, starts the worker, shuts down on SIGTERM and SIGINT.
- `src/worker.ts`: `startWorker()`. Starts pg-boss, creates the queue, registers the handler, runs the poll timer and the `/healthz` server.
- `src/outbox-relay.ts`: `relayOutboxRow()` (claim, deliver, mark published, count a failure) and `listPendingOutbox()`.
- `src/notifications.ts`: topic to message. The only topic with a template today is `member.invite.email`. Only topics in `RELAY_TOPICS` are polled. Other `.email` topics fail loudly if one is queued by hand; every other topic stays pending until it has a consumer.
- `src/ports.ts`: `NotificationPort` (what the relay needs) and `EmailPort` (what an email provider must do).
- `src/adapters/smtp-email.ts`: dev adapter, plain SMTP to Mailpit. A real provider (Resend, ADR-0010) replaces it behind `EmailPort`.
- `src/health.ts`: `GET /healthz`, 200 only when the queue is started and Postgres answers.
- `src/env.ts`: zod-validated environment.

Rules worth knowing:

- Direct Postgres connection as `app_user` (STD-DB-11). pg-boss keeps its tables in schema `pgboss`, which `app_user` owns (migration 0501); `createSchema` is off because `app_user` cannot create schemas.
- Every job is idempotent. The job key is `org_id:outbox_id`; the queue policy `short` keeps one queued job per key; the row lock decides who delivers.
- At-least-once delivery, exactly-once effect by design: the mail carries a stable `Message-ID` (`outbox-<id>`). The one gap is a crash after the provider accepted the mail and before the commit.
- The worker logs ids, topics and counts. Never payloads or addresses.
- A row that fails `RELAY_MAX_ATTEMPTS` times stays unpublished and is no longer polled; a job that finds it at the cap returns `abandoned` without calling the provider. Find them with `SELECT * FROM platform.outbox WHERE published_at IS NULL AND attempts >= 10`.

Run: `pnpm --filter @gearlivo/worker dev` (needs Postgres with migrations applied and a password on `app_user`). Dev stack: `docker compose -f infra/docker-compose.yml --env-file .env --profile worker up -d --build worker`.
Tests: `pnpm --filter @gearlivo/worker test` (Docker must be running). Full explainer: [`docs/explainers/worker.md`](../../docs/explainers/worker.md).

## Evidence jobs (S2-T4)

With `S3_*` set, the worker also runs the `evidence-verify` queue (streams the uploaded object into SHA-256 and moves the item to `stored`, `integrity_failed` or `invalid_media`) and an expiry sweep for uploads nobody completed (`EVIDENCE_SWEEP_SECONDS`). Code: `src/evidence/`. See [`docs/explainers/evidence.md`](../../docs/explainers/evidence.md).

## Contract PDF (S2-T10)

With `S3_*` set, the worker also runs the `contract-render` queue. The outbox topic `rental.contract.render` (payload `{ rentalId, termsVersion }`, written by `rental.reserve` in S2-T6) becomes one job per `(org, rental, terms version)`. The job reads the rental, lines, customer and organization under `app.org_id`, fills the English terms template `TERMS_V1` (`packages/domain/src/terms.ts`), prints the HTML with headless Chromium (`src/contract/chromium.ts`, `playwright-core` 1.66.0, fonts from `assets/fonts/`, no network), stores `org/<org_id>/contracts/<rental_id>/<terms_version>.pdf` and inserts the insert-only row `rental.contract_document`. The API serves it at `GET /v1/rentals/{rental_id}/contract` as a 120 second presigned URL.

Settings: `CONTRACT_RENDER_TIMEOUT_MS` (default 30000), `CHROMIUM_EXECUTABLE_PATH` (optional), `CHROMIUM_SANDBOX` (`false` only inside the hardened container), `FONTS_DIR` (the image sets it). Local run needs Chromium once: `pnpm --filter @gearlivo/worker exec playwright-core install chromium-headless-shell`. The render tests skip when Chromium or `pdftotext` is missing. Docs: [`docs/explainers/contract-pdf.md`](../../docs/explainers/contract-pdf.md).

## Draft invoice PDF (S3-T2)

With `S3_*` set, the worker also runs the `invoice-render` queue. The outbox topic `invoice.pdf.render` (payload `{ invoiceId, locale }`, written by `invoice.renderPdf`) becomes one job per `(org, invoice, locale)`. The job reads only the stored draft, prints it with the same Chromium renderer as the contract, stores `org/<org_id>/invoices/<invoice_id>/<locale>/<template>_<legal text>.pdf` and inserts `finance.invoice_document`. A repeated job finds that row and does nothing. Code: `src/invoice/`.

A job gets one try and 3 retries. If the PDF never appears, look at `pgboss.job` where `name = 'invoice-render'` and `state = 'failed'`; the `output` column has the error. Fix the cause and send `invoice.renderPdf` again. More: [`docs/explainers/rental-finance.md`](../../docs/explainers/rental-finance.md), sections 5 and 7.
