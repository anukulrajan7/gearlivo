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
