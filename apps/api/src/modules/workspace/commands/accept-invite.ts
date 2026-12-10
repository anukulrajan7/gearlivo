import { memberAcceptInviteSchema } from '@gearlivo/contracts';
import { err, ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import type { AnyCommand } from '../../../pipeline/define-command.ts';
import { hashInviteToken } from '../invite-token.ts';
import type { WorkspaceDeps } from '../ports.ts';
import { countSeats, lifecycleBlock, writeAudit } from '../shared.ts';

interface AcceptRow {
  result_outcome: 'accepted' | 'invalid' | 'email_mismatch' | 'already_member';
  result_org_id: string | null;
}

// Runs in a user-scope transaction: the caller is signed in but is not yet a member, so no organization is known until the
// SECURITY DEFINER function answers. The transaction then enters that organization (user-commands.ts) for the rest of the work.
export function createAcceptInviteCommand(deps: WorkspaceDeps): AnyCommand {
  return defineCommand({
    type: 'member.acceptInvite',
    permission: 'org.create',
    schemaVersion: 1,
    schema: memberAcceptInviteSchema,
    rules: async ({ tx, input, actor, commandId, clock }) => {
      if (!input.termsAccepted) return err({ code: 'LEGAL_ACCEPTANCE_REQUIRED', detail: 'Accept the Terms to join.' });
      const { rows } = await tx.query<AcceptRow>('SELECT result_outcome, result_org_id FROM identity.accept_invite($1, $2)', [hashInviteToken(input.token), actor.userId]);
      const row = rows[0];
      if (!row || row.result_outcome === 'invalid') return err({ code: 'INVITE_INVALID' });
      if (row.result_outcome === 'email_mismatch') return err({ code: 'INVITE_EMAIL_MISMATCH' });
      if (row.result_outcome === 'already_member' || row.result_org_id === null) return err({ code: 'ALREADY_MEMBER' });

      const orgId = row.result_org_id;
      await tx.query(`SELECT set_config('app.org_id', $1, true)`, [orgId]);
      const blocked = await lifecycleBlock(tx, 'member.acceptInvite');
      if (blocked) return err(blocked);
      const used = await countSeats(tx, clock.now());
      const verdict = await deps.limits.check({ orgId, key: 'users', used, delta: 0 });
      if (!verdict.allowed) return err({ code: 'PLAN_LIMIT_REACHED', detail: `key=users limit=${String(verdict.limit)} used=${String(used)}` });

      const member = await tx.query<{ role: string }>(`SELECT role FROM identity.member WHERE user_id = $1 AND status = 'active'`, [actor.userId]);
      await writeAudit(tx, { actorId: actor.userId, orgId, commandId }, 'member.invite.accepted', 'member.acceptInvite', { role: member.rows[0]?.role });
      return ok({ orgId, role: member.rows[0]?.role });
    },
  });
}
