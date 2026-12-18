import { createRoute, z } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { problemFor, problemSchema, rentalCancellationSchema } from '@gearlivo/contracts';
import type { AppEnv } from '../../pipeline/context.ts';
import type { PipelineDeps } from '../../pipeline/deps.ts';
import { withReadOnlyOrgTx } from '../finance/index.ts';

const problemContent = { 'application/problem+json': { schema: problemSchema } } as const;
const problemHeaders = { 'content-type': 'application/problem+json' };

const route = createRoute({
  method: 'get',
  path: '/v1/rentals/{rental_id}/cancellation',
  'x-route-kind': 'staff-read',
  request: { params: z.object({ rental_id: z.uuid() }) },
  responses: {
    200: { description: 'The cancellation proposal of the rental that has no decision yet, or null (GP-007, GP-S05).', content: { 'application/json': { schema: rentalCancellationSchema } } },
    403: { description: 'The role holds neither rental.cancel nor rental.cancel.approve (FORBIDDEN).', content: problemContent },
    404: { description: 'The rental does not exist in this organization (NOT_FOUND).', content: problemContent },
  },
});

// GP-S05: an online read in a READ ONLY transaction. Another organization's rental is invisible under row-level security and answers 404.
export function registerRentalCancellationRoute(app: OpenAPIHono<AppEnv>, deps: PipelineDeps): void {
  app.openapi(route, async (c) => {
    const { rental_id: rentalId } = c.req.valid('param');
    const actor = c.get('actor');
    const problem = (code: 'FORBIDDEN' | 'NOT_FOUND') => problemFor(code, { instance: new URL(c.req.url).pathname, requestId: c.get('requestId') });
    if (!deps.can(actor.role, 'rental.cancel') && !deps.can(actor.role, 'rental.cancel.approve', { satisfied: ['not_proposer_or_solo'] })) return c.json(problem('FORBIDDEN'), 403, problemHeaders);

    const pending = await withReadOnlyOrgTx(deps.pool, { orgId: actor.orgId, userId: actor.userId }, async (tx) => {
      const rental = await tx.query('SELECT 1 FROM rental.rental WHERE org_id = $1 AND id = $2', [actor.orgId, rentalId]);
      if (rental.rows.length === 0) return undefined;
      const found = await tx.query<{ id: string }>(
        `SELECT p.id FROM rental.cancellation_proposal p
          WHERE p.org_id = $1 AND p.rental_id = $2 AND NOT EXISTS (SELECT 1 FROM rental.cancellation_decision d WHERE d.org_id = p.org_id AND d.proposal_id = p.id)
          ORDER BY p.proposed_at LIMIT 1`,
        [actor.orgId, rentalId],
      );
      return { id: found.rows[0]?.id ?? null };
    });
    if (pending === undefined) return c.json(problem('NOT_FOUND'), 404, problemHeaders);
    return c.json({ rental_id: rentalId, pending_proposal_id: pending.id }, 200, { 'cache-control': 'no-store' });
  });
}
