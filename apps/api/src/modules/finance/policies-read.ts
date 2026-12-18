import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { pricePolicyListSchema, problemFor, problemSchema } from '@gearlivo/contracts';
import type { AppEnv } from '../../pipeline/context.ts';
import type { PipelineDeps } from '../../pipeline/deps.ts';
import { withReadOnlyOrgTx } from './pricing-read.ts';
import { policyColumns } from './shared.ts';
import type { PolicyRow } from './shared.ts';

const problemContent = { 'application/problem+json': { schema: problemSchema } } as const;

const route = createRoute({
  method: 'get',
  path: '/v1/pricing/policies',
  'x-route-kind': 'staff-read',
  responses: {
    200: { description: 'Every price policy window of the organization, newest start first (RF-S01). Superseded windows stay listed as history (RF-003).', content: { 'application/json': { schema: pricePolicyListSchema } } },
    403: { description: 'finance.read is required (FORBIDDEN).', content: problemContent },
  },
});

// RF-063, RF-043: policies are read online in a READ ONLY transaction. Changing one is still `pricePolicy.create` or `pricePolicy.supersede`, which check `pricePolicy.manage`.
export function registerPolicyReadRoute(app: OpenAPIHono<AppEnv>, deps: PipelineDeps): void {
  app.openapi(route, async (c) => {
    const actor = c.get('actor');
    if (!deps.can(actor.role, 'finance.read', { satisfied: ['rental_level_amounts'] })) {
      return c.json(problemFor('FORBIDDEN', { instance: new URL(c.req.url).pathname, requestId: c.get('requestId') }), 403, { 'content-type': 'application/problem+json' });
    }
    const rows = await withReadOnlyOrgTx(deps.pool, { orgId: actor.orgId, userId: actor.userId }, async (tx) => {
      const result = await tx.query<PolicyRow>(`SELECT ${policyColumns} FROM finance.price_policy WHERE org_id = $1 ORDER BY effective_from DESC, id`, [actor.orgId]);
      return result.rows;
    });
    const items = rows.map((row) => ({
      policy_id: row.id,
      model_id: row.model_id,
      rate_basis: row.rate_basis,
      rate_paise: Number(row.rate_paise),
      expected_deposit_paise: row.expected_deposit_paise === null ? null : Number(row.expected_deposit_paise),
      late_fee_bp: row.late_fee_bp,
      effective_from: row.effective_from,
      effective_to: row.effective_to,
      version: row.version,
    }));
    return c.json({ items }, 200, { 'cache-control': 'no-store' });
  });
}
