import { memoizeLast } from '../memoize.ts';
import { num, text, textOrNull } from '../rows.ts';
import { parseScanInput } from '../scan-input.ts';
import type { Row } from '../sync-adapter.ts';

export interface AssetListItem {
  readonly id: string;
  readonly businessId: string;
  readonly modelId: string | null;
  readonly modelName: string | null;
  readonly make: string | null;
  readonly category: string | null;
  readonly serial: string | null;
  readonly assetTag: string | null;
  readonly publicCode: string | null;
  readonly state: string;
  readonly grade: string | null;
  readonly warrantyEnd: string | null;
  readonly custodian: { readonly type: string | null; readonly ref: string | null };
  readonly rowVersion: number | null;
}

export function toAssetItem(row: Row): AssetListItem {
  return {
    id: text(row, 'id') ?? '',
    businessId: text(row, 'business_id') ?? '',
    modelId: textOrNull(row, 'model_id'),
    modelName: textOrNull(row, 'model_name'),
    make: textOrNull(row, 'model_make'),
    category: textOrNull(row, 'model_category'),
    serial: textOrNull(row, 'serial'),
    assetTag: textOrNull(row, 'asset_tag'),
    publicCode: textOrNull(row, 'public_code'),
    state: text(row, 'state') ?? 'available',
    grade: textOrNull(row, 'condition_grade'),
    warrantyEnd: textOrNull(row, 'warranty_end'),
    custodian: { type: textOrNull(row, 'custody_type'), ref: textOrNull(row, 'custody_ref') },
    rowVersion: num(row, 'row_version') ?? null,
  };
}

// The rows are already filtered and sorted by SQL; this only reshapes them.
export const selectAssetList: (rows: readonly Row[]) => readonly AssetListItem[] = memoizeLast((rows: readonly Row[]) => rows.map(toAssetItem));

export const selectAssetDetail: (rows: readonly Row[]) => AssetListItem | undefined = memoizeLast((rows: readonly Row[]) => {
  const row = rows[0];
  return row ? toAssetItem(row) : undefined;
});

export type ScanResult =
  | { readonly kind: 'found'; readonly asset: AssetListItem }
  | { readonly kind: 'matches'; readonly assets: readonly AssetListItem[] }
  | { readonly kind: 'not-found' };

// CAT-028 order: public code, business ID, asset tag, serial. CAT-029: one not-found result for every kind of miss.
export function selectAssetByScanInput(rows: readonly Row[], input: string): ScanResult {
  const keys = parseScanInput(input);
  const ranks: readonly [string | null, string][] = [
    [keys.publicCode, 'public_code'],
    [keys.businessId, 'business_id'],
    [keys.assetTagKey, 'asset_tag_key'],
    [keys.serialKey, 'serial_key'],
  ];
  for (const [key, column] of ranks) {
    if (key === null) continue;
    const hits = rows.filter((row) => text(row, column) === key).map(toAssetItem);
    const [only] = hits;
    if (hits.length === 1 && only) return { kind: 'found', asset: only };
    if (hits.length > 1) return { kind: 'matches', assets: hits };
  }
  return { kind: 'not-found' };
}

// CAT-030: manual matches are the rows the manual query returned.
export function selectManualMatches(rows: readonly Row[]): ScanResult {
  const assets = rows.map(toAssetItem);
  const [only] = assets;
  if (assets.length === 0) return { kind: 'not-found' };
  return assets.length === 1 && only ? { kind: 'found', asset: only } : { kind: 'matches', assets };
}
