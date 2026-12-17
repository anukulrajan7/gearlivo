import { describe, expect, it } from 'vitest';
import { selectAssetByScanInput } from '../../src/core/selectors/assets.selector.ts';
import { selectUnitCard } from '../../src/core/selectors/unit-card.selector.ts';

const units = [
  { id: 'u1', model_id: 'm1', business_id: 'GL-000123', public_code: '7K3M9QX2PD', serial: '7XK 2M91', serial_key: '7XK2M91', asset_tag: 'AC-0007', asset_tag_key: 'AC-0007', state: 'available' },
  { id: 'u2', model_id: 'm1', business_id: 'GL-000124', public_code: '9Z8Y7X6W5V', serial: 'SN-2', serial_key: 'SN2', asset_tag: null, asset_tag_key: null, state: 'out' },
  { id: 'u3', model_id: 'm1', business_id: 'GL-000125', public_code: '1A2B3C4D5E', serial: 'GL000124', serial_key: 'GL000124', asset_tag: null, asset_tag_key: null, state: 'out' },
];

function resolve(input: string): string | undefined {
  const result = selectAssetByScanInput(units, input);
  return result.kind === 'found' ? result.asset.id : undefined;
}

describe('scan resolution', () => {
  it('CTT-029: each input form resolves to the right unit', () => {
    expect(resolve('https://app.gearlivo.example/q/7K3M9QX2PD')).toBe('u1');
    expect(resolve('7k3m9qx2pd')).toBe('u1');
    expect(resolve('gl-000123')).toBe('u1');
    expect(resolve('GL000123')).toBe('u1');
    expect(resolve('7xk 2m91')).toBe('u1');
    expect(resolve('ac-0007')).toBe('u1');
  });

  it('CTT-029: the resolution order is public code, business ID, asset tag, serial', () => {
    expect(resolve('gl000124')).toBe('u2');
  });

  it('CTT-030: an unknown value gives the same not-found result with no hint', () => {
    expect(selectAssetByScanInput(units, 'ZZZZZZZZZZ')).toEqual({ kind: 'not-found' });
    expect(selectAssetByScanInput(units, '')).toEqual({ kind: 'not-found' });
  });

  it('CTT-031: the unit card shows the serial tail, state and no job primary', () => {
    const card = selectUnitCard({ asset: units[0] ?? {}, modelName: 'Dell 5440', custodian: { type: 'warehouse', ref: null } });
    expect(card.serialTail).toBe('2M91');
    expect(card.businessId).toBe('GL-000123');
    expect(card.primary).toBeUndefined();
    expect(card.noJobKey).toBe('cat.unit.noJob');
  });
});
