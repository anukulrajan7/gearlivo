# Commands & sync — spec

- **Kind:** Full (mechanism spec)
- **Status:** Approved (founder, 2026-10-30). Its ADRs are Accepted (0004, 0005, 0006, 0008; 0012 is Deferred and changes nothing); its §8 proposed defaults are accepted.
- **Date:** 2026-10-27
- **Amended:** Wave 7 integration 2026-10-29: payload-free `command_log` stub for 12 months (LGL-025, conflict C5): CMD-013 amended. §5.1 and §5.2 are not edited here.
- **Amended (design):** Amended after approval 2026-10-30 (design changes, founder-accepted); status stays Approved. Applied rows of [spec-change-list](../../design/spec-change-list.md) §9: CMD-C1 (copy only), CMD-C2 (accepted amendment: navigation action and the discrepancy reference) and CMD-C3 (entry points and copy), with DSC-22 and DS-C9 (same wording, applied once) and the founder rulings of 2026-10-30 ("Not accepted" replaces "Rejected" in user-facing copy). New requirements CMD-052…054 carry the tag `v1`; new tests are CMT-052…054. The four statuses of CMD-014, their order, the queue rules (CMD-018), idempotency, `synced` only after commit and replica rows, never dropping silently (CMD-015), and the discrepancy rule (CMD-022) are unchanged. No new command or error code.
- **Amended (integration):** Amended after approval 2026-12-01 (founder-accepted, queue #115). Registry notes, three reads, four deleted rows, the `UPLOAD_INCOMPLETE` detail values and settled Resolutions. Status stays Approved.
- **Amended (integration):** Amended after approval 2026-12-01 (founder-accepted, queue #51). The §5.1 row `return.request` names its owner, rental-golden-path (GP-084), a v1.x link command that creates a COLLECT/RETURN proposal; the matching Resolutions line follows. No new key, error code or behaviour for v1; status stays Approved.
- **Amended (spike):** Amended after approval 2026-12-03 (founder-accepted, walking-skeleton spike; see [RESULT](../../../spikes/walking-skeleton/RESULT.md) problems 3, 6, 7, 8). CMD-008 (a rule rejection is stored in a second transaction), CMD-018 (401 refreshes the token once and is never a rejection), CMD-029 and CMD-050 (the whole local database and the secure-storage session are deleted), CMD-033 (ADR-0012 shown as background only). New requirements CMD-055 (session credential in OS secure storage) and CMD-056 (server session ends at sign-out); new tests CMT-055 and CMT-056; CMT-008, CMT-018, CMT-029 and CMT-050 extended. No new command or error code. Status stays Approved.
- **PRD IDs owned:** none (mechanism spec)
- **PRD IDs contributed:** §3.4 (queued/synced/rejected visible), §5.1 #7 (retries never double-commit), §9.2 (connectivity, tenant isolation, identity), §9.4 (offline behaviour, auditability)
- **§5.2 scenarios tested:** #2 (owner: "Offline handover submitted twice")
- **Research:** [`docs/research/commands-and-sync.md`](../../research/commands-and-sync.md), non-overlap verdict **CLEAR**
- **ADRs:** [0004 sync + write paths](../../architecture/adr/0004-sync-powersync-and-write-paths.md), [0005 API](../../architecture/adr/0005-api-hono-rpc-openapi.md), [0006 identity/tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md), [0008 Valkey](../../architecture/adr/0008-realtime-and-valkey.md), [0012 swappable sync](../../architecture/adr/0012-data-platform-evolution.md) (background reference only, not a dependency; Deferred)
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

**Additional streams (Wave 5, from search-and-history):**
- **Per-role history projection:** history events for records already inside the role's scope, with PII masked per role (SRH).
- **`actor_directory`:** display names of actors, including former members.
- **`history_meta`:** per-record history window and cursor.

These follow the same rule: no row reaches a device outside the role's scope.

UI-level rules (all roles): every signed-in user sees their own outbox. Only `owner` may discard commands held for another user (CMD-020, CMD-046). Hidden buttons are not permission checks; the server re-checks every command (CMD-021).

## 4. Requirements (EARS)

### 4.1 Envelope and ordering

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CMD-001 | The system shall accept every write as a typed command with the envelope `{command_id, org_id, actor_id, device_id, type, schema_version, payload, payload_hash, client_created_at}`, where `command_id` is a client-generated UUID and `payload_hash` is the SHA-256 of the canonical JSON payload. | ubiquitous | §5.1 #7 | v1 |
| CMD-002 | The SDK shall expose no API that writes replicated business tables locally; the only local write target is the `command_queue` table. | ubiquitous | §9.2 | v1 |
| CMD-003 | The server shall order commands by commit order, and shall record `client_created_at` without using it for ordering or conflict decisions. | ubiquitous | §5.1 #8 | v1 |

### 4.2 Paths

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CMD-004 | The system shall classify every command type as `online-only` or `offline-capable` (or, for the non-staff entries, one of the other path kinds defined in §5.1 and CMD-051) in a registry in `packages/contracts`, and the build shall fail for any unclassified command type. | ubiquitous | §9.2 | v1 |
| CMD-005 | While the device is offline, the SDK shall disable `online-only` commands and show the reason "Needs connection". | state | §3.4 | v1 |
| CMD-006 | When an `online-only` command is submitted, the UI shall show a pending label (for example "Reserving…") until the server responds, and shall not render success before a 2xx response. | event | §9.4 | v1 |
| CMD-007 | When an `offline-capable` command is submitted, the SDK shall durably persist it in `command_queue` before reporting the status `Queued`. | event | §9.4 | v1 |

### 4.3 Server pipeline

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CMD-008 | When a command is received, the server shall process it in this order: authenticate → check `org_id` → idempotency lookup → `can()` → schema validation → one transaction (`SET LOCAL app.org_id/app.user_id` → domain rules → writes → outbox rows → `command_log` row) → response. If a rule inside the transaction rejects the command, the server shall roll that transaction back and then write the rejection to `command_log` in a second transaction, so that a replay of the same `command_id` returns the same rejection (CMD-010) (amended 2026-12-03, founder, walking-skeleton spike). | event | §9.2 | v1 |
| CMD-009 | If any step inside the transaction fails, then the server shall roll back, so that no partial effect of the command is visible. | unwanted | §5.1 | v1 |
| CMD-010 | When a `command_id` already exists in `command_log` with the same `payload_hash`, the server shall return the stored result without executing the command again. | event | §5.1 #7 | v1 |
| CMD-011 | If a `command_id` already exists in `command_log` with a different `payload_hash`, then the server shall respond `422 IDEMPOTENCY_KEY_REUSED` and shall not execute the command. | unwanted | §5.1 #7 | v1 |
| CMD-012 | When two requests carrying the same `command_id` are processed concurrently, the system shall commit at most one of them; the other shall receive the stored result. | event | §5.2 | v1 |
| CMD-013 | The system shall retain each `command_log` entry, with its payload, for at least the maximum offline command age (CMD-OQ-02) plus 7 days. After that the retention job (LGL-021) shall delete the payload and keep a payload-free stub (command type, ids, actor, time, status) for 12 months, then delete the stub (LGL-025; LGL Appendix A rows R14 and R15, conflict C5). Idempotency (CMD-010) needs only the stub. (amended 2026-10-29, Wave 7) | ubiquitous | §5.1 #7, §9.4 | v1 |

### 4.4 Status contract

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CMD-014 | The SDK shall expose exactly one status per command: `pending` (online wait), `queued`, `synced` or `rejected` (with code and message). `synced` is set only after the server has committed **and** the resulting rows are present in the local replica. | ubiquitous | §3.4, §9.4 | v1 |
| CMD-015 | If a command is rejected, then the SDK shall keep it visible with its reason and the allowed next steps ("Edit and resubmit" or "Discard", whose label is "Remove from phone"), and shall never drop it silently. (amended 2026-10-30, design; founder-accepted) | unwanted | §3.4 | v1 |
| CMD-016 | While a command is `queued`, the UI shall show the affected record's last **server-confirmed** state plus a queued marker (for example "Handover queued"), and shall not show the intended result as current state. | state | §9.4 | v1 |
| CMD-017 | The system shall return errors as RFC 9457 `application/problem+json` with a stable `code` from the registry in §5.2. | ubiquitous | §9.2 | v1 |

### 4.5 Offline queue

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CMD-018 | When connectivity returns, the SDK shall upload queued commands in per-device creation order. It shall retry transient failures (network errors, 5xx, 429) with exponential backoff and jitter, honour `Retry-After`, and shall not auto-retry other 4xx responses. When an upload returns 401, the SDK shall refresh the token once and retry once; a 401 shall never be counted as a command rejection. If the refresh fails, the SDK shall ask the user to sign in again and keep the queued commands queued (CMD-019) (amended 2026-12-03, founder, walking-skeleton spike). | event | §9.2 | v1 |
| CMD-019 | If the session has expired while commands are queued, then the SDK shall keep the queue, ask the same user to sign in again, and upload after re-authentication. | unwanted | §9.2 | v1 |
| CMD-020 | If a different user signs in on a device that holds another user's queued commands, then the SDK shall not upload those commands under the new user. It shall keep them held until the original user signs in again, or until an owner discards them on that device. | unwanted | §9.2 | v1 |
| CMD-021 | If the actor's permission was revoked before a queued command is processed, then the server shall reject it with `FORBIDDEN` and write the denied attempt to the audit log. | unwanted | §9.2 | v1 |
| CMD-022 | If an `offline-capable` command that records a physical fact (scan, handover, inspection) is rejected with `STALE_STATE` or `INVALID_TRANSITION`, then the server shall also create a typed **custody discrepancy** linked to the asset for operations review, so the physical fact is not lost. | unwanted | §5.1 #3, HND-04 | v1 |
| CMD-023 | If a queued command is older than the maximum offline age (CMD-OQ-02) when it reaches the server, then the server shall reject it with `COMMAND_EXPIRED`, and CMD-022 applies when it records a physical fact. | unwanted | §9.2 | v1 |

### 4.6 Versioning, rate limits, observability

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CMD-024 | The server shall accept the current and the previous `schema_version` of each command type. It shall reject older versions with `UNSUPPORTED_VERSION`, and the SDK shall then prompt for an app update. | ubiquitous | §9.2 | v1 |
| CMD-025 | If an actor exceeds a command rate limit, then the server shall respond `429 RATE_LIMITED` with `Retry-After`. | unwanted | §9.4 | v1 |
| CMD-026 | The server shall log every command with `request_id`, `org_id`, `command_id`, `type`, outcome and latency, and shall write every denied command to the append-only audit log. | ubiquitous | §9.4, FND-06 | v1 |

### 4.7 Read authorization and local data

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CMD-027 | The system shall sync to a device only rows of the actor's organization that the actor's role scope (§3) permits. | ubiquitous | §9.2 | v1 |
| CMD-028 | When a user's membership is revoked or their role changes, the system shall stop syncing out-of-scope rows within the sync token lifetime (CMD-OQ-01), and the SDK shall remove the out-of-scope rows from the local database. | event | §9.2 | v1 |
| CMD-029 | When a user signs out, the SDK shall delete the whole local database and command queue: on mobile the SQLite database file with its `-wal` and `-shm` files, on web the OPFS files; and it shall delete the session credential from secure storage (CMD-055). If unsynced commands exist, the SDK shall first warn the user, show the count and require a second explicit confirmation (CMD-050) before deleting anything (amended 2026-12-03, founder, walking-skeleton spike). | event | §9.4 | v1 |
| CMD-030 | Where the client is the mobile app, the SDK shall store the local database encrypted at rest. | optional | §9.4 | v1 |

### 4.8 Tenant isolation and boundaries

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CMD-031 | If a command's `org_id` differs from the session's active organization, then the server shall reject it with `ORG_MISMATCH` without executing it. | unwanted | §9.2 | v1 |
| CMD-032 | The server shall execute every command transaction as the database role `app_user` with `app.org_id` set, so that forced row-level security limits every read and write to that organization. | ubiquitous | §9.2 | v1 |
| CMD-033 | The SDK shall reach the sync engine only through the `SyncAdapter` interface (`connect`, `watch`, `enqueueCommand`, `status`, `disconnect`). Screens and selectors shall not import the sync engine directly. | ubiquitous | ADR-0012 (background only, Deferred; not a dependency; amended 2026-12-03, founder, walking-skeleton spike) | v1 |

### 4.9 UI behaviour (sync and outbox)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| CMD-034 | The `StatusChip` shall render each command status (`pending`, `queued`, `synced`, `rejected`) with an icon **and** the label from the copy table (`cmd.status.*`), and shall never rely on colour alone. | ubiquitous | §3.4 | v1 |
| CMD-035 | While a displayed record has not been refreshed from the server for longer than the stale threshold (CMD-OQ-06, default 10 minutes) and the device is offline, the UI shall show a `StaleLabel` "Last updated \<relative time\>" on that record. | state | §9.4 | v1 |
| CMD-036 | When a command's status changes while the user is on a screen showing it, the UI shall announce the change once in a polite live region (web `aria-live="polite"`, mobile accessibility announcement), and shall merge changes arriving within 1 second into one announcement. | event | §3.4 | v1 |
| CMD-037 | The outbox shall list rejected items first under the section `cmd.outbox.needsAttention` ("Not accepted"), then queued items under "Waiting to sync", with section headers in sentence case. (amended 2026-10-30, design; founder-accepted) Within each section items shall be grouped by target record, groups ordered by their oldest item, and items inside a group in creation order. | ubiquitous | §3.4 | v1 |
| CMD-038 | The outbox shall show each item's age as a relative time computed from `client_created_at` corrected by the measured offset between device clock and server `Date` header. It shall never show a negative or future age; when the offset is unknown and the device time is behind the item time, it shall show "Just now". | ubiquitous | §9.4 | v1 |
| CMD-039 | If a rejected item's target record no longer exists locally or is outside the user's sync scope, then the outbox shall show the item's type, age and reason only, shall show "Discard" as the sole action, and shall not reveal any data of the record. | unwanted | §9.2 | v1 |
| CMD-040 | While the outbox holds 200 or more items, the list shall be virtualised; first render shall complete within 500 ms and scrolling shall hold 60 fps on the reference mid-range Android device, and a single status change shall re-render only the affected row. | state | §9.4 | v1 |
| CMD-041 | When the app starts (cold start, including after a kill while offline), the SDK shall render each command's status and the unsynced count from the local `command_queue` before any network call completes. | event | §9.4 | v1 |
| CMD-042 | When the user chooses "Edit and resubmit" on a rejected item, the app shall open the source form for that command type prefilled with the rejected payload. Submitting shall create a new command (new `command_id`); the rejected item shall be removed only after the new command is durably persisted. | event | §3.4 | v1.x |
| CMD-043 | When the user chooses "Discard" (labelled "Remove from phone") on a rejected item, the app shall show a `ConfirmDangerous` naming the command type and record, and shall remove the item only after confirmation. For a command that records a physical fact, the confirmation shall state, from the problem body (CMD-053), either that the office already has a record of the unit to check (a discrepancy was created, CMD-022) or, when none was, that the physical event it describes will not be recorded. (amended 2026-10-30, design; founder-accepted) | event | §3.4 | v1 |
| CMD-044 | The web top bar shall show one sync indicator with the states `online`, `syncing`, `reconnecting`, `offline` and `needs attention`, each with icon and text, and shall expose the count of in-flight and rejected commands in its accessible name. | ubiquitous | §3.4, §9.4 | v1 |
| CMD-045 | Where the client is the mobile app, the More tab shall show a badge with the count of this user's queued and rejected commands, hidden at zero and capped at "99+", with an accessibility label that states the count and how many need attention. | optional | §3.4 | v1 |
| CMD-046 | While commands saved by another user are held on the device (CMD-020), the outbox shall show only their count and a fixed explanation, never their type, record or payload; only an `owner` shall see a "Discard held changes" action, which uses `ConfirmDangerous`. | state | §9.2 | v1.x |
| CMD-047 | While the device is offline, the UI shall show a persistent, non-blocking `OfflineBanner`; when connectivity returns it shall show "Back online. Syncing N changes…" and dismiss once the queue is drained. | state | §9.4 | v1 |
| CMD-048 | When the session expires while commands are queued (CMD-019), the app shall show a re-auth sheet that names the original user's email and the number of saved changes, shall not clear the current screen, and shall refuse a different account's sign-in as the owner of those commands. | event | §9.2 | v1 |
| CMD-049 | When the server responds `UNSUPPORTED_VERSION`, the app shall show a blocking update-required screen that states the saved changes are safe, offers "Update app", and offers no way to discard them. | event | §9.2 | v1 |
| CMD-050 | When the user signs out with unsynced commands, the dialog shall show the count, "Sync now" (disabled with "Needs connection" while offline) and "Sign out and discard", the latter requiring a second confirmation step that repeats the count. After that confirmation the SDK shall delete the local database files and the secure-storage session as CMD-029 states (amended 2026-12-03, founder, walking-skeleton spike). | event | §9.4 | v1 |
| CMD-051 | The registry shall assign every command type exactly one path kind from `online-only`, `offline-capable`, `link-api`, `public-api`, `inbound-webhook` or `read` (amended 2026-10-29, Wave 7: `public-api` for anonymous, rate-limited, gate-checked public calls, MKT and LGL); the system shall verify the signature of every `inbound-webhook` request before any processing, and shall apply each provider event at most once, keyed by the provider event id. | ubiquitous | §9.2 | v1 |
| CMD-052 | While CMD-042 is v1.x, the primary action of the rejected-command detail (CMD-S03) shall be "Open the job" when the command's action is open and in the user's scope. It shall be navigation only: it opens the job (SA-S02), sends no command and changes no queue item. Redoing the step creates a new command through the feature screen, and the rejected item is removed only after that new command is durably saved (the rule of CMD-042). When the job is closed, gone or out of scope, "Remove from phone" is the only action (CMD-039). "+AM+" | event | §3.4 | v1 |
| CMD-053 | When a rejected physical-fact command caused the server to create a custody discrepancy (CMD-022), the problem response (CMD-017) shall carry its reference in one optional field `discrepancy_id`, and no other personal or record data. The SDK shall use the field only to choose the discard wording of CMD-043. A rejection that created no discrepancy shall omit the field. "+AM+" | event | §5.1 #3, HND-04 | v1 |
| CMD-054 | The outbox (CMD-S02) shall open from the More tab, from the sync pill that field flows and Today show (app-shell SHL-C4), and from the "Fix first" row on Today (home-and-reports HOM-053). Its section headers shall be built in sentence case, not in capitals, so Indic scripts render correctly (DS-059). "+AM+" | event | §3.4 | v1 |
| CMD-055 | The SDK shall keep the session or refresh credential only in OS secure storage (Android Keystore, iOS Keychain; on web an HttpOnly cookie) and never in the local database, so that the credential is not readable from the database, WAL or OPFS files (amended 2026-12-03, founder, walking-skeleton spike). | ubiquitous | §9.4 | v1 |
| CMD-056 | When a user confirms sign-out while online, the SDK shall end the session on the server. When the user signs out while offline, the SDK shall delete the credential (CMD-029) and the server session shall end when it expires from inactivity (WSP-029); the SDK shall not keep a credential only to revoke later (amended 2026-12-03, founder, walking-skeleton spike; the offline branch is a default pending CMD-OQ-09). | event | §9.2, §9.4 | v1 |

## 5. Commands

This spec owns no business command. The UI invokes the feature commands from the registry below (resubmit goes through the original command type) and one **local operation**, `outbox.discard`, which deletes a rejected or held item from `command_queue` on this device and has no server effect.

### 5.1 Path registry

Every entry has exactly one path kind (CMD-004, CMD-051):

| Path kind | Meaning |
|---|---|
| `online-only` | Staff command with a `command_id`, run through the CMD-008 pipeline. Needs the server: inventory, money, authorization, uniqueness, or a step that needs the network anyway. |
| `offline-capable` | Staff command that records a physical fact where it happened. Queued on the device (CMD-007). |
| `link-api` | Called by an external party with a capability token, not a session. Always online. Follows the link envelope (LNK-022..027). |
| `inbound-webhook` | A provider-originated HTTP route outside the command pipeline, like the sign-in routes. Authenticated by the provider's signature, idempotent on the provider event id, no `command_id`. |
| `public-api` | **Wave 7 (marketing-site-and-free-tools).** An anonymous call from a public page or email link: no session, no organization, no capability token (a signed withdrawal token is allowed). Rate-limited, gate-checked (`PUBLIC_SURFACE_CLOSED`), never offline-queued, writes no organization data, no `command_log` row with an org. Idempotent on a request key. Distinct from `link-api`, which always carries a capability token. Needs CMD-004 and CMD-051 to name it (queue) |
| `read` | An online query with no `command_id` and no `command_log` row. Runs `authenticate → org check → can() → validate → read` under `SET LOCAL app.org_id`. Disabled offline (CMD-005). |

Local-replica selectors and hooks (`selectAssetList`, `useRentals`, `home.tiles`, `calls.list` and similar) are SQL on the device, not server calls, and are not registered. The IP-gated column marks entries that exist only behind H-23: no code until the employment/IP check passes.

**Wave 7 columns.**
- `plan_gate` (from plans-and-subscription §5.2): `none`, or the gate that applies: `state` (rejected with `PLAN_RESTRICTED` while the org is in `custody_safe`), `limit:<key>` (`PLAN_LIMIT_REACHED` at 100%), `feature:<key>` (`PLAN_FEATURE_UNAVAILABLE`) or `ceiling:<key>`. Only the seven commands on SUB's closed allow-list have a value. Build rule (SUB-012): no value on an `offline-capable` command or on any command SUB-010 lists as never gated.
- **Gate class** (from workspace-and-team WSP-040): `read`, `custody`, `money`, `growth`, `admin` or `lifecycle`, which decides by org lifecycle state whether the command runs (`ORG_LIFECYCLE_BLOCKED`). Wave 7 adds one proposed value, `exempt`, for commands outside the org gate: the operator pipeline (ADM-003), public routes and the telemetry exception. Every row now carries a class (filled in the Wave 7 final pass using the WSP-040 table; `none` no longer appears in this column). No `offline-capable` command is `growth`. The unclear cases are listed in the final-pass report and need the founder or the owning spec to confirm (WSP-OQ-10, INTEGRATION-QUEUE).

**Path notes (Wave 7).**
- `public-api` is a new path kind (see the table above): `qrPool.reserve`, `lead.submit`, `lead.withdraw`, `labelKitOrder.submit`, `handoff.create` (marketing-site-and-free-tools), `privacyRequest.submit`, `privacyRequest.verify`, `consent.record`, `consent.withdraw` (privacy-terms-and-data-lifecycle) and `telemetry.site` (product-telemetry).
- **Telemetry exception.** `telemetry.track` is registered `online-only` but is not run through the CMD-008 pipeline: it authenticates, checks the org and validates, writes no `command_log` row, takes no `command_id`, is idempotent on `event_id`, and counts rejections instead of returning an error toast. `telemetry.site` has the same shape on the `public-api` path and always answers `204`.
- **Operator pipeline.** Commands whose Notes say "Operator pipeline" run for a platform operator through `authenticate → platform.can() → validate → transaction → platform audit` (ADM-003/ADM-004). They carry `platform.*` keys, never `can()` keys, and have no sync token (ADM-022).
- **System jobs** are not commands. They have no route and no pipeline, run as actor `system`, and are listed below only so that audit names stay unique.

| Command | Path | Owner spec | IP-gated? | `plan_gate` | Gate class | Notes |
|---|---|---|---|---|---|---|
| `rental.createDraft` | online-only | rental-golden-path | no | `state` | growth | Draft plus price preview |
| `rental.reserve` | online-only | rental-golden-path | no | `state` | growth | Only draft to reserved transition; carries `preview_hash`, may return `PRICE_CHANGED` (queue #11) |
| `rental.cancel` | online-only | rental-golden-path | no | none | admin |  |
| `deposit.record` | online-only | rental-golden-path | no | none | money |  |
| `deposit.release` | online-only | rental-golden-path | no | none | money |  |
| `deposit.adjust.propose` | online-only | rental-golden-path | no | none | money | Approval flow, separation of duties |
| `deposit.adjust.approve` | online-only | rental-golden-path | no | none | money | Not the proposer |
| `deposit.adjust.reject` | online-only | rental-golden-path | no | none | money | Amendment A2 (GP-OQ-22, 2026-12-18): owner rejects, the proposer withdraws their own; reason code required; never touches the ledger |
| `deposits.pendingAdjustments` | read | rental-golden-path | no | none | read | Key `deposit.adjust.approve`; GP-079 (added 2026-12-01, review; amended 2026-12-01, founder-accepted) |
| `payment.record` | online-only | rental-finance | no | none | money | Money command, `command_id` required |
| `action.propose` | online-only | smart-actions | no | none | custody | Accepts `supersedes_action_id` (queue #20); also called in-process by `ai.proposal.accept` |
| `action.approve` | online-only | smart-actions | no | none | custody | Not the proposer; also runs EXTEND date effect (SA-031) |
| `action.assign` | online-only | smart-actions | no | none | custody |  |
| `action.cancel` | online-only | smart-actions | no | none | custody |  |
| `inspection.markReady` | online-only | rental-golden-path | no | none | custody | Blocked by open repair (queue #21) |
| `member.invite` | online-only | workspace-and-team | no | `state` + `limit:staff_users` | growth |  |
| `member.changeRole` | online-only | workspace-and-team | no | none | admin |  |
| `link.issue` | online-only | secure-links | no | `feature:vendor_links` (vendor purposes only) | growth | URL returned once; purpose `conversation` added by rental-messaging |
| `link.revoke` | online-only | secure-links | no | none | admin |  |
| `evidence.createUpload` | online-only | evidence-video-ai | no | none | custody | Starts multipart upload |
| `evidence.completeUpload` | online-only | evidence-video-ai | no | none | custody | Uploader only |
| `ai.finding.review` | online-only | evidence-video-ai | no | none | custody |  |
| `handover.acknowledge` | link-api | rental-golden-path | no | none | custody | Purpose `handover_ack`, single use. The on-device path is `handover.acknowledgeOnDevice` |
| `vendor.evidence.createUpload` | link-api | evidence-video-ai | no | none | custody | Purpose `vendor_upload`; does not consume the link |
| `vendor.evidence.completeUpload` | link-api | evidence-video-ai | no | none | custody | Consumes the link |
| `handover.scanOut` | offline-capable | rental-golden-path | no | none | custody |  |
| `handover.removeScan` | online-only | rental-golden-path | no | none | custody | Added 2026-10-30 (design, founder-accepted; GP-078): web counter undo of a wrong committed scan before `handover.complete`. Inserts a removal record and `action_event` `scan_removed`; updates or deletes nothing; refused with `INVALID_TRANSITION` after completion. Permission: same as `handover.scanOut` |
| `handover.recordCondition` | offline-capable | rental-golden-path | no | none | custody |  |
| `handover.complete` | offline-capable | rental-golden-path | no | none | custody | One per line; the last line completes DELIVER |
| `return.scanIn` | offline-capable | rental-golden-path | no | none | custody |  |
| `return.recordAccessories` | offline-capable | rental-golden-path | no | none | custody |  |
| `inspection.record` | offline-capable | rental-golden-path | no | none | custody |  |
| `action.start` | offline-capable | smart-actions | no | none | custody | All action types |
| `action.addObservation` | offline-capable | smart-actions | no | none | custody | Online-only in v1 (SVC-062 / SA-073); offline-capable from v1.x (amended 2026-12-01, founder-accepted) |
| `evidence.capture` | offline-capable | evidence-video-ai | no | none | custody | Also used with step `catalog` (asset-catalog, CAT-016) |
| `org.create` | online-only | workspace-and-team | no | none | lifecycle |  |
| `member.resendInvite` | online-only | workspace-and-team | no | none | growth |  |
| `member.revokeInvite` | online-only | workspace-and-team | no | none | admin |  |
| `member.acceptInvite` | online-only | workspace-and-team | no | none | growth | Invite token plus matching signed-in email |
| `member.remove` | online-only | workspace-and-team | no | none | admin |  |
| `member.leave` | online-only | workspace-and-team | no | none | admin |  |
| `org.settings.update` | online-only | workspace-and-team | no | none | admin | Also carries org default locale (queue #35) |
| `approvalPolicy.update` | online-only | workspace-and-team | no | none | admin |  |
| `profile.update` | online-only | workspace-and-team | no | none | admin |  |
| `session.revoke` | online-only | workspace-and-team | no | none | admin | Cited by app-shell (SHL-010); owned here |
| `org.switch` | online-only | app-shell | no | none | lifecycle | No `can()` key: membership check; `ORG_SWITCH_BLOCKED` when unsynced commands exist |
| `model.create` | online-only | asset-catalog | no | none | growth |  |
| `model.update` | online-only | asset-catalog | no | none | admin | Also archives and restores |
| `asset.create` | online-only | asset-catalog | no | `state` + `limit:active_assets` | growth |  |
| `asset.update` | online-only | asset-catalog | no | none | admin |  |
| `asset.retire` | online-only | asset-catalog | no | none | admin |  |
| `asset.markLost` | online-only | asset-catalog | no | none | custody |  |
| `asset.markFound` | online-only | asset-catalog | no | none | custody |  |
| `label.generate` | online-only | asset-catalog | no | none | admin | PDF link valid 15 minutes |
| `customer.create` | online-only | customers | no | none | growth | May return the `POSSIBLE_DUPLICATE` warning (not an error) |
| `customer.update` | online-only | customers | no | none | admin |  |
| `recipient.create` | online-only | customers | no | none | growth |  |
| `recipient.update` | online-only | customers | no | none | admin |  |
| `recipient.deactivate` | online-only | customers | no | none | admin |  |
| `contact.change.propose` | online-only | customers | no | none | admin |  |
| `contact.verify` | online-only | customers | no | none | admin |  |
| `contact.resendVerification` | online-only | customers | no | none | admin |  |
| `link.resolve` | link-api | secure-links | no | none | custody | Safe GET, token in `Authorization` header; never consumes |
| `link.otp.request` | link-api | secure-links | no | none | custody |  |
| `link.otp.verify` | link-api | secure-links | no | none | custody |  |
| `link.list` | read | secure-links | no | none | read | Staff panel query by record; not synced; needs `link.read` |
| `action.reject` | online-only | smart-actions | no | none | custody | Not the proposer |
| `action.block` | online-only | smart-actions | no | none | custody |  |
| `action.unblock` | online-only | smart-actions | no | none | custody |  |
| `action.amend` | online-only | smart-actions | no | none | custody | Blocked while `executing` (SA-029) |
| `contract.render` | online-only | rental-golden-path | no | none | custody | Immutable PDF revision; `TERMS_TEMPLATE_MISSING` |
| `handover.acknowledgeOnDevice` | offline-capable | rental-golden-path | no | none | custody | On-device signature path of GP-016; permission reuses `handover.complete` |
| `evidence.presignParts` | online-only | evidence-video-ai | no | none | custody | Fresh part URLs, same uploader. Multipart only, v1.x; v1 photos use one presigned PUT (EVD-005) (amended 2026-12-01, founder-accepted) |
| `evidence.abortUpload` | online-only | evidence-video-ai | no | none | custody | Frees the multipart on retake (EVD-026) |
| `vendor.evidence.presignParts` | link-api | evidence-video-ai | no | none | custody | Purpose `vendor_upload`; does not consume the link |
| `ai.settings.update` | online-only | evidence-video-ai | no | `ceiling:ai_runs_month` | admin | Also turns AI intake on or off |
| `issue.report` | link-api | service-and-replacement | no | none | custody | Capability link, or the public `public_code` path (rate-limited, no customer data returned); ai-intake runs in-process |
| `service.quarantine` | online-only | service-and-replacement | no | none | custody |  |
| `replacement.reserve` | online-only | service-and-replacement | no | none | custody |  |
| `replacement.complete` | online-only | service-and-replacement | no | none | custody | Completes REPLACE; new unit must be acknowledged |
| `repair.recordCost` | online-only | service-and-replacement | no | none | custody | Insert-only cost line or reversal |
| `repair.verify` | online-only | service-and-replacement | no | none | custody | Vendor-route REPAIR `executing` to `verified`; see Resolutions on overlap with `vendorAssignment.verify` |
| `repair.recordDiagnosis` | offline-capable | service-and-replacement | no | none | custody | Insert-only. Online-only in v1 (SVC-062 / SA-073); offline-capable from v1.x (amended 2026-12-01, founder-accepted) |
| `repair.recordResult` | offline-capable | service-and-replacement | no | none | custody | Completes in-house REPAIR (vendor route from `verified`). Online-only in v1 (SVC-062 / SA-073); offline-capable from v1.x (amended 2026-12-01, founder-accepted) |
| `rental.amendDates.propose` | online-only | extensions | no | none | admin | EXTEND propose; convert a `requested` action |
| `rental.amendDates.approve` | online-only | extensions | no | none | admin | Thin alias of `action.approve` for EXTEND; dates change in the same transaction |
| `extension.request` | link-api | extensions | no | none | admin | Purpose `extension_request` or `recipient_device_page`; consumes one use |
| `extension.decline` | online-only | extensions | no | none | admin | `requested` to `cancelled`, reason `declined` |
| `return.request` | link-api | rental-golden-path (GP-084; v1.x; LNK-OQ-09 closed, queue #51) | no | none | custody | Typed COLLECT/RETURN request from the recipient's device page: creates a `requested` COLLECT or RETURN proposal with origin `link_request` and commits nothing physical or financial (SA-021). v1.x link; buildable once rental-golden-path GP-084 and secure-links `recipient_device_page` are built |
| `vendor.create` | online-only | vendors | no | none | growth |  |
| `vendor.update` | online-only | vendors | no | none | admin |  |
| `vendor.deactivate` | online-only | vendors | no | none | admin |  |
| `vendorAssignment.create` | online-only | vendors | no | none | custody |  |
| `vendorAssignment.withdraw` | online-only | vendors | no | none | custody |  |
| `vendorAssignment.cost.propose` | online-only | vendors | no | none | money |  |
| `vendorAssignment.cost.approve` | online-only | vendors | no | none | money | Not the proposer; shared approval function (SA-032, queue #17) |
| `vendorAssignment.cost.reject` | online-only | vendors | no | none | money | Not the proposer |
| `vendorAssignment.verify` | online-only | vendors | no | none | custody | Action `verified`, spend recorded, link revoked |
| `vendorAssignment.reopen` | online-only | vendors | no | none | custody | Round + 1; action stays `executing` |
| `vendor.handoff` | offline-capable | vendors | no | none | custody | Custody to vendor; unit `repair` (H-26). v1.x (vendors) (amended 2026-12-01, founder-accepted) |
| `vendor.receiveBack` | offline-capable | vendors | no | none | custody | Custody to stock; unit `inspection`. v1.x (vendors) (amended 2026-12-01, founder-accepted) |
| `vendor.accept` | link-api | vendors | no | none | custody | Purpose `vendor_assignment`, OTP grant |
| `vendor.decline` | link-api | vendors | no | none | custody | Purpose `vendor_assignment`, OTP grant |
| `vendor.updatePromise` | link-api | vendors | no | none | custody | Purpose `vendor_assignment`, OTP grant |
| `vendor.reportDone` | link-api | vendors | no | none | custody | Purpose `vendor_assignment`, OTP grant |
| `pricePolicy.create` | online-only | rental-finance | no | none | admin |  |
| `pricePolicy.supersede` | online-only | rental-finance | no | none | admin |  |
| `charge.propose` | online-only | rental-finance | no | none | money |  |
| `charge.approve` | online-only | rental-finance | no | none | money | Not the proposer |
| `charge.reject` | online-only | rental-finance | no | none | money |  |
| `charge.reverse` | online-only | rental-finance | no | none | money | Append-only reversal |
| `payment.reverse` | online-only | rental-finance | no | none | money | Full-amount reversal entry |
| `invoice.createDraft` | online-only | rental-finance | no | none | money |  |
| `invoice.renderPdf` | online-only | rental-finance | no | none | money |  |
| `invoiceTemplate.update` | online-only | rental-finance | no | none | admin |  |
| `pricing.preview` | read | rental-finance | no | none | read | Reserved in vocabulary 13; `finance.read` any scope; for `monthly` lines also returns `schedule[]` and, for an extension, `added[]` and `removed[]` periods (RBS-036) |
| `finance.customerBalance` | read | rental-finance | no | none | read | `finance.read` full |
| `finance.statement` | read | rental-finance | no | none | read | `finance.read` full |
| `finance.statementPdf` | read | rental-finance | no | none | read | `finance.read` full |
| `finance.receivables` | read | rental-finance | no | none | read | `finance.read` full |
| `finance.rentalMoney` | read | rental-finance | no | none | read | `finance.read` rental scope or full |
| `charges.pendingApproval` | read | rental-finance | no | none | read | Home exception X02 (RF-057, missed in Wave 5). `charge.approve`; viewer-filtered, not own proposals |
| `finance.receivables.summary` | read | rental-finance | no | none | read | Home exception X19 (RF-057, missed in Wave 5). `finance.read` full |
| `billing.periodsNotPosted` | read | rental-finance | no | none | read | Home exception X22 "Rent not posted" (RF-057, RBS-017). `finance.read` full |
| `ai.intake.create` | online-only | ai-intake | no | none | growth | Also an in-process call from `issue.report` as `system` |
| `ai.intake.retry` | online-only | ai-intake | no | none | growth |  |
| `ai.proposal.accept` | online-only | ai-intake | no | none | growth | Optional `edits` is the edit-and-accept path; there is no `ai.proposal.edit` |
| `ai.proposal.reject` | online-only | ai-intake | no | none | admin |  |
| `notice.retry` | online-only | notifications | no | none | admin |  |
| `notificationPreference.update` | online-only | notifications | no | none | admin |  |
| `orgContact.update` | online-only | notifications | no | none | admin |  |
| `preference.optOut` | link-api | notifications | no | none | lifecycle | Purpose `preference_opt_out`; replaces `notice.preference.optOut`; unlimited uses |
| `POST /webhooks/resend` | inbound-webhook | notifications | no | none | exempt | Resend delivery events: signature verified, idempotent (NTF-022) |
| `notices.list` | read | notifications | no | none | read | `notice.read` |
| `notice.detail` | read | notifications | no | none | read | `notice.read` |
| `notices.needsAttention` | read | notifications | no | none | read | `notice.read` |
| `notices.backlog` | read | notifications | no | none | read | `notice.read` |
| `history.fetchOlder` | read | search-and-history | no | none | read | Role-projected page older than a cursor |
| `history.export` | read | search-and-history | no | none | read | Streamed file; audit `history.exported`; `history.export` permission |
| `export.request` | online-only | home-and-reports | no | none | admin | Creates an export job; audit; dataset `posted_charges` (PTI-030) needs `finance.read` full |
| `export.estimate` | read | home-and-reports | no | none | read |  |
| `export.list` | read | home-and-reports | no | none | read |  |
| `export.status` | read | home-and-reports | no | none | read |  |
| `export.download` | read | home-and-reports | no | none | read | `export.download` returns a presigned URL and writes an audit entry |
| `import.upload` | online-only | onboarding-and-import | no | none | growth |  |
| `import.validate` | online-only | onboarding-and-import | no | none | growth | Creates no business record; may run many times |
| `import.commit` | online-only | onboarding-and-import | no | `state` + `limit:active_assets` | growth | Returns 202, background job (ADR-0010) |
| `import.revert` | online-only | onboarding-and-import | no | none | admin | Compensating events, `voided` flag, no deletes (queue #43) |
| `importTemplate.save` | online-only | onboarding-and-import | no | none | admin |  |
| `demo.create` | online-only | onboarding-and-import | no | none | growth | Returns 202, background job |
| `demo.remove` | online-only | onboarding-and-import | no | none | admin | Returns 202, background job |
| `onboarding.progress` | read | onboarding-and-import | no | none | read |  |
| `import.get` | read | onboarding-and-import | no | none | read |  |
| `import.list` | read | onboarding-and-import | no | none | read |  |
| `import.rows` | read | onboarding-and-import | no | none | read |  |
| `importTemplate.list` | read | onboarding-and-import | no | none | read |  |
| `client-config` | read | app-shell | no | none | read | Returns `min_app_version` per platform for the update-required check before a command is sent; also returns `recommended_app_version`, `store_url`, `updated_at` per platform (REL-017) |
| `receptionist.settings.update` | online-only | ai-voice-receptionist | yes (H-23) | none | admin | Provider credentials stored, never returned |
| `call.proposal.accept` | online-only | ai-voice-receptionist | yes (H-23) | none | growth | Thin wrapper over `ai.proposal.accept` after `call.review` |
| `call.proposal.reject` | online-only | ai-voice-receptionist | yes (H-23) | none | admin | Thin wrapper over `ai.proposal.reject` |
| `call.callback.schedule` | online-only | ai-voice-receptionist | yes (H-23) | none | admin |  |
| `call.callback.complete` | online-only | ai-voice-receptionist | yes (H-23) | none | admin | Reason codes, no free text |
| `call.subject.attach` | online-only | ai-voice-receptionist | yes (H-23) | none | admin | Posts one `voice_transcript` message |
| `call.recording.requestUrl` | read | ai-voice-receptionist | yes (H-23) | none | read | Signed URL, 5 minutes, single use; writes an audit event |
| `telephony.event.ingest` | inbound-webhook | ai-voice-receptionist | yes (H-23) | none | exempt | Provider signature verified, idempotent (AVR-005); no user session |
| `conversation.open` | online-only | rental-messaging | yes (H-23) | none | admin |  |
| `conversation.close` | online-only | rental-messaging | yes (H-23) | none | admin | Revokes `conversation` links |
| `message.send` | online-only | rental-messaging | yes (H-23) | none | admin | Staff send: window, consent, translation review, sensitivity checks |
| `message.redact` | online-only | rental-messaging | yes (H-23) | none | admin | Tombstone |
| `conversation.markRead` | online-only | rental-messaging | yes (H-23) | none | admin | Best effort |
| `conversation.summarise` | online-only | rental-messaging | yes (H-23) | none | admin |  |
| `messagingConsent.revoke` | online-only | rental-messaging | yes (H-23) | none | lifecycle |  |
| `messaging.settings.update` | online-only | rental-messaging | yes (H-23) | none | admin |  |
| `message.translate.preview` | read | rental-messaging | yes (H-23) | none | read | No write; translation, back-translation, fact check, preview ID |
| `message.sendFromLink` | link-api | rental-messaging | yes (H-23) | none | admin | Link variant of `message.send`; purpose `conversation`, after OTP |
| `messagingConsent.grant` | link-api | rental-messaging | yes (H-23) | none | admin | Phone code step, then consent version appended |
| `messagingConsent.revokeFromLink` | link-api | rental-messaging | yes (H-23) | none | lifecycle |  |
| `POST /webhooks/whatsapp` | inbound-webhook | rental-messaging | yes (H-23) | none | exempt | Signature verified, idempotent (MSG-023, MSG-024); `GET` answers the verification challenge |
| `message.appendTranscript` | online-only | rental-messaging | yes (H-23) | none | admin | Internal system command (in-process, actor `system`) called by ai-voice-receptionist (MSG-032); no HTTP route |
| `plan.order.request` | online-only | plans-and-subscription | no | none | admin | Key `plan.manage`. A downgrade creates a `scheduled` order; reserves a founding seat |
| `plan.order.cancel` | online-only | plans-and-subscription | no | none | admin | Key `plan.manage` |
| `plan.cancel.schedule` | online-only | plans-and-subscription | no | none | admin | Key `plan.manage`; fixed reason code (SUB-036) |
| `plan.cancel.withdraw` | online-only | plans-and-subscription | no | none | admin | Key `plan.manage` |
| `billingProfile.update` | online-only | plans-and-subscription | no | none | admin | Key `billingProfile.manage`; `GSTIN_INVALID` |
| `checkout.start` | online-only | plans-and-subscription | no | none | admin | **v1.x.** Key `plan.manage`; hosted checkout URL (SUB-027). Needs the payment-gateway ADR (queue) |
| `plan.get` | read | plans-and-subscription | no | none | read | Key `plan.read` |
| `plan.usage.get` | read | plans-and-subscription | no | none | read | Key `plan.read`; as-of time included |
| `plan.invoice.list` | read | plans-and-subscription | no | none | read | Key `plan.read`; own invoices, receipts, credit notes |
| `plan.invoice.get` | read | plans-and-subscription | no | none | read | Key `plan.read` |
| `referral.get` | read | plans-and-subscription | no | none | read | **v1.x.** Key `referral.read` |
| `platformCatalog.publish` | online-only | plans-and-subscription | no | none | exempt | Operator pipeline (ADM-003). Key `platform.billing.manage` |
| `platformOffer.update` | online-only | plans-and-subscription | no | none | exempt | Operator pipeline. Key `platform.billing.manage` |
| `platformTrial.extend` | online-only | plans-and-subscription | no | none | exempt | Operator pipeline. Key `platform.billing.manage`. Overlaps `admin.org.extendTrial` (see Resolutions) |
| `platformSubscription.setPlan` | online-only | plans-and-subscription | no | none | exempt | Operator pipeline. Key `platform.billing.manage`. Overlaps `admin.org.grantComplimentary` (see Resolutions) |
| `platformEntitlement.override` | online-only | plans-and-subscription | no | none | exempt | Operator pipeline. Key `platform.billing.manage`; time-boxed |
| `platformOrder.create` | online-only | plans-and-subscription | no | none | exempt | Operator pipeline. Key `platform.billing.manage` |
| `platformOrder.recordInvoice` | online-only | plans-and-subscription | no | none | exempt | Operator pipeline. Key `platform.billing.manage` |
| `platformOrder.recordPayment` | online-only | plans-and-subscription | no | none | exempt | Operator pipeline. Key `platform.billing.manage`. Records money Gearlivo receives from operators only (D-12) |
| `platformPayment.reverse` | online-only | plans-and-subscription | no | none | exempt | Operator pipeline. Key `platform.billing.manage`; reversal entry |
| `platformOrder.setFulfilment` | online-only | plans-and-subscription | no | none | exempt | Operator pipeline. Key `platform.billing.manage` |
| `platformPartner.create` | online-only | plans-and-subscription | no | none | exempt | **v1.x.** Operator pipeline. Key `platform.referral.manage` |
| `platformCommission.recordPayout` | online-only | plans-and-subscription | no | none | exempt | **v1.x.** Operator pipeline. Key `platform.referral.manage` |
| `platform.billing.list` | read | plans-and-subscription | no | none | exempt | Operator pipeline. Key `platform.billing.read` |
| `gateway.webhook` | inbound-webhook | plans-and-subscription | no | none | exempt | **v1.x.** Provider signature, idempotent on the provider event id (SUB-028); outside the pipeline |
| `legal.accept` | online-only | privacy-terms-and-data-lifecycle | no | none | lifecycle | Key `legal.accept` (every role, own); `legal.dpa.accept` for `dpa`. `STALE_STATE` if a newer version exists |
| `account.delete.request` | online-only | privacy-terms-and-data-lifecycle | no | none | lifecycle | Key `account.delete` (own); fresh OTP; sessions revoked; `ACCOUNT_DELETE_BLOCKED` for a sole owner |
| `account.delete.cancel` | online-only | privacy-terms-and-data-lifecycle | no | none | lifecycle | Own, signed in; the only call a scheduled-for-deletion account can make (WSP-052) |
| `org.close.request` | online-only | privacy-terms-and-data-lifecycle | no | none | lifecycle | Key `org.close`; org becomes `closed`, export queued |
| `org.reopen` | online-only | privacy-terms-and-data-lifecycle | no | none | lifecycle | Key `org.close`; allowed while `closed` (WSP-040); not after purge. LGL wrote `PLAN_LIMIT`; read as `PLAN_LIMIT_REACHED` (see Resolutions) |
| `privacyContact.update` | online-only | privacy-terms-and-data-lifecycle | no | none | admin | Key `org.settings.manage` |
| `privacyRequest.prepareSummary` | online-only | privacy-terms-and-data-lifecycle | no | none | lifecycle | Key `privacyRequest.manage` |
| `privacyRequest.executeErasure` | online-only | privacy-terms-and-data-lifecycle | no | none | lifecycle | Key `privacyRequest.manage`; runs as a job; applies CUR-034 and the retention matrix |
| `privacyRequest.resolve` | online-only | privacy-terms-and-data-lifecycle | no | none | lifecycle | Key `privacyRequest.manage`; outcome plus reason code; sends the outcome notice |
| `privacyRequests.openForOrg` | read | privacy-terms-and-data-lifecycle | no | none | read | Key `privacyRequest.manage`; LGL-059; used by home-and-reports X24 (added 2026-12-01, review; amended 2026-12-01, founder-accepted) |
| `breach.notify` | online-only | privacy-terms-and-data-lifecycle | no | none | exempt | Operator pipeline. LGL names the key `breach.notify`; see Resolutions for the `platform.` form |
| `privacyRequest.submit` | public-api | privacy-terms-and-data-lifecycle | no | none | exempt | Public, unauthenticated, rate-limited; emails a code. LGL wrote `link-api (public)`; see Resolutions |
| `privacyRequest.verify` | public-api | privacy-terms-and-data-lifecycle | no | none | exempt | Public; `OTP_INVALID`. Creates the request and routes it |
| `consent.record` | public-api | privacy-terms-and-data-lifecycle | no | none | exempt | Public, rate-limited, idempotent by request key; appends a consent row |
| `consent.withdraw` | public-api | privacy-terms-and-data-lifecycle | no | none | exempt | Public; signed unsubscribe token in the request; `LINK_INVALID` if not valid |
| `supportGrant.create` | online-only | platform-admin-and-support | no | none | admin | Key `supportAccess.manage` (owner); `GRANT_ALREADY_ACTIVE` |
| `supportGrant.revoke` | online-only | platform-admin-and-support | no | none | admin | Key `supportAccess.manage`; ends the grant and its sessions |
| `supportGrant.list` | read | platform-admin-and-support | no | none | read | Key `supportAccess.read` |
| `supportAccessLog.list` | read | platform-admin-and-support | no | none | read | Key `supportAccess.read`; one grant, paged |
| `serviceOrder.get` | read | platform-admin-and-support | no | none | read | Key `serviceOrder.read` (owner, operations) |
| `serviceOrder.confirm` | online-only | platform-admin-and-support | no | none | admin | Key `serviceOrder.confirm` (owner); `review` to `completed` |
| `serviceOrder.requestChanges` | online-only | platform-admin-and-support | no | none | admin | Key `serviceOrder.confirm` (owner); `review` to `in_progress` with a reason code |
| `support.contact.get` | read | platform-admin-and-support | no | none | exempt | No key; signed in or public; phone, WhatsApp and hours from config |
| `admin.org.lookup` | read | platform-admin-and-support | no | none | exempt | Operator pipeline (ADM-003). Key `platform.org.read`. Audit entry on every lookup |
| `admin.org.get` | read | platform-admin-and-support | no | none | exempt | Operator pipeline (ADM-003). Key `platform.org.read`. Metadata and usage only; audit entry |
| `admin.org.flag` | online-only | platform-admin-and-support | no | none | exempt | Operator pipeline (ADM-003). Key `platform.org.manage`. Internal abuse flag |
| `admin.org.clearFlag` | online-only | platform-admin-and-support | no | none | exempt | Operator pipeline (ADM-003). Key `platform.org.manage` |
| `admin.org.suspend` | online-only | platform-admin-and-support | no | none | exempt | Operator pipeline (ADM-003). Key `platform.org.manage`. Abuse state `suspended`; owner notice; `ORG_SUSPENDED` follows (ADM-012) |
| `admin.org.unsuspend` | online-only | platform-admin-and-support | no | none | exempt | Operator pipeline (ADM-003). Key `platform.org.manage` |
| `admin.supportSession.open` | online-only | platform-admin-and-support | no | none | exempt | Operator pipeline (ADM-003). Key `platform.support.open`. Needs an active grant; token bound to grant, org and operator; no sync token (ADM-022) |
| `admin.supportSession.close` | online-only | platform-admin-and-support | no | none | exempt | Operator pipeline (ADM-003). Key `platform.support.open` |
| `admin.serviceOrder.create` | online-only | platform-admin-and-support | no | none | exempt | Operator pipeline (ADM-003). Key `platform.serviceOrder.manage`. Concierge or setup order (BIZ-25) |
| `admin.serviceOrder.setState` | online-only | platform-admin-and-support | no | none | exempt | Operator pipeline (ADM-003). Key `platform.serviceOrder.manage`. `in_progress`, `awaiting_owner` or `cancelled` |
| `admin.serviceOrder.setDeliverable` | online-only | platform-admin-and-support | no | none | exempt | Operator pipeline (ADM-003). Key `platform.serviceOrder.manage` |
| `admin.serviceOrder.requestReview` | online-only | platform-admin-and-support | no | none | exempt | Operator pipeline (ADM-003). Key `platform.serviceOrder.manage`. Builds the summary; moves to `review` |
| `admin.serviceOrder.recordDeliveryMode` | online-only | platform-admin-and-support | no | none | exempt | Operator pipeline (ADM-003). Key `platform.serviceOrder.manage`. Sets `screen_share` (D-7) |
| `admin.maintenance.announce` | online-only | platform-admin-and-support | no | none | exempt | Operator pipeline (ADM-003). Key `platform.maintenance.announce`. **v1.x.** Queues the maintenance notice (see Resolutions for the notice name). Queues `platform_maintenance` (amended 2026-12-01, founder-accepted) |
| `telemetry.track` | online-only | product-telemetry | no | none | exempt | **Telemetry exception** (TEL): authenticate, org check, validate; no `command_log` row, no `command_id`; idempotent on `event_id`; rejections counted, never a toast. Any signed-in member, no key |
| `telemetry.site` | public-api | product-telemetry | no | none | exempt | Anonymous site events; always `204`; no `command_log` row; MKT calls it `telemetry.record` (see Resolutions) |
| `metrics.get` | read | product-telemetry | no | none | exempt | Operator pipeline. Key `platform.metrics.read`. Snapshot rows for a month, with status and definition version |
| `metrics.orgMonth.get` | read | product-telemetry | no | none | exempt | Operator pipeline. Key `platform.metrics.read`. Per-org rows for one month |
| `metrics.funnel.get` | read | product-telemetry | no | none | exempt | Operator pipeline. Key `platform.metrics.read`. Funnel rows by month and source |
| `metrics.eventHealth.get` | read | product-telemetry | no | none | exempt | Operator pipeline. Key `platform.metrics.read`. Accepted and rejected counts per event |
| `metrics.exportAggregates` | read | product-telemetry | no | none | exempt | Operator pipeline. Key `platform.metrics.read`. CSV of metric and funnel rows |
| `qrPool.reserve` | public-api | marketing-site-and-free-tools | no | none | exempt | Gate-checked (`PUBLIC_SURFACE_CLOSED`); returns N unclaimed `public_code`s and a batch key |
| `lead.submit` | public-api | marketing-site-and-free-tools | no | none | exempt | Lead plus one consent row per ticked purpose; `CONSENT_NOTICE_STALE` |
| `lead.withdraw` | public-api | marketing-site-and-free-tools | no | none | exempt | Withdrawal token; all purposes for the contact |
| `labelKitOrder.submit` | public-api | marketing-site-and-free-tools | no | none | exempt | Order `requested`, reference returned; idempotent on `request_id` |
| `handoff.create` | public-api | marketing-site-and-free-tools | no | none | exempt | One-time token for staged data, 24 hours; only if site and app origins differ (MKT-OQ-03) |
| `labelKitOrder.setStatus` | online-only | marketing-site-and-free-tools | no | none | exempt | Operator pipeline. Key `platform.kitOrder.manage` (not yet in ADM; queue) |
| `labelKitOrder.allocate` | online-only | marketing-site-and-free-tools | no | none | exempt | Operator pipeline. Key `platform.kitOrder.manage`; `POOL_EXHAUSTED`; exports the print file |
| `labelKitOrder.list` | read | platform-admin-and-support | no | none | exempt | Operator pipeline. Key `platform.kitOrder.manage`; ADM-045 (added 2026-12-01, review; amended 2026-12-01, founder-accepted) |
| `billing.period.repost` | online-only | recurring-billing-and-swaps | no | none | money | Key `billingSchedule.manage` (owner); one new `charge_posted` for a reversed period |
| `billing.schedule` | read | recurring-billing-and-swaps | no | none | read | Key `finance.read` (rental scope or full) |
| `taxProfile.update` | online-only | payments-and-tax-invoices | no | none | admin | Key `taxSettings.manage`. New profile version; the e-invoice flag change is audited |
| `taxRule.create` | online-only | payments-and-tax-invoices | no | none | admin | Key `taxSettings.manage`. `TAX_RULE_OVERLAP` |
| `taxRule.supersede` | online-only | payments-and-tax-invoices | no | none | admin | Key `taxSettings.manage` |
| `taxSeries.create` | online-only | payments-and-tax-invoices | no | none | admin | Key `taxSettings.manage` |
| `taxSeries.retire` | online-only | payments-and-tax-invoices | no | none | admin | Key `taxSettings.manage` |
| `taxInvoice.issue` | online-only | payments-and-tax-invoices | no | none | money | Key `taxInvoice.issue`. Numbered immutable invoice; posts a `tax` charge; off until the `tax_invoicing` flag is on (CA gate) |
| `taxInvoice.renderPdf` | online-only | payments-and-tax-invoices | no | none | money | Key `taxInvoice.issue`. Shaped PDF (DS-060) |
| `creditNote.propose` | online-only | payments-and-tax-invoices | no | none | money | Key `creditNote.propose` |
| `creditNote.approve` | online-only | payments-and-tax-invoices | no | none | money | Key `creditNote.approve`. Not the proposer; the solo-owner exception (WSP-053) is PTI-OQ-26 |
| `creditNote.reject` | online-only | payments-and-tax-invoices | no | none | money | Key `creditNote.approve`. The proposer may withdraw |
| `creditNote.renderPdf` | online-only | payments-and-tax-invoices | no | none | money | Key `creditNote.propose` or `creditNote.approve` |
| `tax.profile` | read | payments-and-tax-invoices | no | none | read | Key `taxSettings.manage` |
| `tax.rules` | read | payments-and-tax-invoices | no | none | read | Key `taxSettings.manage` |
| `tax.series` | read | payments-and-tax-invoices | no | none | read | Key `taxSettings.manage` |
| `taxInvoice.preview` | read | payments-and-tax-invoices | no | none | read | Key `taxInvoice.issue`. Takes a draft id and an optional place of supply |
| `taxInvoice.list` | read | payments-and-tax-invoices | no | none | read | Key `finance.read` (full) |
| `taxInvoice.get` | read | payments-and-tax-invoices | no | none | read | Key `finance.read` (full) |
| `creditNote.get` | read | payments-and-tax-invoices | no | none | read | Key `finance.read` (full) |

Feature specs own each command's payload, permission and rules. A new command type must be added to this registry first (CMD-004).

> **Note (2026-12-18, smart-actions S2-T5 review):** the `action.addObservation` row above lists `offline-capable` as the v1.x target. In v1 it is **online-only** (SA-073, SVC-062) and the code registers it that way; only `action.start` is offline-capable among the `action.*` commands. `action.complete` is an interim online-only command (SA-013, SA-020), removed when `handover.acknowledge`, `return.scanIn` and `inspection.record` complete actions themselves.

**Resolutions** (naming conflicts settled while merging the Wave 2 to 4 requests):

- `preference.optOut` replaces `notice.preference.optOut` (notifications, secure-links purpose `preference_opt_out`).
- `message.sendFromLink` is the link variant of `message.send`. One command type has one path (CMD-004), so the staff and customer sends are separate entries.
- `ai.proposal.accept` takes optional `edits` (edit and accept). There is no `ai.proposal.edit`. `call.proposal.accept` and `.reject` are thin wrappers over `ai.proposal.accept` and `.reject`.
- `rental.confirm` does not exist. `rental.reserve` is the only `draft` to `reserved` transition (GP-042).
- `rental.amendDates.approve` is a thin alias of `action.approve` for EXTEND. The bare umbrella name `rental.amendDates` from the initial registry was removed at approval (2026-10-30, queue #52); only `.propose` and `.approve` exist.
- Completion commands are `repair.recordResult`, `repair.verify` and `replacement.complete`. They replace the names smart-actions proposed: `service.repair.complete`, `service.repair.verify` and `service.replacement.complete`.
- **Overlap to confirm:** `repair.verify` (service-and-replacement) and `vendorAssignment.verify` (vendors) both move a vendor-route REPAIR from `executing` to `verified`. **Proposed:** `vendorAssignment.verify` is the single handler (it also records assignment status, spend and link revocation); `repair.verify` stays registered as a thin alias, like `rental.amendDates.approve`, so smart-actions keeps one name per action type.
- `handover.acknowledge` is the link-api path (purpose `handover_ack`). `handover.acknowledgeOnDevice` is the on-device signature path and is **offline-capable**; it reuses the `handover.complete` permission.
- Webhooks are `inbound-webhook`: `POST /webhooks/whatsapp` (rental-messaging), `telephony.event.ingest` (ai-voice-receptionist) and `POST /webhooks/resend` (notifications). The AVR open question that proposed a separate `provider-webhook` label is closed by this kind.
- Server-side reads that were described as "online-only (read)" (`message.translate.preview`, `history.fetchOlder`, `history.export`, `call.recording.requestUrl`, `export.*` reads, `finance.*`, `pricing.preview`, `notices.*`, `link.list`, import reads) are registered as `read`. `history.export`, `call.recording.requestUrl` and `export.download` still write an audit entry.
- `ai.intake.create` and `message.appendTranscript` are also called in-process by another handler (`issue.report`, ai-voice-receptionist). The in-process call runs as `system` with the same validation; the registry holds the externally callable entry.
- `return.request` is a v1.x link-api command owned by rental-golden-path (GP-084; LNK-OQ-09 closed, queue #51, founder 2026-12-01).
- Not registry entries: the Better Auth routes `auth.code.request`, `auth.code.verify` and `auth.magicLink.verify` (unauthenticated, rate-limited, WSP-001..005); the WebSocket messages `presence.join`, `presence.leave` and `presence.heartbeat` (no database rows); and the local operation `outbox.discard`.


**System jobs (Wave 7; not commands, no path kind).** Actor `system`; each is idempotent.

| Job | Owner spec | Notes |
|---|---|---|
| `org.lifecycle.transition` | workspace-and-team | Requested by SUB or LGL; writes the lifecycle state with a reason code and an audit event (WSP-039) |
| `subscription.sweepTrials` | plans-and-subscription | Trial end (SUB-007) |
| `subscription.sweepPeriods` | plans-and-subscription | Period end, grace, scheduled cancel (SUB-034, SUB-036, SUB-050) |
| `subscription.createRenewals` | plans-and-subscription | Renewal orders (SUB-033) |
| `subscription.expireOrders` | plans-and-subscription | Order expiry (SUB-021) |
| `subscription.scanNotices` | plans-and-subscription | Plan notices (SUB-016, SUB-043) |
| `usage.snapshot` | plans-and-subscription | Usage snapshots (SUB-044) |
| `account.delete.execute` | privacy-terms-and-data-lifecycle | Executes a scheduled account deletion (LGL-032) |
| `org.purge.execute` | privacy-terms-and-data-lifecycle | Purges a closed org (LGL-037, LGL-038) |
| `retention.run` | privacy-terms-and-data-lifecycle | Applies the retention schedule (LGL-021) |
| `metrics.snapshot.run` | product-telemetry | Writes snapshots for one period and definition version (TEL-023) |
| `analytics.purgeOrg` | product-telemetry | Deletes an org's events and per-org snapshots on deletion (TEL-036) |
| `billing.postDuePeriods` | recurring-billing-and-swaps | Posts due rent periods; idempotent per period id (RBS-010..012) |

**Resolutions, Wave 7** (naming conflicts settled while merging the Wave 7 requests):

- **`PLAN_LIMIT` is `PLAN_LIMIT_REACHED`.** workspace-and-team (WSP-045, `member.invite`, `member.acceptInvite`) and privacy-terms-and-data-lifecycle (`org.reopen`) wrote `402 PLAN_LIMIT` with copy `wsp.error.planLimit`. plans-and-subscription defines `402 PLAN_LIMIT_REACHED` (`sub.error.limitReached`) and owns the entitlement check. SUB's name wins; `PLAN_LIMIT` is an alias and is not registered. WSP's limit key `users` is SUB's `staff_users`. The detail fields `key`, `limit`, `used` are kept.
- **Three "blocked" codes, one precedence.** `ORG_LIFECYCLE_BLOCKED` (workspace-and-team: gate class by state, including `closed`), `PLAN_RESTRICTED` (SUB-011: the five growth commands while `custody_safe`) and `ORG_SUSPENDED` (ADM-012: abuse suspension) can all describe a rejected growth command. **Proposed precedence:** a suspended org returns `ORG_SUSPENDED`; else a command on SUB's plan-gate list in `custody_safe` returns `PLAN_RESTRICTED`; else any other class and state block returns `ORG_LIFECYCLE_BLOCKED`. The three stay separate because they carry different detail and different owner copy. `ORG_READ_ONLY` (cto-review §6, mentioned in the ADM text) is not a code: there is no read-only state (D-3), and WSP-OQ-12 settles on `ORG_LIFECYCLE_BLOCKED`. WSP-039 records a suspension as `custody_safe` with reason `suspended`, while SUB's `custody_safe_reason` has no such value (queue). **Settled (amended 2026-12-01, founder-accepted, queue #115):** the precedence above is final (#84); ADM-014 and SUB-011 state it too.
- **Operator plan commands.** `admin.org.extendTrial`, `admin.org.grantComplimentary` and `admin.org.setPlanState` (ADM) call the same domain functions as `platformTrial.extend` and `platformSubscription.setPlan` (SUB). **Proposed:** one handler per function; the `admin.org.*` names are the console entry points and `platform.org.manage` is the console key, `platform.billing.manage` the billing-screen key. Founder to confirm one key (queue). **Settled (amended 2026-12-01, founder-accepted, queue #115):** the four `admin.org.*` plan rows are deleted from the registry; plans-and-subscription owns the plan commands (SUB-008, SUB-047) and `platform.billing.manage` is their key; `platform.org.manage` covers flag and suspend only (#86).
- **`telemetry.record` is `telemetry.site`.** marketing-site-and-free-tools (MKT-046) calls the public site-event endpoint `telemetry.record` and says product-telemetry owns it. TEL names it `telemetry.site`. One command, TEL's name; `telemetry.record` is not registered.
- **LGL public commands are `public-api`.** privacy-terms-and-data-lifecycle wrote `link-api (public)` for `privacyRequest.submit`, `privacyRequest.verify`, `consent.record` and `consent.withdraw`. `link-api` means a capability token (CMD-051), so they are registered as `public-api` (they are anonymous and token-less).
- **System jobs are not commands.** workspace-and-team (`org.lifecycle.transition`), privacy-terms-and-data-lifecycle and product-telemetry asked to register their jobs as commands. They are listed in the system-jobs table instead; CMD-004 covers commands only.
- **`breach.notify` is an operator key.** LGL names the operator permission `breach.notify`. In the platform operator key table it is `platform.breach.notify` (all operator keys carry the `platform.` prefix); the command name stays `breach.notify`.
- **`platform.kitOrder.manage`** (MKT) is an operator key whose owner is ADM, but ADM's key list does not include it. Added to the platform operator key table; ADM to adopt (queue). **Settled (amended 2026-12-01, founder-accepted, queue #115):** platform-admin-and-support adopted the key (ADM-045, ADM-S13) (#90).
- **Maintenance notice name.** ADM `admin.maintenance.announce` queues a `maintenance_planned` notice; platform-operations-and-trust defines `platform_maintenance` (and `platform_incident`) with recipients by `org.settings.manage`. **Proposed:** one notice type, `platform_maintenance`; ADM's `maintenance_planned` is an alias (queue). **Settled (amended 2026-12-01, founder-accepted, queue #115):** one notice type, `platform_maintenance` (#87).
- **`export.get` is `export.status`.** payments-and-tax-invoices (PTI-S09, §5 reads) calls the export-job read `export.get` and labels it existing. The registered read is `export.status`; PTI should use that name (queue). **Settled (amended 2026-12-01, founder-accepted, queue #115):** the registered read is `export.status`.
- **Web route `/unsynced`.** The route `/unsynced` (app-shell §6) is the web route of the Unsynced changes screen (CMD-S02) (amended 2026-12-01, founder-accepted, queue #115).
- **Support actors.** Support actors run existing tenant commands inside the scope allowlist (ADM-020) and add no commands of their own.
- Reused, not new: `INVOICE_EMPTY` (PTI), `RATE_LIMITED`, `UNSUPPORTED_VERSION` (REL), `VALIDATION_FAILED`, `NOT_FOUND`, `INVALID_TRANSITION`, `STALE_STATE`, `OTP_INVALID`, `LINK_INVALID`, `FORBIDDEN` (with `separation_of_duties` and the new detail `solo_eligible: true`, WSP-053).
- **Wave 7 merge status.** After the Wave 7 merge this table has 276 entries (174 existing, 102 added) plus 13 system jobs; the error table below has 130 codes. Not registered, because they are local: `help.diagnostics.compose` (ADM-039) and the existing `outbox.discard`.

### 5.2 Error code registry

Rows from the initial registry come first, then shared codes, then codes added by each spec in Wave 2 to 4 order.

| HTTP | `code` | Meaning | SDK behaviour | Copy key | Owner spec |
|---|---|---|---|---|---|
| 401 | `UNAUTHENTICATED` | Session missing or expired | Re-auth, keep the queue (CMD-019) | `cmd.error.unauthenticated` | commands-and-sync |
| 403 | `FORBIDDEN` | `can()` denied. Detail `reason: separation_of_duties` when the actor proposed the thing they approve | `rejected`; audit logged (CMD-021). With the reason, show `sa.error.selfApproval` | `cmd.error.forbidden` | commands-and-sync |
| 403 | `ORG_MISMATCH` | Envelope org differs from session org | `rejected` | `cmd.error.orgMismatch` | commands-and-sync |
| 409 | `RESERVATION_CONFLICT` | Overlapping reservation (ADR-0001). Response `context: extension` selects the extension copy | `rejected` plus alternatives | `cmd.error.reservationConflict` (context `extension`: `exn.error.conflict`) | commands-and-sync |
| 409 | `STALE_STATE` | The record changed since the client last saw it (also a changed price delta, EXN-009) | `rejected`; discrepancy if it records a fact (CMD-022) | `cmd.error.staleState` | commands-and-sync |
| 409 | `INVALID_TRANSITION` | The state machine forbids it | `rejected`; discrepancy if it records a fact | `cmd.error.invalidTransition` | commands-and-sync |
| 410 | `COMMAND_EXPIRED` | Older than the max offline age | `rejected` (CMD-023) | `cmd.error.commandExpired` | commands-and-sync |
| 422 | `VALIDATION_FAILED` | Schema or field rule failed | `rejected` with field errors | `cmd.error.validationFailed` | commands-and-sync |
| 422 | `IDEMPOTENCY_KEY_REUSED` | Same id, different payload | `rejected` (CMD-011) | `cmd.error.idempotencyKeyReused` | commands-and-sync |
| 426 | `UNSUPPORTED_VERSION` | Old schema version | Prompt for an update (CMD-024) | `cmd.error.unsupportedVersion` | commands-and-sync |
| 429 | `RATE_LIMITED` | Too many requests | Back off (CMD-018, CMD-025) | `cmd.error.rateLimited` | commands-and-sync |
| 409 | `SERIAL_MISMATCH` | Scanned serial is not the expected unit | `rejected` plus "Re-scan" ([golden path](../rental-golden-path/spec.md)) | `cmd.error.serialMismatch` | rental-golden-path |
| 422 | `EVIDENCE_MISSING` | Mandated checklist or evidence absent | `rejected`, listing what is missing | `cmd.error.evidenceMissing` | rental-golden-path |
| 403 | `APPROVAL_REQUIRED` | Needs approval by another authorized user | `rejected` with "Waiting for approval" | `cmd.error.approvalRequired` | smart-actions |
| 404 | `LINK_INVALID` | Link expired, revoked, used or wrong scope | Neutral page, no data | `cmd.error.linkInvalid` | secure-links |
| 422 | `UPLOAD_INCOMPLETE` | Parts missing, or hash mismatch at completion. Detail values `object_missing` and `size_mismatch` (amended 2026-12-01, founder-accepted) | Resume the upload ([evidence](../evidence-video-ai/spec.md)) | `cmd.error.uploadIncomplete` | evidence-video-ai |
| 413 | `MEDIA_LIMIT_EXCEEDED` | Declared size, duration or count over the limit | `rejected` with the limits | `cmd.error.mediaLimitExceeded` | evidence-video-ai |
| 404 | `NOT_FOUND` | Record or route missing, or outside the actor's scope. The body never says which. Shared by every spec | `rejected`; neutral "not available" | `common.notAvailable` (route pages: `shl.notAvailable.body`) | commands-and-sync (shared) |
| 422 | `OTP_INVALID` | Wrong, expired or exhausted one-time code (sign-in, contact verification, link, phone consent). Shared | Show remaining attempts and resend; never reveal the cause | `common.otp.invalid` | commands-and-sync (shared) |
| 410 | `UPLOAD_EXPIRED` | The multipart upload was aborted (expired or by the uploader); the item must be captured again | Mark `upload_expired`, show recovery | `cmd.error.uploadExpired` | evidence-video-ai |
| 409 | `LAST_OWNER` | Would leave the organization without an owner | `rejected` | `wsp.error.lastOwner` | workspace-and-team |
| 409 | `ALREADY_MEMBER` | The email already has a membership | `rejected` with field error | `wsp.error.alreadyMember` | workspace-and-team |
| 410 | `INVITE_INVALID` | Invite expired, revoked or used | `rejected`; offer a new invite request | `wsp.error.inviteInvalid` | workspace-and-team |
| 403 | `INVITE_EMAIL_MISMATCH` | Signed-in email differs from the invited email | `rejected` | `wsp.error.inviteEmailMismatch` | workspace-and-team |
| 409 | `SERIAL_DUPLICATE` | Serial already exists among non-retired units | `rejected` with field error | `cat.error.serialDuplicate` | asset-catalog |
| 409 | `MODEL_DUPLICATE` | Model with the same identity exists | `rejected` with field error | `cat.error.modelDuplicate` | asset-catalog |
| 409 | `ASSET_HAS_RESERVATIONS` | Unit still has active reservations | `rejected` with the reservation list | `cat.error.hasReservations` | asset-catalog |
| 409 | `CONTACT_UNVERIFIED` | No active verified contact version. Shared by customers, links, vendors, notices, conversations | `rejected`; offer verification | `cur.error.contactUnverified` (link pages: `lnk.error.contactUnverified`) | customers |
| 409 | `RECIPIENT_HOLDS_DEVICES` | Recipient still holds devices | `rejected` plus "Propose COLLECT" link | `cur.error.recipientHoldsDevices` | customers |
| 409 | `RECIPIENT_INACTIVE` | Recipient is inactive | `rejected` | `cur.error.recipientInactive` | customers |
| 401 | `LINK_OTP_REQUIRED` | The link needs an OTP grant for this step | Show the OTP step; no data revealed | `lnk.error.otpRequired` | secure-links |
| 409 | `LINK_CONTACT_UNAVAILABLE` | No verified contact to send the link code to | Neutral message; ask the sender | `lnk.error.contactUnavailable` | secure-links |
| 409 | `DUPLICATE_OPEN_ACTION` | An open action of this type already exists for the target | `rejected`; link to the open action | `sa.error.duplicateOpen` | smart-actions |
| 409 | `ACTION_TARGET_INELIGIBLE` | Target not eligible for this action type or step | `rejected` | `sa.error.targetIneligible` | smart-actions |
| 422 | `ASSIGNEE_INELIGIBLE` | Assignee cannot take this action | `rejected` with field error | `sa.error.assigneeIneligible` | smart-actions |
| 409 | `OBSERVATION_EXISTS` | The event already has an observation | `rejected` | `sa.error.observationExists` | smart-actions |
| 422 | `EFFECT_REF_INVALID` | The effect named on `action.complete` does not exist in this organization or does not point at the action's target | `rejected` | `sa.error.effectRefInvalid` | smart-actions |
| 500 | `SCOPE_CHECK_MISSING` | A command declared a deferred scope and its handler never checked it; the transaction was rolled back (a server bug, never a user error) | `rejected`; not stored in `command_log`, so a retry after the fix runs again | `common.error.internal` | commands-and-sync |
| 422 | `TERMS_TEMPLATE_MISSING` | No active terms template when rendering a contract | `rejected`; owner sees where to set it | `gp.error.termsMissing` | rental-golden-path |
| 422 | `ACCESSORY_UNRESOLVED` | A required accessory is neither issued nor waived at `handover.complete` | `rejected`; list the accessories | `gp.error.accessoryUnresolved` | rental-golden-path |
| 409 | `NO_REPLACEMENT_AVAILABLE` | No eligible replacement unit | `rejected` | `svc.error.noReplacement` | service-and-replacement |
| 409 | `REPLACEMENT_UNIT_INELIGIBLE` | Chosen replacement unit is not eligible | `rejected` | `svc.error.unitIneligible` | service-and-replacement |
| 409 | `REPAIR_ASSET_OUT` | Unit is still out with a customer | `rejected` | `svc.error.repairAssetOut` | service-and-replacement |
| 409 | `REPLACEMENT_NOT_ACKNOWLEDGED` | New unit not yet acknowledged | `rejected` | `svc.error.notAcknowledged` | service-and-replacement |
| 409 | `DUPLICATE_VENDOR` | A vendor with the same identity exists | `rejected` with field error | `ven.error.duplicateVendor` | vendors |
| 409 | `VENDOR_INACTIVE` | Vendor is deactivated | `rejected` | `ven.error.vendorInactive` | vendors |
| 409 | `DUPLICATE_OPEN_ASSIGNMENT` | Action already has an open vendor assignment | `rejected` | `ven.error.duplicateOpenAssignment` | vendors |
| 409 | `POLICY_WINDOW_OVERLAP` | Price policy window overlaps another | `rejected` | `rf.error.policyOverlap` | rental-finance |
| 422 | `POLICY_DATE_INVALID` | Policy start or end date not allowed | `rejected` with field error | `rf.error.policyDateInvalid` | rental-finance |
| 422 | `NO_PRICE_POLICY` | No price policy covers the rental dates | `rejected` | `rf.error.noPolicy` | rental-finance |
| 409 | `PRICE_CHANGED` | Price differs from the preview hash | Re-preview, then show the delta (queue #11) | `rf.error.priceChanged` | rental-finance |
| 409 | `DUPLICATE_PAYMENT_REFERENCE` | Payment reference already recorded | `rejected` | `rf.error.duplicateReference` | rental-finance |
| 409 | `OVERPAYMENT_NEEDS_CONFIRMATION` | Payment exceeds the balance and was not confirmed | `rejected`; ask for confirmation | `rf.error.overpayment` | rental-finance |
| 409 | `DEPOSIT_ALREADY_RELEASED` | The line's deposit is already paid out (refund repeated, PRD 5.2 #10) | `rejected`; no entry is posted | `gp.error.depositReleased` | rental-golden-path |
| 409 | `ALREADY_REVERSED` | Entry already reversed | `rejected` | `rf.error.alreadyReversed` | rental-finance |
| 409 | `CHARGE_DUPLICATE_LINK` | Charge is already linked to that source | `rejected` | `rf.error.chargeDuplicateLink` | rental-finance |
| 422 | `CHARGE_LINK_REQUIRED` | Charge needs a linked source | `rejected` with field error | `rf.error.chargeLinkRequired` | rental-finance |
| 422 | `INVOICE_EMPTY` | No billable lines for the invoice | `rejected` | `rf.error.invoiceEmpty` | rental-finance |
| 503 | `AI_UNAVAILABLE` | Provider down, timed out or circuit open. Shared by intake and conversation summaries | `rejected` with "Try again"; manual path offered | `itk.error.aiUnavailable` | ai-intake (shared) |
| 429 | `AI_QUOTA_REACHED` | The org's monthly AI quota is used | `rejected`; owner sees "Open AI settings" | `itk.error.quotaReached` | ai-intake |
| 422 | `AI_LOCALE_BELOW_THRESHOLD` | Text language is not yet `available` for AI intake | `rejected`; no retry | `itk.error.localeBelowThreshold` | ai-intake |
| 409 | `PROPOSAL_STALE` | Proposal not `draft`, expired, or its basis changed | `rejected`; reload, offer edit or manual | `itk.error.proposalStale` | ai-intake |
| 422 | `FACT_NOT_CONFIRMED` | A serial, date or device was not confirmed in the accept | `rejected` with the unconfirmed facts | `itk.error.factNotConfirmed` | ai-intake |
| 409 | `NOTICE_NOT_RETRYABLE` | Notice cannot be retried in its state | `rejected` | `ntf.error.notRetryable` | notifications |
| 409 | `CONTACT_UNDELIVERABLE` | Contact address bounced or is undeliverable | `rejected`; suggest contact change | `ntf.error.contactUndeliverable` | notifications |
| 409 | `RETRY_CAP_REACHED` | Retry limit reached | `rejected` | `ntf.error.retryCap` | notifications |
| 422 | `EXPORT_TOO_LARGE` | Export or history file over the row limit. Shared | `rejected`; narrow the range | `srh.error.exportTooLarge` (Home: `hom.error.exportTooLarge`) | search-and-history (shared with home-and-reports) |
| 410 | `EXPORT_EXPIRED` | Export file expired | `rejected`; offer a new export | `hom.error.exportExpired` | home-and-reports |
| 409 | `EXPORT_NOT_READY` | Export still running | Show progress, retry later | `hom.error.exportNotReady` | home-and-reports |
| 422 | `IMPORT_HAS_ERRORS` | Commit attempted with unresolved row errors | `rejected`; show error report | `onb.error.importHasErrors` | onboarding-and-import |
| 409 | `IMPORT_NOT_REVERTIBLE` | Records changed since commit | `rejected`; show blockers | `onb.error.notRevertible` | onboarding-and-import |
| 422 | `DUPLICATE_SERIAL_IN_FILE` | Same serial twice in the file | `rejected`; list rows | `onb.error.dupSerialInFile` | onboarding-and-import |
| 422 | `IMPORT_FILE_INVALID` | File unreadable or wrong format | `rejected` | `onb.error.fileInvalid` | onboarding-and-import |
| 413 | `IMPORT_TOO_LARGE` | File over the size or row limit | `rejected` with the limits | `onb.error.tooLarge` | onboarding-and-import |
| 409 | `IMPORT_STALE` | Data changed since the dry run | `rejected`; validate again | `onb.error.stale` | onboarding-and-import |
| 409 | `IMPORT_IN_PROGRESS` | Another commit of this import is running | Show progress | `onb.error.inProgress` | onboarding-and-import |
| 409 | `DEMO_EXISTS` | User already has a demo workspace | `rejected` | `onb.error.demoExists` | onboarding-and-import |
| 403 | `DEMO_WORKSPACE_RESTRICTED` | Action not allowed in a demo workspace | `rejected` | `onb.error.demoRestricted` | onboarding-and-import |
| 409 | `ORG_SWITCH_BLOCKED` | Unsynced changes exist; sync or discard before switching organization | `rejected`; open the outbox | `shl.org.switchBlocked` | app-shell |
| 403 | `IP_GATE_CLOSED` | The IP-gated feature flag (receptionist or conversations) is off. Shared by both IP-gated specs | `rejected`; no retry. Wording must be feature-neutral | `avr.error.gateClosed` | ai-voice-receptionist (shared with rental-messaging) |
| 401 | `WEBHOOK_SIGNATURE_INVALID` | Provider signature or timestamp failed (telephony, WhatsApp, Resend) | Webhook only; nothing processed | `avr.error.webhookSignature` | ai-voice-receptionist (shared by all webhooks) |
| 404 | `CALL_NUMBER_UNKNOWN` | Called number maps to no org | Webhook only; neutral message to the caller | `avr.error.numberUnknown` | ai-voice-receptionist |
| 409 | `NUMBER_IN_USE` | Number already connected to another org | `rejected` with field error | `avr.error.numberInUse` | ai-voice-receptionist |
| 422 | `LANGUAGE_NOT_AVAILABLE` | Language AI status is `below_threshold` | `rejected` with field error | `avr.error.languageNotAvailable` | ai-voice-receptionist |
| 410 | `RECORDING_UNAVAILABLE` | Audio purged, declined or recording off | `rejected`; player replaced by reason | `avr.error.recordingUnavailable` | ai-voice-receptionist |
| 403 | `MESSAGING_DISABLED` | Gate open, but messaging is switched off for this org or contact | `rejected` | `msg.error.disabled` | rental-messaging |
| 409 | `CONVERSATION_CLOSED` | Conversation closed (or reopen window over) | `rejected`; offer reopen | `msg.error.closed` | rental-messaging |
| 409 | `WINDOW_CLOSED` | Free-form reply window closed | `rejected`; offer a template | `msg.error.windowClosed` | rental-messaging |
| 409 | `CONSENT_REQUIRED` | No active messaging consent | `rejected`; offer consent request | `msg.error.consentRequired` | rental-messaging |
| 409 | `TEMPLATE_NOT_APPROVED` | Template not approved by the channel | `rejected` | `msg.error.templateNotApproved` | rental-messaging |
| 409 | `TRANSLATION_NOT_REVIEWED` | Translation not reviewed by the sender | `rejected`; open the preview | `msg.error.notReviewed` | rental-messaging |
| 422 | `TRANSLATION_FACTS_MISMATCH` | Back-translation facts differ | `rejected`; show the differences | `msg.error.factsMismatch` | rental-messaging |
| 422 | `SENSITIVE_NEEDS_TEMPLATE` | Sensitive content must use a template | `rejected` | `msg.error.sensitive` | rental-messaging |
| 422 | `PARTICIPANT_INVALID` | Participant not allowed for this subject | `rejected` | `msg.error.participant` | rental-messaging |
| 422 | `ATTACHMENT_REJECTED` | Attachment type or size not allowed | `rejected` | `msg.error.attachment` | rental-messaging |
| 402 | `PLAN_RESTRICTED` | Org is in `custody_safe` ("Limited mode") and the command is on the plan-gate list (SUB-011). Carries `custody_safe_reason`. A signal only; no payment flow is implied | `rejected`; show the plan `DisabledReason` by role (SUB-053); never queue or retry | `sub.error.planRestricted` | plans-and-subscription |
| 402 | `PLAN_LIMIT_REACHED` | A counted resource is at 100% of the plan limit (assets, staff users). Detail `key`, `limit`, `used`. Replaces workspace-and-team's `PLAN_LIMIT` | `rejected`; show the plan `DisabledReason` by role; never queue or retry | `sub.error.limitReached` | plans-and-subscription |
| 402 | `PLAN_FEATURE_UNAVAILABLE` | The plan does not include this feature (for example vendor links) | `rejected`; plan `DisabledReason` by role | `sub.error.featureUnavailable` | plans-and-subscription |
| 422 | `PLAN_NOT_AVAILABLE` | Plan or add-on is not on the current catalogue or offer | `rejected` with field error | `sub.error.planNotAvailable` | plans-and-subscription |
| 409 | `ORDER_ALREADY_OPEN` | The org already has an open plan order | `rejected`; link to the open order | `sub.error.orderOpen` | plans-and-subscription |
| 409 | `FOUNDING_SEATS_FULL` | No founding-offer seat left | `rejected`; show the standard price | `sub.error.seatsFull` | plans-and-subscription |
| 422 | `OFFER_TERMS_NOT_ACCEPTED` | Offer terms were not ticked | `rejected` with field error | `sub.error.termsNotAccepted` | plans-and-subscription |
| 422 | `GSTIN_INVALID` | GSTIN fails the format or state-code check | `rejected` with field error | `sub.error.gstinInvalid` | plans-and-subscription |
| 422 | `INVOICE_TOTALS_MISMATCH` | Recorded Gearlivo invoice lines do not add up to the total (operator) | `rejected` | `sub.error.invoiceTotals` | plans-and-subscription |
| 409 | `INVOICE_NUMBER_DUPLICATE` | Gearlivo invoice number already recorded (operator) | `rejected` | `sub.error.invoiceDuplicate` | plans-and-subscription |
| 409 | `PAYMENT_REFERENCE_DUPLICATE` | Payment reference already recorded against a Gearlivo plan order (operator). Not the same code as `DUPLICATE_PAYMENT_REFERENCE`, which is an operator's own customer payment | `rejected` | `sub.error.paymentDuplicate` | plans-and-subscription |
| 409 | `PAYMENT_ALREADY_REVERSED` | Gearlivo plan payment already reversed (operator). Not the same code as `ALREADY_REVERSED` (rental-finance) | `rejected` | `sub.error.alreadyReversed` | plans-and-subscription |
| 409 | `TRIAL_EXTENSION_LIMIT` | The trial was already extended the maximum number of times (operator) | `rejected` | `sub.error.trialExtensionLimit` | plans-and-subscription |
| 403 | `ORG_LIFECYCLE_BLOCKED` | The command's gate class is not allowed in the org's lifecycle state (WSP-040, WSP-041). Detail `state`, `class`. Used for `closed` and for any class and state block that is not on the SUB plan-gate list | `rejected`; stays visible in the outbox with its reason when queued; `DisabledReason` `wsp.lifecycle.blocked.<state>` | `wsp.error.lifecycleBlocked` | workspace-and-team |
| 428 | `LEGAL_ACCEPTANCE_REQUIRED` | The current Terms (or a DPA) have not been accepted | `rejected`; open the acceptance screen (LGL-S01) | `lgl.error.acceptanceRequired` | privacy-terms-and-data-lifecycle |
| 409 | `ACCOUNT_DELETE_BLOCKED` | The user is the only active owner of an organization that is not closed (LGL-031, WSP-016) | `rejected`; show the blocking organizations | `lgl.error.deleteBlocked` | privacy-terms-and-data-lifecycle |
| 403 | `SUPPORT_GRANT_REQUIRED` | No active support grant for the org (operator) | `rejected`; no retry | `adm.error.grantRequired` | platform-admin-and-support |
| 403 | `SUPPORT_GRANT_EXPIRED` | Grant expired or revoked; also returned mid-session (operator) | Session ends; show the banner | `adm.error.grantExpired` | platform-admin-and-support |
| 403 | `SUPPORT_SCOPE_DENIED` | A support actor used a key outside the scope allowlist (ADM-020) | `rejected`; logged | `adm.error.scopeDenied` | platform-admin-and-support |
| 409 | `GRANT_ALREADY_ACTIVE` | The org already has an active support grant | `rejected` | `adm.error.grantActive` | platform-admin-and-support |
| 403 | `ORG_SUSPENDED` | The action is blocked while the org is suspended for abuse (ADM-012) | `rejected`, with the reason and the support contact | `adm.error.orgSuspended` | platform-admin-and-support |
| 503 | `MAINTENANCE_MODE` | Gearlivo is being updated. Always sent with `Retry-After`. Never read as an unsupported version (REL-019) | Transient (CMD-018): keep the queue, retry after `Retry-After`; "Gearlivo is being updated. Changes you make are kept on this device and sent afterwards." | `ops.error.maintenance` | platform-operations-and-trust |
| 503 | `PUBLIC_SURFACE_CLOSED` | The public site gate (`site.mode`, release record) is closed for this action | `rejected`; page shows the waitlist state | `mkt.error.surfaceClosed` | marketing-site-and-free-tools |
| 409 | `CONSENT_NOTICE_STALE` | The consent notice version in the form is no longer current | `rejected`; reload the form with the new notice | `mkt.error.noticeStale` | marketing-site-and-free-tools |
| 409 | `POOL_EXHAUSTED` | Not enough unclaimed codes in the QR pool (operator) | `rejected` | `mkt.error.poolExhausted` | marketing-site-and-free-tools |
| 409 | `PERIOD_ALREADY_BILLED` | The billing period already has a live charge | `rejected` | `rbs.error.alreadyBilled` | recurring-billing-and-swaps |
| 409 | `PERIOD_NOT_REPOSTABLE` | The period is not in a state that can be reposted (not reversed, or superseded) | `rejected` | `rbs.error.notRepostable` | recurring-billing-and-swaps |
| 409 | `TAX_INVOICING_DISABLED` | The `tax_invoicing` platform flag is off (CA sign-off pending) | `rejected`; no retry | `pti.error.disabled` | payments-and-tax-invoices |
| 409 | `E_INVOICE_APPLIES` | The org answered that e-invoicing applies; Gearlivo's PDF is not the final invoice | `rejected`; explain | `pti.error.eInvoice` | payments-and-tax-invoices |
| 422 | `TAX_PROFILE_INCOMPLETE` | The org tax profile is missing a required field | `rejected`; link to Settings | `pti.error.profileIncomplete` | payments-and-tax-invoices |
| 422 | `TAX_RULE_MISSING` | No tax rule covers the charge on its date | `rejected`; link to the rules | `pti.error.ruleMissing` | payments-and-tax-invoices |
| 409 | `TAX_RULE_OVERLAP` | Tax rule window overlaps another | `rejected` | `pti.error.ruleOverlap` | payments-and-tax-invoices |
| 422 | `PLACE_OF_SUPPLY_REQUIRED` | Place of supply cannot be derived and was not given | `rejected` with field error | `pti.error.placeRequired` | payments-and-tax-invoices |
| 409 | `CHARGE_ALREADY_INVOICED` | The charge is already on a tax invoice. Also returned by `charge.reverse`, `reverseRentCharges` and `rental.cancel` ("issue a credit note first") | `rejected` | `pti.error.alreadyInvoiced` | payments-and-tax-invoices |
| 409 | `DRAFT_ALREADY_ISSUED` | The draft invoice was already issued as a tax invoice | `rejected`; open the tax invoice | `pti.error.draftIssued` | payments-and-tax-invoices |
| 422 | `CREDIT_EXCEEDS_INVOICE` | Credit note total exceeds the invoice's uncredited amount | `rejected` with field error | `pti.error.creditExceeds` | payments-and-tax-invoices |
| 409 | `SERIES_EXHAUSTED` | The numbering series has no number left | `rejected` | `pti.error.seriesExhausted` | payments-and-tax-invoices |
| 409 | `SERIES_RETIRED` | The numbering series is retired | `rejected` | `pti.error.seriesRetired` | payments-and-tax-invoices |

Feature specs register new codes in this table before using them. English messages are in the copy table (§6.5); copy for codes with a feature prefix lives in the owning spec's copy table.

**Resolutions:**

- `NOT_FOUND` (404) is shared by every spec. One copy key, `common.notAvailable`, replaces `srh.error.notFound`; `shl.notAvailable.body` stays as the body of the app-shell route page. The response never says whether the record is missing or out of scope.
- `OTP_INVALID` (422) is shared by workspace-and-team, customers, secure-links and rental-messaging. One copy key, `common.otp.invalid`, replaces `wsp.error.codeInvalid` and `lnk.error.otpInvalid`; the link bundle already loads `common.`.
- `CONTACT_UNVERIFIED` is `409`. secure-links wrote `422`; customers owns the code, so `409` wins. Link pages show `lnk.error.contactUnverified` because the link bundle does not load `cur.`.
- `IP_GATE_CLOSED` (403) is shared by ai-voice-receptionist and rental-messaging for the global feature flag. `MESSAGING_DISABLED` stays for "gate open, messaging off for this org or contact". **Proposed change in rental-messaging:** where `messaging.settings.update` returns `MESSAGING_DISABLED` for "gate not passed", return `IP_GATE_CLOSED`.
- `AI_UNAVAILABLE` (503) is shared by ai-intake and rental-messaging (`conversation.summarise`); `msg.error.aiUnavailable` is dropped in favour of `itk.error.aiUnavailable`.
- `WEBHOOK_SIGNATURE_INVALID` (401) applies to every `inbound-webhook` entry, not only telephony.
- `EXPORT_TOO_LARGE` (422) is shared by search-and-history and home-and-reports with two copy keys, because the advice differs.
- `UPLOAD_EXPIRED` is new (evidence-video-ai) and replaces overloading `UPLOAD_INCOMPLETE` for aborted uploads.
- A rejection may carry an `extensions` object in its problem body (added with S2-T6, 2026-12-18; stored with the rejection, so a replay returns it). `RESERVATION_CONFLICT`: `conflicts[]` (line, unit, conflicting rental and dates, up to 5 `alternatives` each); `PRICE_CHANGED`: `preview` and `delta_paise`; `APPROVAL_REQUIRED`: `proposal_id`; `FORBIDDEN` for a refused self-approval: `reason` and `solo_eligible`. No new code: rows for these three codes are listed above.
- `EXTENSION_CONFLICT` is deliberately not a code: the exclusion violation is `RESERVATION_CONFLICT`, with `context: extension` selecting `exn.error.conflict`.
- `POSSIBLE_DUPLICATE` is a warning in a successful `customer.create` result, not an error.
- `FORBIDDEN` with detail `reason: separation_of_duties` (smart-actions, rental-finance, extensions, vendors) uses `sa.error.selfApproval`; it is not a separate code.
- **Wave 7 additions.** 38 codes were added (plans-and-subscription 13, workspace-and-team 1, privacy-terms-and-data-lifecycle 2, platform-admin-and-support 5, platform-operations-and-trust 1, marketing-site-and-free-tools 3, recurring-billing-and-swaps 2, payments-and-tax-invoices 11). `PLAN_LIMIT` (workspace-and-team) is an alias of `PLAN_LIMIT_REACHED`; see the Wave 7 resolutions under §5.1 for the precedence between `ORG_LIFECYCLE_BLOCKED`, `PLAN_RESTRICTED` and `ORG_SUSPENDED`. No other duplicate code was found.
- `PAYMENT_REFERENCE_DUPLICATE` and `PAYMENT_ALREADY_REVERSED` (Gearlivo's own plan payments, operator only) are deliberately different codes from `DUPLICATE_PAYMENT_REFERENCE` and `ALREADY_REVERSED` (an operator's customer payments, rental-finance). The two domains never share a handler.
- `MAINTENANCE_MODE` (503) is transient and is never an unsupported version; the update check keeps `UNSUPPORTED_VERSION` (426) for real version failures (REL-019).
- The 402 codes `PLAN_RESTRICTED`, `PLAN_LIMIT_REACHED` and `PLAN_FEATURE_UNAVAILABLE` are signals only; no payment flow is implied (SUB-OQ-20).

### 5.x Registry ownership and additions

This spec **owns** the §5.1 path registry and the §5.2 error code registry. Other specs do not edit them directly; they **request additions** in their own §5.x (command type with path; error code with HTTP status and copy key; permission key), and the integrator merges the request here and adds the `cmd.error.*` copy row. A code without a copy key is not accepted into the registry. This spec requests no additions of its own beyond the copy keys above.

**Merge status (Wave 7, 2026-10-29).** The registries above include every command and error code named in the §5 and §5.x of all full specs (276 commands, routes and reads plus 13 system jobs; 130 error codes). Wave 5 had 174 and 92. Not covered here, because they live in other files: permission keys (workspace-and-team Appendix A), vocabulary enums, and the per-spec copy rows for feature-prefixed error keys. Requests still open against other specs are tracked in `docs/specs/INTEGRATION-QUEUE.md`.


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
| CMD-S02 | Waiting to send (outbox; was "Unsynced changes") | M | More → "Waiting to send" | all (own items) | Open an item | More tab (badge), banner link, sign-out dialog, sync pill, Today "Fix first" row (amended 2026-10-30, design; founder-accepted) | CMD-037, 038, 040, 041, 045, 054 |
| CMD-S03 | Change not accepted (detail; was "Rejected command detail") | M | Outbox → item | all (own items) | Edit and resubmit (v1.x); "Open the job" in v1 (CMD-052) | Outbox row | CMD-015, 039, 042, 043, 052, 053 |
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

**CMD-S02 Waiting to send.** *Content priority:* 1 not-accepted count and items ("Not accepted"), 2 queued items ("Waiting to sync") grouped by record, 3 uploads section (owned by evidence spec), 4 held-by-another-user count, 5 last-synced time. *Entry points:* More, the sync pill and the Today "Fix first" row (CMD-054). *Primary action:* open an item. *Secondary:* "Sync now" (only while online and the queue is non-empty). *Layout (mobile):* single column `RecordList`, sticky section headers, one row per command (type label, record name, age, `StatusChip`). *Data:* `useOutbox()` returning `{needsAttention[], waiting[], heldCount, uploads}` (selector over `command_queue`); no direct sync-engine import (CMD-033).

```
+------------------------------------------+
| <  Waiting to send                       |
+------------------------------------------+
| [!] Offline: you can scan, hand over...  |   OfflineBanner
+------------------------------------------+
| Not accepted (1)                         |
| Dell XPS 15 · SN 4F7K2                   |
|  Return scanned in          Saved 2h ago |
|  [x Not accepted: rental cancelled]   >  |
+------------------------------------------+
| Waiting to sync (3)                      |
| Dell XPS 15 · SN 4F7K2                   |
|  Condition recorded         Saved 3h ago |
|  [~ Saved on this phone]                 |
| Rental R-0142 · Acme Studios             |
|  Handover completed         Saved 40m ago|
|  [~ Saved on this phone]                 |
|  Inspection recorded        Saved 12m ago|
|  [~ Saved on this phone]                 |
+------------------------------------------+
| UPLOADS  (evidence-video-ai)             |
+------------------------------------------+
| 1 change from another user is held on    |
| this device.                             |
+------------------------------------------+
| Tabs:  Home  Rentals  Assets  [More (4)] |
+------------------------------------------+
```

**CMD-S03 Change not accepted.** In v1 the primary action is "Open the job" (CMD-052); "Edit and resubmit" arrives with CMD-042 (v1.x). *Content priority:* 1 reason (registry copy for the code), 2 what was attempted (command label, record, saved time), 3 the user's own payload summary (read-only), 4 next steps. *Primary action:* "Edit and resubmit" (CMD-042). *Secondary:* "Discard" (`ConfirmDangerous`, CMD-043). *Layout:* full screen detail on mobile, using `DetailLayout` with `PrimaryActionBar`. If the record is gone or out of scope: only "Discard" (CMD-039). `RESERVATION_CONFLICT` shows `ConflictAlternatives` per its feature spec; `VALIDATION_FAILED` lists fields. *Data:* `useCommand(commandId)`; reopens the source form through the feature spec's prefill entry.

```
+------------------------------------------+
| <  Change not accepted                   |
+------------------------------------------+
| [x] Not accepted                         |
|  This rental was cancelled, so the       |
|  return can't be recorded. Operations    |
|  has been told about the device.         |
|                                          |
| What you did                             |
|  Return scanned in                       |
|  Dell XPS 15 · SN 4F7K2                  |
|  Rental R-0142 · Acme Studios            |
|  Saved on this phone 2h ago              |
|                                          |
| What you entered                         |
|  Condition: B   Accessories: 2 of 2      |
+------------------------------------------+
| [ Open the job ]  (primary in v1; v1.x:  |
|   Edit and resubmit)                     |
| [ Remove from phone ]  (danger, outline) |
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
| CMD-S03 | `LoadingSkeleton` | n/a | n/a | detail per 6.2 (v1 primary `rejected.action.open`) | n/a | works (local data) | n/a | n/a (not shown for queued) | n/a | reason = §5.2 key of the code | `RESERVATION_CONFLICT` → alternatives | n/a | Edit hidden when record gone (`outbox.recordGone`) | `outbox.error.title` |
| CMD-S04 | n/a | section hidden at 0 | n/a | `held.title/body` | n/a | works | n/a | n/a | n/a | n/a | n/a | non-owner: `held.ownerOnly`, no action | Discard disabled for non-owner | `outbox.error.title` |
| CMD-S05 | n/a | n/a | n/a | `banner.offline` | n/a | the banner itself | n/a | link shows queued count | `banner.synced` (2 s) | link shows needs-attention count | n/a | n/a | n/a | n/a |
| CMD-S06 | spinner in "Sign in" | n/a | n/a | `reauth.*` | n/a | "Sign in" disabled → `disabled.needsConnection` | n/a | count of queued shown | closes on success | `error.unauthenticated` on failure | other account → `reauth.wrongUser` | n/a | n/a | `error.unknown` |
| CMD-S07 | n/a | n/a | n/a | `update.*` | n/a | store link still works | n/a | count of saved changes shown | n/a | n/a | n/a | n/a | n/a | `error.unsupportedVersion` |
| CMD-S08 | n/a | n/a | n/a | `signout.*` | n/a | "Sync now" disabled → `disabled.needsConnection` | "Sync now" shows `status.pending.saving` | count shown | auto-closes to plain sign-out at 0 | rejected count shown separately | n/a | n/a | n/a | `error.unknown` |
| CMD-S09 | `indicator.syncing` | n/a | n/a | `indicator.online` | n/a | `indicator.offline` | `indicator.syncing` | n/a | `indicator.online` | `indicator.attention` | n/a | n/a | n/a | `indicator.reconnecting` |

### 6.5 Copy

Rules: sentence case; state only verified facts ("Saved on this phone" never says "sent"); no string concatenation; plan for 40% text expansion (Indian languages, H-24). Plurals use ICU. Max length counts English characters.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `cmd.status.pending.reserving` | Reserving… | Chip while an online-only reserve waits | 16 | none |
| `cmd.status.pending.saving` | Saving… | Chip, generic online wait | 16 | none |
| `cmd.status.queued` | Saved on this phone | Chip; means not yet accepted. The one queued wording everywhere (DSC-22); queued exists only in the phone app (amended 2026-10-30, design; founder-accepted) | 32 | none |
| `cmd.status.synced` | Synced | Chip; server committed and replica has the rows | 12 | none |
| `cmd.status.rejected` | Not accepted: {reason} | Chip; reason is a short §5.2 label. Founder ruling: "Not accepted" replaces "Rejected" in user-facing copy (amended 2026-10-30, design; founder-accepted) | 40 | `{reason}` |
| `cmd.disabled.needsConnection` | Needs connection | Reason on any disabled online-only action | 20 | none |
| `cmd.banner.offline` | Offline: you can scan, hand over, return and inspect, and photos are saved. Reservations, approvals and payments need connection. | Offline banner; adds returns and photos (amended 2026-10-30, design; founder-accepted) | 140 | none |
| `cmd.banner.backOnline` | Back online. Syncing {count, plural, one {# change} other {# changes}}… | Shown while the queue drains | 50 | `{count}` plural |
| `cmd.banner.synced` | All changes synced | Brief confirmation | 24 | none |
| `cmd.stale.label` | Last updated {relativeTime} | `StaleLabel`; relative time from locale helper | 36 | `{relativeTime}` |
| `cmd.outbox.title` | Waiting to send | Screen title and More-tab row (amended 2026-10-30, design; founder-accepted) | 24 | none |
| `cmd.outbox.needsAttention` | Not accepted | Section header for rejected items, sentence case (amended 2026-10-30, design; founder-accepted) | 20 | none |
| `cmd.outbox.waiting` | Waiting to sync | Section header for queued items | 20 | none |
| `cmd.outbox.age` | Saved {age} | Row age; `{age}` is relative ("2h ago") | 24 | `{age}` |
| `cmd.outbox.justNow` | Just now | Age when clock offset is unknown (CMD-038) | 12 | none |
| `cmd.outbox.empty.title` | Everything is synced | Empty state title | 28 | none |
| `cmd.outbox.empty.body` | Changes you make offline show up here until the server has recorded them. | Empty state body | 90 | none |
| `cmd.outbox.recordGone` | This record is no longer available to you. | Shown instead of record data (CMD-039) | 56 | none |
| `cmd.outbox.error.title` | Couldn't load unsynced changes | `ErrorState` title; retry button "Try again" | 40 | none |
| `cmd.badge.a11y` | Unsynced changes, {count, plural, one {# waiting} other {# waiting}} | More-tab accessibility label | 48 | `{count}` plural |
| `cmd.badge.a11yAttention` | Unsynced changes, {count, plural, one {# waiting} other {# waiting}}, {attention} need attention | Label when some are rejected | 72 | `{count}` plural, `{attention}` |
| `cmd.rejected.title` | Change not accepted | CMD-S03 title (consequence of the "Not accepted" ruling) (amended 2026-10-30, design; founder-accepted) | 24 | none |
| `cmd.rejected.whatYouDid` | What you did | Section label | 20 | none |
| `cmd.rejected.whatYouEntered` | What you entered | Section label | 20 | none |
| `cmd.rejected.action.edit` | Edit and resubmit | Primary action | 20 | none |
| `cmd.rejected.action.discard` | Remove from phone | Danger action; removes only the local queue item (amended 2026-10-30, design; founder-accepted) | 20 | none |
| `cmd.rejected.action.open` | Open the job | Primary in v1 while CMD-042 is v1.x; navigation only (CMD-052) (amended 2026-10-30, design; founder-accepted) | 16 | none |
| `cmd.discard.title` | Remove this change from the phone? | `ConfirmDangerous` title (consequence of the "Remove from phone" label) (amended 2026-10-30, design; founder-accepted) | 40 | none |
| `cmd.discard.body` | {commandLabel} for {recordName} will be removed from this device and won't be recorded. | Confirmation body | 100 | `{commandLabel}`, `{recordName}` |
| `cmd.discard.bodyFact` | {commandLabel} for {recordName} will be removed from this phone. The office already has a record of {unit} to check. | Used for a physical-fact command whose rejection created a discrepancy: the problem body carries `discrepancy_id` (CMD-043, CMD-053) (amended 2026-10-30, design; founder-accepted) | 130 | `{commandLabel}`, `{recordName}`, `{unit}` |
| `cmd.discard.bodyFactNone` | {commandLabel} for {recordName} will be removed from this phone. The physical event it describes won't be recorded. | Used for a physical-fact command whose rejection created no discrepancy (no `discrepancy_id`); the earlier wording kept for the case where it is true (amended 2026-10-30, design; founder-accepted) | 130 | `{commandLabel}`, `{recordName}` |
| `cmd.discard.confirm` | Remove from phone | Confirm button (amended 2026-10-30, design; founder-accepted) | 20 | none |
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
| `cmd.announce.queued` | {commandLabel} saved on this phone | Live region (consequence of DSC-22) (amended 2026-10-30, design; founder-accepted) | 60 | `{commandLabel}` |
| `cmd.announce.synced` | {commandLabel} synced | Live region | 40 | `{commandLabel}` |
| `cmd.announce.rejected` | {commandLabel} not accepted: {reason} | Live region (consequence of the "Not accepted" ruling) (amended 2026-10-30, design; founder-accepted) | 80 | `{commandLabel}`, `{reason}` |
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
| `cmd.error.uploadExpired` | This upload expired. Capture the item again. | `UPLOAD_EXPIRED` | 52 | none |

### 6.6 Accessibility checklist

Applies to every screen CMD-S01…S09 unless a line says otherwise. Per screen specifics:

- [ ] **CMD-S01:** accessible name is the full label (not the icon); status change announced politely (CMD-036); icon + text, never colour alone.
- [ ] **CMD-S02:** focus order is banner, Needs attention, Waiting, Uploads, Held; rows are single focus targets with a name like "Return scanned in, Dell XPS 15, saved 2 hours ago, rejected"; touch targets ≥ 48dp; list virtualisation keeps item counts exposed ("item 3 of 200").
- [ ] **CMD-S03:** focus lands on the reason heading; the primary ("Open the job" in v1, "Edit and resubmit" from v1.x) first in focus order, "Remove from phone" last; destructive action is separated by space and uses danger colour plus text.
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
| CMT-008 | integration | **Given** an instrumented server **when** a command is processed **then** the pipeline steps run in the CMD-008 order, verified by trace spans; **given** a command a rule rejects **when** the same `command_id` and payload are sent again **then** the stored rejection is returned and `command_log` holds one row, written after the rolled-back transaction (amended 2026-12-03, founder, walking-skeleton spike). | CMD-008 |
| CMT-009 | integration | **Given** a command whose outbox insert fails **when** it is processed **then** no business row, outbox row or `command_log` row from it exists. | CMD-009 |
| CMT-010 | integration | **Given** a committed command **when** the same `command_id` and payload are sent again **then** the stored result returns and row counts are unchanged. | CMD-010 |
| CMT-011 | integration | **Given** a committed command **when** the same `command_id` is sent with a different payload **then** `422 IDEMPOTENCY_KEY_REUSED` returns and nothing executes. | CMD-011 |
| CMT-012 | integration | **Given** two parallel requests with the same `command_id` **when** both are processed **then** exactly one commit occurs, and both responses carry the same result. | CMD-012, §5.2 "Offline handover submitted twice" |
| CMT-013 | integration | **Given** the retention job **when** it runs **then** no `command_log` entry younger than max offline age + 7 days is deleted. **Amended 2026-10-29, Wave 7:** an entry older than max offline age + 7 days has its payload deleted and its stub (type, ids, actor, time, status) kept; a stub older than 12 months is deleted; a retried command whose payload is gone but whose stub remains still returns the stored status and writes nothing. | CMD-013 |
| CMT-014 | integration | **Given** an offline-capable command **when** the server commits it but the replica has not yet received the rows **then** the status stays `queued`; it becomes `synced` only after the rows arrive. | CMD-014 |
| CMT-015 | e2e-mobile | **Given** a rejected command **when** the user opens the outbox **then** it is listed with reason, "Edit and resubmit" (v1.x) and "Remove from phone", and it remains after an app restart. | CMD-015 |
| CMT-016 | e2e-mobile | **Given** a queued handover **when** the asset page is viewed **then** custody shows the last confirmed custodian plus "Handover queued", not the new custodian. | CMD-016 |
| CMT-017 | integration | **Given** each error in §5.2 **when** it is triggered **then** the response is problem+json with the registry `code`. | CMD-017 |
| CMT-018 | integration | **Given** 3 queued commands and a server returning 503 twice **when** connectivity returns **then** commands upload in creation order with increasing backoff, and a 422 response is not retried; **given** an upload that returns 401 **when** it is processed **then** one token refresh and one retry happen and the command is not marked rejected; **given** the refresh fails **then** the user is asked to sign in again and the commands stay queued (amended 2026-12-03, founder, walking-skeleton spike). | CMD-018, CMD-025 |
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
| CMT-029 | e2e-mobile | **Given** 2 unsynced commands **when** the user signs out **then** a blocking warning appears; after confirmation, the local DB and queue are deleted; **then** a scan of the raw database, `-wal` and `-shm` files (mobile) and the OPFS files (web) finds none of org A's ids or serials and no session credential, and the same scan with org A's data still present (positive control) does find them (amended 2026-12-03, founder, walking-skeleton spike). | CMD-029 |
| CMT-030 | integration | **Given** the mobile app's database file **when** it is read without the key **then** its contents are unreadable. | CMD-030 |
| CMT-031 | integration | **Given** a session active in org A **when** a command declares `org_id` = B **then** `ORG_MISMATCH` is returned and nothing executes. | CMD-031 |
| CMT-032 | integration | **Given** a handler bug that omits the `org_id` filter **when** it queries **then** RLS still returns only the session org's rows (tenancy suite, table by table). | CMD-032 |
| CMT-033 | unit | **Given** the monorepo **when** lint runs **then** no file under screens/selectors imports the sync engine package directly. | CMD-033 |
| CMT-034 | a11y | **Given** each of the four statuses **when** `StatusChip` renders on web and mobile **then** an icon and the `cmd.status.*` text are present, the accessible name equals the label, and the chip stays distinguishable in a greyscale screenshot. | CMD-034 |
| CMT-035 | e2e-mobile | **Given** a rental last refreshed 11 minutes ago (threshold 10) **when** the device is offline and the rental opens **then** `StaleLabel` "Last updated 11 minutes ago" shows; at 9 minutes it does not; online it never shows. | CMD-035 |
| CMT-036 | a11y | **Given** a screen reader and a queued command **when** it becomes `synced` **then** one polite announcement "…synced" is made; **when** three commands sync within 1 s **then** one merged "3 changes synced" announcement is made and focus does not move. | CMD-036 |
| CMT-037 | e2e-mobile | **Given** 1 rejected and 4 queued commands across 3 records **when** the outbox opens **then** rejected is under "Not accepted" (`cmd.outbox.needsAttention`), queued under "Waiting to sync", groups ordered by oldest item, and items inside a group in creation order. | CMD-037 |
| CMT-038 | unit | **Given** a device clock 2 hours ahead and 2 hours behind the server `Date` header **when** ages render **then** they match server time, none is negative or in the future, and with unknown offset a future item shows "Just now". | CMD-038 |
| CMT-039 | e2e-mobile | **Given** a rejected item whose rental the user can no longer read **when** its detail opens **then** only type, age and reason show, no record data is rendered, and "Discard" is the only action. | CMD-039 |
| CMT-040 | e2e-mobile | **Given** 250 queued items on the reference Android device **when** the outbox opens and scrolls **then** first render ≤ 500 ms, scroll holds 60 fps, and one item changing status re-renders only its row. | CMD-040 |
| CMT-041 | e2e-mobile | **Given** 2 queued and 1 rejected command and no network **when** the app is force-killed and cold-started **then** the outbox, statuses and the More-tab badge (3) show before any network call completes. | CMD-041, CMD-014 |
| CMT-042 | e2e-mobile | **Given** a rejected `handover.complete` **when** the user taps "Edit and resubmit" **then** the handover form opens prefilled with the rejected payload; submitting queues a command with a new `command_id`, and only then is the rejected item removed; killing the app mid-submit leaves the rejected item intact. | CMD-042 |
| CMT-043 | e2e-mobile | **Given** a rejected physical-fact command **when** the user taps "Remove from phone" **then** `ConfirmDangerous` names the command and record and states, per CMT-053, either the office record or that the fact won't be recorded; cancelling keeps the item; confirming removes it. | CMD-043 |
| CMT-044 | e2e-web | **Given** the web admin **when** the network is cut, restored, a command is in flight and one is rejected **then** the top-bar indicator shows `offline`, `reconnecting`, `syncing` and `needs attention` in turn, each with icon and text, and its accessible name includes the counts. | CMD-044 |
| CMT-045 | a11y | **Given** 3 queued and 1 rejected command **when** the More tab renders **then** the badge shows 4, its accessibility label reads "Unsynced changes, 4 waiting, 1 need attention", 120 items show "99+", and 0 hides it. | CMD-045 |
| CMT-046 | e2e-mobile | **Given** user A's commands held on a device **when** user B (non-owner) and then an owner open the outbox **then** B sees the count and explanation only, the owner additionally sees "Discard held changes" behind `ConfirmDangerous`, and no type, record or payload of A is present in the UI tree. | CMD-046, CMD-020 |
| CMT-047 | e2e-mobile | **Given** the device goes offline **when** any screen is open **then** `OfflineBanner` shows without blocking input; **when** connectivity returns with 3 queued commands **then** "Back online. Syncing 3 changes…" shows and dismisses once the queue is empty. | CMD-047 |
| CMT-048 | e2e-mobile | **Given** queued commands and an expired session **when** the server returns 401 **then** the re-auth sheet opens over the current screen with the user's email and the count; signing in as another account keeps the sheet open and shows the held rule; signing in as the same user uploads the queue. | CMD-048, CMD-019 |
| CMT-049 | e2e-mobile | **Given** a command at an unsupported `schema_version` **when** the server returns 426 **then** the blocking update screen shows with the saved-changes count and "Update app", offers no discard, and the queue is intact after relaunch. | CMD-049, CMD-024 |
| CMT-050 | e2e-mobile | **Given** 2 unsynced commands **when** the user signs out offline **then** "Sync now" is disabled with "Needs connection"; "Sign out and discard" opens a second confirmation repeating "2 changes"; confirming deletes the local DB files and the secure-storage session (amended 2026-12-03, founder, walking-skeleton spike). | CMD-050, CMD-029 |
| CMT-051 | integration | **Given** the registry in `packages/contracts` **when** the build runs **then** it fails for a command type with zero or two path kinds or a kind outside the five defined; **given** each `inbound-webhook` route **when** a request with a bad or missing signature arrives **then** `401 WEBHOOK_SIGNATURE_INVALID` returns and nothing is processed; **when** a validly signed event with the same provider event id arrives twice **then** its effect is applied once. | CMD-051, CMD-004 |
| CMT-052 | e2e-mobile | **Given** a not-accepted command whose job is open and in scope, and CMD-042 not shipped **when** the detail opens **then** the primary is "Open the job", tapping it opens SA-S02 with no command sent and the queue item unchanged, "Remove from phone" is the only secondary, redoing the step queues a new command (new `command_id`) and only then is the old item removed (killing the app in between leaves it intact); **given** the job is closed or out of scope **then** only "Remove from phone" shows. (2026-10-30, design; founder-accepted) | CMD-052, CMD-039, CMD-015 |
| CMT-053 | integration | **Given** an offline `return.scanIn` rejected with `INVALID_TRANSITION` (a custody discrepancy is created, CMD-022) and a rejected `handover.scanOut` that fails `FORBIDDEN` **when** each problem response is read **then** the first carries `discrepancy_id` and nothing else new, the second omits it; **when** each is discarded **then** the first dialog says "The office already has a record of {unit} to check" and the second "The physical event it describes won't be recorded"; cancelling keeps each item and confirming removes only the local item. (2026-10-30, design; founder-accepted) | CMD-053, CMD-043, CMD-022 |
| CMT-054 | e2e-mobile | **Given** one not-accepted and three queued commands **when** the outbox is opened from More, from the sync pill and from the Today "Fix first" row **then** it is the same screen titled "Waiting to send", the section headers read "Not accepted" and "Waiting to sync" in sentence case (no capitals), chips read "Saved on this phone" and "Not accepted: {reason}", and a copy lint finds no "Rejected" or "Queued: saved on this device" in any `cmd.` string or wireframe. (2026-10-30, design; founder-accepted) | CMD-054, CMD-037, CMD-034 |
| CMT-055 | integration | **Given** a signed-in device **when** the local database, its `-wal` and `-shm` files (mobile) and the OPFS files (web) are scanned raw **then** the session credential is not found, and a positive control (a known marker written to the database) is found; the credential is read only from Keystore, Keychain or the HttpOnly cookie (amended 2026-12-03, founder, walking-skeleton spike). | CMD-055 |
| CMT-056 | integration | **Given** a signed-in user **when** they sign out online **then** the server session is ended and the old credential gets 401; **given** they sign out offline **then** no credential remains on the device and the server session ends at expiry (WSP-029) (amended 2026-12-03, founder, walking-skeleton spike). | CMD-056 |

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
| CMD-OQ-09 | When a user signs out offline, how does the server session end, given the credential is deleted on the device (CMD-029, CMD-056)? | It ends at inactivity expiry (WSP-029, length pending WSP-OQ-03); no revoke-only credential is kept | |

## 9. Traceability

All 56 requirements (CMD-001…056) map to at least one test (CMT-001…056); the Wave 7 amended CMD-013 by CMT-013; the 2026-12-03 spike amendments: CMD-008 by CMT-008, CMD-018 by CMT-018, CMD-029 by CMT-029, CMD-050 by CMT-050, CMD-055 by CMT-055, CMD-056 by CMT-056. Amended 2026-10-30 (design; founder-accepted): CMD-052 by CMT-052, CMD-053 by CMT-053, CMD-054 by CMT-054; the amended CMD-015 by CMT-015 and CMT-052, CMD-037 by CMT-037 and CMT-054, CMD-043 by CMT-043 and CMT-053. Every test proves at least one requirement. No requirement is *verified by review* only. Every screen ID (CMD-S01…S09) appears in §6.3, §6.4, §6.6, §6.7 and §6.8. Screen-to-requirement mapping is in §6.1.
