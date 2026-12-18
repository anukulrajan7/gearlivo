import { inspectionRecordSchema } from '@gearlivo/contracts';
import { ok, transitionAsset } from '@gearlivo/domain';
import type { AssetState } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { appendActionEvent, checkClientTime, completeInspect, lockActionInScope } from '../../actions/index.ts';
import { fail } from '../../handover/shared.ts';

interface InspectionRow {
  id: string;
  asset_id: string;
  grade: string;
  outcome: string;
  actor_id: string;
}

function summary(row: InspectionRow, actionId: string, assetState: string, findings: number, replayed: boolean): Record<string, unknown> {
  return {
    inspection_id: row.id,
    action_id: actionId,
    asset_id: row.asset_id,
    grade: row.grade,
    outcome: row.outcome,
    asset_state: assetState,
    findings_recorded: findings,
    action_state: 'completed',
    already_recorded: replayed,
  };
}

// GP-026, GP-028, GP-054, CAT-018, B21: one recorded inspection of the INSPECT action's unit: the closed checklist answers, the grade, the typed findings and the outcome. Outcome
// ready moves the unit inspection -> available; needs_repair moves it inspection -> repair (the transition function decides, so a unit that is out, lost or retired is refused with
// INVALID_TRANSITION and nothing is written). The same command also completes the INSPECT (inspection_passed or inspection_failed). A technician acts only on an action assigned to them.
export const inspectionRecord = defineCommand({
  type: 'inspection.record',
  permission: 'inspection.record',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: inspectionRecordSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const orgId = actor.orgId;
    const found = await lockActionInScope(context, 'inspection.record', input.action_id);
    if (!found.ok) return found;
    const action = found.value;
    if (action.type !== 'INSPECT' || action.asset_id === null) return fail('VALIDATION_FAILED', 'Invalid fields: action_id (not an INSPECT)');
    const badTime = checkClientTime(context, 'occurred_at', input.occurred_at);
    if (badTime) return badTime;

    const earlier = await tx.query<InspectionRow>('SELECT id, asset_id, grade, outcome, actor_id FROM rental.inspection WHERE org_id = $1 AND action_id = $2', [orgId, action.id]);
    const prior = earlier.rows[0];
    if (prior) {
      if (prior.actor_id !== actor.userId || prior.grade !== input.grade || prior.outcome !== input.outcome) return fail('INVALID_TRANSITION', 'This action already has an inspection with different facts');
      const state = await tx.query<{ state: string }>('SELECT state FROM catalog.asset_unit WHERE org_id = $1 AND id = $2', [orgId, prior.asset_id]);
      const count = await tx.query<{ n: number }>('SELECT count(*)::int AS n FROM rental.inspection_finding WHERE org_id = $1 AND inspection_id = $2', [orgId, prior.id]);
      return ok(summary(prior, action.id, state.rows[0]?.state ?? '', count.rows[0]?.n ?? 0, true));
    }
    if (action.state !== 'executing') return fail('INVALID_TRANSITION', `A ${action.state} action takes no inspection`);

    const unit = await tx.query<{ state: AssetState; condition_grade: string }>('SELECT state, condition_grade FROM catalog.asset_unit WHERE org_id = $1 AND id = $2 FOR UPDATE', [
      orgId,
      action.asset_id,
    ]);
    const before = unit.rows[0];
    if (!before) return fail('NOT_FOUND', 'asset');
    const target: AssetState = input.outcome === 'ready' ? 'available' : 'repair';
    if (before.state !== target) {
      const move = transitionAsset(before.state, target);
      if (!move.ok) return fail('INVALID_TRANSITION', `${before.state} to ${target}`);
    }

    const now = context.clock.now();
    const inspection = await tx.query<InspectionRow>(
      `INSERT INTO rental.inspection (org_id, action_id, asset_id, grade, outcome, actor_id, command_id, client_created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, asset_id, grade, outcome, actor_id`,
      [orgId, action.id, action.asset_id, input.grade, input.outcome, actor.userId, context.commandId, input.occurred_at ?? null],
    );
    const row = inspection.rows[0];
    if (!row) return fail('INTERNAL');
    for (const check of input.checks) {
      await tx.query('INSERT INTO rental.inspection_check (org_id, inspection_id, check_key, result) VALUES ($1, $2, $3, $4)', [orgId, row.id, check.key, check.result]);
    }
    for (const finding of input.findings) {
      await tx.query('INSERT INTO rental.inspection_finding (org_id, inspection_id, check_key, finding_type) VALUES ($1, $2, $3, $4)', [orgId, row.id, finding.check_key, finding.type]);
    }

    await tx.query(`UPDATE catalog.asset_unit SET state = $3, condition_grade = $4, grade_source = 'inspection', grade_verified_at = $5 WHERE org_id = $1 AND id = $2`, [
      orgId,
      action.asset_id,
      target,
      input.grade,
      now,
    ]);
    await tx.query(
      `INSERT INTO catalog.asset_event (org_id, subject_type, subject_id, kind, actor_id, command_id, occurred_at, before, after) VALUES ($1, 'asset', $2, 'inspection_recorded', $3, $4, $5, $6::jsonb, $7::jsonb)`,
      [
        orgId,
        action.asset_id,
        actor.userId,
        context.commandId,
        now,
        JSON.stringify({ state: before.state, condition_grade: before.condition_grade }),
        JSON.stringify({ state: target, condition_grade: input.grade, outcome: input.outcome, inspection_id: row.id }),
      ],
    );

    const effect = { kind: 'inspection', inspection_id: row.id, asset_id: action.asset_id };
    await appendActionEvent(context, {
      actionId: action.id,
      kind: 'effect_recorded',
      fromState: 'executing',
      toState: 'executing',
      effect,
      ...(input.occurred_at === undefined ? {} : { clientOccurredAt: input.occurred_at }),
    });
    const completed = await completeInspect({ tx, commandId: context.commandId, clock: context.clock, actor: { orgId, userId: actor.userId }, outbox: context.outbox, actorType: 'user' }, action, input.outcome === 'ready', effect);
    if (!completed.ok) return completed;
    return ok(summary(row, action.id, target, input.findings.length, false));
  },
});
