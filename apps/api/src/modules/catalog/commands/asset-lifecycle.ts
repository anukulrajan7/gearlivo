import { assetMarkFoundSchema, assetMarkLostSchema, assetRetireSchema } from '@gearlivo/contracts';
import { foundTarget, ok, transitionAsset } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { appendEvent, fail, liveReservations, lockUnit, publish } from '../shared.ts';

const minLostNote = 10;
const maxLostNote = 500;

export const assetRetire = defineCommand({
  type: 'asset.retire',
  permission: 'asset.retire',
  schemaVersion: 1,
  schema: assetRetireSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const unit = await lockUnit(context, input.asset_id);
    if (!unit) return fail('NOT_FOUND');
    if (unit.row_version !== input.row_version) return fail('STALE_STATE');

    const move = transitionAsset(unit.state, 'retired');
    if (!move.ok) return fail('INVALID_TRANSITION', `${unit.state} to retired`);
    if (unit.state === 'lost' && input.reason !== 'written_off') return fail('INVALID_TRANSITION', 'A lost unit retires only with reason written_off');

    const reservations = await liveReservations(context, unit.id);
    if (reservations.length > 0) {
      return fail('ASSET_HAS_RESERVATIONS', `${unit.business_id} has ${String(reservations.length)} reservation(s). Release them first.`, { asset_id: unit.id, count: reservations.length, reservations });
    }

    const updated = await tx.query<{ row_version: number }>(
      `UPDATE catalog.asset_unit SET state = 'retired', retire_reason = $3, state_before_lost = NULL WHERE org_id = $1 AND id = $2 RETURNING row_version`,
      [actor.orgId, unit.id, input.reason],
    );
    await appendEvent(context, {
      subjectType: 'asset',
      subjectId: unit.id,
      kind: 'asset_retired',
      before: { state: unit.state },
      after: { state: 'retired', reason: input.reason },
    });
    await publish(context, 'catalog.asset.retired', unit.id, { asset_id: unit.id, reason: input.reason });
    return ok({ asset_id: unit.id, state: 'retired', row_version: updated.rows[0]?.row_version ?? unit.row_version + 1 });
  },
});

export const assetMarkLost = defineCommand({
  type: 'asset.markLost',
  permission: 'asset.markLost',
  schemaVersion: 1,
  schema: assetMarkLostSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const unit = await lockUnit(context, input.asset_id);
    if (!unit) return fail('NOT_FOUND');
    if (unit.row_version !== input.row_version) return fail('STALE_STATE');

    const move = transitionAsset(unit.state, 'lost');
    if (!move.ok) return fail('INVALID_TRANSITION', `${unit.state} to lost`);

    // The latest movement is the unit's custody until the projection exists (GP-019).
    const custody = await tx.query<{ to_custody_type: string }>('SELECT to_custody_type FROM catalog.movement WHERE org_id = $1 AND asset_id = $2 ORDER BY seq DESC LIMIT 1', [
      actor.orgId,
      unit.id,
    ]);
    const atStock = custody.rows[0]?.to_custody_type === 'stock_location';
    const note = input.note?.trim();
    const noteLength = note === undefined ? 0 : Array.from(note).length;
    if ((!atStock || note !== undefined) && (noteLength < minLostNote || noteLength > maxLostNote)) {
      return fail('VALIDATION_FAILED', 'Invalid fields: note (10 to 500 characters)');
    }

    const updated = await tx.query<{ row_version: number }>(
      `UPDATE catalog.asset_unit SET state = 'lost', state_before_lost = $3, lost_note = $4 WHERE org_id = $1 AND id = $2 RETURNING row_version`,
      [actor.orgId, unit.id, unit.state, note ?? null],
    );
    await appendEvent(context, {
      subjectType: 'asset',
      subjectId: unit.id,
      kind: 'asset_lost',
      before: { state: unit.state },
      after: { state: 'lost', state_before_lost: unit.state, note: note ?? null },
    });
    await publish(context, 'catalog.asset_lost', unit.id, { asset_id: unit.id, business_id: unit.business_id, state_before_lost: unit.state });
    return ok({ asset_id: unit.id, state: 'lost', row_version: updated.rows[0]?.row_version ?? unit.row_version + 1 });
  },
});

export const assetMarkFound = defineCommand({
  type: 'asset.markFound',
  permission: 'asset.markFound',
  schemaVersion: 1,
  schema: assetMarkFoundSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const unit = await lockUnit(context, input.asset_id);
    if (!unit) return fail('NOT_FOUND');
    if (unit.row_version !== input.row_version) return fail('STALE_STATE');
    if (unit.state !== 'lost' || unit.state_before_lost === null) return fail('INVALID_TRANSITION', `${unit.state} is not lost`);

    const target = foundTarget(unit.state_before_lost);
    const move = transitionAsset('lost', target);
    if (!move.ok) return fail('INVALID_TRANSITION', `lost to ${target}`);

    const updated = await tx.query<{ row_version: number }>(
      `UPDATE catalog.asset_unit SET state = $3, state_before_lost = NULL, lost_note = NULL WHERE org_id = $1 AND id = $2 RETURNING row_version`,
      [actor.orgId, unit.id, target],
    );
    await appendEvent(context, { subjectType: 'asset', subjectId: unit.id, kind: 'asset_found', before: { state: 'lost' }, after: { state: target } });
    await publish(context, 'catalog.asset.found', unit.id, { asset_id: unit.id, state: target });
    return ok({ asset_id: unit.id, state: target, row_version: updated.rows[0]?.row_version ?? unit.row_version + 1 });
  },
});
