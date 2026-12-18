import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { commandRegistry, commandTypes } from '@gearlivo/contracts';
import { RENTAL_STATUSES, isValidRentalTransition } from '@gearlivo/domain';
import { codeOf, createRentalsHarness, orgA, orgB, str, synced } from './support/rentals-harness.ts';
import type { RentalsHarness } from './support/rentals-harness.ts';

let h: RentalsHarness;

beforeAll(async () => {
  h = await createRentalsHarness();
});

afterAll(async () => {
  await h.close();
});

interface Draft {
  rental: string;
  customer: string;
  recipient: string;
  lines: string[];
  units: string[];
  model: string;
  hash: string;
}

async function draft(options: { units?: number; start?: string; end?: string; model?: string; basis?: string; deposit?: number | null; rate?: number } = {}): Promise<Draft> {
  const { customer, recipient } = await h.newCustomer();
  const model = options.model ?? (await h.newModel(orgA, { rate: options.rate ?? 100_000, deposit: options.deposit === undefined ? 500_000 : options.deposit, basis: options.basis ?? 'daily' }));
  const units: string[] = [];
  for (let i = 0; i < (options.units ?? 1); i += 1) units.push(await h.newUnit(model));
  const created = synced(
    await h.send('rental.createDraft', {
      customer_id: customer,
      rate_basis: options.basis ?? 'daily',
      start_on: options.start ?? '2027-03-01',
      end_on: options.end ?? '2027-03-03',
      lines: units.map((asset_id) => ({ asset_id, recipient_id: recipient })),
    }),
  );
  const preview = created['preview'] as { preview_hash: string };
  return { rental: str(created['rental_id']), customer, recipient, lines: created['line_ids'] as string[], units, model, hash: preview.preview_hash };
}

const reserve = (d: Pick<Draft, 'rental' | 'hash'>, extra: Record<string, unknown> = {}, token = 'owner-a') =>
  h.send('rental.reserve', { rental_id: d.rental, preview_hash: d.hash, ...extra }, { token });

