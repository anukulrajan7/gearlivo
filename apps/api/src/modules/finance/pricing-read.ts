import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { priceSnapshotSchema, pricingPreviewSchema, problemFor, problemSchema } from '@gearlivo/contracts';
import type { ErrorCode } from '@gearlivo/contracts';
import { buildRentalPreview, err, ok } from '@gearlivo/domain';
import type { PreviewError, PriceSnapshot, RateBasis, RentalPreviewInput, Result } from '@gearlivo/domain';
import type pg from 'pg';
import type { Logger } from '../../logger.ts';
import type { AppEnv } from '../../pipeline/context.ts';
import { withOrgTx } from '../../pipeline/db.ts';
import type { OrgScope, Tx } from '../../pipeline/db.ts';
import type { DomainError } from '../../pipeline/define-command.ts';
import type { PipelineDeps } from '../../pipeline/deps.ts';
import { registerPolicyReadRoute } from './policies-read.ts';
import { policyColumns, toPricePolicy } from './shared.ts';
import type { PolicyRow } from './shared.ts';

const problemContent = { 'application/problem+json': { schema: problemSchema } } as const;
const problemResponse403 = { description: 'finance.read is required (FORBIDDEN).', content: problemContent };
const problemResponse404 = { description: 'A model does not exist in this organization (NOT_FOUND).', content: problemContent };
const problemResponse422 = { description: 'No price for a line (NO_PRICE_POLICY) or the input is not priceable (VALIDATION_FAILED).', content: problemContent };
const problemHeaders = { 'content-type': 'application/problem+json' };

const previewRoute = createRoute({
  method: 'post',
  path: '/v1/pricing/preview',
  'x-route-kind': 'staff-read',
  request: { body: { content: { 'application/json': { schema: pricingPreviewSchema } }, required: true } },
  responses: {
    200: { description: 'The price snapshot for the rental as it would be priced now (RF-008). Writes nothing (RF-007).', content: { 'application/json': { schema: priceSnapshotSchema } } },
    403: problemResponse403,
    404: problemResponse404,
    422: problemResponse422,
  },
});

function previewProblem(error: PreviewError): { code: ErrorCode; detail: string } {
  switch (error.code) {
    case 'no_price_policy':
      return { code: 'NO_PRICE_POLICY', detail: `No price policy for line ${error.lineIndexes.map((i) => String(i + 1)).join(', ')} on the start date.` };
    case 'invalid_dates':
      return { code: 'VALIDATION_FAILED', detail: 'start_on and end_on must be calendar dates with end_on on or after start_on.' };
    case 'too_many_periods':
      return { code: 'VALIDATION_FAILED', detail: 'A rental cannot bill more than 3660 periods.' };
    case 'no_lines':
      return { code: 'VALIDATION_FAILED', detail: 'A preview needs at least one line.' };
    case 'too_many_lines':
      return { code: 'VALIDATION_FAILED', detail: 'A preview takes at most 100 lines.' };
    case 'unsupported_basis':
      return { code: 'VALIDATION_FAILED', detail: 'Only daily and weekly rentals can be previewed now. Monthly billing comes with recurring billing.' };
    case 'amount_too_large':
      return { code: 'VALIDATION_FAILED', detail: 'The total is too large.' };
  }
}

/**
 * RF-007, RF-008, RF-015: the one pricing computation that `pricing.preview` and the rental commands share, so a draft and a reserve hash the same inputs the same way.
 * Reads the policies effective on the start date; writes nothing. A refusal is a typed domain error ready for a command to return.
 */
export async function computeRentalPreview(tx: Tx, orgId: string, input: RentalPreviewInput): Promise<Result<PriceSnapshot, DomainError>> {
  const modelIds = [...new Set(input.lines.map((line) => line.modelId))];
  const policies = await tx.query<PolicyRow>(`SELECT ${policyColumns} FROM finance.price_policy WHERE org_id = $1 AND model_id = ANY($2::uuid[]) AND rate_basis = $3`, [orgId, modelIds, input.rateBasis satisfies RateBasis]);
  const result = buildRentalPreview(input, policies.rows.map(toPricePolicy));
  if (result.ok) return ok(result.value);
  const refused = previewProblem(result.error);
  return err({ code: refused.code, detail: refused.detail });
}

export function withReadOnlyOrgTx<T>(pool: pg.Pool, scope: OrgScope, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withOrgTx(pool, scope, async (tx) => {
    await tx.query('SET TRANSACTION READ ONLY');
    return fn(tx);
  });
}

/**
 * `pricing.preview` (RF-007, RF-008): an online read. It runs in a READ ONLY transaction, so it cannot write even by mistake, and it needs `finance.read` in any scope.
 * A model of another organization is invisible under row-level security and answers NOT_FOUND (RF-050).
 */
export function registerFinanceReadRoutes(app: OpenAPIHono<AppEnv>, deps: PipelineDeps, _logger: Logger): void {
  // --- rates (S2-T16): the policy list of RF-S01 ---
  registerPolicyReadRoute(app, deps);
  app.openapi(previewRoute, async (c) => {
    const actor = c.get('actor');
    const instance = new URL(c.req.url).pathname;
    const requestId = c.get('requestId');
    const problem = (code: ErrorCode, detail?: string) => problemFor(code, { instance, requestId, ...(detail === undefined ? {} : { detail }) });

    if (!deps.can(actor.role, 'finance.read', { satisfied: ['rental_level_amounts'] })) return c.json(problem('FORBIDDEN'), 403, problemHeaders);

    const input = c.req.valid('json');
    const modelIds = [...new Set(input.lines.map((line) => line.model_id))];
    const outcome = await withReadOnlyOrgTx(deps.pool, { orgId: actor.orgId, userId: actor.userId }, async (tx) => {
      const models = await tx.query<{ id: string }>('SELECT id FROM catalog.model WHERE org_id = $1 AND id = ANY($2::uuid[])', [actor.orgId, modelIds]);
      if (models.rows.length !== modelIds.length) return { notFound: true as const };
      const policies = await tx.query<PolicyRow>(`SELECT ${policyColumns} FROM finance.price_policy WHERE org_id = $1 AND model_id = ANY($2::uuid[]) AND rate_basis = $3`, [
        actor.orgId,
        modelIds,
        input.rate_basis satisfies RateBasis,
      ]);
      return {
        notFound: false as const,
        result: buildRentalPreview({ startOn: input.start_on, endOn: input.end_on, rateBasis: input.rate_basis, lines: input.lines.map((line) => ({ modelId: line.model_id })) }, policies.rows.map(toPricePolicy)),
      };
    });

    if (outcome.notFound) return c.json(problem('NOT_FOUND'), 404, problemHeaders);
    if (!outcome.result.ok) {
      const refused = previewProblem(outcome.result.error);
      return c.json(problem(refused.code, refused.detail), 422, problemHeaders);
    }
    return c.json(outcome.result.value, 200, { 'cache-control': 'no-store' });
  });
}
