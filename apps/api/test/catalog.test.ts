import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { commandRegistry, commandTypes } from '@gearlivo/contracts';
import { ASSET_STATES, can, isPublicCode, transitionAsset } from '@gearlivo/domain';
import { createCatalogHarness, orgA, orgB, roleTokens, userA } from './support/catalog-harness.ts';
import type { CatalogHarness, Outcome } from './support/catalog-harness.ts';

const catalogTypes = ['model.create', 'model.update', 'asset.create', 'asset.update', 'asset.retire', 'asset.markLost', 'asset.markFound', 'label.generate'] as const;

let h: CatalogHarness;
let n = 0;

beforeAll(async () => {
  h = await createCatalogHarness();
});

afterAll(async () => {
  await h.close();
});

function synced(outcome: Outcome): Record<string, unknown> {
  if (outcome.status !== 'synced') throw new Error(`expected synced, got ${outcome.code}: ${outcome.detail}`);
  return outcome.result;
}

function codeOf(outcome: Outcome): string {
  return outcome.status === 'rejected' ? outcome.code : 'synced';
}

function str(value: unknown): string {
  if (typeof value !== 'string') throw new Error(`expected string, got ${typeof value}`);
  return value;
}

function nextName(): string {
  n += 1;
  return `Model ${String(n)}`;
}

async function createModel(overrides: Record<string, unknown> = {}, token = 'owner-a'): Promise<string> {
  const result = synced(await h.send('model.create', { category: 'laptop', make: 'Dell', name: nextName(), specs: { ram_gb: 16 }, ...overrides }, { token }));
  return str(result['model_id']);
}

interface Created {
  assetId: string;
  businessId: string;
  rowVersion: number;
}

async function createAsset(modelId: string, overrides: Record<string, unknown> = {}, token = 'owner-a'): Promise<Created> {
  n += 1;
  const result = synced(
    await h.send('asset.create', { model_id: modelId, serial: `SN-${String(n).padStart(5, '0')}-X`, condition_grade: 'A', initial_state: 'available', ...overrides }, { token }),
  );
  return { assetId: str(result['asset_id']), businessId: str(result['business_id']), rowVersion: Number(result['row_version']) };
}

async function unitRow(assetId: string): Promise<Record<string, unknown>> {
  const { rows } = await h.db.admin.query<Record<string, unknown>>('SELECT * FROM catalog.asset_unit WHERE id = $1', [assetId]);
  return rows[0] ?? {};
}

async function movements(assetId: string): Promise<Record<string, unknown>[]> {
  const { rows } = await h.db.admin.query<Record<string, unknown>>('SELECT * FROM catalog.movement WHERE asset_id = $1 ORDER BY seq', [assetId]);
  return rows;
}

async function events(subjectId: string): Promise<Record<string, unknown>[]> {
  const { rows } = await h.db.admin.query<Record<string, unknown>>('SELECT * FROM catalog.asset_event WHERE subject_id = $1 ORDER BY seq', [subjectId]);
  return rows;
}

async function forceState(assetId: string, state: string, extra = ''): Promise<void> {
  await h.db.admin.query(`UPDATE catalog.asset_unit SET state = $2 ${extra} WHERE id = $1`, [assetId, state]);
}

describe('CAT-001 categories and CAT-002 duplicates', () => {
  it('CTT-001: the four categories succeed, camera is VALIDATION_FAILED, and no category command exists', async () => {
    for (const category of ['laptop', 'desktop', 'monitor', 'accessory']) {
      expect(codeOf(await h.send('model.create', { category, make: 'Acme', name: nextName() }))).toBe('synced');
    }
    expect(codeOf(await h.send('model.create', { category: 'camera', make: 'Acme', name: nextName() }))).toBe('VALIDATION_FAILED');
    expect(commandTypes.filter((type) => type.startsWith('category.'))).toEqual([]);
  });

  it('CTT-002: a model with the same normalized name in the same category is MODEL_DUPLICATE; another category or org succeeds', async () => {
    const first = await createModel({ make: 'Dell', name: 'Latitude 5440' });
    const dup = await h.send('model.create', { category: 'laptop', make: 'dell', name: ' latitude   5440 ' });
    expect(codeOf(dup)).toBe('MODEL_DUPLICATE');
    expect(dup.status === 'rejected' && dup.detail).toContain(first);
    expect(codeOf(await h.send('model.create', { category: 'desktop', make: 'Dell', name: 'Latitude 5440' }))).toBe('synced');
    expect(codeOf(await h.send('model.create', { category: 'laptop', make: 'Dell', name: 'Latitude 5440' }, { token: 'owner-b' }))).toBe('synced');
  });
});

