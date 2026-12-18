import { createHash } from 'node:crypto';
import type { MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import type { Logger } from '../logger.ts';
import { resolveRequestId } from '../problem.ts';
import type { AppEnv } from './context.ts';
import type { PipelineDeps } from './deps.ts';
import { defaultRateLimits, enforceLimit } from './rate-limit.ts';
import type { RateLimitFailMode } from './rate-limit.ts';

type Middleware = MiddlewareHandler<AppEnv>;

// Hono keeps the handler function, so the name is how the order test reads the chain (STD-API-24).
function named(name: string, handler: Middleware): Middleware {
  Object.defineProperty(handler, 'name', { value: name });
  return handler;
}

export function requestIdMiddleware(): Middleware {
  return named('request-id', async (c, next) => {
    const requestId = resolveRequestId(c.req.header('x-request-id'));
    c.set('requestId', requestId);
    c.header('x-request-id', requestId);
    await next();
  });
}

// LNK-033: a link page path holds the token, so the log records the route template and never the path.
function loggedPath(pathname: string): string {
  return pathname.startsWith('/l/') ? '/l/:token' : pathname;
}

export function loggerMiddleware(logger: Logger): Middleware {
  return named('logger', async (c, next) => {
    const started = performance.now();
    await next();
    logger.info({ request_id: c.get('requestId'), method: c.req.method, path: loggedPath(new URL(c.req.url).pathname), status: c.res.status, latency_ms: Math.round(performance.now() - started) }, 'request');
  });
}

export function secureHeadersMiddleware(): Middleware {
  return named('secure-headers', secureHeaders());
}

// Credentials are allowed only for the listed web origins (WEB_ORIGINS). Never a wildcard: an origin that is not listed gets no CORS headers at all.
export function corsMiddleware(origins: readonly string[]): Middleware {
  const inner = cors({
    origin: (origin) => (origins.includes(origin) ? origin : undefined),
    credentials: true,
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['authorization', 'content-type', 'x-request-id', 'x-app-version', 'x-link-grant'],
    // CMD-038: a browser reads the Date header (clock offset) and Retry-After only when they are exposed.
    exposeHeaders: ['date', 'retry-after', 'x-request-id'],
    maxAge: 600,
  });
  return named('cors', async (c, next) => {
    const response = await inner(c, next);
    // Hono merges c.res headers into a returned response, so both places are cleaned.
    for (const headers of [c.res.headers, response?.headers]) {
      if (headers && !headers.has('access-control-allow-origin')) headers.delete('access-control-allow-credentials');
    }
    return response;
  });
}

export function bodyLimitMiddleware(maxSize: number): Middleware {
  return named(
    'body-limit',
    bodyLimit({
      maxSize,
      onError: () => {
        throw new HTTPException(413);
      },
    }),
  );
}

function credentialFingerprint(request: Request): string {
  const credential = request.headers.get('authorization') ?? request.headers.get('cookie') ?? 'none';
  return createHash('sha256').update(credential).digest('hex').slice(0, 32);
}

// Before auth, so a flood of bad credentials costs a counter and not a session lookup. The IP is never used or stored.
export function rateLimitMiddleware(deps: PipelineDeps, logger: Logger, failMode: RateLimitFailMode = deps.rateLimitFailMode ?? 'open'): Middleware {
  const limit = { ...defaultRateLimits, ...deps.rateLimits }.credentialPerMinute;
  return named('rate-limit', async (c, next) => {
    await enforceLimit(deps.rateLimiter, failMode, logger, `cred:${credentialFingerprint(c.req.raw)}`, limit);
    await next();
  });
}

// A failed authentication is a 401 for the whole request and is never stored as a command rejection (CMD-018).
export function authMiddleware(deps: PipelineDeps): Middleware {
  return named('auth', async (c, next) => {
    deps.trace?.('authenticate');
    const actor = await deps.authenticator.authenticate(c.req.raw);
    if (!actor) throw new HTTPException(401);
    c.set('actor', actor);
    await next();
  });
}

// The session's active organization is the only org a command may touch; per-actor and per-org limits (RB-17, RB-18, CMD-025).
export function orgMiddleware(deps: PipelineDeps, logger: Logger): Middleware {
  const limits = { ...defaultRateLimits, ...deps.rateLimits };
  return named('org', async (c, next) => {
    const actor = c.get('actor');
    const mode = deps.rateLimitFailMode ?? 'open';
    await enforceLimit(deps.rateLimiter, mode, logger, `actor:${actor.orgId}:${actor.userId}`, limits.actorPerMinute);
    await enforceLimit(deps.rateLimiter, mode, logger, `org:${actor.orgId}`, limits.orgPerMinute);
    await next();
  });
}
