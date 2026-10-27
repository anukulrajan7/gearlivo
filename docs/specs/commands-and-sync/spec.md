# Commands & sync — spec

- **Kind:** Full (mechanism spec)
- **Status:** Draft
- **Date:** 2026-10-27
- **PRD IDs owned:** none (mechanism spec)
- **PRD IDs contributed:** §3.4 (queued/synced/rejected visible), §5.1 #7 (retries never double-commit), §9.2 (connectivity, tenant isolation, identity), §9.4 (offline behaviour, auditability)
- **§5.2 scenarios tested:** #2 (owner: "Offline handover submitted twice")
- **Research:** [`docs/research/commands-and-sync.md`](../../research/commands-and-sync.md), non-overlap verdict **CLEAR**
- **ADRs:** [0004 sync + write paths](../../architecture/adr/0004-sync-powersync-and-write-paths.md), [0005 API](../../architecture/adr/0005-api-hono-rpc-openapi.md), [0006 identity/tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md), [0008 Valkey](../../architecture/adr/0008-realtime-and-valkey.md), [0012 swappable sync](../../architecture/adr/0012-data-platform-evolution.md)
- **Depends on specs:** [design-system](../design-system/spec.md) (composites, tokens), [app-shell](../app-shell/spec.md) (where screens live). Consumed by [rental-golden-path](../rental-golden-path/spec.md) and [evidence-video-ai](../evidence-video-ai/spec.md).
- **Platforms:** Mobile (RN CLI), Web admin. External link pages use the link API, not this spec's sync.
- **Prefixes:** requirements `CMD-` · tests `CMT-` · screens `CMD-S` · open questions `CMD-OQ-` · copy namespace `cmd.`
- **Design system version:** design-system spec, Draft 2026-10-27 (composites referenced by name only)

Vocabulary (states, roles, composites, command names): [_vocabulary.md](../_vocabulary.md). No new enum values are proposed by this spec.

## 1. Job to be done

A warehouse staff member does a handover in a basement with no signal. An owner approves a refund on a laptop at home. Both need to trust what the screen says:
- **"Queued"** means saved on this phone and not yet accepted.
- **"Synced"** means the business has really recorded it.
- **"Rejected"** comes with a reason and a way forward.

A retry, a double tap or a flaky network must never create two handovers or two refunds.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Command envelope, identity and versioning | Feature-specific business rules → feature specs |
| Online-only vs offline-capable classification | Customer/vendor link API → golden-path and evidence specs |
| Server command pipeline and idempotency | Ephemeral presence over WebSocket → later spec (ADR-0008 review question) |
| Status contract shown to users | AI proposal flow → evidence/AI spec |
| Offline queue: ordering, retry, expiry, auth changes | Where screens live in navigation (More tab, top bar slot) → app-shell |
| Read authorization via sync rules; local data lifecycle | Composite visuals and tokens → design-system |
| `SyncAdapter` boundary | Evidence upload progress rows → [evidence-video-ai §6](../evidence-video-ai/spec.md) (lives inside CMD-S02 but is owned there) |
| Sync/outbox UI: status chip, outbox, rejected detail, banners, re-auth, update-required, sign-out dialog | |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | No. Every outbox item is one of the user's own commands and shows the asset or rental it targets. Where the target is not readable any more, the item shows only its type and reason (CMD-039). |
| Can people send free-form messages to each other here? | No. There are no comments, replies, mentions or notes on an outbox item. Rejection reasons are registry codes, not text written by a person. |
| Would this look at home in a generic project or helpdesk tool? | No. It is a sync status view, like a mail "outbox" for the device's own writes. It is not a feed, notification centre or inbox. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| Outbox grows into a "my tasks" or activity feed | It lists only this user's pending or rejected commands on this device. Synced items leave the list. No history, no filters by person. |
| Held commands of another user become a shared inbox | Count only, no content, owner-only discard (CMD-046). |
| Rejection reasons become discussion threads | Fixed registry codes with fixed copy; the next step is "Edit and resubmit" or "Discard", never "Reply". |

## 3. Roles and permissions

This spec defines **mechanisms**. Each command's permission is declared in the feature spec that owns it. Read scope per role, enforced by sync rules:

| Role | Rows synced to the device | Not synced |
|---|---|---|
| `owner` | All rows of the org | Other orgs |
| `operations` | Assets, rentals, customers and recipients, actions, vendors, evidence metadata, **rental-level** amounts (rate, deposit expected/held, balance) | Full ledger entries, role administration |
| `warehouse` | Assets, rentals and lines (dates, recipient name and delivery address), DELIVER/COLLECT/RETURN/INSPECT actions, their evidence metadata | All money, vendor commercials, other customers' contact details beyond the delivery address |
| `technician` | Assets and evidence linked to REPAIR/INSPECT actions **assigned to them** | Customers' contact details, all money, other technicians' actions |

Custom roles (CFG-02) map to the same sync streams through their permission set.

UI-level rules (all roles): every signed-in user sees their own outbox. Only `owner` may discard commands held for another user (CMD-020, CMD-046). Hidden buttons are not permission checks; the server re-checks every command (CMD-021).

## 4. Requirements (EARS)

### 4.1 Envelope and ordering

| ID | Requirement | Type | PRD |
|---|---|---|---|
| CMD-001 | The system shall accept every write as a typed command with the envelope `{command_id, org_id, actor_id, device_id, type, schema_version, payload, payload_hash, client_created_at}`, where `command_id` is a client-generated UUID and `payload_hash` is the SHA-256 of the canonical JSON payload. | ubiquitous | §5.1 #7 |
| CMD-002 | The SDK shall expose no API that writes replicated business tables locally; the only local write target is the `command_queue` table. | ubiquitous | §9.2 |
| CMD-003 | The server shall order commands by commit order, and shall record `client_created_at` without using it for ordering or conflict decisions. | ubiquitous | §5.1 #8 |

### 4.2 Paths

| ID | Requirement | Type | PRD |
|---|---|---|---|
| CMD-004 | The system shall classify every command type as `online-only` or `offline-capable` in a registry in `packages/contracts`, and the build shall fail for any unclassified command type. | ubiquitous | §9.2 |
| CMD-005 | While the device is offline, the SDK shall disable `online-only` commands and show the reason "Needs connection". | state | §3.4 |
| CMD-006 | When an `online-only` command is submitted, the UI shall show a pending label (for example "Reserving…") until the server responds, and shall not render success before a 2xx response. | event | §9.4 |
| CMD-007 | When an `offline-capable` command is submitted, the SDK shall durably persist it in `command_queue` before reporting the status `Queued`. | event | §9.4 |

### 4.3 Server pipeline

| ID | Requirement | Type | PRD |
|---|---|---|---|
| CMD-008 | When a command is received, the server shall process it in this order: authenticate → check `org_id` → idempotency lookup → `can()` → schema validation → one transaction (`SET LOCAL app.org_id/app.user_id` → domain rules → writes → outbox rows → `command_log` row) → response. | event | §9.2 |
| CMD-009 | If any step inside the transaction fails, then the server shall roll back, so that no partial effect of the command is visible. | unwanted | §5.1 |
| CMD-010 | When a `command_id` already exists in `command_log` with the same `payload_hash`, the server shall return the stored result without executing the command again. | event | §5.1 #7 |
| CMD-011 | If a `command_id` already exists in `command_log` with a different `payload_hash`, then the server shall respond `422 IDEMPOTENCY_KEY_REUSED` and shall not execute the command. | unwanted | §5.1 #7 |
| CMD-012 | When two requests carrying the same `command_id` are processed concurrently, the system shall commit at most one of them; the other shall receive the stored result. | event | §5.2 |
| CMD-013 | The system shall retain each `command_log` entry for at least the maximum offline command age (CMD-OQ-02) plus 7 days. | ubiquitous | §5.1 #7 |

