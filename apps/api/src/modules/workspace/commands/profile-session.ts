import { profileUpdateSchema, sessionRevokeSchema } from '@gearlivo/contracts';
import { can, err, ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import type { AnyCommand } from '../../../pipeline/define-command.ts';
import type { WorkspaceDeps } from '../ports.ts';
import { endMemberSessions, findMember, lifecycleBlock, writeAudit } from '../shared.ts';

export function createProfileSessionCommands(deps: WorkspaceDeps): AnyCommand[] {
  // The display name lives on the member row, because identity."user" is the auth layer's table. It is per workspace.
  const updateProfile = defineCommand({
    type: 'profile.update',
    permission: 'profile.update',
    schemaVersion: 1,
    schema: profileUpdateSchema,
    rules: async ({ tx, input, actor, commandId }) => {
      const blocked = await lifecycleBlock(tx, 'profile.update');
      if (blocked) return err(blocked);
      const updated = await tx.query<{ display_name: string; preferred_locale: string }>(
        `UPDATE identity.member
            SET display_name = coalesce($2, display_name), preferred_locale = coalesce($3, preferred_locale)
          WHERE user_id = $1 AND status = 'active'
        RETURNING display_name, preferred_locale`,
        [actor.userId, input.displayName ?? null, input.preferredLocale ?? null],
      );
      const row = updated.rows[0];
      if (!row) return err({ code: 'NOT_FOUND' });
      const fields = [...(input.displayName === undefined ? [] : ['display_name']), ...(input.preferredLocale === undefined ? [] : ['preferred_locale'])];
      await writeAudit(tx, { actorId: actor.userId, orgId: actor.orgId, commandId }, 'profile.updated', 'profile.update', { fields, changed: true });
      return ok({ displayName: row.display_name, preferredLocale: row.preferred_locale });
    },
  });

  // WSP-028: ends every session of one member for this organization and keeps the membership.
  const revokeSessions = defineCommand({
    type: 'session.revoke',
    permission: 'session.revoke',
    schemaVersion: 1,
    schema: sessionRevokeSchema,
    rules: async ({ tx, input, actor, commandId }) => {
      const blocked = await lifecycleBlock(tx, 'session.revoke');
      if (blocked) return err(blocked);
      const target = await findMember(tx, input.memberId);
      if (!target) return err({ code: 'NOT_FOUND' });
      if (target.user_id !== actor.userId && !can(actor.role, 'session.revokeOthers')) return err({ code: 'FORBIDDEN' });
      await writeAudit(tx, { actorId: actor.userId, orgId: actor.orgId, commandId }, 'session.revoked', 'session.revoke', { memberId: target.id, own: target.user_id === actor.userId });
      const sessionsEnded = await endMemberSessions(tx, deps.sessions, actor.orgId, target.user_id);
      return ok({ memberId: target.id, sessionsEnded });
    },
  });

  return [updateProfile, revokeSessions];
}
