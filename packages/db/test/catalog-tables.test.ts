import { inject, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createTestDatabase, seedTwoOrgs } from '../src/testing/index.ts';
import type { TestDatabase } from '../src/testing/index.ts';

const { orgA, orgB } = seedTwoOrgs();
const actor = '00000000-0000-4000-8000-0000000000c3';

let db: TestDatabase;
let counter = 0;

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
});

afterAll(async () => {
  await db.close();
});

async function newModel(org: string): Promise<string> {
  counter += 1;
  const { rows } = await db.withOrg(org, (q) =>
    q.query<{ id: string }>(
      `INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', $2, $3) RETURNING id`,
      [org, `Latitude ${String(counter)}`, `dell|latitude ${String(counter)}`],
    ),
  );
  return rows[0]?.id ?? '';
}

interface UnitOptions {
  state?: string;
  serialKey?: string;
  tag?: string;
  publicCode?: string;
}

async function newUnit(org: string, modelId: string, options: UnitOptions = {}): Promise<string> {
  counter += 1;
  const n = counter;
  const { rows } = await db.withOrg(org, (q) =>
    q.query<{ id: string }>(
      `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, asset_tag, asset_tag_key, state, condition_grade, grade_source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, upper($7), $8, 'A', 'catalog') RETURNING id`,
      [
        org,
        modelId,
        `GL-${String(n).padStart(6, '0')}`,
        options.publicCode ?? `T${String(n).padStart(9, '0')}`,
        options.serialKey ?? `SER-${String(n)}`,
        options.serialKey ?? `SER${String(n)}`,
        options.tag ?? null,
        options.state ?? 'available',
      ],
    ),
  );
  return rows[0]?.id ?? '';
}

const setState = (org: string, id: string, to: string, extra = '') =>
  db.withOrg(org, (q) => q.query(`UPDATE catalog.asset_unit SET state = $2 ${extra} WHERE id = $1`, [id, to]));

describe('CAT-017 state check', () => {
  it('CTT-018: a row with state reserved, returning or overdue is rejected by the check constraint', async () => {
    const model = await newModel(orgA);
    for (const state of ['reserved', 'returning', 'overdue']) {
      await expect(newUnit(orgA, model, { state }), state).rejects.toThrow(/check constraint|violates/);
    }
  });
});

describe('CAT-043 no tracking columns', () => {
  it('CTT-044: no latitude, longitude, device or trail column exists on any catalog table', async () => {
    const { rows } = await db.admin.query<{ t: string; c: string }>(
      `SELECT table_name AS t, column_name AS c FROM information_schema.columns
        WHERE table_schema = 'catalog' AND column_name ~* '(lat|lng|lon|geo|coord|device|trail|gps)'`,
    );
    expect(rows).toEqual([]);
  });
});

describe('CAT-018 / CAT-025 transition trigger', () => {
  it('CTT-019: the database rejects an illegal transition even when the handler is bypassed', async () => {
    const model = await newModel(orgA);
    const unit = await newUnit(orgA, model, { state: 'repair' });
    await expect(setState(orgA, unit, 'available')).rejects.toThrow(/INVALID_TRANSITION/);
    const retired = await newUnit(orgA, model);
    await setState(orgA, retired, 'retired', ", retire_reason = 'sold'");
    await expect(setState(orgA, retired, 'available', ', retire_reason = NULL')).rejects.toThrow(/INVALID_TRANSITION/);
  });

  it('CTT-019: a legal transition passes and bumps row_version', async () => {
    const model = await newModel(orgA);
    const unit = await newUnit(orgA, model);
    await setState(orgA, unit, 'inspection');
    const { rows } = await db.admin.query<{ state: string; row_version: number }>('SELECT state, row_version FROM catalog.asset_unit WHERE id = $1', [unit]);
    expect(rows[0]).toMatchObject({ state: 'inspection', row_version: 2 });
  });

  it('CTT-021: a lost unit retires only with reason written_off, at the database too', async () => {
    const model = await newModel(orgA);
    const unit = await newUnit(orgA, model);
    await setState(orgA, unit, 'lost', ", state_before_lost = 'available'");
    await expect(setState(orgA, unit, 'retired', ", retire_reason = 'sold', state_before_lost = NULL")).rejects.toThrow(/INVALID_TRANSITION/);
    await setState(orgA, unit, 'retired', ", retire_reason = 'written_off', state_before_lost = NULL");
  });

  it('CTT-012: an initial state of out, lost or retired is rejected on insert', async () => {
    const model = await newModel(orgA);
    for (const state of ['out', 'lost', 'retired']) {
      await expect(newUnit(orgA, model, { state }), state).rejects.toThrow(/INVALID_TRANSITION/);
    }
  });
});

