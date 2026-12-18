# Search & history — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-28
- **Amended:** Wave 7 integration 2026-10-29: SRH-OQ-10 answered by the single retention schedule (conflict C6). No requirement changed.
- **Amended (design):** 2026-10-30, from [spec-change-list](../../design/spec-change-list.md) row SC-SRH-01 (research F5; app-shell SHC-05 keyboard model): the palette opens with Recent records before typing, and scan bursts land here as a lookup. Changed requirements are marked "(amended 2026-10-30, design)"; new requirements SRH-046 and SRH-047 carry the tag `v1.x` (the palette's slice); new tests are SRT-053 and SRT-054. No new command, error code or permission key. Status stays Draft.
- **Amended (slice audit):** 2026-12-01 (queue #109 follow-up): tags checked against the v1 cut ([launch-scope §7.1](../../strategy/launch-scope.md#71-what-is-in-what-is-manual-what-waits): server search by serial, business ID or customer, and a read-only History tab, in v1; local FTS, Indic search and history export in v1.x). No requirement tag moved: the event log and History tab (SRH-024…035, SRH-043, SRH-044) are already v1, and local search, older-event paging and export are already v1.x. A slice note was added to §7, and SRH-OQ-11 (where the v1 server search lives) and SRH-OQ-12 (audit-log screen) were added. No behaviour changed. Status stays Draft.
- **PRD IDs owned:** FND-05, FND-06
- **PRD IDs contributed:** §3.4 (every detail page answers "history"), §5.1 #3 and #9 (custody and money are append-only; reversals are shown, never edits), §9.2 (tenant isolation, role-scoped reads), §9.4 (auditability)
- **§5.2 scenarios tested:** none directly. SRT tests reuse #3 (wrong serial) and #10 (repeated deposit refund) only to prove that the history shows the right events and the reversals.
- **Research:** [`docs/research/search-and-history.md`](../../research/search-and-history.md), non-overlap verdict CLEAR
- **ADRs:** no architecture impact. The index lives inside the local SQLite of [0004](../../architecture/adr/0004-sync-powersync-and-write-paths.md) and [0007](../../architecture/adr/0007-clients-and-sdk.md); read scope is [0006](../../architecture/adr/0006-identity-authorization-tenancy.md); languages follow [0016](../../architecture/adr/0016-i18n-and-content.md) (Proposed). FTS5 availability in both SQLite builds is checked by SRH-OQ-02.
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md), [workspace-and-team](../workspace-and-team/spec.md)
- **Aligns with (emit history events):** [asset-catalog](../asset-catalog/spec.md), [customers](../customers/spec.md), [smart-actions](../smart-actions/spec.md), [rental-golden-path](../rental-golden-path/spec.md), [rental-finance](../rental-finance/spec.md), [vendors](../vendors/spec.md), [extensions](../extensions/spec.md), [service-and-replacement](../service-and-replacement/spec.md), [evidence-video-ai](../evidence-video-ai/spec.md)
- **Platforms:**
  - Web admin: ⌘K palette, History tab, export, workspace audit log.
  - Mobile: search screen, History section.
- **Prefixes:** requirements `SRH-` · tests `SRT-` · screens `SRH-S` · open questions `SRH-OQ-` · copy namespace `srh.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary (states, roles, composites, command names): [_vocabulary.md](../_vocabulary.md). New enum values are proposed in §5.z, not used as if accepted. Reserved command name `history.fetchOlder` comes from vocabulary §13.

## 1. Job to be done

An operations lead at a 300-laptop rental business types "8H2K" (half a serial read off a label, with a space in the middle) or "venkatesh" (a customer contact whose name is saved in Telugu) and lands on the right unit or person in a second, on a phone in a basement with no signal.

Later, a customer disputes a late fee. The owner opens the rental and its laptop, reads who handed it over, who returned it, which charge was posted, and which one was reversed, in their own language, and exports that history for the customer's finance team.

Today this is WhatsApp scroll-back and a spreadsheet nobody can audit.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Local full-text search (SQLite FTS5) over synced assets, rentals, customers, recipients, actions and vendors | Server-side search for data older than the sync window → SRH-OQ-01 (proposed default: not in P0) |
| ⌘K palette (web), search screen (mobile), grouped results, keyboard navigation, device-only recent searches | Scanner hardware and the scan sheet itself → [asset-catalog](../asset-catalog/spec.md) (scan-to-asset lookup, CAT-026), `ScanSheet`/`ScanField` → design-system |
| Matching in all 7 scripts, romanised input, code-mixed input, identifier normalisation | Translating stored names or text (data is never translated) → [ADR-0016](../../architecture/adr/0016-i18n-and-content.md), AI language service |
| The history **event contract**: typed, append-only, ordered by server commit order, with actor, server time, kind and linked evidence | Deciding which events a domain emits and their exact kinds and copy → each domain spec (CAT, SA, GP, RF, VEN, EXN, SVC, EVD, CUR). This spec only requires them to follow the contract |
| History tab / section for every detail page; role-based masking; "Former member"; reversals shown | Comments, notes on a record, mentions, follow, activity feed, notifications → **never** (guardrails §2) |
| Older-event paging: `history.fetchOlder` (online read) | Contact-version list on a customer or recipient → [customers](../customers/spec.md) (CUR-023); it is linked from this tab, not replaced |
| Owner export of one record's history: `history.export` (online) | Workspace-wide export, CSV imports/exports → `home-and-reports` (RPT-03), `data-export-and-integrations` (FND-07, P1) |
| Owner-only workspace audit log (membership, roles, settings, sessions, denied attempts) | Writing those audit events → [workspace-and-team](../workspace-and-team/spec.md) (WSP-030), [commands-and-sync](../commands-and-sync/spec.md) (CMD-026) |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | A search result is always an existing asset, rental, customer, recipient, action or vendor. A history event always belongs to one or more such records. The workspace audit log is the exception: it is org administration history (WSP-030), is owner-only, and holds only typed system events. Nothing in it can be assigned, tracked or discussed. |
| Can people send free-form messages to each other here? | No. History rows are typed events with no input box (DS-020). There are no comments, replies, mentions, reactions or follows. Search has no "send" action. |
| Would this look at home in a generic project or helpdesk tool? | A search box and an audit trail exist everywhere. The overlap risk is an activity feed, an inbox of "what changed", or threads under events. None of those exist here: events are read on the record they belong to, nothing is pushed, and nobody is notified. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| History grows a "Add a note" box | `ActionTimeline` has no input (DS-020). A note is a typed field in its own domain form (for example repair diagnosis) and appears as that form's event. SRH-043 forbids an input on the tab. |
| A global "recent activity" page or home feed built from events | No cross-record event list exists for staff. The only cross-record list is the owner's audit log of administration events (SRH-042), and it is filtered by kind, not a feed. |
| Search returns event rows ("what did Arjun do today") | Search returns records, never events (SRH-023). |
| "Follow this asset" or watchers on a record | Not offered. Notices are fixed types owned by `notifications`. |
| Events carry free-text commentary | An event's `params` are typed fields (ids, enums, amounts, state names). Typed notes that belong to a domain form (diagnosis, inspection note) are referenced by id and rendered from that form's own data. |
| Search indexes message threads | No messages exist in P0 scope. If rental conversations (H-23, IP-gated) ship, they would need their own review. |

## 3. Roles and permissions

Search and history are **read-only** and inherit the role's read scope. There is no search permission: every member can open search, and the index holds only what sync delivered ([commands-and-sync §3](../commands-and-sync/spec.md#3-roles-and-permissions)).

| Role | Permissions (`can()` keys) | What search finds | What History shows | Cannot |
|---|---|---|---|---|
| `owner` | `asset.read`, `rental.read`, `action.read`, `customer.read`, `vendor.read`, `finance.read`, `evidence.view`, **`history.export`**, **`audit.read`** | All six types | All events, full money detail | Edit or delete any event |
| `operations` | the same read keys; `finance.read` is rental-level | All six types | All classes except the owner-only `admin` class; money at rental level without payment references | Export, audit log |
| `warehouse` | `asset.read`, `rental.read`, `action.read`; `customer.read` scoped (CUR-029) | Assets, rentals (dates, recipient name), recipients on their actions, actions | No money events; no phone, email or employee ID anywhere; evidence only for their actions | Customers (organisations), vendors, money, export |
| `technician` | `asset.read` scoped, `action.read` scoped, `evidence.view` scoped | Assets and actions assigned to them | Asset state, condition, service and evidence events for those assets; custody shows the custodian type only | Rentals, customers, vendors, money, export |

A role's History tab and search results are projections of what sync delivered. Both are decided on the **server** (sync rules and `history.fetchOlder`), never by hiding things in the UI (SRH-032). Custom roles (CFG-02) map to the same projections through their permission set.

## 4. Requirements (EARS)

### 4.1 Search scope and index

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SRH-001 | The system shall answer every search from an FTS5 index in the device's local SQLite, built only from rows that sync delivered to this device. Search shall make no network request, and shall work offline. | ubiquitous | FND-05, §9.4 | v1.x |
| SRH-002 | The system shall index, for each record type, only the fields listed in [Appendix A](#appendix-a-searchable-fields), and only those the role's synced projection contains. | ubiquitous | FND-05, §9.2 | v1.x |
| SRH-003 | If a record or field is outside the role's sync scope, then the system shall show nothing for it: no result, no count, no "hidden" or "no access" message. A query for a record the role cannot sync shall look exactly like a query for a record that does not exist. | unwanted | FND-05, §9.2 | v1.x |
| SRH-004 | When rows leave the device's sync scope (role change, removal, record out of the window, CMD-028), the SDK shall delete their index entries in the same step as the local rows. When the user signs out, the index and the recent searches shall be deleted with the local database (CMD-029). | event | §9.2 | v1.x |
| SRH-005 | The system shall store `org_id` on every index entry, and every index query shall filter on the active organization. No result shall ever come from another organization. | ubiquitous | FND-05, §9.2 | v1.x |
| SRH-006 | When a row lands from sync, the SDK shall make it searchable within 2 seconds (p95). The index maintainer shall write only to local-only index tables (CMD-002). While the first build or a versioned rebuild runs, it shall run in chunks without blocking input, and the screens shall show "Indexing records on this device…" with partial results marked. | event | FND-05, §9.4 | v1.x |

### 4.2 Matching and languages

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SRH-007 | The system shall normalise every serial and business ID, in the index and in the query, with the same function: NFKC, upper-case, remove spaces, dashes, underscores, dots and slashes, and map digits of the 7 scripts to Latin digits. It shall also index and query a second form with leading zeros removed from digit runs. "8h2k 4q3", "8H2K-4Q3" and "8H2K4Q3" shall match one unit; "gl 123" and "123" shall match "GL-000123". | ubiquitous | FND-05, H-24 | v1.x |
| SRH-008 | The system shall match identifiers exact first, then prefix, then substring (substring from 3 characters, using the trigram index). A query of 1 or 2 characters shall match identifier prefixes only. | ubiquitous | FND-05 | v1.x |
| SRH-009 | The system shall normalise names and text to NFC, ignore U+200C, U+200D and soft hyphen when matching, and case-fold Latin text. The stored value shall never be changed. | ubiquitous | FND-05, H-24 | v1.x |
| SRH-010 | The system shall match names and text typed in Devanagari, Telugu, Tamil, Kannada, Bengali (Marathi uses Devanagari) and Latin script, including words that contain combining vowel signs, virama and nukta. | ubiquitous | FND-05, H-24 | v1.x |
| SRH-011 | The system shall also index each name under a **roman key** ([Appendix B](#appendix-b-roman-key-rules)) and fold a Latin query through the same rules, so that "venkatesh" finds a name saved as "వెంకటేష్", and a native-script query finds a name saved in Latin. | ubiquitous | FND-05, H-24 | v1.x |
| SRH-012 | When a query contains several words, possibly in different scripts or code-mixed, the system shall match each word on its own (native or roman key), require all words (AND), and treat the last word as a prefix. A match through a different script shall rank below a same-script match. | event | FND-05, H-24 | v1.x |
| SRH-013 | The system shall index free text only for fields flagged `searchText` in Appendix A, only where the role's projection contains the field, and only the original as typed. It shall not index AI translations or English pivots. | ubiquitous | FND-05, H-24 | v1.x |
| SRH-014 | The system shall rank results in this order: exact identifier, identifier prefix, exact word in a name, name prefix, roman-key match, substring. Ties shall be broken by BM25, then by the record's last update. | ubiquitous | FND-05 | v1.x |
| SRH-015 | The system shall bind user input as a parameter and quote each token into the FTS5 `MATCH` expression, so that `"`, `*`, `:`, `-`, `(`, `AND`, `OR`, `NOT` and `NEAR` typed by a user are literal text. Queries shall be limited to 100 characters and shall never raise an error screen. | ubiquitous | FND-05, §9.4 | v1.x |
| SRH-016 | The system shall return results within 100 ms (p95) on web and 150 ms (p95) on a mid-range Android device, for an index of 1,000 assets, 2,000 rentals, 500 customers and 800 recipients. Typing shall never block, queries shall run off the UI thread, and a newer query shall cancel an older one. | ubiquitous | FND-05, §9.4 | v1.x |

### 4.3 Results and interaction

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SRH-017 | The system shall group results by type in the fixed order Assets, Rentals, Customers, Recipients, Actions, Vendors. It shall omit empty groups, show at most 5 per group in the palette and 8 on mobile, and offer "Show all {count}" per group. A rental result shall show the matched line serial ("includes SN …"), and an asset result shall show its state and custodian. | ubiquitous | FND-05 | v1.x |
| SRH-018 | When the user presses ⌘K or Ctrl+K, or activates the top-bar search trigger (SHL-013), the system shall open the palette with focus in the input. When the query is empty, it shall list the device's recent records (SRH-046) and then its recent searches. When the palette closes, focus shall return to the element that opened it. (amended 2026-10-30, design) | event | FND-05 | v1.x |
| SRH-019 | While the palette is open, the system shall follow the combobox pattern: ↑ and ↓ move through all items across groups, Home and End jump to the first and last, Enter opens the active item, Esc closes, and typing stays in the input. | state | FND-05, WCAG 2.1 | v1.x |
| SRH-020 | When the user runs a search and opens a result, the system shall keep the query as a recent search: the last 8 per user and organization, stored only in a local-only table on the device, never sent to a server or to analytics, deletable one by one or all at once. | event | FND-05, §9.4 | v1.x |
| SRH-021 | When a search finds nothing, the system shall say "No match among the records on this device" and, when offline or stale, show when the device last synced. It shall not claim that a record does not exist. | event | FND-05, §3.4 | v1.x |
| SRH-022 | When the input receives a scanner burst (characters arriving faster than typing, ending in Enter) or the user scans with the mobile scan control, the system shall resolve the code through the asset lookup (CAT-026 `public_code` or normalised serial) and, if exactly one asset in scope matches, open it directly. Typing a serial by hand shall always remain possible. The same resolution shall run for a scan burst that arrives outside any text field (SRH-047). (amended 2026-10-30, design) | event | FND-05, AST-04 | v1.x |
| SRH-023 | The system shall return records only. It shall never return history events, messages or notes as search results, shall offer no write action from search, and shall not log query text. | ubiquitous | FND-05, guardrails §2 | v1.x |

### 4.4 The history event log

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SRH-024 | The system shall store every history event with: `id`, `org_id`, `event_seq`, `recorded_at` (server time), `actor_kind` and `actor_id`, `kind` (`<domain>.<kind>`), `class`, typed `params`, `refs` (the records it appears on), `evidence_ids`, `command_id` and, for corrections, `reverses_event_id`. | ubiquitous | FND-06 | v1 |
| SRH-025 | The system shall make the event store insert-only: `UPDATE` and `DELETE` shall be revoked from `app_user`, a trigger shall reject them for every other role, and no API shall exist to edit or remove an event. Erasure requests shall be met by pseudonymising the referenced records (CUR-034), never by deleting events. | ubiquitous | FND-06, §5.1 #3, #9 | v1 |
| SRH-026 | When a command changes a critical record (asset, rental, custody, action, ledger, vendor assignment, customer, recipient, evidence), the system shall write the event in the same transaction as the change (CMD-008, SA-005). If the transaction rolls back, no event shall exist. When a command is denied, the system shall write the denied attempt to the audit log (CMD-021, CMD-026). | event | FND-06, §9.4 | v1 |
| SRH-027 | The system shall order events by `event_seq`, the server's commit order, and break ties by `id`. It shall show `recorded_at` in the organization's timezone. It shall never order or show events by a device clock, whatever the skew on the viewer's or the actor's device. | ubiquitous | FND-06, §5.1 #8 | v1 |
| SRH-028 | The system shall render each event row on the viewer's device from `kind` and `params`, in the viewer's locale, using the copy key registered for that kind. It shall never store a translated sentence. If a kind has no known copy (an app older than the server), then the row shall show the generic "Update recorded" with the kind code, and shall not crash. The build shall fail if a registered kind lacks English copy. | ubiquitous | FND-06, H-24 | v1 |
| SRH-029 | The system shall not put personal values (names, phone numbers, email, employee IDs, address text) in `params`. It shall store ids and render names and contact details from the current record at read time, so that pseudonymisation (CUR-034) shows "Erased recipient" everywhere. | ubiquitous | FND-06, §9.4 | v1 |
| SRH-030 | The system shall show the actor of each event as follows: a member by name; a removed member as "Former member" (WSP-017) with their name kept where a name was shown; `system` as "System"; a recipient or vendor acting through a link as their name plus "via link". | ubiquitous | FND-06 | v1 |
| SRH-031 | The system shall record every correction to money or custody as a new event with `reverses_event_id`. The history shall show the reversal as its own row, mark the original as "Reversed" (derived, never written to the original), and keep both visible. | ubiquitous | FND-06, §5.1 #3, #9 | v1 |
| SRH-032 | The system shall build the History a role may see on the **server**, by one function (`projectHistoryEvent(event, role)` in `packages/domain`) shared by sync rules, `history.fetchOlder` and `history.export`. It shall omit the events and remove the fields [Appendix C](#appendix-c-role-projection-of-history) says the role cannot see, and shall leave no placeholder row, no count and no gap marker for them. | ubiquitous | FND-06, §9.2 | v1 |
| SRH-033 | The system shall show an event's evidence link only if the evidence metadata is in the role's sync scope; opening it follows `evidence.view` (EVD). | ubiquitous | FND-06, §9.2 | v1 |
| SRH-034 | While a record has commands queued on this device (CMD-014), the History tab shall show one line "{count} changes waiting on this device" linking to Waiting to send (CMD-S02). It shall not show a queued command as an event. | state | §3.4 | v1 |

### 4.5 Pagination and older events

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SRH-035 | The system shall page the local events of a record by keyset on `event_seq` (50 per page, newest first), through a virtualised list, with an optional filter by class. Filters and sorting shall run in the SQLite query, not in JavaScript. | ubiquitous | FND-06 | v1 |
| SRH-036 | The sync rules shall deliver, per record, the events within the synced window (default 12 months, at most 1,000 newest events; SRH-OQ-03) and one `older_exists` flag computed from the events visible to that role. | ubiquitous | FND-06, §9.2 | v1.x |
| SRH-037 | When the user reaches the end of the local events and `older_exists` is true, the UI shall offer "Load older events". Online, it shall call `history.fetchOlder` with the cursor and show the page. Offline, the control shall be disabled with the reason "Needs connection" (CMD-005). | event | FND-06 | v1.x |
| SRH-038 | When `history.fetchOlder` is called, the server shall check the read permission of the record, apply `projectHistoryEvent`, and return at most 200 events (default 50) older than the cursor. If the record is not readable, does not exist, or belongs to another organization, then the server shall respond `404 NOT_FOUND` with an identical body. A malformed cursor shall return `422 VALIDATION_FAILED`. | event | FND-06, §9.2 | v1.x |
| SRH-039 | The system shall keep fetched pages only in a local-only, non-replicated cache, capped at 5,000 events per device and cleared on sign-out and on role change. A record with 10,000 events shall scroll without dropping frames, and memory shall stay bounded by the cap. | ubiquitous | FND-06, §9.4 | v1.x |

### 4.6 Export and audit log

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SRH-040 | When a user with `history.export` exports a record's history, the system shall check `history.export` on the server and return the file for that one record, optionally limited to a date range, as CSV (UTF-8 with BOM) or JSON. A user without the key shall get `403 FORBIDDEN` and a denied-attempt audit entry. | event | FND-06 | v1.x |
| SRH-041 | The export shall contain, per event: `event_seq`, `recorded_at` in UTC and in the organization's timezone, actor and its status, `kind`, `class`, typed `params`, a one-line summary in the requester's locale, `evidence_ids` and `reverses_event_id`. The system shall refuse a request over 50,000 events with `422 EXPORT_TOO_LARGE`, limit exports to 10 per user per hour with `429 RATE_LIMITED`, and write an audit entry for each export. | event | FND-06, §9.4 | v1.x |
| SRH-042 | While the user has `audit.read`, the system shall show the workspace audit log (WSP-030, CMD-026): administration events and denied attempts, newest first, filterable by kind, actor and date range, with no input box and no edit. | state | FND-06, §9.4 The screen is v1.x (SRH-OQ-12, decided 2026-12-01); the audit events are written in v1 (WSP-030, CMD-026). | v1.x |

### 4.7 History and search UI

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SRH-043 | The system shall show a History tab (web) or History section (mobile) on the asset, rental, action, customer, recipient and vendor detail pages, built from `ActionTimeline`, with no text field, composer, reply or reaction. | ubiquitous | FND-06, §3.4, DS-020 | v1 |
| SRH-044 | Each History row shall show time, actor, an icon with a kind label, and a summary, and shall expand to show before/after values and linked evidence. State and reversal shall be shown by icon and text, never by colour alone. | ubiquitous | FND-06, WCAG 2.1 | v1 |
| SRH-045 | The palette and the search screen shall announce the result count in a polite live region (debounced 500 ms), and a load of older events shall announce how many were added. Names shall render in their own script with the script's font and line-height token; serials and amounts shall use Latin digits; copy shall allow 40% expansion. | ubiquitous | FND-05, H-24, WCAG 2.1 | v1.x |
| SRH-046 | When the user opens a record (asset, rental, customer, recipient, action or vendor) from anywhere in the app, the system shall keep it as a recent record: the last 8 per user and organization, stored only as record type and id in a local-only table on the device, never sent to a server or to analytics. When the palette opens with an empty query, it shall list them first, newest first, under "Recent records", each shown with the same row as a search result from the current local replica. A recent record that is no longer in the user's sync scope (role change, removal, CMD-028) shall not be listed, and the entry shall be deleted with the index (SRH-004, CMD-029). Recent records shall be deletable one by one or all at once. | event | FND-05, §9.2, §9.4 | v1.x |
| SRH-047 | When a scan burst (characters arriving faster than typing, ending in Enter) arrives outside any text field and outside a flow's own `ScanField` (app-shell SHC-05), the system shall resolve the code with the lookup of SRH-022 and open the asset when exactly one asset in scope matches. When none or several match, it shall open the palette with the scanned code as the query and show the matches or "No match among the records on this device" (SRH-021), and shall not disclose whether the code exists elsewhere. A burst inside a flow goes to that flow's `ScanField`, not here. The lookup records nothing (CAT-030) and writes no custody movement. | event | FND-05, AST-04, §9.2 | v1.x |

## 5. Commands

Search is local and has no command (SRH-001). Both commands below are **reads** that follow [Commands & sync](../commands-and-sync/spec.md): they have no `command_id` and no `command_log` row. They are online-only (CMD-005 disables them offline) and run `authenticate → org check → can() → validate → read` under `SET LOCAL app.org_id`.

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `history.fetchOlder` | online-only (read) · `GET /v1/history/{recordType}/{recordId}?before={event_seq}&limit={n}&classes={list}` | the record's read key: `asset.read`, `rental.read`, `action.read`, `customer.read`, `vendor.read` (scoped keys apply) | A page of role-projected events older than the cursor, plus `older_exists` | `NOT_FOUND`, `VALIDATION_FAILED`, `UNAUTHENTICATED`, `RATE_LIMITED` | SRH-037, SRH-038 |
| `history.export` | online-only (read, streamed file) · `POST /v1/history/export` with `{recordType, recordId, from?, to?, format}` | `history.export` | File download; audit entry `history.exported` | `FORBIDDEN`, `NOT_FOUND`, `EXPORT_TOO_LARGE`, `VALIDATION_FAILED`, `RATE_LIMITED` | SRH-040, SRH-041 |

The workspace audit log (SRH-042) and all History tabs read the local replica; they call no command.

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1 | `history.fetchOlder` and `history.export` as `online-only` **reads** (no `command_id`, no `command_log` row). Add a "read" note to the path registry so the build check (CMD-004) accepts them |
| CMD §5.2 errors | `422 EXPORT_TOO_LARGE` (`srh.error.exportTooLarge`). `404 NOT_FOUND` (shared with workspace-and-team and app-shell, copy `srh.error.notFound` until the shared key exists) |
| Permission keys | `history.export` (owner), `audit.read` (owner). Reading history needs no new key: it uses the record's read key |
| Sync rules (security code, needs a leak test) | History projection stream per role (SRH-032, SRH-036); `actor_directory` (id, display name, `is_former`) for all roles; `history_meta` (`record`, `older_exists`) |

### 5.y Design-system requests

- `ActionTimeline`: add the slots `.Expand` (before/after and evidence), `.ReversalMarker` (icon plus text), `.QueuedLine` (SRH-034) and the filter-chip row; keep the "no input" rule (DS-020). Add a `virtualised` mode (SRH-039).
- `CommandDialog` (web, shadcn `Command`): confirm the group headings, `aria-activedescendant` and live-region count are supported. This is the web component for SRH-S01.
- A mobile `SearchField` with a scan button, built from RN Reusables `Input` and the existing `ScanSheet`. No new composite if DS agrees.

### 5.z Cross-spec asks

- **_vocabulary.md:** (1) add `history.class`: `state` · `custody` · `money` · `evidence` · `action` · `contact` · `admin`. (2) add `history.actor_kind`: `user` · `system` · `recipient_link` · `vendor_link`. (3) add `history.record_type`: `asset` · `rental` · `action` · `customer` · `recipient` · `vendor` · `org`. (4) add `search.result_type`: `asset` · `rental` · `customer` · `recipient` · `action` · `vendor`. (5) move `history.export` and `audit.read` into the permission naming list.
- **commands-and-sync:** (1) §3: add the three sync streams in §5.x. (2) CMD-029 must also delete the local-only index, recents and fetch cache. (3) allow a "read" row type in §5.1 with no idempotency key.
- **workspace-and-team Appendix A:** add `history.export` (owner yes; others no) and `audit.read` (owner yes; others no). WSP-017 "Former member" is used as written; `actor_directory` shows other staff **names only** to every role (SRH-OQ-04).
- **app-shell:** (1) SHL-004 gives mobile headers a Scan control only. Add a **Search** icon button next to it on Home, Assets, Rentals and Actions headers, opening SRH-S02 as a full-screen modal over the tab stack, and add a route `/search` for it. (2) SHL-013 and the `CommandDialog` mapping row are consumed as written. (3) The 403 variant (SHL-003) must not be used for search results: an unsynced record is never linked from search.
- **Every domain spec that emits events** (CAT, SA, GP, RF, VEN, EXN, SVC, EVD, CUR): (1) register each event kind as `<domain>.<kind>` with a class, a copy key, an icon and a `refs` rule in the `historyKinds` registry in `packages/domain`. (2) put ids, not personal values, in `params` (SRH-029). (3) write money and custody corrections as reversal events (SRH-031). Kind lists to adopt as given: `asset_event.kind` (CAT), `action_event.kind` plus the VEN and SVC additions (SA §5.z), `ledger_entry.type` (vocabulary §10) with `charge.kind` (RF), contact-version events (CUR-013).
- **smart-actions §5.z** asked search to "index events (kind, actor, time)". Answer: action *records* are searchable by type, state, short reference, linked asset or rental, and assignee (Appendix A). Events are not search results (SRH-023) because that would become an activity feed. The prototype's palette screen shows a "History" result group; update the prototype or decide SRH-OQ-05.
- **customers (CUR-029):** the warehouse projection of recipients carries name and delivery address only. Search therefore finds warehouse users' recipients by name and address, never by email or phone. No change requested.
- **notifications / home-and-reports:** none. History creates no notices and no feed.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. **No unmapped custom UI.** The prototype screens `palette` and `asset-detail` (History section) in [`docs/prototype/index.html`](../../prototype/index.html) are the visual reference; this spec removes the prototype's "History" result group (SRH-023).

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| SRH-S01 | Search palette | W | Dialog over any `/_app` route; no URL of its own | all | Open the highlighted result | ⌘K / Ctrl+K; top-bar trigger (SHL-013) | SRH-001..023, SRH-045 |
| SRH-S02 | Search screen | M | `Search` modal over the tab stack; route `/search` | all | Open the highlighted result | Search icon in the Home, Assets, Rentals, Actions headers | SRH-001..023, SRH-045 |
| SRH-S03 | History tab / section | W, M | Tab "History" on detail pages (`?tab=history`); section at the bottom of mobile detail screens | all (content by role) | Load older events (secondary: expand a row) | Any detail page: asset, rental, action, customer, recipient, vendor | SRH-024..039, SRH-043..045 |
| SRH-S04 | Export history (dialog) | W | Dialog over SRH-S03 | owner | Download | "Export history" in the SRH-S03 toolbar | SRH-040, SRH-041 |
| SRH-S05 | Audit log (v1.x, SRH-OQ-12) | W | `/settings/audit` | owner | Filter (no write action) | Settings → Audit log | SRH-042, SRH-025, SRH-044 |

### 6.2 Per-screen spec

#### SRH-S01 Search palette (web) / SRH-S02 Search screen (mobile)

- **Purpose:** find the unit, rental, person or action fast: "what we own", "who has it".
- **Content priority:**
  1. Input with placeholder "Search serial, ID, name…"
  2. Result groups in the fixed order (SRH-017)
  2a. Recent records (empty query only, above recent searches): the last 8 records opened on this device (SRH-046)
  3. Recent searches (empty query only)
  4. Scope line: "Searching records on this device" and the last-sync time when stale/offline
  5. Footer hints (web): ↑↓ move · Enter open · Esc close
- **Layout:**
  - Web: centred dialog, 560 px wide (prototype), results scroll inside; filter chips are not shown on web.
  - Mobile: full-screen, input in the header with a Scan button, filter chips (All / Assets / Rentals / Customers / Recipients / Actions / Vendors — only types the role can sync) under it, then sections.
- **Actions:** primary: open the highlighted result. Secondary: "Show all {count}" in a group, scan, clear a recent search or record, "Clear recent searches", "Clear recent records". There is no dangerous action. A scan burst outside a text field lands here as a lookup (SRH-047).
- **Data:** SDK `useSearch(query, {types, limit})` (a watched FTS5 query plus `selectSearchResults`), `useRecentSearches()`, `useRecentRecords()`. Row content comes from the existing selectors `selectAssetCard`, `selectRentalRow`, `selectCustomerRow`. No command.

```
Web SRH-S01 (palette, query "8h2k")
┌───────────────────────────────────────────────────────────┐
│ 🔍 8h2k 4                                          [esc]  │
├───────────────────────────────────────────────────────────┤
│ ASSETS                                                    │
│ ▌💻 GL-000123  Dell Latitude 5440 · SN 8H2K4Q3            │
│ ▌   [With recipient]  Northwind Tech · due 12 Nov         │
│    💻 GL-000417  HP EliteBook 840 · SN 8H2K9ZZ  [Available]│
│ RENTALS                                                   │
│    📄 R-1042  Northwind Tech · includes SN 8H2K4Q3        │
│ ACTIONS                                                   │
│    ⚑ RETURN · GL-000123 · Assigned to Arjun K             │
├───────────────────────────────────────────────────────────┤
│ Searching records on this device        ↑↓ move  ⏎ open   │
└───────────────────────────────────────────────────────────┘
(empty query: "Recent records" first, then the "Recent searches" list, each with × per row and "Clear")
(no History group: events are not search results)

Mobile SRH-S02 (query "venkat")
┌──────────────────────────────┐
│ ←  [ venkat          ✕ ][⌖]  │
│ (All)(Assets)(Rentals)(Recip)│
│ RECIPIENTS                   │
│  వెంకటేష్ రావు  · Northwind    │
│  Venkat Rao · Acme Rentals   │
│ RENTALS                      │
│  R-1042 · Northwind Tech     │
│ Searching records on this    │
│ device · Synced 10:02        │
└──────────────────────────────┘
```

#### SRH-S03 History tab / section

- **Purpose:** "what changed", the fourth operator question, on the record in front of you.
- **Content priority:**
  1. Queued line (only when commands are waiting, SRH-034)
  2. Class filter chips (All, State, Custody, Money, Evidence, Action, Contact; only classes the role can see)
  3. Events, newest first, each: time, actor, icon and kind label, summary
  4. "Load older events" (when `older_exists`)
  5. "Export history" (owner, web)
- **Layout:**
  - Web: the tab fills the detail layout's main column; each row is one line with a disclosure chevron; expanded rows show before/after and evidence thumbnails.
  - Mobile: a section at the bottom of the detail screen shows the latest 3 (`compact`) with "See all history", which opens the full list as a pushed screen.
- **Actions:** primary: load older events. Secondary: expand a row, filter, open linked evidence or record, export (owner). There is no input and no dangerous action.
- **Data:** `useRecordHistory(recordType, recordId, {classes})` (keyset query over `history_event_ref`), `useHistoryMeta(recordType, recordId)`, `sdk.history.fetchOlder(...)`, `sdk.history.export(...)`. Rendering: `selectHistoryRows(events, locale, actorDirectory)`. This tab replaces each domain page's private list; domain specs' own sections (CAT-036, GP history, SVC-060, SA-042) become instances of this screen with their own kind lists.

```
Web SRH-S03 (asset GL-000123, owner)
┌ History ──────────────────────────────────── [Export history] ┐
│ (All) (State) (Custody) (Money) (Evidence) (Action)            │
│ ⏳ 1 change waiting on this device · See Unsynced changes       │
│ 28 Oct 11:20  Arjun K       ⇄ Handed over to Northwind Tech  ▾ │
│ 28 Oct 11:04  Arjun K       📷 Dispatch photos added (4)      ▾ │
│ 27 Oct 17:45  Priya Rao     ₹ Late fee ₹500 posted  [Reversed]▾ │
│ 27 Oct 17:52  Priya Rao     ↩ Reversal: late fee ₹500        ▾ │
│ 26 Oct 09:30  Ravi P        ⚙ Moved to Inspection            ▾ │
│               (Former member)                                  │
│ ──────────── [ Load older events ] ────────────────────────── │
└────────────────────────────────────────────────────────────────┘
Expanded row ▾:  Before: Available   After: Out   Evidence: [thumb][thumb]
No text box anywhere on this tab.

Mobile SRH-S03 (section)
┌ History ─────────────────────┐
│ 28 Oct 11:20 · Arjun K       │
│ ⇄ Handed over to Northwind   │
│ 28 Oct 11:04 · Arjun K       │
│ 📷 Dispatch photos added (4) │
│ 27 Oct 17:52 · Priya Rao     │
│ ↩ Reversal: late fee ₹500    │
│ [ See all history ]          │
└──────────────────────────────┘
```

#### SRH-S04 Export history (dialog)

- **Purpose:** hand the customer's finance team or an auditor one record's history.
- **Content:** record name, optional date range, format (CSV / JSON), a note "Includes everything you can see, in {language}. The export is recorded in the audit log."
- **Primary:** "Download". Over 50,000 events: error with "Narrow the date range" and the count.
- **Data:** `sdk.history.export`. Online-only; offline shows `DisabledReason` "Needs connection".

#### SRH-S05 Audit log

- **Purpose:** who changed membership, roles, settings and sessions, and what was refused.
- **Content priority:** 1) filters (kind, actor, date range) 2) `DataTable`: time, actor, kind, target, outcome (done / denied with code) 3) expandable before/after.
- **Primary:** none (read-only); "Export" is not offered here in P0 (SRH-OQ-06).
- **Data:** `useAuditLog(filters)` over the owner's synced `admin` events; older rows by `history.fetchOlder` with `recordType=org`.

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| SRH-S01 palette | `CommandDialog` (cmdk) + `Kbd` | n/a | none (existing `Command`; DS table "Command palette") | Opens from SHL-013; focus trap |
| SRH-S02 search screen | n/a | stack screen, `Input`, scan `Button` | `ScanSheet` for the scan button | No palette on mobile (DS) |
| Result rows (asset) | `CommandItem` | list row | `AssetCard` variant `compact`, `StateBadge group="assetDerived"` | Serial in mono, Latin digits |
| Result rows (rental, customer, recipient, action, vendor) | `CommandItem` | list row | `RecordList` item (M) / row in `CommandGroup` (W) | Each row is one accessible element |
| Result groups | `CommandGroup` | `SectionHeader` in `RecordList` | `RecordList` | Headings are labels, not lanes |
| Filter chips (S02, S03) | `ToggleGroup` | `ToggleGroup` | none | A filter, not a workspace |
| Recent searches | `CommandGroup` | section | none | × button per row, "Clear recent searches" |
| Recent records (SRH-046) | `CommandGroup` | section | none | Same row as a result; × button per row, "Clear recent records" |
| Scope / stale line | text | text | `StaleLabel` | |
| Empty / no match | `CommandEmpty` | `EmptyState` | `EmptyState` | |
| Indexing banner | inline text | inline text | `LoadingSkeleton` + text | |
| SRH-S03 list | `ScrollArea` | `FlatList` | `ActionTimeline` (full / compact) | No input (DS-020) |
| Event time | text | text | `OrgDate` | Org timezone |
| Reversal marker | `Badge` | `Badge` | `StatusChip` (icon + text) | Never colour alone |
| Queued line | inline | inline | `StatusChip` + link | Links to CMD-S02 |
| Load older | `Button` | `Button` | `ActionTimeline.LoadMore` | Disabled with reason offline |
| Money in event | text | text | `MoneyAmount` | `en-IN` grouping |
| Evidence in event | `Dialog` viewer | full-screen viewer | `EvidenceGrid` (read-only) | Follows `evidence.view` |
| SRH-S04 export dialog | `Dialog`, `Select`, `RadioGroup` | n/a | `DateRangeField`, `DisabledReason` | |
| SRH-S05 audit log | `Table`, `Select` | n/a | `DataTable`, `DateRangeField` | |

