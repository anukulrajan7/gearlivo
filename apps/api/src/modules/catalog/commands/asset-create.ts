import { assetCreateSchema } from '@gearlivo/contracts';
import { formatBusinessId, generatePublicCode, normalizeAssetTag, normalizeSerial, ok, validateAssetFinancials } from '@gearlivo/domain';
import type { AssetFinancials, Category } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { appendEvent, describeFields, fail, publish, todayIn } from '../shared.ts';
import type { CatalogDeps } from '../shared.ts';

const maxPublicCodeAttempts = 5;

interface ModelForUnit {
  category: Category;
  specs: Record<string, unknown>;
  extra_specs: { label: string; value: string }[];
  archived_at: Date | null;
}

export function createAssetCreate(deps: CatalogDeps) {
  return defineCommand({
    type: 'asset.create',
    permission: 'asset.create',
    schemaVersion: 1,
    schema: assetCreateSchema,
    rules: async (context) => {
      const { input, tx, actor } = context;

      const serial = normalizeSerial(input.serial);
      if (!serial.ok) return fail('VALIDATION_FAILED', 'Invalid fields: serial');
      const tag = input.asset_tag === undefined ? undefined : normalizeAssetTag(input.asset_tag);
      if (tag && !tag.ok) return fail('VALIDATION_FAILED', 'Invalid fields: asset_tag');

      const financials: AssetFinancials = {
        ...(input.purchase_date === undefined ? {} : { purchaseDate: input.purchase_date }),
        ...(input.warranty_end === undefined ? {} : { warrantyEnd: input.warranty_end }),
        ...(input.purchase_cost_paise === undefined ? {} : { purchaseCostPaise: input.purchase_cost_paise }),
      };
      const money = validateAssetFinancials(financials, todayIn(context.clock.now()));
      if (!money.ok) return fail('VALIDATION_FAILED', describeFields(money.error));

      const modelResult = await tx.query<ModelForUnit>(
        'SELECT category, specs, extra_specs, archived_at FROM catalog.model WHERE org_id = $1 AND id = $2 FOR SHARE',
        [actor.orgId, input.model_id],
      );
      const model = modelResult.rows[0];
      if (!model) return fail('NOT_FOUND');
      if (model.archived_at !== null) return fail('VALIDATION_FAILED', 'Invalid fields: model_id (archived)');

      // The counter row lock comes first so concurrent creates in one org run one after the other (CAT-008).
      const counter = await tx.query<{ last_value: string }>(
        `INSERT INTO catalog.asset_counter (org_id, last_value) VALUES ($1, 1)
         ON CONFLICT (org_id) DO UPDATE SET last_value = catalog.asset_counter.last_value + 1
         RETURNING last_value`,
        [actor.orgId],
      );
      const businessId = formatBusinessId(Number(counter.rows[0]?.last_value));
      if (!businessId.ok) throw new Error('business id counter is not a positive integer');

      const serialClash = await tx.query<{ business_id: string }>(
        `SELECT business_id FROM catalog.asset_unit WHERE org_id = $1 AND serial_key = $2 AND state <> 'retired'`,
        [actor.orgId, serial.value.key],
      );
      if (serialClash.rows[0]) return fail('SERIAL_DUPLICATE', `Serial already used by ${serialClash.rows[0].business_id}`);

      if (tag?.ok) {
        const tagClash = await tx.query<{ business_id: string }>(
          `SELECT business_id FROM catalog.asset_unit WHERE org_id = $1 AND asset_tag_key = $2 AND state <> 'retired'`,
          [actor.orgId, tag.value.key],
        );
        if (tagClash.rows[0]) return fail('VALIDATION_FAILED', `cat.field.tagDuplicate: ${tagClash.rows[0].business_id}`);
      }

      const now = context.clock.now();
      let created: { id: string } | undefined;
      for (let attempt = 0; attempt < maxPublicCodeAttempts && !created; attempt += 1) {
        const code = generatePublicCode(deps.random);
        if (!code.ok) throw new Error('random source returned too few bytes');
        const inserted = await tx.query<{ id: string }>(
          `INSERT INTO catalog.asset_unit
             (org_id, model_id, business_id, public_code, serial, serial_key, asset_tag, asset_tag_key, state, condition_grade, grade_verified_at, grade_source,
              purchase_date, warranty_end, specs, extra_specs, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'catalog', $12, $13, $14::jsonb, $15::jsonb, $11, $11)
           ON CONFLICT (public_code) DO NOTHING
           RETURNING id`,
          [
            actor.orgId,
            input.model_id,
            businessId.value,
            code.value,
            serial.value.entered,
            serial.value.key,
            tag?.ok ? tag.value.entered : null,
            tag?.ok ? tag.value.key : null,
            input.initial_state,
            input.condition_grade,
            now,
            input.purchase_date ?? null,
            input.warranty_end ?? null,
            JSON.stringify(model.specs),
            JSON.stringify(model.extra_specs),
          ],
        );
        created = inserted.rows[0];
        if (created) {
          if (input.purchase_cost_paise !== undefined) {
            await tx.query('INSERT INTO catalog.asset_financial (org_id, asset_id, purchase_cost_paise, updated_at) VALUES ($1, $2, $3, $4)', [
              actor.orgId,
              created.id,
              input.purchase_cost_paise,
              now,
            ]);
          }
          await tx.query(
            `INSERT INTO catalog.movement (org_id, asset_id, from_custody_type, to_custody_type, method, actor_id, command_id, occurred_at)
             VALUES ($1, $2, NULL, 'stock_location', 'system', $3, $4, $5)`,
            [actor.orgId, created.id, actor.userId, context.commandId, now],
          );
          await appendEvent(context, {
            subjectType: 'asset',
            subjectId: created.id,
            kind: 'asset_created',
            after: {
              business_id: businessId.value,
              model_id: input.model_id,
              state: input.initial_state,
              condition_grade: input.condition_grade,
              asset_tag: tag?.ok ? tag.value.entered : null,
            },
          });
          await publish(context, 'catalog.asset.created', created.id, { asset_id: created.id, business_id: businessId.value });
          return ok({ asset_id: created.id, business_id: businessId.value, public_code: code.value, row_version: 1 });
        }
      }
      throw new Error('could not find a free public_code');
    },
  });
}