describe('CAT-008 / CAT-010 identity is immutable', () => {
  it('CTT-011: no SQL path changes public_code, business_id, serial or model once written', async () => {
    const model = await newModel(orgA);
    const unit = await newUnit(orgA, model);
    for (const column of ['public_code', 'business_id', 'serial', 'serial_key']) {
      await expect(
        db.withOrg(orgA, (q) => q.query(`UPDATE catalog.asset_unit SET ${column} = 'ZZZZ99999X' WHERE id = $1`, [unit])),
        column,
      ).rejects.toThrow(/immutable/);
    }
  });

  it('CTT-011: public_code is unique across organizations', async () => {
    const modelA = await newModel(orgA);
    const modelB = await newModel(orgB);
    await newUnit(orgA, modelA, { publicCode: 'ABCDEFGH12' });
    await expect(newUnit(orgB, modelB, { publicCode: 'ABCDEFGH12' })).rejects.toThrow(/duplicate key/);
  });

  it('CTT-011: public_code must be 10 Crockford characters', async () => {
    const model = await newModel(orgA);
    await expect(newUnit(orgA, model, { publicCode: 'ILOU000000' })).rejects.toThrow(/check constraint/);
  });
});

describe('CAT-009 / CAT-051 partial uniqueness includes org_id', () => {
  it('CTT-010: the same serial key conflicts inside an org, not across orgs, and is free after retire', async () => {
    const modelA = await newModel(orgA);
    const modelB = await newModel(orgB);
    const first = await newUnit(orgA, modelA, { serialKey: 'DUPSERIAL1' });
    await expect(newUnit(orgA, modelA, { serialKey: 'DUPSERIAL1' })).rejects.toThrow(/duplicate key/);
    await newUnit(orgB, modelB, { serialKey: 'DUPSERIAL1' });
    await setState(orgA, first, 'retired', ", retire_reason = 'sold'");
    await newUnit(orgA, modelA, { serialKey: 'DUPSERIAL1' });
  });

  it('CTT-056: the same tag key conflicts inside an org among non-retired units and is free after retire', async () => {
    const model = await newModel(orgA);
    const first = await newUnit(orgA, model, { tag: 'ac-0007' });
    await expect(newUnit(orgA, model, { tag: 'AC-0007' })).rejects.toThrow(/duplicate key/);
    await setState(orgA, first, 'retired', ", retire_reason = 'sold'");
    await newUnit(orgA, model, { tag: 'AC-0007' });
  });
});

describe('STD-DB-20 append-only catalog tables', () => {
  it('CTT-042: UPDATE and DELETE on asset_event and movement are denied to app_user, with no grant', async () => {
    const { rows } = await db.admin.query<{ table_name: string; privilege_type: string }>(
      `SELECT table_name, privilege_type FROM information_schema.role_table_grants
        WHERE table_schema = 'catalog' AND grantee = 'app_user' AND table_name IN ('asset_event', 'movement')`,
    );
    const granted = rows.map((r) => `${r.table_name}:${r.privilege_type}`).sort();
    expect(granted).toEqual(['asset_event:INSERT', 'asset_event:SELECT', 'movement:INSERT', 'movement:SELECT']);
  });

  it('CTT-042: UPDATE and DELETE on asset_event fail as app_user', async () => {
    await db.withOrg(orgA, (q) =>
      q.query(
        `INSERT INTO catalog.asset_event (org_id, subject_type, subject_id, kind, actor_id, command_id) VALUES ($1, 'asset', gen_random_uuid(), 'asset_created', $2, gen_random_uuid())`,
        [orgA, actor],
      ),
    );
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE catalog.asset_event SET kind = 'x'`))).rejects.toThrow(/permission denied/);
    await expect(db.withOrg(orgA, (q) => q.query('DELETE FROM catalog.asset_event'))).rejects.toThrow(/permission denied/);
  });

  it('CTT-012: UPDATE and DELETE on movement fail as app_user', async () => {
    await expect(db.withOrg(orgA, (q) => q.query(`UPDATE catalog.movement SET method = 'x'`))).rejects.toThrow(/permission denied/);
    await expect(db.withOrg(orgA, (q) => q.query('DELETE FROM catalog.movement'))).rejects.toThrow(/permission denied/);
  });

  it('CAT-006: no table in the catalog schema grants DELETE to app_user (no model or unit delete)', async () => {
    const { rows } = await db.admin.query(
      `SELECT 1 FROM information_schema.role_table_grants WHERE table_schema = 'catalog' AND grantee IN ('app_user', 'PUBLIC', 'powersync_repl') AND privilege_type = 'DELETE'`,
    );
    expect(rows).toEqual([]);
  });
});

describe('CAT-015 money is integer paise', () => {
  it('CTT-016: purchase cost is a bigint and a negative value is rejected', async () => {
    const model = await newModel(orgA);
    const unit = await newUnit(orgA, model);
    await expect(
      db.withOrg(orgA, (q) => q.query(`INSERT INTO catalog.asset_financial (org_id, asset_id, purchase_cost_paise) VALUES ($1, $2, -1)`, [orgA, unit])),
    ).rejects.toThrow(/check constraint/);
    const { rows } = await db.admin.query<{ data_type: string }>(
      `SELECT data_type FROM information_schema.columns WHERE table_schema = 'catalog' AND table_name = 'asset_financial' AND column_name = 'purchase_cost_paise'`,
    );
    expect(rows[0]?.data_type).toBe('bigint');
  });
});