### 4.4 Status contract

| ID | Requirement | Type | PRD |
|---|---|---|---|
| CMD-014 | The SDK shall expose exactly one status per command: `pending` (online wait), `queued`, `synced` or `rejected` (with code and message). `synced` is set only after the server has committed **and** the resulting rows are present in the local replica. | ubiquitous | §3.4, §9.4 |
| CMD-015 | If a command is rejected, then the SDK shall keep it visible with its reason and the allowed next steps ("Edit and resubmit" or "Discard"), and shall never drop it silently. | unwanted | §3.4 |
| CMD-016 | While a command is `queued`, the UI shall show the affected record's last **server-confirmed** state plus a queued marker (for example "Handover queued"), and shall not show the intended result as current state. | state | §9.4 |
| CMD-017 | The system shall return errors as RFC 9457 `application/problem+json` with a stable `code` from the registry in §5.2. | ubiquitous | §9.2 |

### 4.5 Offline queue

| ID | Requirement | Type | PRD |
|---|---|---|---|
| CMD-018 | When connectivity returns, the SDK shall upload queued commands in per-device creation order. It shall retry transient failures (network errors, 5xx, 429) with exponential backoff and jitter, honour `Retry-After`, and shall not auto-retry other 4xx responses. | event | §9.2 |
| CMD-019 | If the session has expired while commands are queued, then the SDK shall keep the queue, ask the same user to sign in again, and upload after re-authentication. | unwanted | §9.2 |
| CMD-020 | If a different user signs in on a device that holds another user's queued commands, then the SDK shall not upload those commands under the new user. It shall keep them held until the original user signs in again, or until an owner discards them on that device. | unwanted | §9.2 |
| CMD-021 | If the actor's permission was revoked before a queued command is processed, then the server shall reject it with `FORBIDDEN` and write the denied attempt to the audit log. | unwanted | §9.2 |
| CMD-022 | If an `offline-capable` command that records a physical fact (scan, handover, inspection) is rejected with `STALE_STATE` or `INVALID_TRANSITION`, then the server shall also create a typed **custody discrepancy** linked to the asset for operations review, so the physical fact is not lost. | unwanted | §5.1 #3, HND-04 |
| CMD-023 | If a queued command is older than the maximum offline age (CMD-OQ-02) when it reaches the server, then the server shall reject it with `COMMAND_EXPIRED`, and CMD-022 applies when it records a physical fact. | unwanted | §9.2 |

### 4.6 Versioning, rate limits, observability

| ID | Requirement | Type | PRD |
|---|---|---|---|
| CMD-024 | The server shall accept the current and the previous `schema_version` of each command type. It shall reject older versions with `UNSUPPORTED_VERSION`, and the SDK shall then prompt for an app update. | ubiquitous | §9.2 |
| CMD-025 | If an actor exceeds a command rate limit, then the server shall respond `429 RATE_LIMITED` with `Retry-After`. | unwanted | §9.4 |
| CMD-026 | The server shall log every command with `request_id`, `org_id`, `command_id`, `type`, outcome and latency, and shall write every denied command to the append-only audit log. | ubiquitous | §9.4, FND-06 |

### 4.7 Read authorization and local data

| ID | Requirement | Type | PRD |
|---|---|---|---|
| CMD-027 | The system shall sync to a device only rows of the actor's organization that the actor's role scope (§3) permits. | ubiquitous | §9.2 |
| CMD-028 | When a user's membership is revoked or their role changes, the system shall stop syncing out-of-scope rows within the sync token lifetime (CMD-OQ-01), and the SDK shall remove the out-of-scope rows from the local database. | event | §9.2 |
| CMD-029 | When a user signs out, the SDK shall delete the local database and command queue. If unsynced commands exist, the SDK shall first warn the user and require explicit confirmation. | event | §9.4 |
| CMD-030 | Where the client is the mobile app, the SDK shall store the local database encrypted at rest. | optional | §9.4 |

### 4.8 Tenant isolation and boundaries

| ID | Requirement | Type | PRD |
|---|---|---|---|
| CMD-031 | If a command's `org_id` differs from the session's active organization, then the server shall reject it with `ORG_MISMATCH` without executing it. | unwanted | §9.2 |
| CMD-032 | The server shall execute every command transaction as the database role `app_user` with `app.org_id` set, so that forced row-level security limits every read and write to that organization. | ubiquitous | §9.2 |
| CMD-033 | The SDK shall reach the sync engine only through the `SyncAdapter` interface (`connect`, `watch`, `enqueueCommand`, `status`, `disconnect`). Screens and selectors shall not import the sync engine directly. | ubiquitous | ADR-0012 |

### 4.9 UI behaviour (sync and outbox)

| ID | Requirement | Type | PRD |
|---|---|---|---|
| CMD-034 | The `StatusChip` shall render each command status (`pending`, `queued`, `synced`, `rejected`) with an icon **and** the label from the copy table (`cmd.status.*`), and shall never rely on colour alone. | ubiquitous | §3.4 |
| CMD-035 | While a displayed record has not been refreshed from the server for longer than the stale threshold (CMD-OQ-06, default 10 minutes) and the device is offline, the UI shall show a `StaleLabel` "Last updated \<relative time\>" on that record. | state | §9.4 |
| CMD-036 | When a command's status changes while the user is on a screen showing it, the UI shall announce the change once in a polite live region (web `aria-live="polite"`, mobile accessibility announcement), and shall merge changes arriving within 1 second into one announcement. | event | §3.4 |
| CMD-037 | The outbox shall list rejected items first under "Needs attention", then queued items under "Waiting to sync". Within each section items shall be grouped by target record, groups ordered by their oldest item, and items inside a group in creation order. | ubiquitous | §3.4 |
| CMD-038 | The outbox shall show each item's age as a relative time computed from `client_created_at` corrected by the measured offset between device clock and server `Date` header. It shall never show a negative or future age; when the offset is unknown and the device time is behind the item time, it shall show "Just now". | ubiquitous | §9.4 |
| CMD-039 | If a rejected item's target record no longer exists locally or is outside the user's sync scope, then the outbox shall show the item's type, age and reason only, shall show "Discard" as the sole action, and shall not reveal any data of the record. | unwanted | §9.2 |
| CMD-040 | While the outbox holds 200 or more items, the list shall be virtualised; first render shall complete within 500 ms and scrolling shall hold 60 fps on the reference mid-range Android device, and a single status change shall re-render only the affected row. | state | §9.4 |
| CMD-041 | When the app starts (cold start, including after a kill while offline), the SDK shall render each command's status and the unsynced count from the local `command_queue` before any network call completes. | event | §9.4 |
| CMD-042 | When the user chooses "Edit and resubmit" on a rejected item, the app shall open the source form for that command type prefilled with the rejected payload. Submitting shall create a new command (new `command_id`); the rejected item shall be removed only after the new command is durably persisted. | event | §3.4 |
| CMD-043 | When the user chooses "Discard" on a rejected item, the app shall show a `ConfirmDangerous` naming the command type and record, and shall remove the item only after confirmation. For a command that records a physical fact, the confirmation shall state that the fact will not be recorded. | event | §3.4 |
| CMD-044 | The web top bar shall show one sync indicator with the states `online`, `syncing`, `reconnecting`, `offline` and `needs attention`, each with icon and text, and shall expose the count of in-flight and rejected commands in its accessible name. | ubiquitous | §3.4, §9.4 |
| CMD-045 | Where the client is the mobile app, the More tab shall show a badge with the count of this user's queued and rejected commands, hidden at zero and capped at "99+", with an accessibility label that states the count and how many need attention. | optional | §3.4 |
| CMD-046 | While commands saved by another user are held on the device (CMD-020), the outbox shall show only their count and a fixed explanation, never their type, record or payload; only an `owner` shall see a "Discard held changes" action, which uses `ConfirmDangerous`. | state | §9.2 |
| CMD-047 | While the device is offline, the UI shall show a persistent, non-blocking `OfflineBanner`; when connectivity returns it shall show "Back online. Syncing N changes…" and dismiss once the queue is drained. | state | §9.4 |
| CMD-048 | When the session expires while commands are queued (CMD-019), the app shall show a re-auth sheet that names the original user's email and the number of saved changes, shall not clear the current screen, and shall refuse a different account's sign-in as the owner of those commands. | event | §9.2 |
| CMD-049 | When the server responds `UNSUPPORTED_VERSION`, the app shall show a blocking update-required screen that states the saved changes are safe, offers "Update app", and offers no way to discard them. | event | §9.2 |
| CMD-050 | When the user signs out with unsynced commands, the dialog shall show the count, "Sync now" (disabled with "Needs connection" while offline) and "Sign out and discard", the latter requiring a second confirmation step that repeats the count (CMD-029). | event | §9.4 |

