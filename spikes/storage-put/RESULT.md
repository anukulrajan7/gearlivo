# RESULT: storage-put

- **Date:** 2026-12-18
- **Overall:** PASS. 55 of 56 checks met their expectation on RustFS and Garage; the one miss is Garage ignoring `If-None-Match: *` on PUT (a finding, not a blocker). Real R2 was **not tested** (no `R2_*` credentials in the environment).
- **Done by:** Claude Code agent, one run from a clean `docker compose down -v` (`npm run all`, 21 s including image start).
- **Brief:** [wave-2 approval packet](../../docs/plans/2026-12-18-wave-2-approval-packet.md) section 5 row 2. Requirements: EVD-004, 005, 009 to 013, 015 to 017; ADR-0009; ADR-0013 (v1.x, not in scope).

## Versions

| Item | Version |
|---|---|
| `@aws-sdk/client-s3`, `s3-request-presigner`, `s3-presigned-post` | 3.1193.0 (all three) |
| Playwright / Chromium | 1.66.0 (same as the repo) / headless Chromium |
| Node / Docker | 24.15.0 / server 29.9.2, arm64 |
| RustFS | `rustfs/rustfs:1.0.7` |
| Garage | `dxflrs/garage:v2.6.0` |

SDK note: with `@aws-sdk/client-s3` 3.x the presigner signs `content-length` only when it is passed in `signableHeaders` (`new Set(['content-type', 'content-length'])`); then `X-Amz-SignedHeaders=content-length;content-type;host`. `requestChecksumCalculation: 'WHEN_REQUIRED'` keeps the SDK from adding CRC32 headers to the signed request.

## The two stores

ADR-0009 rejects MinIO ("community edition archived in 2026") for the decision and names SeaweedFS and Garage as the self-hosted alternatives it also did not choose for production. It says nothing about dev or test, so any S3-compatible store is allowed there as long as the code uses only the S3 API. MinIO was not used.

| | RustFS | Garage |
|---|---|---|
| Image | `rustfs/rustfs:1.0.7` (Docker Hub, pushed 2026-11-26) | `dxflrs/garage:v2.6.0` (Docker Hub, 2026-11-24) |
| Image size on disk | 444 MB | 94 MB (scratch image, no shell) |
| Licence | Apache-2.0 (repo LICENSE) | AGPL-3.0 (repo LICENSE); fine as a separate dev/CI service, we link no code |
| Setup | none: env `RUSTFS_ACCESS_KEY` (3+ bytes), `RUSTFS_SECRET_KEY`; bucket created by the SDK | needs a config file, then `layout assign`, `layout apply`, `key import`, `bucket create`, `bucket allow` (`setup-garage.sh`, about 3 s) |
| First HTTP answer after `up` | 0.2 s | 0.7 s (but not usable until layout is applied) |
| Memory idle | 117 MiB | 52 MiB |
| CORS config | `PutBucketCors` through the SDK; works, preflight 200 | `PutBucketCors` through the SDK; works, preflight 200 |
| Auth / health | `/health` returns 200 | no health route; `GET /` returns 403 |
| S3 gaps hit | none in the tested set | `If-None-Match: *` on PUT is ignored (second PUT returned 200, not 412). Expired URL answers 400 `Date is too old`, not 403 |
| Error codes vs R2 | expired URL 403 `AccessDenied` (R2: 403 `ExpiredRequest`) | expired URL 400 |

## What was tested (both stores, same script, key `org/<org_id>/evidence/<uuid>/original`)

