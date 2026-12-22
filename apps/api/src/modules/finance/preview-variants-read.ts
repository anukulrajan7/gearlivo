import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import {
  extensionPreviewResultSchema,
  extensionPreviewSchema,
  latePreviewResultSchema,
  latePreviewSchema,
  problemFor,
  problemSchema,
  servicePreviewResultSchema,
  servicePreviewSchema,
} from '@gearlivo/contracts';
import type { ErrorCode } from '@gearlivo/contracts';
import { evaluateApprovalPoint, extensionDelta, lateEstimate } from '@gearlivo/domain';
import type { LateLine, RateBasis } from '@gearlivo/domain';
import type { Context } from 'hono';
import type { AppEnv } from '../../pipeline/context.ts';
import type { Tx } from '../../pipeline/db.ts';
import type { PipelineDeps } from '../../pipeline/deps.ts';
import { loadApprovalPoint } from '../workspace/index.ts';
import { toPaise } from './balance.ts';
import { withReadOnlyOrgTx } from './read-tx.ts';
import { orgToday } from './shared.ts';

const problemContent = { 'application/problem+json': { schema: problemSchema } } as const;
const problemHeaders = { 'content-type': 'application/problem+json' };
const forbidden = { description: 'finance.read is required (FORBIDDEN).', content: problemContent };
const missing = { description: 'The rental line does not exist in this organization (NOT_FOUND).', content: problemContent };
const refused = { description: 'The line has no price yet, or the new date cannot be priced (VALIDATION_FAILED).', content: problemContent };

const lateRoute = createRoute({
  method: 'post',
  path: '/v1/pricing/preview/late',
  'x-route-kind': 'staff-read',
  request: { body: { content: { 'application/json': { schema: latePreviewSchema } }, required: true } },
  responses: { 200: { description: 'The late fee estimate of one line (RF-013).', content: { 'application/json': { schema: latePreviewResultSchema } } }, 403: forbidden, 404: missing, 422: refused },
});

const serviceRoute = createRoute({
  method: 'post',
  path: '/v1/pricing/preview/service',
  'x-route-kind': 'staff-read',
  request: { body: { content: { 'application/json': { schema: servicePreviewSchema } }, required: true } },
  responses: { 200: { description: 'The typed amount and whether it needs approval now (RF-014).', content: { 'application/json': { schema: servicePreviewResultSchema } } }, 403: forbidden },
});

const extensionRoute = createRoute({
  method: 'post',
  path: '/v1/pricing/preview/extension',
  'x-route-kind': 'staff-read',
  request: { body: { content: { 'application/json': { schema: extensionPreviewSchema } }, required: true } },
  responses: { 200: { description: 'Old and new periods and the price change at the locked rate (RF-012).', content: { 'application/json': { schema: extensionPreviewResultSchema } } }, 403: forbidden, 404: missing, 422: refused },
});

interface LineRow {
  status: LateLine['status'];
  start_on: string;
  end_on: string;
  returned_on: string | null;
  rate_basis: RateBasis | null;
  rate_paise: string | null;
  late_fee_bp: number | null;
}

async function loadPricedLine(tx: Tx, orgId: string, lineId: string) {
  const { rows } = await tx.query<LineRow>('SELECT status, start_on::text, end_on::text, returned_on::text, rate_basis, rate_paise::text, late_fee_bp FROM rental.rental_line WHERE org_id = $1 AND id = $2', [orgId, lineId]);
  const row = rows[0];
  if (!row) return 'missing' as const;
  if (row.rate_basis === null || row.rate_paise === null || row.late_fee_bp === null) return 'unpriced' as const;
  return { status: row.status, startOn: row.start_on, endOn: row.end_on, returnedOn: row.returned_on ?? undefined, rateBasis: row.rate_basis, ratePaise: BigInt(row.rate_paise), lateFeeBp: row.late_fee_bp };
}