## 5. Commands

This spec owns no business command. The UI invokes the feature commands from the registry below (resubmit goes through the original command type) and one **local operation**, `outbox.discard`, which deletes a rejected or held item from `command_queue` on this device and has no server effect.

### 5.1 Path registry (initial)

| Path | Command types | Why |
|---|---|---|
| **online-only** | `rental.createDraft`, `rental.reserve`, `rental.amendDates`, `rental.cancel`, `deposit.record`, `deposit.release`, `deposit.adjust.propose`, `deposit.adjust.approve`, `payment.record`, `action.propose`, `action.approve`, `action.assign`, `action.cancel`, `inspection.markReady`, `member.invite`, `member.changeRole`, `link.issue`, `link.revoke`, `evidence.createUpload`, `evidence.completeUpload`, `ai.finding.review` | Allocation of inventory or money, authorization, or a step that needs the network anyway |
| **link API** (not sync) | `handover.acknowledge`, `vendor.evidence.createUpload`, `vendor.evidence.completeUpload` | Called by external parties with a capability token; always online |
| **offline-capable** | `handover.scanOut`, `handover.recordCondition`, `handover.complete`, `return.scanIn`, `return.recordAccessories`, `inspection.record`, `action.start`, `action.addObservation`, `evidence.capture` | A physical fact recorded where it happened (PRD §3.4 "capture proof at the physical moment") |

Feature specs own each command's payload, permission and rules. A new command type must be added to this registry first (CMD-004).

### 5.2 Error code registry

| HTTP | `code` | Meaning | SDK behaviour | Copy key |
|---|---|---|---|---|
| 401 | `UNAUTHENTICATED` | Session missing or expired | Re-auth, keep the queue (CMD-019) | `cmd.error.unauthenticated` |
| 403 | `FORBIDDEN` | `can()` denied | `rejected`; audit logged (CMD-021) | `cmd.error.forbidden` |
| 403 | `ORG_MISMATCH` | Envelope org ≠ session org | `rejected` | `cmd.error.orgMismatch` |
| 409 | `RESERVATION_CONFLICT` | Overlapping reservation (ADR-0001) | `rejected` + alternatives | `cmd.error.reservationConflict` |
| 409 | `STALE_STATE` | The record changed since the client last saw it | `rejected`; discrepancy if it records a fact (CMD-022) | `cmd.error.staleState` |
| 409 | `INVALID_TRANSITION` | The state machine forbids it | `rejected`; discrepancy if it records a fact | `cmd.error.invalidTransition` |
| 410 | `COMMAND_EXPIRED` | Older than the max offline age | `rejected` (CMD-023) | `cmd.error.commandExpired` |
| 422 | `VALIDATION_FAILED` | Schema or field rule failed | `rejected` with field errors | `cmd.error.validationFailed` |
| 422 | `IDEMPOTENCY_KEY_REUSED` | Same id, different payload | `rejected` (CMD-011) | `cmd.error.idempotencyKeyReused` |
| 426 | `UNSUPPORTED_VERSION` | Old schema version | Prompt for an update (CMD-024) | `cmd.error.unsupportedVersion` |
| 429 | `RATE_LIMITED` | Too many requests | Back off (CMD-018, CMD-025) | `cmd.error.rateLimited` |
| 409 | `SERIAL_MISMATCH` | Scanned serial is not the expected unit | `rejected` + "Re-scan" ([golden path](../rental-golden-path/spec.md)) | `cmd.error.serialMismatch` |
| 422 | `EVIDENCE_MISSING` | Mandated checklist or evidence absent | `rejected`, listing what's missing | `cmd.error.evidenceMissing` |
| 403 | `APPROVAL_REQUIRED` | Needs approval by another authorized user | `rejected` with "Waiting for approval" | `cmd.error.approvalRequired` |
| 404 | `LINK_INVALID` | Link expired, revoked, used or wrong scope | Neutral page, no data | `cmd.error.linkInvalid` |
| 422 | `UPLOAD_INCOMPLETE` | Parts missing, or hash mismatch at completion | Resume the upload ([evidence](../evidence-video-ai/spec.md)) | `cmd.error.uploadIncomplete` |
| 413 | `MEDIA_LIMIT_EXCEEDED` | Declared size, duration or count over the limit | `rejected` with the limits | `cmd.error.mediaLimitExceeded` |

Feature specs register new codes in this table before using them. English messages are in the copy table (§6.5).

### 5.x Registry ownership and additions

This spec **owns** the §5.1 path registry and the §5.2 error code registry. Other specs do not edit them directly; they **request additions** in their own §5.x (command type with path; error code with HTTP status and copy key; permission key), and the integrator merges the request here and adds the `cmd.error.*` copy row. A code without a copy key is not accepted into the registry. This spec requests no additions of its own beyond the copy keys above.

### 5.y Design-system requests

- `StatusChip`: a `compact` variant (icon plus accessible name, text in tooltip) for dense rows and the web top bar (CMD-044).
- `RecordList` / `DataTable`: section headers with a count, and a virtualised mode that keeps row height stable (CMD-040).
- `OfflineBanner`: a second message state "Back online. Syncing N changes…" (CMD-047).
- `StaleLabel`: accepts a relative-time prop already formatted by `OrgDate`/locale helpers.

### 5.z Cross-spec asks