### 6.4 States matrix

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| SRH-S01 | "Indexing records on this device…" (`srh.search.indexing`) only on first build | recents empty: hint `srh.search.hint`; recent records first when any exist (SRH-046) | `srh.search.noMatch` | grouped results | `srh.search.lastSynced` | works; scope line shows last sync | n/a | n/a | n/a | n/a | n/a | types the role can't sync are silently absent | n/a | `srh.search.error` (index unavailable) with "Rebuild index" |
| SRH-S02 | as S01 | as S01 | `srh.search.noMatch` | sections | `srh.search.lastSynced` | works | n/a | n/a | n/a | n/a | n/a | chips for unsynced types are absent | n/a | `srh.search.error` |
| SRH-S03 | `LoadingSkeleton` rows | `srh.history.empty` | `srh.history.emptyFiltered` | `ActionTimeline` | `StaleLabel` on the tab header | local events shown; Load older disabled `srh.history.needsConnection` | older page loading: `srh.history.loadingOlder` | `srh.history.queuedLine` | n/a | fetchOlder: `NOT_FOUND` → `srh.error.notFound`; `RATE_LIMITED` → `cmd.error.rateLimited` | n/a | classes the role can't see are absent (no chip, no row, no gap) | "Load older" disabled offline | `srh.history.error` with Retry |
| SRH-S04 | button "Preparing…" | n/a | n/a | dialog ready | n/a | `srh.export.needsConnection` | `srh.export.preparing` | n/a | download started toast | `EXPORT_TOO_LARGE` → `srh.error.exportTooLarge`; `RATE_LIMITED` → `cmd.error.rateLimited`; `FORBIDDEN` → `cmd.error.forbidden` | n/a | action absent for non-owners | Download disabled offline | `srh.export.error` |
| SRH-S05 | `LoadingSkeleton` | `srh.audit.empty` | `srh.audit.emptyFiltered` | `DataTable` | `StaleLabel` | local rows shown; older disabled | n/a | n/a | n/a | n/a | n/a | route hidden for non-owners (SHL-018) | n/a | `srh.audit.error` |

