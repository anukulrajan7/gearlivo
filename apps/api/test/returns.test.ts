import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { commandRegistry } from '@gearlivo/contracts';
import { addDays, orgDateOf } from '@gearlivo/domain';
import { codeOf, createHandoverHarness, orgA, orgB, roleTokens, str, synced, userA, userTech, userWarehouse, userWarehouse2 } from './support/handover-harness.ts';
import type { HandoverHarness, HandoverWorld, ReturnWorldOptions } from './support/handover-harness.ts';
import type { RateLimiter } from '../src/pipeline/rate-limit.ts';

let h: HandoverHarness;

beforeAll(async () => {
  h = await createHandoverHarness();
});

afterAll(async () => {
  await h.close();
});

const today = (zone = 'Asia/Kolkata'): string => orgDateOf(new Date(), zone);
const hoursAgo = (hours: number): string => new Date(Date.now() - hours * 3_600_000).toISOString();
const hoursAhead = (hours: number): string => new Date(Date.now() + hours * 3_600_000).toISOString();

function scanIn(w: HandoverWorld, index: number, extra: Record<string, unknown> = {}, token = 'wh-a', commandId?: string) {
  return h.send('return.scanIn', { action_id: w.action, rental_line_id: w.lines[index], serial: w.serials[index], method: 'scan', ...extra }, { token, ...(commandId ? { commandId } : {}) });
}

const movementsBack = (w: HandoverWorld) => h.count('catalog.movement', `asset_id = ANY($1::uuid[]) AND to_custody_type = 'stock_location' AND method IN ('scan', 'manual')`, [w.assets]);
const returnScans = (w: HandoverWorld) => h.count('rental.return_scan', 'rental_id = $1', [w.rental]);

async function lineRow(w: HandoverWorld, index: number): Promise<Record<string, unknown>> {
  const [row] = await h.sql(`SELECT status, returned_on::text AS returned_on, returned_at FROM rental.rental_line WHERE id = $1`, [w.lines[index]]);
  return row ?? {};
}

async function unitState(w: HandoverWorld, index: number): Promise<string> {
  const [row] = await h.sql('SELECT state FROM catalog.asset_unit WHERE id = $1', [w.assets[index]]);
  return str(row?.['state']);
}

async function rentalStatus(w: HandoverWorld): Promise<string> {
  const [row] = await h.sql('SELECT status FROM rental.rental WHERE id = $1', [w.rental]);
  return str(row?.['status']);
}

async function actionRow(w: HandoverWorld): Promise<Record<string, unknown>> {
  const [row] = await h.sql('SELECT state, outcome_code FROM actions.smart_action WHERE id = $1', [w.action]);
  return row ?? {};
}

describe('GP-022 and registry: the return and inspection commands', () => {
  it('GP-022: the registry classifies return.scanIn, return.recordAccessories and inspection.record as offline-capable', () => {
    expect(commandRegistry['return.scanIn']).toBe('offline-capable');
    expect(commandRegistry['return.recordAccessories']).toBe('offline-capable');
    expect(commandRegistry['inspection.record']).toBe('offline-capable');
  });

  it('GP-027: the registry classifies inspection.markReady as online-only', () => {
    expect(commandRegistry['inspection.markReady']).toBe('online-only');
  });
});

