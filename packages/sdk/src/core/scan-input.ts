import { isPublicCode, normalizeAssetTag, normalizeSerial, parseBusinessId } from '@gearlivo/domain';

// CAT-028: one typed or scanned value can mean several things; the order of the keys below is the resolution order.
export interface ScanKeys {
  readonly publicCode: string | null;
  readonly businessId: string | null;
  readonly assetTagKey: string | null;
  readonly serialKey: string | null;
}

const qUrl = /^https?:\/\/[^/\s]+\/q\/([0-9A-Za-z]{10})(?:[/?#].*)?$/;

export function parseScanInput(input: string): ScanKeys {
  const trimmed = input.trim();
  const fromUrl = qUrl.exec(trimmed)?.[1];
  const code = (fromUrl ?? trimmed).toUpperCase();
  const business = parseBusinessId(trimmed);
  const tag = normalizeAssetTag(trimmed);
  const serial = normalizeSerial(trimmed);
  return {
    publicCode: isPublicCode(code) ? code : null,
    businessId: business.ok ? business.value : null,
    assetTagKey: tag.ok ? tag.value.key : null,
    serialKey: serial.ok ? serial.value.key : null,
  };
}

export function hasAnyKey(keys: ScanKeys): boolean {
  return keys.publicCode !== null || keys.businessId !== null || keys.assetTagKey !== null || keys.serialKey !== null;
}
