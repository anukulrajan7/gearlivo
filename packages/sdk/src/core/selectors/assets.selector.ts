import { retireReasons } from '@gearlivo/contracts';
import { foundTarget, transitionAsset } from '@gearlivo/domain';
import type { AssetState } from '@gearlivo/domain';
import { memoizeLast } from '../memoize.ts';
import { num, text, textOrNull } from '../rows.ts';
import { parseScanInput } from '../scan-input.ts';
import type { Row } from '../sync-adapter.ts';
import { parseJson } from './json.ts';
import { toExtraSpecs, toRequiredAccessories, toSpecValues } from './models.selector.ts';
import type { ExtraSpec, RequiredAccessory } from './models.selector.ts';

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

export interface AssetDetail extends AssetListItem {
  readonly specs: Readonly<Record<string, unknown>>;
  readonly extraSpecs: readonly ExtraSpec[];
  readonly requiredAccessories: readonly RequiredAccessory[];
  // CAT-013: true when the model's specs were edited after this unit took its snapshot.
  readonly specsDifferFromModel: boolean;
  readonly retireReason: string | null;
  readonly lostNote: string | null;
  readonly stateBeforeLost: string | null;
  readonly gradeVerifiedAt: string | null;
  readonly purchaseDate: string | null;
  readonly custodySince: string | null;
  // CAT-024: where a found unit goes. Only set while the unit is lost.
  readonly foundTarget: 'out' | 'inspection' | null;
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, entry]) => [key, canonical(entry)]),
    );
  }
  return value;
}

const assetStates: ReadonlySet<string> = new Set(['available', 'out', 'inspection', 'repair', 'retired', 'lost']);

export const selectAssetDetail: (rows: readonly Row[]) => AssetDetail | undefined = memoizeLast((rows: readonly Row[]): AssetDetail | undefined => {
  const row = rows[0];
  if (!row) return undefined;
  const item = toAssetItem(row);
  const stateBeforeLost = textOrNull(row, 'state_before_lost');
  const hasModelSpecs = row['model_specs'] !== undefined && row['model_specs'] !== null;
  return {
    ...item,
    specs: toSpecValues(row, 'specs'),
    extraSpecs: toExtraSpecs(row, 'extra_specs'),
    requiredAccessories: toRequiredAccessories(row, 'model_required_accessories'),
    specsDifferFromModel:
      hasModelSpecs &&
      !(sameJson(parseJson(row['specs']), parseJson(row['model_specs'])) && sameJson(parseJson(row['extra_specs']), parseJson(row['model_extra_specs']))),
    retireReason: textOrNull(row, 'retire_reason'),
    lostNote: textOrNull(row, 'lost_note'),
    stateBeforeLost,
    gradeVerifiedAt: textOrNull(row, 'grade_verified_at'),
    purchaseDate: textOrNull(row, 'purchase_date'),
    custodySince: textOrNull(row, 'custody_since'),
    foundTarget: item.state === 'lost' && stateBeforeLost !== null && assetStates.has(stateBeforeLost) ? foundTarget(stateBeforeLost as AssetState) : item.state === 'lost' ? 'inspection' : null,
  };
});

// CAT-037: the cost row exists only on an owner's replica, so `undefined` means "do not render the section" and never "zero".
export const selectPurchaseCost: (rows: readonly Row[]) => number | undefined = memoizeLast((rows: readonly Row[]) => num(rows[0] ?? {}, 'purchase_cost_paise'));

export const selectRowTotal: (rows: readonly Row[]) => number = memoizeLast((rows: readonly Row[]) => num(rows[0] ?? {}, 'total') ?? 0);

export interface AssetActions {
  // `blocked-out` is "Return it first" (CAT-020): the unit is with a customer, so retiring is shown but disabled.
  readonly retire: 'allowed' | 'blocked-out' | 'none';
  readonly retireReasons: readonly (typeof retireReasons)[number][];
  readonly markLost: boolean;
  readonly markFound: boolean;
}

// CAT-018: what the transition table allows from this stored state, for the commands that exist in the registry. The server decides.
export function selectAssetActions(state: string): AssetActions {
  if (!assetStates.has(state)) return { retire: 'none', retireReasons: [], markLost: false, markFound: false };
  const from = state as AssetState;
  const retire = transitionAsset(from, 'retired').ok ? 'allowed' : from === 'out' ? 'blocked-out' : 'none';
  return {
    retire,
    retireReasons: retire === 'allowed' ? (from === 'lost' ? ['written_off'] : retireReasons) : [],
    markLost: transitionAsset(from, 'lost').ok,
    markFound: from === 'lost',
  };
}

export type AssetHistoryEntry =
  | { readonly kind: 'created'; readonly id: string; readonly occurredAt: string; readonly actorName: string | null }
  | { readonly kind: 'updated'; readonly id: string; readonly occurredAt: string; readonly actorName: string | null }
  | { readonly kind: 'label'; readonly id: string; readonly occurredAt: string; readonly actorName: string | null }
  | { readonly kind: 'stateChanged'; readonly id: string; readonly occurredAt: string; readonly actorName: string | null; readonly from: string; readonly to: string }
  | { readonly kind: 'moved'; readonly id: string; readonly occurredAt: string; readonly actorName: string | null; readonly to: string };

const stateEventTargets: Readonly<Record<string, string>> = { asset_retired: 'retired', asset_lost: 'lost' };

function stateOf(value: unknown): string | undefined {
  const parsed = parseJson(value);
  if (typeof parsed !== 'object' || parsed === null) return undefined;
  const state = (parsed as Record<string, unknown>)['state'];
  return typeof state === 'string' ? state : undefined;
}

function toHistoryEntry(row: Row): AssetHistoryEntry | undefined {
  const base = { id: text(row, 'id') ?? '', occurredAt: text(row, 'occurred_at') ?? '', actorName: textOrNull(row, 'actor_name') };
  if (text(row, 'source') === 'movement') return { ...base, kind: 'moved', to: text(row, 'custody_type') ?? '' };
  const eventKind = text(row, 'kind') ?? '';
  switch (eventKind) {
    case 'asset_created':
      return { ...base, kind: 'created' };
    case 'asset_updated':
      return { ...base, kind: 'updated' };
    case 'label_generated':
      return { ...base, kind: 'label' };
    case 'asset_retired':
    case 'asset_lost':
    case 'asset_found': {
      const to = stateOf(row['after']) ?? stateEventTargets[eventKind] ?? '';
      const from = stateOf(row['before']) ?? (eventKind === 'asset_found' ? 'lost' : '');
      return { ...base, kind: 'stateChanged', from, to };
    }
    default:
      return undefined;
  }
}

// CTT-037 and CAT-036: the rows arrive newest first from assetHistoryQuery. A kind this build does not know is left out; nothing here writes.
export const selectAssetHistory: (rows: readonly Row[]) => readonly AssetHistoryEntry[] = memoizeLast((rows: readonly Row[]) =>
  rows.flatMap((row) => {
    const entry = toHistoryEntry(row);
    return entry === undefined ? [] : [entry];
  }),
);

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