- **app-shell:** a numeric badge slot on the More tab (CMD-045); a route for "Unsynced changes" under More; a top-bar slot for the web sync indicator (CMD-044); host for modal sheets (re-auth) above any screen.
- **evidence-video-ai:** its Uploads rows render inside CMD-S02 as a separate section "Uploads", owned there.
- **Every feature spec with a form:** expose a "prefill from rejected payload" entry (CMD-042) for each offline-capable command type.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. App-shell decides **where** screens live; this spec defines **what they show and how they behave**. Composites are referenced by [_vocabulary.md](../_vocabulary.md) names only. **No unmapped custom UI.**

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| CMD-S01 | StatusChip behaviour (pattern, not a screen) | M, W | Embedded in any record row or header | all | none (read-only) | Record headers, lists, outbox rows | CMD-034, CMD-036 |
| CMD-S02 | Unsynced changes (outbox) | M | More → "Unsynced changes" | all (own items) | Open an item | More tab (badge), banner link, sign-out dialog | CMD-037, 038, 040, 041, 045 |
| CMD-S03 | Rejected command detail | M | Outbox → item | all (own items) | Edit and resubmit | Outbox row | CMD-015, 039, 042, 043 |
| CMD-S04 | Held commands from another user | M | Section at the bottom of CMD-S02 | all see count; `owner` may discard | none; owner: Discard held changes | Outbox | CMD-020, 046 |
| CMD-S05 | Offline banner | M, W | Top of every authenticated screen | all | none (informational) | Connectivity change | CMD-005, 035, 047 |
| CMD-S06 | Session-expired re-auth sheet | M, W | Modal sheet over current screen | all | Sign in | 401 `UNAUTHENTICATED` | CMD-019, 048 |
| CMD-S07 | Update-required screen | M, W | Full-screen, blocking | all | Update app | 426 `UNSUPPORTED_VERSION` | CMD-024, 049 |
| CMD-S08 | Sign-out-with-unsynced dialog | M | Dialog from Profile / More → Sign out | all | Sync now | Sign out action | CMD-029, 050 |
| CMD-S09 | Web sync/offline indicator | W | Top bar, right cluster | all | Open details popover | Always visible | CMD-044 |

Web has no outbox screen in P0: offline-capable commands are device-queue features of the mobile app. The web indicator reports connection and in-flight or rejected commands only.

### 6.2 Per-screen spec

All screens answer the operator question **"what changed?"**; CMD-S02 and CMD-S03 also answer "what's next?".

**CMD-S01 StatusChip behaviour.** *Content priority:* 1 icon, 2 label, 3 reason (rejected only, truncated to one line; full text in CMD-S03). *Layout:* inline chip; on rows it sits right-aligned; `compact` variant on dense rows. *Actions:* none; tapping a `rejected` chip opens CMD-S03. *Data:* `useCommandStatus(commandId)`; status mapping per CMD-014. Status transitions are announced (CMD-036).

**CMD-S02 Unsynced changes.** *Content priority:* 1 rejected count and items ("Needs attention"), 2 queued items ("Waiting to sync") grouped by record, 3 uploads section (owned by evidence spec), 4 held-by-another-user count, 5 last-synced time. *Primary action:* open an item. *Secondary:* "Sync now" (only while online and the queue is non-empty). *Layout (mobile):* single column `RecordList`, sticky section headers, one row per command (type label, record name, age, `StatusChip`). *Data:* `useOutbox()` returning `{needsAttention[], waiting[], heldCount, uploads}` (selector over `command_queue`); no direct sync-engine import (CMD-033).

```
+------------------------------------------+
| <  Unsynced changes                      |
+------------------------------------------+
| [!] Offline: you can scan, hand over...  |   OfflineBanner
+------------------------------------------+
| NEEDS ATTENTION (1)                      |
| Dell XPS 15 · SN 4F7K2                   |
|  Return scanned in          Saved 2h ago |
|  [x Rejected: rental cancelled]       >  |
+------------------------------------------+
| WAITING TO SYNC (3)                      |
| Dell XPS 15 · SN 4F7K2                   |
|  Condition recorded         Saved 3h ago |
|  [~ Queued: saved on this device]        |
| Rental R-0142 · Acme Studios             |
|  Handover completed         Saved 40m ago|
|  [~ Queued: saved on this device]        |
|  Inspection recorded        Saved 12m ago|
|  [~ Queued: saved on this device]        |
+------------------------------------------+
| UPLOADS  (evidence-video-ai)             |
+------------------------------------------+
| 1 change from another user is held on    |
| this device.                             |
+------------------------------------------+
| Tabs:  Home  Rentals  Assets  [More (4)] |
+------------------------------------------+
```

**CMD-S03 Rejected command detail.** *Content priority:* 1 reason (registry copy for the code), 2 what was attempted (command label, record, saved time), 3 the user's own payload summary (read-only), 4 next steps. *Primary action:* "Edit and resubmit" (CMD-042). *Secondary:* "Discard" (`ConfirmDangerous`, CMD-043). *Layout:* full screen detail on mobile, using `DetailLayout` with `PrimaryActionBar`. If the record is gone or out of scope: only "Discard" (CMD-039). `RESERVATION_CONFLICT` shows `ConflictAlternatives` per its feature spec; `VALIDATION_FAILED` lists fields. *Data:* `useCommand(commandId)`; reopens the source form through the feature spec's prefill entry.

```
+------------------------------------------+
| <  Rejected change                       |
+------------------------------------------+
| [x] Rejected                             |
|  This rental was cancelled, so the       |
|  return can't be recorded. Operations    |
|  has been told about the device.         |
|                                          |
| What you did                             |
|  Return scanned in                       |
|  Dell XPS 15 · SN 4F7K2                  |
|  Rental R-0142 · Acme Studios            |
|  Saved on this device 2h ago             |
|                                          |
| What you entered                         |
|  Condition: B   Accessories: 2 of 2      |
+------------------------------------------+
| [ Edit and resubmit ]   (primary)        |
| [ Discard ]             (danger, outline)|
+------------------------------------------+
```

**CMD-S04 Held commands from another user.** *Content priority:* 1 count and fixed explanation, 2 owner-only action. *Layout:* a footer section of CMD-S02; no rows, no types, no records. *Actions:* `owner` only: "Discard held changes" via `ConfirmDangerous` (shows count only). Others see the explanation and "Only an owner can discard these" as a `DisabledReason`-style note. *Data:* `useHeldCommandCount()`.

**CMD-S05 Offline banner.** *Content priority:* 1 state ("Offline"), 2 what still works, 3 queued count link to CMD-S02. *Layout:* `OfflineBanner` under the header; web: under the top bar; compact: one line plus "details" link. On reconnect: "Back online. Syncing N changes…", then dismisses when the queue is empty (CMD-047). *Data:* `useConnectivity()`.

**CMD-S06 Session-expired re-auth sheet.** *Content priority:* 1 title, 2 which user must sign in and how many saved changes wait, 3 sign-in action. *Layout:* bottom sheet (mobile) / dialog (web); the underlying screen is kept. *Primary action:* "Sign in" (existing auth flow). If another account signs in, the sheet stays and explains the held rule (CMD-020). *Data:* `useSession()`, `useOutbox().count`.

**CMD-S07 Update-required screen.** *Content priority:* 1 title, 2 reassurance that saved changes are safe, 3 "Update app" (store link on mobile; hard reload on web). Blocking; no back, no discard. *Data:* `useSdkVersionGate()`.

**CMD-S08 Sign-out-with-unsynced dialog.** *Content priority:* 1 count and consequence, 2 "Sync now", 3 "Sign out and discard" (then a second confirmation repeating the count). Uses `ConfirmDangerous` for step 2. *Data:* `useOutbox().count`, `signOut()`.

