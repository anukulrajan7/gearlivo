import { DatabaseSync } from 'node:sqlite';
import { commandRegistry } from '@gearlivo/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { assetCostQuery, assetCountQuery, assetDetailQuery, assetHistoryQuery, assetListQuery, serialClashQuery } from '../../src/core/queries/assets.sql.ts';
import { modelDetailQuery, modelListQuery, modelStateCountsQuery } from '../../src/core/queries/models.sql.ts';
import type { Query } from '../../src/core/queries/probe.sql.ts';
import { selectAssetActions, selectAssetDetail, selectAssetHistory, selectAssetList, selectPurchaseCost, selectRowTotal } from '../../src/core/selectors/assets.selector.ts';
import { selectModelDetail, selectModelList, selectModelStateCounts } from '../../src/core/selectors/models.selector.ts';
import type { Row } from '../../src/core/sync-adapter.ts';

const schema = `
CREATE TABLE model (id TEXT PRIMARY KEY, category TEXT, make TEXT, name TEXT, specs TEXT, extra_specs TEXT, required_accessories TEXT, archived_at TEXT, row_version INTEGER);
CREATE TABLE asset_unit (id TEXT PRIMARY KEY, model_id TEXT, business_id TEXT, public_code TEXT, serial TEXT, serial_key TEXT, asset_tag TEXT, asset_tag_key TEXT, state TEXT,
  state_before_lost TEXT, lost_note TEXT, retire_reason TEXT, condition_grade TEXT, grade_verified_at TEXT, purchase_date TEXT, warranty_end TEXT, specs TEXT, extra_specs TEXT,
  row_version INTEGER, created_at TEXT, updated_at TEXT);
CREATE TABLE asset_event (id TEXT PRIMARY KEY, seq INTEGER, subject_type TEXT, subject_id TEXT, kind TEXT, actor_id TEXT, occurred_at TEXT, before TEXT, after TEXT);
CREATE TABLE movement (id TEXT PRIMARY KEY, seq INTEGER, asset_id TEXT, to_custody_type TEXT, to_custody_ref TEXT, method TEXT, actor_id TEXT, occurred_at TEXT);
CREATE TABLE member (id TEXT PRIMARY KEY, user_id TEXT, display_name TEXT, status TEXT);
CREATE TABLE asset_financial (id TEXT PRIMARY KEY, asset_id TEXT, purchase_cost_paise INTEGER);
`;

let db: DatabaseSync;

function run(query: Query): Row[] {
  return db.prepare(query.sql).all(...query.params);
}

function unit(id: string, businessId: string, serial: string, modelId: string, state = 'available', extra = ''): void {
  const key = serial.normalize('NFKC').toUpperCase().replace(/[\s-]/g, '');
  db.exec(`INSERT INTO asset_unit (id, model_id, business_id, serial, serial_key, state, condition_grade, specs, extra_specs, row_version, updated_at${extra === '' ? '' : ', warranty_end'})
    VALUES ('${id}', '${modelId}', '${businessId}', '${serial}', '${key}', '${state}', 'B', '{"ram_gb":16}', '[]', 1, '2026-12-01T00:00:00Z'${extra === '' ? '' : `, '${extra}'`})`);
}

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(schema);
  db.exec(`INSERT INTO model VALUES ('m1', 'laptop', 'Dell', 'Latitude 5440', '{"ram_gb":16}', '[]', '[{"name":"Charger","quantity":1},{"name":"Bag","quantity":1}]', NULL, 3)`);
  db.exec(`INSERT INTO model VALUES ('m2', 'monitor', 'LG', 'UltraFine 27', '{}', '[]', '[]', '2026-11-01T00:00:00Z', 1)`);
  unit('a1', 'GL-000001', '7XK2M91', 'm1');
  unit('a2', 'GL-000002', 'AB-1234567', 'm1', 'out');
  unit('a3', 'GL-000003', 'ZZ99', 'm2', 'retired');
  unit('a4', 'GL-000004', 'RETIRED-OLD', 'm1', 'retired');
});

const ids = (rows: readonly Row[]): string[] => rows.map((row) => String(row['id']));