/** The late, service and extension forms of `pricing.preview` (RF-012..014): READ ONLY transactions, so a preview cannot write (RF-007). */
export function registerPreviewVariantRoutes(app: OpenAPIHono<AppEnv>, deps: PipelineDeps): void {
  const problem = (c: Context<AppEnv>, code: ErrorCode, detail?: string) => problemFor(code, { instance: new URL(c.req.url).pathname, requestId: c.get('requestId'), ...(detail === undefined ? {} : { detail }) });
  const mayRead = (c: Context<AppEnv>): boolean => deps.can(c.get('actor').role, 'finance.read', { satisfied: ['rental_level_amounts'] });
  const inOrg = <T>(c: Context<AppEnv>, fn: (tx: Tx, orgId: string) => Promise<T>): Promise<T> => {
    const { orgId, userId } = c.get('actor');
    return withReadOnlyOrgTx(deps.pool, { orgId, userId }, (tx) => fn(tx, orgId));
  };

  app.openapi(lateRoute, async (c) => {
    if (!mayRead(c)) return c.json(problem(c, 'FORBIDDEN'), 403, problemHeaders);
    const input = c.req.valid('json');
    const { line, today } = await inOrg(c, async (tx, orgId) => ({ line: await loadPricedLine(tx, orgId, input.rental_line_id), today: await orgToday(tx, orgId, deps.clock.now()) }));
    if (line === 'missing') return c.json(problem(c, 'NOT_FOUND'), 404, problemHeaders);
    if (line === 'unpriced') return c.json(problem(c, 'VALIDATION_FAILED', 'The line has no price yet'), 422, problemHeaders);
    const estimate = lateEstimate(line, today);
    return c.json(
      {
        rental_line_id: input.rental_line_id,
        qualifier: 'estimated' as const,
        late_periods: estimate.periods,
        rate_basis: line.rateBasis,
        rate_paise: toPaise(line.ratePaise),
        late_fee_bp: line.lateFeeBp,
        amount_paise: toPaise(estimate.amountPaise),
        rounded: estimate.rounded,
        until: estimate.until,
      },
      200,
      { 'cache-control': 'no-store' },
    );
  });

  app.openapi(serviceRoute, async (c) => {
    if (!mayRead(c)) return c.json(problem(c, 'FORBIDDEN'), 403, problemHeaders);
    const { amount_paise } = c.req.valid('json');
    const point = await inOrg(c, (tx, orgId) => loadApprovalPoint(tx, orgId, 'chargeFee'));
    const approval = { ...evaluateApprovalPoint(point, BigInt(amount_paise)), threshold_paise: point.thresholdPaise === null ? null : toPaise(point.thresholdPaise), policy_version: point.version };
    return c.json({ qualifier: 'estimated' as const, amount_paise, approval }, 200, { 'cache-control': 'no-store' });
  });

  app.openapi(extensionRoute, async (c) => {
    if (!mayRead(c)) return c.json(problem(c, 'FORBIDDEN'), 403, problemHeaders);
    const input = c.req.valid('json');
    const line = await inOrg(c, (tx, orgId) => loadPricedLine(tx, orgId, input.rental_line_id));
    if (line === 'missing') return c.json(problem(c, 'NOT_FOUND'), 404, problemHeaders);
    if (line === 'unpriced') return c.json(problem(c, 'VALIDATION_FAILED', 'The line has no price yet'), 422, problemHeaders);
    const delta = extensionDelta(line, input.new_end_on);
    if (!delta.ok) return c.json(problem(c, 'VALIDATION_FAILED', `The new end date cannot be priced: ${delta.error.code}`), 422, problemHeaders);
    return c.json(
      { rental_line_id: input.rental_line_id, old_periods: delta.value.oldPeriods, new_periods: delta.value.newPeriods, rate_paise: toPaise(line.ratePaise), delta_paise: toPaise(delta.value.deltaPaise) },
      200,
      { 'cache-control': 'no-store' },
    );
  });
}
