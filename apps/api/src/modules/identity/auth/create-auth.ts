import { AsyncLocalStorage } from 'node:async_hooks';
import { betterAuth } from 'better-auth';
import { bearer, emailOTP, jwt, magicLink } from 'better-auth/plugins';
import { isAPIError } from 'better-auth/api';
import pg from 'pg';
import type { Clock } from '@gearlivo/domain';
import type { AuthConfig, SessionPlatform } from './config.ts';
import type { MembershipLookup } from './ports.ts';

export interface SignInRequest {
  platform: SessionPlatform;
  deviceId: string;
  ipAddress: string | undefined;
  userAgent: string | undefined;
}

export interface CodeCollector {
  otp?: string;
  token?: string;
}

export interface AuthDeps {
  databaseUrl: string;
  config: AuthConfig;
  clock: Clock;
  memberships: MembershipLookup;
}

/**
 * Session-level settings sent at connection start, so every auth query passes the `app.auth_layer`
 * policy of the identity tables (migration 0200) and no other pool does. search_path lets Better Auth
 * use its plain table names. PgBouncer in transaction mode drops startup options: give this pool a
 * direct or session-mode connection (open point).
 */
export const authPoolOptions = '-c search_path=identity -c app.auth_layer=on';

export function createAuth(deps: AuthDeps) {
  const { config, clock } = deps;
  const pool = new pg.Pool({ connectionString: deps.databaseUrl, options: authPoolOptions, max: 8 });
  const signInRequests = new AsyncLocalStorage<SignInRequest>();
  const codeCollectors = new AsyncLocalStorage<CodeCollector>();

  function collector(): CodeCollector {
    const store = codeCollectors.getStore();
    if (!store) throw new Error('sign-in codes are issued only by the auth routes');
    return store;
  }

  const auth = betterAuth({
    secret: config.secret,
    baseURL: config.baseUrl,
    basePath: '/auth',
    database: pool,
    telemetry: { enabled: false },
    rateLimit: { enabled: false },
    advanced: { database: { generateId: 'uuid' } },
    user: {
      fields: { emailVerified: 'email_verified', createdAt: 'created_at', updatedAt: 'updated_at' },
    },
    session: {
      expiresIn: config.sessionInactivitySeconds.web,
      disableSessionRefresh: true,
      fields: {
        userId: 'user_id',
        expiresAt: 'expires_at',
        ipAddress: 'ip_address',
        userAgent: 'user_agent',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      },
      additionalFields: {
        platform: { type: 'string', required: true, input: false, fieldName: 'platform' },
        deviceId: { type: 'string', required: true, input: false, fieldName: 'device_id' },
      },
    },
    account: {
      fields: {
        userId: 'user_id',
        accountId: 'account_id',
        providerId: 'provider_id',
        accessToken: 'access_token',
        refreshToken: 'refresh_token',
        idToken: 'id_token',
        accessTokenExpiresAt: 'access_token_expires_at',
        refreshTokenExpiresAt: 'refresh_token_expires_at',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      },
    },
    verification: {
      fields: { expiresAt: 'expires_at', createdAt: 'created_at', updatedAt: 'updated_at' },
    },
    databaseHooks: {
      session: {
        create: {
          before: (session) => {
            const request = signInRequests.getStore();
            if (!request) throw new Error('sessions are created only by the auth routes (WSP-004)');
            const expiresAt = new Date(clock.now().getTime() + config.sessionInactivitySeconds[request.platform] * 1000);
            return Promise.resolve({
              data: {
                ...session,
                expiresAt,
                platform: request.platform,
                deviceId: request.deviceId,
                ipAddress: request.ipAddress ?? null,
                userAgent: request.userAgent ?? null,
              },
            });
          },
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: config.codeLifetimeSeconds,
        allowedAttempts: config.wrongCodeAttempts,
        storeOTP: 'hashed',
        sendVerificationOTP: ({ otp }) => {
          collector().otp = otp;
          return Promise.resolve();
        },
      }),
      magicLink({
        expiresIn: config.codeLifetimeSeconds,
        storeToken: 'hashed',
        sendMagicLink: ({ token }) => {
          collector().token = token;
          return Promise.resolve();
        },
      }),
      bearer(),
      jwt({
        disableSettingJwtHeader: true,
        jwks: { keyPairConfig: { alg: 'ES256' } },
        jwt: {
          issuer: config.baseUrl,
          audience: config.baseUrl,
          expirationTime: `${String(config.jwtLifetimeSeconds)} seconds`,
          definePayload: async ({ user, session }) => {
            const membership = await deps.memberships.findActiveMembership({ userId: user.id, sessionId: session.id });
            return membership ? { sid: session.id, org_id: membership.orgId, role: membership.role } : { sid: session.id };
          },
        },
        schema: {
          jwks: { fields: { publicKey: 'public_key', privateKey: 'private_key', createdAt: 'created_at', expiresAt: 'expires_at' } },
        },
      }),
    ],
  });

  return {
    auth,
    pool,
    withSignInRequest: <T>(request: SignInRequest, fn: () => Promise<T>) => signInRequests.run(request, fn),
    collectCodes: async (fn: () => Promise<void>): Promise<CodeCollector> => {
      const collected: CodeCollector = {};
      await codeCollectors.run(collected, fn);
      return collected;
    },
    isAPIError,
  };
}

export type AuthInstance = ReturnType<typeof createAuth>;
