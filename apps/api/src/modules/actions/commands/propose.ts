import { actionProposeSchema } from '@gearlivo/contracts';
import { autoApprovalReason, isActionTypeEnabled, ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { appendActionEvent, checkAssignment, checkEligibility, fail, isUniqueViolation, publishStateChanged } from '../shared.ts';

const groupByType = { DELIVER: 'outbound', COLLECT: 'inbound', RETURN: 'inbound' } as const;

// B3: the four slice 2 types need no approval, so the action is created approved (approver system), then assigned in the same transaction when an assignee was given (SA-023).
export const actionPropose = defineCommand({
  type: 'action.propose',
  permission: 'action.propose',
  schemaVersion: 1,
  schema: actionProposeSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    if (!isActionTypeEnabled(input.type)) return fail('ACTION_TYPE_DISABLED', `${input.type} is not available in this release`);
    const type = input.type;

    const eligible = await checkEligibility(tx, actor.orgId, type, {
      rentalId: input.rental_id ?? null,
      assetId: input.asset_id ?? null,
      lineIds: input.rental_line_ids ?? [],
    });
    if (!eligible.ok) return eligible;

    if (type === 'INSPECT' && input.rental_line_ids !== undefined) {
      const own = await tx.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM rental.rental_line WHERE org_id = $1 AND rental_id = $2 AND asset_id = $3 AND id = ANY($4::uuid[])`,
        [actor.orgId, input.rental_id, input.asset_id, input.rental_line_ids],
      );
      if ((own.rows[0]?.n ?? 0) !== input.rental_line_ids.length) return fail('VALIDATION_FAILED', 'Invalid fields: rental_line_ids (not lines of this asset)');
    }

    if (input.assignee_id !== undefined && input.due_at !== undefined) {
      const bad = await checkAssignment(context, type, input.assignee_id, input.due_at);
      if (bad) return bad;
    }

    // SA-019: a friendly answer naming the open action. The partial unique indexes (migration 0601) are the real guard and catch a race.
    const duplicate =
      type === 'INSPECT'
        ? await tx.query<{ id: string }>(
            `SELECT id FROM actions.smart_action WHERE org_id = $1 AND asset_id = $2 AND type = 'INSPECT' AND state NOT IN ('completed', 'cancelled') LIMIT 1`,
            [actor.orgId, input.asset_id],
          )
        : await tx.query<{ id: string }>(
            `SELECT action_id AS id FROM actions.smart_action_line WHERE org_id = $1 AND rental_line_id = ANY($2::uuid[]) AND conflict_group = $3 AND is_open AND removed_at IS NULL LIMIT 1`,
            [actor.orgId, input.rental_line_ids, groupByType[type]],
          );
    if (duplicate.rows[0]) return fail('DUPLICATE_OPEN_ACTION', duplicate.rows[0].id);

    const approvalReason = autoApprovalReason(type, eligible.value.rentalStatus);
    const policy = await tx.query<{ version: number }>('SELECT max(version) AS version FROM identity.approval_policy WHERE org_id = $1', [actor.orgId]);
    const policyVersion = policy.rows[0]?.version ?? null;

    try {
      const created = await tx.query<{ id: string }>(
        `INSERT INTO actions.smart_action (org_id, type, state, origin, rental_id, asset_id, reason_code, approval_reason, policy_version, proposed_by)
         VALUES ($1, $2, 'approved', 'operator', $3, $4, $5, $6, $7, $8) RETURNING id`,
        [actor.orgId, type, input.rental_id ?? null, input.asset_id ?? null, input.reason_code ?? null, approvalReason, policyVersion, actor.userId],
      );
      const actionId = created.rows[0]?.id ?? '';
      for (const lineId of input.rental_line_ids ?? []) {
        await tx.query(`INSERT INTO actions.smart_action_line (org_id, action_id, rental_id, rental_line_id) VALUES ($1, $2, $3, $4)`, [actor.orgId, actionId, input.rental_id, lineId]);
      }
      await appendActionEvent(context, { actionId, kind: 'auto_approved', fromState: null, toState: 'approved', actorType: 'system', effect: { approval_reason: approvalReason, policy_version: policyVersion } });
      await publishStateChanged(context, { id: actionId, type, assigneeId: null }, null, 'approved');

      let state = 'approved';
      let version = 1;
      if (input.assignee_id !== undefined && input.due_at !== undefined) {
        const assigned = await tx.query<{ row_version: number }>(
          `UPDATE actions.smart_action SET state = 'assigned', assignee_id = $3, due_at = $4 WHERE org_id = $1 AND id = $2 RETURNING row_version`,
          [actor.orgId, actionId, input.assignee_id, input.due_at],
        );
        version = assigned.rows[0]?.row_version ?? 2;
        state = 'assigned';
        await appendActionEvent(context, { actionId, kind: 'assigned', fromState: 'approved', toState: 'assigned', effect: { assignee_id: input.assignee_id, due_at: input.due_at } });
        await publishStateChanged(context, { id: actionId, type, assigneeId: input.assignee_id }, 'approved', 'assigned');
      }
      return ok({ action_id: actionId, state, row_version: version });
    } catch (error) {
      if (isUniqueViolation(error)) return fail('DUPLICATE_OPEN_ACTION');
      throw error;
    }
  },
});