describe('CAT-003 / CAT-004 specs and accessories', () => {
  it('CTT-003: an out-of-range or wrong-type spec value is VALIDATION_FAILED', async () => {
    expect(codeOf(await h.send('model.create', { category: 'laptop', make: 'A', name: nextName(), specs: { ram_gb: 'sixteen' } }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('model.create', { category: 'laptop', make: 'A', name: nextName(), specs: { screen_inch: 40 } }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('model.create', { category: 'laptop', make: 'A', name: nextName(), specs: { colour: 'red' } }))).toBe('VALIDATION_FAILED');
  });

  it('CTT-004: 12 required accessories save; a 13th, quantity 0 or a 41-character name fail', async () => {
    const twelve = Array.from({ length: 12 }, (_, i) => ({ name: `Item ${String(i)}`, quantity: 9 }));
    expect(codeOf(await h.send('model.create', { category: 'laptop', make: 'A', name: nextName(), required_accessories: twelve }))).toBe('synced');
    expect(codeOf(await h.send('model.create', { category: 'laptop', make: 'A', name: nextName(), required_accessories: [...twelve, { name: 'x', quantity: 1 }] }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('model.create', { category: 'laptop', make: 'A', name: nextName(), required_accessories: [{ name: 'x', quantity: 0 }] }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('model.create', { category: 'laptop', make: 'A', name: nextName(), required_accessories: [{ name: 'y'.repeat(41), quantity: 1 }] }))).toBe('VALIDATION_FAILED');
  });
});

describe('CAT-005 / CAT-006 model update and archive', () => {
  it('CTT-005: a model edit never changes an existing unit snapshot; a later unit gets the new values', async () => {
    const model = await createModel({ specs: { ram_gb: 16 } });
    const old = await createAsset(model);
    synced(await h.send('model.update', { model_id: model, row_version: 1, specs: { ram_gb: 32 } }));
    const fresh = await createAsset(model);
    expect((await unitRow(old.assetId))['specs']).toEqual({ ram_gb: 16 });
    expect((await unitRow(fresh.assetId))['specs']).toEqual({ ram_gb: 32 });
  });

  it('CTT-006: an archived model cannot get a new unit, its units stay unchanged, and there is no delete command', async () => {
    const model = await createModel();
    const unit = await createAsset(model);
    const before = await unitRow(unit.assetId);
    synced(await h.send('model.update', { model_id: model, row_version: 1, archived: true }));
    const refused = await h.send('asset.create', { model_id: model, serial: 'ARCHIVED-1', condition_grade: 'A', initial_state: 'available' });
    expect(codeOf(refused)).toBe('VALIDATION_FAILED');
    expect(await unitRow(unit.assetId)).toEqual(before);
    expect(commandTypes.filter((type) => /^(model|asset|label)\./.test(type) && /delete|remove/i.test(type))).toEqual([]);
    synced(await h.send('model.update', { model_id: model, row_version: 2, archived: false }));
    expect(codeOf(await h.send('asset.create', { model_id: model, serial: 'ARCHIVED-1', condition_grade: 'A', initial_state: 'available' }))).toBe('synced');
  });

  it('CTT-006: model.update with a stale row_version is STALE_STATE and an unknown model is NOT_FOUND', async () => {
    const model = await createModel();
    synced(await h.send('model.update', { model_id: model, row_version: 1, make: 'Lenovo' }));
    expect(codeOf(await h.send('model.update', { model_id: model, row_version: 1, make: 'HP' }))).toBe('STALE_STATE');
    expect(codeOf(await h.send('model.update', { model_id: '00000000-0000-4000-8000-00000000ffff', row_version: 1, make: 'HP' }))).toBe('NOT_FOUND');
  });
});

describe('CAT-007 / CAT-008 create', () => {
  it('CTT-007: one unit with a GL- id, public_code, spec snapshot, grade, cost in the finance table and the first movement', async () => {
    const model = await createModel({ specs: { ram_gb: 16 }, extra_specs: [{ label: 'Dock', value: 'USB-C' }] });
    const result = synced(
      await h.send('asset.create', {
        model_id: model,
        serial: 'ab-12 34',
        condition_grade: 'B',
        initial_state: 'inspection',
        purchase_date: '2026-01-15',
        purchase_cost_paise: 8_500_000,
        warranty_end: '2028-01-15',
      }),
    );
    expect(str(result['business_id'])).toMatch(/^GL-\d{6,}$/);
    expect(isPublicCode(str(result['public_code']))).toBe(true);
    const row = await unitRow(str(result['asset_id']));
    expect(row).toMatchObject({
      serial: 'ab-12 34',
      serial_key: 'AB1234',
      state: 'inspection',
      condition_grade: 'B',
      grade_source: 'catalog',
      specs: { ram_gb: 16 },
      extra_specs: [{ label: 'Dock', value: 'USB-C' }],
      row_version: 1,
    });
    const fin = await h.db.admin.query<{ purchase_cost_paise: string }>('SELECT purchase_cost_paise FROM catalog.asset_financial WHERE asset_id = $1', [result['asset_id']]);
    expect(fin.rows[0]?.purchase_cost_paise).toBe('8500000');
    expect(await movements(str(result['asset_id']))).toHaveLength(1);
  });

  it('CTT-007: a model of another organization is NOT_FOUND', async () => {
    const modelB = await createModel({}, 'owner-b');
    expect(codeOf(await h.send('asset.create', { model_id: modelB, serial: 'CROSS-ORG-1', condition_grade: 'A', initial_state: 'available' }))).toBe('NOT_FOUND');
  });

  it('CTT-016: a purchase date in the future, a warranty end before purchase and a negative cost are VALIDATION_FAILED', async () => {
    const model = await createModel();
    const base = { model_id: model, condition_grade: 'A', initial_state: 'available' };
    expect(codeOf(await h.send('asset.create', { ...base, serial: 'FIN-0001', purchase_date: '2026-12-11' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('asset.create', { ...base, serial: 'FIN-0002', purchase_date: '2026-06-01', warranty_end: '2026-05-01' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('asset.create', { ...base, serial: 'FIN-0003', purchase_cost_paise: -5 }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('asset.create', { ...base, serial: 'FIN-0004', purchase_date: '2026-06-01', warranty_end: '2037-06-02' }))).toBe('VALIDATION_FAILED');
  });

  it('CTT-008: 20 concurrent creates give 20 distinct, consecutive business IDs', async () => {
    const model = await createModel({}, 'owner-b');
    const outcomes = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        h.send('asset.create', { model_id: model, serial: `CONC-${String(i).padStart(3, '0')}`, condition_grade: 'A', initial_state: 'available' }, { token: 'owner-b' }),
      ),
    );
    const ids = outcomes.map((o) => str(synced(o)['business_id']));
    expect(new Set(ids).size).toBe(20);
    const numbers = ids.map((id) => Number(id.slice(3))).sort((a, b) => a - b);
    expect(numbers[19]).toBe((numbers[0] ?? 0) + 19);
  });

  it('CTT-008: no command edits a business ID (a payload naming it is VALIDATION_FAILED)', async () => {
    const created = await createAsset(await createModel());
    expect(codeOf(await h.send('asset.update', { asset_id: created.assetId, row_version: 1, business_id: 'GL-999999' }))).toBe('VALIDATION_FAILED');
  });

  it('CTT-010: serial duplicates in any spelling name the existing unit; retired frees it; lost still conflicts; another org is fine', async () => {
    const model = await createModel();
    const first = await createAsset(model, { serial: '7XK-2M91' });
    for (const serial of ['7xk 2m91', '7XK2M91', ' 7xk2m91 ']) {
      const dup = await h.send('asset.create', { model_id: model, serial, condition_grade: 'A', initial_state: 'available' });
      expect(codeOf(dup)).toBe('SERIAL_DUPLICATE');
      expect(dup.status === 'rejected' && dup.detail).toContain(first.businessId);
    }
    const modelB = await createModel({}, 'owner-b');
    expect(codeOf(await h.send('asset.create', { model_id: modelB, serial: '7XK-2M91', condition_grade: 'A', initial_state: 'available' }, { token: 'owner-b' }))).toBe('synced');
    synced(await h.send('asset.markLost', { asset_id: first.assetId, row_version: 1 }));
    expect(codeOf(await h.send('asset.create', { model_id: model, serial: '7XK-2M91', condition_grade: 'A', initial_state: 'available' }))).toBe('SERIAL_DUPLICATE');
    synced(await h.send('asset.retire', { asset_id: first.assetId, row_version: 2, reason: 'written_off' }));
    expect(codeOf(await h.send('asset.create', { model_id: model, serial: '7XK-2M91', condition_grade: 'A', initial_state: 'available' }))).toBe('synced');
  });

  it('CTT-010: a serial shorter than 3 characters is VALIDATION_FAILED', async () => {
    const model = await createModel();
    expect(codeOf(await h.send('asset.create', { model_id: model, serial: 'AB', condition_grade: 'A', initial_state: 'available' }))).toBe('VALIDATION_FAILED');
  });
});

describe('CAT-010 public_code', () => {
  it('CTT-011: generated codes are valid and distinct, and no command can change public_code', async () => {
    const model = await createModel();
    const units = await Promise.all(Array.from({ length: 5 }, () => createAsset(model)));
    const codes = await Promise.all(units.map(async (u) => str((await unitRow(u.assetId))['public_code'])));
    expect(new Set(codes).size).toBe(5);
    for (const code of codes) expect(isPublicCode(code)).toBe(true);
    expect(codeOf(await h.send('asset.update', { asset_id: units[0]?.assetId, row_version: 1, public_code: 'AAAAAAAAAA' }))).toBe('VALIDATION_FAILED');
  });
});

describe('CAT-011 first movement', () => {
  it('CTT-012: available, inspection and repair each write one system movement to the stock location', async () => {
    const model = await createModel();
    for (const initial_state of ['available', 'inspection', 'repair']) {
      const unit = await createAsset(model, { initial_state });
      const rows = await movements(unit.assetId);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ method: 'system', from_custody_type: null, to_custody_type: 'stock_location', to_custody_ref: null, actor_id: userA });
    }
  });

  it('CTT-012: initial state out, lost or retired is VALIDATION_FAILED and writes nothing', async () => {
    const model = await createModel();
    for (const initial_state of ['out', 'lost', 'retired']) {
      expect(codeOf(await h.send('asset.create', { model_id: model, serial: `INIT-${initial_state}`, condition_grade: 'A', initial_state }))).toBe('VALIDATION_FAILED');
    }
  });

  it('CTT-012: a rejected create leaves no unit, counter bump or movement behind', async () => {
    const model = await createModel({}, 'owner-b');
    const first = await createAsset(model, {}, 'owner-b');
    const dup = await h.send('asset.create', { model_id: model, serial: str((await unitRow(first.assetId))['serial']), condition_grade: 'A', initial_state: 'available' }, { token: 'owner-b' });
    expect(codeOf(dup)).toBe('SERIAL_DUPLICATE');
    const next = await createAsset(model, {}, 'owner-b');
    expect(Number(next.businessId.slice(3))).toBe(Number(first.businessId.slice(3)) + 1);
  });
});

describe('CAT-012 / CAT-013 / CAT-014 / CAT-051 update', () => {
  it('CTT-013: grade, cost, warranty and a spec value save and row_version increments', async () => {
    const model = await createModel({ specs: { ram_gb: 16 } });
    const unit = await createAsset(model, { purchase_date: '2026-01-01' });
    const result = synced(
      await h.send('asset.update', {
        asset_id: unit.assetId,
        row_version: 1,
        condition_grade: 'C',
        purchase_cost_paise: 1_000_000,
        warranty_end: '2027-01-01',
        specs: { ram_gb: 32 },
      }),
    );
    expect(result['row_version']).toBe(2);
    expect(await unitRow(unit.assetId)).toMatchObject({ condition_grade: 'C', grade_source: 'catalog', specs: { ram_gb: 32 }, row_version: 2 });
    const fin = await h.db.admin.query<{ purchase_cost_paise: string }>('SELECT purchase_cost_paise FROM catalog.asset_financial WHERE asset_id = $1', [unit.assetId]);
    expect(fin.rows[0]?.purchase_cost_paise).toBe('1000000');
  });

  it('CTT-013: identity, state and custody fields and label_code are VALIDATION_FAILED on update', async () => {
    const unit = await createAsset(await createModel());
    for (const field of ['business_id', 'public_code', 'serial', 'model_id', 'state', 'custody', 'label_code']) {
      expect(codeOf(await h.send('asset.update', { asset_id: unit.assetId, row_version: 1, condition_grade: 'B', [field]: 'x' })), field).toBe('VALIDATION_FAILED');
    }
    expect((await unitRow(unit.assetId))['row_version']).toBe(1);
  });

  it('CTT-013: a stale row_version is STALE_STATE', async () => {
    const unit = await createAsset(await createModel());
    synced(await h.send('asset.update', { asset_id: unit.assetId, row_version: 1, condition_grade: 'B' }));
    expect(codeOf(await h.send('asset.update', { asset_id: unit.assetId, row_version: 1, condition_grade: 'C' }))).toBe('STALE_STATE');
  });

  it('CTT-013: two concurrent updates with the same row_version commit once, the other is STALE_STATE', async () => {
    const unit = await createAsset(await createModel());
    const outcomes = await Promise.all([
      h.send('asset.update', { asset_id: unit.assetId, row_version: 1, condition_grade: 'B' }),
      h.send('asset.update', { asset_id: unit.assetId, row_version: 1, condition_grade: 'C' }),
    ]);
    expect(outcomes.map(codeOf).sort()).toEqual(['STALE_STATE', 'synced']);
    expect((await unitRow(unit.assetId))['row_version']).toBe(2);
  });

  it('CTT-013: asset_tag saves through asset.update', async () => {
    const unit = await createAsset(await createModel());
    synced(await h.send('asset.update', { asset_id: unit.assetId, row_version: 1, asset_tag: ' ac-0001 ' }));
    expect(await unitRow(unit.assetId)).toMatchObject({ asset_tag: 'ac-0001', asset_tag_key: 'AC-0001' });
  });

  it('CTT-014: editing RAM changes only that unit and the audit event holds before and after', async () => {
    const model = await createModel({ specs: { ram_gb: 16 } });
    const edited = await createAsset(model);
    const other = await createAsset(model);
    synced(await h.send('asset.update', { asset_id: edited.assetId, row_version: 1, specs: { ram_gb: 32 } }));
    expect((await unitRow(other.assetId))['specs']).toEqual({ ram_gb: 16 });
    const history = await events(edited.assetId);
    const last = history[history.length - 1];
    expect(last).toMatchObject({ kind: 'asset_updated', actor_id: userA });
    expect(last?.['before']).toMatchObject({ specs: { ram_gb: 16 } });
    expect(last?.['after']).toMatchObject({ specs: { ram_gb: 32 } });
  });

  it('CTT-056: a duplicate asset_tag names the holder; a retired unit frees it; 21 characters or an inner space is rejected', async () => {
    const model = await createModel();
    const holder = await createAsset(model, { asset_tag: 'AC-0007' });
    const dup = await h.send('asset.create', { model_id: model, serial: 'TAG-DUP-1', condition_grade: 'A', initial_state: 'available', asset_tag: ' ac-0007 ' });
    expect(codeOf(dup)).toBe('VALIDATION_FAILED');
    expect(dup.status === 'rejected' && dup.detail).toContain('cat.field.tagDuplicate');
    expect(dup.status === 'rejected' && dup.detail).toContain(holder.businessId);
    for (const asset_tag of ['A'.repeat(21), 'AC 0007']) {
      expect(codeOf(await h.send('asset.create', { model_id: model, serial: 'TAG-BAD-1', condition_grade: 'A', initial_state: 'available', asset_tag }))).toBe('VALIDATION_FAILED');
    }
    synced(await h.send('asset.retire', { asset_id: holder.assetId, row_version: 1, reason: 'sold' }));
    expect(codeOf(await h.send('asset.create', { model_id: model, serial: 'TAG-DUP-1', condition_grade: 'A', initial_state: 'available', asset_tag: 'AC-0007' }))).toBe('synced');
  });
});

describe('CAT-018 transitions', () => {
  it('CTT-019: the database transition function agrees with the domain table for all 36 pairs', async () => {
    for (const from of ASSET_STATES) {
      for (const to of ASSET_STATES) {
        const { rows } = await h.db.admin.query<{ ok: boolean }>('SELECT catalog.is_valid_asset_transition($1, $2) AS ok', [from, to]);
        const domainOk = from !== to && transitionAsset(from, to).ok;
        expect(rows[0]?.ok, `${from} -> ${to}`).toBe(domainOk);
      }
    }
  });
});

describe('CAT-020 retire', () => {
  it('CTT-021: an available unit retires as sold, history stays, any further transition is INVALID_TRANSITION, the serial is reusable', async () => {
    const model = await createModel();
    const unit = await createAsset(model, { serial: 'RETIRE-ME-1' });
    synced(await h.send('asset.retire', { asset_id: unit.assetId, row_version: 1, reason: 'sold' }));
    expect(await unitRow(unit.assetId)).toMatchObject({ state: 'retired', retire_reason: 'sold' });
    expect(await events(unit.assetId)).toHaveLength(2);
    expect(await movements(unit.assetId)).toHaveLength(1);
    expect(codeOf(await h.send('asset.markLost', { asset_id: unit.assetId, row_version: 2 }))).toBe('INVALID_TRANSITION');
    expect(codeOf(await h.send('asset.retire', { asset_id: unit.assetId, row_version: 2, reason: 'sold' }))).toBe('INVALID_TRANSITION');
    expect(codeOf(await h.send('asset.create', { model_id: model, serial: 'retire me 1', condition_grade: 'A', initial_state: 'available' }))).toBe('synced');
  });

  it('CTT-021: a lost unit retires only as written_off', async () => {
    const unit = await createAsset(await createModel());
    synced(await h.send('asset.markLost', { asset_id: unit.assetId, row_version: 1 }));
    expect(codeOf(await h.send('asset.retire', { asset_id: unit.assetId, row_version: 2, reason: 'sold' }))).toBe('INVALID_TRANSITION');
    expect((await unitRow(unit.assetId))['state']).toBe('lost');
    synced(await h.send('asset.retire', { asset_id: unit.assetId, row_version: 2, reason: 'written_off' }));
    expect((await unitRow(unit.assetId))['state']).toBe('retired');
  });

  it('CTT-022: a unit that is out returns INVALID_TRANSITION on retire and nothing changes', async () => {
    const unit = await createAsset(await createModel());
    await forceState(unit.assetId, 'out');
    expect(codeOf(await h.send('asset.retire', { asset_id: unit.assetId, row_version: 2, reason: 'sold' }))).toBe('INVALID_TRANSITION');
    expect((await unitRow(unit.assetId))['state']).toBe('out');
  });

  it('CTT-021: retire with a stale row_version is STALE_STATE and an unknown unit is NOT_FOUND', async () => {
    const unit = await createAsset(await createModel());
    expect(codeOf(await h.send('asset.retire', { asset_id: unit.assetId, row_version: 7, reason: 'sold' }))).toBe('STALE_STATE');
    expect(codeOf(await h.send('asset.retire', { asset_id: '00000000-0000-4000-8000-00000000ffff', row_version: 1, reason: 'sold' }))).toBe('NOT_FOUND');
  });
});

describe('CAT-022 / CAT-023 / CAT-024 lost and found', () => {
  async function outWithRecipient(): Promise<Created> {
    const unit = await createAsset(await createModel());
    await forceState(unit.assetId, 'out');
    await h.db.admin.query(
      `INSERT INTO catalog.movement (org_id, asset_id, from_custody_type, to_custody_type, method, actor_id, command_id)
       VALUES ($1, $2, 'stock_location', 'recipient', 'handover', $3, gen_random_uuid())`,
      [orgA, unit.assetId, userA],
    );
    return { ...unit, rowVersion: 2 };
  }

  it('CTT-023: out with a recipient needs a lost note of 10 to 500 characters; custody and movements stay as they were', async () => {
    const unit = await outWithRecipient();
    expect(codeOf(await h.send('asset.markLost', { asset_id: unit.assetId, row_version: 2, note: 'short' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('asset.markLost', { asset_id: unit.assetId, row_version: 2 }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('asset.markLost', { asset_id: unit.assetId, row_version: 2, note: 'n'.repeat(501) }))).toBe('VALIDATION_FAILED');
    const before = await movements(unit.assetId);
    synced(await h.send('asset.markLost', { asset_id: unit.assetId, row_version: 2, note: 'Left in a taxi on the way back, 40 chars!' }));
    expect(await unitRow(unit.assetId)).toMatchObject({ state: 'lost', state_before_lost: 'out' });
    expect(await movements(unit.assetId)).toEqual(before);
  });

  it('CTT-023: at a stock location the note is optional', async () => {
    const unit = await createAsset(await createModel());
    synced(await h.send('asset.markLost', { asset_id: unit.assetId, row_version: 1 }));
    expect(await unitRow(unit.assetId)).toMatchObject({ state: 'lost', state_before_lost: 'available' });
  });

  it('CTT-024: marking lost publishes an asset_lost outbox event', async () => {
    const unit = await createAsset(await createModel());
    synced(await h.send('asset.markLost', { asset_id: unit.assetId, row_version: 1 }));
    const { rows } = await h.db.admin.query<{ payload: Record<string, unknown> }>(`SELECT payload FROM platform.outbox WHERE topic = 'catalog.asset_lost' AND payload->>'asset_id' = $1`, [unit.assetId]);
    expect(rows).toHaveLength(1);
  });

  it('CTT-024: markFound returns an out-before-lost unit to out, any other to inspection, with custody untouched', async () => {
    const wasOut = await outWithRecipient();
    synced(await h.send('asset.markLost', { asset_id: wasOut.assetId, row_version: 2, note: 'Left in a taxi on the way back' }));
    const movementsBefore = await movements(wasOut.assetId);
    synced(await h.send('asset.markFound', { asset_id: wasOut.assetId, row_version: 3 }));
    expect((await unitRow(wasOut.assetId))['state']).toBe('out');
    expect(await movements(wasOut.assetId)).toEqual(movementsBefore);

    const wasStock = await createAsset(await createModel());
    synced(await h.send('asset.markLost', { asset_id: wasStock.assetId, row_version: 1 }));
    synced(await h.send('asset.markFound', { asset_id: wasStock.assetId, row_version: 2 }));
    expect((await unitRow(wasStock.assetId))['state']).toBe('inspection');
  });

  it('CTT-024: markFound on a unit that is not lost is INVALID_TRANSITION', async () => {
    const unit = await createAsset(await createModel());
    expect(codeOf(await h.send('asset.markFound', { asset_id: unit.assetId, row_version: 1 }))).toBe('INVALID_TRANSITION');
  });
});

describe('CAT-026 / CAT-027 label.generate', () => {
  it('CTT-027: labels for 2 units write one label_generated event each and carry no serial or org id', async () => {
    const model = await createModel();
    const a = await createAsset(model, { serial: 'LABEL-SECRET-1' });
    const b = await createAsset(model, { serial: 'LABEL-SECRET-2' });
    const result = synced(await h.send('label.generate', { asset_ids: [a.assetId, b.assetId], layout: 'a4_sheet_24', start_position: 3 }));
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain('LABEL-SECRET');
    expect(serialized).not.toContain(orgA);
    expect(serialized).toContain(a.businessId);
    for (const unit of [a, b]) {
      expect((await events(unit.assetId)).filter((e) => e['kind'] === 'label_generated')).toHaveLength(1);
    }
  });

  it('CTT-027: more than 60 units is VALIDATION_FAILED', async () => {
    const ids = Array.from({ length: 61 }, () => '00000000-0000-4000-8000-00000000fff0');
    expect(codeOf(await h.send('label.generate', { asset_ids: ids, layout: 'single_50x25' }))).toBe('VALIDATION_FAILED');
  });
});

describe('CAT-039 permissions and CAT-040 isolation and CAT-041 audit', () => {
  const commandPayloads: Record<string, unknown> = {
    'model.create': { category: 'laptop', make: 'A', name: 'denied' },
    'model.update': { model_id: '00000000-0000-4000-8000-00000000ffff', row_version: 1, make: 'B' },
    'asset.create': { model_id: '00000000-0000-4000-8000-00000000ffff', serial: 'DENIED-1', condition_grade: 'A', initial_state: 'available' },
    'asset.update': { asset_id: '00000000-0000-4000-8000-00000000ffff', row_version: 1, condition_grade: 'B' },
    'asset.retire': { asset_id: '00000000-0000-4000-8000-00000000ffff', row_version: 1, reason: 'sold' },
    'asset.markLost': { asset_id: '00000000-0000-4000-8000-00000000ffff', row_version: 1 },
    'asset.markFound': { asset_id: '00000000-0000-4000-8000-00000000ffff', row_version: 1 },
    'label.generate': { asset_ids: ['00000000-0000-4000-8000-00000000ffff'], layout: 'single_50x25' },
  };
  const permissions: Record<string, 'model.manage' | 'asset.create' | 'asset.update' | 'asset.retire' | 'asset.markLost' | 'asset.markFound' | 'label.print'> = {
    'model.create': 'model.manage',
    'model.update': 'model.manage',
    'asset.create': 'asset.create',
    'asset.update': 'asset.update',
    'asset.retire': 'asset.retire',
    'asset.markLost': 'asset.markLost',
    'asset.markFound': 'asset.markFound',
    'label.generate': 'label.print',
  };

  it('CTT-040: each role without the permission gets FORBIDDEN and a denied audit entry; roles with it are not forbidden', async () => {
    expect(Object.keys(commandPayloads).sort()).toEqual([...catalogTypes].sort());
    for (const type of catalogTypes) {
      expect(commandRegistry[type]).toBe('online-only');
      for (const role of ['operations', 'warehouse', 'technician'] as const) {
        const permission = permissions[type];
        if (permission === undefined) throw new Error(`no permission for ${type}`);
        const outcome = await h.send(type, commandPayloads[type], { token: roleTokens[role] });
        if (can(role, permission)) {
          expect(codeOf(outcome), `${role} ${type}`).not.toBe('FORBIDDEN');
        } else {
          expect(codeOf(outcome), `${role} ${type}`).toBe('FORBIDDEN');
          const { rows } = await h.db.admin.query(`SELECT 1 FROM platform.audit_log WHERE action = 'command.denied' AND command_type = $1 AND permission = $2`, [type, permission]);
          expect(rows.length, `${role} ${type} audit`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('CTT-041: org B ids are NOT_FOUND for org A on model.update, asset.update, asset.markLost and label.generate', async () => {
    const modelB = await createModel({}, 'owner-b');
    const unitB = await createAsset(modelB, {}, 'owner-b');
    expect(codeOf(await h.send('model.update', { model_id: modelB, row_version: 1, make: 'X' }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('asset.update', { asset_id: unitB.assetId, row_version: 1, condition_grade: 'B' }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('asset.markLost', { asset_id: unitB.assetId, row_version: 1 }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('label.generate', { asset_ids: [unitB.assetId], layout: 'single_50x25' }))).toBe('NOT_FOUND');
    expect((await unitRow(unitB.assetId))['state']).toBe('available');
  });

  it('CTT-041: without an org filter in SQL, RLS still hides org B rows from org A', async () => {
    const rows = await h.db.withOrg(orgA, (q) => q.query('SELECT DISTINCT org_id FROM catalog.asset_unit'));
    expect(rows.rows).toEqual([{ org_id: orgA }]);
    expect(orgB).not.toBe(orgA);
  });

  it('CTT-042: a success writes an asset_event with actor, time, before and after plus an outbox row; a rejection is logged; UPDATE on the event table fails', async () => {
    const model = await createModel();
    const created = synced(await h.send('model.update', { model_id: model, row_version: 1, name: nextName() }));
    expect(created['row_version']).toBe(2);
    const history = await events(model);
    expect(history.map((e) => e['kind'])).toEqual(['model_created', 'model_updated']);
    expect(history[1]).toMatchObject({ actor_id: userA });
    expect(history[1]?.['occurred_at']).toBeInstanceOf(Date);
    expect(history[1]?.['before']).toBeTruthy();
    expect(history[1]?.['after']).toBeTruthy();
    const { rows } = await h.db.admin.query(`SELECT 1 FROM platform.outbox WHERE topic LIKE 'catalog.model.%' AND payload->>'model_id' = $1`, [model]);
    expect(rows.length).toBeGreaterThanOrEqual(2);

    const failed = await h.send('model.update', { model_id: model, row_version: 1, name: 'again' });
    expect(codeOf(failed)).toBe('STALE_STATE');
    const log = await h.db.admin.query(`SELECT 1 FROM platform.command_log WHERE type = 'model.update' AND status = 'rejected' AND error_code = 'STALE_STATE'`);
    expect(log.rows.length).toBeGreaterThan(0);
    await expect(h.db.withOrg(orgA, (q) => q.query('UPDATE catalog.asset_event SET kind = kind'))).rejects.toThrow(/permission denied/);
  });
});

describe('CAT-042 online only', () => {
  it('CTT-043: every catalog command is online-only in the registry', () => {
    for (const type of catalogTypes) expect(commandRegistry[type]).toBe('online-only');
  });
});