| Check | RustFS | Garage |
|---|---|---|
| Presigned PUT, `Content-Length` and `Content-Type` signed, 600 s expiry | pass | pass |
| Browser (Chromium, origin `http://localhost:5173`) PUT of 9 MB, exact size and type | 200, 75 ms | 200, 56 ms |
| CORS preflight (`OPTIONS`) seen and answered | 200, 1 ms, `Access-Control-Max-Age: 3600` | 200, 1 ms |
| Browser PUT of 11 MB to a URL signed for 9 MB | 403, no object left | 403, no object left |
| Browser PUT of 300 KB to a URL signed for 9 MB | 403 | 403 |
| Browser PUT of 11 MB to a URL signed for 11 MB | 200 (storage has no cap; the server must refuse to sign) | 200 |
| Browser PUT with the wrong `Content-Type` | 403 `SignatureDoesNotMatch` | 403 |
| PUT from a non-allowed origin | blocked by CORS | blocked by CORS |
| Second PUT to the same key | 200 (overwrites) | 200 (overwrites) |
| `If-None-Match: *` signed into the PUT (write once) | second PUT 412 | **second PUT 200 (ignored)** |
| `x-amz-checksum-sha256` signed, right bytes / wrong bytes | 200 / 400 `BadDigest` | 200 / 400 `InvalidDigest` |
| PUT after expiry (2 s URL) | 403 | 400 |
| Presigned POST policy `content-length-range 1..10 MB`, `eq Content-Type`: 9 MB / 11 MB / wrong type | 204 / 400 `EntityTooLarge` / 400 | 204 / 400 (size not matching policy) / 400 |
| `HEAD` size and type, then the object streamed through sha256: equals the sent bytes | pass | pass |
| Unauthenticated GET (bucket private) | 403 | 403 |
| Presigned GET (3 s expiry) fresh, 9 MB read in the browser; `response-content-disposition` honoured | pass | pass |
| Presigned GET after expiry | 403 | 400 |
| Presigned GET with the key swapped to another org's prefix | 403 | 403 |

## Size enforcement: what worked

- **PUT binds the size exactly, it does not cap it.** `Content-Length` is a signed header: any body of another length fails with 403, before the body is stored (11 MB against a 9 MB URL was refused in 2 to 43 ms, nothing written). A browser cannot fake it, because it sets `Content-Length` from the Blob itself. But a URL signed for 11 MB accepts 11 MB: the 10 MB limit (EVD-004, §8.1: 12 files per step, 10 MB each) is enforced by the server **before it signs**, from the declared size in `evidence.createUpload`.
- **POST policy has a real range** (`content-length-range`), and both stores enforce it. Its advantage over PUT is small here, because the declared size is known at signing time anyway and an exact bind is stricter than a range.
- **R2 does not support presigned POST** ("`POST` (multipart form uploads via HTML forms) is not currently supported", Cloudflare R2 presigned URLs docs, read 2026-12-18). Production is R2 (ADR-0009), so the POST path could never be used there. That settles it.

## Recommendation

1. **(a) Dev/CI store: RustFS `1.0.7`.** One container, no init step (bucket and CORS through the SDK), Apache-2.0, and its error behaviour is closest to R2 (403 on expiry, `If-None-Match` honoured). Garage is the smaller image but needs a layout init and ignores `If-None-Match`, so it would hide a write-once bug.
2. **(b) Use the presigned PUT, not POST policy.** `createUpload` rejects declared size above 10 MB (EVD-004), then signs `Content-Length`, `Content-Type` and `If-None-Match: *`, 600 s expiry, key `org/<org_id>/evidence/<evidence_id>/original`; R2 cannot do POST at all.

## Findings the specs need

