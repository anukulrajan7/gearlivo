# Sync streams and leak tests: how it works

- **Status:** Current
- **Last updated:** 2026-12-12
- **Owner area:** `packages/db/sync`, `tests/sync-leak`, `infra/powersync`

## 1. What it does, in simple English

Think of a mail room. Every letter (a database row) is stamped with an org. The mail room sorts by the stamp on your badge (the signed login token), never by what you tell it at the counter. The sync streams are the sorting rules. A warehouse badge gets catalog letters but never the purchase-cost envelope. A technician badge gets only the org name card and its own name tag, so a new role fails closed. Where the analogy breaks: the mail room also checks that nothing is left behind in your bag, so the leak tests read the raw device file and its WAL bytes.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| CMD-027 / CMT-027 | A device only gets its org's rows that its role allows | `tests/sync-leak/test/role-scopes.test.ts`, `tokens-and-scope.test.ts` |
| CMD-028 / CMT-028 | Removed membership: sync stops and rows leave the device | `tests/sync-leak/test/tokens-and-scope.test.ts` |
| CAT-037 / CTT-038 | Purchase cost reaches the owner replica only | `tests/sync-leak/test/role-scopes.test.ts`, `packages/db/test/sync-config.test.ts` |
| WSP-014 / WST-014 | Role change moves the sync scope at the next token | `tests/sync-leak/test/tokens-and-scope.test.ts` |
| WSP-043 / WST-046 | One read-only org row with the lifecycle state syncs | `tests/sync-leak/test/role-scopes.test.ts` |
| STD-DB-37 | Publication and replication policy match the streams | `packages/db/test/sync-config.test.ts` |
| SHL-042 / WST-014 | `org_basics`, `me` for every role, `invites_owner` for the owner only | `tests/sync-leak/test/client-streams.test.ts`, `role-literals.test.ts` |
| WSP-012 | No invite token hash in the device bytes or the PowerSync storage database | `tests/sync-leak/test/storage-scan.test.ts` |

## 3. The step-by-step flow

1. **Screen / SDK:** not built yet. Devices use `@powersync/node` in the tests.
2. **API:** the auth module signs an ES256 token (300 s) with `org_id`, `role`, `sid`, and serves `/auth/jwks`.
3. **PowerSync service:** checks the signature against the JWKS and the audience, then runs `packages/db/sync/sync-config.yaml` with `auth.parameter('org_id')` and `auth.parameter('role')`.
4. **DB:** `0400_powersync_publication.sql` publishes seven tables and `0401_powersync_invite_publication.sql` adds `identity.invite` (with a column list). `powersync_repl` reads them through its own SELECT policy. The header comment of 0400, "Not published on purpose: identity.invite", is superseded by 0401 (0400 is applied history and is not edited).
5. **Device:** gets only the matching rows. A role change or removal gives a new token; the old rows leave at the next sync.

## 4. Where the data lives

| Table | Who receives it | Columns left out |
|---|---|---|
| `identity.organization` | owner, operations, warehouse | contact email, phone, working hours, flags |
| `identity.member` | owner (stream `team_owner`), operations (stream `team_operations`) | owner gets all columns. Operations gets names, roles and status only (WSP-036, spec section 3): no email, locale, joined or removed dates. Invites sync to the owner only (stream `invites_owner`, section 4a) |
| `catalog.model`, `asset_unit`, `asset_event`, `movement` | owner, operations, warehouse | none |
| `catalog.asset_financial` | owner only (`asset.cost.read`) | none |
| technician | `org_basics` and `me` only (section 4a) | everything else |

### 4a. Client streams and invites (T4b)

| Stream | Who receives it | What it carries |
|---|---|---|
| `org_basics` | all four roles, technician included | the caller's own org: id, name, timezone, lifecycle state. Clients read the org from `org_basics` only |
| `me` | all four roles | the caller's own active member row: name, locale, role. No email on purpose. `me.role` is display-only: the server `can()` decides every command |
| `invites_owner` | owner only (roles where `can(role, 'member.manage')`) | pending invites of the org: id, org, email, role, inviter, `expires_at`, `resend_count`, `created_at` |

- The technician role gets exactly `org_basics` and `me`, so it can show the org name and the lifecycle state, and nothing else.
- `invites_owner` filters `accepted_at IS NULL AND revoked_at IS NULL` on the server. It does not filter `expires_at`, because the stream cannot depend on the clock. An expired but still pending invite syncs to the owner. The client filters `expires_at` for display and for resend (leak test: `client-streams.test.ts`, "an expired but still pending invite syncs to the owner"). Revoked and accepted invites leave the device.
- `tests/sync-leak/test/role-literals.test.ts` ties the role literals in the yaml to `can(role, 'member.manage')` in `@gearlivo/domain`.

**Invite token hash (found by the storage scan, fixed by 0402).** `powersync_repl` needs table-wide SELECT on a published table, because its initial snapshot runs `SELECT *`. The publication column list only filters the WAL stream, not the snapshot. The PowerSync storage database (`gearlivo_powersync`, table `powersync.current_data`) kept the whole snapshot row. The scan in `tests/sync-leak/test/storage-scan.test.ts` found all six seeded hashes there (before the fix). `0402_invite_token_split.sql` moves the hash into `identity.invite_token`, which is not published and has no grant or policy for `powersync_repl`, then drops `identity.invite.token_hash`. After the fix the scan finds no hash, and the positive control (an invitee email) is still found. The storage database also still holds every other column of a published table that the streams do not select, so each new published column must be treated as stored in two places: devices and the PowerSync storage.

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
| PowerSync Sync Streams overview | 1.29.1 | https://docs.powersync.com/usage/sync-streams | stream definitions and parameters. [unverified]: the link was given in the task and not fetched in this session. The syntax in use was verified by running service 1.29.1 |
| PowerSync database setup (self-hosted) | 1.29.1 | https://docs.powersync.com/self-hosting/installation/database-setup | replication role, publication and the SELECT it needs. [unverified]: not fetched in this session. The table-wide SELECT need was verified by the leak stack (a column-level grant fails) |
| PowerSync self-hosted config | 1.29.1 | https://docs.powersync.com/configuration/powersync-service/self-hosted-instances | `client_auth.jwks_uri`, inline `jwks`, `audience`, `sync_config.path` |
| `@powersync/node` | 1.3.1 | https://docs.powersync.com/client-sdk-references/node | `PowerSyncDatabase`, `connect(connector, { params })`, `syncStream(name, params).subscribe()` |
