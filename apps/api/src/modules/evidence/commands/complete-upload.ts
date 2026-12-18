import { evidenceCompleteUploadSchema } from '@gearlivo/contracts';
import { ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import type { AnyCommand } from '../../../pipeline/define-command.ts';
import type { StoragePort } from '../ports.ts';
import { fail } from '../shared.ts';
import type { EvidenceRow } from '../shared.ts';

export const uploadCompletedTopic = 'evidence.upload_completed';

const sameType = (a: string, b: string): boolean => a.split(';')[0]?.trim().toLowerCase() === b.toLowerCase();

// EVD-009: single-PUT path. Only HEAD here; the hash is the worker's job (EVD-010), so this command stays fast and the row stays 'uploading' until then.
export function createEvidenceCompleteUpload(storage: StoragePort): AnyCommand {
  return defineCommand({
    type: 'evidence.completeUpload',
    permission: 'evidence.capture',
    schemaVersion: 1,
    deferredScopes: ['assigned'],
    schema: evidenceCompleteUploadSchema,
    rules: async (context) => {
      const { input, tx, actor, clock } = context;
      const found = await tx.query<EvidenceRow>(
        `SELECT id, status, step, storage_key, content_type, size_bytes_declared, captured_by, upload_expires_at, action_id
           FROM evidence.evidence_item WHERE org_id = $1 AND id = $2 FOR UPDATE`,
        [actor.orgId, input.evidence_id],
      );
      const row = found.rows[0];
      if (!row) return fail('NOT_FOUND');
      const linked = await tx.query<{ assignee_id: string | null }>('SELECT assignee_id FROM actions.smart_action WHERE org_id = $1 AND id = $2', [actor.orgId, row.action_id]);
      if (!context.requireScope('evidence.capture', { assigneeId: linked.rows[0]?.assignee_id ?? null })) return fail('FORBIDDEN');
      if (row.captured_by !== actor.userId) return fail('FORBIDDEN');
      if (row.status === 'upload_expired') return fail('UPLOAD_EXPIRED');
      if (row.status === 'superseded') return fail('INVALID_TRANSITION', 'superseded');
      if (row.status !== 'uploading') return ok({ evidence_id: row.id, status: row.status });
      if (row.upload_expires_at.getTime() < clock.now().getTime()) return fail('UPLOAD_EXPIRED');

      const head = await storage.head(row.storage_key);
      if (!head) return fail('UPLOAD_INCOMPLETE', 'object_missing');
      if (head.sizeBytes !== Number(row.size_bytes_declared)) return fail('UPLOAD_INCOMPLETE', 'size_mismatch');
      if (!sameType(head.contentType, row.content_type)) return fail('UPLOAD_INCOMPLETE', 'invalid_media');

      await context.outbox.add({ topic: uploadCompletedTopic, payload: { evidenceId: row.id }, idempotencyKey: `${context.commandId}:${row.id}` });
      return ok({ evidence_id: row.id, status: 'uploading' });
    },
  });
}
