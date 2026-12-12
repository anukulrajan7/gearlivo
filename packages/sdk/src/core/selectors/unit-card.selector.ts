import { text } from '../rows.ts';
import type { Row } from '../sync-adapter.ts';

export interface UnitCard {
  readonly serialTail: string;
  readonly businessId: string;
  readonly modelName: string;
  readonly state: string;
  readonly custodian: { readonly type: string | null; readonly ref: string | null };
  // CAT-052: the primary comes from the user's own open jobs. Smart actions is Draft, so there is none (plan founder point 7).
  readonly primary: undefined;
  readonly noJobKey: 'cat.unit.noJob';
}

export interface UnitCardInput {
  readonly asset: Row;
  readonly modelName: string;
  readonly custodian: { readonly type: string | null; readonly ref: string | null };
}

export function selectUnitCard(input: UnitCardInput): UnitCard {
  // TODO(CAT-052): when Smart Actions leaves Draft, pick `primary` from the user's own open jobs for this unit.
  const serial = (text(input.asset, 'serial') ?? '').replace(/[\s\p{Pd}]/gu, '');
  return {
    serialTail: Array.from(serial).slice(-4).join(''),
    businessId: text(input.asset, 'business_id') ?? '',
    modelName: input.modelName,
    state: text(input.asset, 'state') ?? 'available',
    custodian: input.custodian,
    primary: undefined,
    noJobKey: 'cat.unit.noJob',
  };
}