**CMD-S09 Web sync/offline indicator.** *Content priority:* 1 state icon plus text, 2 count of in-flight or rejected commands, 3 popover with details and "Retry now". *Layout:* compact `StatusChip` in the top bar; collapses to icon only below `md`, with the accessible name carrying the full text. *States:* `online` (quiet), `syncing`, `reconnecting`, `offline`, `needs attention` (CMD-044).

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| CMD-S01 chip | `Badge` + lucide icon | `Badge` + icon | `StatusChip` | Icon + text always |
| CMD-S02 list | `Table` (virtualised) not used in P0 | `FlatList` / FlashList rows in `Card` | `RecordList` | Virtualised (CMD-040) |
| CMD-S02 section headers | n/a | `Text` section header | `RecordList` section | Sticky, with counts |
| CMD-S02 empty | n/a | `Card` | `EmptyState` | `cmd.outbox.empty.*` |
| CMD-S02 load error | n/a | `Alert` | `ErrorState` | Retry action |
| CMD-S03 layout | n/a | `Card`, `Separator` | `DetailLayout`, `PrimaryActionBar` | Primary + danger |
| CMD-S03 discard | `AlertDialog` | `AlertDialog` | `ConfirmDangerous` | CMD-043 |
| CMD-S03 reason | `Alert` | `Alert` | `StatusChip` + `DisabledReason` | Reason copy from §5.2 key |
| CMD-S04 note | `Alert` | `Alert` | `DisabledReason` (non-owner) | No rows rendered |
| CMD-S04 discard | `AlertDialog` | `AlertDialog` | `ConfirmDangerous` | Owner only |
| CMD-S05 banner | `Alert` | `Alert` | `OfflineBanner` | Persistent, non-blocking |
| Stale label | `Tooltip` text | `Text` | `StaleLabel` | CMD-035 |
| CMD-S06 sheet | `Dialog` | `Dialog` / bottom sheet | n/a (standard shell modal) | Uses existing auth form |
| CMD-S07 screen | `Card` full page | `Card` full screen | `ErrorState` (variant: blocking) | One action |
| CMD-S08 dialog | `AlertDialog` | `AlertDialog` | `ConfirmDangerous` | Two steps |
| CMD-S09 indicator | `Popover` + `Badge` | n/a | `StatusChip` (`compact`) | Top bar |
| Live region | `aria-live="polite"` node | `AccessibilityInfo.announceForAccessibility` | n/a | CMD-036 |
| More tab badge | n/a | tab bar badge (shell-owned) | n/a | App-shell slot (CMD-045) |

### 6.4 States matrix

Cell text is the copy key (under `cmd.`) or behaviour. `n/a` = not applicable.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| CMD-S01 | `LoadingSkeleton` chip | n/a | n/a | chip per status | `StaleLabel` beside chip | shows last status | `status.pending.*` | `status.queued` | `status.synced` | `status.rejected` + any §5.2 key | n/a | n/a | n/a | n/a |
| CMD-S02 | `LoadingSkeleton` rows (local DB, under 200 ms) | `outbox.empty.title/body` | n/a | sections per CMD-037 | `stale.label` in footer | works; banner shown | n/a | rows `status.queued` | row leaves list after 3 s | row in Needs attention; any §5.2 key | `STALE_STATE`/`INVALID_TRANSITION` keys | n/a | "Sync now" → `disabled.needsConnection` | `outbox.error.title` |
| CMD-S03 | `LoadingSkeleton` | n/a | n/a | detail per 6.2 | n/a | works (local data) | n/a | n/a (not shown for queued) | n/a | reason = §5.2 key of the code | `RESERVATION_CONFLICT` → alternatives | n/a | Edit hidden when record gone (`outbox.recordGone`) | `outbox.error.title` |
| CMD-S04 | n/a | section hidden at 0 | n/a | `held.title/body` | n/a | works | n/a | n/a | n/a | n/a | n/a | non-owner: `held.ownerOnly`, no action | Discard disabled for non-owner | `outbox.error.title` |
| CMD-S05 | n/a | n/a | n/a | `banner.offline` | n/a | the banner itself | n/a | link shows queued count | `banner.synced` (2 s) | link shows needs-attention count | n/a | n/a | n/a | n/a |
| CMD-S06 | spinner in "Sign in" | n/a | n/a | `reauth.*` | n/a | "Sign in" disabled → `disabled.needsConnection` | n/a | count of queued shown | closes on success | `error.unauthenticated` on failure | other account → `reauth.wrongUser` | n/a | n/a | `error.unknown` |
| CMD-S07 | n/a | n/a | n/a | `update.*` | n/a | store link still works | n/a | count of saved changes shown | n/a | n/a | n/a | n/a | n/a | `error.unsupportedVersion` |
| CMD-S08 | n/a | n/a | n/a | `signout.*` | n/a | "Sync now" disabled → `disabled.needsConnection` | "Sync now" shows `status.pending.saving` | count shown | auto-closes to plain sign-out at 0 | rejected count shown separately | n/a | n/a | n/a | `error.unknown` |
| CMD-S09 | `indicator.syncing` | n/a | n/a | `indicator.online` | n/a | `indicator.offline` | `indicator.syncing` | n/a | `indicator.online` | `indicator.attention` | n/a | n/a | n/a | `indicator.reconnecting` |

### 6.5 Copy

