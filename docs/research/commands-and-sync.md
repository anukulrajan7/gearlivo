# Research note: commands and sync UI

- **Date:** 2026-10-27
- **Spec:** [commands-and-sync](../specs/commands-and-sync/spec.md)
- **Non-overlap verdict:** **CLEAR**. The outbox lists only the user's own pending commands. It is not a feed, notification centre or inbox, and has no comments.

## Public sources used

| Source | What we took from it |
|---|---|
| PowerSync docs: client writes, upload queue and offline behaviour | Local writes go to a queue that the app uploads in order; the app, not the engine, decides how to treat rejected uploads. This matches our `command_queue` plus `SyncAdapter` split (ADR-0004, ADR-0012). A write is "done" only when the server result has replicated back, which is why `synced` waits for the local rows (CMD-014). |
| RFC 9457, Problem Details for HTTP APIs | Stable machine-readable `code` plus human `detail` in `application/problem+json` (CMD-017). We keep the code as the contract and map it to a client-side copy key, so wording and translation stay in the app. |
| W3C WAI-ARIA live regions (`aria-live="polite"`, ARIA22 status messages) and WCAG 2.1 SC 4.1.3 | Status changes are announced without moving focus; announcements are merged to avoid chatter (CMD-036). SC 1.4.1 (use of colour) drives icon plus text on every status (CMD-034). |

## Findings that shaped the spec

- Rejected writes must stay visible with a reason and a next step. Silent drops are the main trust failure in offline-first apps.
- Device clocks drift; ages are corrected using the server `Date` header and never shown as negative (CMD-038).
- Long queues need list virtualisation and per-row updates (CMD-040).

No employer material was read or used.
