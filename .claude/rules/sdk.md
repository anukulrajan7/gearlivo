---
paths:
  - "packages/sdk/**"
---

# SDK rules

Full text: the `STD-SDK-*` section of [`docs/standards/react-web.md`](../../docs/standards/react-web.md), plus [`react-native.md`](../../docs/standards/react-native.md) for the native adapter. The SDK is the only data layer the UI may use (ADR-0007).

Top MUSTs:

- **STD-SDK-01** UI never reaches `fetch`, the Hono client, PowerSync or SQL. The SDK is the single place that does.
- **STD-SDK-02** Link pages (`/l/:token`) use the thin `packages/sdk/link` client.
- **STD-SDK-03** `packages/sdk` never imports `packages/db`. Only `/native` and `/web` adapters import PowerSync and SQLite drivers (`SyncAdapter`, ADR-0012).
- **STD-SDK-04** Filtering and sorting happen in the SDK query. Selectors are pure, memoized, and import no React (`*.selector.ts`, `packages/sdk/core`).
- **STD-SDK-05** Keep manual memoization in selectors even when the React Compiler is on (default, pending STD-OQ-06).
- **STD-SDK-06** Every write is a command function: it generates `command_id`, picks the online or offline path (ADR-0004), and exposes status `pending | queued | synced | rejected`.
- **STD-SDK-07** `useCan()` shares `can()` with the server. No role-name checks.
- **STD-RN-06** One PowerSync DB instance per file, opened once at app start inside the adapter.
- **STD-RN-07** The batch endpoint answers 2xx with per-command results; a rejected command is a per-item result (default, pending STD-OQ-05).

Testing and structure:

- Selector and SDK tests need no React (TE-9). Test command status transitions offline to online with a fake `SyncAdapter`.
- Never reference PowerSync, `wa-sqlite` or `op-sqlite` types in a hook's public signature; return view-model types.
- Idempotency: the same `command_id` is reused on retry; a new user action gets a new one.
- Offline-capable commands (handover, scans, inspection, evidence, notes) go to the local `command_queue`. Money, reservation and approval commands are online-only.
- Command results sync back; the hook reads status from the local table, not from a promise that may be lost on restart.
- The native local DB is encrypted at rest (SQLCipher, ADR-0007); do not add a second unencrypted store for synced data.
- Boundary lint messages name the ADR (0003, 0007, 0012); fix the import, do not disable the rule.

Also remember (other docs): never weaken append-only money and custody; tenant scope on every query; AI never commits.
