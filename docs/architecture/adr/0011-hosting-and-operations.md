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
