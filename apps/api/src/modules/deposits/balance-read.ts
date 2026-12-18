import { createRoute, z } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { problemFor, problemSchema, rentalDepositSchema } from '@gearlivo/contracts';
import type { AppEnv } from '../../pipeline/context.ts';
import type { PipelineDeps } from '../../pipeline/deps.ts';
import { withReadOnlyOrgTx } from '../finance/index.ts';
import { lineBalance, pendingAdjustedPaise } from './shared.ts';

const problemContent = { 'application/problem+json': { schema: problemSchema } } as const;
const problemHeaders = { 'content-type': 'application/problem+json' };

const route = createRoute({
  method: 'get',
  path: '/v1/rentals/{rental_id}/deposit',
  'x-route-kind': 'staff-read',
  request: { params: z.object({ rental_id: z.uuid() }) },
  responses: {
    200: { description: 'The deposit balance of every line of the rental, derived from the ledger on this read (GP-029..033, RF-043).', content: { 'application/json': { schema: rentalDepositSchema } } },
    403: { description: 'finance.read is required (FORBIDDEN): the warehouse and the technician see no money.', content: problemContent },
    404: { description: 'The rental does not exist in this organization (NOT_FOUND).', content: problemContent },
  },
});

// GP-S11: an online read in a READ ONLY transaction. Another organization's rental is invisible under row-level security and answers 404.
export function registerDepositBalanceRoute(app: OpenAPIHono<AppEnv>, deps: PipelineDeps): void {
  app.openapi(route, async (c) => {
    const { rental_id: rentalId } = c.req.valid('param');
    const actor = c.get('actor');
    const problem = (code: 'FORBIDDEN' | 'NOT_FOUND') => problemFor(code, { instance: new URL(c.req.url).pathname, requestId: c.get('requestId') });
    if (!deps.can(actor.role, 'finance.read', { satisfied: ['rental_level_amounts'] })) return c.json(problem('FORBIDDEN'), 403, problemHeaders);

    const lines = await withReadOnlyOrgTx(deps.pool, { orgId: actor.orgId, userId: actor.userId }, async (tx) => {
      const rental = await tx.query('SELECT 1 FROM rental.rental WHERE org_id = $1 AND id = $2', [actor.orgId, rentalId]);
      if (rental.rows.length === 0) return undefined;
      const found = await tx.query<{ id: string }>('SELECT id FROM rental.rental_line WHERE org_id = $1 AND rental_id = $2 ORDER BY line_no, id', [actor.orgId, rentalId]);
      const result = [];
      for (const line of found.rows) {
        const balance = await lineBalance(tx, actor.orgId, line.id);
        const pending = await pendingAdjustedPaise(tx, actor.orgId, line.id);
        result.push({
          rental_line_id: line.id,
          held_paise: Number(balance.heldPaise),
          released_paise: Number(balance.releasedPaise),
          adjusted_paise: Number(balance.adjustedPaise),
          remaining_paise: Number(balance.remainingPaise),
          pending_adjustment_paise: Number(pending),
        });
      }
      return result;
    });
    if (lines === undefined) return c.json(problem('NOT_FOUND'), 404, problemHeaders);
    return c.json({ rental_id: rentalId, lines }, 200, { 'cache-control': 'no-store' });
  });
}
