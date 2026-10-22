# ADR-0002: PostgreSQL, self-hosted

- **Status:** Accepted
- **Date:** 2026-10-22
- **PRD drivers:** §5.1 (all invariants), §9.2 tenant isolation, financial correctness, operational readiness

## Context

The domain is highly relational: asset ↔ rental line ↔ customer ↔ action ↔ ledger ↔ custody event. Its critical rules span several entities. The sync engine (ADR-0004) needs logical replication. The team wants control over cost and data location, with users in India.

## Options considered

### Option A: PostgreSQL

- **Pros:**
  - Exclusion constraints (no double booking).
  - `FORCE ROW LEVEL SECURITY` (tenant backstop).
  - Revocable `UPDATE`/`DELETE` grants (append-only ledger and custody).
  - JOINs for receivables and reconciliation.
  - Supported by PowerSync.
- **Cons:** the author is less familiar with it than with MongoDB.

### Option B: MongoDB

- **Pros:**
  - The author already knows it.
  - PowerSync's MongoDB connector is production-ready.
  - Multi-document transactions exist.
- **Cons:**
  - No range-exclusion constraint. Double-booking protection needs per-asset document "touch" conventions or day-bucket unique indexes.
  - No RLS. Every query must remember `orgId`.
  - Relational reporting becomes aggregation pipelines.
  - Needs a replica set even on a single node.

### Hosting: self-hosted vs managed

| | Self-hosted (chosen for now) | Managed (AWS RDS / Cloud SQL / PlanetScale, Mumbai) |
|---|---|---|
| Cost | Lower | Higher |
| Failover, PITR, patching | Our job | Provider's job |
| Network | Fully private; PowerSync on the same private network | PowerSync Cloud typically needs a public, IP-allowlisted endpoint |

## Decision

**PostgreSQL, self-hosted on a dedicated Mumbai VPS**, private network only. Managed Postgres is deferred.

- **Operations:** pgBackRest (WAL archiving + nightly full) to R2, monthly restore drill, `max_slot_wal_keep_size` plus a slot-lag alert, LUKS, TLS, `scram-sha-256`.
- **Roles:** `migrator`, `app_user` (RLS forced, no `BYPASSRLS`), `powersync_repl`, `backup`.
- **Version:** latest stable major supported by both PowerSync and pgBackRest at provisioning time; pin it in `infra/`.

## Consequences

- **Easier:** invariants live in the database; costs are predictable; there is a clean exit path (plain Postgres).
- **Harder:** we own backups, restore drills, upgrades, monitoring and on-call.
- **Must test:** tenancy isolation suite, append-only grants, restore drill.
- **Revisit when:** first paying customers arrive, an on-call burden appears, or an HA requirement exceeds a single primary. Then migrate to managed Postgres in Mumbai via logical replication.
