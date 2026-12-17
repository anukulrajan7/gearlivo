import { Hono } from 'hono';
import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import type { Clock } from '@gearlivo/domain';
import { problemResponse } from '../../../problem.ts';
import type { AuthConfig, SessionPlatform } from './config.ts';
import type { AuthInstance } from './create-auth.ts';
import type { EmailPort } from './ports.ts';
import { resolveClientIp } from './client-ip.ts';
import type { createCodeRequestLimiter, createVerifyLimiter } from './rate-limit.ts';
import type { SessionStore } from './session-store.ts';

export interface AuthRouteDeps {
  authLayer: AuthInstance;
  sessions: SessionStore;
  limiter: ReturnType<typeof createCodeRequestLimiter>;
  verifyLimiter: ReturnType<typeof createVerifyLimiter>;
  trustProxyHops: number;
  email: EmailPort;
  config: AuthConfig;
  clock: Clock;
  web: WebSessionConfig;
}

export interface WebSessionConfig {
  origins: readonly string[];
  cookieSecure: boolean;
}

export const sessionCookieName = 'gearlivo_session';
// Only the auth routes ever read the cookie, so the browser sends it nowhere else.
const sessionCookiePath = '/auth';

const emailField = z.string().trim().toLowerCase().pipe(z.email().max(254));
const deviceFields = {
  platform: z.enum(['web', 'mobile']),
  deviceId: z.string().trim().min(1).max(128),
};
const requestBody = z.object({ email: emailField });
const verifyCodeBody = z.object({ email: emailField, code: z.string().regex(/^\d{6}$/), ...deviceFields });
const verifyLinkBody = z.object({ token: z.string().min(16).max(256), ...deviceFields });

const problemBase = 'https://gearlivo.com/problems';
const requestIdPattern = /^[A-Za-z0-9._-]{1,64}$/;

function problem(c: Context, status: number, code: string, title: string, headers?: Record<string, string>): Response {
  const incoming = c.req.header('x-request-id');
  return problemResponse(
    {
      type: `${problemBase}/${code.toLowerCase()}`,
      title,
      status,
      detail: title,
      instance: new URL(c.req.url).pathname,
      code,
      request_id: incoming !== undefined && requestIdPattern.test(incoming) ? incoming : crypto.randomUUID(),
    },
    new Headers(headers),
  );
}

