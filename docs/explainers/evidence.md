# Evidence photo upload (server): how it works

- **Status:** Current
- **Last updated:** 2026-12-18
- **Owner area:** `apps/api/src/modules/evidence`, `apps/worker/src/evidence`, `packages/contracts/src/evidence.ts`, migration `0590`

## 1. What it does, in simple English

Uploading an evidence photo is like posting a parcel with a signed delivery slip. The API does not carry the parcel. It writes a slip (a presigned URL) that says: "this exact parcel, this size, this type, to this one shelf, valid 15 minutes". The phone or browser takes the parcel to the store itself. Then it tells the API "I delivered it". A background worker opens the parcel, counts the bytes, computes the SHA-256 fingerprint, and only then does the item count as `stored` (EVD-016). Where it differs from a real post office: the store (RustFS in dev, Cloudflare R2 in production) cannot enforce a 10 MB cap by itself, so the API refuses to write a slip for a bigger parcel.

Downloads work the same way in reverse: the API checks who you are and that the photo is `stored`, then hands out a 2-minute read URL.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| EVD-004 | Over 10 MB, a wrong type, or a 13th photo in a step is refused before anything is signed | `apps/api/test/evidence.test.ts` |
| EVD-005 | One presigned PUT with signed size, type and `If-None-Match: *`, under the org key prefix | `apps/api/test/evidence.test.ts` |
| EVD-009 | `completeUpload` checks the object exists with the declared size, then queues the worker | `apps/api/test/evidence.test.ts` |
| EVD-010 | The worker streams the object through SHA-256; a different hash ends `integrity_failed` | `apps/worker/test/evidence.test.ts` |
| EVD-011 | Uploads nobody completed expire and the partial object is deleted | `apps/worker/test/evidence.test.ts`, `packages/db/test/evidence-expired-refs.test.ts` |
| EVD-012 | A second PUT to the same key fails (write-once) | `apps/api/test/evidence.test.ts` |
| EVD-013 | Downloads only by short presigned GET, only within the caller's organization | `apps/api/test/evidence.test.ts` |
| EVD-015 | The worker checks the first bytes against the declared type (`invalid_media`) | `apps/worker/test/evidence.test.ts` |
| EVD-016 | Only `stored` items are served and counted | `apps/api/test/evidence.test.ts` |
| STD-TEST-26 | 401, 403 and 429 on the routes; denied command in the audit log | `apps/api/test/evidence.test.ts` |
| STD-DB-10 | The expiry function reads across organizations but returns only two ids | `packages/db/test/evidence-expired-refs.test.ts` |

## 3. The step-by-step flow

