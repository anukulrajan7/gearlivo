# ADR-0004: PowerSync for reads; two write paths

- **Status:** Accepted
- **Date:** 2026-10-22
- **PRD drivers:** §3.4 (queued/synced/rejected visible), §9.2 connectivity, §9.4 offline ("never show a queued custody change as confirmed"), §5.1 #7

## Context

We want a Linear-like feel: instant reads and live updates. Field staff must work offline during handover. But custody, reservations and money must never appear confirmed before the server commits them. Last-writer-wins conflict handling, which suits an issue tracker, is unacceptable for laptop custody or refunds.

## Options considered

| Option | Verdict |
|---|---|
| **PowerSync** (Postgres → SQLite, offline upload queue, RN + web) | ✅ Works with our Postgres, mature offline story, self-hostable |
| Convex | ❌ No India region (US/EU/Sydney/Canada); no offline writes; proprietary API |
| Zero (Rocicorp) | ⚠️ React Native support only recent; offline writes unclear |
| ElectricSQL | ⚠️ Read-path only, weaker mobile offline |
| InstantDB | ❌ Hosted cloud shutting down Aug 2027 (vendor risk) |
| Hand-built WebSocket sync | ❌ Months of work, and it re-creates a sync engine |
| Firestore | ❌ Not relational, hard to leave |

## Decision

1. **Reads:** self-hosted PowerSync Open Edition on VPS-db. Bucket storage lives in a separate database. **Sync rules are read authorization** and are reviewed as security code.
2. **Writes, online path:** Hono RPC with `Idempotency-Key`, used for reserve, approve, cancel, money and role changes. The UI shows `Reserving…` until the server answers. These actions are disabled while offline.
3. **Writes, offline path:** a local `command_queue` table uploaded by PowerSync to `POST /v1/commands/batch`, used for handover, scans, inspection, evidence and notes. Results sync back. The UI shows `Queued → Synced / Rejected`.
4. **Idempotency:** `platform.command_log (org_id, command_id)`. The same id with the same payload hash returns the stored result. The same id with a different hash returns `422 IDEMPOTENCY_KEY_REUSED`.

## Consequences

- **Easier:** instant local reads, offline field work, one source of truth.
- **Harder:**
  - Sync rules must mirror permissions.
  - Replication-slot monitoring is mandatory.
  - Clients must render pending states.
- **Must test:** duplicate offline handover, an offline command rejected after reconnect, a sync-rule leak test per role.

## Review question for the author

> Why reject (rather than execute or replay) a reused `command_id` with a different payload? Describe a real Gearlivo bug each alternative would cause.

## Amendment 2026-12-03 (founder): findings from the walking-skeleton spike

Accepted by the founder on 2026-12-03 ([RESULT](../../../spikes/walking-skeleton/RESULT.md), problems 2 and 3, "Verify in spike" answer 3). The decision above is not rewritten; these three points refine it.

- **Own uploader.** PowerSync does not upload local-only tables, so the `command_queue` table is uploaded by our own uploader to `POST /v1/commands/batch`, not by the PowerSync upload path.
- **Sync Streams replace classic sync rules.** Read scope is defined with Sync Streams (edition 3), filtered by `auth.parameter('org_id')` from the token, not by classic sync rules. The leak tests (widening, wrong key, expired token, missing claim) still apply.
- **Replication role under FORCE RLS.** Because `BYPASSRLS` is banned, the PowerSync replication role has its own `SELECT` policy on each replicated table; without it the first snapshot copies zero rows with no error. PowerSync warns `PSYNC_S1145` to use `BYPASSRLS`; that warning is accepted.
