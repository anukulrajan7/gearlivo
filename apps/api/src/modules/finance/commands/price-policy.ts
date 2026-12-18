import { pricePolicyCreateSchema, pricePolicySupersedeSchema } from '@gearlivo/contracts';
import { addDays, daysBetween, isIsoDate, ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import type { BaseContext } from '../../../pipeline/define-command.ts';
import { describePolicy, fail, orgToday, policyColumns, publish } from '../shared.ts';
import type { PolicyRow } from '../shared.ts';

// Concurrent commands on one (model, basis) queue here, so the pre-check below is the answer and the exclusion constraint is only the backstop (RF-003).
async function lockWindow(context: BaseContext, modelId: string, basis: string): Promise<void> {
  await context.tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`price_policy:${context.actor.orgId}:${modelId}:${basis}`]);
}

export const pricePolicyCreate = defineCommand({
  type: 'pricePolicy.create',
  permission: 'pricePolicy.manage',
  schemaVersion: 1,
  schema: pricePolicyCreateSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    if (!isIsoDate(input.effective_from)) return fail('VALIDATION_FAILED', 'effective_from is not a calendar date');

    const model = await tx.query('SELECT 1 FROM catalog.model WHERE org_id = $1 AND id = $2', [actor.orgId, input.model_id]);
    if (model.rowCount === 0) return fail('NOT_FOUND');

    await lockWindow(context, input.model_id, input.rate_basis);
    const existing = await tx.query<PolicyRow>(
      `SELECT ${policyColumns} FROM finance.price_policy WHERE org_id = $1 AND model_id = $2 AND rate_basis = $3 ORDER BY effective_from LIMIT 1`,
      [actor.orgId, input.model_id, input.rate_basis],
    );
    const clash = existing.rows[0];
    if (clash) return fail('POLICY_WINDOW_OVERLAP', `Price ${describePolicy(clash)} already exists for this model and basis. Use pricePolicy.supersede to change the rate.`);

    const { rows } = await tx.query<{ id: string }>(
      `INSERT INTO finance.price_policy (org_id, model_id, rate_basis, rate_paise, expected_deposit_paise, late_fee_bp, effective_from, created_by, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id`,
      [actor.orgId, input.model_id, input.rate_basis, input.rate_paise, input.expected_deposit_paise ?? null, input.late_fee_bp ?? 10_000, input.effective_from, actor.userId, context.clock.now()],
    );
    const created = rows[0];
    if (!created) return fail('INTERNAL');
    await publish(context, 'finance.price_policy.created', created.id, { policy_id: created.id, model_id: input.model_id, rate_basis: input.rate_basis });
    return ok({ policy_id: created.id, version: 1 });
  },
});

export const pricePolicySupersede = defineCommand({
  type: 'pricePolicy.supersede',
  permission: 'pricePolicy.manage',
  schemaVersion: 1,
  schema: pricePolicySupersedeSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    if (!isIsoDate(input.effective_from)) return fail('VALIDATION_FAILED', 'effective_from is not a calendar date');

    const probe = await tx.query<{ model_id: string; rate_basis: string }>('SELECT model_id, rate_basis FROM finance.price_policy WHERE org_id = $1 AND id = $2', [actor.orgId, input.policy_id]);
    const target = probe.rows[0];
    if (!target) return fail('NOT_FOUND');

    await lockWindow(context, target.model_id, target.rate_basis);
    const { rows } = await tx.query<PolicyRow>(`SELECT ${policyColumns} FROM finance.price_policy WHERE org_id = $1 AND id = $2 FOR UPDATE`, [actor.orgId, input.policy_id]);
    const current = rows[0];
    if (!current) return fail('NOT_FOUND');
    if (current.effective_to !== null) return fail('STALE_STATE', `Price ${describePolicy(current)} has already been superseded or closed.`);

    const today = await orgToday(tx, actor.orgId, context.clock.now());
    if (daysBetween(today, input.effective_from) < 0) return fail('POLICY_DATE_INVALID', `A new price cannot start before today (${today}).`);
    if (daysBetween(current.effective_from, input.effective_from) <= 0) return fail('POLICY_DATE_INVALID', `A new price must start after the current price starts (${current.effective_from}).`);

    await tx.query(`UPDATE finance.price_policy SET effective_to = $3 WHERE org_id = $1 AND id = $2`, [actor.orgId, current.id, addDays(input.effective_from, -1)]);
    const created = await tx.query<{ id: string }>(
      `INSERT INTO finance.price_policy (org_id, model_id, rate_basis, rate_paise, expected_deposit_paise, late_fee_bp, effective_from, version, created_by, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id`,
      [
        actor.orgId,
        current.model_id,
        current.rate_basis,
        input.rate_paise,
        input.expected_deposit_paise === undefined ? current.expected_deposit_paise : input.expected_deposit_paise,
        input.late_fee_bp ?? current.late_fee_bp,
        input.effective_from,
        current.version + 1,
        actor.userId,
        context.clock.now(),
      ],
    );
    const next = created.rows[0];
    if (!next) return fail('INTERNAL');
    await publish(context, 'finance.price_policy.superseded', next.id, { policy_id: next.id, superseded_policy_id: current.id });
    return ok({ policy_id: next.id, superseded_policy_id: current.id, version: current.version + 1 });
  },
});