describe('GP-022 / GP-024 / GP-081 / B21: return.scanIn', () => {
  it('GP-022, GP-024: one scan moves one line only: custody back to stock, unit to inspection, line returned, reservation ended, rental partially_returned, action still executing', async () => {
    const w = await h.returnWorld({ lines: 2 });
    const result = synced(await scanIn(w, 0));
    expect(result).toMatchObject({ rental_line_id: w.lines[0], business_id: w.businessIds[0], rental_status: 'partially_returned', action_state: 'executing', already_returned: false, late_periods: 0 });
    expect(await unitState(w, 0)).toBe('inspection');
    expect(await unitState(w, 1)).toBe('out');
    expect(await lineRow(w, 0)).toMatchObject({ status: 'returned' });
    expect(await lineRow(w, 1)).toMatchObject({ status: 'out', returned_on: null });
    const [reservation] = await h.sql(`SELECT status FROM rental.reservation WHERE rental_line_id = $1`, [w.lines[0]]);
    expect(reservation?.['status']).toBe('ended');
    const [other] = await h.sql(`SELECT status FROM rental.reservation WHERE rental_line_id = $1`, [w.lines[1]]);
    expect(other?.['status']).toBe('active');
    const [movement] = await h.sql(`SELECT from_custody_type, from_custody_ref, to_custody_type, to_custody_ref, method FROM catalog.movement WHERE id = $1`, [result['movement_id']]);
    expect(movement).toMatchObject({ from_custody_type: 'recipient', from_custody_ref: w.recipient, to_custody_type: 'stock_location', to_custody_ref: null, method: 'scan' });
    expect(await movementsBack(w)).toBe(1);
    expect(await actionRow(w)).toMatchObject({ state: 'executing' });
  });

  it('GP-024, B21: the last line completes the rental and the RETURN with outcome returned, and the timeline links the effect', async () => {
    const w = await h.returnWorld({ lines: 2 });
    synced(await scanIn(w, 0));
    const last = synced(await scanIn(w, 1));
    expect(last).toMatchObject({ rental_status: 'completed', action_state: 'completed' });
    expect(await rentalStatus(w)).toBe('completed');
    expect(await actionRow(w)).toMatchObject({ state: 'completed', outcome_code: 'returned' });
    expect(await h.count('actions.action_event', `action_id = $1 AND kind = 'effect_recorded'`, [w.action])).toBe(2);
    expect(await h.count('actions.action_event', `action_id = $1 AND kind = 'completed'`, [w.action])).toBe(1);
    expect(await h.count('platform.outbox', `topic = 'action.state_changed' AND payload->>'action_id' = $1 AND payload->>'to_state' = 'completed'`, [w.action])).toBe(1);
  });

  it('GP-021, B21: a COLLECT completes the same way as a RETURN', async () => {
    const w = await h.returnWorld({ type: 'COLLECT' });
    expect(synced(await scanIn(w, 0))).toMatchObject({ action_state: 'completed', rental_status: 'completed' });
    expect(await actionRow(w)).toMatchObject({ state: 'completed', outcome_code: 'returned' });
  });

  it('GP-022: a serial that is not the unit of this line is SERIAL_MISMATCH naming the expected unit, and nothing is written', async () => {
    const w = await h.returnWorld({ lines: 2 });
    const out = await h.send('return.scanIn', { action_id: w.action, rental_line_id: w.lines[0], serial: w.serials[1], method: 'scan' }, { token: 'wh-a' });
    expect(codeOf(out)).toBe('SERIAL_MISMATCH');
    expect(out.status === 'rejected' && out.detail).toContain(w.businessIds[0]);
    expect(await returnScans(w)).toBe(0);
    expect(await movementsBack(w)).toBe(0);
    expect(await unitState(w, 0)).toBe('out');
  });

  it('GP-011, GP-OQ-24: a manual entry carries only the reason "label unreadable"', async () => {
    const w = await h.returnWorld({ lines: 2 });
    expect(codeOf(await scanIn(w, 0, { method: 'manual' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await scanIn(w, 0, { method: 'scan', manual_reason: 'label unreadable' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await scanIn(w, 0, { method: 'manual', manual_reason: 'lost label' }))).toBe('VALIDATION_FAILED');
    synced(await scanIn(w, 0, { method: 'manual', manual_reason: 'label unreadable' }));
    const [row] = await h.sql('SELECT method, manual_reason FROM rental.return_scan WHERE rental_line_id = $1', [w.lines[0]]);
    expect(row).toMatchObject({ method: 'manual', manual_reason: 'label unreadable' });
  });

  it('GP-022: a line that is not out, an unknown line and a blank serial are refused', async () => {
    const w = await h.returnWorld({ lines: 2 });
    expect(codeOf(await h.send('return.scanIn', { action_id: w.action, rental_line_id: randomUUID(), serial: w.serials[0], method: 'scan' }, { token: 'wh-a' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('return.scanIn', { action_id: w.action, rental_line_id: w.lines[0], serial: '  ', method: 'scan' }, { token: 'wh-a' }))).toBe('VALIDATION_FAILED');
    await h.sql(`UPDATE rental.rental_line SET status = 'released' WHERE id = $1`, [w.lines[0]]);
    expect(codeOf(await scanIn(w, 0))).toBe('INVALID_TRANSITION');
    expect(await returnScans(w)).toBe(0);
  });

  it('GP-022: a DELIVER is not a return action', async () => {
    const w = await h.world();
    expect(codeOf(await h.send('return.scanIn', { action_id: w.action, rental_line_id: w.lines[0], serial: w.serials[0], method: 'scan' }, { token: 'wh-a' }))).toBe('VALIDATION_FAILED');
  });
});

describe('CAT-024 / B3: a unit that is lost is not received by return.scanIn', () => {
  it('CAT-024: scanning in a lost unit is INVALID_TRANSITION; no movement, no return scan, the line stays out and the unit stays lost', async () => {
    const w = await h.returnWorld();
    await h.sql(`UPDATE catalog.asset_unit SET state = 'lost', state_before_lost = 'out' WHERE id = $1`, [w.assets[0]]);
    const refused = await scanIn(w, 0);
    expect(codeOf(refused)).toBe('INVALID_TRANSITION');
    expect(refused.status === 'rejected' ? refused.detail : '').toContain('lost');
    expect(await movementsBack(w)).toBe(0);
    expect(await returnScans(w)).toBe(0);
    expect(await unitState(w, 0)).toBe('lost');
    expect(await lineRow(w, 0)).toMatchObject({ status: 'out' });
    expect(await actionRow(w)).toMatchObject({ state: 'executing' });
  });
});

describe('GP-081 / GP-OQ-25 / GPT-099 / GPT-102: returned_on is the org date of the return time', () => {
  it('GPT-099: with org time zone Asia/Kolkata, 18:29:59Z and 18:30:00Z fall on two different org dates, each set in the movement transaction', async () => {
    const w = await h.returnWorld({ lines: 3 });
    const day = orgDateOf(new Date(Date.now() - 3 * 86_400_000), 'UTC');
    const before = `${day}T18:29:59.000Z`;
    const after = `${day}T18:30:00.000Z`;
    synced(await scanIn(w, 0, { occurred_at: before }));
    synced(await scanIn(w, 1, { occurred_at: after }));
    expect(await lineRow(w, 0)).toMatchObject({ returned_on: day });
    expect(await lineRow(w, 1)).toMatchObject({ returned_on: addDays(day, 1) });
    expect(await lineRow(w, 2)).toMatchObject({ returned_on: null });
    const [scan] = await h.sql(`SELECT returned_at, committed_at, client_created_at, returned_on::text AS returned_on FROM rental.return_scan WHERE rental_line_id = $1`, [w.lines[0]]);
    expect((scan?.['returned_at'] as Date).toISOString()).toBe(before);
    expect((scan?.['committed_at'] as Date).getTime()).toBeGreaterThan((scan?.['returned_at'] as Date).getTime());
    const [movement] = await h.sql(`SELECT m.occurred_at, m.client_created_at FROM catalog.movement m JOIN rental.return_scan s ON s.movement_id = m.id WHERE s.rental_line_id = $1`, [w.lines[0]]);
    expect((movement?.['occurred_at'] as Date).toISOString()).toBe(before);
  });

  it('GPT-102: a device time after the commit time is capped at the commit time, and so is a return with no device time', async () => {
    const w = await h.returnWorld({ lines: 2 });
    synced(await scanIn(w, 0, { occurred_at: hoursAhead(3) }));
    synced(await scanIn(w, 1));
    for (const index of [0, 1]) {
      const [scan] = await h.sql(`SELECT returned_at, committed_at FROM rental.return_scan WHERE rental_line_id = $1`, [w.lines[index]]);
      expect((scan?.['returned_at'] as Date).getTime()).toBe((scan?.['committed_at'] as Date).getTime());
    }
  });

  it('GP-081: the org date follows the org time zone, not the server zone (Pacific/Kiritimati, 14 hours ahead of UTC)', async () => {
    const w = await h.returnWorld({ timezone: 'Pacific/Kiritimati' });
    try {
      const instant = hoursAgo(1);
      synced(await scanIn(w, 0, { occurred_at: instant }));
      expect(await lineRow(w, 0)).toMatchObject({ returned_on: orgDateOf(new Date(instant), 'Pacific/Kiritimati') });
    } finally {
      await h.sql(`UPDATE identity.organization SET timezone = 'Asia/Kolkata' WHERE org_id = $1`, [w.org]);
    }
  });

  it('GP-081: a replay leaves returned_on unchanged, and the database refuses to change it', async () => {
    const w = await h.returnWorld();
    const id = randomUUID();
    const occurredAt = hoursAgo(30);
    const first = synced(await scanIn(w, 0, { occurred_at: occurredAt }, 'wh-a', id));
    const before = await lineRow(w, 0);
    expect(synced(await scanIn(w, 0, { occurred_at: occurredAt }, 'wh-a', id))).toEqual(first);
    expect(await lineRow(w, 0)).toEqual(before);
    await expect(h.sql(`UPDATE rental.rental_line SET returned_on = '2030-01-01' WHERE id = $1`, [w.lines[0]])).rejects.toThrow(/set once/);
  });

  it('CMD-022: an occurred_at more than 7 days from server time is VALIDATION_FAILED and writes nothing', async () => {
    const w = await h.returnWorld();
    expect(codeOf(await scanIn(w, 0, { occurred_at: hoursAgo(24 * 8) }))).toBe('VALIDATION_FAILED');
    expect(await returnScans(w)).toBe(0);
    expect(await unitState(w, 0)).toBe('out');
  });
});

describe('GP-OQ-04 / RF-013: late periods are whole periods after the inclusive end date, computed at read time', () => {
  async function lateOf(opts: ReturnWorldOptions, daysAfterEnd: number): Promise<Record<string, unknown>> {
    const endOn = addDays(today(), -daysAfterEnd);
    const w = await h.returnWorld({ ...opts, startOn: addDays(endOn, -3), endOn });
    return synced(await scanIn(w, 0));
  }

  it('GP-OQ-04: a return on the end date is on time (no cut-off hour); the day after is 1 period late', async () => {
    expect((await lateOf({ basis: 'daily' }, 0))['late_periods']).toBe(0);
    expect((await lateOf({ basis: 'daily' }, 1))['late_periods']).toBe(1);
    expect((await lateOf({ basis: 'daily' }, 10))['late_periods']).toBe(10);
  });

  it('RF-013: a weekly line 8 days late is 2 periods; 7 days late is 1', async () => {
    expect((await lateOf({ basis: 'weekly' }, 8))['late_periods']).toBe(2);
    expect((await lateOf({ basis: 'weekly' }, 7))['late_periods']).toBe(1);
  });

  it('RF-013: nothing about lateness is stored on the return scan or the line', async () => {
    const columns = await h.sql(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'rental' AND table_name IN ('return_scan', 'rental_line') AND column_name ILIKE '%late%' AND column_name <> 'late_fee_bp'`,
    );
    expect(columns).toEqual([]);
  });
});

describe('GP-043 / GP-OQ-09: the same return twice produces one movement', () => {
  it('GP-OQ-09: the same actor and the same unit again (a new command id) answers with the original result and no discrepancy', async () => {
    const w = await h.returnWorld({ lines: 2 });
    const first = synced(await scanIn(w, 0));
    const second = synced(await scanIn(w, 0));
    expect(second).toMatchObject({ return_scan_id: first['return_scan_id'], movement_id: first['movement_id'], already_returned: true });
    expect(await movementsBack(w)).toBe(1);
    expect(await h.count('rental.discrepancy', 'rental_line_id = $1', [w.lines[0]])).toBe(0);
  });

  it('GP-043: after the RETURN completed, the same actor and the same unit still gets the original result', async () => {
    const w = await h.returnWorld();
    const first = synced(await scanIn(w, 0));
    expect(await actionRow(w)).toMatchObject({ state: 'completed' });
    expect(synced(await scanIn(w, 0))).toMatchObject({ return_scan_id: first['return_scan_id'], already_returned: true });
  });

  it('GP-043, CMD-022: another actor on a returned line is INVALID_TRANSITION, writes a custody_fact_rejected discrepancy, and the line keeps one movement', async () => {
    const w = await h.returnWorld({ lines: 2 });
    synced(await scanIn(w, 0));
    expect(codeOf(await scanIn(w, 0, {}, 'ops-a'))).toBe('INVALID_TRANSITION');
    expect(await h.count('rental.discrepancy', `kind = 'custody_fact_rejected' AND rental_line_id = $1 AND source_command_type = 'return.scanIn'`, [w.lines[0]])).toBe(1);
    expect(await movementsBack(w)).toBe(1);
  });

  it('GP-043: parallel scans of one line by one actor with different command ids leave exactly one movement and one return scan', async () => {
    const w = await h.returnWorld({ lines: 2 });
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => scanIn(w, 0)));
    expect(results.map(codeOf)).toEqual(['synced', 'synced', 'synced', 'synced', 'synced']);
    expect(await movementsBack(w)).toBe(1);
    expect(await h.count('rental.return_scan', 'rental_line_id = $1', [w.lines[0]])).toBe(1);
    expect(results.filter((r) => synced(r)['already_returned'] === false)).toHaveLength(1);
    expect(new Set(results.map((r) => synced(r)['return_scan_id'])).size).toBe(1);
  });

  it('GP-043: two actors scanning one line in parallel commit one and reject the other with INVALID_TRANSITION', async () => {
    const w = await h.returnWorld();
    const results = await Promise.all([scanIn(w, 0, {}, 'wh-a'), scanIn(w, 0, {}, 'ops-a')]);
    expect(results.map(codeOf).sort()).toEqual(['INVALID_TRANSITION', 'synced']);
    expect(await movementsBack(w)).toBe(1);
  });

  it('GP-043: parallel scans of different lines of one action each commit once and the action completes once', async () => {
    const w = await h.returnWorld({ lines: 4 });
    const results = await Promise.all([0, 1, 2, 3].map((index) => scanIn(w, index)));
    expect(results.map(codeOf)).toEqual(['synced', 'synced', 'synced', 'synced']);
    expect(await movementsBack(w)).toBe(4);
    expect(await rentalStatus(w)).toBe('completed');
    expect(await h.count('actions.action_event', `action_id = $1 AND kind = 'completed'`, [w.action])).toBe(1);
  });
});

describe('CMD-022: a return that arrives late', () => {
  it('CMD-022: a scan for a cancelled action is INVALID_TRANSITION and writes nothing', async () => {
    const w = await h.returnWorld();
    await h.sql(`UPDATE actions.smart_action SET state = 'cancelled', cancel_reason = 'withdrawn' WHERE id = $1`, [w.action]);
    expect(codeOf(await scanIn(w, 0))).toBe('INVALID_TRANSITION');
    expect(await returnScans(w)).toBe(0);
    expect(await movementsBack(w)).toBe(0);
    expect(await lineRow(w, 0)).toMatchObject({ status: 'out' });
    expect(await unitState(w, 0)).toBe('out');
  });

  it('CMD-022: a scan after the unit was retired is INVALID_TRANSITION, with no movement and the unit left retired', async () => {
    const w = await h.returnWorld();
    await h.sql(`UPDATE catalog.asset_unit SET state = 'lost', state_before_lost = 'out' WHERE id = $1`, [w.assets[0]]);
    await h.sql(`UPDATE catalog.asset_unit SET state = 'retired', state_before_lost = NULL, retire_reason = 'written_off' WHERE id = $1`, [w.assets[0]]);
    expect(codeOf(await scanIn(w, 0))).toBe('INVALID_TRANSITION');
    expect(await returnScans(w)).toBe(0);
    expect(await movementsBack(w)).toBe(0);
    expect(await unitState(w, 0)).toBe('retired');
    expect(await rentalStatus(w)).toBe('active');
  });

  it('CMD-022: a scan after the action was reassigned is FORBIDDEN with a scope_denied audit row and writes nothing', async () => {
    const w = await h.returnWorld();
    const [row] = await h.sql('SELECT row_version FROM actions.smart_action WHERE id = $1', [w.action]);
    synced(await h.send('action.assign', { action_id: w.action, expected_version: Number(row?.['row_version']), assignee_id: userWarehouse2, due_at: hoursAhead(30) }, { token: 'owner-a' }));
    const before = await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'return.scanIn' AND reason = 'scope_denied'`);
    expect(codeOf(await scanIn(w, 0))).toBe('FORBIDDEN');
    expect(await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'return.scanIn' AND reason = 'scope_denied'`)).toBe(before + 1);
    expect(await returnScans(w)).toBe(0);
    expect(await movementsBack(w)).toBe(0);
  });

  it('CMD-022: a scan for a line that was released or already returned elsewhere is INVALID_TRANSITION', async () => {
    const w = await h.returnWorld({ lines: 2 });
    await h.sql(`UPDATE rental.rental_line SET status = 'reserved' WHERE id = $1`, [w.lines[0]]);
    expect(codeOf(await scanIn(w, 0))).toBe('INVALID_TRANSITION');
    expect(await returnScans(w)).toBe(0);
  });
});

describe('GP-023 / GP-072: return.recordAccessories', () => {
  it('GP-023: each missing accessory becomes one accessory_missing discrepancy with no charge, and a came-back item writes nothing', async () => {
    const w = await h.returnWorld({ lines: 2, accessories: ['charger', 'bag'] });
    synced(await scanIn(w, 0));
    const ledgerBefore = await h.count('finance.ledger_entry', 'rental_id = $1', [w.rental]);
    const result = synced(
      await h.send('return.recordAccessories', { action_id: w.action, rental_line_id: w.lines[0], items: [{ name: 'charger', answer: 'missing' }, { name: 'bag', answer: 'came_back' }] }, { token: 'wh-a' }),
    );
    expect(result).toMatchObject({ answered: 2, missing: ['charger'], discrepancies_created: 1 });
    const rows = await h.sql(`SELECT kind, item_name, asset_id, rental_id, source_command_type FROM rental.discrepancy WHERE rental_line_id = $1`, [w.lines[0]]);
    expect(rows).toEqual([{ kind: 'accessory_missing', item_name: 'charger', asset_id: w.assets[0], rental_id: w.rental, source_command_type: 'return.recordAccessories' }]);
    expect(await h.count('finance.ledger_entry', 'rental_id = $1', [w.rental])).toBe(ledgerBefore);
    expect(await h.count('finance.deposit_adjustment', 'rental_id = $1', [w.rental])).toBe(0);
  });

  it('GP-023: the same item reported missing again, by a new command, writes no second discrepancy', async () => {
    const w = await h.returnWorld({ accessories: ['charger'] });
    synced(await scanIn(w, 0));
    const body = { action_id: w.action, rental_line_id: w.lines[0], items: [{ name: 'charger', answer: 'missing' }] };
    expect(synced(await h.send('return.recordAccessories', body, { token: 'wh-a' }))).toMatchObject({ discrepancies_created: 1 });
    expect(synced(await h.send('return.recordAccessories', body, { token: 'wh-a' }))).toMatchObject({ discrepancies_created: 0 });
    expect(await h.count('rental.discrepancy', `kind = 'accessory_missing' AND rental_line_id = $1`, [w.lines[0]])).toBe(1);
  });

  it('GP-023: an item the model does not require, a repeated item, an answer outside the two words and an unreturned line are refused', async () => {
    const w = await h.returnWorld({ lines: 2, accessories: ['charger'] });
    const send = (items: unknown[], line = 0) => h.send('return.recordAccessories', { action_id: w.action, rental_line_id: w.lines[line], items }, { token: 'wh-a' });
    expect(codeOf(await send([{ name: 'charger', answer: 'missing' }]))).toBe('INVALID_TRANSITION');
    synced(await scanIn(w, 0));
    expect(codeOf(await send([{ name: 'mouse', answer: 'missing' }]))).toBe('VALIDATION_FAILED');
    expect(codeOf(await send([{ name: 'charger', answer: 'missing' }, { name: 'charger', answer: 'came_back' }]))).toBe('VALIDATION_FAILED');
    expect(codeOf(await send([{ name: 'charger', answer: 'packed' }]))).toBe('VALIDATION_FAILED');
    expect(await h.count('rental.discrepancy', 'rental_id = $1', [w.rental])).toBe(0);
  });

  it('GP-072: the last scan completes the RETURN, and the accessory answer for that laptop is still accepted afterwards', async () => {
    const w = await h.returnWorld({ accessories: ['charger'] });
    synced(await scanIn(w, 0));
    expect(await actionRow(w)).toMatchObject({ state: 'completed' });
    expect(synced(await h.send('return.recordAccessories', { action_id: w.action, rental_line_id: w.lines[0], items: [{ name: 'charger', answer: 'missing' }] }, { token: 'wh-a' }))).toMatchObject({
      discrepancies_created: 1,
    });
  });

  it('GP-023: a cancelled action takes no accessory record', async () => {
    const w = await h.returnWorld({ lines: 2, accessories: ['charger'] });
    synced(await scanIn(w, 0));
    await h.sql(`UPDATE actions.smart_action SET state = 'cancelled', cancel_reason = 'withdrawn' WHERE id = $1`, [w.action]);
    expect(codeOf(await h.send('return.recordAccessories', { action_id: w.action, rental_line_id: w.lines[0], items: [{ name: 'charger', answer: 'missing' }] }, { token: 'wh-a' }))).toBe('INVALID_TRANSITION');
    expect(await h.count('rental.discrepancy', 'rental_id = $1', [w.rental])).toBe(0);
  });
});

describe('GP-034: the return receipt notice', () => {
  it('GP-034: the first return of a rental queues exactly one notice.return_received.email; later lines add nothing', async () => {
    const w = await h.returnWorld({ lines: 2 });
    const [version] = await h.sql(
      `INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, verification_method, proposed_by, command_id) VALUES ($1, 'customer', $2, 'Meera Rao', 'billing@acme.test', 'code', $3, $4) RETURNING id`,
      [w.org, w.customer, userA, randomUUID()],
    );
    await h.sql(`INSERT INTO customers.contact_event (org_id, contact_version_id, kind) VALUES ($1, $2, 'proposed'), ($1, $2, 'verified')`, [w.org, version?.['id']]);
    const ref = `R-${w.rental.slice(0, 8).toUpperCase()}`;
    const rows = () => h.sql(`SELECT payload FROM platform.outbox WHERE topic = 'notice.return_received.email' AND payload->>'rentalRefInterim' = $1`, [ref]);
    synced(await scanIn(w, 0));
    expect(await rows()).toHaveLength(1);
    synced(await scanIn(w, 1));
    const after = await rows();
    expect(after).toHaveLength(1);
    expect(after[0]?.['payload']).toMatchObject({ to: 'billing@acme.test', customerName: 'Meera Rao', lineCount: 2 });
  });
});

describe('SA-OQ-11 / SA-020: action.complete is closed for every enabled type', () => {
  it('SA-020: action.complete on an executing RETURN is VALIDATION_FAILED naming return.scanIn, and the action stays executing', async () => {
    const w = await h.returnWorld();
    const [row] = await h.sql('SELECT row_version FROM actions.smart_action WHERE id = $1', [w.action]);
    const refused = await h.send('action.complete', { action_id: w.action, expected_version: Number(row?.['row_version']), outcome_code: 'returned' }, { token: 'owner-a' });
    expect(codeOf(refused)).toBe('VALIDATION_FAILED');
    expect(refused.status === 'rejected' && refused.detail).toContain('return.scanIn');
    expect(await actionRow(w)).toMatchObject({ state: 'executing' });
  });
});

describe('STD-TEST-26 / GP-OQ-17: return commands: 401, 403 per role, assigned scope, two orgs, audit, replay, parallel', () => {
  const calls: [string, (w: HandoverWorld) => Record<string, unknown>][] = [
    ['return.scanIn', (w) => ({ action_id: w.action, rental_line_id: w.lines[0], serial: w.serials[0], method: 'scan' })],
    ['return.recordAccessories', (w) => ({ action_id: w.action, rental_line_id: w.lines[0], items: [{ name: 'charger', answer: 'missing' }] })],
  ];

  it('GP-022: a request with no session is 401', async () => {
    const res = await h.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ commands: [{}] }) });
    expect(res.status).toBe(401);
  });

  it('GP-022: a technician is FORBIDDEN on every return command and each denial is audited; owner, operations and the assigned warehouse user are allowed', async () => {
    const w = await h.returnWorld({ accessories: ['charger'] });
    for (const [type, body] of calls) {
      const before = await h.count('platform.audit_log', `action = 'command.denied' AND command_type = $1`, [type]);
      expect(codeOf(await h.send(type, body(w), { token: roleTokens.technician })), type).toBe('FORBIDDEN');
      expect(await h.count('platform.audit_log', `action = 'command.denied' AND command_type = $1`, [type]), type).toBe(before + 1);
    }
    expect(await returnScans(w)).toBe(0);
    expect(codeOf(await scanIn(w, 0, {}, 'wh-a'))).toBe('synced');
    const byOps = await h.returnWorld();
    expect(codeOf(await scanIn(byOps, 0, {}, 'ops-a'))).toBe('synced');
    const byOwner = await h.returnWorld();
    expect(codeOf(await scanIn(byOwner, 0, {}, 'owner-a'))).toBe('synced');
  });

  it('GP-OQ-17: a warehouse user who is not the assignee is FORBIDDEN with an audit row on both return commands and writes nothing', async () => {
    const w = await h.returnWorld({ assignee: userWarehouse2, accessories: ['charger'] });
    const before = await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'return.scanIn' AND actor_id = $1`, [userWarehouse]);
    expect(codeOf(await scanIn(w, 0, {}, 'wh-a'))).toBe('FORBIDDEN');
    expect(await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'return.scanIn' AND actor_id = $1`, [userWarehouse])).toBe(before + 1);
    expect(codeOf(await h.send('return.recordAccessories', calls[1]?.[1](w), { token: 'wh-a' }))).toBe('FORBIDDEN');
    expect(await returnScans(w)).toBe(0);
    expect(codeOf(await scanIn(w, 0, {}, 'wh2-a'))).toBe('synced');
  });

  it('GP-022: an action of another organization answers NOT_FOUND for both return commands and writes nothing', async () => {
    const w = await h.returnWorld({ org: orgB });
    for (const [type, body] of calls) expect(codeOf(await h.send(type, body(w), { token: 'owner-a' })), type).toBe('NOT_FOUND');
    expect(await returnScans(w)).toBe(0);
    expect(await unitState(w, 0)).toBe('out');
  });

  it('GP-043: a replay of one command id returns the stored result without a second row, and a changed payload under the same id is IDEMPOTENCY_KEY_REUSED', async () => {
    const w = await h.returnWorld({ accessories: ['charger'] });
    const id = randomUUID();
    const first = synced(await scanIn(w, 0, {}, 'wh-a', id));
    expect(synced(await scanIn(w, 0, {}, 'wh-a', id))).toEqual(first);
    expect(codeOf(await scanIn(w, 0, { method: 'manual', manual_reason: 'label unreadable' }, 'wh-a', id))).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await returnScans(w)).toBe(1);
    expect(await movementsBack(w)).toBe(1);

    const acc = randomUUID();
    const body = { action_id: w.action, rental_line_id: w.lines[0], items: [{ name: 'charger', answer: 'missing' }] };
    const recorded = synced(await h.send('return.recordAccessories', body, { token: 'wh-a', commandId: acc }));
    expect(synced(await h.send('return.recordAccessories', body, { token: 'wh-a', commandId: acc }))).toEqual(recorded);
    expect(await h.count('rental.discrepancy', 'rental_line_id = $1', [w.lines[0]])).toBe(1);
  });

  it('GP-043: a replay by a different actor is IDEMPOTENCY_KEY_REUSED', async () => {
    const w = await h.returnWorld();
    const id = randomUUID();
    synced(await scanIn(w, 0, {}, 'wh-a', id));
    expect(codeOf(await scanIn(w, 0, {}, 'ops-a', id))).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('GP-043: three parallel copies of one scan command commit once', async () => {
    const w = await h.returnWorld();
    const id = randomUUID();
    const results = await Promise.all([1, 2, 3].map(() => scanIn(w, 0, {}, 'wh-a', id)));
    expect(results.map(codeOf)).toEqual(['synced', 'synced', 'synced']);
    expect(await returnScans(w)).toBe(1);
    expect(await movementsBack(w)).toBe(1);
  });

  it('STD-TEST-26: the command route is rate limited per actor (429 with Retry-After)', async () => {
    const hits = new Map<string, number>();
    const limiter: RateLimiter = {
      hit: (key, limit) => {
        const count = (hits.get(key) ?? 0) + 1;
        hits.set(key, count);
        return Promise.resolve({ allowed: count <= limit, retryAfterSeconds: 7 });
      },
    };
    const limited = await createHandoverHarness({ rateLimiter: limiter, rateLimits: { actorPerMinute: 2 } });
    try {
      const post = () => limited.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer wh-a' }, body: JSON.stringify({ commands: [] }) });
      await post();
      await post();
      const third = await post();
      expect(third.status).toBe(429);
      expect(third.headers.get('retry-after')).toBe('7');
      const read = await limited.get('/v1/rentals/due', 'wh-a');
      expect(read.status).toBe(429);
    } finally {
      await limited.close();
    }
  });
});

describe('STD-TEST-12 / GP-019 / GP-081: return and inspection records are insert-only', () => {
  it('GP-019: app_user cannot update or delete a return scan, an inspection, a check, a finding, a discrepancy or a movement', async () => {
    const w = await h.returnWorld({ accessories: ['charger'] });
    synced(await scanIn(w, 0));
    synced(await h.send('return.recordAccessories', { action_id: w.action, rental_line_id: w.lines[0], items: [{ name: 'charger', answer: 'missing' }] }, { token: 'wh-a' }));
    const inspect = await inspectionFor(w);
    synced(await inspectRecord(inspect, { outcome: 'needs_repair', checks: allChecks({ display: 'fail' }), findings: [{ check_key: 'display', type: 'screen_damage' }] }));
    const tables: [string, string][] = [
      ['catalog.movement', 'method'],
      ['rental.return_scan', 'serial_entered'],
      ['rental.inspection', 'grade'],
      ['rental.inspection_check', 'result'],
      ['rental.inspection_finding', 'finding_type'],
      ['rental.discrepancy', 'kind'],
    ];
    for (const [table, column] of tables) {
      await expect(h.db.withOrg(orgA, (q) => q.query(`UPDATE ${table} SET ${column} = ${column}`)), `${table} update`).rejects.toThrow(/permission denied/);
      await expect(h.db.withOrg(orgA, (q) => q.query(`DELETE FROM ${table}`)), `${table} delete`).rejects.toThrow(/permission denied/);
    }
  });

  it('GP-019: the return tables of org A show no row to org B', async () => {
    const w = await h.returnWorld();
    synced(await scanIn(w, 0));
    for (const table of ['rental.return_scan', 'rental.inspection', 'rental.inspection_check', 'rental.inspection_finding', 'rental.discrepancy']) {
      const rows = await h.db.withOrg(orgB, (q) => q.query(`SELECT 1 FROM ${table}`));
      expect(rows.rows, table).toHaveLength(0);
    }
  });
});

interface InspectWorld {
  w: HandoverWorld;
  action: string;
}

// A returned unit (now in inspection) with an INSPECT assigned to the technician and started.
async function inspectionFor(w: HandoverWorld, assignee = userTech, token = 'tech-a'): Promise<InspectWorld> {
  if ((await unitState(w, 0)) === 'out') synced(await scanIn(w, 0));
  const proposed = synced(await h.send('action.propose', { type: 'INSPECT', asset_id: w.assets[0], reason_code: 'post_return', assignee_id: assignee, due_at: hoursAhead(30) }, { token: 'owner-a' }));
  const action = str(proposed['action_id']);
  synced(await h.send('action.start', { action_id: action, expected_version: Number(proposed['row_version']) }, { token }));
  return { w, action };
}

const checkKeys = ['powers_on', 'display', 'keyboard_trackpad', 'ports', 'battery', 'body'] as const;

function allChecks(failed: Partial<Record<(typeof checkKeys)[number], 'fail'>> = {}): { key: string; result: string }[] {
  return checkKeys.map((key) => ({ key, result: failed[key] ?? 'pass' }));
}

function inspectRecord(inspect: InspectWorld, extra: Record<string, unknown> = {}, token = 'tech-a', commandId?: string) {
  return h.send('inspection.record', { action_id: inspect.action, checks: allChecks(), grade: 'B', findings: [], outcome: 'ready', ...extra }, { token, ...(commandId ? { commandId } : {}) });
}

async function inspectionActionRow(inspect: InspectWorld): Promise<Record<string, unknown>> {
  const [row] = await h.sql('SELECT state, outcome_code FROM actions.smart_action WHERE id = $1', [inspect.action]);
  return row ?? {};
}

describe('GP-026 / GP-028 / CAT-018 / B21: inspection.record', () => {
  it('GP-026, GP-027, B21: outcome ready stores the inspection and the new grade, completes the INSPECT as inspection_passed, and leaves the unit in inspection', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    const result = synced(await inspectRecord(inspect, { grade: 'C' }));
    expect(result).toMatchObject({ outcome: 'ready', grade: 'C', asset_state: 'inspection', action_state: 'completed', findings_recorded: 0, already_recorded: false });
    expect(await unitState(inspect.w, 0)).toBe('inspection');
    const [unit] = await h.sql('SELECT condition_grade, grade_source FROM catalog.asset_unit WHERE id = $1', [inspect.w.assets[0]]);
    expect(unit).toMatchObject({ condition_grade: 'C', grade_source: 'inspection' });
    expect(await inspectionActionRow(inspect)).toMatchObject({ state: 'completed', outcome_code: 'inspection_passed' });
    expect(await h.count('rental.inspection_check', 'inspection_id = $1', [result['inspection_id']])).toBe(6);
    expect(await h.count('catalog.asset_event', `subject_id = $1 AND kind = 'inspection_recorded'`, [inspect.w.assets[0]])).toBe(1);
    expect(await h.count('actions.action_event', `action_id = $1 AND kind = 'completed'`, [inspect.action])).toBe(1);
    expect(await h.count('catalog.asset_event', `subject_id = $1 AND kind = 'marked_ready'`, [inspect.w.assets[0]])).toBe(0);
  });

  it('GP-026, GP-028: outcome needs_repair stores typed findings, keeps the unit in inspection, and completes the INSPECT as inspection_failed', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    const result = synced(
      await inspectRecord(inspect, {
        outcome: 'needs_repair',
        grade: 'D',
        checks: allChecks({ display: 'fail', battery: 'fail' }),
        findings: [
          { check_key: 'display', type: 'screen_damage' },
          { check_key: 'battery', type: 'battery_fault' },
        ],
      }),
    );
    expect(result).toMatchObject({ outcome: 'needs_repair', asset_state: 'inspection', findings_recorded: 2 });
    expect(await unitState(inspect.w, 0)).toBe('inspection');
    expect(await inspectionActionRow(inspect)).toMatchObject({ state: 'completed', outcome_code: 'inspection_failed' });
    const findings = await h.sql('SELECT check_key, finding_type FROM rental.inspection_finding WHERE inspection_id = $1 ORDER BY check_key', [result['inspection_id']]);
    expect(findings).toEqual([
      { check_key: 'battery', finding_type: 'battery_fault' },
      { check_key: 'display', finding_type: 'screen_damage' },
    ]);
  });

  it('GP-026: a finding belongs to a failed check, comes from the closed list, and ready needs every check passed and no finding', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    const bad = async (extra: Record<string, unknown>) => codeOf(await inspectRecord(inspect, extra));
    expect(await bad({ outcome: 'needs_repair', findings: [{ check_key: 'display', type: 'screen_damage' }] })).toBe('VALIDATION_FAILED');
    expect(await bad({ outcome: 'needs_repair', checks: allChecks({ display: 'fail' }), findings: [{ check_key: 'display', type: 'scratch somewhere' }] })).toBe('VALIDATION_FAILED');
    expect(await bad({ outcome: 'ready', checks: allChecks({ display: 'fail' }) })).toBe('VALIDATION_FAILED');
    expect(await bad({ checks: allChecks().slice(1) })).toBe('VALIDATION_FAILED');
    expect(await bad({ checks: [...allChecks().slice(1), { key: 'ports', result: 'pass' }] })).toBe('VALIDATION_FAILED');
    expect(await bad({ checks: allChecks().map((check) => (check.key === 'body' ? { key: 'smell', result: 'pass' } : check)) })).toBe('VALIDATION_FAILED');
    expect(await bad({ grade: 'E' })).toBe('VALIDATION_FAILED');
    expect(await bad({ outcome: 'sell' })).toBe('VALIDATION_FAILED');
    expect(await bad({ notes: 'cracked' })).toBe('VALIDATION_FAILED');
    expect(await h.count('rental.inspection', 'action_id = $1', [inspect.action])).toBe(0);
    expect(await unitState(inspect.w, 0)).toBe('inspection');
  });

  it('GP-026: an INSPECT that is not executing, and a RETURN action, take no inspection', async () => {
    const w = await h.returnWorld();
    synced(await scanIn(w, 0));
    const proposed = synced(await h.send('action.propose', { type: 'INSPECT', asset_id: w.assets[0], reason_code: 'post_return', assignee_id: userTech, due_at: hoursAhead(30) }, { token: 'owner-a' }));
    const notStarted = { w, action: str(proposed['action_id']) };
    expect(codeOf(await inspectRecord(notStarted))).toBe('INVALID_TRANSITION');
    expect(codeOf(await h.send('inspection.record', { action_id: w.action, checks: allChecks(), grade: 'B', findings: [], outcome: 'ready' }, { token: 'owner-a' }))).toBe('VALIDATION_FAILED');
    expect(await unitState(w, 0)).toBe('inspection');
  });

  it('GP-027, CAT-018: a unit that is not in inspection takes no inspection, whatever the outcome; nothing is written and the unit does not move', async () => {
    for (const state of ['repair', 'available', 'lost']) {
      const inspect = await inspectionFor(await h.returnWorld());
      await h.sql(`UPDATE catalog.asset_unit SET state = $2, state_before_lost = CASE WHEN $2 = 'lost' THEN 'inspection' END WHERE id = $1`, [inspect.w.assets[0], state]);
      expect(codeOf(await inspectRecord(inspect, { outcome: 'ready' })), state).toBe('INVALID_TRANSITION');
      expect(codeOf(await inspectRecord(inspect, { outcome: 'needs_repair', checks: allChecks({ ports: 'fail' }), findings: [{ check_key: 'ports', type: 'port_damage' }] })), state).toBe('INVALID_TRANSITION');
      expect(await h.count('rental.inspection', 'action_id = $1', [inspect.action])).toBe(0);
      expect(await inspectionActionRow(inspect)).toMatchObject({ state: 'executing' });
      expect(await unitState(inspect.w, 0)).toBe(state);
    }
  });

  it('CMD-022: an inspection that arrives after the unit was retired, or after the action was cancelled, is INVALID_TRANSITION and writes nothing', async () => {
    const retired = await inspectionFor(await h.returnWorld());
    await h.sql(`UPDATE catalog.asset_unit SET state = 'retired', retire_reason = 'sold' WHERE id = $1`, [retired.w.assets[0]]);
    expect(codeOf(await inspectRecord(retired))).toBe('INVALID_TRANSITION');
    expect(await h.count('rental.inspection', 'action_id = $1', [retired.action])).toBe(0);
    expect(await unitState(retired.w, 0)).toBe('retired');

    const cancelled = await inspectionFor(await h.returnWorld());
    await h.sql(`UPDATE actions.smart_action SET state = 'cancelled', cancel_reason = 'withdrawn' WHERE id = $1`, [cancelled.action]);
    expect(codeOf(await inspectRecord(cancelled))).toBe('INVALID_TRANSITION');
    expect(await unitState(cancelled.w, 0)).toBe('inspection');
    expect(await h.count('catalog.asset_event', `subject_id = $1 AND kind = 'inspection_recorded'`, [cancelled.w.assets[0]])).toBe(0);
  });

  it('GP-043: the same inspection again by the same actor answers with the original; other facts are INVALID_TRANSITION; nothing is recorded twice', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    const first = synced(await inspectRecord(inspect));
    expect(synced(await inspectRecord(inspect))).toMatchObject({ inspection_id: first['inspection_id'], already_recorded: true });
    expect(codeOf(await inspectRecord(inspect, { grade: 'D' }))).toBe('INVALID_TRANSITION');
    expect(await h.count('rental.inspection', 'action_id = $1', [inspect.action])).toBe(1);
    expect(await h.count('catalog.asset_event', `subject_id = $1 AND kind = 'inspection_recorded'`, [inspect.w.assets[0]])).toBe(1);
  });

  it('GP-043: parallel inspections of one action record once', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    const results = await Promise.all([1, 2, 3].map(() => inspectRecord(inspect)));
    expect(results.map(codeOf)).toEqual(['synced', 'synced', 'synced']);
    expect(await h.count('rental.inspection', 'action_id = $1', [inspect.action])).toBe(1);
  });

  it('GP-OQ-17: the technician acts only on an INSPECT assigned to them; another technician, a warehouse user and a stranger org are refused, and denials are audited', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    const before = await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'inspection.record'`);
    expect(codeOf(await inspectRecord(inspect, {}, 'wh-a'))).toBe('FORBIDDEN');
    expect(await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'inspection.record'`)).toBe(before + 1);

    const other = await inspectionFor(await h.returnWorld(), userA, 'owner-a');
    expect(codeOf(await inspectRecord(other, {}, 'tech-a'))).toBe('FORBIDDEN');
    expect(await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'inspection.record' AND reason = 'scope_denied'`)).toBeGreaterThanOrEqual(1);
    expect(await h.count('rental.inspection', 'action_id = ANY($1::uuid[])', [[inspect.action, other.action]])).toBe(0);

    expect(codeOf(await inspectRecord(inspect, {}, 'owner-b'))).toBe('NOT_FOUND');
    expect(codeOf(await inspectRecord(inspect, {}, 'ops-a'))).toBe('synced');
  });

  it('GP-043: a replay of one inspection command id returns the stored result, and a changed payload under the same id is IDEMPOTENCY_KEY_REUSED', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    const id = randomUUID();
    const first = synced(await inspectRecord(inspect, {}, 'tech-a', id));
    expect(synced(await inspectRecord(inspect, {}, 'tech-a', id))).toEqual(first);
    expect(codeOf(await inspectRecord(inspect, { grade: 'D' }, 'tech-a', id))).toBe('IDEMPOTENCY_KEY_REUSED');
  });
});

interface Blocker {
  code: string;
  count: number;
}

function blockersOf(outcome: Awaited<ReturnType<typeof h.send>>): Blocker[] {
  if (outcome.status !== 'rejected') return [];
  return (outcome.problem.extensions?.['blockers'] ?? []) as Blocker[];
}

const markReady = (assetId: string, token = 'owner-a', commandId?: string) => h.send('inspection.markReady', { asset_id: assetId }, { token, ...(commandId ? { commandId } : {}) });

describe('GP-027 / GP-054 / GP-059 / CAT-018: inspection.markReady', () => {
  it('GP-027, CAT-018: after a passed inspection the unit moves inspection to available, with one marked_ready event', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    synced(await inspectRecord(inspect));
    expect(await unitState(inspect.w, 0)).toBe('inspection');
    const done = synced(await markReady(inspect.w.assets[0] ?? '', 'tech-a'));
    expect(done).toMatchObject({ asset_id: inspect.w.assets[0], asset_state: 'available' });
    expect(await unitState(inspect.w, 0)).toBe('available');
    expect(await h.count('catalog.asset_event', `subject_id = $1 AND kind = 'marked_ready'`, [inspect.w.assets[0]])).toBe(1);
  });

  it('GP-027, GPT-026: an open accessory_missing discrepancy on the returned line lists the blocker; the unit stays in inspection and nothing is written', async () => {
    const w = await h.returnWorld({ accessories: ['charger'] });
    synced(await scanIn(w, 0));
    synced(await h.send('return.recordAccessories', { action_id: w.action, rental_line_id: w.lines[0], items: [{ name: 'charger', answer: 'missing' }] }, { token: 'wh-a' }));
    const inspect = await inspectionFor(w);
    synced(await inspectRecord(inspect));
    const refused = await markReady(w.assets[0] ?? '');
    expect(codeOf(refused)).toBe('INVALID_TRANSITION');
    expect(blockersOf(refused)).toEqual([{ code: 'open_discrepancy', count: 1 }]);
    expect(await unitState(w, 0)).toBe('inspection');
    expect(await h.count('catalog.asset_event', `subject_id = $1 AND kind = 'marked_ready'`, [w.assets[0]])).toBe(0);
  });

  it('GP-027: a resolution row clears the discrepancy blocker', async () => {
    const w = await h.returnWorld({ accessories: ['charger'] });
    synced(await scanIn(w, 0));
    synced(await h.send('return.recordAccessories', { action_id: w.action, rental_line_id: w.lines[0], items: [{ name: 'charger', answer: 'missing' }] }, { token: 'wh-a' }));
    const inspect = await inspectionFor(w);
    synced(await inspectRecord(inspect));
    await h.sql(
      `INSERT INTO rental.discrepancy_resolution (org_id, discrepancy_id, resolution, resolved_by, command_id) SELECT org_id, id, 'written_off', $2, gen_random_uuid() FROM rental.discrepancy WHERE rental_line_id = $1`,
      [w.lines[0], userA],
    );
    synced(await markReady(w.assets[0] ?? ''));
    expect(await unitState(w, 0)).toBe('available');
  });

  it('GP-027, GP-028, GP-054: a needs_repair inspection lists not_passed and the undecided findings; the unit stays in inspection', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    synced(await inspectRecord(inspect, { outcome: 'needs_repair', grade: 'D', checks: allChecks({ display: 'fail', ports: 'fail' }), findings: [{ check_key: 'display', type: 'screen_damage' }, { check_key: 'ports', type: 'port_damage' }] }));
    const refused = await markReady(inspect.w.assets[0] ?? '', 'ops-a');
    expect(codeOf(refused)).toBe('INVALID_TRANSITION');
    expect(blockersOf(refused)).toEqual([
      { code: 'not_passed', count: 1 },
      { code: 'undecided_finding', count: 2 },
    ]);
    expect(await unitState(inspect.w, 0)).toBe('inspection');
  });

  it('GP-054: a unit with no inspection yet lists not_passed', async () => {
    const w = await h.returnWorld();
    synced(await scanIn(w, 0));
    const refused = await markReady(w.assets[0] ?? '');
    expect(blockersOf(refused)).toEqual([{ code: 'not_passed', count: 1 }]);
  });

  it('GP-054: an inspection recorded before the unit last came back does not count', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    synced(await inspectRecord(inspect));
    await h.sql(`UPDATE rental.return_scan SET committed_at = clock_timestamp() + interval '1 hour', returned_at = clock_timestamp() WHERE asset_id = $1`, [inspect.w.assets[0]]);
    expect(blockersOf(await markReady(inspect.w.assets[0] ?? ''))).toEqual([{ code: 'not_passed', count: 1 }]);
  });

  it('GP-059, GPT-065: an open REPAIR lists open_service_action; once it is completed the unit becomes available', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    synced(await inspectRecord(inspect));
    const [repair] = await h.sql(`INSERT INTO actions.smart_action (org_id, type, state, origin, asset_id, proposed_by) VALUES ($1, 'REPAIR', 'proposed', 'operator', $2, $3) RETURNING id`, [orgA, inspect.w.assets[0], userA]);
    const refused = await markReady(inspect.w.assets[0] ?? '');
    expect(codeOf(refused)).toBe('INVALID_TRANSITION');
    expect(blockersOf(refused)).toEqual([{ code: 'open_service_action', count: 1 }]);
    await h.sql(`UPDATE actions.smart_action SET state = 'cancelled', cancel_reason = 'withdrawn' WHERE id = $1`, [repair?.['id']]);
    synced(await markReady(inspect.w.assets[0] ?? ''));
    expect(await unitState(inspect.w, 0)).toBe('available');
  });

  it('GP-027, CAT-018: a unit that is not in inspection is refused (available again, out, lost) and does not move', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    synced(await inspectRecord(inspect));
    synced(await markReady(inspect.w.assets[0] ?? ''));
    expect(codeOf(await markReady(inspect.w.assets[0] ?? ''))).toBe('INVALID_TRANSITION');
    const out = await h.returnWorld();
    expect(codeOf(await markReady(out.assets[0] ?? ''))).toBe('INVALID_TRANSITION');
    expect(await unitState(out, 0)).toBe('out');
    await h.sql(`UPDATE catalog.asset_unit SET state = 'lost', state_before_lost = 'out' WHERE id = $1`, [out.assets[0]]);
    expect(codeOf(await markReady(out.assets[0] ?? ''))).toBe('INVALID_TRANSITION');
    expect(await unitState(out, 0)).toBe('lost');
  });

  it('STD-TEST-26: a request with an unknown asset or a stranger org is NOT_FOUND, a bad payload is VALIDATION_FAILED', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    synced(await inspectRecord(inspect));
    expect(codeOf(await markReady(randomUUID()))).toBe('NOT_FOUND');
    expect(codeOf(await markReady(inspect.w.assets[0] ?? '', 'owner-b'))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('inspection.markReady', { asset_id: 'x' }, { token: 'owner-a' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('inspection.markReady', { asset_id: inspect.w.assets[0], note: 'ok' }, { token: 'owner-a' }))).toBe('VALIDATION_FAILED');
    expect(await unitState(inspect.w, 0)).toBe('inspection');
  });

  it('STD-TEST-26, GP-OQ-17: a warehouse user is FORBIDDEN (audited), another technician is refused by scope, owner, operations and the assigned technician succeed', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    synced(await inspectRecord(inspect));
    const asset = inspect.w.assets[0] ?? '';
    const before = await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'inspection.markReady'`);
    expect(codeOf(await markReady(asset, 'wh-a'))).toBe('FORBIDDEN');
    expect(await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'inspection.markReady'`)).toBe(before + 1);

    const other = await inspectionFor(await h.returnWorld(), userA, 'owner-a');
    synced(await inspectRecord(other, {}, 'owner-a'));
    expect(codeOf(await markReady(other.w.assets[0] ?? '', 'tech-a'))).toBe('FORBIDDEN');
    expect(await unitState(other.w, 0)).toBe('inspection');
    expect(codeOf(await markReady(other.w.assets[0] ?? '', 'ops-a'))).toBe('synced');
    expect(codeOf(await markReady(asset, 'tech-a'))).toBe('synced');
  });

  it('GP-043: a replay of one markReady command id returns the stored result; three parallel copies commit once', async () => {
    const inspect = await inspectionFor(await h.returnWorld());
    synced(await inspectRecord(inspect));
    const asset = inspect.w.assets[0] ?? '';
    const id = randomUUID();
    const results = await Promise.all([1, 2, 3].map(() => markReady(asset, 'owner-a', id)));
    expect(results.map(codeOf)).toEqual(['synced', 'synced', 'synced']);
    expect(await h.count('catalog.asset_event', `subject_id = $1 AND kind = 'marked_ready'`, [asset])).toBe(1);
  });
});

