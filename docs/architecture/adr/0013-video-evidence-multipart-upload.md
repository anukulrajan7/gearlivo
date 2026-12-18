# ADR-0013: Video evidence with resumable multipart upload to R2

- **Status:** Proposed (needs spike: `spikes/rn-multipart-upload/`)
- **Founder note (2026-12-18):** Founder approved all specs on 2026-12-18; this ADR still needs its spike before acceptance.
- **Date:** 2026-10-27
- **PRD drivers:** HND-02, HND-04, VND-03, VND-05, AST-07, §9.2 connectivity + cost discipline
- **Spec:** [Evidence, video upload & AI condition comparison](../../specs/evidence-video-ai/spec.md)
- **Note (2026-12-01, integration):** v1 photos use a single presigned PUT (evidence-video-ai EVD-005); the multipart path of this ADR starts at v1.x, with video. The ADR text and its status are unchanged.

## Context

- Handover, return, inspection and vendor-repair evidence now includes **video**: often tens to hundreds of MB, recorded on phones in warehouses and on customer sites with weak networks.
- A single-request upload fails and restarts from zero on every drop.
- Evidence is legal proof, so integrity and immutability matter.
- Vendors upload through secure links without an account.

## Options considered

### Option A: single presigned PUT

- **How:** one presigned URL; the whole file goes up in one request.
- **Pros:** simplest.
- **Cons:** not resumable; large files fail on mobile networks; no progress after a drop.

### Option B: S3-compatible multipart upload to R2 with presigned part URLs

- **How:**
  1. The API creates the multipart upload.
  2. The API returns presigned URLs per part.
  3. The client uploads the parts directly to R2.
  4. The API completes the upload with the part ETags.
- **Pros:** resumable per part, parallel, bytes never pass through our API, and it uses the standard S3 API (provider-portable).
- **Cons:** more client state; incomplete uploads must be cleaned up.

### Option C: a resumable-upload server (tus) in front of R2

- **Pros:** a mature resume protocol.
- **Cons:** another service to run, and bytes flow through our servers (bandwidth cost).

## Decision (proposed)

**Option B.**

- **Client:**
  - Records → (optionally) transcodes/compresses → computes **SHA-256** of the file → persists upload state (`evidence_id`, `upload_id`, part size, completed part numbers + ETags) in local SQLite → uploads parts with retry/backoff.
  - It **resumes from the last confirmed part** after network loss or an app restart.
  - On mobile, uploads use a background-capable transfer (iOS background `URLSession`, Android WorkManager). This needs a native module with the React Native CLI.
- **API:**
  - `evidence.createUpload` validates the permission (or link-token scope), declared size, duration and MIME type, then returns the upload id and part URLs.
  - `evidence.completeUpload` completes the multipart upload and records metadata (hash, size, duration, uploader, linked record).
  - The evidence record is **immutable** after completion.
- **Storage:**
  - Key layout: `org/<org_id>/evidence/<evidence_id>/<file>`.
  - Presigned URLs have short TTLs.
  - An R2 lifecycle rule aborts incomplete multipart uploads.
- **Worker:** `ffprobe` validates container, duration and codec, extracts keyframes for AI (ADR-0014), and produces a lightweight preview. Metadata (location and similar) is stripped.
- **Vendors:** the same flow through a capability link scoped to one action, with limits on file count and size.

**To verify in the spike (no numbers are assumed here):**
- R2's minimum and maximum part size, maximum part count, and whether parts must be equal-sized.
- R2's lifecycle options for aborting incomplete uploads.
- Presigned UploadPart support from React Native.
- Background upload reliability on iOS and Android.

## Consequences

- **Easier:** reliable large uploads on bad networks; no media bandwidth through the API; portable to any S3 provider.
- **Harder:**
  - Client upload state machine.
  - A native background-upload module (React Native CLI).
  - Storage cost grows with video, so duration and size caps and compression matter.
- **Must test:** resume after a drop, resume after an app kill, a duplicate complete call, a hash mismatch, an expired part URL, a vendor link exceeding its limits, cross-org key access.