describe('asset list filters (CAT-032, CAT-033) on a real SQLite', () => {
  it('CAT-033: retired units are hidden unless asked, and an explicit state filter wins', () => {
    expect(ids(run(assetListQuery({ excludeRetired: true })))).toEqual(['a1', 'a2']);
    expect(ids(run(assetListQuery({})))).toEqual(['a1', 'a2', 'a3', 'a4']);
    expect(ids(run(assetListQuery({ excludeRetired: true, states: ['retired'] })))).toEqual(['a3', 'a4']);
  });

  it('CAT-033: search by business ID prefix, serial prefix, serial suffix of 3 or more characters, and make or model substring', () => {
    expect(ids(run(assetListQuery({ search: 'gl-00000' })))).toEqual(['a1', 'a2', 'a3', 'a4']);
    expect(ids(run(assetListQuery({ search: '7XK' })))).toEqual(['a1']);
    expect(ids(run(assetListQuery({ search: '567' })))).toEqual(['a2']);
    expect(ids(run(assetListQuery({ search: '67' })))).toEqual([]);
    expect(ids(run(assetListQuery({ search: 'latitude' })))).toEqual(['a1', 'a2', 'a4']);
    expect(ids(run(assetListQuery({ search: 'dell' })))).toEqual(['a1', 'a2', 'a4']);
  });

  it('CAT-032: the page and the row total come from SQL with the same filters', () => {
    const filters = { excludeRetired: true, search: 'latitude' };
    expect(selectRowTotal(run(assetCountQuery(filters)))).toBe(2);
    expect(ids(run(assetListQuery({ ...filters, limit: 1, offset: 1 })))).toEqual(['a2']);
  });

  it('CAT-033: sort by business ID descending and by model', () => {
    expect(ids(run(assetListQuery({ sort: 'business_id', direction: 'desc', excludeRetired: true })))).toEqual(['a2', 'a1']);
    expect(selectAssetList(run(assetListQuery({ sort: 'model' }))).map((item) => item.make)).toEqual(['Dell', 'Dell', 'Dell', 'LG']);
  });

  it('CAT-046: a typed serial matches an existing unit after normalisation, and a retired unit does not count', () => {
    expect(ids(run(serialClashQuery(' 7xk 2-m91 ')))).toEqual(['a1']);
    expect(ids(run(serialClashQuery('retired old')))).toEqual([]);
    expect(run(serialClashQuery('7X'))).toEqual([]);
  });
});

describe('asset detail and history (CAT-013, CAT-034, CAT-036, CTT-037)', () => {
  it('CAT-013: a unit whose spec snapshot differs from its model is flagged, and the model accessories ride along', () => {
    const same = selectAssetDetail(run(assetDetailQuery('a1')));
    expect(same?.specsDifferFromModel).toBe(false);
    expect(same?.requiredAccessories).toEqual([
      { name: 'Charger', quantity: 1 },
      { name: 'Bag', quantity: 1 },
    ]);
    db.exec(`UPDATE model SET specs = '{"ram_gb":32}' WHERE id = 'm1'`);
    expect(selectAssetDetail(run(assetDetailQuery('a1')))?.specsDifferFromModel).toBe(true);
  });

  it('CAT-035: custody is the latest movement and carries only a type, never a name', () => {
    db.exec(`INSERT INTO movement VALUES ('v1', 1, 'a2', 'stock_location', NULL, 'system', 'u1', '2026-12-01T09:00:00Z'), ('v2', 2, 'a2', 'recipient', 'r1', 'handover', 'u1', '2026-12-05T09:00:00Z')`);
    const detail = selectAssetDetail(run(assetDetailQuery('a2')));
    expect(detail?.custodian.type).toBe('recipient');
    expect(detail?.custodySince).toBe('2026-12-05T09:00:00Z');
  });

  it('CTT-037: events and movements read newest first as typed entries, and the actor name comes from the member row', () => {
    db.exec(`INSERT INTO member VALUES ('mb1', 'u1', 'Ravi Kumar', 'active')`);
    db.exec(`INSERT INTO asset_event VALUES
      ('e1', 1, 'asset', 'a1', 'asset_created', 'u1', '2026-12-01T09:00:00Z', NULL, '{"state":"available"}'),
      ('e2', 2, 'asset', 'a1', 'asset_updated', 'u1', '2026-12-03T09:00:00Z', '{}', '{}'),
      ('e3', 3, 'asset', 'a1', 'label_generated', 'u1', '2026-12-06T09:00:00Z', NULL, '{"layout":"single_50x25"}'),
      ('e4', 4, 'asset', 'a1', 'asset_lost', 'u1', '2026-12-07T09:00:00Z', '{"state":"available"}', '{"state":"lost"}'),
      ('e5', 5, 'asset', 'a1', 'something_new', 'u1', '2026-12-08T09:00:00Z', NULL, NULL),
      ('e6', 6, 'asset', 'a2', 'asset_updated', 'u1', '2026-12-09T09:00:00Z', NULL, NULL),
      ('e7', 7, 'model', 'a1', 'model_updated', 'u1', '2026-12-10T09:00:00Z', NULL, NULL)`);
    db.exec(`INSERT INTO movement VALUES ('v1', 1, 'a1', 'stock_location', NULL, 'system', 'u1', '2026-12-01T09:00:00Z'), ('v2', 2, 'a1', 'staff', 'x', 'handover', 'u1', '2026-12-04T09:00:00Z'), ('v3', 3, 'a1', 'stock_location', NULL, 'return', 'ghost', '2026-12-05T09:00:00Z')`);
    const history = selectAssetHistory(run(assetHistoryQuery('a1')));
    expect(history.map((entry) => entry.kind)).toEqual(['stateChanged', 'label', 'moved', 'moved', 'updated', 'moved', 'created']);
    expect(history[0]).toMatchObject({ kind: 'stateChanged', from: 'available', to: 'lost', actorName: 'Ravi Kumar' });
    expect(history[2]).toMatchObject({ kind: 'moved', to: 'stock_location', actorName: null });
    const times = history.map((entry) => entry.occurredAt);
    expect(times).toEqual([...times].sort().reverse());
  });

  it('CTT-037: a movement written in the same instant as the created event reads above it, and no command writes history', () => {
    db.exec(`INSERT INTO asset_event VALUES ('e1', 1, 'asset', 'a1', 'asset_created', 'u1', '2026-12-01T09:00:00Z', NULL, NULL)`);
    db.exec(`INSERT INTO movement VALUES ('v1', 1, 'a1', 'stock_location', NULL, 'system', 'u1', '2026-12-01T09:00:00Z')`);
    expect(selectAssetHistory(run(assetHistoryQuery('a1'))).map((entry) => entry.kind)).toEqual(['moved', 'created']);
    expect(Object.keys(commandRegistry).filter((type) => /event|history|note|comment|log|movement/i.test(type))).toEqual([]);
  });

  it('CAT-037: the cost row is read from its own table and is simply absent when it did not sync', () => {
    expect(selectPurchaseCost(run(assetCostQuery('a1')))).toBeUndefined();
    db.exec(`INSERT INTO asset_financial VALUES ('f1', 'a1', 6200000)`);
    expect(selectPurchaseCost(run(assetCostQuery('a1')))).toBe(6200000);
  });
});

