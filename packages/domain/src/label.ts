export const QR_ERROR_CORRECTION = 'Q';
export const QR_QUIET_ZONE_MODULES = 4;

export interface LabelUnit {
  readonly businessId: string;
  readonly assetTag?: string;
  readonly publicCode: string;
  readonly orgName: string;
  readonly modelName: string;
}

export interface LabelModel {
  readonly qr: {
    readonly text: string;
    readonly errorCorrection: typeof QR_ERROR_CORRECTION;
    readonly quietZoneModules: typeof QR_QUIET_ZONE_MODULES;
  };
  readonly headline: string;
  readonly orgName: string;
  readonly modelName: string;
}

export function buildQrPayload(domain: string, publicCode: string): string {
  return `https://${domain}/q/${publicCode}`;
}

// CAT-026: fields are picked one by one, so a serial, org ID or customer on the input can never reach the label.
export function buildLabelModel(unit: LabelUnit, domain: string): LabelModel {
  return {
    qr: {
      text: buildQrPayload(domain, unit.publicCode),
      errorCorrection: QR_ERROR_CORRECTION,
      quietZoneModules: QR_QUIET_ZONE_MODULES,
    },
    headline: unit.assetTag ?? unit.businessId,
    orgName: unit.orgName,
    modelName: unit.modelName,
  };
}