Rules: sentence case; state only verified facts ("Queued" never says "sent"); no string concatenation; plan for 40% text expansion (Indian languages, H-24). Plurals use ICU. Max length counts English characters.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `cmd.status.pending.reserving` | Reserving… | Chip while an online-only reserve waits | 16 | none |
| `cmd.status.pending.saving` | Saving… | Chip, generic online wait | 16 | none |
| `cmd.status.queued` | Queued: saved on this device | Chip; means not yet accepted | 32 | none |
| `cmd.status.synced` | Synced | Chip; server committed and replica has the rows | 12 | none |
| `cmd.status.rejected` | Rejected: {reason} | Chip; reason is a short §5.2 label | 40 | `{reason}` |
| `cmd.disabled.needsConnection` | Needs connection | Reason on any disabled online-only action | 20 | none |
| `cmd.banner.offline` | Offline: you can scan, hand over and inspect. Reservations, approvals and payments need connection. | Offline banner | 110 | none |
| `cmd.banner.backOnline` | Back online. Syncing {count, plural, one {# change} other {# changes}}… | Shown while the queue drains | 50 | `{count}` plural |
| `cmd.banner.synced` | All changes synced | Brief confirmation | 24 | none |
| `cmd.stale.label` | Last updated {relativeTime} | `StaleLabel`; relative time from locale helper | 36 | `{relativeTime}` |
| `cmd.outbox.title` | Unsynced changes | Screen title and More-tab row | 24 | none |
| `cmd.outbox.needsAttention` | Needs attention | Section header for rejected items | 20 | none |
| `cmd.outbox.waiting` | Waiting to sync | Section header for queued items | 20 | none |
| `cmd.outbox.age` | Saved {age} | Row age; `{age}` is relative ("2h ago") | 24 | `{age}` |
| `cmd.outbox.justNow` | Just now | Age when clock offset is unknown (CMD-038) | 12 | none |
| `cmd.outbox.empty.title` | Everything is synced | Empty state title | 28 | none |
| `cmd.outbox.empty.body` | Changes you make offline show up here until the server has recorded them. | Empty state body | 90 | none |
| `cmd.outbox.recordGone` | This record is no longer available to you. | Shown instead of record data (CMD-039) | 56 | none |
| `cmd.outbox.error.title` | Couldn't load unsynced changes | `ErrorState` title; retry button "Try again" | 40 | none |
| `cmd.badge.a11y` | Unsynced changes, {count, plural, one {# waiting} other {# waiting}} | More-tab accessibility label | 48 | `{count}` plural |
| `cmd.badge.a11yAttention` | Unsynced changes, {count, plural, one {# waiting} other {# waiting}}, {attention} need attention | Label when some are rejected | 72 | `{count}` plural, `{attention}` |
| `cmd.rejected.title` | Rejected change | CMD-S03 title | 20 | none |
| `cmd.rejected.whatYouDid` | What you did | Section label | 20 | none |
| `cmd.rejected.whatYouEntered` | What you entered | Section label | 20 | none |
| `cmd.rejected.action.edit` | Edit and resubmit | Primary action | 20 | none |
| `cmd.rejected.action.discard` | Discard | Danger action | 12 | none |
| `cmd.discard.title` | Discard this change? | `ConfirmDangerous` title | 28 | none |
| `cmd.discard.body` | {commandLabel} for {recordName} will be removed from this device and won't be recorded. | Confirmation body | 100 | `{commandLabel}`, `{recordName}` |
| `cmd.discard.bodyFact` | {commandLabel} for {recordName} will be removed from this device. The physical event it describes won't be recorded. | Used for physical-fact commands (CMD-043) | 130 | `{commandLabel}`, `{recordName}` |
| `cmd.discard.confirm` | Discard change | Confirm button | 16 | none |
| `cmd.held.title` | Held on this device | CMD-S04 header | 24 | none |
| `cmd.held.body` | {count, plural, one {# change from another user is} other {# changes from another user are}} held on this device. Details are hidden. They upload when that user signs in again. | Count only (CMD-046) | 150 | `{count}` plural |
| `cmd.held.ownerOnly` | Only an owner can discard these. | Non-owner note | 36 | none |
| `cmd.held.discard` | Discard held changes | Owner action | 24 | none |
| `cmd.held.discardBody` | {count, plural, one {# held change} other {# held changes}} will be deleted from this device and won't be recorded. | `ConfirmDangerous` body | 100 | `{count}` plural |
| `cmd.reauth.title` | Sign in again | CMD-S06 title | 20 | none |
| `cmd.reauth.body` | Your session expired. {count, plural, one {# saved change} other {# saved changes}} will upload after you sign in as {email}. | Sheet body | 120 | `{count}` plural, `{email}` |
| `cmd.reauth.action` | Sign in | Primary | 12 | none |
| `cmd.reauth.wrongUser` | These changes belong to {email}. Sign in as that user to upload them. | Different account signed in | 80 | `{email}` |
| `cmd.update.title` | Update required | CMD-S07 title | 20 | none |
| `cmd.update.body` | This version of Gearlivo is too old to send your changes. Your {count, plural, one {# saved change is} other {# saved changes are}} safe on this device. | Blocking screen | 150 | `{count}` plural |
| `cmd.update.action` | Update app | Primary | 12 | none |
| `cmd.signout.title` | Sign out with unsynced changes? | CMD-S08 title | 36 | none |
| `cmd.signout.body` | {count, plural, one {# change hasn't} other {# changes haven't}} reached the server. Signing out deletes {count, plural, one {it} other {them}} from this device. | Dialog body | 130 | `{count}` plural |
| `cmd.signout.syncNow` | Sync now | Primary | 12 | none |
| `cmd.signout.discard` | Sign out and discard | Danger | 24 | none |
| `cmd.signout.confirm` | Discard {count, plural, one {# change} other {# changes}} and sign out | Second confirmation button | 44 | `{count}` plural |
| `cmd.indicator.online` | Online | Web top bar | 12 | none |
| `cmd.indicator.syncing` | Syncing… | Web top bar | 12 | none |
| `cmd.indicator.reconnecting` | Reconnecting… | Web top bar | 16 | none |
| `cmd.indicator.offline` | Offline | Web top bar | 12 | none |
| `cmd.indicator.attention` | {count, plural, one {# needs attention} other {# need attention}} | Web top bar | 24 | `{count}` plural |
| `cmd.announce.queued` | {commandLabel} queued on this device | Live region | 60 | `{commandLabel}` |
| `cmd.announce.synced` | {commandLabel} synced | Live region | 40 | `{commandLabel}` |
| `cmd.announce.rejected` | {commandLabel} rejected: {reason} | Live region | 80 | `{commandLabel}`, `{reason}` |
| `cmd.announce.batch` | {count} changes synced | Live region, merged (CMD-036) | 28 | `{count}` |
| `cmd.error.unknown` | Something went wrong. Try again. | Generic fallback | 40 | none |
| `cmd.error.unauthenticated` | Your session expired. Sign in again to continue. | `UNAUTHENTICATED` | 56 | none |
| `cmd.error.forbidden` | You don't have permission to do this. | `FORBIDDEN` | 48 | none |
| `cmd.error.orgMismatch` | This change belongs to a different organization. | `ORG_MISMATCH` | 56 | none |
| `cmd.error.reservationConflict` | Those dates overlap another reservation. | `RESERVATION_CONFLICT`; alternatives shown below | 48 | none |
| `cmd.error.staleState` | This record changed since you last saw it. | `STALE_STATE` | 52 | none |
| `cmd.error.invalidTransition` | This step isn't allowed in the record's current state. | `INVALID_TRANSITION` | 64 | none |
| `cmd.error.commandExpired` | This change was saved too long ago to be accepted. | `COMMAND_EXPIRED` | 60 | none |
| `cmd.error.validationFailed` | Some details need fixing. | `VALIDATION_FAILED`; fields listed below | 32 | none |
| `cmd.error.idempotencyKeyReused` | This change was already sent with different details. | `IDEMPOTENCY_KEY_REUSED` | 60 | none |
| `cmd.error.unsupportedVersion` | Update the app to send this change. | `UNSUPPORTED_VERSION` | 44 | none |
| `cmd.error.rateLimited` | Too many requests. Trying again shortly. | `RATE_LIMITED` | 48 | none |
| `cmd.error.serialMismatch` | This isn't the expected unit. Scan again. | `SERIAL_MISMATCH` | 48 | none |
| `cmd.error.evidenceMissing` | Required photos or checks are missing. | `EVIDENCE_MISSING`; missing items listed below | 48 | none |
| `cmd.error.approvalRequired` | Waiting for approval. | `APPROVAL_REQUIRED` | 28 | none |
| `cmd.error.linkInvalid` | This link isn't valid any more. | `LINK_INVALID`; neutral, no data | 40 | none |
| `cmd.error.uploadIncomplete` | The upload didn't finish. Resume it. | `UPLOAD_INCOMPLETE` | 44 | none |
| `cmd.error.mediaLimitExceeded` | This file is over the allowed size, length or count. | `MEDIA_LIMIT_EXCEEDED`; limits listed below | 60 | none |

### 6.6 Accessibility checklist

Applies to every screen CMD-S01…S09 unless a line says otherwise. Per screen specifics:

- [ ] **CMD-S01:** accessible name is the full label (not the icon); status change announced politely (CMD-036); icon + text, never colour alone.
- [ ] **CMD-S02:** focus order is banner, Needs attention, Waiting, Uploads, Held; rows are single focus targets with a name like "Return scanned in, Dell XPS 15, saved 2 hours ago, rejected"; touch targets ≥ 48dp; list virtualisation keeps item counts exposed ("item 3 of 200").
- [ ] **CMD-S03:** focus lands on the reason heading; "Edit and resubmit" first in focus order, "Discard" last; destructive action is separated by space and uses danger colour plus text.
- [ ] **CMD-S04:** content is a plain note; the owner action is reachable by keyboard/screen reader; non-owner note explains why no action exists.
- [ ] **CMD-S05:** banner is a polite live region; does not steal focus; 4.5:1 contrast from tokens.
- [ ] **CMD-S06:** focus moves into the sheet and returns to the previous element on close; the title is announced.
- [ ] **CMD-S07:** blocking screen has a single focusable action; title announced on mount.
- [ ] **CMD-S08:** focus trapped in the dialog; second step moves focus to the confirm button; Escape/back cancels.
- [ ] **CMD-S09:** the indicator has an accessible name carrying state and counts; the popover is keyboard operable; state is icon + text, not only colour; below `md` the text moves into the accessible name.
- [ ] All screens: reduced motion respected (no animated count tickers); text scales to 200% without clipping; colours from tokens only; offline state announced once on change, not repeatedly.
- [ ] Scanning and signature alternatives: not applicable to this spec.

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| CMD-S01 | inline chip | inline chip | inline chip | compact variant | n/a | compact variant | full chip |
| CMD-S02 | n/a (mobile only) | n/a | n/a | n/a | n/a | single column, age under type | single column, age right |
| CMD-S03 | n/a | n/a | n/a | n/a | n/a | stacked, actions full width | stacked, actions full width |
| CMD-S04 | n/a | n/a | n/a | n/a | n/a | footer note | footer note |
| CMD-S05 | full-width bar | full-width bar | full-width bar | one line + details | n/a | one line + details | two lines |
| CMD-S06 | centred dialog 480px | dialog 480px | dialog 480px | full-width sheet | n/a | bottom sheet | bottom sheet |
| CMD-S07 | centred card | centred card | centred card | full screen | n/a | full screen | full screen |
| CMD-S08 | n/a | n/a | n/a | n/a | n/a | full-width dialog | dialog 90% width |
| CMD-S09 | text + icon | text + icon | text + icon | icon only | n/a | n/a | n/a |

### 6.8 Offline and permission variants

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| CMD-S01 | yes (local status) | none | full | full | full | full |
| CMD-S02 | yes | "Sync now" | full | full | full | full |
| CMD-S03 | yes (local data only) | none (resubmit queues if the command is offline-capable; online-only forms show "Needs connection" on submit) | full | full | full | full |
| CMD-S04 | yes | none | full (can discard) | read-only | read-only | read-only |
| CMD-S05 | yes | none | full | full | full | full |
| CMD-S06 | no | "Sign in" | full | full | full | full |
| CMD-S07 | store link only | none | full | full | full | full |
| CMD-S08 | yes | "Sync now" | full | full | full | full |
| CMD-S09 | yes | none | full | full | full | full |

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| CMT-001 | integration | **Given** any command sent by the SDK **when** it reaches the server **then** all envelope fields are present, and `payload_hash` equals SHA-256 of the canonical payload. | CMD-001 |
| CMT-002 | unit | **Given** the SDK public API **when** a lint/type test searches for local writes to replicated tables **then** none exist outside `command_queue`. | CMD-002 |
| CMT-003 | integration | **Given** two commands whose `client_created_at` order is the reverse of their commit order **when** both apply **then** the effects follow commit order. | CMD-003 |
| CMT-004 | unit | **Given** a new command type missing from the path registry **when** the build runs **then** it fails. | CMD-004 |
| CMT-005 | e2e-mobile | **Given** the device is offline **when** the user opens a rental **then** "Reserve" is disabled with "Needs connection", and "Hand over" is enabled. | CMD-005 |
| CMT-006 | e2e-mobile | **Given** a slow network (2 s) **when** the user taps Reserve **then** "Reserving…" shows until the 2xx arrives, and no "Reserved" state appears before it. | CMD-006 |
| CMT-007 | e2e-mobile | **Given** the device is offline **when** a handover is completed and the app is killed immediately **then** after a restart the command is still in `command_queue` with status `queued`. | CMD-007 |
| CMT-008 | integration | **Given** an instrumented server **when** a command is processed **then** the pipeline steps run in the CMD-008 order, verified by trace spans. | CMD-008 |
| CMT-009 | integration | **Given** a command whose outbox insert fails **when** it is processed **then** no business row, outbox row or `command_log` row from it exists. | CMD-009 |
| CMT-010 | integration | **Given** a committed command **when** the same `command_id` and payload are sent again **then** the stored result returns and row counts are unchanged. | CMD-010 |
| CMT-011 | integration | **Given** a committed command **when** the same `command_id` is sent with a different payload **then** `422 IDEMPOTENCY_KEY_REUSED` returns and nothing executes. | CMD-011 |
| CMT-012 | integration | **Given** two parallel requests with the same `command_id` **when** both are processed **then** exactly one commit occurs, and both responses carry the same result. | CMD-012, §5.2 "Offline handover submitted twice" |
| CMT-013 | integration | **Given** the retention job **when** it runs **then** no `command_log` entry younger than max offline age + 7 days is deleted. | CMD-013 |
| CMT-014 | integration | **Given** an offline-capable command **when** the server commits it but the replica has not yet received the rows **then** the status stays `queued`; it becomes `synced` only after the rows arrive. | CMD-014 |
| CMT-015 | e2e-mobile | **Given** a rejected command **when** the user opens the outbox **then** it is listed with reason, "Edit and resubmit" and "Discard", and it remains after an app restart. | CMD-015 |
| CMT-016 | e2e-mobile | **Given** a queued handover **when** the asset page is viewed **then** custody shows the last confirmed custodian plus "Handover queued", not the new custodian. | CMD-016 |
| CMT-017 | integration | **Given** each error in §5.2 **when** it is triggered **then** the response is problem+json with the registry `code`. | CMD-017 |
| CMT-018 | integration | **Given** 3 queued commands and a server returning 503 twice **when** connectivity returns **then** commands upload in creation order with increasing backoff, and a 422 response is not retried. | CMD-018, CMD-025 |
| CMT-019 | e2e-mobile | **Given** queued commands and an expired session **when** the user signs in again **then** the queue uploads under the same user and nothing is lost. | CMD-019 |
| CMT-020 | integration | **Given** user A's queued commands **when** user B signs in on the device **then** A's commands are not uploaded and stay held; they upload after A signs in again, or are removed only by an owner's explicit discard. | CMD-020 |
| CMT-021 | integration | **Given** a queued command **when** the actor's role loses the permission before upload **then** the server returns `FORBIDDEN`, and an audit entry records the denied attempt. | CMD-021, CMD-026 |
| CMT-022 | integration | **Given** an offline `return.scanIn` **when** the rental was cancelled in the meantime **then** the command is rejected with `INVALID_TRANSITION`, and a custody discrepancy linked to the asset exists. | CMD-022 |
| CMT-023 | integration | **Given** a queued command older than the max offline age **when** it uploads **then** `COMMAND_EXPIRED` is returned, plus a discrepancy if it records a physical fact. | CMD-023 |
| CMT-024 | e2e-mobile | **Given** a command at `schema_version` current−2 **when** it is sent **then** `426 UNSUPPORTED_VERSION` is returned and the app shows the update prompt. Current−1 is accepted. | CMD-024 |
| CMT-025 | integration | **Given** an actor over the rate limit, across 2 API instances **when** they send another command **then** `429` with `Retry-After` is returned. | CMD-025 |
| CMT-026 | integration | **Given** any processed command **when** the logs are inspected **then** a structured line has all CMD-026 fields, and denied commands appear in the audit log. | CMD-026 |
| CMT-027 | integration | **Given** users in each role of org A and data in org B **when** each device completes its initial sync **then** each local DB holds only the §3 scope for its role, and zero org-B rows. | CMD-027 |
| CMT-028 | integration | **Given** a technician with a synced device **when** an owner removes their membership **then** within the token lifetime, sync stops and local rows outside the new scope are gone. | CMD-028 |
| CMT-029 | e2e-mobile | **Given** 2 unsynced commands **when** the user signs out **then** a blocking warning appears; after confirmation, the local DB and queue are deleted. | CMD-029 |
| CMT-030 | integration | **Given** the mobile app's database file **when** it is read without the key **then** its contents are unreadable. | CMD-030 |
| CMT-031 | integration | **Given** a session active in org A **when** a command declares `org_id` = B **then** `ORG_MISMATCH` is returned and nothing executes. | CMD-031 |
| CMT-032 | integration | **Given** a handler bug that omits the `org_id` filter **when** it queries **then** RLS still returns only the session org's rows (tenancy suite, table by table). | CMD-032 |
| CMT-033 | unit | **Given** the monorepo **when** lint runs **then** no file under screens/selectors imports the sync engine package directly. | CMD-033 |
| CMT-034 | a11y | **Given** each of the four statuses **when** `StatusChip` renders on web and mobile **then** an icon and the `cmd.status.*` text are present, the accessible name equals the label, and the chip stays distinguishable in a greyscale screenshot. | CMD-034 |
| CMT-035 | e2e-mobile | **Given** a rental last refreshed 11 minutes ago (threshold 10) **when** the device is offline and the rental opens **then** `StaleLabel` "Last updated 11 minutes ago" shows; at 9 minutes it does not; online it never shows. | CMD-035 |
| CMT-036 | a11y | **Given** a screen reader and a queued command **when** it becomes `synced` **then** one polite announcement "…synced" is made; **when** three commands sync within 1 s **then** one merged "3 changes synced" announcement is made and focus does not move. | CMD-036 |
| CMT-037 | e2e-mobile | **Given** 1 rejected and 4 queued commands across 3 records **when** the outbox opens **then** rejected is under "Needs attention", queued under "Waiting to sync", groups ordered by oldest item, and items inside a group in creation order. | CMD-037 |
| CMT-038 | unit | **Given** a device clock 2 hours ahead and 2 hours behind the server `Date` header **when** ages render **then** they match server time, none is negative or in the future, and with unknown offset a future item shows "Just now". | CMD-038 |
| CMT-039 | e2e-mobile | **Given** a rejected item whose rental the user can no longer read **when** its detail opens **then** only type, age and reason show, no record data is rendered, and "Discard" is the only action. | CMD-039 |
| CMT-040 | e2e-mobile | **Given** 250 queued items on the reference Android device **when** the outbox opens and scrolls **then** first render ≤ 500 ms, scroll holds 60 fps, and one item changing status re-renders only its row. | CMD-040 |
| CMT-041 | e2e-mobile | **Given** 2 queued and 1 rejected command and no network **when** the app is force-killed and cold-started **then** the outbox, statuses and the More-tab badge (3) show before any network call completes. | CMD-041, CMD-014 |
| CMT-042 | e2e-mobile | **Given** a rejected `handover.complete` **when** the user taps "Edit and resubmit" **then** the handover form opens prefilled with the rejected payload; submitting queues a command with a new `command_id`, and only then is the rejected item removed; killing the app mid-submit leaves the rejected item intact. | CMD-042 |
| CMT-043 | e2e-mobile | **Given** a rejected physical-fact command **when** the user taps "Discard" **then** `ConfirmDangerous` names the command and record and states the fact won't be recorded; cancelling keeps the item; confirming removes it. | CMD-043 |
| CMT-044 | e2e-web | **Given** the web admin **when** the network is cut, restored, a command is in flight and one is rejected **then** the top-bar indicator shows `offline`, `reconnecting`, `syncing` and `needs attention` in turn, each with icon and text, and its accessible name includes the counts. | CMD-044 |
| CMT-045 | a11y | **Given** 3 queued and 1 rejected command **when** the More tab renders **then** the badge shows 4, its accessibility label reads "Unsynced changes, 4 waiting, 1 need attention", 120 items show "99+", and 0 hides it. | CMD-045 |
| CMT-046 | e2e-mobile | **Given** user A's commands held on a device **when** user B (non-owner) and then an owner open the outbox **then** B sees the count and explanation only, the owner additionally sees "Discard held changes" behind `ConfirmDangerous`, and no type, record or payload of A is present in the UI tree. | CMD-046, CMD-020 |
| CMT-047 | e2e-mobile | **Given** the device goes offline **when** any screen is open **then** `OfflineBanner` shows without blocking input; **when** connectivity returns with 3 queued commands **then** "Back online. Syncing 3 changes…" shows and dismisses once the queue is empty. | CMD-047 |
| CMT-048 | e2e-mobile | **Given** queued commands and an expired session **when** the server returns 401 **then** the re-auth sheet opens over the current screen with the user's email and the count; signing in as another account keeps the sheet open and shows the held rule; signing in as the same user uploads the queue. | CMD-048, CMD-019 |
| CMT-049 | e2e-mobile | **Given** a command at an unsupported `schema_version` **when** the server returns 426 **then** the blocking update screen shows with the saved-changes count and "Update app", offers no discard, and the queue is intact after relaunch. | CMD-049, CMD-024 |
| CMT-050 | e2e-mobile | **Given** 2 unsynced commands **when** the user signs out offline **then** "Sync now" is disabled with "Needs connection"; "Sign out and discard" opens a second confirmation repeating "2 changes"; confirming deletes the local DB and queue. | CMD-050, CMD-029 |

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| CMD-OQ-01 | PowerSync token lifetime (bounds how long a revoked user keeps syncing) | 5 minutes | |
| CMD-OQ-02 | Maximum offline age of a queued command | 72 hours | |
| CMD-OQ-03 | UUID flavour for `command_id` | UUIDv7 (time-ordered, index-friendly) | |
| CMD-OQ-04 | Can operations (not only owner) discard another user's held commands on a shared device? | Owner only | |
| CMD-OQ-05 | Review question (founder): why reject a reused `command_id` with a different payload, rather than execute or replay it? (ADR-0004) | — | |
| CMD-OQ-06 | Stale-data threshold: how old must a record's last refresh be before `StaleLabel` shows while offline? | 10 minutes | |
| CMD-OQ-07 | How long does a `synced` item stay visible in the outbox before it leaves? | 3 seconds (inline confirmation only, no history) | |
| CMD-OQ-08 | Should `queued` items be discardable by their own author before upload? | No in P0 (an upload may already be in flight; rejected items are the only user-discardable ones) | |

## 9. Traceability

All 50 requirements (CMD-001…050) map to at least one test (CMT-001…050). Every test proves at least one requirement. No requirement is *verified by review* only. Every screen ID (CMD-S01…S09) appears in §6.3, §6.4, §6.6, §6.7 and §6.8. Screen-to-requirement mapping is in §6.1.
