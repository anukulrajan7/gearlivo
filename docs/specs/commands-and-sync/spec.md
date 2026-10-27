# Commands & sync — spec

- **Status:** Draft
- **Date:** 2026-10-27
- **PRD drivers:** §3.4 (queued/synced/rejected visible), §5.1 #7 (retries never double-commit), §5.2 "Offline handover submitted twice", §9.2 connectivity + tenant isolation + identity, §9.4 offline behaviour + auditability
- **Research:** not needed (platform spec, no new user feature). Non-overlap verdict: **CLEAR**. No messaging, tasks or tickets.
- **ADRs:** [0004 sync + write paths](../../architecture/adr/0004-sync-powersync-and-write-paths.md), [0005 API](../../architecture/adr/0005-api-hono-rpc-openapi.md), [0006 identity/tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md), [0008 Valkey](../../architecture/adr/0008-realtime-and-valkey.md), [0012 swappable sync](../../architecture/adr/0012-data-platform-evolution.md)
- **Platforms:** Mobile (RN), Web admin. External link pages use the link API, not this spec's sync.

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
| Offline queue: ordering, retry, expiry, auth changes | |
| Read authorization via sync rules; local data lifecycle | |
| `SyncAdapter` boundary | |

## 3. Roles and permissions

This spec defines **mechanisms**. Each command's permission is declared in the feature spec that owns it. Read scope per role, enforced by sync rules:

| Role | Rows synced to the device | Not synced |
|---|---|---|
| `owner` | All rows of the org | Other orgs |
| `operations` | Assets, rentals, customers and recipients, actions, vendors, evidence metadata, **rental-level** amounts (rate, deposit expected/held, balance) | Full ledger entries, role administration |
| `warehouse` | Assets, rentals and lines (dates, recipient name and delivery address), DELIVER/COLLECT/RETURN/INSPECT actions, their evidence metadata | All money, vendor commercials, other customers' contact details beyond the delivery address |
| `technician` | Assets and evidence linked to REPAIR/INSPECT actions **assigned to them** | Customers' contact details, all money, other technicians' actions |

Custom roles (CFG-02) map to the same sync streams through their permission set.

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
| CMD-013 | The system shall retain each `command_log` entry for at least the maximum offline command age (OQ-02) plus 7 days. | ubiquitous | §5.1 #7 |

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
| CMD-023 | If a queued command is older than the maximum offline age (OQ-02) when it reaches the server, then the server shall reject it with `COMMAND_EXPIRED`, and CMD-022 applies when it records a physical fact. | unwanted | §9.2 |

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
| CMD-028 | When a user's membership is revoked or their role changes, the system shall stop syncing out-of-scope rows within the sync token lifetime (OQ-01), and the SDK shall remove the out-of-scope rows from the local database. | event | §9.2 |
| CMD-029 | When a user signs out, the SDK shall delete the local database and command queue. If unsynced commands exist, the SDK shall first warn the user and require explicit confirmation. | event | §9.4 |
| CMD-030 | Where the client is the mobile app, the SDK shall store the local database encrypted at rest. | optional | §9.4 |

### 4.8 Tenant isolation and boundaries

| ID | Requirement | Type | PRD |
|---|---|---|---|
| CMD-031 | If a command's `org_id` differs from the session's active organization, then the server shall reject it with `ORG_MISMATCH` without executing it. | unwanted | §9.2 |
| CMD-032 | The server shall execute every command transaction as the database role `app_user` with `app.org_id` set, so that forced row-level security limits every read and write to that organization. | ubiquitous | §9.2 |
| CMD-033 | The SDK shall reach the sync engine only through the `SyncAdapter` interface (`connect`, `watch`, `enqueueCommand`, `status`, `disconnect`). Screens and selectors shall not import the sync engine directly. | ubiquitous | ADR-0012 |

## 5. Commands

### 5.1 Path registry (initial)

| Path | Command types | Why |
|---|---|---|
| **online-only** | `rental.createDraft`, `rental.reserve`, `rental.amendDates`, `rental.cancel`, `deposit.record`, `deposit.release`, `deposit.adjust.propose`, `deposit.adjust.approve`, `payment.record`, `action.propose`, `action.approve`, `action.assign`, `action.cancel`, `inspection.markReady`, `member.invite`, `member.changeRole`, `link.issue`, `link.revoke`, `evidence.createUpload`, `evidence.completeUpload`, `ai.finding.review` | Allocation of inventory or money, authorization, or a step that needs the network anyway |
| **link API** (not sync) | `handover.acknowledge`, `vendor.evidence.createUpload`, `vendor.evidence.completeUpload` | Called by external parties with a capability token; always online |
| **offline-capable** | `handover.scanOut`, `handover.recordCondition`, `handover.complete`, `return.scanIn`, `return.recordAccessories`, `inspection.record`, `action.start`, `action.addObservation`, `evidence.capture` | A physical fact recorded where it happened (PRD §3.4 "capture proof at the physical moment") |

