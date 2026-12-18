import { OpenAPIHono } from '@hono/zod-openapi';
import type { Hono } from 'hono';
import { problemFor } from '@gearlivo/contracts';
import type { ClientConfig } from '@gearlivo/contracts';
import { defaultClientConfig, registerClientConfigRoute } from './client-config.ts';
import { createLogger } from './logger.ts';
import type { Logger } from './logger.ts';
import { registerBatchRoute } from './pipeline/batch-route.ts';
import type { AppEnv } from './pipeline/context.ts';
import type { PipelineDeps } from './pipeline/deps.ts';
import {
  authMiddleware,
  bodyLimitMiddleware,
  corsMiddleware,
  loggerMiddleware,
  orgMiddleware,
  rateLimitMiddleware,
  requestIdMiddleware,
  secureHeadersMiddleware,
} from './pipeline/middleware.ts';
import { createOnError, problemResponse, resolveRequestId } from './problem.ts';

export interface AppDeps {
  logger?: Logger;
  pipeline?: PipelineDeps;
  authRoutes?: Hono;
  /** link-api routes (S2-T3): the static shell GET /l/:token and /link/*. They carry their own limits and answers, not the staff pipeline. */
  linkRoutes?: Hono<AppEnv>;
  corsOrigins?: readonly string[];
  clientConfig?: ClientConfig;
}

const defaultMaxBodyBytes = 1_048_576;
const linkMaxBodyBytes = 16_384; // link bodies are a code or a small typed payload (STD-SEC-05)

export function createApp(deps: AppDeps = {}): OpenAPIHono<AppEnv> {
  const logger = deps.logger ?? createLogger();
  const app = new OpenAPIHono<AppEnv>({
    defaultHook: (result, c) => {
      if (!result.success) {
        const fieldErrors = result.error.issues.map((issue) => ({ field: issue.path.map(String).join('.') || 'body', message: issue.message }));
        return problemResponse(problemFor('VALIDATION_FAILED', { instance: new URL(c.req.url).pathname, requestId: resolveRequestId(c.req.header('x-request-id')), fieldErrors }));
      }
      return undefined;
    },
  });

  // The only place that calls app.use, in this order (STD-API-24).
  app.use('*', requestIdMiddleware());
  app.use('*', loggerMiddleware(logger));
  app.use('*', secureHeadersMiddleware());
  app.use('*', corsMiddleware(deps.corsOrigins ?? deps.pipeline?.corsOrigins ?? []));
  if (deps.pipeline) {
    app.use('/v1/*', bodyLimitMiddleware(deps.pipeline.maxBodyBytes ?? defaultMaxBodyBytes));
    app.use('/v1/*', rateLimitMiddleware(deps.pipeline, logger));
    app.use('/v1/*', authMiddleware(deps.pipeline));
    app.use('/v1/*', orgMiddleware(deps.pipeline, logger));
  }

  // The user-scope command route (no organization yet) is an auth-adjacent surface: it fails closed (STD-API-25). Its per-user limit runs after auth, in the route.
  if (deps.pipeline) {
    app.use('/account/*', bodyLimitMiddleware(deps.pipeline.maxBodyBytes ?? defaultMaxBodyBytes));
    app.use('/account/*', rateLimitMiddleware(deps.pipeline, logger, 'closed'));
  }

  if (deps.authRoutes) app.use('/auth/*', bodyLimitMiddleware(deps.pipeline?.maxBodyBytes ?? defaultMaxBodyBytes));
  if (deps.linkRoutes) app.use('/link/*', bodyLimitMiddleware(linkMaxBodyBytes));

  app.onError(createOnError(logger));
  app.notFound((c) =>
    problemResponse({
      type: 'https://gearlivo.com/problems/not_found',
      title: 'Not found',
      status: 404,
      detail: 'Not found',
      instance: new URL(c.req.url).pathname,
      code: 'NOT_FOUND',
      request_id: c.get('requestId'),
    }),
  );
  app.get('/health', (c) => c.json({ status: 'ok' }, 200));
  registerClientConfigRoute(app, deps.clientConfig ?? defaultClientConfig);
  if (deps.authRoutes) app.route('/auth', deps.authRoutes);
  if (deps.linkRoutes) app.route('/', deps.linkRoutes);
  if (deps.pipeline) registerBatchRoute(app, deps.pipeline, logger);
  return app;
}