describe('GP-020 / GP-051 / GP-OQ-04: the due list is computed at read time', () => {
  async function dueWorld(endOn: string, opts: ReturnWorldOptions = {}): Promise<HandoverWorld> {
    return h.returnWorld({ ...opts, startOn: addDays(endOn, -4), endOn });
  }

  const rowsOf = (list: Record<string, unknown>, group: 'overdue' | 'soon'): Record<string, unknown>[] => ((list['groups'] as Record<string, unknown>)[group] as Record<string, unknown>[]);

  it('GP-020: a line past its end date is overdue with whole late periods, a line due today or within 7 days is soon, and a later line is not listed', async () => {
    const late = await dueWorld(addDays(today(), -9), { basis: 'weekly' });
    const dueToday = await dueWorld(today());
    const inSeven = await dueWorld(addDays(today(), 7));
    const inEight = await dueWorld(addDays(today(), 8));
    const reply = await h.get('/v1/rentals/due', 'owner-a');
    expect(reply.status).toBe(200);
    expect(reply.json).toMatchObject({ as_of: today(), window_days: 7 });
    const overdue = rowsOf(reply.json, 'overdue');
    const soon = rowsOf(reply.json, 'soon');
    const find = (rows: Record<string, unknown>[], w: HandoverWorld) => rows.find((row) => row['rental_line_id'] === w.lines[0]);
    expect(find(overdue, late)).toMatchObject({ days_late: 9, late_periods: 2, rate_basis: 'weekly', business_id: late.businessIds[0] });
    expect(find(soon, dueToday)).toMatchObject({ days_late: 0, late_periods: 0 });
    expect(find(soon, inSeven)).toBeDefined();
    for (const w of [late, dueToday, inSeven, inEight]) {
      expect(find(overdue, w) !== undefined && find(soon, w) !== undefined).toBe(false);
    }
    expect(find([...overdue, ...soon], inEight)).toBeUndefined();
    expect(reply.json['overdue_count']).toBe(overdue.length);
    expect(reply.json['soon_count']).toBe(soon.length);
  });

  it('GP-051: a returned line leaves the list, the others stay, and nothing is stored', async () => {
    const w = await dueWorld(addDays(today(), -2), { lines: 2 });
    const ids = new Set(w.lines);
    const mine = (reply: { json: Record<string, unknown> }) => rowsOf(reply.json, 'overdue').filter((row) => ids.has(str(row['rental_line_id'])));
    expect(mine(await h.get('/v1/rentals/due'))).toHaveLength(2);
    synced(await scanIn(w, 0));
    const after = mine(await h.get('/v1/rentals/due'));
    expect(after.map((row) => row['rental_line_id'])).toEqual([w.lines[1]]);
    const tables = await h.sql(`SELECT table_name FROM information_schema.tables WHERE table_schema IN ('rental', 'actions') AND table_name ILIKE '%due%'`);
    expect(tables).toEqual([]);
  });

  it('GP-051: moving the end date moves the row between groups; a line that is not yet out is not listed', async () => {
    const w = await dueWorld(addDays(today(), -1));
    const find = (reply: { json: Record<string, unknown> }, group: 'overdue' | 'soon') => rowsOf(reply.json, group).find((row) => row['rental_line_id'] === w.lines[0]);
    expect(find(await h.get('/v1/rentals/due'), 'overdue')).toBeDefined();
    await h.sql(`UPDATE rental.rental_line SET end_on = $2 WHERE id = $1`, [w.lines[0], addDays(today(), 3)]);
    const moved = await h.get('/v1/rentals/due');
    expect(find(moved, 'overdue')).toBeUndefined();
    expect(find(moved, 'soon')).toBeDefined();
    await h.sql(`UPDATE rental.rental_line SET status = 'reserved' WHERE id = $1`, [w.lines[0]]);
    const gone = await h.get('/v1/rentals/due');
    expect(find(gone, 'soon')).toBeUndefined();
  });

  it('GP-S05: money columns appear for owner and operations and never for warehouse, who also sees no customer name', async () => {
    const w = await dueWorld(addDays(today(), -3));
    await h.sql(`UPDATE rental.rental_line SET rate_paise = 120000, late_fee_bp = 10000, expected_deposit_paise = 500000 WHERE rental_id = $1`, [w.rental]);
    const pick = async (token: string) => rowsOf((await h.get('/v1/rentals/due', token)).json, 'overdue').find((row) => row['rental_line_id'] === w.lines[0]) ?? {};
    for (const token of ['owner-a', 'ops-a']) {
      expect(await pick(token), token).toMatchObject({ rate_paise: '120000', late_fee_estimate_paise: '360000', expected_deposit_paise: '500000', late_periods: 3 });
      expect(Object.keys(await pick(token)), token).toContain('customer_name');
    }
    const warehouse = await pick('wh-a');
    expect(warehouse['business_id']).toBe(w.businessIds[0]);
    for (const key of ['rate_paise', 'late_fee_estimate_paise', 'expected_deposit_paise', 'customer_name']) expect(Object.keys(warehouse), key).not.toContain(key);
    expect(JSON.stringify((await h.get('/v1/rentals/due', 'wh-a')).json)).not.toMatch(/paise/);
  });

  it('GP-051: no session is 401, a technician is 403, and another organization sees only its own lines', async () => {
    const mine = await dueWorld(addDays(today(), -1));
    const theirs = await h.returnWorld({ org: orgB, startOn: addDays(today(), -5), endOn: addDays(today(), -1) });
    expect((await h.get('/v1/rentals/due', '')).status).toBe(401);
    expect((await h.get('/v1/rentals/due', 'tech-a')).status).toBe(403);
    const asA = (await h.get('/v1/rentals/due', 'owner-a')).json;
    const asB = (await h.get('/v1/rentals/due', 'owner-b')).json;
    const ids = (list: Record<string, unknown>) => [...rowsOf(list, 'overdue'), ...rowsOf(list, 'soon')].map((row) => row['rental_line_id']);
    expect(ids(asA)).toContain(mine.lines[0]);
    expect(ids(asA)).not.toContain(theirs.lines[0]);
    expect(ids(asB)).toContain(theirs.lines[0]);
    expect(ids(asB)).not.toContain(mine.lines[0]);
  });
});
