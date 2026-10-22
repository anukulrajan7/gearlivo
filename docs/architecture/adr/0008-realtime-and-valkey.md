# ADR-0008: Realtime beyond sync, and Valkey

- **Status:** Accepted
- **Date:** 2026-10-22
- **PRD drivers:** production-grade multi-instance API, rate limiting (§9.3 link misuse), §9.2 operational readiness

## Context

PowerSync already pushes every DB row change to every device. Some state is not a DB row: presence and live scan sessions. AI output should stream. With 2+ API instances, rate limits, sessions and WebSocket fan-out must be shared between instances.

## Decision

- **DB data travels only over PowerSync.** There is no second channel, so the two can never disagree.
- **WebSocket** (Hono WS in the API) is for ephemeral state only: presence and scan sessions.
- **SSE** is used for AI token streaming.
- **Valkey** (BSD-licensed Redis fork) holds:
  - the session cache
  - shared rate limits
  - WS pub/sub across instances
  - presence TTL keys
- **Valkey is never** the source of truth, the job queue (see ADR-0010), or a lock guarding an invariant (see ADR-0001).

## Consequences

- **Easier:** horizontal API scaling and shared rate limits.
- **Harder:** one more stateful service. Losing it degrades presence and the cache only, never correctness.
- **Must test:** behaviour with Valkey down (sessions fall back to Postgres; rate limiting fails closed on auth endpoints).

## Review question for the author

> Name one Gearlivo feature that needs a live push and is **not** a row in Postgres. If none exists for P0, should the WebSocket ship in P0 at all?
