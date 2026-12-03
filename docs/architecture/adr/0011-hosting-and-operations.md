# ADR-0011: Hosting and operations

- **Status:** Accepted
- **Date:** 2026-10-22
- **PRD drivers:** §9.2 operational readiness + cost discipline, §9.4 uptime, data recovery, responsiveness (p95 < ~2.5 s)

## Context

Users are in India. A single founder operates the system. The database is self-hosted (ADR-0002). Latency between API and DB multiplies with every sequential query in a request, so the two must sit in the same region.

## Decision

| Host | Runs |
|---|---|
| **VPS-app, Mumbai** | Docker Compose: Caddy (TLS), api ×2, worker, Valkey, PgBouncer |
| **VPS-db, Mumbai** | Postgres, PowerSync Service (+ storage DB), pgBackRest. Private network (WireGuard/VPC) only. |
| **Cloudflare R2** | Objects + backup repository |
| **SaaS** | Resend, Sentry |

- **CI/CD (GitHub Actions):**
  - lint → typecheck → tests (domain, §5.2 scenarios on real Postgres via Testcontainers, tenancy isolation) → images → migrations as `migrator` → rolling API deploy.
  - Mobile builds through CI; store release.
- **Observability:**
  - Sentry everywhere.
  - pino JSON logs with `request_id`, `org_id` and `command_id`.
  - `postgres_exporter` + Grafana or Better Stack.
  - Uptime checks.
- **Alerts:** 5xx rate, p95 latency, disk, replication slot lag > 1 GB, failed backup, dead-letter jobs.
- **Recovery targets (initial):** RPO ≈ 1 min (WAL archiving), RTO ≤ 2 h (restore from pgBackRest). Verified by monthly drills.

## Consequences

- **Easier:** low latency for Indian users, predictable cost, private database.
- **Harder:** we own on-call. The single DB primary is a single point of failure until a standby or managed migration is added.
- **Revisit when:** paying customers need a higher uptime objective. Then add a streaming standby, or move to managed Postgres in Mumbai.

## Amendment 1 (2026-10-29, founder decision H-27): one VPS for launch

- **Change:** VPS-app and VPS-db run as **one Mumbai VPS** until the split trigger below. All services from the table above run on it in Docker Compose, with memory limits per container so Postgres keeps its share. Postgres and PowerSync stay on the internal Docker network only; only Caddy is exposed.
- **Unchanged:** Cloudflare R2 for objects and the pgBackRest repository, WAL archiving (RPO ≈ 1 min), RTO ≤ 2 h, monthly restore drills (the first one before launch), CI/CD, observability and alerts.
- **Why:** cost (about half the server spend) and one machine for a solo founder to operate, per [cto-review §8](../../strategy/cto-review.md).
- **Accepted risk:** one machine is a single point of failure for both app and data, and the app and database compete for CPU/RAM. Backups protect data, not uptime.
- **Split trigger:** split back to the two-host layout when any of these holds: ~30 paying orgs; sustained CPU or RAM above 70%; p95 latency above target for a week; or a customer needs a higher uptime objective.
- **Other ADRs:** ADR-0004 (PowerSync) and ADR-0007 (RN CLI app) stay unchanged (H-28).

## Amendment 2 (2026-12-01): backup retention and erasure-ledger replay. Accepted (founder, 2026-12-01)

**In force (accepted by the founder, 2026-12-01).** It adds a backup retention window and an erasure-ledger replay to the decision above; the rest of the decision is unchanged. Source: [privacy-terms-and-data-lifecycle](../../specs/privacy-terms-and-data-lifecycle/spec.md) LGL-024, LGL-OQ-14, Appendix A rows R32 and R33, conflict C12; integration queue #106.

- **Problem:** the decision above states RPO and RTO but no retention window. Without one, backups keep erased people forever, and a restore brings erased people back (C12).
- **Options:**
  - **A. Fixed 35-day point-in-time window plus an erasure ledger replayed after every restore (accepted).** Pros: a known, short window to disclose; erasures survive a restore; no change to backup tooling. Cons: no restore point older than 35 days; one more startup step after a restore.
  - **B. Keep backups indefinitely and re-run erasure from the ledger only.** Pros: deep history. Cons: the ledger must then live forever, the privacy notice cannot state a backup window, and storage grows without bound.
  - **C. Scrub erased people from backup files.** Rejected: pgBackRest backups are encrypted, compressed files; editing them breaks integrity and point-in-time recovery.
- **Change (Option A, accepted):**
  - **Retention:** pgBackRest `repo1-retention-full-type=time` with `repo1-retention-full=35`. In time mode the value is days, and WAL older than the oldest full backup kept is expired with it (verified, pgBackRest configuration reference: `repo-retention-full`, `repo-retention-full-type`, `repo-retention-archive`). Because pgBackRest keeps a full backup until a newer one meets the window, the oldest restore point can be a little older than 35 days; the privacy notice says "about 35 days". No R2 lifecycle rule may delete backup files; pgBackRest `expire` is the only deleter, so the repository never loses a file a backup still needs. *Inferred:* the weekly-full / daily-differential schedule is set in the OPS restore runbook.
  - **Erasure ledger:** every deletion or pseudonymisation appends a ledger entry (record kind, internal id, time; no personal data), kept for backup retention plus 30 days (65 days) (LGL-024, R33).
  - **Restore order:** after any restore, the API and worker stay out of traffic (Caddy maintenance response) until the ledger replay job has re-applied every entry newer than the restore point. The replay is idempotent.
  - **Drill:** the monthly restore drill also runs the replay and checks that a test person erased after the backup is erased again (LGT-024).
- **Unchanged:** RPO ≈ 1 min, RTO ≤ 2 h (the replay counts inside the RTO), R2 as the repository, encryption, monthly drills.
- **Review question for the founder:** is a restore point no older than about 35 days enough for you, given that an error found after 35 days can then only be fixed forward with new events, never by restoring?
