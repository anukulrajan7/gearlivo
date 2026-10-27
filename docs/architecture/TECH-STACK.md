# Tech Stack

Quick reference. The reasoning lives in [`ARCHITECTURE.md`](ARCHITECTURE.md) and the [ADRs](adr/).

| Layer | Choice | Why (one line) | Rejected | ADR |
|---|---|---|---|---|
| Monorepo | **Turborepo + pnpm** | One repo for api, worker, web, mobile and shared packages; cached builds | Nx (heavier) | [0003](adr/0003-modular-monolith-turborepo.md) |
| Language | **TypeScript** everywhere | Shared domain rules and types across server and clients | — | [0003](adr/0003-modular-monolith-turborepo.md) |
| Database | **PostgreSQL, self-hosted** (Mumbai VPS) | Exclusion constraints, forced RLS and insert-only grants enforce PRD invariants in the DB | MongoDB (no range exclusion, no RLS); Supabase/managed (deferred) | [0002](adr/0002-database-postgresql-self-hosted.md) |
| Schema & migrations | **Drizzle** + raw SQL migrations | Close to SQL; constraints, RLS and grants written explicitly | Prisma | [0002](adr/0002-database-postgresql-self-hosted.md) |
| Connection pooling | **PgBouncer** (transaction mode, API only) | Protects Postgres connection limits across API instances | — | [0002](adr/0002-database-postgresql-self-hosted.md) |
| Backups | **pgBackRest → Cloudflare R2** | Continuous WAL archiving, point-in-time recovery, encrypted | `pg_dump` only (no PITR) | [0011](adr/0011-hosting-and-operations.md) |
| Sync (reads) | **PowerSync** (self-hosted Open Edition) | Postgres → SQLite on device; offline reads; RN + web SDKs | Convex (no India region, no offline writes), Zero, ElectricSQL, InstantDB (cloud shutting down) | [0004](adr/0004-sync-powersync-and-write-paths.md) |
| API framework | **Hono** (Node) | Thin, typed, WebSocket support; one router for everything | Express (dropped), Fastify, NestJS | [0005](adr/0005-api-hono-rpc-openapi.md) |
| API contract | **Hono RPC (`hc`) + `@hono/zod-openapi`** | End-to-end types plus OpenAPI from the same zod schemas | tRPC (second router, weak OpenAPI), oRPC | [0005](adr/0005-api-hono-rpc-openapi.md) |
| Validation | **zod** (`packages/contracts`) | One schema for request validation, client types, OpenAPI and AI tools | — | [0005](adr/0005-api-hono-rpc-openapi.md) |
| Auth | **Better Auth** | Self-hosted, DB sessions (instant revocation), orgs + roles, JWKS for PowerSync | Clerk (hosted, per-user cost), hand-rolled | [0006](adr/0006-identity-authorization-tenancy.md) |
| Authorization | **RBAC + ABAC** via shared `can()` | Permission catalog in code, roles per org in DB, attribute rules | Roles only (can't express assignment/separation of duties) | [0006](adr/0006-identity-authorization-tenancy.md) |
| Tenant isolation | **`org_id` + FORCE RLS** + non-owner DB role | DB-level backstop against missed filters | App-only filtering | [0006](adr/0006-identity-authorization-tenancy.md) |
| External access | **Hashed capability link tokens** | Scoped, expiring, revocable, no account needed | JWT links (not revocable) | [0006](adr/0006-identity-authorization-tenancy.md) |
| UI components | **shadcn/ui** (Radix) on web · **React Native Reusables** + NativeWind on mobile · DTCG tokens in `packages/tokens` | Same component names and tokens on both platforms; you own the code; accessible primitives | Tamagui, Mantine, gluestack | [0015](adr/0015-ui-stack-and-tokens.md) (Proposed) |
| i18n | **i18next + ICU**, keys `<pfx>.<screen>.<element>`; **7 locales** (en, hi, te, ta, kn, mr, bn) with Noto script fonts | Local-language UI everywhere, org-timezone dates, INR formatting | FormatJS, Lingui | [0016](adr/0016-i18n-and-content.md) (Proposed) |
| Multilingual AI | **`LanguageService`** ports (detect, transcribe, normalise, extract, translate, synthesize); Indian-language specialist providers or open models + LLM; per-language eval gate | Code-mixed and romanised Indian input, speech in 7 languages, original always kept | One global speech API only | [0018](adr/0018-multilingual-ai-speech-and-text.md) (Proposed) |
| Web | **React 19 + Vite** | Admin SPA + lightweight `/l/:token` link pages | — | [0007](adr/0007-clients-and-sdk.md) |
| Mobile | **React Native CLI** | Camera/QR, offline SQLite, full native control | Expo (team preference for CLI; note: no OTA without `expo-updates`) | [0007](adr/0007-clients-and-sdk.md) |
| Client SDK | **`packages/sdk`**: query → selector → command | One data layer for web + mobile; UI never fetches directly | Per-app data code | [0007](adr/0007-clients-and-sdk.md) |
| Local DB | **op-sqlite + SQLCipher** (native), **wa-sqlite** (web) | PowerSync adapters; encrypted at rest on device | — | [0007](adr/0007-clients-and-sdk.md) |
| Cache / bus | **Valkey** | Session cache, shared rate limits, WS pub/sub, presence | Redis (license changes); nothing (needed at 2+ API nodes) | [0008](adr/0008-realtime-and-valkey.md) |
| Realtime (ephemeral) | **Hono WebSocket** + Valkey pub/sub; **SSE** for AI streaming | Presence and scan sessions only; DB rows come via PowerSync | Socket.IO / second data channel | [0008](adr/0008-realtime-and-valkey.md) |
| Object storage | **Cloudflare R2** | S3 API, no egress fees, presigned uploads | Self-hosted SeaweedFS/Garage (ops + durability burden), MinIO (archived) | [0009](adr/0009-object-storage-r2.md) |
| Video evidence upload | **R2 S3 multipart**, presigned parts, resumable, background transfer | Large videos on weak networks; bytes never pass through our API | Single PUT (not resumable), tus server (extra service) | [0013](adr/0013-video-evidence-multipart-upload.md) |
| Media processing | **ffprobe / ffmpeg** in a worker | Validate media, extract keyframes and previews | — | [0013](adr/0013-video-evidence-multipart-upload.md) |
| AI condition comparison | Staged pipeline + vision model; **model OPEN** | Explainable before/after findings for human review | Free-form whole-video prompts | [0014](adr/0014-ai-condition-comparison.md) |
| Sync swap boundary | **`SyncAdapter`** in `packages/sdk` | A future sync engine (own or another) is an adapter swap | Screens importing PowerSync directly | [0012](adr/0012-data-platform-evolution.md) |
| Jobs | **pg-boss** + transactional outbox | Queue lives in Postgres, enqueued in the same transaction as the business change | BullMQ/Redis (not transactional with business writes) | [0010](adr/0010-jobs-outbox-email.md) |
| Email | **Resend**, outbound system email only | Login OTP + transactional notices; **no email features** (guardrails §2) | — | [0010](adr/0010-jobs-outbox-email.md) |
| Errors | **Sentry** | Web, RN, Node in one place | — | [0011](adr/0011-hosting-and-operations.md) |
| Logs / metrics | **pino**, `postgres_exporter` + Grafana or Better Stack | Structured logs with `org_id`/`command_id`; DB health | — | [0011](adr/0011-hosting-and-operations.md) |
| Edge / TLS | **Caddy** | Automatic TLS, reverse proxy, already in use | Traefik, nginx | [0011](adr/0011-hosting-and-operations.md) |
| Hosting | **2 VPS in Mumbai** (app, db) + Docker Compose | Low latency for Indian users; DB isolated on a private network | Single box; managed PaaS (later) | [0011](adr/0011-hosting-and-operations.md) |
| CI/CD | **GitHub Actions** | Lint, typecheck, scenario tests, migrations, rolling deploy | — | [0011](adr/0011-hosting-and-operations.md) |
| Testing | **Vitest**, **Testcontainers** (real Postgres), E2E on golden path | Invariants tested against the real DB, not mocks | — | [ARCHITECTURE §12](ARCHITECTURE.md#12-testing-strategy) |
| AI | Provider/model **OPEN**; architecture fixed: proposal-only, redaction, tenant-scoped read tools | — | — | Open (decision #12) |

## Explicitly not used

- **Express.** Hono only.
- **MongoDB.** See ADR-0002.
- **Supabase or another managed Postgres.** Deferred; exit path documented in ADR-0002.
- **Appwrite / Firebase / own sync engine.** Future options only, gated by the ADR-0012 checklist.
- **Email inbox, chat, ticket or task features.** Banned by [scope-and-guardrails §2](../product/scope-and-guardrails.md#2-employer-non-overlap-hard-rule).
- **A second realtime channel for DB data.** PowerSync only.
- **Redis as a source of truth or for locks** that guard invariants.
