import { linkRevokeSchema } from '@gearlivo/contracts';
import { ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { fail } from '../shared.ts';
import { loadLinkByRef, writeAudit } from '../store.ts';

// LNK-030: revoking sets revoked_at and the reason, takes effect from the next request (state is derived from the row), and is idempotent.
export const linkRevoke = defineCommand({
  type: 'link.revoke',
  permission: 'link.revoke',
  schemaVersion: 1,
  schema: linkRevokeSchema,
  rules: async ({ input, tx, actor, clock, commandId }) => {
    const link = await loadLinkByRef(tx, actor.orgId, input.link_ref, true);
    if (!link) return fail('NOT_FOUND');
    if (link.revokedAt !== null) return ok({ link_ref: link.linkRef, state: 'revoked', changed: false });
    const now = clock.now();
    await tx.query(`UPDATE links.secure_link SET revoked_at = $3, revoke_reason = 'manual' WHERE org_id = $1 AND id = $2 AND revoked_at IS NULL`, [actor.orgId, link.id, now]);
    await tx.query('UPDATE links.link_grant SET revoked_at = $3 WHERE org_id = $1 AND link_id = $2 AND revoked_at IS NULL', [actor.orgId, link.id, now]);
    await writeAudit(tx, { orgId: actor.orgId, linkId: link.id, linkRef: link.linkRef, kind: 'revoked', actor: { kind: 'user', id: actor.userId }, commandId, at: now });
    return ok({ link_ref: link.linkRef, state: 'revoked', changed: true });
  },
});