export function createAuthRoutes(deps: AuthRouteDeps): Hono {
  const { authLayer, sessions, limiter, verifyLimiter, trustProxyHops, email, config, clock, web } = deps;
  const { auth } = authLayer;
  const routes = new Hono();

  routes.use(
    bodyLimit({
      maxSize: 4096,
      onError: (c) => problem(c, 413, 'PAYLOAD_TOO_LARGE', 'Payload too large'),
    }),
  );

  const invalidCode = (c: Context) => problem(c, 422, 'OTP_INVALID', 'That code or link did not work. Request a new one.');
  const unauthenticated = (c: Context) => problem(c, 401, 'UNAUTHENTICATED', 'Authentication required');
  const forbidden = (c: Context) => problem(c, 403, 'FORBIDDEN', 'Forbidden');
  const badRequest = (c: Context) => problem(c, 400, 'BAD_REQUEST', 'The request is not valid');

  async function parseBody<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T> | undefined> {
    const raw: unknown = await c.req.json().catch(() => undefined);
    const parsed = schema.safeParse(raw);
    return parsed.success ? parsed.data : undefined;
  }

  async function verifyLimited(c: Context, fallback: string): Promise<Response | undefined> {
    const limit = await verifyLimiter.hit({ ip: resolveClientIp(c, trustProxyHops), fallback });
    if (limit.allowed) return undefined;
    return problem(c, 429, 'RATE_LIMITED', 'Too many requests', { 'retry-after': String(limit.retryAfterSeconds) });
  }

  routes.post('/code/request', async (c) => {
    const body = await parseBody(c, requestBody);
    if (!body) return badRequest(c);

    const limit = await limiter.hit(body.email);
    if (!limit.allowed) {
      return problem(c, 429, 'RATE_LIMITED', 'Too many requests', { 'retry-after': String(limit.retryAfterSeconds) });
    }

    const headers = c.req.raw.headers;
    const collected = await authLayer.collectCodes(async () => {
      await auth.api.sendVerificationOTP({ body: { email: body.email, type: 'sign-in' }, headers });
      await auth.api.signInMagicLink({ body: { email: body.email }, headers });
    });
    if (collected.otp === undefined || collected.token === undefined) throw new Error('Better Auth did not issue both the code and the link');

    await email.sendSignInEmail({
      to: body.email,
      code: collected.otp,
      link: `${config.linkBaseUrl}?token=${encodeURIComponent(collected.token)}`,
      expiresAt: new Date(clock.now().getTime() + config.codeLifetimeSeconds * 1000),
    });
    return c.json({ status: 'sent' }, 200);
  });

  async function finishSignIn(
    c: Context,
    device: { platform: SessionPlatform; deviceId: string },
    run: () => Promise<{ headers: Headers; response: { user: { id: string; email: string } } }>,
  ): Promise<Response> {
    let result;
    try {
      result = await authLayer.withSignInRequest(
        {
          platform: device.platform,
          deviceId: device.deviceId,
          ipAddress: resolveClientIp(c, trustProxyHops),
          userAgent: c.req.header('user-agent'),
        },
        run,
      );
    } catch (error) {
      if (!authLayer.isAPIError(error) || error.statusCode >= 500) throw error;
      if (error.statusCode === 403) {
        return problem(c, 429, 'RATE_LIMITED', 'Too many wrong codes', { 'retry-after': String(config.codeLifetimeSeconds) });
      }
      return invalidCode(c);
    }
    const sessionToken = result.headers.get('set-auth-token');
    if (sessionToken === null) throw new Error('Better Auth returned no session credential');
    const { rows } = await authLayer.pool.query<{ id: string; expires_at: Date }>(
      'SELECT id, expires_at FROM identity.session WHERE user_id = $1 AND token = $2',
      [result.response.user.id, decodeURIComponent(sessionToken).split('.')[0]],
    );
    const session = rows[0];
    if (!session) throw new Error('The new session row was not found');
    const profile = {
      user: { id: result.response.user.id, email: result.response.user.email },
      session: { id: session.id, expiresAt: session.expires_at.toISOString() },
    };
    if (device.platform === 'mobile') return c.json({ sessionToken, ...profile }, 200);
    // CMD-055: on web the credential lives only in an HttpOnly cookie. SameSite=Strict: the cookie is used by fetch calls to
    // /auth only, never by a top-level navigation, so Strict costs nothing and blocks every cross-site send.
    issueSessionCookie(c, sessionToken);
    return c.json(profile, 200);
  }

  function issueSessionCookie(c: Context, value: string): void {
    setCookie(c, sessionCookieName, value, {
      httpOnly: true,
      secure: web.cookieSecure,
      sameSite: 'Strict',
      path: sessionCookiePath,
      maxAge: config.sessionInactivitySeconds.web,
    });
  }

  const originAllowed = (c: Context): boolean => {
    const origin = c.req.header('origin');
    return origin !== undefined && web.origins.includes(origin);
  };

  const notJson = (c: Context): Response | undefined => {
    const type = c.req.header('content-type')?.split(';')[0]?.trim().toLowerCase();
    return type === 'application/json' ? undefined : problem(c, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Send application/json');
  };

  // Login CSRF (CMT-055): a web sign-in sets a cookie, so it needs a listed Origin like every other cookie request.
  const webSignInRefused = (c: Context, platform: SessionPlatform): Response | undefined => (platform === 'web' && !originAllowed(c) ? forbidden(c) : undefined);

  routes.post('/code/verify', async (c) => {
    const unsupported = notJson(c);
    if (unsupported) return unsupported;
    const body = await parseBody(c, verifyCodeBody);
    if (!body) return badRequest(c);
    const refused = webSignInRefused(c, body.platform);
    if (refused) return refused;
    const limited = await verifyLimited(c, body.email);
    if (limited) return limited;
    const headers = c.req.raw.headers;
    return finishSignIn(c, body, () =>
      auth.api.signInEmailOTP({ body: { email: body.email, otp: body.code }, headers, returnHeaders: true }),
    );
  });

  routes.post('/magic-link/verify', async (c) => {
    const unsupported = notJson(c);
    if (unsupported) return unsupported;
    const body = await parseBody(c, verifyLinkBody);
    if (!body) return badRequest(c);
    const refused = webSignInRefused(c, body.platform);
    if (refused) return refused;
    const limited = await verifyLimited(c, body.token);
    if (limited) return limited;
    const headers = c.req.raw.headers;
    return finishSignIn(c, body, () => auth.api.magicLinkVerify({ query: { token: body.token }, headers, returnHeaders: true }));
  });

  // A bearer credential wins. Otherwise the web cookie is turned into the same bearer header, after the origin check (CSRF).
  type Credential = { headers: Headers; viaCookie: boolean } | { rejected: Response } | undefined;
  function credentialHeaders(c: Context): Credential {
    const headers = new Headers(c.req.raw.headers);
    if (headers.has('authorization')) return { headers, viaCookie: false };
    const cookie = getCookie(c, sessionCookieName);
    if (cookie === undefined || cookie === '') return undefined;
    if (!originAllowed(c)) return { rejected: forbidden(c) };
    headers.delete('cookie');
    headers.set('authorization', `Bearer ${cookie}`);
    return { headers, viaCookie: true };
  }

  async function currentSession(headers: Headers) {
    try {
      return await auth.api.getSession({ headers });
    } catch (error) {
      if (authLayer.isAPIError(error) && error.statusCode < 500) return null;
      throw error;
    }
  }

  routes.post('/token', async (c) => {
    const credential = credentialHeaders(c);
    if (credential && 'rejected' in credential) return credential.rejected;
    const headers = credential?.headers ?? c.req.raw.headers;
    const current = await currentSession(headers);
    if (!current) return unauthenticated(c);
    await sessions.touch(current.session.id);
    const { token } = await auth.api.getToken({ headers });
    if (credential?.viaCookie) issueSessionCookie(c, getCookie(c, sessionCookieName) ?? '');
    return c.json({ token, expiresIn: config.jwtLifetimeSeconds }, 200);
  });

  routes.post('/sign-out', async (c) => {
    const credential = credentialHeaders(c);
    if (credential && 'rejected' in credential) return credential.rejected;
    const current = await currentSession(credential?.headers ?? c.req.raw.headers);
    if (!current) return unauthenticated(c);
    await sessions.revoke(current.session.id);
    if (credential?.viaCookie) deleteCookie(c, sessionCookieName, { path: sessionCookiePath, secure: web.cookieSecure, httpOnly: true, sameSite: 'Strict' });
    return c.json({ status: 'signed_out' }, 200);
  });

  routes.get('/jwks', async (c) => {
    const jwks = await auth.api.getJwks();
    return c.json(jwks, 200, { 'cache-control': 'public, max-age=60' });
  });

  return routes;
}
