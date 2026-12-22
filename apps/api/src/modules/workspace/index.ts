import { createAcceptInviteCommand } from './commands/accept-invite.ts';
import { createMemberCommands } from './commands/members.ts';
import { createOrgCommands } from './commands/org.ts';
import { createProfileSessionCommands } from './commands/profile-session.ts';
import type { AnyCommand } from '../../pipeline/define-command.ts';
import type { WorkspaceDeps } from './ports.ts';

export { isSoloEligibleInTx, loadApprovalMembers } from './approval-members.ts';
export { loadApprovalPoint } from './approval-point.ts';
export { defaultApprovalPoints } from './commands/org.ts';
export { hashInviteToken, newInviteToken } from './invite-token.ts';
export { createFixedUsersLimit, createUnlimitedLimits } from './limits.ts';
export { createLiveRoleAuthenticator } from './live-authenticator.ts';
export { transitionOrgLifecycle } from './lifecycle.ts';
export { loadOrgSettings } from './org-settings.ts';
export type { LimitCheck, LimitKey, LimitsPort, LimitVerdict, SessionRevoker, WorkspaceDeps } from './ports.ts';
export { gateClasses } from './shared.ts';
export { registerAccountReadRoutes } from './account-reads.ts';
export type { AccountReadDeps } from './account-reads.ts';
export { registerUserCommandRoute } from './user-commands.ts';
export type { UserCommandDeps } from './user-commands.ts';

export interface WorkspaceCommands {
  /** Run through the staff batch route: the caller already has an organization. */
  staff: AnyCommand[];
  /** Run through /account/commands: org.create and member.acceptInvite, sent before the caller has an organization. */
  user: AnyCommand[];
}

export function createWorkspaceCommands(deps: WorkspaceDeps): WorkspaceCommands {
  const [create, ...orgStaff] = createOrgCommands();
  if (!create) throw new Error('org.create is missing');
  return {
    staff: [...createMemberCommands(deps), ...orgStaff, ...createProfileSessionCommands(deps)],
    user: [create, createAcceptInviteCommand(deps)],
  };
}
