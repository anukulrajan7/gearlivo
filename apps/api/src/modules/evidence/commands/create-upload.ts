import { evidenceCreateUploadSchema, evidenceLimits } from '@gearlivo/contracts';
import { ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import type { AnyCommand, BaseContext } from '../../../pipeline/define-command.ts';
import type { StoragePort } from '../ports.ts';
import { fail, storageKey } from '../shared.ts';

interface Link {
  rental_id?: string | undefined;
  rental_line_id?: string | undefined;
  action_id?: string | undefined;
  asset_id?: string | undefined;
}

async function linkedRecordsExist(context: BaseContext, link: Link): Promise<boolean> {
  const { tx, actor } = context;
  const checks: [string, unknown[]][] = [];
  if (link.rental_id !== undefined) checks.push(['SELECT 1 FROM rental.rental WHERE org_id = $1 AND id = $2', [actor.orgId, link.rental_id]]);
  if (link.rental_line_id !== undefined) checks.push(['SELECT 1 FROM rental.rental_line WHERE org_id = $1 AND id = $2 AND rental_id = $3', [actor.orgId, link.rental_line_id, link.rental_id]]);
  if (link.action_id !== undefined) checks.push(['SELECT 1 FROM actions.smart_action WHERE org_id = $1 AND id = $2', [actor.orgId, link.action_id]]);
  if (link.asset_id !== undefined) checks.push(['SELECT 1 FROM catalog.asset_unit WHERE org_id = $1 AND id = $2', [actor.orgId, link.asset_id]]);
  for (const [sql, values] of checks) {
    const found = await tx.query(sql, values);
    if (found.rowCount === 0) return false;
  }
  return true;
}

// EVD-004, EVD-005. The size cap is enforced here, before anything is signed: storage binds the size exactly but has no cap of its own (spikes/storage-put/RESULT.md).
export function createEvidenceCreateUpload(storage: StoragePort): AnyCommand {
  return defineCommand({
    type: 'evidence.createUpload',
    permission: 'evidence.capture',
    schemaVersion: 1,
    deferredScopes: ['assigned'],
    schema: evidenceCreateUploadSchema,
    rules: async (context) => {
      const { input, tx, actor, clock } = context;
      if (input.size_bytes > evidenceLimits.maxPhotoBytes) return fail('MEDIA_LIMIT_EXCEEDED', `A photo is at most ${String(evidenceLimits.maxPhotoBytes)} bytes`);
      const linked = await tx.query<{ assignee_id: string | null }>('SELECT assignee_id FROM actions.smart_action WHERE org_id = $1 AND id = $2', [actor.orgId, input.action_id ?? null]);
      if (input.action_id !== undefined && linked.rowCount === 0) return fail('NOT_FOUND', 'The linked record does not exist');
      if (!context.requireScope('evidence.capture', { assigneeId: linked.rows[0]?.assignee_id ?? null })) return fail('FORBIDDEN');
      if (!(await linkedRecordsExist(context, input))) return fail('NOT_FOUND', 'The linked record does not exist');

      const scope = [actor.orgId, input.step, input.rental_id, input.rental_line_id, input.action_id, input.asset_id].map((part) => part ?? '-').join('|');
      await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`evidence-step:${scope}`]);
      const counted = await tx.query<{ n: string }>(
        `SELECT count(*) AS n FROM evidence.evidence_item
          WHERE org_id = $1 AND step = $2
            AND (status = 'stored' OR (status = 'uploading' AND created_at + make_interval(secs => $7) > $8))
            AND rental_id IS NOT DISTINCT FROM $3 AND rental_line_id IS NOT DISTINCT FROM $4 AND action_id IS NOT DISTINCT FROM $5 AND asset_id IS NOT DISTINCT FROM $6`,
        [actor.orgId, input.step, input.rental_id ?? null, input.rental_line_id ?? null, input.action_id ?? null, input.asset_id ?? null, evidenceLimits.putUrlSeconds, clock.now()],
      );
      if (Number(counted.rows[0]?.n ?? 0) >= evidenceLimits.maxPhotosPerStep) return fail('MEDIA_LIMIT_EXCEEDED', `At most ${String(evidenceLimits.maxPhotosPerStep)} photos per step`);

      const key = storageKey(actor.orgId, input.evidence_id);
      const now = clock.now();
      const expiresAt = new Date(now.getTime() + evidenceLimits.uploadExpiryDays * 86_400_000);
      const inserted = await tx.query(
        `INSERT INTO evidence.evidence_item
           (org_id, id, kind, step, checklist_item, rental_id, rental_line_id, action_id, asset_id, storage_key, content_type, size_bytes_declared, sha256_declared, captured_at, captured_by, upload_expires_at, command_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, decode($13, 'hex'), $14, $15, $16, $17)
         ON CONFLICT (org_id, id) DO NOTHING`,
        [
          actor.orgId, input.evidence_id, input.kind, input.step, input.checklist_item ?? null, input.rental_id ?? null, input.rental_line_id ?? null, input.action_id ?? null, input.asset_id ?? null,
          key, input.content_type, input.size_bytes, input.sha256, input.captured_at, actor.userId, expiresAt, context.commandId,
        ],
      );
      if (inserted.rowCount === 0) return fail('VALIDATION_FAILED', 'evidence_id is already used');

      const put = await storage.presignPut({ key, contentType: input.content_type, sizeBytes: input.size_bytes, expiresInSeconds: evidenceLimits.putUrlSeconds });
      return ok({
        evidence_id: input.evidence_id,
        status: 'uploading',
        upload: { method: 'PUT', url: put.url, headers: put.headers, expires_at: new Date(now.getTime() + evidenceLimits.putUrlSeconds * 1000).toISOString() },
        upload_expires_at: expiresAt.toISOString(),
      });
    },
  });
}
