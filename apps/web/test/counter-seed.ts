import type { Row, SqlParam } from '@gearlivo/sdk';
import type { World } from './harness.tsx';

export const actionId = '30000000-0000-4000-8000-000000000001';
export const rentalId = '40000000-0000-4000-8000-000000000001';
export const recipientId = '50000000-0000-4000-8000-000000000001';
export const lineIds = ['60000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002'] as const;
export const assetIds = ['20000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-0000000000a2'] as const;
export const serials = ['SER-AAA-1111', 'SER-BBB-2222'] as const;
export const businessIds = ['GL-000101', 'GL-000102'] as const;

export interface CounterSeed {
  type: string;
  state: string;
  lineStatus: string;
  accessories: string[];
  evidence: Row[];
  // GP-016: the terms version pinned on the rental, and whether another line of the rental is already out (the terms are then accepted).
  termsVersion: string | null;
  rentalHasLineOut: boolean;
  readonly calls: string[];
}

function lineRow(index: number, status: string): Row {
  return {
    id: lineIds[index],
    rental_id: rentalId,
    asset_id: assetIds[index],
    recipient_id: recipientId,
    status,
    start_on: '2026-12-18',
    end_on: '2026-12-25',
    dispatched_at: null,
    returned_at: null,
    business_id: businessIds[index],
    serial: serials[index],
    asset_state: 'available',
    model_name: 'Latitude 5440',
    make: 'Dell',
    recipient_name: 'Riya Sharma',
  };
}

// Rows the replica would hold for one DELIVER (or RETURN) of two laptops for one recipient. The fake adapter runs no SQL, so each handler answers one SDK query.
export function seedCounter(world: World, initial: Partial<Omit<CounterSeed, 'calls'>> = {}): CounterSeed {
  const seed: CounterSeed = { type: 'DELIVER', state: 'executing', lineStatus: 'reserved', accessories: ['Charger 65W'], evidence: [], termsVersion: 'terms-2026-12', rentalHasLineOut: false, calls: [], ...initial };
  const on = (match: RegExp, produce: (sql: string, params: readonly SqlParam[]) => readonly Row[]): void => {
    world.adapter.onQuery(match, (sql, params) => {
      seed.calls.push(sql);
      return produce(sql, params);
    });
  };
  on(/FROM smart_action a WHERE a\.id = \?/, () => [{ id: actionId, type: seed.type, state: seed.state, rental_id: rentalId, assignee_id: '11111111-1111-4111-8111-111111111111', row_version: 3, created_at: '2026-12-18T09:00:00.000Z', line_count: 2 }]);
  on(/FROM smart_action_line sl LEFT JOIN rental_line/, () =>
    [0, 1].map((index) => ({ ...lineRow(index, seed.lineStatus), id: `70000000-0000-4000-8000-00000000000${String(index)}`, rental_line_id: lineIds[index], removed_at: null, line_status: seed.lineStatus })),
  );
  on(/FROM action_event WHERE action_id/, () => []);
  on(/FROM action_note n/, () => []);
  on(/FROM evidence_item WHERE action_id = \?/, () => seed.evidence);
  on(/SELECT sl\.rental_line_id, m\.required_accessories/, () => lineIds.map((id) => ({ rental_line_id: id, required_accessories: JSON.stringify(seed.accessories.map((name) => ({ name, quantity: 1 }))) })));
  on(/FROM rental r LEFT JOIN customer c ON c\.id = r\.customer_id WHERE r\.id = \?/, () => [{ id: rentalId, status: 'reserved', start_on: '2026-12-18', end_on: '2026-12-25', customer_id: 'c1', customer_name: 'Northwind Tech', terms_version: seed.termsVersion, line_count: 2, row_version: 1 }]);
  on(/WHERE l\.rental_id = \?/, () => [0, 1].map((index) => (seed.rentalHasLineOut && index === 1 ? { ...lineRow(index, 'out'), dispatched_at: '2026-12-18T08:00:00.000Z' } : lineRow(index, seed.lineStatus))));
  return seed;
}

export function evidenceRow(id: string, lineId: string, status: string): Row {
  return { id, kind: 'photo', step: 'handover', status, checklist_item: null, rental_line_id: lineId, asset_id: null, captured_at: '2026-12-18T10:00:00.000Z' };
}
