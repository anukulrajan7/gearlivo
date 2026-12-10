import type { IdGenerator } from '@gearlivo/domain';

export type LimitKey = 'users';

export interface LimitCheck {
  orgId: string;
  key: LimitKey;
  used: number;
  delta: number;
}

export type LimitVerdict = { allowed: true } | { allowed: false; limit: number };

/** The entitlement check owned by SUB (WSP-045). The default adapter has no limit, so nothing is ever refused. */
export interface LimitsPort {
  check(input: LimitCheck): Promise<LimitVerdict>;
}

/** The auth module's revoke functions, so the Valkey cache is cleared with the row (CMD-056). Never raw SQL deletes. */
export interface SessionRevoker {
  revokeSession(sessionId: string): Promise<void>;
  revokeAllSessions(userId: string, options?: { exceptSessionId?: string }): Promise<number>;
}

export interface WorkspaceDeps {
  limits: LimitsPort;
  sessions: SessionRevoker;
  ids: IdGenerator;
  newInviteToken: () => string;
  inviteLinkBase: string;
}
