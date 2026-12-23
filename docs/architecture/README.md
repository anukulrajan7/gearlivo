# Architecture decision log

- **Full design:** [`ARCHITECTURE.md`](ARCHITECTURE.md)
- **Stack at a glance:** [`TECH-STACK.md`](TECH-STACK.md)

**Rule:** a decision moves to `ACCEPTED` only when its ADR exists in [`adr/`](adr/) with at least two options compared and the tradeoffs written down.

## Decisions

| # | Decision | PRD driver | Status | ADR |
|---|---|---|---|---|
| 1 | Reservation concurrency (exclusion constraint) | §5.1 #1, §5.2, RNT-02, AST-08 | ACCEPTED (founder, 2026-12-18; Option C) | [0001](adr/0001-reservation-concurrency.md) |
| 2 | Database: PostgreSQL, self-hosted | §5.1, §9.2 | ACCEPTED | [0002](adr/0002-database-postgresql-self-hosted.md) |
| 3 | Modular monolith in Turborepo | §9.2 growth path | ACCEPTED | [0003](adr/0003-modular-monolith-turborepo.md) |
| 4 | Sync: PowerSync reads + two write paths | §3.4, §9.2, §9.4 | ACCEPTED | [0004](adr/0004-sync-powersync-and-write-paths.md) |
| 5 | API: Hono + Hono RPC + zod-openapi | CFG-03, §6 | ACCEPTED | [0005](adr/0005-api-hono-rpc-openapi.md) |
| 6 | Identity, RBAC/ABAC, tenancy, capability links | FND-02, CUS-04, VND-03, §5.1 #10 | ACCEPTED | [0006](adr/0006-identity-authorization-tenancy.md) |
| 7 | Clients (React 19, RN CLI) + shared SDK | §1.3, §3.4 | ACCEPTED | [0007](adr/0007-clients-and-sdk.md) |
| 8 | Realtime beyond sync + Valkey | §9.2 | ACCEPTED | [0008](adr/0008-realtime-and-valkey.md) |
| 9 | Object storage: Cloudflare R2 | AST-07, HND-02 | ACCEPTED | [0009](adr/0009-object-storage-r2.md) |
| 10 | Jobs, outbox, email (pg-boss, Resend) | COM-01..05, §5.1 #7 | ACCEPTED | [0010](adr/0010-jobs-outbox-email.md) |
| 11 | Hosting & operations (1 VPS Mumbai at launch, split later; Amendment 1, H-27; Amendment 2: 35-day backups + erasure-ledger replay, LGL-OQ-14) | §9.2, §9.4 | ACCEPTED (amended 2026-10-29); Amendment 2 ACCEPTED (founder, 2026-12-01) | [0011](adr/0011-hosting-and-operations.md) |
| 12 | AI orchestration: provider/model, eval set, metering | AI-01..04, §6 | OPEN (principles fixed in ARCHITECTURE §10) | — |
| 13 | MVP slice & P0 dependency graph | §8.2, §9.3 #9 | OPEN (first three specs drafted) | [specs](../specs/README.md) |
| 14 | Data platform evolution: swappable sync, Postgres stays system of record | §5.1, §9.2 | DEFERRED | [0012](adr/0012-data-platform-evolution.md) |
| 15 | Video evidence: resumable multipart upload to R2 | HND-02, VND-03 | PROPOSED (spike) | [0013](adr/0013-video-evidence-multipart-upload.md) |
| 16 | AI condition comparison (before vs after) | AI-09, HND-05, §6.3 | PROPOSED (spike; model OPEN) | [0014](adr/0014-ai-condition-comparison.md) |
| 17 | UI stack and token pipeline (shadcn/ui + RN Reusables, DTCG tokens) | §3.4, §9.4 accessibility | ACCEPTED 2026-10-30 (spike picks RNR or fallback; palette amendment Ink + Indigo on Radix Colors v3 is in the ADR, checked 2026-12-01) | [0015](adr/0015-ui-stack-and-tokens.md) |
| 18 | i18n and content (i18next + ICU, org timezone, INR); 7 languages (amended 2026-10-28) | §3.4, §2.2 market entry | ACCEPTED 2026-10-30 (typography and shaped-PDF amendment is in the ADR, checked 2026-12-01) | [0016](adr/0016-i18n-and-content.md) |
| 19 | Multilingual AI: understanding, speech, translation (`LanguageService`) | AI-01..05, AI-07, COM-08 | PROPOSED (spike `spikes/indic-language-eval/`) | [0018](adr/0018-multilingual-ai-speech-and-text.md) |
| 20 | AI intake orchestration: staged pipeline (detect → extract → validate against DB → propose); provider/model stays decision #12 | AI-01..04 | PROPOSED (spike `spikes/ai-intake-eval/`) | [0017](adr/0017-ai-intake-orchestration.md) |
| 21 | Platform operator access and cross-tenant platform data (`platform_ops` role with no `BYPASSRLS`, support grants in the tenant path, `analytics.*` and platform-only tables, privacy queue, legal-request archive access (legal-request archive access not built in v1), audited cross-tenant reads) | §9.2, FND-06, BIZ-15, BIZ-17..21, BIZ-27 | ACCEPTED (founder, 2026-12-01; option (c): no operator archive access in v1) | [0019](adr/0019-platform-operator-access.md) |
| 22 | Payment gateway (v1.x): hosted checkout, signed idempotent webhooks; operators' customer money settles to the operator's own account (D-12) | BIZ-12, BIZ-14, FIN-07, §5.1 #7, #9 | PROPOSED 2026-12-01 (stub; v1 stays manual). Founder direction 2026-12-01: online customer payments planned for v1.x, money straight to the operator's own account (D-12), only after a CA or lawyer confirms the RBI aggregator position in writing | [0020](adr/0020-payment-gateway.md) |
| 23 | Marketing site hosting: same origin on the one VPS (H-27) vs separate origin vs edge proxy | BIZ-01..09, BIZ-22, §9.4 | ACCEPTED (founder, 2026-12-01; same origin on the one VPS at launch, edge host later on triggers) | [0021](adr/0021-marketing-site-hosting.md) |
| 24 | ID-only lookups across organizations for background work (which organization has a due email, a late laptop, a delivery webhook) | COM-01..05, §5.1, §9.2 | PROPOSED 2026-12-23 (founder decision; notifications part D waits for it) | [0022](adr/0022-id-only-cross-organization-lookups.md) |

## Non-negotiable invariants (from PRD §5.1)

The architecture makes these hard to violate, not just "handled in app code":

1. No serialized unit in two overlapping active rentals.
2. Availability = correct state ∧ no conflicting reservation ∧ readiness passed.
3. Every custody change is a recorded movement event (actor, asset, from/to, time, proof).
4. Unverified vendor updates cannot finalize repairs, charges or availability.
5. Approval ≠ execution: nothing is allocated before authorization.
6. A partial return never completes the rental or releases deposit for unreturned items.
7. Client retries never create duplicate committed outcomes.
8. Time-based charges are explicit about calendar dates, timezone, billing period and event time.
9. Money changes are new events or reversals, never silent overwrites.
10. External links are scoped, expiring, revocable and leak nothing else.

## Blocking questions (non-technical)

- [ ] Employment/IP agreement review: side-project clause and overlap with the employer's task/ticketing product (PRD §8.3, risk #1). **Resolve before writing product code.** It also gates `rental-messaging` (COM-08) and `ai-voice-receptionist` (AI-07) under founder decision H-23.
- [ ] Trademark and domain check for "Gearlivo".
