import { assetUpdateSchema } from '@gearlivo/contracts';
import { normalizeAssetTag, ok, validateAssetFinancials, validateSpecs } from '@gearlivo/domain';
import type { AssetFinancials, Category } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { appendEvent, describeFields, fail, lockUnit, publish, todayIn } from '../shared.ts';

export const assetUpdate = defineCommand({
  type: 'asset.update',
  permission: 'asset.update',
  schemaVersion: 1,
  schema: assetUpdateSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const hasChange = Object.keys(input).some((key) => key !== 'asset_id' && key !== 'row_version');
    if (!hasChange) return fail('VALIDATION_FAILED', 'Nothing to change');

    const unit = await lockUnit(context, input.asset_id);
    if (!unit) return fail('NOT_FOUND');
    if (unit.row_version !== input.row_version) return fail('STALE_STATE');

    const money = await tx.query<{ purchase_cost_paise: string | null }>('SELECT purchase_cost_paise FROM catalog.asset_financial WHERE org_id = $1 AND asset_id = $2', [
      actor.orgId,
      unit.id,
    ]);
    const currentCost = money.rows[0]?.purchase_cost_paise;

    const purchaseDate = input.purchase_date ?? unit.purchase_date ?? undefined;
    const warrantyEnd = input.warranty_end ?? unit.warranty_end ?? undefined;
    const cost = input.purchase_cost_paise ?? (currentCost == null ? undefined : Number(currentCost));
    if (input.purchase_date !== undefined || input.warranty_end !== undefined || input.purchase_cost_paise !== undefined) {
      const financials: AssetFinancials = {
        ...(purchaseDate === undefined ? {} : { purchaseDate }),
        ...(warrantyEnd === undefined ? {} : { warrantyEnd }),
        ...(cost === undefined ? {} : { purchaseCostPaise: cost }),
      };
      const valid = validateAssetFinancials(financials, todayIn(context.clock.now()));
      if (!valid.ok) return fail('VALIDATION_FAILED', describeFields(valid.error));
    }

    const specs = input.specs ?? unit.specs;
    const extras = input.extra_specs ?? unit.extra_specs;
    if (input.specs !== undefined || input.extra_specs !== undefined) {
      const valid = validateSpecs(unit.category as Category, { values: specs, extras });
      if (!valid.ok) return fail('VALIDATION_FAILED', describeFields(valid.error));
    }

    let tagEntered: string | null = unit.asset_tag;
    let tagKey: string | null = null;
    if (input.asset_tag !== undefined) {
      if (input.asset_tag === null) {
        tagEntered = null;
      } else {
        const tag = normalizeAssetTag(input.asset_tag);
        if (!tag.ok) return fail('VALIDATION_FAILED', 'Invalid fields: asset_tag');
        const clash = await tx.query<{ business_id: string }>(
          `SELECT business_id FROM catalog.asset_unit WHERE org_id = $1 AND asset_tag_key = $2 AND state <> 'retired' AND id <> $3`,
          [actor.orgId, tag.value.key, unit.id],
        );
        if (clash.rows[0]) return fail('VALIDATION_FAILED', `cat.field.tagDuplicate: ${clash.rows[0].business_id}`);
        tagEntered = tag.value.entered;
        tagKey = tag.value.key;
      }
    }
    const keepTag = input.asset_tag === undefined && unit.asset_tag !== null;
    if (keepTag) tagKey = unit.asset_tag?.toUpperCase() ?? null;

    const now = context.clock.now();
    const gradeChanged = input.condition_grade !== undefined;
    const updated = await tx.query<{ row_version: number }>(
      `UPDATE catalog.asset_unit
          SET condition_grade = $3, grade_verified_at = COALESCE($4::timestamptz, grade_verified_at), grade_source = COALESCE($5::text, grade_source), purchase_date = $6, warranty_end = $7,
              specs = $8::jsonb, extra_specs = $9::jsonb, asset_tag = $10, asset_tag_key = $11
        WHERE org_id = $1 AND id = $2
        RETURNING row_version`,
      [
        actor.orgId,
        unit.id,
        input.condition_grade ?? unit.condition_grade,
        gradeChanged ? now : null,
        gradeChanged ? 'catalog' : null,
        purchaseDate ?? null,
        warrantyEnd ?? null,
        JSON.stringify(specs),
        JSON.stringify(extras),
        tagEntered,
        tagKey,
      ],
    );
    if (input.purchase_cost_paise !== undefined) {
      await tx.query(
        `INSERT INTO catalog.asset_financial (org_id, asset_id, purchase_cost_paise, updated_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT (org_id, asset_id) DO UPDATE SET purchase_cost_paise = excluded.purchase_cost_paise, updated_at = excluded.updated_at`,
        [actor.orgId, unit.id, input.purchase_cost_paise, now],
      );
    }

    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    const track = (key: string, was: unknown, next: unknown): void => {
      before[key] = was;
      after[key] = next;
    };
    if (input.condition_grade !== undefined) track('condition_grade', unit.condition_grade, input.condition_grade);
    if (input.purchase_date !== undefined) track('purchase_date', unit.purchase_date, input.purchase_date);
    if (input.warranty_end !== undefined) track('warranty_end', unit.warranty_end, input.warranty_end);
    if (input.specs !== undefined) track('specs', unit.specs, input.specs);
    if (input.extra_specs !== undefined) track('extra_specs', unit.extra_specs, input.extra_specs);
    if (input.asset_tag !== undefined) track('asset_tag', unit.asset_tag, tagEntered);
    if (input.purchase_cost_paise !== undefined) after['purchase_cost_changed'] = true;

    await appendEvent(context, { subjectType: 'asset', subjectId: unit.id, kind: 'asset_updated', before, after });
    await publish(context, 'catalog.asset.updated', unit.id, { asset_id: unit.id });
    return ok({ asset_id: unit.id, row_version: updated.rows[0]?.row_version ?? unit.row_version + 1 });
  },
});
