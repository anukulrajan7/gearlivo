import { memberChangeRoleSchema, memberInviteIdSchema, memberInviteSchema, memberLeaveSchema, memberRemoveSchema } from '@gearlivo/contracts';
import { err, ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import type { AnyCommand } from '../../../pipeline/define-command.ts';
import { hashInviteToken, inviteLifetimeMs, maxInviteResends } from '../invite-token.ts';
import type { WorkspaceDeps } from '../ports.ts';
import { countActiveOwnersLocked, countSeats, endMemberSessions, findMember, lifecycleBlock, writeAudit } from '../shared.ts';

interface InviteRow {
  id: string;
  email: string;
  role: string;
  resend_count: number;
  accepted_at: Date | null;
  revoked_at: Date | null;
}

export function createMemberCommands(deps: WorkspaceDeps): AnyCommand[] {
  const invite = defineCommand({
    type: 'member.invite',
    permission: 'member.manage',
    schemaVersion: 1,
    schema: memberInviteSchema,
    rules: async ({ tx, input, actor, commandId, clock, outbox }) => {
      const blocked = await lifecycleBlock(tx, 'member.invite');
      if (blocked) return err(blocked);
      const existing = await tx.query(`SELECT 1 FROM identity.member WHERE email = $1 AND status = 'active'`, [input.email]);
      if (existing.rowCount) return err({ code: 'ALREADY_MEMBER' });
      await tx.query('UPDATE identity.invite SET revoked_at = $2 WHERE email = $1 AND accepted_at IS NULL AND revoked_at IS NULL', [input.email, clock.now()]);
      const used = await countSeats(tx, clock.now());
      const verdict = await deps.limits.check({ orgId: actor.orgId, key: 'users', used, delta: 1 });
      if (!verdict.allowed) return err({ code: 'PLAN_LIMIT_REACHED', detail: `key=users limit=${String(verdict.limit)} used=${String(used)}` });

      const token = deps.newInviteToken();
      const expiresAt = new Date(clock.now().getTime() + inviteLifetimeMs);
      const inserted = await tx.query<{ id: string }>(
        'INSERT INTO identity.invite (org_id, email, role, invited_by, expires_at) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [actor.orgId, input.email, input.role, actor.userId, expiresAt],
      );
      const inviteId = inserted.rows[0]?.id ?? '';
      await tx.query('INSERT INTO identity.invite_token (org_id, invite_id, token_hash) VALUES ($1, $2, $3)', [actor.orgId, inviteId, hashInviteToken(token)]);
      const context = await tx.query<{ inviter: string | null; org_name: string }>(
        `SELECT (SELECT display_name FROM identity.member WHERE user_id = $1 AND status = 'active') AS inviter, (SELECT name FROM identity.organization) AS org_name`,
        [actor.userId],
      );
      // TODO(notifications NTF-016, member_invite): the outbox row holds the raw token until the notice planner can build the URL at send time. See the workspace README.
      await outbox.add({
        topic: 'member.invite.email',
        payload: { inviteId, to: input.email, role: input.role, orgName: context.rows[0]?.org_name, inviterName: context.rows[0]?.inviter, inviteUrl: `${deps.inviteLinkBase}/${token}` },
        idempotencyKey: `invite:${inviteId}:0`,
      });
      await writeAudit(tx, { actorId: actor.userId, orgId: actor.orgId, commandId }, 'member.invite.sent', 'member.invite', { inviteId, role: input.role, emailChanged: true });
      return ok({ inviteId, expiresAt: expiresAt.toISOString() });
    },
  });

  const resendInvite = defineCommand({
    type: 'member.resendInvite',
    permission: 'member.manage',
    schemaVersion: 1,
    schema: memberInviteIdSchema,
    rules: async ({ tx, input, actor, commandId, clock, outbox }) => {
      const blocked = await lifecycleBlock(tx, 'member.resendInvite');
      if (blocked) return err(blocked);
      const found = await tx.query<InviteRow>('SELECT id, email, role, resend_count, accepted_at, revoked_at FROM identity.invite WHERE id = $1 FOR UPDATE', [input.inviteId]);
      const row = found.rows[0];
      if (!row) return err({ code: 'NOT_FOUND' });
      if (row.accepted_at || row.revoked_at) return err({ code: 'INVITE_INVALID' });
      if (row.resend_count >= maxInviteResends) return err({ code: 'RATE_LIMITED', detail: 'An invite can be resent 3 times.' });
      const token = deps.newInviteToken();
      const expiresAt = new Date(clock.now().getTime() + inviteLifetimeMs);
      await tx.query('UPDATE identity.invite SET expires_at = $2, resend_count = resend_count + 1 WHERE id = $1', [row.id, expiresAt]);
      const rotated = await tx.query('UPDATE identity.invite_token SET token_hash = $3 WHERE org_id = $1 AND invite_id = $2', [actor.orgId, row.id, hashInviteToken(token)]);
      // Every invite has exactly one token row (0402); a missing row would send a dead link, so fail the transaction instead.
      if (rotated.rowCount !== 1) throw new Error('invite token row missing');
      const context = await tx.query<{ inviter: string | null; org_name: string }>(
        `SELECT (SELECT display_name FROM identity.member WHERE user_id = $1 AND status = 'active') AS inviter, (SELECT name FROM identity.organization) AS org_name`,
        [actor.userId],
      );
      await outbox.add({
        topic: 'member.invite.email',
        payload: { inviteId: row.id, to: row.email, role: row.role, orgName: context.rows[0]?.org_name, inviterName: context.rows[0]?.inviter, inviteUrl: `${deps.inviteLinkBase}/${token}` },
        idempotencyKey: `invite:${row.id}:${String(row.resend_count + 1)}`,
      });
      await writeAudit(tx, { actorId: actor.userId, orgId: actor.orgId, commandId }, 'member.invite.resent', 'member.resendInvite', { inviteId: row.id, resendCount: row.resend_count + 1 });
      return ok({ inviteId: row.id, expiresAt: expiresAt.toISOString(), resendCount: row.resend_count + 1 });
    },
  });

  const revokeInvite = defineCommand({
    type: 'member.revokeInvite',
    permission: 'member.manage',
    schemaVersion: 1,
    schema: memberInviteIdSchema,
    rules: async ({ tx, input, actor, commandId, clock }) => {
      const blocked = await lifecycleBlock(tx, 'member.revokeInvite');
      if (blocked) return err(blocked);
      const found = await tx.query<InviteRow>('SELECT id, email, role, resend_count, accepted_at, revoked_at FROM identity.invite WHERE id = $1 FOR UPDATE', [input.inviteId]);
      const row = found.rows[0];
      if (!row) return err({ code: 'NOT_FOUND' });
      if (row.accepted_at || row.revoked_at) return err({ code: 'INVITE_INVALID' });
      await tx.query('UPDATE identity.invite SET revoked_at = $2 WHERE id = $1', [row.id, clock.now()]);
      await writeAudit(tx, { actorId: actor.userId, orgId: actor.orgId, commandId }, 'member.invite.revoked', 'member.revokeInvite', { inviteId: row.id });
      return ok({ inviteId: row.id });
    },
  });

  const changeRole = defineCommand({
    type: 'member.changeRole',
    permission: 'member.manage',
    schemaVersion: 1,
    schema: memberChangeRoleSchema,
    rules: async ({ tx, input, actor, commandId }) => {
      const blocked = await lifecycleBlock(tx, 'member.changeRole');
      if (blocked) return err(blocked);
      const owners = await countActiveOwnersLocked(tx);
      const target = await findMember(tx, input.memberId);
      if (!target) return err({ code: 'NOT_FOUND' });
      if (target.role === input.role) return ok({ memberId: target.id, role: target.role });
      if (target.role === 'owner' && owners <= 1) return err({ code: 'LAST_OWNER' });
      await tx.query('UPDATE identity.member SET role = $2 WHERE id = $1', [target.id, input.role]);
      await writeAudit(tx, { actorId: actor.userId, orgId: actor.orgId, commandId }, 'member.role.changed', 'member.changeRole', { memberId: target.id, oldRole: target.role, newRole: input.role });
      return ok({ memberId: target.id, role: input.role });
    },
  });

  async function endMembership(tx: Parameters<typeof findMember>[0], memberId: string, now: Date): Promise<'not_found' | 'last_owner' | { userId: string; role: string }> {
    const owners = await countActiveOwnersLocked(tx);
    const target = await findMember(tx, memberId);
    if (!target) return 'not_found';
    if (target.role === 'owner' && owners <= 1) return 'last_owner';
    await tx.query(`UPDATE identity.member SET status = 'removed', removed_at = $2 WHERE id = $1`, [target.id, now]);
    return { userId: target.user_id, role: target.role };
  }

  const remove = defineCommand({
    type: 'member.remove',
    permission: 'member.manage',
    schemaVersion: 1,
    schema: memberRemoveSchema,
    rules: async ({ tx, input, actor, commandId, clock }) => {
      const blocked = await lifecycleBlock(tx, 'member.remove');
      if (blocked) return err(blocked);
      const ended = await endMembership(tx, input.memberId, clock.now());
      if (ended === 'not_found') return err({ code: 'NOT_FOUND' });
      if (ended === 'last_owner') return err({ code: 'LAST_OWNER' });
      await writeAudit(tx, { actorId: actor.userId, orgId: actor.orgId, commandId }, 'member.removed', 'member.remove', { memberId: input.memberId, role: ended.role });
      const sessionsEnded = await endMemberSessions(tx, deps.sessions, actor.orgId, ended.userId);
      return ok({ memberId: input.memberId, sessionsEnded });
    },
  });

  const leave = defineCommand({
    type: 'member.leave',
    permission: 'member.leave',
    schemaVersion: 1,
    schema: memberLeaveSchema,
    rules: async ({ tx, actor, commandId, clock }) => {
      const blocked = await lifecycleBlock(tx, 'member.leave');
      if (blocked) return err(blocked);
      const own = await tx.query<{ id: string }>(`SELECT id FROM identity.member WHERE user_id = $1 AND status = 'active'`, [actor.userId]);
      const memberId = own.rows[0]?.id;
      if (!memberId) return err({ code: 'NOT_FOUND' });
      const ended = await endMembership(tx, memberId, clock.now());
      if (ended === 'not_found') return err({ code: 'NOT_FOUND' });
      if (ended === 'last_owner') return err({ code: 'LAST_OWNER' });
      await writeAudit(tx, { actorId: actor.userId, orgId: actor.orgId, commandId }, 'member.left', 'member.leave', { memberId, role: ended.role });
      const sessionsEnded = await endMemberSessions(tx, deps.sessions, actor.orgId, ended.userId);
      return ok({ memberId, sessionsEnded });
    },
  });

  return [invite, resendInvite, revokeInvite, changeRole, remove, leave];
}
