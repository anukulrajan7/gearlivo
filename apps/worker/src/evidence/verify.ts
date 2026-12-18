import { createHash } from 'node:crypto';
import type pg from 'pg';
import type { Logger } from '../logger.ts';
import type { EvidenceStorage } from './storage.ts';

export const evidenceVerifyQueue = 'evidence-verify';
export const uploadCompletedTopic = 'evidence.upload_completed';

export interface EvidenceRef {
  orgId: string;
  evidenceId: string;
}

export interface EvidenceDeps {
  pool: pg.Pool;
  storage: EvidenceStorage;
  logger: Logger;
}

export type VerifyOutcome = 'stored' | 'integrity_failed' | 'invalid_media' | 'skipped';

interface ItemRow {
  status: string;
  storage_key: string;
  content_type: string;
  size_bytes_declared: string;
  sha256_declared: Buffer;
}

// EVD-015 (v1: format). The first bytes must match the declared type; dimensions and the preview are not checked yet.
export function looksLike(contentType: string, head: Buffer): boolean {
  const startsWith = (bytes: number[], at = 0) => bytes.every((byte, i) => head[at + i] === byte);
  switch (contentType.toLowerCase()) {
    case 'image/jpeg':
      return startsWith([0xff, 0xd8, 0xff]);
    case 'image/png':
      return startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'image/webp':
      return startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8);
    case 'image/heic':
      return startsWith([0x66, 0x74, 0x79, 0x70], 4);
    default:
      return false;
  }
}

async function hashObject(body: AsyncIterable<Uint8Array>): Promise<{ sha256: Buffer; bytes: number; head: Buffer }> {
  const hash = createHash('sha256');
  let bytes = 0;
  let head = Buffer.alloc(0);
  for await (const chunk of body) {
    hash.update(chunk);
    bytes += chunk.length;
    if (head.length < 16) head = Buffer.concat([head, chunk.subarray(0, 16 - head.length)]);
  }
  return { sha256: hash.digest(), bytes, head };
}

// EVD-009, EVD-010, EVD-015. One job per evidence item; it only acts on a row still 'uploading', so a repeated job is harmless (STD-API-32).
// The row lock is held while the object streams, so a second worker skips the item and the status moves once.
export async function verifyEvidence(deps: EvidenceDeps, ref: EvidenceRef): Promise<VerifyOutcome> {
  const client = await deps.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.org_id', $1, true)`, [ref.orgId]);
    const { rows } = await client.query<ItemRow>(
      `SELECT status, storage_key, content_type, size_bytes_declared, sha256_declared FROM evidence.evidence_item WHERE org_id = $1 AND id = $2 FOR UPDATE SKIP LOCKED`,
      [ref.orgId, ref.evidenceId],
    );
    const row = rows[0];
    if (row?.status !== 'uploading') {
      await client.query('COMMIT');
      return 'skipped';
    }
    const body = await deps.storage.stream(row.storage_key);
    const measured = body === undefined ? undefined : await hashObject(body);
    let outcome: VerifyOutcome = 'stored';
    const intact = measured?.bytes === Number(row.size_bytes_declared) && measured.sha256.equals(row.sha256_declared);
    if (!intact) outcome = 'integrity_failed';
    else if (!looksLike(row.content_type, measured.head)) outcome = 'invalid_media';

    await client.query(
      `UPDATE evidence.evidence_item SET status = $3, sha256_computed = $4, size_bytes_stored = $5, updated_at = clock_timestamp() WHERE org_id = $1 AND id = $2`,
      [ref.orgId, ref.evidenceId, outcome, measured?.sha256 ?? null, outcome === 'stored' ? measured?.bytes : null],
    );
    await client.query('COMMIT');
    if (outcome !== 'stored') deps.logger.warn({ orgId: ref.orgId, evidenceId: ref.evidenceId, outcome }, 'evidence upload rejected');
    return outcome;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

// EVD-011: an upload nobody completed in EVD-OQ-04 days is marked upload_expired and its partial object is deleted. The delete runs before COMMIT,
// so a failed delete rolls the status back and the next sweep tries again.
export async function sweepExpiredUploads(deps: EvidenceDeps, limit = 100): Promise<number> {
  const found = await deps.pool.query<{ ref_org_id: string; ref_id: string }>('SELECT ref_org_id, ref_id FROM evidence.expired_upload_refs($1)', [limit]);
  let expired = 0;
  for (const ref of found.rows) {
    const client = await deps.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.org_id', $1, true)`, [ref.ref_org_id]);
      const { rows } = await client.query<{ storage_key: string }>(
        `SELECT storage_key FROM evidence.evidence_item WHERE org_id = $1 AND id = $2 AND status = 'uploading' AND upload_expires_at < clock_timestamp()
            AND NOT EXISTS (SELECT 1 FROM platform.outbox o WHERE o.org_id = $1 AND o.topic = $3 AND o.payload->>'evidenceId' = $2::text AND o.published_at IS NULL)
          FOR UPDATE SKIP LOCKED`,
        [ref.ref_org_id, ref.ref_id, uploadCompletedTopic],
      );
      const row = rows[0];
      if (row) {
        await deps.storage.remove(row.storage_key);
        await client.query(`UPDATE evidence.evidence_item SET status = 'upload_expired', updated_at = clock_timestamp() WHERE org_id = $1 AND id = $2`, [ref.ref_org_id, ref.ref_id]);
        expired += 1;
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      deps.logger.error({ error, orgId: ref.ref_org_id, evidenceId: ref.ref_id }, 'evidence expiry sweep failed for one item');
    } finally {
      client.release();
    }
  }
  return expired;
}