### 6.5 Copy

Sentence case; no concatenation; plan for 40% expansion (Hindi). Event-row copy for each kind lives in the emitting spec (`cat.history.*`, `svc.history.*`, and so on). Error copy reuses `cmd.error.*`.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| srh.search.trigger | Search | Mobile header icon label and web trigger (`shl.header.search` on web) | 12 | none |
| srh.search.placeholder | Search serial, ID, name… | Input placeholder | 30 | none |
| srh.search.hint | Search by serial, rental number, customer or person | Empty-state hint | 60 | none |
| srh.search.scope | Searching records on this device | Scope line; says where we look, not what is hidden | 40 | none |
| srh.search.lastSynced | Searching records on this device · Synced {time} | Shown when offline or stale | 56 | `time` (relative) |
| srh.search.indexing | Indexing records on this device… | First build or rebuild | 40 | none |
| srh.search.noMatch | No match among the records on this device | Never "does not exist" | 48 | none |
| srh.search.noMatchQuery | No match for “{query}” among the records on this device | Query shown in the user's own script | 70 | `query` |
| srh.search.error | Search isn't available right now | Index failed | 36 | none |
| srh.search.rebuild | Rebuild search index | Button | 24 | none |
| srh.search.group | {type, select, asset {Assets} rental {Rentals} customer {Customers} recipient {Recipients} action {Actions} vendor {Vendors} other {Results}} | Group heading | 16 | `type` |
| srh.search.showAll | Show all {count} | Per group | 20 | `count` |
| srh.search.resultsCount | {count, plural, one {# result} other {# results}} | Live region, debounced | 20 | `count` |
| srh.search.rentalIncludes | includes SN {serial} | Rental row context | 28 | `serial` |
| srh.search.recentRecords | Recent records | Group heading, above recent searches (SRH-046) | 20 | none |
| srh.search.recentRecordsClear | Clear recent records | Button | 28 | none |
| srh.search.recentRecordRemove | Remove {title} from recent records | Accessible name for × | 50 | `title` |
| srh.search.recent | Recent searches | Group heading | 20 | none |
| srh.search.recentClear | Clear recent searches | Button | 28 | none |
| srh.search.recentRemove | Remove “{query}” from recent searches | Accessible name for × | 50 | `query` |
| srh.search.recentNote | Saved on this device only | Tooltip/help (recent searches and recent records) | 30 | none |
| srh.search.scan | Scan | Mobile scan button label | 10 | none |
| srh.search.scanNoMatch | No asset matches that code on this device | After a scan | 48 | none |
| srh.search.filter | {type, select, all {All} asset {Assets} rental {Rentals} customer {Customers} recipient {Recipients} action {Actions} vendor {Vendors} other {Other}} | Chip label | 14 | `type` |
| srh.search.hints | ↑↓ move · Enter open · Esc close | Web footer | 36 | none |
| srh.history.title | History | Tab/section label | 12 | none |
| srh.history.empty | No history yet | Empty | 20 | none |
| srh.history.emptyFiltered | No events of this kind | Filtered empty | 28 | none |
| srh.history.class | {class, select, all {All} state {State} custody {Custody} money {Money} evidence {Evidence} action {Action} contact {Contact} admin {Admin} other {Other}} | Chip label | 12 | `class` |
| srh.history.queuedLine | {count, plural, one {# change waiting on this device} other {# changes waiting on this device}} | Links to Unsynced changes | 44 | `count` |
| srh.history.loadOlder | Load older events | Button | 22 | none |
| srh.history.loadingOlder | Loading older events… | | 26 | none |
| srh.history.needsConnection | Needs connection | `DisabledReason` for Load older | 20 | none |
| srh.history.olderAdded | {count, plural, one {# older event added} other {# older events added}} | Live region | 30 | `count` |
| srh.history.seeAll | See all history | Mobile | 20 | none |
| srh.history.error | Couldn't load history | | 28 | none |
| srh.history.reversed | Reversed | Marker on the original (derived) | 12 | none |
| srh.history.reversalOf | Reversal of {summary} | Shown on the reversal row | 50 | `summary` |
| srh.history.expand | Show details | Accessible name of the disclosure | 20 | none |
| srh.history.before | Before | Expanded row | 10 | none |
| srh.history.after | After | Expanded row | 10 | none |
| srh.history.viaLink | {name} via link | Recipient or vendor actor | 30 | `name` |
| srh.actor.former | Former member | WSP-017 | 16 | none |
| srh.actor.system | System | System actor | 10 | none |
| srh.actor.erased | Erased recipient | CUR-034 | 18 | none |
| srh.event.unknown | Update recorded | Fallback for an unknown kind; the kind code is shown in the details | 20 | none |
| srh.export.action | Export history | Button | 20 | none |
| srh.export.title | Export history of {record} | Dialog title | 50 | `record` |
| srh.export.note | Includes everything you can see, in {language}. The export is recorded in the audit log. | Dialog note | 100 | `language` |
| srh.export.download | Download | Primary | 12 | none |
| srh.export.preparing | Preparing… | | 14 | none |
| srh.export.needsConnection | Needs connection | | 20 | none |
| srh.export.error | Couldn't prepare the export | | 36 | none |
| srh.error.exportTooLarge | This history has {count} events. Narrow the date range to {max} or fewer. | | 80 | `count`, `max` |
| srh.error.notFound | We couldn't find that record | Used for unreadable, missing and other-org alike | 40 | none |
| srh.audit.title | Audit log | | 14 | none |
| srh.audit.empty | No audit events yet | | 24 | none |
| srh.audit.emptyFiltered | No audit events match | | 28 | none |
| srh.audit.denied | Denied: {code} | Outcome of a refused attempt | 30 | `code` |
| srh.audit.error | Couldn't load the audit log | | 34 | none |

### 6.6 Accessibility checklist

For SRH-S01 (palette):
- [ ] Focus order: input first; items are reached by ↑/↓ with `aria-activedescendant`, not by Tab; Esc returns focus to the trigger.
- [ ] Every action is reachable by keyboard: open, show all, remove a recent search or record (Delete key on the active recent), clear.
- [ ] Accessible names: input `role="combobox"`, list `role="listbox"`, groups with `aria-labelledby`, item name = type + title + context.
- [ ] Result count is announced politely, debounced 500 ms (SRH-045).
- [ ] Targets ≥ 24 px (web), rows 40 px.
- [ ] Colours from tokens; the active item has a 2 px outline plus a leading marker, not colour alone.
- [ ] Reduced motion: the dialog opens with no animation.
- [ ] 200% text scale without clipping; long names wrap.
- [ ] Scanning has a manual alternative: typing.
- [ ] Not applicable: signature.

For SRH-S02 (search screen):
- [ ] Focus order: back, input, scan, chips, results; the keyboard opens on entry.
- [ ] Accessible labels: input `accessibilityLabel` "Search", scan button "Scan a label", chips with selected state, rows with type + title + context.
- [ ] Result count announced with `accessibilityLiveRegion="polite"`.
- [ ] Touch targets ≥ 48 dp.
- [ ] Colours from tokens; state badges have icon + text.
- [ ] Text scales to 200%; rows grow in height.
- [ ] Scanning has a manual alternative: the input.

For SRH-S03 (History):
- [ ] Focus order: filter chips, rows (each disclosure is a button), Load older, Export.
- [ ] Every action is reachable by keyboard; Enter/Space expand a row.
- [ ] The list is an ordered list labelled "History"; each row reads "time, actor, summary"; the expanded state is `aria-expanded`.
- [ ] Load older announces the number added (`srh.history.olderAdded`).
- [ ] Targets ≥ 24 px web, ≥ 48 dp mobile.
- [ ] Reversal and "Former member" are icon + text.
- [ ] Contrast passes in light and dark; reduced motion respected for expand.
- [ ] 200% scale without clipping.
- [ ] Errors (fetch failed) appear in a polite live region with a Retry button.

For SRH-S04 (export dialog): focus trapped; first focus on the date range; error text tied to its field via `aria-describedby`; Esc closes; all other items as S03.

For SRH-S05 (audit log): `DataTable` semantics with `aria-sort`; filters labelled; expanded rows as S03; row count announced (`common.table.rows`).

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| SRH-S01 | 560 px dialog | 560 px | 90% width | full-width sheet from the top | n/a | n/a | n/a |
| SRH-S02 | n/a | n/a | n/a | n/a | n/a | chips scroll horizontally; 1-line rows | 2-line rows with context |
| SRH-S03 | tab in main column; detail right rail beside | same | rail stacks below | stacked, rows 2-line | n/a | latest 3 + "See all history" | latest 3 + "See all history" |
| SRH-S04 | 480 px dialog | 480 px | 90% | full-screen sheet | n/a | n/a | n/a |
| SRH-S05 | table, 6 columns | table, 5 columns (target hidden) | table in horizontal scroll | n/a (owner uses desktop; shows "Open on a larger screen") | n/a | n/a | n/a |

### 6.8 Offline and permission variants

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| SRH-S01 | Yes, fully, on synced rows | none | full (all six types) | full (all six types) | read-only (assets, rentals, recipients, actions) | read-only (assigned assets and actions) |
| SRH-S02 | Yes, fully | none | full | full | read-only | read-only |
| SRH-S03 | Local events yes; older events no | Load older events | full (all classes, export) | read-only (no `admin`; money at rental level) | read-only (no money, no phone/email) | read-only (asset-level classes only) |
| SRH-S04 | No | Download | full | hidden | hidden | hidden |
| SRH-S05 | Local rows yes; older rows no | Load older events | read-only | hidden | hidden | hidden |

### 6.9 Instrumentation (optional)

No query text, no names, no ids. Events: `search_opened` (surface, entry: shortcut / trigger / icon), `search_result_opened` (result type, rank bucket 1 / 2–5 / 6+, query length bucket, matched via: identifier / name / roman key / scan), `search_no_match` (length bucket, offline flag), `history_older_loaded` (class, count bucket), `history_exported` (format, size bucket). North-star link: time from opening search to opening a record (PRD §8.1).

## 7. Acceptance tests

Slice of the tests (amended 2026-12-01, slice audit): a test runs in the slice of the requirements it proves. **v1:** SRT-027…033, SRT-035…037 and SRT-046…048 (event log, History tab, audit log). **v1.x only:** SRT-001…026, SRT-039…045 and SRT-049…054 (local search, Indic matching, older-event paging, export, palette). **Mixed:** SRT-034 (its sync-projection part, SRH-032, is v1; the `history.fetchOlder` and export parts are v1.x) and SRT-038 (the first page and keyset of SRH-035 are v1; the fetch cache of SRH-039 is v1.x).

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| SRT-001 | integration | **Given** a device with synced assets and no network **when** the user searches a serial **then** results appear, no network request is made, and the scope line shows the last sync time. | SRH-001, SRH-021 |
| SRT-002 | integration | **Given** an owner and a warehouse device on the same org **when** each searches "Northwind Tech" (a customer organisation) **then** the owner sees a Customers group and the warehouse sees "No match" with no hint, count, or hidden-result message; the warehouse response equals the response for a made-up name. | SRH-002, SRH-003 |
| SRT-003 | integration | **Given** a warehouse device **when** a recipient on its assigned action is searched by name **then** it is found; searched by email or phone **then** no match. | SRH-002, SRH-003 |
| SRT-004 | integration | **Given** a technician device **when** an asset not on an assigned action is searched by exact serial **then** no match, and the result equals a non-existent serial. | SRH-003 |
| SRT-005 | integration | **Given** a warehouse member made technician **when** the new scope syncs **then** rentals leave the local rows and the index within the same step, and a search for a rental number finds nothing. | SRH-004 |
| SRT-006 | e2e-mobile | **Given** a signed-in device with recent searches and fetched history **when** the user signs out (after the unsynced warning) **then** the index, recents and history cache are gone, and a new user finds none of the previous user's data. | SRH-004, SRH-020, SRH-039 |
| SRT-007 | integration | **Given** two orgs that both own a unit with serial "ABC123" **when** a user of org A searches "ABC123" **then** only org A's unit appears; the index query carries `org_id` (asserted by an SQL spy). | SRH-005 |
| SRT-008 | integration | **Given** a row arrives from sync **when** 2 s pass **then** a search finds it; no replicated table was written by the maintainer (CMD-002 guard). **Given** the index version changes **when** the rebuild runs in chunks **then** input stays responsive and results are marked partial until done. | SRH-006 |
| SRT-009 | unit | **Given** the serial "8H2K4Q3" **when** "8h2k 4q3", "8H2K-4Q3", "8h2k.4q3" and a Devanagari-digit variant are normalised **then** all equal "8H2K4Q3". **Given** "GL-000123" **then** "gl 123" and "123" both match it. | SRH-007, SRH-008 |
| SRT-010 | unit | **Given** a 2-character query **when** run **then** only identifier prefixes match; **given** 3+ characters **then** substring matches through trigram. | SRH-008 |
| SRT-011 | unit | **Given** a name in NFD, with ZWJ, ZWNJ and soft hyphen inserted **when** matched with its clean NFC form **then** they match; the stored value is unchanged byte for byte. | SRH-009 |
| SRT-012 | integration | **Given** fixture names in Devanagari, Telugu, Tamil, Kannada, Bengali, Marathi and English **when** each is queried in its own script, as a prefix and as a full word **then** it is found; names with conjuncts (virama), nukta and vowel signs are found. | SRH-010 |
| SRT-013 | integration | **Given** a recipient "వెంకటేష్ రావు" **when** "venkatesh rao", "venkatesh", "vencatesh" and "venkatesh raav" are typed **then** it is found. **Given** a recipient saved as "Venkatesh Rao" **when** "వెంకటేష్" is typed **then** it is found. | SRH-011 |
| SRT-014 | unit | **Given** the roman-key function **when** run against the Appendix B fixture table (30 pairs per language: native name, expected key, accepted Latin spellings) **then** every pair meets the stated pass rate (default 90% of accepted spellings; 100% of keys stable between versions unless the version is bumped). | SRH-011 |
| SRT-015 | integration | **Given** "Venkat అనంతపురం" (code-mixed) **when** searched as "venkat anantapur" **then** the record matches (AND across words, last word prefix); a Devanagari-script match ranks below a same-script match. | SRH-012 |
| SRT-016 | integration | **Given** a repair note typed in Telugu (flagged `searchText`) and its AI English pivot **when** searched by the pivot's English words **then** no match; searched in Telugu **then** found, for owner/operations only. | SRH-013 |
| SRT-017 | unit | **Given** a serial exact match, a prefix, a word match, a roman-key match and a substring **when** one query hits all **then** results order exactly as SRH-014, with ties by BM25 then update time. | SRH-014 |
| SRT-018 | unit | **Given** inputs `"`, `*`, `a:b`, `-x`, `(`, `x AND`, `NEAR(` and a 101-character string **when** searched **then** no error is raised, special characters are literal, and the long string is truncated to 100. | SRH-015 |
| SRT-019 | integration | **Given** 1,000 assets, 2,000 rentals, 500 customers and 800 recipients indexed, in the web (wa-sqlite) and mobile (op-sqlite) test harness **when** 200 mixed queries run **then** p95 latency ≤ 100 ms (web) and ≤ 150 ms (mid-range Android reference device), typing never blocks the UI thread, and a newer query cancels an older one. | SRH-016 |
| SRT-020 | e2e-web | **Given** the palette is open with results across types **when** the user looks at the list **then** groups are in the fixed order, empty groups are absent, at most 5 per group show, "Show all {count}" expands a group, and a rental row shows "includes SN …". | SRH-017 |
| SRT-021 | e2e-web | **Given** any page **when** ⌘K (macOS) and Ctrl+K (Windows) are pressed, and the top-bar trigger is clicked **then** the palette opens with focus in the input and, for an empty query, recent records first and then recent searches; **when** Esc is pressed **then** focus returns to the opener. | SRH-018 |
| SRT-022 | e2e-web | **Given** results in three groups **when** ↓ ↑ Home End Enter Esc are used **then** the active item moves across groups, Enter opens it, and typing keeps going into the input. | SRH-019 |
| SRT-023 | integration | **Given** 10 successive searches that each open a result **when** recents are read **then** the last 8 are kept, are in a local-only table, appear in no network request, and can be removed one by one and all at once. | SRH-020 |
| SRT-024 | e2e-mobile | **Given** an offline device that last synced 40 minutes ago **when** a query has no match **then** the screen says "No match among the records on this device" with the last-sync time, and never says the record does not exist. | SRH-021 |
| SRT-025 | e2e-web | **Given** a keyboard-wedge scan "https://app/q/{public_code}⏎" typed at scanner speed **when** exactly one in-scope asset matches **then** its detail page opens; **given** two matches or none **then** the palette shows them or `srh.search.scanNoMatch`; slow human typing of the same text does not auto-open. | SRH-022 |
| SRT-026 | integration | **Given** events, notes and messages exist for a record **when** its identifying words are searched **then** only record results appear; no event, message or note row; no write control is on the screen; analytics payloads contain no query text. | SRH-023 |
| SRT-027 | integration | **Given** a handover command **when** it commits **then** one event exists in the same transaction with all SRH-024 fields; **given** the transaction is forced to roll back **then** no event exists; **given** a denied command **then** an audit row records it. | SRH-024, SRH-026 |
| SRT-028 | integration | **Given** the event table **when** `app_user`, the migrator and a superuser-like role each try `UPDATE` and `DELETE` **then** all are rejected (privilege or trigger); no HTTP route edits or deletes an event. **Given** a CUR-034 erasure **then** events remain and show "Erased recipient". | SRH-025, SRH-029 |
| SRT-029 | integration | **Given** two staff whose device clocks differ by +2 h and −3 h, acting in the opposite order **when** history is read **then** events follow server `event_seq`, show server times in the org timezone, and ignore `client_created_at`. | SRH-027 |
| SRT-030 | unit | **Given** an event with kind `cat.state_changed` **when** rendered for `en-IN`, `hi-IN`, `te-IN` and `bn-IN` **then** the summary is built from `params` in each locale and no translated string is stored in the DB. **Given** an unknown kind **then** "Update recorded" with the kind code, no crash. **Given** a registered kind without English copy **then** the build check fails. | SRH-028 |
| SRT-031 | unit | **Given** the `historyKinds` registry and every domain spec's event emitter **when** `params` are scanned against the personal-field list **then** no name, phone, email, employee ID or address text is present, only ids. | SRH-029 |
| SRT-032 | e2e-web | **Given** events by an active member, a removed member, the system, and a recipient acting via link **when** history renders **then** the labels are the name, "Former member", "System", and "{name} via link". | SRH-030 |
| SRT-033 | integration | **Given** a posted late fee that is reversed (#10-style repeated refund also attempted) **when** history is read **then** the original shows a derived "Reversed" marker, the reversal is its own row with `reverses_event_id`, the original row is byte-identical to before, and a repeated reversal attempt adds no duplicate row. | SRH-031 |
| SRT-034 | integration | **Given** the same rental history **when** read through sync as owner, operations, warehouse and technician, and through `history.fetchOlder` and `history.export` **then** each role gets exactly the Appendix C projection, and the three paths return identical projected events for the same page (parity test). | SRH-032, SRH-038, SRH-041 |
| SRT-035 | integration | **Given** a warehouse device **when** its asset history is read **then** no money event, phone, email, or gap/count marker for omitted events is present anywhere in the local database, the API response or the UI. | SRH-032, SRH-003 |
| SRT-036 | integration | **Given** an asset history with evidence on a warehouse device **when** the evidence belongs to another action **then** no link and no placeholder show; **when** it belongs to the user's action **then** the link opens the viewer. | SRH-033 |
| SRT-037 | e2e-mobile | **Given** a handover queued offline **when** the asset's History section opens **then** one line "1 change waiting on this device" links to Waiting to send and no event row for it appears; **after sync** the line is gone and the event is present. | SRH-034 |
| SRT-038 | integration | **Given** 10,000 events on one asset **when** the tab opens **then** the first page (50) renders in under 200 ms from SQLite, ordering is stable, class filters run in SQL, and keyset paging has no duplicates or skips. | SRH-035, SRH-039 |
| SRT-039 | integration | **Given** a record with 10,000 events and the default window **when** the device syncs **then** at most 1,000 newest events (inside 12 months) are delivered and `older_exists` is true; **given** a warehouse role where all older events are money events **then** `older_exists` is false. | SRH-036 |
| SRT-040 | e2e-web | **Given** the end of local events with `older_exists` **when** the user is online and clicks Load older events **then** a page loads and the live region says how many were added; **when** offline **then** the button is disabled with "Needs connection". | SRH-037, SRH-045 |
| SRT-041 | integration | **Given** record ids that are unreadable by the role, non-existent, and in another org **when** `history.fetchOlder` is called **then** all three return `404 NOT_FOUND` with identical bodies and timing within noise; a malformed cursor returns `422 VALIDATION_FAILED`; limit above 200 is clamped. | SRH-038 |
| SRT-042 | integration | **Given** a device that fetched 6,000 older events across pages **when** memory is inspected **then** the cache holds at most 5,000 and evicts the oldest fetched; **when** the role changes **then** the cache is cleared; scrolling a 10,000-event list holds 60 fps on the reference device. | SRH-039 |
| SRT-043 | integration | **Given** an owner **when** `history.export` runs for a 600-event rental in CSV and JSON **then** a file downloads with the SRH-041 columns, a UTF-8 BOM (CSV), Telugu and Devanagari names intact, a summary in the requester's locale, and one `history.exported` audit row. | SRH-040, SRH-041 |
| SRT-044 | integration | **Given** operations, warehouse and technician users **when** each calls `history.export` **then** `403 FORBIDDEN` and a denied-attempt audit row; **given** 51,000 events **then** `422 EXPORT_TOO_LARGE` with the count; **given** an 11th export in an hour **then** `429 RATE_LIMITED`. | SRH-040, SRH-041 |
| SRT-045 | integration | **Given** a user whose role loses `history.export` after the dialog opens **when** they press Download **then** the server rejects with `FORBIDDEN` (revoked permission). | SRH-040 |
| SRT-046 | e2e-web | *(v1.x, SRH-OQ-12)* **Given** an owner and an operations user **when** `/settings/audit` is opened **then** the owner sees role changes, removals, settings changes and denied attempts, filterable by kind, actor and date, with no input box; operations is routed away (SHL-018). | SRH-042 |
| SRT-047 | e2e-web | **Given** asset, rental, action, customer, recipient and vendor detail pages **when** each History tab is opened **then** an `ActionTimeline` is shown, with no text field, composer, reply or reaction in the DOM. | SRH-043 |
| SRT-048 | e2e-web | **Given** a row for a reversed late fee **when** expanded **then** before/after and evidence appear; the reversal marker has an icon and text; the row is operable by Enter/Space. | SRH-044 |
| SRT-049 | a11y | **Given** the palette, search screen and History tab **when** axe and a screen reader run **then** combobox/listbox/option roles, group labels, the polite count announcement and `aria-expanded` pass; targets and contrast pass in light and dark; 200% scale does not clip; reduced motion is respected. | SRH-045, SRH-019 |
| SRT-050 | visual | **Given** names in 7 scripts, a 40%-longer Hindi label, and a long serial **when** the palette, search screen and History row render **then** no clipping, correct script fonts, Latin digits for serials and amounts. | SRH-045 |
| SRT-051 | integration | **Given** a revoked member whose session is still open **when** they search or call `history.fetchOlder` **then** after the sync token lifetime the index holds no data, and the fetch returns `404 NOT_FOUND`/`FORBIDDEN` per CMD-021. | SRH-004, SRH-038 |
| SRT-052 | integration | **Given** `searchText` and AI-origin fields **when** the index schema is dumped **then** only Appendix A fields are present, and no field outside the role's projection is indexed (schema allow-list test). | SRH-002, SRH-013 |
| SRT-053 | integration | **Given** a user who opens 10 different records, one of which later leaves their sync scope (role change), and a second user in another organization on the same device **when** the palette opens with an empty query **then** the last 8 in-scope records are listed newest first as "Recent records" above recent searches, the out-of-scope one is absent, they are stored only as type and id in a local-only table and appear in no network request or analytics payload, each can be removed and all cleared, they are deleted at sign-out (CMD-029) and never shown to the second user. (2026-10-30, design) | SRH-046, SRH-018, SRH-004 |
| SRT-054 | e2e-web | **Given** focus on a page body (no text field) **when** a scanner burst ending in Enter is typed **then** exactly one in-scope match opens the asset, none or several open the palette with the scanned code and the matches or the no-match text (no statement about other organizations), nothing is recorded by the lookup (CAT-030); **given** a burst inside a flow's `ScanField` **then** it goes to that field and not to the palette; **given** typed characters at normal speed **then** no lookup runs. (2026-10-30, design) | SRH-047, SRH-022 |

Tests cover: the happy path and every failure path (SRT-018, 041, 044); offline behaviour (SRT-001, 024, 037, 040); a revoked permission (SRT-045, 051); tenant isolation (SRT-007, 041); the UI states from §6.4 (SRT-001, 024, 037, 040, 046); and the §5.2 scenarios #3 and #10 as supporting checks only (SRT-033). The sync-rule changes in §5.x need leak tests (SRT-002, 003, 004, 034, 035).

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| SRH-OQ-01 | Add a server-side search fallback for records older than the sync window (for example a closed rental from 3 years ago)? | Not in P0. If added: an online-only read `search.remote`, owner and operations only, rate-limited, shown as a "Search older records" button under "No match" when online, results role-projected like History, tenant-scoped | |
| SRH-OQ-02 | Do op-sqlite (with SQLCipher) and wa-sqlite builds include FTS5 with the `trigram` tokenizer and `unicode61` handling of Indic combining marks? | Run a spike `spikes/fts5-indic/` before Approved. If trigram is missing, use `LIKE` on a normalised column for identifiers (still indexed by prefix) | |
| SRH-OQ-03 | Size of the synced history window and per-record cap | 12 months and the newest 1,000 events per record; rentals and actions closed more than 12 months ago leave the device and the index | |
| SRH-OQ-04 | May warehouse and technician see other staff's names in History (`actor_directory`)? | Yes, names and "Former member" only, no email, role or last-active | |
| SRH-OQ-05 | Should history events be searchable (as the prototype's "History" group shows)? | No in P0 (SRH-023): it drifts toward an activity feed. Update the prototype | |
| SRH-OQ-06 | Should the owner's audit log have an export (security reviews)? | Not in P0. Record exports use `history.export`; a workspace-wide export belongs to `data-export-and-integrations` (FND-07, P1) | |
| SRH-OQ-07 | Roman-key quality bar: is 90% of accepted Latin spellings acceptable, and who curates the fixture list? | 90% per language; fixture curated by the founder with 2 native speakers per language, reviewed before Approved | |
| SRH-OQ-08 | Mechanism for `event_seq`: one per-org counter allocated at commit, or per-record sequence under the record row lock? | Per-org monotonic `event_seq` allocated when the command transaction commits through the outbox, gaps allowed, order guaranteed; to be validated against hot-row contention in the data-platform spike | |
| SRH-OQ-09 | Typo tolerance (one-edit fuzzy matching) for names | Not in P0. Roman-key folding, prefix and trigram cover most real misspellings; revisit with usage data | |
| SRH-OQ-10 | Retention of history events | Never purged in P0 (money and custody are legal records). Revisit with legal advice before a paid launch | Answered 2026-10-29 by privacy-terms-and-data-lifecycle Appendix A rows R02 and R03 (conflict C6): events are never purged while the organization lives (SRH-025 unchanged); after an organization purge they stay only in the anonymised archive with personal values scrubbed (LGL-037, LGL-038; SRH-029 keeps them out of `params`). The hard delete of that archive after R years waits for the founder (LGL-OQ-16) and the lawyer (LGL-OQ-01). |
| SRH-OQ-11 | (added 2026-12-01, slice audit) launch-scope §7.1 puts "server search by serial, business ID or customer" in v1, but every search requirement here (SRH-001…023, the palette and the mobile search screen) is local FTS and v1.x, and no requirement in this spec defines a server search. Where does the v1 search live? | In the list searches the owning specs already tag v1: the asset list (asset-catalog CAT-033: business ID prefix, serial prefix or suffix), the customer list (customers CUR-036: legal name, GSTIN, recipient name or email) and the rental list (rental-golden-path GP-S01 filters by customer, but has no business-ID search yet: an ask to rental-golden-path). This spec adds nothing for v1, SRH-S01 and SRH-S02 stay v1.x, and the app-shell top-bar search trigger (SHL-013) follows the palette into v1.x. If the founder wants one global box in v1, adopt SRH-OQ-01's `search.remote` (online-only read, tenant-scoped, role-projected) as a new v1 requirement then.  | **Decided (founder, 2026-12-01):** v1 "server search" is the list searches: the search boxes on the asset list (asset-catalog CAT-033), the customer list (customers CUR-036) and the rental list (rental-golden-path GP-S01, business-ID search added as GP-083 / GPT-101). The global ⌘K palette is v1.x, and the app-shell search button (SHL-013) is v1.x with it. This spec adds nothing for v1. |
| SRH-OQ-12 | (added 2026-12-01, slice audit) Is the owner's workspace audit log screen (SRH-042, SRH-S05) v1? launch-scope §7.1 lists only the read-only History tab; the audit events themselves are written in v1 either way (WSP-030, CMD-026). | v1.x for the screen; the events are still written in v1 and can be read from the database for a security review. Tag stays v1 until the founder decides. | Decided (founder, 2026-12-01): proposed default (screen v1.x; events still written in v1) |

## 9. Traceability

Every requirement has a test, or is marked *verified by review* / *verified by design review*. Every test proves at least one requirement. Every screen ID appears in §6.3, §6.4, §6.6, §6.7 and §6.8. Design changes 2026-10-30: SRH-046 is proven by SRT-053 (and the amended SRH-018 by SRT-021 and SRT-053); SRH-047 by SRT-054 (and the amended SRH-022 by SRT-025 and SRT-054).

| Requirement | Tests |
|---|---|
| SRH-001 | SRT-001 |
| SRH-002 | SRT-002, SRT-003, SRT-052 |
| SRH-003 | SRT-002, SRT-003, SRT-004, SRT-035 |
| SRH-004 | SRT-005, SRT-006, SRT-051 |
| SRH-005 | SRT-007 |
| SRH-006 | SRT-008 |
| SRH-007..008 | SRT-009, SRT-010 |
| SRH-009 | SRT-011 |
| SRH-010 | SRT-012 |
| SRH-011 | SRT-013, SRT-014 |
| SRH-012 | SRT-015 |
| SRH-013 | SRT-016, SRT-052 |
| SRH-014 | SRT-017 |
| SRH-015 | SRT-018 |
| SRH-016 | SRT-019 |
| SRH-017 | SRT-020 |
| SRH-018 | SRT-021 |
| SRH-019 | SRT-022, SRT-049 |
| SRH-020 | SRT-006, SRT-023 |
| SRH-021 | SRT-001, SRT-024 |
| SRH-022 | SRT-025 |
| SRH-023 | SRT-026 |
| SRH-024 | SRT-027 |
| SRH-025 | SRT-028 |
| SRH-026 | SRT-027 |
| SRH-027 | SRT-029 |
| SRH-028 | SRT-030 |
| SRH-029 | SRT-028, SRT-031 |
| SRH-030 | SRT-032 |
| SRH-031 | SRT-033 |
| SRH-032 | SRT-034, SRT-035 |
| SRH-033 | SRT-036 |
| SRH-034 | SRT-037 |
| SRH-035 | SRT-038 |
| SRH-036 | SRT-039 |
| SRH-037 | SRT-040 |
| SRH-038 | SRT-034, SRT-041, SRT-051 |
| SRH-039 | SRT-006, SRT-038, SRT-042 |
| SRH-040 | SRT-043, SRT-044, SRT-045 |
| SRH-041 | SRT-034, SRT-043, SRT-044 |
| SRH-042 | SRT-046 |
| SRH-043 | SRT-047 |
| SRH-044 | SRT-048 |
| SRH-045 | SRT-040, SRT-049, SRT-050 |

## Appendix A: Searchable fields

An entry is searchable only where the role's synced projection contains the field (SRH-002). `id` = normalised identifier (SRH-007, trigram + prefix). `name` = multi-script name (NFC + roman key). `text` = free text flagged `searchText` (SRH-013). `word` = ordinary token match.

| Type | Fields | Kind | Roles whose projection contains it |
|---|---|---|---|
| Asset | serial · business ID · model name · asset tag · manufacturer | id, id, name, id, word | owner, operations, warehouse, technician (assigned only) |
| Asset | `public_code` (scan resolution only, not shown or typed in search results) | id | all roles with `asset.read` |
| Rental | rental number · customer name · recipient names · serials of its lines · delivery address | id, name, name, id, text | owner, operations. Warehouse: rental number, recipient name, serials, delivery address only |
| Customer (organisation) | legal name · trade name · GSTIN · billing contact name · email · phone | name, name, id, name, id, id | owner, operations (`customer.read` unscoped) |
| Recipient | name · employee ID · email · phone · delivery address | name, id, id, id, text | owner, operations. Warehouse: name and delivery address, for recipients on their actions (CUR-029) |
| Action | short reference · type · state · linked asset serial and rental number · assignee name | id, word, word, id, name | owner, operations; warehouse (DELIVER, COLLECT, RETURN, INSPECT); technician (assigned) |
| Action | issue report text · diagnosis note · inspection note (originals only) | text | owner, operations; technician for assigned actions |
| Vendor | name · trade · contact name · email · phone | name, word, name, id, id | owner, operations |

Never indexed: ledger entries, payment references, AI pivots and translations, evidence file names, contact-version history, session or device data, event rows.

## Appendix B: Roman key rules

`romanKey(text)` is a deterministic, offline function in `packages/domain`, versioned (`romanKeyVersion`). A version bump triggers an index rebuild (SRH-006). It produces a rough phonetic key, not a correct transliteration; ranking (SRH-012, SRH-014) keeps exact same-script matches first.

| Step | Rule |
|---|---|
| 1 | NFC; remove ZWJ, ZWNJ, soft hyphen; casefold |
| 2 | Per script, map letters to a Latin approximation following ISO 15919 / ITRANS conventions: Devanagari (Hindi, Marathi), Bengali, Telugu, Tamil, Kannada. Latin text passes through unchanged |
| 3 | Drop diacritics (ā→a, ṭ→t, ś/ṣ→s, ñ→n, ṅ→n) and the nasal marks (anusvara, chandrabindu, candrabindu → n/m before consonants) |
| 4 | Collapse vowel length: aa→a, ii/ee→i, uu/oo→u |
| 5 | Fold aspirates and breathy stops: kh→k, gh→g, ch/chh→c, jh→j, th/ṭh→t, dh/ḍh→d, ph→p, bh→b; retroflex and dental stops share one letter |
| 6 | Fold look-alike consonants: w→v, z→j, sh→s, ksh/x→ks, q→k, ṣ/ś→s, ḷ/ɭ→l, ṛ/ḍ→d; Tamil unvoiced stops k/g, c/j, t/d, p/b share a letter |
| 7 | Delete final inherent "a" and remove repeated letters ("tt"→"t") |
| 8 | Drop non-letters; keep digits (mapped to Latin) |

Fixtures: at least 30 names per language, each with the expected key and 2–4 accepted Latin spellings (for example వెంకటేష్ → `venkates`, accepting "Venkatesh", "Venkatesha", "Vencatesh"). Tests: SRT-013, SRT-014. Honorifics and surnames are ordinary words.

## Appendix C: Role projection of History

"Omitted" means the event is not in the sync stream, the API page or the export for that role (SRH-032). "Removed" means the field is absent from the payload; it is never hidden by the UI.

| Event class | owner | operations | warehouse | technician |
|---|---|---|---|---|
| `state` (asset/rental lifecycle, updates) | full | full | full for assets and rentals they can read | asset-level events (state, condition) for assigned assets; no rental events |
| `custody` (movements, handover, return) | full | full | full; recipient name only (no phone or email) | custodian **type** only ("With a recipient"); no recipient name |
| `money` (deposit, charge, payment, reversal) | full: amounts, kind, reason, approver, payment reference | rental-level: kind, amount, reason; payment reference and ledger entry id removed | omitted | omitted |
| `evidence` | full | full | only for their actions | only for assigned INSPECT/REPAIR actions |
| `action` (Smart Action transitions, approvals, vendor steps) | full | full | DELIVER, COLLECT, RETURN, INSPECT only | assigned actions only |
| `contact` (contact versions, verification) | full (kind + reference) | full (kind + reference) | omitted | omitted |
| `admin` (membership, roles, settings, sessions, denied attempts) | full (only in SRH-S05) | omitted | omitted | omitted |

Fields removed per role from any payload: phone, email, employee ID, GSTIN, billing data (warehouse, technician); payment reference and approver identity on money events (operations: approver name kept, reference removed); vendor commercials (warehouse, technician).

## Appendix D: Event kinds by emitting spec

This spec does not own the kinds; it requires them to follow SRH-024..031. Source lists to adopt:

| Domain | Source of kinds | Class | Appears on |
|---|---|---|---|
| Asset | `asset_event.kind` (CAT-036): created, updated, state_changed, moved, condition_recorded, photo_added, label_generated | state, custody, evidence | asset |
| Rental and custody | GP rental, line, handover and return events; custody movements (`movement method` in vocabulary §3) | state, custody | rental, asset, customer |
| Action | `action_event.kind` (SA-005, SA §5.z) plus VEN and SVC additions | action | action, asset, rental |
| Money | `ledger_entry.type` (vocabulary §10) with `charge.kind` (RF) | money | rental, customer |
| Extension | EXN amendment, approval and decline events | state, action | rental |
| Service | SVC report, quarantine, replacement and swap events | action, state | asset, action |
| Evidence | EVD captured, stored, superseded, finding decisions | evidence | asset, rental, action |
| Contacts | contact-version lifecycle (CUR-013) | contact | recipient, customer |
| Vendors | VEN assignment, handoff, receive-back | action | vendor, action, asset |
| Administration | WSP-030 audit events; CMD-026 denied attempts | admin | org (SRH-S05) |
