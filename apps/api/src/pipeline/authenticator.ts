import type { Role } from '@gearlivo/domain';

export interface AuthenticatedActor {
  userId: string;
  orgId: string;
  role: Role;
}

// The seam for authentication (task T3 supplies the real one). Returns null when the request carries no valid session.
export interface Authenticator {
  authenticate(request: Request): Promise<AuthenticatedActor | null>;
}
