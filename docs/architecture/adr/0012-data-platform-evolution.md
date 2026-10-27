# ADR-0012: Data platform evolution: swappable sync, Postgres as system of record

- **Status:** Deferred (direction recorded; nothing changes now)
- **Date:** 2026-10-27
- **PRD drivers:** §5.1 invariants, §9.2 connectivity + growth path
- **Related:** ADR-0002 (PostgreSQL), ADR-0004 (PowerSync), [scope-and-guardrails §3](../../product/scope-and-guardrails.md#3-data-platform-direction)

## Context

The founder is building a sync engine in a separate project, and may later want Gearlivo on it. A move to a real-time database (Appwrite or Firebase) has also been raised.

Today Gearlivo runs PowerSync on top of self-hosted Postgres. We need to decide now what must stay stable, so a future move doesn't become a rewrite.

## Options for the future (evaluation only)

| Option | Keeps Postgres invariants? | Notes |
|---|---|---|
| **A. Swap only the sync layer** (own sync engine or another engine) and keep Postgres | ✅ Fully | The smallest change. Only the SDK adapter and the server's sync service change. |
| **B. Appwrite** | ⚠️ Partially | Self-hostable, has realtime. Its document/permission model doesn't expose range-exclusion constraints or RLS-style tenant policies, so no-double-booking and append-only rules move into functions (app code). |
| **C. Firebase (Firestore)** | ❌ Mostly lost | Has a Mumbai region and offline support. Non-relational, no exclusion constraints, no SQL joins for the ledger, strong lock-in. |

## Decision (direction)

1. **Postgres stays the system of record.** Invariants stay enforced in the database (ADR-0001, ADR-0002).
2. **The sync layer is swappable.** `packages/sdk` defines a `SyncAdapter` interface:
   - `connect`
   - `watch(query, params)`
   - `enqueueCommand`
   - `status`
   - `disconnect`

   Screens and selectors depend only on this interface. PowerSync is adapter #1. The founder's sync engine can become adapter #2.
3. **Before moving to any new platform**, it must pass this checklist, with a spike and a written result:
   - [ ] No double booking enforced by the store, not by app convention
   - [ ] Tenant isolation enforced by the store
   - [ ] Append-only money and custody (no in-place updates)
   - [ ] Multi-record transactions
   - [ ] Hosting in an India region
   - [ ] Offline writes with honest status (Queued / Synced / Rejected)
   - [ ] Self-hostable or a clean exit path

## Consequences

- **Easier:** a future sync engine is an adapter change, not a client rewrite.
- **Harder:** the adapter interface must stay engine-neutral; nothing PowerSync-specific leaks into selectors.
- **Revisit when:** the founder's sync engine reaches production in its own project, or a platform passes the checklist.
