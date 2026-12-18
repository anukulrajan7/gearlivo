# ADR-0010: Background jobs, transactional outbox and email

- **Status:** Accepted
- **Date:** 2026-10-22
- **PRD drivers:** COM-01..05, §5.1 #7, §9.2 communication delivery, FIN-07 (no double-posting on callbacks)

## Context

Business changes trigger side effects: emails, PDFs, reminders and AI intake. A side effect must never run for a rolled-back change, and must never be lost for a committed one. Retries must not send duplicates.

## Options considered

- **pg-boss (queue in Postgres) + outbox table:** enqueue in the same transaction as the business write.
- **BullMQ on Valkey/Redis:** fast, but enqueuing is not atomic with the Postgres write (the dual-write problem).

## Decision

- **Outbox:** `platform.outbox` rows are written in the business transaction, and the worker relays them into pg-boss.
- **pg-boss** on a **direct** Postgres connection (it needs `LISTEN/NOTIFY` and session locks).
- **Every job is idempotent**, keyed by a business id. Failures are dead-lettered and visible in the UI.
- **Email via Resend:**
  - Webhooks are signature-verified and processed idempotently into `comms.delivery_attempt`.
  - Failures are surfaced for manual retry (COM-04).
  - SPF, DKIM and DMARC are configured on the sending domain.

## Consequences

- **Easier:** exactly-once *effects* through idempotent consumers; one less infrastructure dependency for the queue.
- **Harder:** queue load lands on Postgres. That's fine at this scale; revisit at high job volume.
- **Must test:** worker crash mid-job, duplicate webhook delivery, rolled-back transaction producing no email.

## Notes

- **2026-12-18 (no status change).** Slice 2 runs the worker as `app_user`: EXECUTE on `platform.pending_outbox_refs` and ownership of the `pgboss` schema sit with that role. A dedicated `worker` database role is the target; the steps are listed in `docs/explainers/worker.md` under "Follow-ups". Also recorded there: the attempts cap is enforced inside the job, and topics with no consumer stay pending instead of being marked published.