describe('asset actions (CAT-018, CAT-020, CAT-024)', () => {
  it('CAT-018: the actions follow the transition table', () => {
    expect(selectAssetActions('available')).toMatchObject({ retire: 'allowed', markLost: true, markFound: false });
    expect(selectAssetActions('out')).toMatchObject({ retire: 'blocked-out', markLost: true, markFound: false });
    expect(selectAssetActions('inspection')).toMatchObject({ retire: 'allowed', markLost: true });
    expect(selectAssetActions('repair')).toMatchObject({ retire: 'allowed', markLost: true });
    expect(selectAssetActions('lost')).toMatchObject({ retire: 'allowed', markLost: false, markFound: true });
    expect(selectAssetActions('retired')).toEqual({ retire: 'none', retireReasons: [], markLost: false, markFound: false });
  });

  it('CAT-020: a lost unit retires only as written off', () => {
    expect(selectAssetActions('lost').retireReasons).toEqual(['written_off']);
    expect(selectAssetActions('available').retireReasons).toEqual(['end_of_life', 'sold', 'written_off', 'unrepairable']);
  });

  it('CAT-024: a found unit goes back to out only if it was out before it was lost', () => {
    db.exec(`UPDATE asset_unit SET state = 'lost', state_before_lost = 'out' WHERE id = 'a2'`);
    db.exec(`UPDATE asset_unit SET state = 'lost', state_before_lost = 'available' WHERE id = 'a1'`);
    expect(selectAssetDetail(run(assetDetailQuery('a2')))?.foundTarget).toBe('out');
    expect(selectAssetDetail(run(assetDetailQuery('a1')))?.foundTarget).toBe('inspection');
    expect(selectAssetDetail(run(assetDetailQuery('a3')))?.foundTarget).toBeNull();
  });
});

describe('models (CAT-S04, CAT-S05)', () => {
  it('CAT-006: the list hides archived models by default, filters by category and counts units in SQL', () => {
    expect(selectModelList(run(modelListQuery())).map((model) => model.id)).toEqual(['m1']);
    expect(selectModelList(run(modelListQuery({ includeArchived: true }))).map((model) => model.id)).toEqual(['m1', 'm2']);
    expect(selectModelList(run(modelListQuery({ includeArchived: true, category: 'monitor' }))).map((model) => model.id)).toEqual(['m2']);
    const [first] = selectModelList(run(modelListQuery()));
    expect(first).toMatchObject({ unitCount: 3, accessoryCount: 2, archived: false });
  });

  it('CAT-004: the model detail carries specs, extra specs and required accessories', () => {
    expect(selectModelDetail(run(modelDetailQuery('m1')))).toMatchObject({ make: 'Dell', specs: { ram_gb: 16 }, requiredAccessories: [{ name: 'Charger', quantity: 1 }, { name: 'Bag', quantity: 1 }], rowVersion: 3 });
    expect(selectModelDetail(run(modelDetailQuery('nope')))).toBeUndefined();
  });

  it('CAT-S05: units by state for a model', () => {
    expect(selectModelStateCounts(run(modelStateCountsQuery('m1')))).toEqual([
      { state: 'available', total: 1 },
      { state: 'out', total: 1 },
      { state: 'retired', total: 1 },
    ]);
  });
});
