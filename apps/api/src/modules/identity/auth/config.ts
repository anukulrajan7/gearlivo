import { z } from 'zod';

export type SessionPlatform = 'web' | 'mobile';

export interface AuthConfig {
  secret: string;
  baseUrl: string;
  linkBaseUrl: string;
  jwtLifetimeSeconds: number;
  codeLifetimeSeconds: number;
  codeRequestsPerHour: number;
  wrongCodeAttempts: number;
  sessionInactivitySeconds: Record<SessionPlatform, number>;
  sessionCacheSeconds: number;
  jwksCacheSeconds: number;
}

const day = 86_400;

/**
 * Defaults follow the spec text. WSP-001: code and link live 10 minutes. WSP-003: 5 requests an hour,
 * 5 wrong attempts. WSP-OQ-03 (open): 7 days web, 30 days mobile. ADR-0006 / RESULT row 4: JWT 300 s.
 * CMD-OQ-09 (open) is not a duration: offline sign-out ends at the same inactivity expiry.
 */
export const authDefaults = {
  jwtLifetimeSeconds: 300,
  codeLifetimeSeconds: 600,
  codeRequestsPerHour: 5,
  wrongCodeAttempts: 5,
  sessionInactivitySeconds: { web: 7 * day, mobile: 30 * day },
  sessionCacheSeconds: 60,
  jwksCacheSeconds: 60,
} as const;

export function createAuthConfig(
  input: Pick<AuthConfig, 'secret' | 'baseUrl' | 'linkBaseUrl'> & Partial<AuthConfig>,
): AuthConfig {
  return {
    ...authDefaults,
    sessionInactivitySeconds: { ...authDefaults.sessionInactivitySeconds },
    ...input,
  };
}

const positiveInt = z.coerce.number().int().positive();

const authEnvSchema = z.object({
  AUTH_SECRET: z.string().min(32),
  AUTH_BASE_URL: z.url(),
  AUTH_LINK_BASE_URL: z.url(),
  AUTH_JWT_LIFETIME_SECONDS: positiveInt.default(authDefaults.jwtLifetimeSeconds),
  AUTH_CODE_LIFETIME_SECONDS: positiveInt.default(authDefaults.codeLifetimeSeconds),
  AUTH_CODE_REQUESTS_PER_HOUR: positiveInt.default(authDefaults.codeRequestsPerHour),
  AUTH_WRONG_CODE_ATTEMPTS: positiveInt.default(authDefaults.wrongCodeAttempts),
  AUTH_SESSION_INACTIVITY_WEB_SECONDS: positiveInt.default(authDefaults.sessionInactivitySeconds.web),
  AUTH_SESSION_INACTIVITY_MOBILE_SECONDS: positiveInt.default(authDefaults.sessionInactivitySeconds.mobile),
  AUTH_SESSION_CACHE_SECONDS: positiveInt.default(authDefaults.sessionCacheSeconds),
});

export function parseAuthConfig(source: Record<string, string | undefined>): AuthConfig {
  const result = authEnvSchema.safeParse(source);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Invalid auth environment: ${fields}`);
  }
  const env = result.data;
  return createAuthConfig({
    secret: env.AUTH_SECRET,
    baseUrl: env.AUTH_BASE_URL,
    linkBaseUrl: env.AUTH_LINK_BASE_URL,
    jwtLifetimeSeconds: env.AUTH_JWT_LIFETIME_SECONDS,
    codeLifetimeSeconds: env.AUTH_CODE_LIFETIME_SECONDS,
    codeRequestsPerHour: env.AUTH_CODE_REQUESTS_PER_HOUR,
    wrongCodeAttempts: env.AUTH_WRONG_CODE_ATTEMPTS,
    sessionInactivitySeconds: { web: env.AUTH_SESSION_INACTIVITY_WEB_SECONDS, mobile: env.AUTH_SESSION_INACTIVITY_MOBILE_SECONDS },
    sessionCacheSeconds: env.AUTH_SESSION_CACHE_SECONDS,
  });
}
