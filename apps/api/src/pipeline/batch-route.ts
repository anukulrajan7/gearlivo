import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { batchRequestSchema, batchResponseSchema, problemSchema } from '@gearlivo/contracts';
import type { Logger } from '../logger.ts';
import type { AppEnv } from './context.ts';
import type { PipelineDeps } from './deps.ts';
import { processCommand } from './process-command.ts';

export const batchRoute = createRoute({
  method: 'post',
  path: '/v1/commands/batch',
  'x-route-kind': 'staff-command',
  request: { body: { content: { 'application/json': { schema: batchRequestSchema } }, required: true } },
  responses: {
    200: { description: 'One result per command, in request order. A rejected command is still a 200.', content: { 'application/json': { schema: batchResponseSchema } } },
    default: { description: 'Problem details (RFC 9457)', content: { 'application/problem+json': { schema: problemSchema } } },
  },
});

// Commands run one after another in request order, so commit order follows the device's order (CMD-003, CMD-018).
export function registerBatchRoute(app: OpenAPIHono<AppEnv>, deps: PipelineDeps, logger: Logger): void {
  app.openapi(batchRoute, async (c) => {
    const { commands } = c.req.valid('json');
    const request = { requestId: c.get('requestId'), actor: c.get('actor'), instance: new URL(c.req.url).pathname };
    const results = [];
    for (const [index, raw] of commands.entries()) {
      results.push(await processCommand(deps, logger, request, index, raw));
    }
    deps.trace?.('respond');
    return c.json({ results }, 200);
  });
}
