import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { clientConfigSchema, problemSchema } from '@gearlivo/contracts';
import type { ClientConfig } from '@gearlivo/contracts';
import type { AppEnv } from './pipeline/context.ts';

export const defaultClientConfig: ClientConfig = { min_app_version: { android: '0.0.0', ios: '0.0.0', web: '0.0.0' } };

const maxAgeSeconds = 300;

const clientConfigRoute = createRoute({
  method: 'get',
  path: '/client-config',
  'x-route-kind': 'public-api',
  responses: {
    200: { description: 'The oldest app version each platform may run (SHL-OQ-03).', content: { 'application/json': { schema: clientConfigSchema } } },
    default: { description: 'Problem details (RFC 9457)', content: { 'application/problem+json': { schema: problemSchema } } },
  },
});

// Public and identical for everyone, so any cache may keep it for five minutes.
export function registerClientConfigRoute(app: OpenAPIHono<AppEnv>, config: ClientConfig): void {
  app.openapi(clientConfigRoute, (c) => c.json(config, 200, { 'cache-control': `public, max-age=${String(maxAgeSeconds)}` }));
}
