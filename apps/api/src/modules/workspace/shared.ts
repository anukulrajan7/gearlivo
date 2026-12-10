import { evaluateGate } from '@gearlivo/domain';
import type { GateClass, OrgState } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';
import type { DomainError } from '../../pipeline/define-command.ts';
import type { SessionRevoker } from './ports.ts';

// WSP-040: every command has one gate class. Queue #108 (org.create, member.resendInvite) is open: these follow the spec text today.
export const gateClasses = {
  'org.create': 'lifecycle',
  'member.invite': 'growth',
  'member.resendInvite': 'growth',
  'member.revokeInvite': 'admin',
  'member.acceptInvite': 'growth',
  'member.changeRole': 'admin',
  'member.remove': 'admin',
  'member.leave': 'admin',
  'org.settings.update': 'admin',
  'approvalPolicy.update': 'admin',
  'profile.update': 'admin',
  'session.revoke': 'admin',
} as const satisfies Record<string, GateClass>;

export type WorkspaceCommandType = keyof typeof gateClasses;

export interface AuditContext {
  actorId: string;
  orgId: string;
  commandId?: string;
  requestId?: string;
}

// WSP-041: judged by the state in force when the command is processed. A demo organization has no state and is never gated.
export async function lifecycleBlock(tx: Tx, type: WorkspaceCommandType): Promise<DomainError | undefined> {
  const { rows } = await tx.query<{ lifecycle_state: OrgState | null }>('SELECT lifecycle_state FROM identity.organization');
  const verdict = evaluateGate(rows[0]?.lifecycle_state ?? undefined, gateClasses[type]);
  if (verdict.ok) return undefined;
  return { code: 'ORG_LIFECYCLE_BLOCKED', detail: `state=${verdict.error.state} class=${verdict.error.gateClass}` };
}

// WSP-030: an append-only audit event written in the command transaction. The request id column holds the command id here.
export async function writeAudit(tx: Tx, context: AuditContext, action: string, commandType: string, detail: Record<string, unknown>): Promise<void> {
  await tx.query(
    `INSERT INTO platform.audit_log (org_id, actor_id, action, command_id, command_type, request_id, detail)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
    [context.orgId, context.actorId, action, context.commandId ?? null, commandType, context.requestId ?? context.commandId ?? 'system', JSON.stringify(detail)],
  );
}

// WSP-046: active members plus pending (not revoked, not used, not expired) invites.
export async function countSeats(tx: Tx, now: Date): Promise<number> {
  const { rows } = await tx.query<{ used: string }>(
    `SELECT ((SELECT count(*) FROM identity.member WHERE status = 'active')
           + (SELECT count(*) FROM identity.invite WHERE accepted_at IS NULL AND revoked_at IS NULL AND expires_at > $1))::text AS used`,
    [now],
  );
  return Number(rows[0]?.used ?? '0');
}

// WSP-016: lock the active owners so two owners cannot demote or remove each other at the same moment.
export async function countActiveOwnersLocked(tx: Tx): Promise<number> {
  const { rows } = await tx.query(`SELECT id FROM identity.member WHERE role = 'owner' AND status = 'active' FOR UPDATE`);
  return rows.length;
}

export interface MemberRow {
  id: string;
  user_id: string;
  role: string;
  status: string;
}

export async function findMember(tx: Tx, memberId: string): Promise<MemberRow | undefined> {
  const { rows } = await tx.query<MemberRow>(`SELECT id, user_id, role, status FROM identity.member WHERE id = $1 AND status = 'active'`, [memberId]);
  return rows[0];
}

async function hasOtherMembership(tx: Tx, userId: string, orgId: string): Promise<boolean> {
  const { rows } = await tx.query<{ result_org_id: string }>(
    'SELECT result_org_id FROM identity.find_active_memberships($1, $2)',
    [userId, '00000000-0000-0000-0000-000000000000'],
  );
  return rows.some((row) => row.result_org_id !== orgId);
}

// WSP-015, WSP-028: end this member's sessions for this organization through the auth module, so the Valkey cache goes too.
// Sessions are bound to an organization when their first token is issued (identity.session_org). A user with no other
// membership has every session ended, bound or not, so an unbound session cannot bind itself later.
export async function endMemberSessions(tx: Tx, sessions: SessionRevoker, orgId: string, userId: string): Promise<number> {
  const { rows } = await tx.query<{ session_id: string }>('DELETE FROM identity.session_org WHERE org_id = $1 AND user_id = $2 RETURNING session_id', [orgId, userId]);
  if (!(await hasOtherMembership(tx, userId, orgId))) return sessions.revokeAllSessions(userId);
  for (const row of rows) await sessions.revokeSession(row.session_id);
  return rows.length;
}
