import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { dueListSchema, dueWindowDays, problemFor, problemSchema } from '@gearlivo/contracts';
import type { DueRow } from '@gearlivo/contracts';
import { daysBetween, lateFeeEstimate, latePeriods, lineDueState, orgDateOf } from '@gearlivo/domain';
import type { RateBasis } from '@gearlivo/domain';
import type { AppEnv } from '../../pipeline/context.ts';
import type { PipelineDeps } from '../../pipeline/deps.ts';
import { withReadOnlyOrgTx } from '../finance/index.ts';
import { orgTimezone } from './shared.ts';

const problemContent = { 'application/problem+json': { schema: problemSchema } } as const;
const problemHeaders = { 'content-type': 'application/problem+json' };
const maxRows = 1000;

const dueRoute = createRoute({
  method: 'get',
  path: '/v1/rentals/due',
  'x-route-kind': 'staff-read',
  responses: {
    200: { description: 'Lines that are out and overdue or due within 7 days, computed now from the rental lines and the organization calendar (GP-020, GP-051). Stores nothing.', content: { 'application/json': { schema: dueListSchema } } },
    403: { description: 'rental.read is required (FORBIDDEN).', content: problemContent },
  },
});

interface DueSqlRow {
  rental_line_id: string;
  rental_id: string;
  asset_id: string;
  business_id: string;
  model_name: string;
  recipient_id: string;
  customer_id: string;
  customer_name: string;
  rate_basis: RateBasis;
  end_on: string;
  rate_paise: string | null;
  late_fee_bp: number | null;
  expected_deposit_paise: string | null;
}

/**
 * GP-020, GP-051, GP-OQ-04: the due list. No table holds it; every call reads the lines that are `out` and sorts them against today's date in the org timezone. A line leaves the list
 * only when it is returned or its end date moves. Late periods are whole periods after the inclusive end date (RF-013). The money columns need finance.read, so a warehouse user gets none (GP-S05).
 */
export function registerDueReadRoute(app: OpenAPIHono<AppEnv>, deps: PipelineDeps): void {
  app.openapi(dueRoute, async (c) => {
    const actor = c.get('actor');
    const instance = new URL(c.req.url).pathname;
    if (!deps.can(actor.role, 'rental.read')) return c.json(problemFor('FORBIDDEN', { instance, requestId: c.get('requestId') }), 403, problemHeaders);
    const showMoney = deps.can(actor.role, 'finance.read', { satisfied: ['rental_level_amounts'] });
    const showCustomer = deps.can(actor.role, 'customer.read');

    const list = await withReadOnlyOrgTx(deps.pool, { orgId: actor.orgId, userId: actor.userId }, async (tx) => {
      const today = orgDateOf(deps.clock.now(), await orgTimezone(tx, actor.orgId));
      const { rows } = await tx.query<DueSqlRow>(
        `SELECT l.id AS rental_line_id, l.rental_id, l.asset_id, u.business_id, m.make || ' ' || m.name AS model_name, l.recipient_id, r.customer_id, c.legal_name AS customer_name,
                coalesce(l.rate_basis, r.rate_basis) AS rate_basis, l.end_on::text AS end_on, l.rate_paise::text AS rate_paise, l.late_fee_bp, l.expected_deposit_paise::text AS expected_deposit_paise
           FROM rental.rental_line l
           JOIN rental.rental r ON r.org_id = l.org_id AND r.id = l.rental_id
           JOIN customers.customer c ON c.org_id = r.org_id AND c.id = r.customer_id
           JOIN catalog.asset_unit u ON u.org_id = l.org_id AND u.id = l.asset_id
           JOIN catalog.model m ON m.org_id = u.org_id AND m.id = u.model_id
          WHERE l.org_id = $1 AND l.status = 'out' AND r.status IN ('active', 'partially_returned') AND l.end_on <= $2::date + $3::int
          ORDER BY l.end_on, u.business_id, l.id LIMIT $4`,
        [actor.orgId, today, dueWindowDays, maxRows],
      );
      const overdue: DueRow[] = [];
      const soon: DueRow[] = [];
      for (const row of rows) {
        const dueState = lineDueState({ status: 'out', endOn: row.end_on, returnedAt: null }, today);
        if (dueState === 'later') continue;
        const daysLate = Math.max(0, daysBetween(row.end_on, today));
        const periods = latePeriods(row.rate_basis, row.end_on, today);
        const entry: DueRow = {
          rental_line_id: row.rental_line_id,
          rental_id: row.rental_id,
          asset_id: row.asset_id,
          business_id: row.business_id,
          model_name: row.model_name,
          recipient_id: row.recipient_id,
          customer_id: row.customer_id,
          ...(showCustomer ? { customer_name: row.customer_name } : {}),
          rate_basis: row.rate_basis,
          end_on: row.end_on,
          days_late: daysLate,
          late_periods: periods,
          ...(showMoney
            ? {
                rate_paise: row.rate_paise,
                expected_deposit_paise: row.expected_deposit_paise,
                late_fee_estimate_paise: row.rate_paise === null || row.late_fee_bp === null ? null : lateFeeEstimate(periods, BigInt(row.rate_paise), row.late_fee_bp).amountPaise.toString(),
              }
            : {}),
        };
        (dueState === 'overdue' ? overdue : soon).push(entry);
      }
      return { as_of: today, window_days: dueWindowDays, overdue_count: overdue.length, soon_count: soon.length, groups: { overdue, soon } };
    });
    c.header('cache-control', 'no-store');
    return c.json(list, 200);
  });
}
