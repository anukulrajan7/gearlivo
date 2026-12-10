import { Hono } from 'hono';
import type { Logger } from './logger.ts';
import { stderrLogger } from './logger.ts';
import { createOnError, problemResponse } from './problem.ts';

export interface AppDeps {
  logger?: Logger;
}

export function createApp(deps: AppDeps = {}): Hono {
  const app = new Hono();
  app.onError(createOnError(deps.logger ?? stderrLogger));
  app.notFound((c) =>
    problemResponse({
      type: 'https://gearlivo.com/problems/not_found',
      title: 'Not found',
      status: 404,
      detail: 'Not found',
      instance: new URL(c.req.url).pathname,
      code: 'NOT_FOUND',
      request_id: c.req.header('x-request-id') ?? crypto.randomUUID(),
    }),
  );
  app.get('/health', (c) => c.json({ status: 'ok' }, 200));
  return app;
}
