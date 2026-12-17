# Gearlivo — System Architecture

- **Status:** Accepted (v1), 22 Oct 2026
- **Scope:** Production-grade architecture for the full product. Delivery starts with the PRD P0 slice.
- **Product source of truth:** [`../product/PRD.md`](../product/PRD.md) + [`../product/scope-and-guardrails.md`](../product/scope-and-guardrails.md)
- **Specs (built before code):** [`../specs/`](../specs/README.md)
- **Stack at a glance:** [`TECH-STACK.md`](TECH-STACK.md)
- **Decisions and reasoning:** [`README.md`](README.md) (decision log) and [`adr/`](adr/)

---

## 1. Principles

1. **The database enforces invariants.** Double booking, tenant isolation and append-only money/custody are enforced by Postgres constraints, RLS and grants. App code is the second line of defence, never the only one.
2. **Reads sync, writes are commands (CQRS).** Clients read from a local SQLite replica kept live by PowerSync. Clients write by sending typed commands to the API. Nothing writes to shared state optimistically.
3. **Pending is never shown as confirmed.** Every command is visibly `queued → synced/confirmed → rejected`. A queued custody change is never displayed as done (PRD §9.4).
4. **Every write is idempotent.** Each command carries a client-generated UUID, and retries can never double-commit (PRD §5.1 #7).
5. **Corrections are new events.** Ledger and custody rows are never updated or deleted. Corrections are reversals (PRD §5.1 #9).
6. **AI proposes, humans commit.** AI writes proposal rows only (PRD §6.3).
7. **Modular monolith.** One deployable API, with module boundaries enforced in code. No microservices (PRD §9.2).
8. **Pure domain core.** `packages/domain` imports no framework. Replacing Hono or React must not touch business rules.

---

## 2. System overview

```
┌──────── apps/mobile (React Native CLI) ─┐   ┌──── apps/web (React 19 + Vite) ─────┐
│  screens → SDK hooks only               │   │  admin screens → SDK hooks only     │
└───────────────┬─────────────────────────┘   │  /l/:token  customer & vendor links │
                │                             └──────┬───────────────────┬──────────┘
       ┌────────▼────────────────────────────────────▼──┐                │ links: REST only
       │ packages/sdk   (client "middleware")           │                │ no sync, no local DB
       │  queries   → SQL on local SQLite (watched)     │                │
       │  selectors → pure TS, memoized view models     │                │
       │  commands  → online RPC | offline command queue│                │
       │  auth      → useCan() (same rules as server)   │                │
       │  adapters  → native (op-sqlite+SQLCipher) / web│                │
       └───────┬───────────────────────┬────────────────┘                │
   sync down   │ PowerSync protocol    │ commands up (Hono RPC / upload) │
┌──────────────│───────────────────────│─────────────────────────────────│──────────┐
│ VPS-app      │                ┌──────▼─────────────────────────────────▼───────┐  │
│ (Mumbai)     │                │ Caddy (TLS) → apps/api  Hono ×2 (stateless)    │  │
│              │                │  auth · command handlers · link API · WS       │  │
│              │                └──────┬──────────────────┬──────────────────────┘  │
│              │                       │ PgBouncer (txn)  │ Valkey (sessions,       │
│              │                ┌──────┴───────────┐      │  rate limits, pub/sub,  │
│              │                │ apps/worker      │      │  presence)              │
│              │                │ pg-boss (direct) │      │                         │
│              │                └──────┬───────────┘      │                         │
└──────────────│───────────────────────│──────────────────────────────────────────────┘
               │      private network (WireGuard / VPC) only
┌──────────────│───────────────────────▼──────────────────────────────────────────┐
│ VPS-db       │                                                                   │
│ (Mumbai)  PowerSync Service ◄── logical replication ── PostgreSQL               │
│           (bucket storage: separate DB)                 pgBackRest ──────────────┼──► R2 (backups)
└──────────────────────────────────────────────────────────────────────────────────┘
   Cloudflare R2: photos & documents (presigned upload/download)
   SaaS: Resend (email) · Sentry (errors)
```

---

## 3. Monorepo (Turborepo + pnpm)

```
apps/
  api/         Hono HTTP + WebSocket server. Command handlers, auth, link API, PowerSync upload endpoint
  worker/      pg-boss consumers: outbox relay, email, PDFs, reminders, AI intake
  web/         React 19 + Vite + TanStack Router admin app and /l/:token external link pages
  mobile/      React Native CLI staff app, Android only for now (scan, handover, inspection, actions)
  workbench/   Storybook (React + Vite) for ui-web: accessibility, contrast, visual and parity gates
packages/
  domain/      Pure TS: entities, state machines, invariants, permission catalog, can()
  contracts/   zod schemas for commands, results, link API. Source of OpenAPI + client types
  db/          Drizzle schema + raw SQL migrations (constraints, RLS, grants, publications)
  sdk/         Client SDK: core · /react · /native · /web
  tokens/      Design tokens shared by web + native (semantic, 8px grid, WCAG 2.1 AA) and the state map
  i18n/        Message catalogues, i18next factory, locale resolver, money and org-date formatters, Hermes polyfills
  ui-web/      shadcn primitives + web composites (presentational)
  ui-native/   React Native Reusables primitives + native composites (presentational)
  config/      Shared tsconfig, eslint (incl. design lints), boundary rules
tests/
  sync-leak/   Sync stream leak tests
  client-sync/ SDK core against the real stack (Node)
  e2e-web/     Playwright
  e2e-mobile/  Maestro flows + adb scripts
```

**Dependency rules**, enforced by lint:

- `domain` → nothing.
- `contracts` → `domain`.
- `db` → `domain`.
- `sdk` → `contracts`, `domain` only: never `db`, `ui-*` or `i18n`. Only `sdk/src/web` and `sdk/src/native` import `@powersync/*`, wa-sqlite, op-sqlite or secure storage.
- `ui-web`, `ui-native` → `tokens`, `i18n`, `contracts` (types). Never `sdk`, `db` or `domain`.
- `i18n` → no other `@gearlivo` package.
- `apps/*` → packages. Apps never import from each other. `apps/web` never imports `react-native`.
- UI code never calls `fetch` or SQL directly. It only uses `sdk` hooks.

---

## 4. Domain modules (bounded contexts)

Each module owns one Postgres schema. Other modules may read its tables, but only the owner writes them.

| Module | Postgres schema | Owns | Key PRD IDs |
|---|---|---|---|
| Identity & tenancy | `identity` | orgs, users, memberships, roles, role_permissions, sessions, link_tokens | FND-01/02, CUS-04, VND-03 |
| Catalog & assets | `catalog` | categories, models, asset_units, accessories, labels | AST-01..08 |
| Customers | `customer` | customer orgs, recipients, contacts (versioned) | CUS-01..04 |
| Rentals | `rental` | rentals, rental_lines, reservations, price policies, terms/acknowledgements | RNT-01..09 |
| Custody | `custody` | movement events (append-only), current-custody projection, handover evidence | HND-01..06, AST-06 |
| Smart Actions | `action` | actions, transitions (append-only), assignments, vendor assignments | ACT-01..07, SRV-*, VND-* |
| Finance | `finance` | ledger_entries (append-only), deposits, invoices (draft), payments | FIN-01..05 |
| Communications | `comms` | notifications, delivery attempts, preferences, consent | COM-01..04 |
| AI intake | `ai` | intake messages, proposals, model-call metadata | AI-01..04 |
| Platform | `platform` | outbox, command_log (idempotency), audit_log | FND-06, §5.1 #7 |

---

## 5. Data layer — PostgreSQL (self-hosted)

### 5.1 Invariants enforced in the database

| PRD invariant | Mechanism |
|---|---|
| No unit in two overlapping reservations (§5.1 #1) | `EXCLUDE USING gist (asset_unit_id WITH =, period WITH &&) WHERE (status IN ('held','active'))` on `rental.reservation`, using `btree_gist`. See [ADR-0001](adr/0001-reservation-concurrency.md). |
| Tenant isolation (§9.2) | `org_id` on every row, `ENABLE` + `FORCE ROW LEVEL SECURITY`, and policies on `current_setting('app.org_id')` |
| Custody changes are events (§5.1 #3) | `custody.movement` is insert-only. The current-custody projection is updated in the same transaction. |
| Money never silently rewritten (§5.1 #9) | `finance.ledger_entry` is insert-only (`UPDATE`/`DELETE` revoked), amounts are `bigint` paise, and corrections are reversal rows |
| Retries never double-commit (§5.1 #7) | `platform.command_log (org_id, command_id) PRIMARY KEY` stores the request hash and result |
| Valid state transitions (AST-03, ACT-02) | Transition tables plus a trigger, or a check function, that validates `from → to` against the domain state machine |

### 5.2 Database roles

| Role | Can | Used by |
|---|---|---|
| `migrator` | Owns all tables; runs DDL | CI migrations only |
| `app_user` | DML subject to RLS; no `BYPASSRLS`; no `UPDATE`/`DELETE` on append-only tables | api, worker |
| `powersync_repl` | `REPLICATION` + `SELECT` on the published tables | PowerSync Service |
| `backup` | Backup only | pgBackRest |

Each request runs inside a transaction that starts with `SET LOCAL app.org_id = '<org>'` and `SET LOCAL app.user_id = '<user>'`. `SET LOCAL` is scoped to the transaction, so it is safe with PgBouncer in transaction mode.

### 5.3 Connections

- **api** → PgBouncer (transaction mode) → Postgres.
- **worker** → **direct** connection. pg-boss needs `LISTEN/NOTIFY` and session-level locks, which transaction pooling breaks.
- **PowerSync** → direct replication connection.

### 5.4 Operations

- **Backups:** pgBackRest with continuous WAL archiving plus a nightly full backup to R2, encrypted (`repo-cipher-type`). Target RPO ≈ 1 min.
- **Restore drill:** monthly and scripted. Restore to a scratch VPS, run row-count and invariant checks, and record the RTO.
- **Replication slot safety:** set `max_slot_wal_keep_size`, and alert when PowerSync slot lag exceeds 1 GB. An unread slot otherwise fills the disk and stops the whole database.
- **Hardening:** no public 5432 (private network only), TLS, `scram-sha-256`, firewall allowlist, LUKS disk encryption.
- **Upgrades:** minor versions monthly. Major versions via `pg_upgrade`, rehearsed on a restored copy first.
- **Exit path:** standard Postgres with no proprietary features, so moving to a managed provider in Mumbai (AWS RDS, Cloud SQL, PlanetScale) is a dump/restore or logical-replication cutover.

---

## 6. Sync & write paths

### 6.1 Reads — PowerSync (self-hosted Open Edition, on VPS-db)

- Postgres → logical replication → PowerSync Service → client SQLite.
- Bucket storage lives in a **separate database** (`powersync_storage`) on the same server, not inside the app DB.
- **Sync rules are read authorization.** A device only receives its org's rows, and only those its role may see. For example, a technician gets the actions assigned to them, not finance. Sync rules are code-reviewed like security policy.
- Client auth is a short-lived JWT (asymmetric key, JWKS endpoint served by the API) carrying `sub`, `org_id`, `role`.
- External link pages **never** use sync.

### 6.2 Writes — two paths

| Path | Used for | Flow | UI states |
|---|---|---|---|
| **Online RPC** | Reserve, approve, cancel, all money, role changes | SDK → Hono RPC (`Idempotency-Key`) → one transaction (rules → write → outbox) → `200` / `409 + alternatives` / `422` | `Reserving…` → ✓ / conflict. Disabled while offline. |
| **Offline command queue** | Handover, scans, inspection, condition evidence, notes | SDK inserts into the local `command_queue` table → PowerSync upload → `POST /v1/commands/batch` → same handler, same idempotency → the result row syncs back | `Queued` → `Synced` / `Rejected: <reason>` |

**Idempotency rule:** the same `command_id` with the **same** payload hash returns the stored result. The same `command_id` with a **different** payload hash is rejected with `422 IDEMPOTENCY_KEY_REUSED`.

### 6.3 Realtime beyond sync

- Row changes come **only** through PowerSync. There is no second channel for DB data.
- WebSocket (Hono WS on the API) is reserved for **ephemeral** state: presence ("Ravi is viewing this rental") and live scan sessions. Fan-out across API instances goes through Valkey pub/sub.
- AI token streaming uses SSE.

---

## 7. API — Hono

- **Hono on Node.** Express is not used.
- Routes are defined with `@hono/zod-openapi` from `packages/contracts`. This gives request validation, an OpenAPI document (future public API, CFG-03) and AI tool schemas from one source.
- The SDK calls the API through **Hono RPC (`hc`)** for end-to-end types. Route types are split per module to keep the IDE fast.
- **Command handler skeleton:** authenticate → resolve org → idempotency replay lookup → `can()` → validate → transaction (`SET LOCAL` → rules → writes → outbox → command_log) → result.
- **Errors:** RFC 9457 problem+json with stable codes (`RESERVATION_CONFLICT`, `INVALID_TRANSITION`, `FORBIDDEN`, …).
- **Versioning:** `/v1` prefix. Breaking changes require a new version.

---

## 8. Client SDK — `packages/sdk`

The SDK is the only way UI code touches data. The same API serves web and mobile; only the storage adapter differs.

| Layer | Responsibility | Rule |
|---|---|---|
| **Query** | Parameterised SQL against local SQLite, re-run on change (PowerSync watched queries) | **Filter and sort here.** Indexed SQLite lookups are O(log n); filtering in JS is O(n) per change. |
| **Selector** | Pure function: rows → view model (`selectAssetCard`, `selectHomeCounts`, `selectNextValidActions`) | **Shape here.** Memoized and referentially stable. Unit-tested without React. |
| **Command** | `sdk.rentals.reserve()`, `sdk.handover.complete()` | Generates `command_id`, chooses the online or queue path, and exposes `status` |
| **Auth** | `useCan(permission, resource)` | Calls the **same** `can()` from `packages/domain` as the server |
| **Adapters** | `sdk/native`: op-sqlite with SQLCipher. `sdk/web`: wa-sqlite. | Platform-specific code lives only here |
| **SyncAdapter** | `connect`, `watch(query, params)`, `enqueueCommand`, `status`, `disconnect` | The only door to the sync engine. PowerSync is adapter #1; a future engine is adapter #2 ([ADR-0012](adr/0012-data-platform-evolution.md)) |

React bindings use `useSyncExternalStore`, which is concurrent-safe on React 19.

The SDK is implemented independently. No code, design or internal spec is taken from any employer's codebase (PRD §1.4).

---

## 9. Security

### 9.1 Authentication — Better Auth (inside the API)

- Sessions are stored in Postgres (source of truth) and cached in Valkey. Revocation deletes both, and access ends immediately.
- Staff sign in with email OTP or magic link via Resend. SMS OTP is deferred: India requires TRAI DLT template registration.
- Orgs, memberships and invites live in Gearlivo's own org-scoped RLS tables; Better Auth keeps users, sessions, accounts, verification and JWKS only (amended 2026-12-10, founder; ADR-0006).
- The API issues short-lived PowerSync JWTs signed with an asymmetric key and serves the JWKS.

### 9.2 Authorization — RBAC + ABAC

- **Permission catalog in code** (`packages/domain/permissions.ts`), e.g. `rental.reserve`, `deposit.adjust`, `action.approve`. New permissions only arrive with a release.
- **Roles in the DB, per org.** System roles `owner`, `operations`, `warehouse` and `technician` are seeded. Owners may compose custom roles from existing permissions (CFG-02).
- **Attribute rules in `can()`:** a technician acts only on actions assigned to them. The proposer of a refund, fee or swap cannot approve it (separation of duties, ACT-04).

| Enforcement point | Purpose |
|---|---|
| UI (`useCan`) | UX only: **hide** what a role can never do; **disable with a reason** what is allowed but not valid right now. Zero security value. |
| PowerSync sync rules | Read authorization: which rows reach a device |
| API `can()` | **The authority** for every write |
| Postgres RLS | Tenant backstop if application code has a bug |

### 9.3 External links (customers and vendors)

- Capability tokens: 32 random bytes in the URL, stored only as a SHA-256 hash.
- Columns: `scope` (resource + allowed operations), `expires_at`, `revoked_at`, `use_count`, `max_uses`.
- Not JWTs, because JWTs cannot be revoked (PRD §5.1 #10).
- Sensitive operations require an OTP to the registered contact, which covers the forwarded-link scenario in PRD §5.2.
- Rate-limited and audit-logged.

### 9.4 Other controls

- **Audit log:** append-only, including **denied** attempts.
- **Lost device:** encrypted local DB (SQLCipher), local DB wiped on logout, remote session revocation.
- **Photos:** presigned R2 URLs with short TTLs, per-org key prefix, EXIF/GPS stripped client-side before upload.
- **AI:** PII redaction before provider calls. AI tools run under the acting user's `can()`.
- **Rate limits** (shared in Valkey) on auth, OTP, link and upload endpoints.
- **Secrets** live in env files on hosts, never in git. Least-privilege DB roles (§5.2).
- **CI tenancy test:** create two orgs and assert org A cannot read any org-B row, table by table.

---

## 10. Background work, outbox & integrations

- **Outbox:** every business transaction that must notify, render or call out inserts `platform.outbox` rows **in the same transaction**. The worker relays them to pg-boss jobs. No lost messages, and no messages sent for rolled-back work.
- **pg-boss (Postgres-backed queue):**
  - **Jobs:** email (Resend), contract and invoice PDFs, due/overdue reminders (COM-05), AI intake, image post-processing.
  - **Every job is idempotent**, keyed by a business id.
- **System email — Resend (outbound only):**
  - Limited to login OTP / magic links and system-generated transactional notices.
  - No inbox, threads, email intake or email parsing ([scope-and-guardrails §2](../product/scope-and-guardrails.md#2-employer-non-overlap-hard-rule)).
  - Webhooks are signature-verified and processed idempotently into `comms.delivery_attempt` (COM-03).
  - Failures are visible and retried manually (COM-04).
  - SPF, DKIM and DMARC are configured on day one.
- **Files — Cloudflare R2:** clients compress images (~1600 px), upload with a presigned PUT, and the API records metadata. There are no egress fees.
- **Video evidence:** resumable S3 multipart upload to R2 ([ADR-0013](adr/0013-video-evidence-multipart-upload.md)).
  - Upload state persists in local SQLite, background transfer on mobile, SHA-256 integrity check, immutable evidence records.
  - A **media worker** (`ffprobe`/`ffmpeg`) validates media and extracts keyframes and previews.
  - Vendors upload through capability links.
- **AI condition comparison** ([ADR-0014](adr/0014-ai-condition-comparison.md)): guided capture → completeness → identity (serial OCR) → quality → before/after keyframe comparison → `ai.condition_finding` proposals for human review. Never charges or liability.
- **AI intake:**
  - **Flow:** message → redaction → model call with read-only, tenant-scoped tools → `ai.proposal` row → operator review.
  - **No direct mutations** of core records.
  - **Fallback:** manual creation always works (AI-04).
  - **Still open:** model and provider choice is tracked as an OPEN decision.

---

## 11. Deployment & operations

| Host | Runs |
|---|---|
| **VPS-app (Mumbai)** | Docker Compose: Caddy, api ×2, worker, Valkey, PgBouncer |
| **VPS-db (Mumbai)** | Postgres, PowerSync Service (+ its storage DB), pgBackRest. Private network only. |
| **Cloudflare R2** | Object storage + backup repository |
| **SaaS** | Resend, Sentry |

- **CI/CD (GitHub Actions):** lint → typecheck → test (including §5.2 scenario tests and the tenancy test) → build images → run migrations as `migrator` → rolling deploy of api instances.
- **Observability:**
  - Sentry (web, mobile, api, worker).
  - pino JSON logs with `request_id`, `org_id` and `command_id`.
  - Postgres metrics via `postgres_exporter`.
  - Uptime checks.
- **Alerts:** API 5xx rate, p95 latency, disk usage, replication slot lag, failed backups, dead-lettered jobs.
- **Mobile releases:** React Native CLI app builds through CI. There are no OTA updates unless `expo-updates` is added later; CodePush has been retired.

---

## 12. Testing strategy

- **`packages/domain`:** unit tests for every state machine and `can()` rule (permission matrix).
- **Integration tests against a real Postgres** (Testcontainers) for every PRD §5.2 scenario:
  - concurrent reservation
  - duplicate offline handover
  - wrong serial
  - missing charger
  - vendor complete + failed inspection
  - repeated refund
  - forwarded link
  - extension conflict
  - …
- **Tenancy isolation suite** (see §9.4).
- **SDK:** selector unit tests, plus command-status tests for offline → online transitions.
- **E2E:** the golden path (PRD §3.2) on web and mobile.

---

## 13. Open items

| Item | Status |
|---|---|
| ADR-0001 isolation-level reasoning (author's review question) | Open |
| AI provider/model, eval set, cost metering (decision #12) | Open |
| MVP slice & P0 dependency graph (decision #13) | Open |
| Managed Postgres migration trigger (when to leave self-hosted) | Deferred |
| Future data platform (own sync engine / Appwrite / Firebase) | Deferred, checklist in ADR-0012 |
| Language providers per locale (ASR, TTS, translation) | Spike (ADR-0018) |
| Rental conversations + AI receptionist | Blocked by IP check (H-23) |
| Multipart upload limits and background upload on RN CLI | Spike (ADR-0013) |
| AI comparison accuracy, cost and thresholds | Spike (ADR-0014) |
| Employment/IP agreement review | Open, blocking before code |
| Platform operator access, `platform_ops` role, platform-only tables (adds to §5.2 and §9.2 once Accepted) | Proposed ([ADR-0019](adr/0019-platform-operator-access.md)) |
| Payment gateway for v1.x checkout and FIN-07 | Proposed stub ([ADR-0020](adr/0020-payment-gateway.md)) |
| Marketing site hosting and origin | Proposed stub ([ADR-0021](adr/0021-marketing-site-hosting.md)) |
| Backup retention 35 days + erasure-ledger replay | Proposed amendment, pending founder ([ADR-0011 Amendment 2](adr/0011-hosting-and-operations.md)) |

---

## 14. Languages (H-24)

English plus Hindi, Telugu, Tamil, Kannada, Marathi and Bengali, everywhere ([guardrails §5](../product/scope-and-guardrails.md#5-languages-h-24-people-use-gearlivo-in-their-own-language)).

- **UI and content:** i18next + ICU catalogues per locale, Noto script fonts loaded per script, a line-height token per script, and Latin digits for serials and amounts ([ADR-0016](adr/0016-i18n-and-content.md) amendment).
- **AI:** a `LanguageService` with swappable providers per language. The original text or audio is always stored. Critical facts are confirmed by a human. Legal and notice text is human-translated. Each language is gated by its own evaluation ([ADR-0018](adr/0018-multilingual-ai-speech-and-text.md)).
- **Data:** `users.locale`, `orgs.default_locale`, `contacts.preferred_locale`; message and intake rows store `detected_locale`, the original, and the English pivot.
