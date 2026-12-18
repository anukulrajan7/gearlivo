import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { depositPendingAdjustmentsSchema, problemFor, problemSchema } from '@gearlivo/contracts';
import { isSoloApprovalEligible } from '@gearlivo/domain';
import type { ApprovalMember } from '@gearlivo/domain';
import type { Logger } from '../../logger.ts';
import type { AppEnv } from '../../pipeline/context.ts';
import type { PipelineDeps } from '../../pipeline/deps.ts';
import { withReadOnlyOrgTx } from '../finance/index.ts';
import { registerDepositBalanceRoute } from './balance-read.ts';

const problemContent = { 'application/problem+json': { schema: problemSchema } } as const;

const route = createRoute({
  method: 'get',
  path: '/v1/deposits/pending-adjustments',
  'x-route-kind': 'staff-read',
  responses: {
    200: { description: 'Pending deposit adjustments the viewer may approve, plus the viewer\'s own when they are the only possible approver (GP-079).', content: { 'application/json': { schema: depositPendingAdjustmentsSchema } } },
    403: { description: 'The role holds neither deposit.adjust.propose nor deposit.adjust.approve (FORBIDDEN).', content: problemContent },
  },
});

interface Row {
  id: string;
  rental_id: string;
  amount_paise: string;
  proposed_by: string;
  proposed_at: Date;
}

// GP-079: an online read with no side effects (READ ONLY transaction). Warehouse and technician hold neither deposit key and get 403. A viewer who may approve sees the
// pending items they did not propose; an owner who is the only possible approver also sees their own, flagged solo_eligible (WSP-053). The flag is a hint:
// deposit.adjust.approve re-checks it under the member lock (WSP-055). The amount appears only where the viewer holds finance.read.
export function registerDepositReadRoutes(app: OpenAPIHono<AppEnv>, deps: PipelineDeps, _logger: Logger): void {
  // --- rentals (S2-T16): the deposit balance of one rental, GP-S11 ---
  registerDepositBalanceRoute(app, deps);
  app.openapi(route, async (c) => {
    const actor = c.get('actor');
    const instance = new URL(c.req.url).pathname;
    const requestId = c.get('requestId');
    const mayApprove = deps.can(actor.role, 'deposit.adjust.approve', { satisfied: ['not_proposer_or_solo'] });
    if (!mayApprove && !deps.can(actor.role, 'deposit.adjust.propose')) {
      return c.json(problemFor('FORBIDDEN', { instance, requestId }), 403, { 'content-type': 'application/problem+json' });
    }
    const seesAmount = deps.can(actor.role, 'finance.read', { satisfied: ['rental_level_amounts'] });

    const items = await withReadOnlyOrgTx(deps.pool, { orgId: actor.orgId, userId: actor.userId }, async (tx) => {
      if (!mayApprove) return [];
      const pending = await tx.query<Row>(
        `SELECT a.id, a.rental_id, a.amount_paise::text, a.proposed_by, a.proposed_at FROM finance.deposit_adjustment a
          WHERE a.org_id = $1 AND NOT EXISTS (SELECT 1 FROM finance.deposit_adjustment_decision d WHERE d.org_id = a.org_id AND d.adjustment_id = a.id)
          ORDER BY a.proposed_at, a.id`,
        [actor.orgId],
      );
      const memberRows = await tx.query<{ user_id: string; role: ApprovalMember['role'] }>(`SELECT user_id, role FROM identity.member WHERE status = 'active'`);
      const members: ApprovalMember[] = memberRows.rows.map((row) => ({ id: row.user_id, role: row.role, status: 'active' }));
      const visible = [];
      for (const row of pending.rows) {
        const own = row.proposed_by === actor.userId;
        const solo = own && isSoloApprovalEligible({ proposerId: row.proposed_by, key: 'deposit.adjust.approve', members, operationsMayApprove: false });
        if (own && !solo) continue;
        visible.push({
          adjustment_id: row.id,
          rental_id: row.rental_id,
          since: row.proposed_at.toISOString(),
          solo_eligible: solo,
          ...(seesAmount ? { amount_paise: Number(row.amount_paise) } : {}),
        });
      }
      return visible;
    });
    return c.json({ items }, 200, { 'cache-control': 'no-store' });
  });
}
