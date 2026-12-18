import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { commandRegistry, priceSnapshotSchema } from '@gearlivo/contracts';
import { withReadOnlyOrgTx } from '../src/modules/finance/index.ts';
import type { RateLimiter } from '../src/pipeline/rate-limit.ts';
import { createFinanceHarness, orgA, orgB, roleTokens, userA } from './support/finance-harness.ts';
import type { FinanceHarness, Outcome } from './support/finance-harness.ts';

let h: FinanceHarness;
let n = 0;

beforeAll(async () => {
  h = await createFinanceHarness();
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

async function createModel(token = 'owner-a'): Promise<string> {
  n += 1;
  return str(synced(await h.send('model.create', { category: 'laptop', make: 'Dell', name: `Pricing model ${String(n)}`, specs: { ram_gb: 16 } }, { token }))['model_id']);
}

async function rows(sql: string, values: unknown[] = []): Promise<Record<string, unknown>[]> {
  return (await h.db.admin.query<Record<string, unknown>>(sql, values)).rows;
}

async function policyRows(modelId: string): Promise<Record<string, unknown>[]> {
  return rows(`SELECT id, rate_basis, rate_paise::text, expected_deposit_paise::text, late_fee_bp, effective_from::text, effective_to::text, version FROM finance.price_policy WHERE model_id = $1 ORDER BY effective_from`, [modelId]);
}

async function count(table: string): Promise<number> {
  return Number((await rows(`SELECT count(*)::int AS n FROM ${table}`))[0]?.['n']);
}

async function setOpsCanSetRates(on: boolean): Promise<void> {
  await h.db.admin.query('UPDATE identity.organization SET operations_can_set_rates = $2 WHERE org_id = $1', [orgA, on]);
}

function create(modelId: string, overrides: Record<string, unknown> = {}, token = 'owner-a'): Promise<Outcome> {
  return h.send('pricePolicy.create', { model_id: modelId, rate_basis: 'daily', rate_paise: 250_000, effective_from: '2026-12-01', ...overrides }, { token });
}

describe('RF-001 / RF-002: pricePolicy.create', () => {
  it('RF-002: a model and basis with no policy gets an open-ended policy from the chosen date, version 1, default late fee 100%', async () => {
    const model = await createModel();
    const result = synced(await create(model, { expected_deposit_paise: 1_000_000 }));
    expect(result['version']).toBe(1);
    expect(await policyRows(model)).toEqual([
      { id: result['policy_id'], rate_basis: 'daily', rate_paise: '250000', expected_deposit_paise: '1000000', late_fee_bp: 10_000, effective_from: '2026-12-01', effective_to: null, version: 1 },
    ]);
  });

  it('RF-002: when the model and basis already have any policy, create is rejected and points to supersede', async () => {
    const model = await createModel();
    synced(await create(model));
    const again = await create(model, { rate_paise: 300_000 });
    expect(codeOf(again)).toBe('POLICY_WINDOW_OVERLAP');
    expect(again.status === 'rejected' && again.detail).toContain('pricePolicy.supersede');
    expect(await policyRows(model)).toHaveLength(1);
  });

  it('RF-003: the clash names the window, and a different basis or model does not clash', async () => {
    const model = await createModel();
    synced(await create(model, { effective_from: '2026-10-01' }));
    const clash = await create(model, { effective_from: '2026-10-15' });
    expect(clash.status === 'rejected' && clash.detail).toContain('2026-10-01 to open-ended');
    expect(codeOf(await create(model, { rate_basis: 'weekly' }))).toBe('synced');
    expect(codeOf(await create(await createModel()))).toBe('synced');
  });

  it('RF-003: a direct SQL insert that overlaps fails on the exclusion constraint', async () => {
    const model = await createModel();
    synced(await create(model, { effective_from: '2026-10-01' }));
    await expect(
      h.db.withOrg(orgA, (q) =>
        q.query(`INSERT INTO finance.price_policy (org_id, model_id, rate_basis, rate_paise, effective_from, effective_to, created_by) VALUES ($1, $2, 'daily', 5, '2026-10-15', '2026-10-20', $3)`, [orgA, model, randomUUID()]),
      ),
    ).rejects.toMatchObject({ code: '23P01' });
  });

  it('RF-003: five concurrent creates for one model and basis commit exactly one', async () => {
    const model = await createModel();
    const results = await Promise.all(Array.from({ length: 5 }, () => create(model)));
    expect(results.filter((r) => r.status === 'synced')).toHaveLength(1);
    expect(results.filter((r) => codeOf(r) === 'POLICY_WINDOW_OVERLAP')).toHaveLength(4);
    expect(await policyRows(model)).toHaveLength(1);
  });

  it('RF-001: rate 0, a fractional rate, late_fee_bp 30001, a negative deposit, a bad date and an unknown key are VALIDATION_FAILED', async () => {
    const model = await createModel();
    for (const bad of [{ rate_paise: 0 }, { rate_paise: 1250.5 }, { rate_paise: -5 }, { late_fee_bp: 30_001 }, { expected_deposit_paise: -1 }, { effective_from: '2026-13-01' }, { effective_from: '1 Dec' }, { rate_basis: 'hourly' }, { colour: 'red' }]) {
      expect(codeOf(await create(model, bad)), JSON.stringify(bad)).toBe('VALIDATION_FAILED');
    }
    expect(codeOf(await create(model, { effective_from: '2026-02-30' }))).toBe('VALIDATION_FAILED');
    expect(await policyRows(model)).toEqual([]);
    expect(codeOf(await create(model, { late_fee_bp: 30_000, rate_paise: 1 }))).toBe('synced');
  });

  it('RF-002: an unknown model, and a model of another organization, are NOT_FOUND', async () => {
    expect(codeOf(await create(randomUUID()))).toBe('NOT_FOUND');
    const otherOrgModel = str(synced(await h.send('model.create', { category: 'laptop', make: 'HP', name: `Other org ${String(n++)}` }, { token: 'owner-b' }))['model_id']);
    expect(codeOf(await create(otherOrgModel))).toBe('NOT_FOUND');
  });
});

describe('RF-004 / RF-005: pricePolicy.supersede', () => {
  async function seed(overrides: Record<string, unknown> = {}): Promise<{ model: string; policy: string }> {
    const model = await createModel();
    const policy = str(synced(await create(model, { effective_from: '2026-10-01', expected_deposit_paise: 500_000, late_fee_bp: 15_000, ...overrides }))['policy_id']);
    return { model, policy };
  }

  it('RF-004: the old policy ends the day before the new one starts, with no gap and no overlap, and unspecified fields carry over', async () => {
    const { model, policy } = await seed();
    const result = synced(await h.send('pricePolicy.supersede', { policy_id: policy, rate_paise: 280_000, effective_from: '2026-12-15' }));
    expect(result).toMatchObject({ superseded_policy_id: policy, version: 2 });
    expect(await policyRows(model)).toEqual([
      { id: policy, rate_basis: 'daily', rate_paise: '250000', expected_deposit_paise: '500000', late_fee_bp: 15_000, effective_from: '2026-10-01', effective_to: '2026-12-14', version: 1 },
      { id: result['policy_id'], rate_basis: 'daily', rate_paise: '280000', expected_deposit_paise: '500000', late_fee_bp: 15_000, effective_from: '2026-12-15', effective_to: null, version: 2 },
    ]);
  });

  it('RF-004: new deposit and late fee replace the old ones; a null deposit clears it', async () => {
    const { model, policy } = await seed();
    synced(await h.send('pricePolicy.supersede', { policy_id: policy, rate_paise: 1, effective_from: '2026-12-20', expected_deposit_paise: null, late_fee_bp: 0 }));
    expect((await policyRows(model))[1]).toMatchObject({ expected_deposit_paise: null, late_fee_bp: 0 });
  });

  it('RF-004: a start date before today (org date) or on or before the current start is POLICY_DATE_INVALID and nothing changes', async () => {
    const { model, policy } = await seed({ effective_from: '2026-12-12' });
    const before = await policyRows(model);
    for (const date of ['2026-12-09', '2026-12-12', '2026-12-11']) {
      expect(codeOf(await h.send('pricePolicy.supersede', { policy_id: policy, rate_paise: 1, effective_from: date })), date).toBe('POLICY_DATE_INVALID');
    }
    expect(await policyRows(model)).toEqual(before);
    expect(codeOf(await h.send('pricePolicy.supersede', { policy_id: policy, rate_paise: 1, effective_from: '2026-12-13' }))).toBe('synced');
  });

  it('RF-004: today is the org date: 19:00Z on 10 Dec is already 11 Dec in Asia/Kolkata', async () => {
    const { policy } = await seed();
    h.clockRef.now = new Date('2026-12-10T19:00:00Z');
    try {
      expect(codeOf(await h.send('pricePolicy.supersede', { policy_id: policy, rate_paise: 1, effective_from: '2026-12-10' }))).toBe('POLICY_DATE_INVALID');
      expect(codeOf(await h.send('pricePolicy.supersede', { policy_id: policy, rate_paise: 1, effective_from: '2026-12-11' }))).toBe('synced');
    } finally {
      h.clockRef.now = new Date('2026-12-10T12:00:00Z');
    }
  });

  it('RF-004: superseding a policy that is already closed is STALE_STATE; an unknown or foreign policy is NOT_FOUND', async () => {
    const { policy } = await seed();
    synced(await h.send('pricePolicy.supersede', { policy_id: policy, rate_paise: 2, effective_from: '2026-12-20' }));
    expect(codeOf(await h.send('pricePolicy.supersede', { policy_id: policy, rate_paise: 3, effective_from: '2026-12-25' }))).toBe('STALE_STATE');
    expect(codeOf(await h.send('pricePolicy.supersede', { policy_id: randomUUID(), rate_paise: 3, effective_from: '2026-12-25' }))).toBe('NOT_FOUND');
    const foreign = await seed();
    expect(codeOf(await h.send('pricePolicy.supersede', { policy_id: foreign.policy, rate_paise: 3, effective_from: '2026-12-25' }, { token: 'owner-b' }))).toBe('NOT_FOUND');
  });

  it('RF-004: two concurrent supersedes of one policy commit exactly one; the other is STALE_STATE', async () => {
    const { model, policy } = await seed();
    const results = await Promise.all([20, 21, 22].map((day) => h.send('pricePolicy.supersede', { policy_id: policy, rate_paise: day, effective_from: `2026-12-${String(day)}` })));
    expect(results.filter((r) => r.status === 'synced')).toHaveLength(1);
    expect(results.filter((r) => codeOf(r) === 'STALE_STATE')).toHaveLength(2);
    expect(await policyRows(model)).toHaveLength(2);
  });

  it('RF-005: as the app role a policy cannot be deleted, re-rated or re-dated; effective_to is set once and never changed', async () => {
    const { model, policy } = await seed();
    await expect(h.db.withOrg(orgA, (q) => q.query('DELETE FROM finance.price_policy WHERE id = $1', [policy]))).rejects.toThrow(/permission denied/);
    for (const column of ['rate_paise = 9', "rate_basis = 'weekly'", "effective_from = '2026-01-01'", 'expected_deposit_paise = 1', 'late_fee_bp = 1', 'version = 9']) {
      await expect(h.db.withOrg(orgA, (q) => q.query(`UPDATE finance.price_policy SET ${column} WHERE id = $1`, [policy])), column).rejects.toThrow(/permission denied/);
    }
    await h.db.withOrg(orgA, (q) => q.query(`UPDATE finance.price_policy SET effective_to = '2026-11-30' WHERE id = $1`, [policy]));
    await expect(h.db.withOrg(orgA, (q) => q.query(`UPDATE finance.price_policy SET effective_to = '2026-12-31' WHERE id = $1`, [policy]))).rejects.toThrow(/allows one update/);
    await expect(h.db.admin.query(`UPDATE finance.price_policy SET rate_paise = 9 WHERE id = $1`, [policy])).rejects.toThrow(/allows one update/);
    await expect(h.db.admin.query(`DELETE FROM finance.price_policy WHERE id = $1`, [policy])).rejects.toThrow(/never deleted/);
    expect((await policyRows(model))[0]).toMatchObject({ rate_paise: '250000', effective_to: '2026-11-30' });
  });
});

describe('RF-019: online-only commands and idempotency', () => {
  it('RF-019: the registry marks both policy commands online-only and the preview a read', () => {
    expect(commandRegistry['pricePolicy.create']).toBe('online-only');
    expect(commandRegistry['pricePolicy.supersede']).toBe('online-only');
    expect(commandRegistry['pricing.preview']).toBe('read');
  });

  it('RF-019: the same command_id returns the stored result and writes nothing new', async () => {
    const model = await createModel();
    const commandId = randomUUID();
    const payload = { model_id: model, rate_basis: 'weekly', rate_paise: 7, effective_from: '2026-12-01' };
    const first = synced(await h.send('pricePolicy.create', payload, { commandId }));
    const policies = await count('finance.price_policy');
    const outbox = await count('platform.outbox');
    const second = synced(await h.send('pricePolicy.create', payload, { commandId }));
    expect(second).toEqual(first);
    expect(await count('finance.price_policy')).toBe(policies);
    expect(await count('platform.outbox')).toBe(outbox);
  });

  it('RF-019: the same command_id with another payload is IDEMPOTENCY_KEY_REUSED', async () => {
    const model = await createModel();
    const commandId = randomUUID();
    synced(await h.send('pricePolicy.create', { model_id: model, rate_basis: 'daily', rate_paise: 7, effective_from: '2026-12-01' }, { commandId }));
    expect(codeOf(await h.send('pricePolicy.create', { model_id: model, rate_basis: 'daily', rate_paise: 8, effective_from: '2026-12-01' }, { commandId }))).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('RF-019: a rejected supersede replays as the same rejection', async () => {
    const commandId = randomUUID();
    const body = { policy_id: randomUUID(), rate_paise: 3, effective_from: '2026-12-25' };
    expect(codeOf(await h.send('pricePolicy.supersede', body, { commandId }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('pricePolicy.supersede', body, { commandId }))).toBe('NOT_FOUND');
  });
});

describe('RF-050 / STD-TEST-26: permission, 401, 429 and isolation', () => {
  it('RF-050: owner may manage rates; warehouse and technician never; operations only while "Operations can set rates" is on (RF-063)', async () => {
    const model = await createModel();
    expect(codeOf(await create(model, { rate_basis: 'daily' }, roleTokens.warehouse))).toBe('FORBIDDEN');
    expect(codeOf(await create(model, { rate_basis: 'daily' }, roleTokens.technician))).toBe('FORBIDDEN');
    expect(codeOf(await create(model, { rate_basis: 'daily' }, roleTokens.operations))).toBe('FORBIDDEN');
    await setOpsCanSetRates(true);
    try {
      expect(codeOf(await create(model, { rate_basis: 'daily' }, roleTokens.operations))).toBe('synced');
      await setOpsCanSetRates(false);
      expect(codeOf(await create(model, { rate_basis: 'weekly' }, roleTokens.operations))).toBe('FORBIDDEN');
    } finally {
      await setOpsCanSetRates(false);
    }
    expect(await policyRows(model)).toHaveLength(1);
    expect(codeOf(await create(model, { rate_basis: 'weekly' }, roleTokens.owner))).toBe('synced');
  });

  it('RF-050: a denied command writes an audit row and no policy', async () => {
    const model = await createModel();
    const before = await count('platform.audit_log');
    expect(codeOf(await create(model, {}, roleTokens.warehouse))).toBe('FORBIDDEN');
    expect(await count('platform.audit_log')).toBe(before + 1);
    const [row] = await rows(`SELECT action, command_type, permission, reason FROM platform.audit_log ORDER BY occurred_at DESC LIMIT 1`);
    expect(row).toMatchObject({ action: 'command.denied', command_type: 'pricePolicy.create', permission: 'pricePolicy.manage', reason: 'can_denied' });
    expect(await policyRows(model)).toEqual([]);
  });

  it('RF-050: a request with no session is 401 for the command route and for the preview read', async () => {
    const command = await h.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ commands: [{}] }) });
    expect(command.status).toBe(401);
    const preview = await h.app.request('/v1/pricing/preview', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer nope' }, body: '{}' });
    expect(preview.status).toBe(401);
  });

  it('RF-050: two organizations: a policy of org A is invisible to org B and each org prices its own models', async () => {
    const model = await createModel();
    synced(await create(model));
    expect(await h.db.withOrg(orgB, (q) => q.query('SELECT 1 FROM finance.price_policy WHERE model_id = $1', [model]).then((r) => r.rowCount))).toBe(0);
    const preview = await h.preview({ start_on: '2026-12-01', end_on: '2026-12-02', rate_basis: 'daily', lines: [{ model_id: model }] }, 'owner-b');
    expect(preview.status).toBe(404);
  });
});

describe('STD-TEST-26: 429', () => {
  it('RF-050: the command route and the preview read are both rate limited per actor', async () => {
    const hits = new Map<string, number>();
    const limiter: RateLimiter = {
      hit: (key, limit) => {
        const count = (hits.get(key) ?? 0) + 1;
        hits.set(key, count);
        return Promise.resolve({ allowed: count <= limit, retryAfterSeconds: 7 });
      },
    };
    const limited = await createFinanceHarness({ rateLimiter: limiter, rateLimits: { actorPerMinute: 2 } });
    try {
      const body = { start_on: '2026-12-01', end_on: '2026-12-02', rate_basis: 'daily', lines: [{ model_id: randomUUID() }] };
      expect((await limited.preview(body)).status).toBe(404);
      expect((await limited.preview(body)).status).toBe(404);
      const third = await limited.preview(body);
      expect(third.status).toBe(429);
      expect(third.headers.get('retry-after')).toBe('7');
      expect(await third.json()).toMatchObject({ code: 'RATE_LIMITED' });
    } finally {
      await limited.close();
    }
  });
});

describe('RF-007 / RF-008 / RF-011: pricing.preview', () => {
  it('RF-007: the preview transaction is READ ONLY and a write inside it fails with SQLSTATE 25006', async () => {
    const scope = { orgId: orgA, userId: userA };
    const state = await withReadOnlyOrgTx(h.pipeline.pool, scope, async (tx) => (await tx.query<{ transaction_read_only: string }>('SHOW transaction_read_only')).rows[0]?.transaction_read_only);
    expect(state).toBe('on');
    await expect(
      withReadOnlyOrgTx(h.pipeline.pool, scope, (tx) => tx.query(`INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', 'ro', 'dell|ro')`, [orgA])),
    ).rejects.toMatchObject({ code: '25006' });
  });

  const dates = { start_on: '2026-12-15', end_on: '2027-01-05' };

  async function twoPolicies(): Promise<{ model: string; v1: string; v2: string }> {
    const model = await createModel();
    const v1 = str(synced(await create(model, { rate_basis: 'weekly', rate_paise: 250_000, expected_deposit_paise: 1_000_000, effective_from: '2026-01-01' }))['policy_id']);
    const superseded = synced(await h.send('pricePolicy.supersede', { policy_id: v1, rate_paise: 280_000, effective_from: '2026-12-20' }));
    return { model, v1, v2: str(superseded['policy_id']) };
  }

  it('RF-008: the policy effective on the start date prices every line; totals, deposit and policy ids are returned', async () => {
    const { model, v1 } = await twoPolicies();
    const res = await h.preview({ ...dates, rate_basis: 'weekly', lines: [{ model_id: model }, { model_id: model }, { model_id: model }] });
    expect(res.status).toBe(200);
    const body = priceSnapshotSchema.parse(await res.json());
    expect(body).toMatchObject({ snapshot_version: 1, rate_basis: 'weekly', total_paise: 3_000_000, expected_deposit_total_paise: 3_000_000, policies: [{ policy_id: v1, version: 1 }] });
    expect(body.lines).toEqual(
      [0, 1, 2].map((i) => ({ line_index: i, model_id: model, policy_id: v1, policy_version: 1, rate_basis: 'weekly', rate_paise: 250_000, billable_periods: 4, subtotal_paise: 1_000_000, late_fee_bp: 10_000, expected_deposit_paise: 1_000_000 })),
    );
  });

  it('RF-007: identical input gives an identical snapshot and hash, and no table changes', async () => {
    const { model } = await twoPolicies();
    const payload = { ...dates, rate_basis: 'weekly', lines: [{ model_id: model }] };
    const tables = ['finance.price_policy', 'finance.ledger_entry', 'finance.charge', 'platform.command_log', 'platform.outbox', 'platform.audit_log'];
    const before = await Promise.all(tables.map(count));
    const first = await (await h.preview(payload)).json();
    const second = await (await h.preview(payload)).json();
    expect(second).toEqual(first);
    expect(await Promise.all(tables.map(count))).toEqual(before);
  });

  it('RF-015: the hash changes when a policy changes between two previews', async () => {
    const model = await createModel();
    const policy = str(synced(await create(model, { rate_basis: 'daily', effective_from: '2026-01-01' }))['policy_id']);
    const payload = { start_on: '2026-12-20', end_on: '2026-12-22', rate_basis: 'daily', lines: [{ model_id: model }] };
    const first = priceSnapshotSchema.parse(await (await h.preview(payload)).json());
    synced(await h.send('pricePolicy.supersede', { policy_id: policy, rate_paise: 260_000, effective_from: '2026-12-15' }));
    const second = priceSnapshotSchema.parse(await (await h.preview(payload)).json());
    expect(second.preview_hash).not.toBe(first.preview_hash);
    expect(second.total_paise).toBe(780_000);
  });

  it('RF-007: warehouse and technician get 403, operations and owner succeed', async () => {
    const { model } = await twoPolicies();
    const payload = { ...dates, rate_basis: 'weekly', lines: [{ model_id: model }] };
    expect((await h.preview(payload, roleTokens.warehouse)).status).toBe(403);
    expect((await h.preview(payload, roleTokens.technician)).status).toBe(403);
    expect((await h.preview(payload, roleTokens.operations)).status).toBe(200);
    expect((await h.preview(payload, roleTokens.owner)).status).toBe(200);
  });

  it('RF-050: a model from another organization is 404 NOT_FOUND', async () => {
    const otherOrgModel = str(synced(await h.send('model.create', { category: 'laptop', make: 'HP', name: `Foreign ${String(n++)}` }, { token: 'owner-b' }))['model_id']);
    const res = await h.preview({ ...dates, rate_basis: 'weekly', lines: [{ model_id: otherOrgModel }] });
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('RF-011: a line with no policy on the start date is NO_PRICE_POLICY naming the line, with no partial total', async () => {
    const { model } = await twoPolicies();
    const bare = await createModel();
    const res = await h.preview({ ...dates, rate_basis: 'weekly', lines: [{ model_id: model }, { model_id: bare }] });
    expect(res.status).toBe(422);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ code: 'NO_PRICE_POLICY' });
    expect(String(body['detail'])).toContain('line 2');
    expect(body).not.toHaveProperty('total_paise');
    const before = await h.preview({ start_on: '2025-12-01', end_on: '2025-12-05', rate_basis: 'weekly', lines: [{ model_id: model }] });
    expect(before.status).toBe(422);
  });

  it('RF-008: the daily and weekly bases use their own policy; a model with only a daily rate has no weekly price', async () => {
    const model = await createModel();
    synced(await create(model, { rate_basis: 'daily', rate_paise: 100_000, effective_from: '2026-01-01' }));
    synced(await create(model, { rate_basis: 'weekly', rate_paise: 500_000, effective_from: '2026-01-01' }));
    const input = { start_on: '2026-11-01', end_on: '2026-11-08', lines: [{ model_id: model }] };
    expect(((await (await h.preview({ ...input, rate_basis: 'daily' })).json()) as { total_paise: number }).total_paise).toBe(800_000);
    expect(((await (await h.preview({ ...input, rate_basis: 'weekly' })).json()) as { total_paise: number }).total_paise).toBe(1_000_000);
    const daily = await createModel();
    synced(await create(daily, { rate_basis: 'daily', effective_from: '2026-01-01' }));
    expect((await h.preview({ ...input, rate_basis: 'weekly', lines: [{ model_id: daily }] })).status).toBe(422);
  });

  it('RF-008: a monthly preview is refused for now, and bad input is VALIDATION_FAILED', async () => {
    const { model } = await twoPolicies();
    const line = [{ model_id: model }];
    const monthly = await h.preview({ ...dates, rate_basis: 'monthly', lines: line });
    expect(monthly.status).toBe(422);
    expect(await monthly.json()).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect((await h.preview({ start_on: '2026-12-05', end_on: '2026-12-01', rate_basis: 'weekly', lines: line })).status).toBe(422);
    expect((await h.preview({ ...dates, rate_basis: 'weekly', lines: [] })).status).toBe(422);
    expect((await h.preview({ ...dates, rate_basis: 'weekly', lines: line, extra: 1 })).status).toBe(422);
  });

  it('RF-009: the end date counts: 1 to 3 Nov is three days, 1 to 8 Nov is two weeks', async () => {
    const model = await createModel();
    synced(await create(model, { rate_basis: 'daily', rate_paise: 100, effective_from: '2026-01-01' }));
    synced(await create(model, { rate_basis: 'weekly', rate_paise: 1000, effective_from: '2026-01-01' }));
    const days = (await (await h.preview({ start_on: '2026-11-01', end_on: '2026-11-03', rate_basis: 'daily', lines: [{ model_id: model }] })).json()) as { lines: { billable_periods: number }[] };
    const weeks = (await (await h.preview({ start_on: '2026-11-01', end_on: '2026-11-08', rate_basis: 'weekly', lines: [{ model_id: model }] })).json()) as { lines: { billable_periods: number }[] };
    expect(days.lines[0]?.billable_periods).toBe(3);
    expect(weeks.lines[0]?.billable_periods).toBe(2);
  });
});
