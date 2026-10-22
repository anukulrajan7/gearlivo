# ADR-0009: Object storage on Cloudflare R2

- **Status:** Accepted
- **Date:** 2026-10-22
- **PRD drivers:** AST-07, HND-02 (handover evidence), RNT-09/FIN-04 (PDFs), §9.2 cost discipline

## Context

Handover and inspection photos are **legal evidence** of custody and condition, so durability matters. Photo volume grows with every handover.

## Options considered

- **Cloudflare R2:** S3-compatible, no egress fees, managed durability.
- **Self-hosted SeaweedFS or Garage:** cheaper storage, but we would own disk failure, replication and off-site copies.
- **MinIO:** community edition archived in 2026. Rejected.

## Decision

**R2**, behind the S3 SDK only, so the provider can be swapped by configuration.

- Clients compress images to ~1600 px and strip EXIF/GPS before upload.
- Uploads and downloads use short-TTL presigned URLs, under a per-org key prefix.
- The API stores metadata (hash, size, uploader, linked record).
- On mobile, offline evidence is queued locally and uploaded on reconnect.
- The pgBackRest backup repository also lives in R2, in a separate bucket with separate credentials.

## Consequences

- **Easier:** no egress cost, no disk management.
- **Harder:** a dependency on Cloudflare. Mitigated because only the S3 API is used.
- **Must test:** an expired presigned URL, a cross-org key access attempt, offline photo upload after reconnect.