Feature specs own each command's payload, permission and rules. A new command type must be added to this registry first (CMD-004).

### 5.2 Error code registry

| HTTP | `code` | Meaning | SDK behaviour |
|---|---|---|---|
| 401 | `UNAUTHENTICATED` | Session missing or expired | Re-auth, keep the queue (CMD-019) |
| 403 | `FORBIDDEN` | `can()` denied | `rejected`; audit logged (CMD-021) |
| 403 | `ORG_MISMATCH` | Envelope org ≠ session org | `rejected` |
| 409 | `RESERVATION_CONFLICT` | Overlapping reservation (ADR-0001) | `rejected` + alternatives |
| 409 | `STALE_STATE` | The record changed since the client last saw it | `rejected`; discrepancy if it records a fact (CMD-022) |
| 409 | `INVALID_TRANSITION` | The state machine forbids it | `rejected`; discrepancy if it records a fact |
| 410 | `COMMAND_EXPIRED` | Older than the max offline age | `rejected` (CMD-023) |
| 422 | `VALIDATION_FAILED` | Schema or field rule failed | `rejected` with field errors |
| 422 | `IDEMPOTENCY_KEY_REUSED` | Same id, different payload | `rejected` (CMD-011) |
| 426 | `UNSUPPORTED_VERSION` | Old schema version | Prompt for an update (CMD-024) |
| 429 | `RATE_LIMITED` | Too many requests | Back off (CMD-018, CMD-025) |
| 409 | `SERIAL_MISMATCH` | Scanned serial is not the expected unit | `rejected` + "Re-scan" ([golden path](../rental-golden-path/spec.md)) |
| 422 | `EVIDENCE_MISSING` | Mandated checklist or evidence absent | `rejected`, listing what's missing |
| 403 | `APPROVAL_REQUIRED` | Needs approval by another authorized user | `rejected` with "Waiting for approval" |
| 404 | `LINK_INVALID` | Link expired, revoked, used or wrong scope | Neutral page, no data |
| 422 | `UPLOAD_INCOMPLETE` | Parts missing, or hash mismatch at completion | Resume the upload ([evidence](../evidence-video-ai/spec.md)) |
| 413 | `MEDIA_LIMIT_EXCEEDED` | Declared size, duration or count over the limit | `rejected` with the limits |

Feature specs register new codes in this table before using them.

## 6. Screens and states

- **Status chip** (shared SDK component, web + mobile). The text is always shown, never colour alone (WCAG 2.1 AA):

  | Status | Label |
  |---|---|
  | `pending` | "Reserving…" / "Saving…" |
  | `queued` | "Queued: saved on this device" |
  | `synced` | "Synced" |
  | `rejected` | "Rejected: \<reason\>" |

- **Outbox screen** (More → "Unsynced changes"): lists queued and rejected commands with age, type and record. Each rejected item has "Edit and resubmit" or "Discard". This is not a feed and has no comments.
- **Offline banner:** "Offline: you can scan, hand over and inspect. Reservations, approvals and payments need connection."
- **Disabled online-only actions** show "Needs connection" (CMD-005).
- **Sign-out with unsynced changes:** a blocking dialog showing the count, the options "Sync now" or "Sign out and discard", and a confirmation step.

## 7. Acceptance tests

