import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { assetListQuery, assetScanQuery, selectAssetByScanInput, selectAssetList } from '@gearlivo/sdk';
import type { AssetListFilters } from '@gearlivo/sdk';
import type { Client } from '../src/client.ts';
import { businessId, fleetSize, known, seedFleet } from '../src/fleet.ts';
import { percentile, report } from '../src/measure.ts';
import { watchOnce } from '../src/query.ts';
import { createOrg, openAdmin, signedInClient } from '../src/world.ts';

const stack = inject('stack');
const perf = process.env['PERF'] === '1';
const rounds = 40;

describe.skipIf(stack === null)('5,000-unit replica: scan and list queries (CTT-029, CTT-033, CTT-034)', () => {
  let admin: pg.Pool;
  let owner: Client;
  let orgId: string;
  let modelIds: string[] = [];

  beforeAll(async () => {
    if (stack === null) return;
    admin = openAdmin(stack);
    owner = await signedInClient({ stack, label: 'owner-fleet' });
    orgId = await createOrg(owner, 'Fleet Rentals');
    ({ modelIds } = await seedFleet(admin, orgId, owner.userId()));
    await owner.connect();
    await owner.waitFor(async () => (await owner.count('asset_unit')) === fleetSize && (await owner.count('movement')) > fleetSize, 240_000);
    await owner.adapter.disconnect();
  });

  afterAll(async () => {
    if (stack === null) return;
    await owner.close();
    await admin.end();
  });

  const scanCases: readonly (readonly [string, number])[] = [
    [`https://app.example.test/q/${known.publicCode}`, known.publicCodeUnit],
    [known.publicCode.toLowerCase(), known.publicCodeUnit],
    ['gl-000123', known.businessIdUnit],
    ['GL000123', known.businessIdUnit],
    ['7xk 2m91', known.serialUnit],
    ['ac-0007', known.tagUnit],
  ];

  it.each(scanCases)('CTT-029: %s opens the right unit offline', async (input, unit) => {
    expect(owner.adapter.status().getSnapshot().connected).toBe(false);
    const query = assetScanQuery(input);
    const { rows } = await watchOnce(owner.adapter, query);
    const result = selectAssetByScanInput(rows, input);
    expect(result.kind).toBe('found');
    expect(result.kind === 'found' ? result.asset.businessId : undefined).toBe(businessId(unit));
  });

  it.skipIf(!perf)('CTT-029: p95 of resolving the scan inputs on 5,000 units is under 300 ms', async () => {
    const samples: number[] = [];
    for (let round = 0; round < rounds; round += 1) {
      for (const [input] of scanCases) {
        const started = performance.now();
        const { rows } = await watchOnce(owner.adapter, assetScanQuery(input));
        selectAssetByScanInput(rows, input);
        samples.push(performance.now() - started);
      }
    }
    const p95 = percentile(samples, 95);
    report(`CTT-029 ${String(samples.length)} scans on ${String(fleetSize)} units: p50 ${percentile(samples, 50).toFixed(1)} ms, p95 ${p95.toFixed(1)} ms, max ${Math.max(...samples).toFixed(1)} ms (budget 300 ms)`);
    expect(p95).toBeLessThan(300);
  });

  function firstPage(): AssetListFilters {
    return { states: ['available', 'out'], category: 'laptop', modelId: modelIds[0] ?? '', sort: 'business_id', limit: 50, offset: 0 };
  }

  it('CTT-033: the list query with state, category and model filters, a sort and a cursor returns the first page', async () => {
    const { rows } = await watchOnce(owner.adapter, assetListQuery(firstPage()));
    const items = selectAssetList(rows);
    const { rows: expected } = await admin.query<{ business_id: string }>(
      `SELECT business_id FROM catalog.asset_unit WHERE org_id = $1 AND model_id = $2 AND state IN ('available', 'out') ORDER BY business_id LIMIT 50`,
      [orgId, modelIds[0]],
    );
    expect(items.map((item) => item.businessId)).toEqual(expected.map((row) => row.business_id));
    expect(items.length).toBeGreaterThan(10);
  });

  it('CTT-033: the query plan of the list query uses indexes', async () => {
    const query = assetListQuery(firstPage());
    const plan = await owner.adapter.getAll(`EXPLAIN QUERY PLAN ${query.sql}`, query.params);
    const details = plan.map((row) => String(row['detail']));
    report(`CTT-033 plan: ${details.join(' | ')}`);
    const scans = details.filter((detail) => detail.startsWith('SCAN ') && !/USING (COVERING )?INDEX/.test(detail));
    expect(scans).toEqual([]);
  });

  it.skipIf(!perf)('CTT-033: p95 of the first page on 5,000 units is under 100 ms', async () => {
    const samples: number[] = [];
    for (let round = 0; round < rounds * 3; round += 1) {
      const started = performance.now();
      const { rows } = await watchOnce(owner.adapter, assetListQuery(firstPage()));
      selectAssetList(rows);
      samples.push(performance.now() - started);
    }
    const p95 = percentile(samples, 95);
    report(`CTT-033 ${String(samples.length)} first pages on ${String(fleetSize)} units: p50 ${percentile(samples, 50).toFixed(1)} ms, p95 ${p95.toFixed(1)} ms, max ${Math.max(...samples).toFixed(1)} ms (budget 100 ms)`);
    expect(p95).toBeLessThan(100);
  });

  async function expectedIds(where: string, params: unknown[] = [], order = 'a.business_id', limit = 500): Promise<string[]> {
    const { rows } = await admin.query<{ business_id: string }>(
      `SELECT a.business_id FROM catalog.asset_unit a JOIN catalog.model m ON m.org_id = a.org_id AND m.id = a.model_id WHERE a.org_id = $1 AND ${where} ORDER BY ${order} LIMIT ${String(limit)}`,
      [orgId, ...params],
    );
    return rows.map((row) => row.business_id);
  }

  async function listed(filters: AssetListFilters): Promise<string[]> {
    const { rows } = await watchOnce(owner.adapter, assetListQuery({ limit: 500, ...filters }));
    return selectAssetList(rows).map((item) => item.businessId);
  }

  const allButRetired = ['available', 'out', 'inspection', 'repair', 'lost'] as const;

  it('CTT-034: each filter returns the expected set', async () => {
    const today = (await admin.query<{ d: string }>('SELECT current_date::text AS d')).rows[0]?.d ?? '';
    const windowEnd = async (days: number): Promise<string> => (await admin.query<{ d: string }>('SELECT (current_date + $1::int)::text AS d', [days])).rows[0]?.d ?? '';
    expect(await listed({ states: ['inspection'] })).toEqual(await expectedIds(`a.state = 'inspection'`));
    expect(await listed({ states: ['repair', 'lost'] })).toEqual(await expectedIds(`a.state IN ('repair', 'lost')`));
    expect(await listed({ category: 'monitor' })).toEqual(await expectedIds(`m.category = 'monitor'`));
    expect(await listed({ modelId: modelIds[3] ?? '' })).toEqual(await expectedIds(`a.model_id = $2`, [modelIds[3]]));
    expect(await listed({ grade: 'B' })).toEqual(await expectedIds(`a.condition_grade = 'B'`));
    expect(await listed({ custodianType: 'recipient' })).toEqual(
      await expectedIds(`(SELECT mv.to_custody_type FROM catalog.movement mv WHERE mv.org_id = a.org_id AND mv.asset_id = a.id ORDER BY mv.seq DESC LIMIT 1) = 'recipient'`),
    );
    expect(await listed({ custodianType: 'stock_location' })).toEqual(
      await expectedIds(`(SELECT mv.to_custody_type FROM catalog.movement mv WHERE mv.org_id = a.org_id AND mv.asset_id = a.id ORDER BY mv.seq DESC LIMIT 1) = 'stock_location'`),
    );
    for (const days of [30, 60, 90]) {
      const to = await windowEnd(days);
      expect(await listed({ warrantyEndBetween: { from: today, to } }), `warranty ${String(days)}`).toEqual(await expectedIds(`a.warranty_end BETWEEN $2::date AND $3::date`, [today, to]));
    }
  });

  it('CTT-034: retired units stay out until the caller asks for them', async () => {
    const hidden = await listed({ states: [...allButRetired] });
    expect(hidden).toEqual(await expectedIds(`a.state <> 'retired'`));
    const shown = await listed({ states: [...allButRetired, 'retired'], limit: 500 });
    expect(shown).toEqual(await expectedIds(`true`));
    const retired = await expectedIds(`a.state = 'retired'`);
    expect(retired.length).toBeGreaterThan(0);
    for (const id of retired.slice(0, 20)) expect(hidden).not.toContain(id);
  });

  interface SearchRow {
    business_id: string;
    serial: string | null;
    name: string;
    make: string;
  }

  async function expectedSearch(text: string): Promise<string[]> {
    const { rows } = await admin.query<SearchRow>(
      `SELECT a.business_id, a.serial, m.name, m.make FROM catalog.asset_unit a JOIN catalog.model m ON m.org_id = a.org_id AND m.id = a.model_id WHERE a.org_id = $1 ORDER BY a.business_id`,
      [orgId],
    );
    const needle = text.trim().toLowerCase();
    const suffixAllowed = Array.from(needle).length >= 3;
    return rows
      .filter((row) => {
        const serial = (row.serial ?? '').toLowerCase();
        return (
          row.business_id.toLowerCase().startsWith(needle) ||
          serial.startsWith(needle) ||
          (suffixAllowed && serial.endsWith(needle)) ||
          row.name.toLowerCase().includes(needle) ||
          row.make.toLowerCase().includes(needle)
        );
      })
      .map((row) => row.business_id)
      .slice(0, 500);
  }

  it.each(['GL-0001', 'SN0012', '999', '499', 'thinkpad', 'lenovo', 'elitedesk 800', 'Latitude 7440'])('CTT-034: search %s returns the expected set', async (text) => {
    const expected = await expectedSearch(text);
    expect(expected.length).toBeGreaterThan(0);
    expect(await listed({ search: text })).toEqual(expected);
  });

  it('CTT-034: a 2-character search returns no serial suffix hits', async () => {
    const suffixOnly = await expectedIds(`a.serial LIKE '%99' AND a.serial NOT LIKE '99%' AND a.business_id NOT LIKE '99%' AND m.name NOT ILIKE '%99%' AND m.make NOT ILIKE '%99%'`);
    expect(suffixOnly.length).toBeGreaterThan(0);
    const found = await listed({ search: '99' });
    for (const id of suffixOnly) expect(found).not.toContain(id);
    expect(found).toEqual(await expectedSearch('99'));
  });

  const sorts: readonly (readonly [string, AssetListFilters, string])[] = [
    ['business_id asc', { sort: 'business_id', direction: 'asc' }, 'a.business_id'],
    ['business_id desc', { sort: 'business_id', direction: 'desc' }, 'a.business_id DESC'],
    ['model asc', { sort: 'model', direction: 'asc' }, `lower(m.name) COLLATE "C", a.business_id`],
    ['state asc', { sort: 'state', direction: 'asc' }, `a.state COLLATE "C", a.business_id`],
    ['warranty_end asc', { sort: 'warranty_end', direction: 'asc' }, 'a.warranty_end ASC NULLS LAST, a.business_id'],
    ['updated_at desc', { sort: 'updated_at', direction: 'desc' }, 'a.updated_at DESC'],
  ];

  it.each(sorts)('CTT-034: sort %s orders correctly, and the next page continues it', async (_name, filters, order) => {
    const first = await listed({ ...filters, limit: 100, offset: 0 });
    const second = await listed({ ...filters, limit: 100, offset: 100 });
    const expected = await expectedIds('true', [], order, 200);
    expect([...first, ...second]).toEqual(expected);
  });
});
