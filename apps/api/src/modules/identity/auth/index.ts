import type { Hono } from 'hono';
import type { Valkey } from 'iovalkey';
import { z } from 'zod';
import type { Clock, Role } from '@gearlivo/domain';
import type { AuthConfig } from './config.ts';
import { createAuth } from './create-auth.ts';
import type { AuthenticatedActor, AuthenticatedUser, EmailPort, MembershipLookup } from './ports.ts';
import { createCodeRequestLimiter, createVerifyLimiter } from './rate-limit.ts';
import { createAuthRoutes } from './routes.ts';
import type { WebSessionConfig } from './routes.ts';
import { createSessionStore } from './session-store.ts';
import { createTokenVerifier } from './token-verifier.ts';

export { authDefaults, createAuthConfig, parseAuthConfig } from './config.ts';
export type { AuthConfig, SessionPlatform } from './config.ts';
export type { WebSessionConfig } from './routes.ts';
export { resolveClientIp } from './client-ip.ts';
export { createCaptureEmail } from './adapters/capture-email.ts';
export type { CaptureEmail } from './adapters/capture-email.ts';
export { createMailpitEmail } from './adapters/mailpit-email.ts';
export type { MailpitEmailOptions } from './adapters/mailpit-email.ts';
export { createInMemoryMemberships } from './adapters/in-memory-memberships.ts';
export type { InMemoryMemberships } from './adapters/in-memory-memberships.ts';
export type { ActiveMembership, AuthenticatedActor, AuthenticatedUser, EmailPort, MembershipLookup, SignInEmail } from './ports.ts';

export interface AuthModuleDeps {
  databaseUrl: string;
  valkey: Valkey;
  email: EmailPort;
  memberships: MembershipLookup;
  config: AuthConfig;
  clock?: Clock;
  /** Proxies we run in front of the API; 0 means x-forwarded-for is never trusted. */
  trustProxyHops?: number;
  /** WEB_ORIGINS for the CSRF origin check and whether the web cookie is Secure (off only for local development). */
  web?: WebSessionConfig;
}

export interface AuthModule {
  routes: Hono;
  authenticate(request: Request): Promise<AuthenticatedActor | null>;
  authenticateUser(request: Request): Promise<AuthenticatedUser | null>;
  revokeSession(sessionId: string): Promise<void>;
  revokeAllSessions(userId: string, options?: { exceptSessionId?: string }): Promise<number>;
  close(): Promise<void>;
}

const roles = ['owner', 'operations', 'warehouse', 'technician'] as const satisfies readonly Role[];

const claimsSchema = z.object({
  sub: z.guid(),
  sid: z.guid(),
  org_id: z.guid().optional(),
  role: z.enum(roles).optional(),
});

const bearerHeader = /^Bearer (\S+)$/i;

export function createAuthModule(deps: AuthModuleDeps): AuthModule {
  const clock = deps.clock ?? { now: () => new Date() };
  const authLayer = createAuth({ databaseUrl: deps.databaseUrl, config: deps.config, clock, memberships: deps.memberships });
  const sessions = createSessionStore(authLayer.pool, deps.valkey, clock, deps.config);
  const limiter = createCodeRequestLimiter(deps.valkey, deps.config);
  const verifyLimiter = createVerifyLimiter(deps.valkey);
  const verifier = createTokenVerifier(() => authLayer.auth.api.getJwks(), deps.config, clock);

  async function verifiedClaims(request: Request) {
    const token = bearerHeader.exec(request.headers.get('authorization') ?? '')?.[1];
    if (token === undefined) return null;
    const payload = await verifier.verify(token);
    if (!payload) return null;
    const claims = claimsSchema.safeParse(payload);
    if (!claims.success) return null;
    const live = await sessions.findLive(claims.data.sid);
    if (live?.userId !== claims.data.sub) return null;
    return claims.data;
  }

  return {
    routes: createAuthRoutes({ authLayer, sessions, limiter, verifyLimiter, trustProxyHops: deps.trustProxyHops ?? 0, email: deps.email, config: deps.config, clock, web: deps.web ?? { origins: [], cookieSecure: true } }),
    async authenticate(request) {
      const claims = await verifiedClaims(request);
      if (!claims?.org_id || !claims.role) return null;
      return { userId: claims.sub, orgId: claims.org_id, role: claims.role };
    },
    async authenticateUser(request) {
      const claims = await verifiedClaims(request);
      return claims ? { userId: claims.sub, sessionId: claims.sid } : null;
    },
    revokeSession: (sessionId) => sessions.revoke(sessionId),
    revokeAllSessions: (userId, options) => sessions.revokeAll(userId, options),
    close: () => authLayer.pool.end(),
  };
}
