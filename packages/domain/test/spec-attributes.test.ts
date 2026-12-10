import { describe, expect, it } from 'vitest';
import { validateSpecs } from '../src/index.ts';

function failedFields(result: ReturnType<typeof validateSpecs>): string[] {
  return result.ok ? [] : result.error.map((fieldError) => fieldError.field);
}

describe('spec attributes', () => {
  it('CTT-003: a non-numeric RAM, an out-of-range screen, 11 extras and a long extra label each fail', () => {
    expect(failedFields(validateSpecs('laptop', { values: { ram_gb: 'sixteen' }, extras: [] }))).toEqual(['ram_gb']);
    expect(failedFields(validateSpecs('laptop', { values: { screen_inch: 40 }, extras: [] }))).toEqual(['screen_inch']);
    const eleven = Array.from({ length: 11 }, (_, index) => ({ label: `l${String(index)}`, value: 'v' }));
    expect(failedFields(validateSpecs('laptop', { values: {}, extras: eleven }))).toEqual(['extras']);
    expect(failedFields(validateSpecs('laptop', { values: {}, extras: [{ label: 'x'.repeat(31), value: 'v' }] }))).toEqual([
      'extras.0.label',
    ]);
  });

  it('CTT-003: valid values pass and come back unchanged', () => {
    const input = {
      values: { cpu: 'Core i5', ram_gb: 16, storage_gb: 512, storage_type: 'ssd', screen_inch: 15.6, screen_resolution: '1920x1080' },
      extras: [{ label: 'Colour', value: 'Grey' }],
    };
    expect(validateSpecs('laptop', input)).toEqual({ ok: true, value: input });
  });

  it('CAT-003: ranges, one-decimal screens, enums and unknown attributes follow the category table', () => {
    expect(validateSpecs('laptop', { values: { ram_gb: 0 }, extras: [] }).ok).toBe(false);
    expect(validateSpecs('laptop', { values: { ram_gb: 2048 }, extras: [] }).ok).toBe(true);
    expect(validateSpecs('laptop', { values: { ram_gb: 2049 }, extras: [] }).ok).toBe(false);
    expect(validateSpecs('laptop', { values: { ram_gb: 8.5 }, extras: [] }).ok).toBe(false);
    expect(validateSpecs('laptop', { values: { storage_gb: 65535 }, extras: [] }).ok).toBe(true);
    expect(validateSpecs('laptop', { values: { storage_gb: 65536 }, extras: [] }).ok).toBe(false);
    expect(validateSpecs('laptop', { values: { screen_inch: 15.65 }, extras: [] }).ok).toBe(false);
    expect(validateSpecs('laptop', { values: { screen_inch: 7 }, extras: [] }).ok).toBe(true);
    expect(validateSpecs('laptop', { values: { screen_inch: 20 }, extras: [] }).ok).toBe(true);
    expect(validateSpecs('laptop', { values: { storage_type: 'tape' }, extras: [] }).ok).toBe(false);
    expect(validateSpecs('laptop', { values: { gpu: 'x' }, extras: [] }).ok).toBe(false);
    expect(validateSpecs('desktop', { values: { gpu: 'RTX 4060' }, extras: [] }).ok).toBe(true);
    expect(validateSpecs('monitor', { values: { panel: 'IPS', ports: 'HDMI' }, extras: [] }).ok).toBe(true);
    expect(validateSpecs('accessory', { values: { kind: 'dock' }, extras: [] }).ok).toBe(true);
    expect(validateSpecs('accessory', { values: { kind: 'laser' }, extras: [] }).ok).toBe(false);
    expect(validateSpecs('laptop', { values: { cpu: 'c'.repeat(61) }, extras: [] }).ok).toBe(false);
  });

  it('CAT-003: an extra value is 1 to 60 characters and exactly 10 extras are allowed', () => {
    const ten = Array.from({ length: 10 }, (_, index) => ({ label: `l${String(index)}`, value: 'v' }));
    expect(validateSpecs('monitor', { values: {}, extras: ten }).ok).toBe(true);
    expect(failedFields(validateSpecs('monitor', { values: {}, extras: [{ label: 'a', value: '' }] }))).toEqual(['extras.0.value']);
    expect(failedFields(validateSpecs('monitor', { values: {}, extras: [{ label: 'a', value: 'v'.repeat(61) }] }))).toEqual([
      'extras.0.value',
    ]);
  });
});
