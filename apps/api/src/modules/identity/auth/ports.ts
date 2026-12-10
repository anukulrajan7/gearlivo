import type { Role } from '@gearlivo/domain';

export interface SignInEmail {
  to: string;
  code: string;
  link: string;
  expiresAt: Date;
}

/** System email only (WSP-001): OTP and transactional notices, never inbox features. */
export interface EmailPort {
  sendSignInEmail(email: SignInEmail): Promise<void>;
}

export interface ActiveMembership {
  orgId: string;
  role: Role;
}

/** The org and role put into the token. Task T4 implements it on our own RLS membership tables. */
export interface MembershipLookup {
  findActiveMembership(input: { userId: string; sessionId: string }): Promise<ActiveMembership | undefined>;
}

export interface AuthenticatedActor {
  userId: string;
  orgId: string;
  role: Role;
}

export interface AuthenticatedUser {
  userId: string;
  sessionId: string;
}
