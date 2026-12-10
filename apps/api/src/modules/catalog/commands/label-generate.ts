import { labelGenerateSchema } from '@gearlivo/contracts';
import { buildLabelModel, ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { appendEvent, defaultLabelDomain, fail, publish } from '../shared.ts';
import type { CatalogDeps } from '../shared.ts';

const linkLifetimeSeconds = 15 * 60;

interface LabelUnitRow {
  id: string;
  business_id: string;
  public_code: string;
  asset_tag: string | null;
  model_name: string;
}

export function createLabelGenerate(deps: CatalogDeps) {
  const domain = deps.labelDomain ?? defaultLabelDomain;
  return defineCommand({
    type: 'label.generate',
    permission: 'label.print',
    schemaVersion: 1,
    schema: labelGenerateSchema,
    rules: async (context) => {
      const { input, tx, actor } = context;
      if (input.layout === 'single_50x25' && input.start_position !== undefined) return fail('VALIDATION_FAILED', 'Invalid fields: start_position');
      const ids = [...new Set(input.asset_ids)];
      const { rows } = await tx.query<LabelUnitRow>(
        `SELECT u.id, u.business_id, u.public_code, u.asset_tag, m.make || ' ' || m.name AS model_name
           FROM catalog.asset_unit u JOIN catalog.model m ON m.org_id = u.org_id AND m.id = u.model_id
          WHERE u.org_id = $1 AND u.id = ANY($2::uuid[])`,
        [actor.orgId, ids],
      );
      if (rows.length !== ids.length) return fail('NOT_FOUND');

      const byId = new Map(rows.map((row) => [row.id, row]));
      const labels = ids.flatMap((id) => {
        const unit = byId.get(id);
        if (!unit) return [];
        // The organization name is added by the PDF renderer; no organization table exists yet.
        const model = buildLabelModel(
          { businessId: unit.business_id, ...(unit.asset_tag === null ? {} : { assetTag: unit.asset_tag }), publicCode: unit.public_code, orgName: '', modelName: unit.model_name },
          domain,
        );
        return [{ asset_id: unit.id, business_id: unit.business_id, headline: model.headline, model_name: model.modelName, qr_text: model.qr.text }];
      });

      for (const label of labels) {
        await appendEvent(context, { subjectType: 'asset', subjectId: label.asset_id, kind: 'label_generated', after: { layout: input.layout } });
      }
      await publish(context, 'catalog.label.requested', context.commandId, {
        label_request_id: context.commandId,
        asset_ids: ids,
        layout: input.layout,
        start_position: input.start_position ?? null,
      });
      return ok({ label_request_id: context.commandId, layout: input.layout, start_position: input.start_position ?? null, expires_in_seconds: linkLifetimeSeconds, labels });
    },
  });
}
