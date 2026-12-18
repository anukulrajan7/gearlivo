import type { Tx } from '../../pipeline/db.ts';

export type DiscrepancyKind = 'accessory_missing' | 'custody_fact_rejected' | 'wrong_unit_returned' | 'serial_mismatch_override';

export interface NewDiscrepancy {
  kind: DiscrepancyKind;
  rentalId: string;
  rentalLineId: string;
  assetId: string;
  actionId?: string | undefined;
  itemName?: string | undefined;
  sourceCommandType: string;
  actorId: string;
  commandId: string;
  clientCreatedAt?: string | undefined;
}

// GP-023, GP-043, CMD-022: one typed discrepancy row, insert-only. The same (command, kind, item) or the same missing item of a line is written once, so a retry or a second
// report of the same missing accessory adds nothing. Returns whether a row was written. No charge, no deposit change and no note: a discrepancy has no text.
export async function recordDiscrepancy(tx: Tx, orgId: string, discrepancy: NewDiscrepancy): Promise<boolean> {
  const inserted = await tx.query(
    `INSERT INTO rental.discrepancy (org_id, kind, rental_id, rental_line_id, asset_id, action_id, item_name, source_command_type, actor_id, command_id, client_created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) ON CONFLICT DO NOTHING`,
    [
      orgId,
      discrepancy.kind,
      discrepancy.rentalId,
      discrepancy.rentalLineId,
      discrepancy.assetId,
      discrepancy.actionId ?? null,
      discrepancy.itemName ?? null,
      discrepancy.sourceCommandType,
      discrepancy.actorId,
      discrepancy.commandId,
      discrepancy.clientCreatedAt ?? null,
    ],
  );
  return (inserted.rowCount ?? 0) > 0;
}