- **Overwrite:** storage lets a second PUT replace the object while the URL lives. Sign `If-None-Match: *` into the PUT so the key is write-once (RustFS 412; R2 lists `If-None-Match` as supported on PutObject, not run here). The client must send that header and the bucket CORS must allow it. EVD-012 immutability is also kept by the record status, but the write-once header closes the window between the hash check and the URL expiry.
- **Storage-side hash:** signing `x-amz-checksum-sha256` (base64 of the client's SHA-256) makes the store itself reject a body that differs (400 on both). The worker must still compute and store the hash (EVD-010), but this catches corruption in flight, with no extra read. R2 documents SHA-256 as a composite checksum type on its S3 API; PutObject with this header was **not** tested on R2.
- **Tests must assert 4xx, not an exact code** for expired URLs (Garage 400, RustFS and R2 403).
- **Preflight:** a PUT with `Content-Type` always triggers one `OPTIONS`; with `MaxAgeSeconds: 3600` the browser caches it. A mobile app (React Native) does not preflight.
- **EVD-011 cleanup:** a rejected PUT leaves no object, so a "partial object" can only come from an uploaded-but-never-completed PUT. The cleanup job can delete by prefix and `LastModified`.
- **ADR-0013 (v1.x, not tested):** multipart needs `CreateMultipartUpload` and presigned `UploadPart` URLs. Cloudflare's limits page gives 10,000 parts and a 5 GiB single-request maximum; part-size minimums, lifecycle abort rules and the other items ADR-0013 lists "to verify" were not touched here.

## Worker hash-check design (EVD-009, EVD-010, EVD-015)

1. `evidence.completeUpload` (online) runs `HeadObject`: missing key gives `UPLOAD_INCOMPLETE` `object_missing`; `ContentLength` different from the declared size gives `size_mismatch`; `ContentType` different gives `invalid_media`. A repeated call returns the stored result (CMD-010).
2. It then enqueues one worker job per evidence id (idempotent on retry).
3. The worker streams `GetObject` into `crypto.createHash('sha256')` with a `for await` loop (constant memory, the 9 MB test file arrives in a few chunks), counts the bytes, compares hash and count with the declared values. Mismatch: status `integrity_failed`, ask for a re-upload; match: continue to image validation (format and dimensions, preview), then `stored`.
4. The same job deletes nothing on success. On failure it keeps the object for audit until the retention job (EVD-017) and never serves it, because download needs status `stored` (EVD-013, EVD-016).
5. Downloads: `GetObject` presigned with a short expiry (the test used 3 s; production should pick EVD-OQ-03's value) and `ResponseContentDisposition`. The bucket stays private; an unauthenticated GET and a key swapped to another prefix both fail.
6. The reference code is `streamHash()` in `run.mjs`.

## Compose snippet for S2-T4 (tested: starts healthy in 5 s)

```yaml
  # Dev and e2e S3 store only. Never part of infra/deploy/ (production is R2, ADR-0009).
  rustfs:
    image: rustfs/rustfs:1.0.7
    environment:
      RUSTFS_ACCESS_KEY: ${S3_ACCESS_KEY:?set S3_ACCESS_KEY in .env}
      RUSTFS_SECRET_KEY: ${S3_SECRET_KEY:?set S3_SECRET_KEY in .env}
    ports:
      - '127.0.0.1:19000:9000'
    volumes:
      - rustfs-data:/data
    healthcheck:
      test: ['CMD', 'curl', '-fs', 'http://127.0.0.1:9000/health']
      interval: 5s
      timeout: 3s
      retries: 10
```

Add `rustfs-data:` under `volumes:`. The app creates the bucket and applies CORS (`PutBucketCors`) at startup in dev and in test setup, as `prepareBucket()` does in `stores.mjs`. The access key must be at least 3 bytes. Pin the tag; `1.1.0-preview.2` exists and is not used.

## R2: not tested, what to expect

No `R2_*` variables were present, so the same script was not run against R2. From the Cloudflare docs (R2 presigned URLs, R2 CORS, R2 S3 API compatibility, R2 limits):

- Endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, region `auto`, virtual-hosted or path style both work in the SDK. Presigned URLs work only on that domain, not on a custom domain.
- Expiry 1 s to 7 days. Signed `Content-Type` mismatch gives 403 `SignatureDoesNotMatch`. An expired URL gives 403 `ExpiredRequest`, **without CORS headers**, so browser JavaScript sees an opaque network error rather than a readable 403 and cannot tell expiry from a CORS failure; the SDK should refresh the URL before it lapses, and treat an opaque failure as "ask for a new URL".
- Presigned POST: not supported.
- CORS is set in the dashboard, with `cf r2 buckets cors replace` or `wrangler r2 bucket cors set` (the CLI JSON shape differs from the S3 one; the S3 `PutBucketCors` is also listed as supported). Propagation can take up to 30 s. Policy for the dev bucket (add the real web origins for staging and production):

```json
[
  {
    "AllowedOrigins": ["http://localhost:5173"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["content-type", "if-none-match", "x-amz-checksum-sha256"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

- Ports cannot be wildcarded in `AllowedOrigins`; list each dev origin.
- Not verified without credentials: that R2 accepts a signed `content-length` header on a presigned PUT (the docs example only shows `ContentType`), the signed `If-None-Match` and `x-amz-checksum-sha256` headers, and the exact preflight response headers. These three are the first things to run when a dev bucket exists: `STORES=r2 node --env-file=.env run.mjs`.

## Not tested

- Real R2 (no credentials).
- A real phone or React Native `fetch`/background upload (EVD-008 is v1.x).
- Safari and Firefox (Chromium only).
- Concurrent uploads, throughput, and uploads over a slow link (a 9 MB PUT on loopback is not a field figure).
- ADR-0013 multipart upload and lifecycle abort rules.
- `x-amz-checksum-sha256` and `If-None-Match` from a browser (both were sent from Node; the browser run used only `Content-Type`).

## Cleanup

- [x] Spike code stays in `spikes/storage-put/`; nothing is copied to `apps/` or `packages/`.
- [x] No secrets committed: the credentials in `docker-compose.yml`, `stores.mjs` and `garage.toml` are throwaway local values; real R2 values go in an ignored `.env` (`.env.example` only).
- [x] `npm run down` removes the containers and volumes.
