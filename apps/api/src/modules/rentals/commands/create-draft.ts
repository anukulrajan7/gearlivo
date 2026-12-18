import { rentalCreateDraftSchema } from '@gearlivo/contracts';
import { ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { computeRentalPreview } from '../../finance/index.ts';
import { checkRecipients, fail, ineligibleReason, publish } from '../shared.ts';

// GP-001..003: a draft holds nothing (GP-003): no reservation row exists until rental.reserve. The preview is stored only so reserve can show the delta (GP-056).
export const rentalCreateDraft = defineCommand({
  type: 'rental.createDraft',
  permission: 'rental.createDraft',
  schemaVersion: 1,
  schema: rentalCreateDraftSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;

    const customer = await tx.query<{ id: string }>('SELECT id FROM customers.customer WHERE org_id = $1 AND id = $2', [actor.orgId, input.customer_id]);
    if (!customer.rows[0]) return fail('NOT_FOUND', 'customer');

    const assetIds = input.lines.map((line) => line.asset_id);
    const units = await tx.query<{ id: string; model_id: string; business_id: string; state: Parameters<typeof ineligibleReason>[0] }>(
      'SELECT id, model_id, business_id, state FROM catalog.asset_unit WHERE org_id = $1 AND id = ANY($2::uuid[])',
      [actor.orgId, assetIds],
    );
    const byId = new Map(units.rows.map((unit) => [unit.id, unit]));
    if (byId.size !== assetIds.length) return fail('NOT_FOUND', 'asset');
    for (const unit of units.rows) {
      const reason = ineligibleReason(unit.state);
      if (reason !== undefined) return fail('VALIDATION_FAILED', `Unit ${unit.business_id} is ${reason} and cannot be rented`);
    }

    const recipients = await checkRecipients(context, input.customer_id, input.lines.map((line) => line.recipient_id));
    if (recipients) return recipients;

    const preview = await computeRentalPreview(tx, actor.orgId, {
      startOn: input.start_on,
      endOn: input.end_on,
      rateBasis: input.rate_basis,
      lines: assetIds.map((assetId) => ({ modelId: byId.get(assetId)?.model_id ?? '' })),
    });
    if (!preview.ok) return preview;

    const created = await tx.query<{ id: string }>(
      `INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, preview_hash, total_paise, expected_deposit_paise, created_by)
       VALUES ($1, $2, 'draft', $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [actor.orgId, input.customer_id, input.rate_basis, input.start_on, input.end_on, preview.value.preview_hash, preview.value.total_paise, preview.value.expected_deposit_total_paise, actor.userId],
    );
    const rentalId = created.rows[0]?.id ?? '';
    const lineIds: string[] = [];
    for (const [index, line] of input.lines.entries()) {
      const inserted = await tx.query<{ id: string }>(
        `INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on, line_no) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [actor.orgId, rentalId, line.asset_id, line.recipient_id, input.start_on, input.end_on, index],
      );
      lineIds.push(inserted.rows[0]?.id ?? '');
    }
    await publish(context, 'rental.draft_created', rentalId, { rental_id: rentalId, customer_id: input.customer_id });
    return ok({ rental_id: rentalId, status: 'draft', line_ids: lineIds, preview: preview.value });
  },
});
