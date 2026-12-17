import type { Row, SqlParam } from '@gearlivo/sdk';
import type { World } from './harness.tsx';

export const modelId = '10000000-0000-4000-8000-000000000001';
export const monitorModelId = '10000000-0000-4000-8000-000000000002';
export const archivedModelId = '10000000-0000-4000-8000-000000000003';
export const availableId = '20000000-0000-4000-8000-000000000001';
export const outId = '20000000-0000-4000-8000-000000000002';
export const lostId = '20000000-0000-4000-8000-000000000003';
export const retiredId = '20000000-0000-4000-8000-000000000004';
export const newAssetId = '20000000-0000-4000-8000-0000000000aa';
export const newModelId = '10000000-0000-4000-8000-0000000000aa';

export interface Call {
  readonly sql: string;
  readonly params: readonly SqlParam[];
}

export interface Seed {
  assets: Row[];
  models: Row[];
  history: Row[];
  cost: Row[];
  stateCounts: Row[];
  total: number | undefined;
  readonly calls: Call[];
}

const laptopSpecs = JSON.stringify({ cpu: 'i5-1335U', ram_gb: 16, storage_gb: 512, storage_type: 'ssd' });

export function assetRow(id: string, businessId: string, serial: string, state: string, extra: Row = {}): Row {
  return {
    id,
    model_id: modelId,
    business_id: businessId,
    public_code: `CODE${businessId.slice(-6)}`,
    serial,
    serial_key: serial.toUpperCase().replace(/[\s-]/g, ''),
    asset_tag: null,
    asset_tag_key: null,
    state,
    condition_grade: 'B',
    warranty_end: '2027-03-03',
    purchase_date: '2025-04-01',
    row_version: 1,
    created_at: '2026-12-01T09:00:00.000Z',
    updated_at: '2026-12-01T09:00:00.000Z',
    model_name: 'Latitude 5440',
    model_make: 'Dell',
    model_category: 'laptop',
    custody_type: 'stock_location',
    custody_ref: null,
    specs: laptopSpecs,
    extra_specs: '[]',
    retire_reason: null,
    lost_note: null,
    state_before_lost: null,
    grade_verified_at: '2026-12-01T09:00:00.000Z',
    custody_since: '2026-12-01T09:00:00.000Z',
    model_specs: laptopSpecs,
    model_extra_specs: '[]',
    model_required_accessories: JSON.stringify([
      { name: 'Charger', quantity: 1 },
      { name: 'Bag', quantity: 1 },
    ]),
    ...extra,
  };
}

export function modelRow(id: string, category: string, make: string, name: string, extra: Row = {}): Row {
  return {
    id,
    category,
    make,
    name,
    archived_at: null,
    row_version: 3,
    required_accessories: JSON.stringify([{ name: 'Charger', quantity: 1 }]),
    specs: JSON.stringify({ ram_gb: 16 }),
    extra_specs: '[]',
    unit_count: 2,
    ...extra,
  };
}

export const defaultAssets: Row[] = [
  assetRow(availableId, 'GL-000001', '7XK2M91', 'available'),
  assetRow(outId, 'GL-000002', 'AB-1234567', 'out', { custody_type: 'recipient', custody_ref: 'r1', custody_since: '2026-12-05T09:00:00.000Z' }),
  assetRow(lostId, 'GL-000003', 'LOST-0003', 'lost', { custody_type: 'recipient', state_before_lost: 'out', lost_note: 'Left in a cab in Pune on Friday evening.' }),
  assetRow(retiredId, 'GL-000004', 'OLD-0004', 'retired', { retire_reason: 'end_of_life' }),
];

export const defaultModels: Row[] = [
  modelRow(modelId, 'laptop', 'Dell', 'Latitude 5440'),
  modelRow(monitorModelId, 'monitor', 'LG', 'UltraFine 27', { unit_count: 0, required_accessories: '[]' }),
  modelRow(archivedModelId, 'laptop', 'HP', 'ProBook 450', { archived_at: '2026-11-01T00:00:00.000Z' }),
];

// The fake adapter runs no SQL. These handlers return the rows the replica would hold; the filtering, sorting and paging are SQL, which the SDK tests run on a real SQLite.
// Every query the screen sends is recorded in `calls`, so a test can check what was asked.
export function seedCatalog(world: World, initial: Partial<Omit<Seed, 'calls'>> = {}): Seed {
  const seed: Seed = {
    assets: initial.assets ?? defaultAssets,
    models: initial.models ?? defaultModels,
    history: initial.history ?? [],
    cost: initial.cost ?? [],
    stateCounts: initial.stateCounts ?? [],
    total: initial.total,
    calls: [],
  };
  const record = (sql: string, params: readonly SqlParam[]): void => {
    seed.calls.push({ sql, params });
  };
  const on = (match: RegExp, produce: (sql: string, params: readonly SqlParam[]) => readonly Row[]): void => {
    world.adapter.onQuery(match, (sql, params) => {
      record(sql, params);
      return produce(sql, params);
    });
  };
  on(/GROUP BY a\.state/, () => seed.stateCounts);
  on(/COUNT\(\*\) AS total FROM asset_unit/, () => [{ total: seed.total ?? seed.assets.length }]);
  on(/FROM asset_unit WHERE serial_key = \?/, (_sql, params) => seed.assets.filter((row) => row['serial_key'] === params[0] && row['state'] !== 'retired').map((row) => ({ id: row['id'], business_id: row['business_id'] })));
  on(/UNION ALL/, () => seed.history);
  on(/FROM asset_financial/, () => seed.cost);
  on(/WHERE a\.id = \? LIMIT 1/, (_sql, params) => seed.assets.filter((row) => row['id'] === params[0]));
  on(/FROM asset_unit a LEFT JOIN model m/, (_sql, params) => (params.includes(modelId) ? seed.assets.filter((row) => row['model_id'] === modelId) : seed.assets));
  on(/FROM model m WHERE m\.id = \?/, (_sql, params) => seed.models.filter((row) => row['id'] === params[0]));
  on(/FROM model m/, (sql, params) => seed.models.filter((row) => (sql.includes('archived_at IS NULL') ? row['archived_at'] === null : true) && (!sql.includes('m.category = ?') || row['category'] === params[0])));
  return seed;
}

export function lastCall(seed: Seed, pattern: RegExp): Call | undefined {
  return seed.calls.filter((call) => pattern.test(call.sql)).at(-1);
}
