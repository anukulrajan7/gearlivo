import type { OrgSettings } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';

// WSP-065: can() reads the setting from the organization's settings on the server, per request.
export async function loadOrgSettings(tx: Tx): Promise<OrgSettings> {
  const { rows } = await tx.query<{ operations_can_set_rates: boolean }>('SELECT operations_can_set_rates FROM identity.organization');
  return { operationsCanSetRates: rows[0]?.operations_can_set_rates === true };
}