1. **Screen / SDK:** the counter and action screens call `useEvidenceUpload` (`packages/sdk/src/core/evidence/upload.ts`, S2-T18). The client makes the `evidence_id` and the `command_id`, hashes the file, and sends `evidence.createUpload`.
2. **API `evidence.createUpload`:** `commands/create-upload.ts`. Order: size cap, assigned-scope check (`requireScope('evidence.capture')` against the linked action's assignee; an item with no action link cannot satisfy it, so only owner and operations may capture it), linked record exists, per-step cap (advisory lock so parallel calls cannot pass 12; counts `stored` rows and `uploading` rows younger than the 15 minute PUT URL), insert `evidence_item` as `uploading`, sign the PUT with `s3-storage.ts`. The result holds the URL and the headers the client must send (`content-type`, `content-length`, `if-none-match: *`). It never holds credentials.
3. **Client to store:** a plain `PUT` straight to RustFS or R2. A wrong size or type fails the signature (403); a second PUT to the key gets 412.
4. **API `evidence.completeUpload`:** `commands/complete-upload.ts`. `HEAD` the object (missing is `UPLOAD_INCOMPLETE object_missing`, a different size is `size_mismatch`), then add the outbox row `evidence.upload_completed`. The same assigned-scope check runs first.
5. **Outbox to worker:** the relay in `apps/worker/src/worker.ts` hands that topic to the `evidence-verify` pg-boss queue (one job per evidence id).
6. **Worker `verifyEvidence`:** `apps/worker/src/evidence/verify.ts`. Locks the row, streams the object into SHA-256, compares size and hash, checks the file's first bytes, and writes `stored`, `integrity_failed` or `invalid_media`.
7. **Expiry sweep:** every `EVIDENCE_SWEEP_SECONDS` the worker calls `evidence.expired_upload_refs()` (migration 0590), deletes the partial object and sets `upload_expired`. A row with a pending `evidence.upload_completed` outbox row is skipped, so a slow relay never loses a completed upload.
8. **Download:** `GET /v1/evidence/{evidence_id}/download` (`download-route.ts`): `can('evidence.view')` first (a role with no access gets 403 before any lookup), then the row read under the caller's organization (RLS) and the assigned-scope check against the linked action, status must be `stored`, then a presigned GET valid 120 s, `Cache-Control: no-store`.

Limits live in one place: `evidenceLimits` in `packages/contracts/src/evidence.ts` (10 MB, 12 photos per step, 15 minute PUT URL, 120 s GET URL, 7 day upload expiry).

## 4. Where the data lives

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| `evidence.evidence_item` | Metadata only: key, declared size and SHA-256, status, link to a rental, line, action or asset | `tenant_isolation`: scoped by `org_id`; plus `definer_expired_upload_refs` for `migrator`, open only inside the 0590 function | No. `app_user` may UPDATE only `status`, `size_bytes_stored`, `sha256_computed`, `updated_at`; a trigger freezes a `stored` row (EVD-012) |
| `platform.outbox` | The `evidence.upload_completed` event | `tenant_isolation` | Insert-only for the API |
| Object store | The photo bytes at `org/<org_id>/evidence/<evidence_id>/original` | Bucket is private; only presigned URLs | Write-once by header; deleted only by the expiry sweep or the retention job (EVD-017, later) |

Statuses used by v1: `uploading`, `stored`, `integrity_failed`, `invalid_media`, `upload_expired`, `superseded` (set by a later lane).

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| Browser PUT fails with an opaque network error | CORS policy missing or does not list the web origin or the `if-none-match` header | Bucket CORS; `prepareBucket()` in `s3-storage.ts` (dev), R2 dashboard (prod) | `request_id` of the createUpload call |
| PUT answers 403 `SignatureDoesNotMatch` | Client sent another size or type than it declared, or changed the host (a proxy) | The headers in the createUpload result; `S3_PUBLIC_ENDPOINT` | `org_id`, `command_id` |
| PUT answers 412 | The key already has an object (second PUT, write-once) | Storage key in `evidence_item` | `org_id`, `evidenceId` |
| Item stays `uploading` after complete | `S3_*` not set on the worker, worker down, or the outbox row is pending | `platform.outbox` (topic `evidence.upload_completed`), worker log "S3_* is not set" | `outboxId`, `evidenceId` |
| Item ends `integrity_failed` | The bytes differ from the declared SHA-256, or the object is gone | `sha256_computed` vs `sha256_declared` | `orgId`, `evidenceId`, `outcome` |
| Item ends `invalid_media` | The file's first bytes do not match its declared type | `looksLike()` in `verify.ts` | `orgId`, `evidenceId` |
| Download answers 403 for a warehouse or technician user | The item is not linked to an action assigned to them (an asset-only or rental-only item never is). The read 403 is not written to the audit log, by design: a read is not a command | `evidence_item.action_id`, `smart_action.assignee_id` | `request_id` |
| createUpload answers `MEDIA_LIMIT_EXCEEDED` too early | Live `uploading` rows count toward the 12 for 15 minutes after creation; after that they stop counting | `created_at` vs `putUrlSeconds` | `command_id` |
| An expired upload is not swept | It has an unpublished `evidence.upload_completed` outbox row; it is swept after the relay publishes it and verify has run or the next sweep finds it still `uploading` | `platform.outbox` | `evidenceId` |
| Download answers 404 for a photo that exists | Status is not `stored`, or the caller is in another organization (RLS hides it) | `evidence_item.status` | `request_id` |
| **Verify on first R2 deploy** (three facts the spike could not test, no R2 credentials then): (1) R2 accepts a signed `content-length` header on a presigned PUT; (2) R2 honours a signed `If-None-Match: *` on PUT (second PUT should give 412); (3) the exact CORS preflight response headers R2 sends for PUT with `content-type` and `if-none-match`. Also an expired R2 URL gives 403 without CORS headers, which a browser shows as an opaque error | Run `spikes/storage-put` with `STORES=r2 node --env-file=.env run.mjs` against a dev bucket before the first production release | `spikes/storage-put/RESULT.md` section "R2: not tested" | n/a |
| Presigned URL expires before the upload finishes on a slow link | 15 minute lifetime (EVD-OQ-03) | `evidenceLimits.putUrlSeconds` | `command_id` |
| A replayed `createUpload` returns an old URL | The stored command result (CMD-010) holds the URL signed at first call | `platform.command_log` | `command_id` |

## 6. How to debug it locally

```sh
# start Postgres, Valkey and RustFS (S3_ACCESS_KEY and S3_SECRET_KEY must be in .env)
docker compose -f infra/docker-compose.yml up -d postgres valkey rustfs
# run the tests (Testcontainers starts its own RustFS and Postgres)
pnpm --filter @gearlivo/api exec vitest run test/evidence.test.ts
pnpm --filter @gearlivo/worker exec vitest run test/evidence.test.ts
# find an item and its job
psql ... -c "select id, status, size_bytes_declared, size_bytes_stored from evidence.evidence_item order by created_at desc limit 5"
psql ... -c "select topic, published_at, attempts from platform.outbox where topic = 'evidence.upload_completed' order by created_at desc limit 5"
```

Environment (API and worker read the same names): `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` (all four or none), `S3_REGION` (default `auto`; use `us-east-1` for RustFS), `S3_FORCE_PATH_STYLE` (default true), API only: `S3_PUBLIC_ENDPOINT`, `S3_PREPARE_BUCKET` (dev: create the bucket and set CORS from `WEB_ORIGINS`; refused in production); worker only: `EVIDENCE_SWEEP_SECONDS`. Production R2 CORS policy: see `spikes/storage-put/RESULT.md`.

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` | 3.1193.0 | https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/ | The presigner signs `content-length` only if it is in `signableHeaders`; `unhoistableHeaders` keeps `if-none-match` a header, not a query field; `requestChecksumCalculation: 'WHEN_REQUIRED'` stops extra CRC32 headers (all from `spikes/storage-put/RESULT.md`, run against RustFS) |
| RustFS | 1.0.7 | https://github.com/rustfs/rustfs | Dev and CI S3 store; honours `If-None-Match` (412), 403 on expiry; `/health` endpoint |
| Cloudflare R2 presigned URLs and CORS | read 2026-12-18 (spike) | https://developers.cloudflare.com/r2/api/s3/presigned-urls/ | Presigned POST is not supported, so PUT; works only on the `r2.cloudflarestorage.com` domain; expiry 1 s to 7 days. Three items **[unverified]**, see section 5 |
| pnpm `minimumReleaseAgeExclude` | pnpm 10 | https://pnpm.io/settings#minimumreleaseageexclude | The workspace delays new package versions; the 15 `@aws-sdk/*` entries in `pnpm-workspace.yaml` exist because `@aws-sdk/client-s3` 3.1193.0 and its credential-provider tree were published inside that window and are pinned on purpose. Remove them once each version is older than the window |
| pg-boss | 12.42.1 | https://github.com/timgit/pg-boss | `policy: 'short'` with a `singletonKey` queues one job per evidence id |
