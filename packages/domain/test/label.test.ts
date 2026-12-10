import { describe, expect, it } from 'vitest';
import { buildLabelModel, buildQrPayload } from '../src/index.ts';

const UNIT = {
  businessId: 'GL-000123',
  publicCode: '7K3M9QX2PD',
  orgName: 'Acme Rentals',
  modelName: 'Dell Latitude 5440',
  serial: '7XK2M91',
  orgId: '0b9c9c88-0000-4000-8000-000000000001',
  customerName: 'Priya',
};

describe('label and QR', () => {
  it('CTT-027: the QR text is https://<domain>/q/<public_code> only, level Q, quiet zone at least 4', () => {
    const label = buildLabelModel(UNIT, 'app.gearlivo.test');
    expect(buildQrPayload('app.gearlivo.test', UNIT.publicCode)).toBe('https://app.gearlivo.test/q/7K3M9QX2PD');
    expect(label.qr).toEqual({ text: 'https://app.gearlivo.test/q/7K3M9QX2PD', errorCorrection: 'Q', quietZoneModules: 4 });
  });

  it('CTT-027: the label shows business ID, org name and model name, and never the serial, org ID or customer', () => {
    const label = buildLabelModel(UNIT, 'app.gearlivo.test');
    expect(label).toEqual({
      qr: { text: 'https://app.gearlivo.test/q/7K3M9QX2PD', errorCorrection: 'Q', quietZoneModules: 4 },
      headline: 'GL-000123',
      orgName: 'Acme Rentals',
      modelName: 'Dell Latitude 5440',
    });
    const text = JSON.stringify(label);
    expect(text).not.toContain(UNIT.serial);
    expect(text).not.toContain(UNIT.orgId);
    expect(text).not.toContain(UNIT.customerName);
  });

  it('CTT-027: a unit with an asset tag shows the tag, not the business ID, and no serial', () => {
    const label = buildLabelModel({ ...UNIT, assetTag: 'AC-0007' }, 'app.gearlivo.test');
    expect(label.headline).toBe('AC-0007');
    expect(JSON.stringify(label)).not.toContain('GL-000123');
    expect(JSON.stringify(label)).not.toContain(UNIT.serial);
  });
});