async function count(table: string, where = 'true', values: unknown[] = []): Promise<number> {
  return Number((await h.sql(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`, values))[0]?.['n']);
}

describe('GP-001 / GP-002 / GP-003: rental.createDraft', () => {
  it('GP-001: a draft returns the price preview and the expected deposit, in integer paise', async () => {
    const d = await draft({ units: 2, rate: 100_000, deposit: 500_000 });
    const [row] = await h.sql('SELECT status, total_paise::text, expected_deposit_paise::text, preview_hash FROM rental.rental WHERE id = $1', [d.rental]);
    expect(row).toMatchObject({ status: 'draft', total_paise: '600000', expected_deposit_paise: '1000000', preview_hash: d.hash });
    expect(d.lines).toHaveLength(2);
  });

  it('GP-003: a draft holds no inventory: no reservation row exists', async () => {
    const d = await draft({ units: 2 });
    expect(await count('rental.reservation', 'rental_id = $1', [d.rental])).toBe(0);
  });

  it('GP-001: no price for the model on the start date answers NO_PRICE_POLICY and writes nothing', async () => {
    const { customer, recipient } = await h.newCustomer();
    const model = await h.newModel(orgA, { from: '2030-01-01' });
    const unit = await h.newUnit(model);
    const before = await count('rental.rental');
    const out = await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2027-03-01', end_on: '2027-03-03', lines: [{ asset_id: unit, recipient_id: recipient }] });
    expect(codeOf(out)).toBe('NO_PRICE_POLICY');
    expect(await count('rental.rental')).toBe(before);
  });

  it('GP-006: a retired, lost or inspection unit cannot be put on a rental', async () => {
    const { customer, recipient } = await h.newCustomer();
    const model = await h.newModel();
    for (const state of ['retired', 'lost', 'inspection', 'repair']) {
      const unit = await h.newUnit(model, orgA, state);
      const out = await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2027-03-01', end_on: '2027-03-03', lines: [{ asset_id: unit, recipient_id: recipient }] });
      expect(codeOf(out), state).toBe('VALIDATION_FAILED');
      expect(out.status === 'rejected' ? out.detail : '', state).toContain(state);
    }
  });

  it('CUR-010: a recipient of another customer is refused, an inactive one answers RECIPIENT_INACTIVE', async () => {
    const mine = await h.newCustomer();
    const other = await h.newCustomer();
    const model = await h.newModel();
    const unit = await h.newUnit(model);
    const base = { customer_id: mine.customer, rate_basis: 'daily', start_on: '2027-03-01', end_on: '2027-03-03' };
    expect(codeOf(await h.send('rental.createDraft', { ...base, lines: [{ asset_id: unit, recipient_id: other.recipient }] }))).toBe('VALIDATION_FAILED');
    await h.sql(`UPDATE customers.recipient SET status = 'inactive' WHERE id = $1`, [mine.recipient]);
    expect(codeOf(await h.send('rental.createDraft', { ...base, lines: [{ asset_id: unit, recipient_id: mine.recipient }] }))).toBe('RECIPIENT_INACTIVE');
  });

  it('GP-001: monthly lines, a repeated unit and a bad date range are VALIDATION_FAILED', async () => {
    const { customer, recipient } = await h.newCustomer();
    const model = await h.newModel();
    const unit = await h.newUnit(model);
    const line = { asset_id: unit, recipient_id: recipient };
    expect(codeOf(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'monthly', start_on: '2027-03-01', end_on: '2027-03-03', lines: [line] }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2027-03-01', end_on: '2027-03-03', lines: [line, line] }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2027-03-05', end_on: '2027-03-03', lines: [line] }))).toBe('VALIDATION_FAILED');
  });
});

describe('GP-004 / GP-036 / GP-042 / RF-016: rental.reserve', () => {
  it('GP-004: reserve holds every line, moves the rental to reserved, stores the snapshot and pins the terms version', async () => {
    const d = await draft({ units: 2, start: '2027-04-01', end: '2027-04-03' });
    const done = synced(await reserve(d));
    expect(done).toMatchObject({ status: 'reserved', terms_version: 'platform-terms-2026-12-18', total_paise: 600_000, expected_deposit_total_paise: 1_000_000, rent_charges_posted: 0 });
    const [rental] = await h.sql('SELECT status, terms_version, total_paise::text, reserved_by FROM rental.rental WHERE id = $1', [d.rental]);
    expect(rental).toMatchObject({ status: 'reserved', terms_version: 'platform-terms-2026-12-18', total_paise: '600000' });
    const lines = await h.sql('SELECT rate_basis, rate_paise::text, billable_periods, late_fee_bp, expected_deposit_paise::text, policy_id FROM rental.rental_line WHERE rental_id = $1', [d.rental]);
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(line).toMatchObject({ rate_basis: 'daily', rate_paise: '100000', billable_periods: 3, late_fee_bp: 10_000, expected_deposit_paise: '500000' });
    const held = await h.sql(`SELECT start_on::text, end_on::text, status FROM rental.reservation WHERE rental_id = $1`, [d.rental]);
    expect(held).toEqual([
      { start_on: '2027-04-01', end_on: '2027-04-03', status: 'held' },
      { start_on: '2027-04-01', end_on: '2027-04-03', status: 'held' },
    ]);
  });

  it('GP-061: a future start date posts no rent at reserve', async () => {
    const d = await draft({ start: '2027-04-10', end: '2027-04-12' });
    synced(await reserve(d));
    expect(await count('finance.ledger_entry', 'rental_id = $1', [d.rental])).toBe(0);
  });

  it('GP-061: a start date of today posts the rent already owed in the reserve transaction, from the snapshot', async () => {
    const d = await draft({ start: '2026-12-10', end: '2026-12-12', rate: 120_000 });
    const done = synced(await reserve(d));
    expect(done['rent_charges_posted']).toBe(1);
    const [entry] = await h.sql(`SELECT type, charge_kind, amount_paise::text, effective_from::text FROM finance.ledger_entry WHERE rental_id = $1`, [d.rental]);
    expect(entry).toMatchObject({ type: 'charge_posted', charge_kind: 'rent', amount_paise: '360000', effective_from: '2026-12-10' });
  });

  it('GP-042: the registry has no rental.confirm, and reserve is the only draft to reserved move; a second reserve is INVALID_TRANSITION', async () => {
    expect((commandTypes as readonly string[]).includes('rental.confirm')).toBe(false);
    expect(commandRegistry['rental.reserve']).toBe('online-only');
    const d = await draft({ start: '2027-04-20', end: '2027-04-21' });
    synced(await reserve(d));
    expect(codeOf(await reserve(d))).toBe('INVALID_TRANSITION');
  });

  it('GP-056: PRICE_CHANGED when a policy is superseded between preview and reserve; nothing is reserved; re-sent with the new hash it reserves', async () => {
    const d = await draft({ start: '2027-05-10', end: '2027-05-12', rate: 100_000 });
    const [policy] = await h.sql('SELECT id FROM finance.price_policy WHERE model_id = $1', [d.model]);
    synced(await h.send('pricePolicy.supersede', { policy_id: str(policy?.['id']), rate_paise: 150_000, effective_from: '2026-12-11' }));
    const out = await reserve(d);
    expect(codeOf(out)).toBe('PRICE_CHANGED');
    if (out.status !== 'rejected') throw new Error('unreachable');
    const ext = out.problem.extensions as { preview: { preview_hash: string; total_paise: number }; delta_paise: number };
    expect(ext.delta_paise).toBe(450_000 - 300_000);
    expect(await count('rental.reservation', 'rental_id = $1', [d.rental])).toBe(0);
    expect(await count('finance.ledger_entry', 'rental_id = $1', [d.rental])).toBe(0);
    expect((await h.sql('SELECT status FROM rental.rental WHERE id = $1', [d.rental]))[0]?.['status']).toBe('draft');
    synced(await h.send('rental.reserve', { rental_id: d.rental, preview_hash: ext.preview.preview_hash }));
    const [line] = await h.sql('SELECT rate_paise::text FROM rental.rental_line WHERE rental_id = $1', [d.rental]);
    expect(line?.['rate_paise']).toBe('150000');
  });

  it('GP-OQ-03: one deposit amount is split equally, the leftover paise go to the first line, and the lines add up exactly', async () => {
    const d = await draft({ units: 3, start: '2027-06-01', end: '2027-06-02' });
    synced(await reserve(d, { deposit_total_paise: 100_001 }));
    const lines = await h.sql('SELECT expected_deposit_paise::text AS d FROM rental.rental_line WHERE rental_id = $1 ORDER BY line_no', [d.rental]);
    expect(lines.map((line) => line['d'])).toEqual(['33335', '33333', '33333']);
    expect((await h.sql('SELECT expected_deposit_paise::text AS d FROM rental.rental WHERE id = $1', [d.rental]))[0]?.['d']).toBe('100001');
  });

  async function unitOrdered(model: string, other: string, order: 'smaller' | 'larger'): Promise<string> {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const unit = await h.newUnit(model);
      if (order === 'smaller' ? unit < other : unit > other) return unit;
    }
    throw new Error('no unit with the wanted id order');
  }

  for (const order of ['smaller', 'larger'] as const) {
    it(`GP-005: an overlapping reservation answers 409 RESERVATION_CONFLICT naming the unit and up to 5 alternatives and reserves nothing (spare unit id ${order} than the taken one)`, async () => {
      const model = await h.newModel();
      const first = await draft({ model, start: '2027-07-01', end: '2027-07-05' });
      synced(await reserve(first));
      const taken = first.units[0] ?? '';
      const spareLine = await unitOrdered(model, taken, order);
      const spare: string[] = [];
      for (let i = 0; i < 7; i += 1) spare.push(await h.newUnit(model));
      const { customer, recipient } = await h.newCustomer();
      const second = synced(
        await h.send('rental.createDraft', {
          customer_id: customer,
          rate_basis: 'daily',
          start_on: '2027-07-04',
          end_on: '2027-07-06',
          lines: [{ asset_id: taken, recipient_id: recipient }, { asset_id: spareLine, recipient_id: recipient }],
        }),
      );
      const hash = (second['preview'] as { preview_hash: string }).preview_hash;
      const out = await h.send('rental.reserve', { rental_id: str(second['rental_id']), preview_hash: hash });
      expect(codeOf(out)).toBe('RESERVATION_CONFLICT');
      if (out.status !== 'rejected') throw new Error('unreachable');
      expect(out.problem.status).toBe(409);
      const conflicts = (out.problem.extensions as { conflicts: { asset_id: string; conflicting_rental_id: string; alternatives: { asset_id: string }[] }[] }).conflicts;
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0]).toMatchObject({ asset_id: taken, conflicting_rental_id: first.rental });
      expect(conflicts[0]?.alternatives).toHaveLength(5);
      expect(conflicts[0]?.alternatives.map((alt) => alt.asset_id)).not.toContain(spareLine);
      expect(await count('rental.reservation', 'rental_id = $1', [str(second['rental_id'])])).toBe(0);
      expect((await h.sql('SELECT status FROM rental.rental WHERE id = $1', [str(second['rental_id'])]))[0]?.['status']).toBe('draft');
    });
  }

  it('GP-005: two conflicting lines of one model get different alternatives', async () => {
    const model = await h.newModel();
    const first = await draft({ model, units: 2, start: '2027-09-01', end: '2027-09-03' });
    synced(await reserve(first));
    for (let i = 0; i < 4; i += 1) await h.newUnit(model);
    const { customer, recipient } = await h.newCustomer();
    const second = synced(
      await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2027-09-02', end_on: '2027-09-04', lines: first.units.map((asset_id) => ({ asset_id, recipient_id: recipient })) }),
    );
    const out = await h.send('rental.reserve', { rental_id: str(second['rental_id']), preview_hash: (second['preview'] as { preview_hash: string }).preview_hash });
    if (out.status !== 'rejected') throw new Error('unreachable');
    const conflicts = (out.problem.extensions as { conflicts: { alternatives: { asset_id: string }[] }[] }).conflicts;
    expect(conflicts).toHaveLength(2);
    const ids = conflicts.flatMap((conflict) => conflict.alternatives.map((alt) => alt.asset_id));
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
  });

  it('GP-005 / STD-TEST-26: a conflict in org A names no unit, rental or alternative of org B', async () => {
    const model = await h.newModel();
    const first = await draft({ model, start: '2027-10-01', end: '2027-10-05' });
    synced(await reserve(first));
    const modelB = await h.newModel(orgB);
    const unitsB = [await h.newUnit(modelB, orgB), await h.newUnit(modelB, orgB)];
    const mineB = await h.newCustomer(orgB);
    const createdB = synced(
      await h.send('rental.createDraft', { customer_id: mineB.customer, rate_basis: 'daily', start_on: '2027-10-01', end_on: '2027-10-05', lines: [{ asset_id: unitsB[0], recipient_id: mineB.recipient }] }, { token: 'owner-b' }),
    );
    synced(await h.send('rental.reserve', { rental_id: str(createdB['rental_id']), preview_hash: (createdB['preview'] as { preview_hash: string }).preview_hash }, { token: 'owner-b' }));
    await h.newUnit(model);
    const { customer, recipient } = await h.newCustomer();
    const created = synced(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2027-10-02', end_on: '2027-10-03', lines: [{ asset_id: first.units[0], recipient_id: recipient }] }));
    const out = await h.send('rental.reserve', { rental_id: str(created['rental_id']), preview_hash: (created['preview'] as { preview_hash: string }).preview_hash });
    expect(codeOf(out)).toBe('RESERVATION_CONFLICT');
    if (out.status !== 'rejected') throw new Error('unreachable');
    const text = JSON.stringify(out.problem);
    const conflicts = (out.problem.extensions as { conflicts: { alternatives: unknown[] }[] }).conflicts;
    expect(conflicts[0]?.alternatives.length).toBeGreaterThan(0);
    for (const foreign of [...unitsB, str(createdB['rental_id'])]) expect(text).not.toContain(foreign);
  });

  it('ADR-0001: back to back passes (end 3 Nov, start 4 Nov) and same-day turnaround conflicts', async () => {
    const model = await h.newModel();
    const first = await draft({ model, start: '2027-11-01', end: '2027-11-03' });
    synced(await reserve(first));
    const { customer, recipient } = await h.newCustomer();
    const book = async (start: string, end: string) => {
      const created = synced(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: start, end_on: end, lines: [{ asset_id: first.units[0], recipient_id: recipient }] }));
      return h.send('rental.reserve', { rental_id: str(created['rental_id']), preview_hash: (created['preview'] as { preview_hash: string }).preview_hash });
    };
    expect(codeOf(await book('2027-11-03', '2027-11-05'))).toBe('RESERVATION_CONFLICT');
    expect(codeOf(await book('2027-11-04', '2027-11-06'))).toBe('synced');
  });

  it('GP-006: a unit that went to repair after the draft is refused at reserve with VALIDATION_FAILED and nothing is held', async () => {
    const d = await draft({ start: '2027-12-01', end: '2027-12-02' });
    await h.sql(`UPDATE catalog.asset_unit SET state = 'repair' WHERE id = $1`, [d.units[0]]);
    expect(codeOf(await reserve(d))).toBe('VALIDATION_FAILED');
    expect(await count('rental.reservation', 'rental_id = $1', [d.rental])).toBe(0);
  });
});

describe('GP-006 / CAT-021: overdue units and the retire guard', () => {
  async function outUnitWithRental(end: string, start: string): Promise<{ model: string; unit: string }> {
    const d = await draft({ start, end });
    synced(await reserve(d));
    const unit = d.units[0] ?? '';
    await h.sql(`UPDATE rental.reservation SET status = 'active' WHERE rental_id = $1`, [d.rental]);
    await h.sql(`UPDATE catalog.asset_unit SET state = 'out' WHERE id = $1`, [unit]);
    return { model: d.model, unit };
  }

  async function bookAfter(unit: string, start: string, end: string) {
    const { customer, recipient } = await h.newCustomer();
    const created = synced(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: start, end_on: end, lines: [{ asset_id: unit, recipient_id: recipient }] }));
    return { rental: str(created['rental_id']), out: await h.send('rental.reserve', { rental_id: str(created['rental_id']), preview_hash: (created['preview'] as { preview_hash: string }).preview_hash }) };
  }

  it('GP-006: an out unit whose rental ended before today and is not returned is refused, naming the unit', async () => {
    const { unit } = await outUnitWithRental('2026-11-03', '2026-11-01');
    const [row] = await h.sql('SELECT business_id FROM catalog.asset_unit WHERE id = $1', [unit]);
    const { rental, out } = await bookAfter(unit, '2027-01-10', '2027-01-12');
    expect(codeOf(out)).toBe('VALIDATION_FAILED');
    if (out.status !== 'rejected') throw new Error('unreachable');
    expect(out.detail).toContain(str(row?.['business_id']));
    expect(out.detail).toContain('still out, overdue');
    expect(await count('rental.reservation', 'rental_id = $1', [rental])).toBe(0);
  });

  it('GP-006: an out unit whose rental is still on time may be booked for dates after it', async () => {
    const { unit } = await outUnitWithRental('2027-01-05', '2026-12-20');
    const { out } = await bookAfter(unit, '2027-02-01', '2027-02-03');
    expect(codeOf(out)).toBe('synced');
  });

  it('CAT-021: retire with a held reservation answers 409 ASSET_HAS_RESERVATIONS listing it, changes nothing; after the cancel it succeeds', async () => {
    const d = await draft({ start: '2027-12-10', end: '2027-12-12' });
    synced(await reserve(d));
    const unit = d.units[0] ?? '';
    const version = Number((await h.sql('SELECT row_version FROM catalog.asset_unit WHERE id = $1', [unit]))[0]?.['row_version']);
    const out = await h.send('asset.retire', { asset_id: unit, row_version: version, reason: 'end_of_life' });
    expect(codeOf(out)).toBe('ASSET_HAS_RESERVATIONS');
    if (out.status !== 'rejected') throw new Error('unreachable');
    expect(out.problem.status).toBe(409);
    const reservations = (out.problem.extensions as { reservations: { rental_id: string; start_on: string; end_on: string; status: string }[] }).reservations;
    expect(reservations).toMatchObject([{ rental_id: d.rental, start_on: '2027-12-10', end_on: '2027-12-12', status: 'held' }]);
    expect((await h.sql('SELECT state FROM catalog.asset_unit WHERE id = $1', [unit]))[0]?.['state']).toBe('available');
    synced(await h.send('rental.cancel', { rental_id: d.rental }));
    synced(await h.send('asset.retire', { asset_id: unit, row_version: version, reason: 'end_of_life' }));
  });

  it('CAT-021 / GP-006: a reserve and a retire of one unit in parallel: exactly one succeeds (real transactions)', async () => {
    for (let round = 0; round < 6; round += 1) {
      const d = await draft({ start: '2027-12-20', end: '2027-12-22' });
      const unit = d.units[0] ?? '';
      const version = Number((await h.sql('SELECT row_version FROM catalog.asset_unit WHERE id = $1', [unit]))[0]?.['row_version']);
      const [reserved, retired] = await Promise.all([reserve(d), h.send('asset.retire', { asset_id: unit, row_version: version, reason: 'end_of_life' })]);
      expect([codeOf(reserved), codeOf(retired)].filter((code) => code === 'synced'), `round ${String(round)}`).toHaveLength(1);
      if (codeOf(reserved) === 'synced') expect(codeOf(retired)).toBe('ASSET_HAS_RESERVATIONS');
      else expect(codeOf(reserved)).toBe('VALIDATION_FAILED');
    }
  });
});

describe('PRD 5.2 #1 / STD-TEST-21: real parallel reserves', () => {
  it('GP-005: two parallel reserves of the same unit for overlapping dates: exactly one succeeds, the other is RESERVATION_CONFLICT', async () => {
    const model = await h.newModel();
    const unit = await h.newUnit(model);
    const mk = async (start: string, end: string) => {
      const { customer, recipient } = await h.newCustomer();
      const created = synced(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: start, end_on: end, lines: [{ asset_id: unit, recipient_id: recipient }] }));
      return { rental: str(created['rental_id']), hash: (created['preview'] as { preview_hash: string }).preview_hash };
    };
    const a = await mk('2028-01-10', '2028-01-14');
    const b = await mk('2028-01-12', '2028-01-16');
    const results = await Promise.all([reserve(a), reserve(b)]);
    expect(results.map(codeOf).sort()).toEqual(['RESERVATION_CONFLICT', 'synced']);
    expect(await count('rental.reservation', `asset_id = $1 AND status = 'held'`, [unit])).toBe(1);
  });

  it('GP-004: eight parallel reserves on eight different units of one model all succeed', async () => {
    const model = await h.newModel();
    const drafts = await Promise.all(Array.from({ length: 8 }, () => draft({ model, start: '2028-02-01', end: '2028-02-03' })));
    const results = await Promise.all(drafts.map((d) => reserve(d)));
    expect(results.map(codeOf)).toEqual(Array.from({ length: 8 }, () => 'synced'));
    expect(await count('rental.reservation', `rental_id = ANY($1::uuid[]) AND status = 'held'`, [drafts.map((d) => d.rental)])).toBe(8);
  });

  it('GP-005: two multi-line reserves sharing two units in opposite order: one commits, the other conflicts, neither deadlocks (40P01)', async () => {
    const model = await h.newModel();
    const [u1, u2] = [await h.newUnit(model), await h.newUnit(model)];
    for (let round = 0; round < 5; round += 1) {
      const start = `2028-0${String(3 + round)}-01`;
      const end = `2028-0${String(3 + round)}-04`;
      const mk = async (assets: string[]) => {
        const { customer, recipient } = await h.newCustomer();
        const created = synced(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: start, end_on: end, lines: assets.map((asset_id) => ({ asset_id, recipient_id: recipient })) }));
        return { rental: str(created['rental_id']), hash: (created['preview'] as { preview_hash: string }).preview_hash };
      };
      const a = await mk([u1, u2]);
      const b = await mk([u2, u1]);
      const results = await Promise.all([reserve(a), reserve(b)]);
      expect(results.map(codeOf).sort()).toEqual(['RESERVATION_CONFLICT', 'synced']);
    }
  });
});

describe('GP-007 / RF-018: rental.cancel', () => {
  it('GP-007: cancelling a draft cancels it and touches no reservation', async () => {
    const d = await draft();
    const done = synced(await h.send('rental.cancel', { rental_id: d.rental }));
    expect(done).toMatchObject({ status: 'cancelled', released_reservations: 0, reversed_charges: 0 });
    expect((await h.sql('SELECT status, cancelled_by FROM rental.rental WHERE id = $1', [d.rental]))[0]).toMatchObject({ status: 'cancelled' });
  });

  it('GP-007: cancelling a reserved rental releases its reservations (rows stay, status changes) and frees the unit for another renter', async () => {
    const model = await h.newModel();
    const d = await draft({ model, units: 2, start: '2028-04-01', end: '2028-04-03' });
    synced(await reserve(d));
    const before = await count('rental.reservation', 'rental_id = $1', [d.rental]);
    const done = synced(await h.send('rental.cancel', { rental_id: d.rental }));
    expect(done['released_reservations']).toBe(2);
    expect(await count('rental.reservation', 'rental_id = $1', [d.rental])).toBe(before);
    expect(await count('rental.reservation', `rental_id = $1 AND status = 'released'`, [d.rental])).toBe(2);
    expect(await count('rental.rental_line', `rental_id = $1 AND status = 'released'`, [d.rental])).toBe(2);
    const { customer, recipient } = await h.newCustomer();
    const again = synced(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2028-04-01', end_on: '2028-04-03', lines: [{ asset_id: d.units[0], recipient_id: recipient }] }));
    expect(codeOf(await h.send('rental.reserve', { rental_id: str(again['rental_id']), preview_hash: (again['preview'] as { preview_hash: string }).preview_hash }))).toBe('synced');
  });

  it('RF-018: rent posted at reserve is reversed in full on cancel: one reversal per charge and a net of zero', async () => {
    const d = await draft({ start: '2026-12-10', end: '2026-12-11', units: 2, rate: 100_000 });
    synced(await reserve(d));
    expect(await count('finance.ledger_entry', `rental_id = $1 AND type = 'charge_posted'`, [d.rental])).toBe(2);
    const done = synced(await h.send('rental.cancel', { rental_id: d.rental }));
    expect(done['reversed_charges']).toBe(2);
    expect(await count('finance.ledger_entry', `rental_id = $1 AND type = 'reversal'`, [d.rental])).toBe(2);
    expect(await count('finance.charge', `rental_id = $1 AND state = 'reversed'`, [d.rental])).toBe(2);
  });

  it('GP-007: a rental with a dispatched line is refused with INVALID_TRANSITION and nothing changes', async () => {
    const d = await draft({ start: '2028-05-01', end: '2028-05-02' });
    synced(await reserve(d));
    await h.sql(`UPDATE rental.rental_line SET status = 'out', dispatched_at = now() WHERE rental_id = $1`, [d.rental]);
    expect(codeOf(await h.send('rental.cancel', { rental_id: d.rental }))).toBe('INVALID_TRANSITION');
    expect((await h.sql('SELECT status FROM rental.rental WHERE id = $1', [d.rental]))[0]?.['status']).toBe('reserved');
    expect(await count('rental.reservation', `rental_id = $1 AND status = 'held'`, [d.rental])).toBe(1);
  });

  it('GP-008: an active or already cancelled rental cannot be cancelled', async () => {
    const d = await draft({ start: '2028-05-10', end: '2028-05-11' });
    synced(await h.send('rental.cancel', { rental_id: d.rental }));
    expect(codeOf(await h.send('rental.cancel', { rental_id: d.rental }))).toBe('INVALID_TRANSITION');
    const e = await draft({ start: '2028-05-10', end: '2028-05-11' });
    synced(await reserve(e));
    await h.sql(`UPDATE rental.rental SET status = 'active' WHERE id = $1`, [e.rental]);
    expect(codeOf(await h.send('rental.cancel', { rental_id: e.rental }))).toBe('INVALID_TRANSITION');
  });
});

describe('GP-008 / GP-004: the database refuses illegal moves (STD-DB-26)', () => {
  async function status(rental: string, to: string): Promise<string> {
    try {
      await h.sql('UPDATE rental.rental SET status = $2 WHERE id = $1', [rental, to]);
      return 'ok';
    } catch (error) {
      return (error as Error).message;
    }
  }

  it('GP-042: a draft cannot jump to active or completed, a reserved rental cannot go back to draft', async () => {
    const d = await draft({ start: '2028-06-01', end: '2028-06-02' });
    expect(await status(d.rental, 'active')).toMatch(/INVALID_TRANSITION/);
    expect(await status(d.rental, 'completed')).toMatch(/INVALID_TRANSITION/);
    synced(await reserve(d));
    expect(await status(d.rental, 'draft')).toMatch(/INVALID_TRANSITION/);
  });

  it('GP-007: cancelled and completed are terminal and no other status moves to cancelled once active', async () => {
    const d = await draft({ start: '2028-06-01', end: '2028-06-02' });
    synced(await h.send('rental.cancel', { rental_id: d.rental }));
    for (const to of RENTAL_STATUSES) expect(await status(d.rental, to), to).toMatch(/INVALID_TRANSITION/);
  });

  it('GP-008: the SQL transition function equals the domain table for every pair', async () => {
    for (const from of RENTAL_STATUSES) {
      for (const to of RENTAL_STATUSES) {
        const [row] = await h.sql('SELECT rental.is_valid_rental_transition($1, $2) AS ok', [from, to]);
        expect(row?.['ok'], `${from} -> ${to}`).toBe(isValidRentalTransition(from, to));
      }
    }
  });

  it('ADR-0001: reservation rows are never deleted by the app role and never leave a final status', async () => {
    const d = await draft({ start: '2028-06-10', end: '2028-06-11' });
    synced(await reserve(d));
    await expect(h.db.withOrg(orgA, (q) => q.query('DELETE FROM rental.reservation WHERE rental_id = $1', [d.rental]))).rejects.toThrow(/permission denied/);
    synced(await h.send('rental.cancel', { rental_id: d.rental }));
    await expect(h.sql(`UPDATE rental.reservation SET status = 'held' WHERE rental_id = $1`, [d.rental])).rejects.toThrow(/INVALID_TRANSITION/);
  });
});

describe('CMD-010..012 / STD-TEST-20: idempotency', () => {
  it('CMD-010: the same command_id and payload returns the stored result and reserves once', async () => {
    const d = await draft({ start: '2028-07-01', end: '2028-07-02' });
    const commandId = randomUUID();
    const first = synced(await h.send('rental.reserve', { rental_id: d.rental, preview_hash: d.hash }, { commandId }));
    const second = synced(await h.send('rental.reserve', { rental_id: d.rental, preview_hash: d.hash }, { commandId }));
    expect(second).toEqual(first);
    expect(await count('rental.reservation', 'rental_id = $1', [d.rental])).toBe(1);
  });

  it('CMD-011: the same command_id with another payload is IDEMPOTENCY_KEY_REUSED', async () => {
    const d = await draft({ start: '2028-07-05', end: '2028-07-06' });
    const commandId = randomUUID();
    synced(await h.send('rental.reserve', { rental_id: d.rental, preview_hash: d.hash }, { commandId }));
    expect(codeOf(await h.send('rental.reserve', { rental_id: d.rental, preview_hash: d.hash, deposit_total_paise: 1 }, { commandId }))).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('CMD-012: two parallel requests with one command_id commit once', async () => {
    const d = await draft({ start: '2028-07-10', end: '2028-07-11' });
    const commandId = randomUUID();
    const [a, b] = await Promise.all([
      h.send('rental.reserve', { rental_id: d.rental, preview_hash: d.hash }, { commandId }),
      h.send('rental.reserve', { rental_id: d.rental, preview_hash: d.hash }, { commandId }),
    ]);
    expect(synced(a)).toEqual(synced(b));
    expect(await count('rental.reservation', 'rental_id = $1', [d.rental])).toBe(1);
  });

  it('CMD-010: a replayed rejection returns the same rejection, extensions included', async () => {
    const model = await h.newModel();
    const first = await draft({ model, start: '2028-08-01', end: '2028-08-02' });
    synced(await reserve(first));
    const { customer, recipient } = await h.newCustomer();
    const created = synced(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2028-08-01', end_on: '2028-08-02', lines: [{ asset_id: first.units[0], recipient_id: recipient }] }));
    const body = { rental_id: str(created['rental_id']), preview_hash: (created['preview'] as { preview_hash: string }).preview_hash };
    const commandId = randomUUID();
    const one = await h.send('rental.reserve', body, { commandId });
    const two = await h.send('rental.reserve', body, { commandId });
    expect(codeOf(one)).toBe('RESERVATION_CONFLICT');
    if (one.status !== 'rejected' || two.status !== 'rejected') throw new Error('unreachable');
    expect(two.problem.extensions).toEqual(one.problem.extensions);
  });
});