| ID | Given / When / Then | Proves |
|---|---|---|
| CMT-001 | **Given** any command sent by the SDK **when** it reaches the server **then** all envelope fields are present, and `payload_hash` equals SHA-256 of the canonical payload. | CMD-001 |
| CMT-002 | **Given** the SDK public API **when** a lint/type test searches for local writes to replicated tables **then** none exist outside `command_queue`. | CMD-002 |
| CMT-003 | **Given** two commands whose `client_created_at` order is the reverse of their commit order **when** both apply **then** the effects follow commit order. | CMD-003 |
| CMT-004 | **Given** a new command type missing from the path registry **when** the build runs **then** it fails. | CMD-004 |
| CMT-005 | **Given** the device is offline **when** the user opens a rental **then** "Reserve" is disabled with "Needs connection", and "Hand over" is enabled. | CMD-005 |
| CMT-006 | **Given** a slow network (2 s) **when** the user taps Reserve **then** "Reserving…" shows until the 2xx arrives, and no "Reserved" state appears before it. | CMD-006 |
| CMT-007 | **Given** the device is offline **when** a handover is completed and the app is killed immediately **then** after a restart the command is still in `command_queue` with status `queued`. | CMD-007 |
| CMT-008 | **Given** an instrumented server **when** a command is processed **then** the pipeline steps run in the CMD-008 order, verified by trace spans. | CMD-008 |
| CMT-009 | **Given** a command whose outbox insert fails **when** it is processed **then** no business row, outbox row or `command_log` row from it exists. | CMD-009 |
| CMT-010 | **Given** a committed command **when** the same `command_id` and payload are sent again **then** the stored result returns and row counts are unchanged. | CMD-010 |
| CMT-011 | **Given** a committed command **when** the same `command_id` is sent with a different payload **then** `422 IDEMPOTENCY_KEY_REUSED` returns and nothing executes. | CMD-011 |
| CMT-012 | **Given** two parallel requests with the same `command_id` **when** both are processed **then** exactly one commit occurs, and both responses carry the same result. | CMD-012, §5.2 "Offline handover submitted twice" |
| CMT-013 | **Given** the retention job **when** it runs **then** no `command_log` entry younger than max offline age + 7 days is deleted. | CMD-013 |
| CMT-014 | **Given** an offline-capable command **when** the server commits it but the replica has not yet received the rows **then** the status stays `queued`; it becomes `synced` only after the rows arrive. | CMD-014 |
| CMT-015 | **Given** a rejected command **when** the user opens the outbox **then** it is listed with reason, "Edit and resubmit" and "Discard", and it remains after an app restart. | CMD-015 |
| CMT-016 | **Given** a queued handover **when** the asset page is viewed **then** custody shows the last confirmed custodian plus "Handover queued", not the new custodian. | CMD-016 |
| CMT-017 | **Given** each error in §5.2 **when** it is triggered **then** the response is problem+json with the registry `code`. | CMD-017 |
| CMT-018 | **Given** 3 queued commands and a server returning 503 twice **when** connectivity returns **then** commands upload in creation order with increasing backoff, and a 422 response is not retried. | CMD-018, CMD-025 |
| CMT-019 | **Given** queued commands and an expired session **when** the user signs in again **then** the queue uploads under the same user and nothing is lost. | CMD-019 |
| CMT-020 | **Given** user A's queued commands **when** user B signs in on the device **then** A's commands are not uploaded and stay held; they upload after A signs in again, or are removed only by an owner's explicit discard. | CMD-020 |
| CMT-021 | **Given** a queued command **when** the actor's role loses the permission before upload **then** the server returns `FORBIDDEN`, and an audit entry records the denied attempt. | CMD-021, CMD-026 |
| CMT-022 | **Given** an offline `return.scanIn` **when** the rental was cancelled in the meantime **then** the command is rejected with `INVALID_TRANSITION`, and a custody discrepancy linked to the asset exists. | CMD-022 |
| CMT-023 | **Given** a queued command older than the max offline age **when** it uploads **then** `COMMAND_EXPIRED` is returned, plus a discrepancy if it records a physical fact. | CMD-023 |
| CMT-024 | **Given** a command at `schema_version` current−2 **when** it is sent **then** `426 UNSUPPORTED_VERSION` is returned and the app shows the update prompt. Current−1 is accepted. | CMD-024 |
| CMT-025 | **Given** an actor over the rate limit, across 2 API instances **when** they send another command **then** `429` with `Retry-After` is returned. | CMD-025 |
| CMT-026 | **Given** any processed command **when** the logs are inspected **then** a structured line has all CMD-026 fields, and denied commands appear in the audit log. | CMD-026 |
| CMT-027 | **Given** users in each role of org A and data in org B **when** each device completes its initial sync **then** each local DB holds only the §3 scope for its role, and zero org-B rows. | CMD-027 |
| CMT-028 | **Given** a technician with a synced device **when** an owner removes their membership **then** within the token lifetime, sync stops and local rows outside the new scope are gone. | CMD-028 |
| CMT-029 | **Given** 2 unsynced commands **when** the user signs out **then** a blocking warning appears; after confirmation, the local DB and queue are deleted. | CMD-029 |
| CMT-030 | **Given** the mobile app's database file **when** it is read without the key **then** its contents are unreadable. | CMD-030 |
| CMT-031 | **Given** a session active in org A **when** a command declares `org_id` = B **then** `ORG_MISMATCH` is returned and nothing executes. | CMD-031 |
| CMT-032 | **Given** a handler bug that omits the `org_id` filter **when** it queries **then** RLS still returns only the session org's rows (tenancy suite, table by table). | CMD-032 |
| CMT-033 | **Given** the monorepo **when** lint runs **then** no file under screens/selectors imports the sync engine package directly. | CMD-033 |

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| OQ-01 | PowerSync token lifetime (bounds how long a revoked user keeps syncing) | 5 minutes | |
| OQ-02 | Maximum offline age of a queued command | 72 hours | |
| OQ-03 | UUID flavour for `command_id` | UUIDv7 (time-ordered, index-friendly) | |
| OQ-04 | Can operations (not only owner) discard another user's held commands on a shared device? | Owner only | |
| OQ-05 | Review question (founder): why reject a reused `command_id` with a different payload, rather than execute or replay it? (ADR-0004) | — | |

## 9. Traceability

All 33 requirements (CMD-001…033) map to at least one test (CMT-001…033). Every test proves at least one requirement. No requirement is *verified by review* only.
