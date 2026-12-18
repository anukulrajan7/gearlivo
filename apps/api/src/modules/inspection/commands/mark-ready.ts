import { inspectionMarkReadySchema } from '@gearlivo/contracts';
import type { markReadyBlockerCodes } from '@gearlivo/contracts';
import { ok, transitionAsset } from '@gearlivo/domain';
import type { AssetState } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import type { BaseContext } from '../../../pipeline/define-command.ts';
import { fail } from '../../handover/shared.ts';

interface Blocker {
  code: (typeof markReadyBlockerCodes)[number];
  count: number;
}

// GP-027, GP-054, GP-059: what stops a unit in inspection from becoming available. The inspection that counts is the latest one recorded after the unit's latest return. A discrepancy is
// open while no rental.discrepancy_resolution row points at it, and only those of the line that was returned count (an older line's open discrepancy does not hold the unit forever).
async function blockersOf(context: BaseContext, assetId: string): Promise<{ blockers: Blocker[]; inspectionId: string | undefined }> {
  const { tx, actor } = context;
  const orgId = actor.orgId;
  const blockers: Blocker[] = [];
  const latest = await tx.query<{ id: string; outcome: string }>(
    `SELECT i.id, i.outcome FROM rental.inspection i
      WHERE i.org_id = $1 AND i.asset_id = $2
        AND i.recorded_at > coalesce((SELECT max(r.committed_at) FROM rental.return_scan r WHERE r.org_id = i.org_id AND r.asset_id = i.asset_id), '-infinity'::timestamptz)
      ORDER BY i.seq DESC LIMIT 1`,
    [orgId, assetId],
  );
  const inspection = latest.rows[0];
  if (inspection?.outcome !== 'ready') blockers.push({ code: 'not_passed', count: 1 });
  if (inspection) {
    const findings = await tx.query<{ n: number }>('SELECT count(*)::int AS n FROM rental.inspection_finding WHERE org_id = $1 AND inspection_id = $2', [orgId, inspection.id]);
    const n = findings.rows[0]?.n ?? 0;
    if (n > 0) blockers.push({ code: 'undecided_finding', count: n });
  }
  const discrepancies = await tx.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM rental.discrepancy d
      WHERE d.org_id = $1
        AND d.rental_line_id = (SELECT r.rental_line_id FROM rental.return_scan r WHERE r.org_id = $1 AND r.asset_id = $2 ORDER BY r.seq DESC LIMIT 1)
        AND NOT EXISTS (SELECT 1 FROM rental.discrepancy_resolution x WHERE x.org_id = d.org_id AND x.discrepancy_id = d.id)`,
    [orgId, assetId],
  );
  if ((discrepancies.rows[0]?.n ?? 0) > 0) blockers.push({ code: 'open_discrepancy', count: discrepancies.rows[0]?.n ?? 0 });
  const service = await tx.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM actions.smart_action WHERE org_id = $1 AND asset_id = $2 AND type IN ('REPAIR', 'REPLACE') AND state NOT IN ('completed', 'cancelled')`,
    [orgId, assetId],
  );
  if ((service.rows[0]?.n ?? 0) > 0) blockers.push({ code: 'open_service_action', count: service.rows[0]?.n ?? 0 });
  return { blockers, inspectionId: inspection?.id };
}

// GP-027, GP-054, GP-059, CAT-018: the only command that moves a unit inspection -> available. It writes nothing unless every blocker is clear; a refusal lists them in
// extensions.blockers (INVALID_TRANSITION). A technician acts only on a unit whose latest INSPECT is assigned to them.
export const inspectionMarkReady = defineCommand({
  type: 'inspection.markReady',
  permission: 'inspection.markReady',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: inspectionMarkReadySchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const orgId = actor.orgId;
    const exists = await tx.query('SELECT 1 FROM catalog.asset_unit WHERE org_id = $1 AND id = $2', [orgId, input.asset_id]);
    if (exists.rows.length === 0) return fail('NOT_FOUND', 'asset');
    const inspect = await tx.query<{ assignee_id: string | null }>(
      `SELECT assignee_id FROM actions.smart_action WHERE org_id = $1 AND asset_id = $2 AND type = 'INSPECT' AND state <> 'cancelled' ORDER BY created_at DESC, id DESC LIMIT 1`,
      [orgId, input.asset_id],
    );
    if (!context.requireScope('inspection.markReady', { assigneeId: inspect.rows[0]?.assignee_id ?? null })) return fail('FORBIDDEN');

    const unit = await tx.query<{ state: AssetState }>('SELECT state FROM catalog.asset_unit WHERE org_id = $1 AND id = $2 FOR UPDATE', [orgId, input.asset_id]);
    const before = unit.rows[0];
    if (!before) return fail('NOT_FOUND', 'asset');
    if (before.state !== 'inspection') return fail('INVALID_TRANSITION', `A unit in ${before.state} is not waiting to be marked ready`);

    const { blockers, inspectionId } = await blockersOf(context, input.asset_id);
    if (blockers.length > 0) return fail('INVALID_TRANSITION', `Cannot mark ready: ${blockers.map((blocker) => blocker.code).join(', ')}`, { blockers });
    const move = transitionAsset(before.state, 'available');
    if (!move.ok) return fail('INVALID_TRANSITION', `${before.state} to available`);

    await tx.query(`UPDATE catalog.asset_unit SET state = 'available' WHERE org_id = $1 AND id = $2`, [orgId, input.asset_id]);
    await tx.query(
      `INSERT INTO catalog.asset_event (org_id, subject_type, subject_id, kind, actor_id, command_id, occurred_at, before, after) VALUES ($1, 'asset', $2, 'marked_ready', $3, $4, $5, $6::jsonb, $7::jsonb)`,
      [orgId, input.asset_id, actor.userId, context.commandId, context.clock.now(), JSON.stringify({ state: before.state }), JSON.stringify({ state: 'available', inspection_id: inspectionId })],
    );
    return ok({ asset_id: input.asset_id, asset_state: 'available', inspection_id: inspectionId });
  },
});
