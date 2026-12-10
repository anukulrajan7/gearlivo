# Sync streams and leak tests: how it works

- **Status:** Current
- **Last updated:** 2026-12-10
- **Owner area:** `packages/db/sync`, `tests/sync-leak`, `infra/powersync`

## 1. What it does, in simple English

Think of a mail room. Every letter (a database row) is stamped with an org. The mail room sorts by the stamp on your badge (the signed login token), never by what you tell it at the counter. The sync streams are the sorting rules. A warehouse badge gets catalog letters but never the purchase-cost envelope. A technician badge gets nothing yet, so a new role fails closed. Where the analogy breaks: the mail room also checks that nothing is left behind in your bag, so the leak tests read the raw device file and its WAL bytes.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| CMD-027 / CMT-027 | A device only gets its org's rows that its role allows | `tests/sync-leak/test/role-scopes.test.ts`, `tokens-and-scope.test.ts` |
| CMD-028 / CMT-028 | Removed membership: sync stops and rows leave the device | `tests/sync-leak/test/tokens-and-scope.test.ts` |
| CAT-037 / CTT-038 | Purchase cost reaches the owner replica only | `tests/sync-leak/test/role-scopes.test.ts`, `packages/db/test/sync-config.test.ts` |
| WSP-014 / WST-014 | Role change moves the sync scope at the next token | `tests/sync-leak/test/tokens-and-scope.test.ts` |
| WSP-043 / WST-046 | One read-only org row with the lifecycle state syncs | `tests/sync-leak/test/role-scopes.test.ts` |
| STD-DB-37 | Publication and replication policy match the streams | `packages/db/test/sync-config.test.ts` |

## 3. The step-by-step flow

1. **Screen / SDK:** not built yet. Devices use `@powersync/node` in the tests.
2. **API:** the auth module signs an ES256 token (300 s) with `org_id`, `role`, `sid`, and serves `/auth/jwks`.
3. **PowerSync service:** checks the signature against the JWKS and the audience, then runs `packages/db/sync/sync-config.yaml` with `auth.parameter('org_id')` and `auth.parameter('role')`.
4. **DB:** `0400_powersync_publication.sql` publishes seven tables. `powersync_repl` reads them through its own SELECT policy.
5. **Device:** gets only the matching rows. A role change or removal gives a new token; the old rows leave at the next sync.

## 4. Where the data lives

| Table | Who receives it | Columns left out |
|---|---|---|
| `identity.organization` | owner, operations, warehouse | contact email, phone, working hours, flags |
| `identity.member` | owner (stream `team_owner`), operations (stream `team_operations`) | owner gets all columns. Operations gets names, roles and status only (WSP-036, spec section 3): no email, locale, joined or removed dates. Invites are not published |
| `catalog.model`, `asset_unit`, `asset_event`, `movement` | owner, operations, warehouse | none |
| `catalog.asset_financial` | owner only (`asset.cost.read`) | none |
| technician | nothing yet | all |

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| Service exits with PSYNC_R0001 | A stream query uses syntax the service rejects (for example `role IN ('a','b')`; use `OR`) | `packages/db/sync/sync-config.yaml` | service log `Sync config error` |
| Device gets 0 rows and no error | New table without a `powersync_repl` SELECT policy (PSYNC_S1145 warning) | `0400_powersync_publication.sql` | `PSYNC_S1145` |
| Device never connects | Wrong audience or key in `client_auth` | `infra/powersync/powersync.yaml` | `Sync stream started` missing |
| Old synced values found in the raw device DB after a scope shrink | `secure_delete` off; SQLite keeps freed pages and old `ps_oplog` payloads stay in them | the connection setup (`initializeConnection` in `tests/sync-leak/src/device.ts`; the future `packages/sdk`) | `PRAGMA secure_delete` returns 0 on the writer. Fix: open every connection with `PRAGMA secure_delete=ON` (founder decision 2026-12-10) |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/sync-leak-tests test
pnpm --filter @gearlivo/db test
```

Docker must be running. The test stack starts Postgres 17 and the PowerSync service 1.29.1 once for the whole package.

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| PowerSync Sync Streams | edition 3, service 1.29.1 | https://docs.powersync.com/sync/streams/queries | `auth.parameter('claim')`, `auto_subscribe`, schema-prefixed tables, a row needs an `id` column. Verified by running the service: `IN (literal list)` on a claim is rejected, `OR` of equalities works |
| PowerSync self-hosted config | 1.29.1 | https://docs.powersync.com/configuration/powersync-service/self-hosted-instances | `client_auth.jwks_uri`, inline `jwks`, `audience`, `sync_config.path` |
| `@powersync/node` | 1.3.1 | https://docs.powersync.com/client-sdk-references/node | `PowerSyncDatabase`, `connect(connector, { params })`, `syncStream(name, params).subscribe()` |
