import { RENTAL_STATUSES, addDays } from '@gearlivo/domain';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { selectActionProgress, toActionEvidence, toActionLine } from '../../src/core/selectors/action.selector.ts';
import { selectDepositDisplay } from '../../src/core/selectors/deposit.selector.ts';
import { selectHandoverLine } from '../../src/core/selectors/handover-line.selector.ts';
import { selectProposals } from '../../src/core/selectors/proposal.selector.ts';
import { lineDueState, rentalStatusLabelKey, selectDueList, selectRentalDetail } from '../../src/core/selectors/rental.selector.ts';
import type { QueueRow } from '../../src/core/sync-adapter.ts';

const today = '2026-12-18';
const isoDay = fc.integer({ min: -400, max: 400 }).map((n) => addDays(today, n));

describe('rental selectors (GP-020, GP-051, GP-008)', () => {
  it('GP-008: every domain rental status has its own label key and an unknown one a neutral key', () => {
    const keys = RENTAL_STATUSES.map(rentalStatusLabelKey);
    expect(new Set(keys).size).toBe(RENTAL_STATUSES.length);
    expect(rentalStatusLabelKey('mystery')).toBe('gp.rental.status.unknown');
  });

  it('GP-020: a line out is overdue before today, due today, due soon up to 7 days, later after that', () => {
    fc.assert(
      fc.property(isoDay, (endOn) => {
        const state = lineDueState({ status: 'out', endOn, returnedAt: null }, today);
        const left = (Date.parse(endOn) - Date.parse(today)) / 86_400_000;
        expect(state).toBe(left < 0 ? 'overdue' : left === 0 ? 'due-today' : left <= 7 ? 'due-soon' : 'later');
      }),
    );
  });

  it('GP-051: a returned line or a line not yet out never appears, whatever its dates', () => {
    fc.assert(
      fc.property(isoDay, fc.constantFrom('reserved', 'returned', 'released'), (endOn, status) => {
        expect(lineDueState({ status, endOn, returnedAt: null }, today)).not.toMatch(/overdue|due/);
        expect(lineDueState({ status: 'out', endOn, returnedAt: '2026-12-01T00:00:00Z' }, today)).toBe('returned');
      }),
    );
  });

  it('GP-051: the due list splits overdue from due soon, drops later lines, and is sorted by the query order', () => {
    const row = (id: string, endOn: string, status = 'out') => ({ id, status, end_on: endOn, start_on: '2026-12-01', returned_at: null, customer_name: 'Acme' });
    const list = selectDueList([row('a', '2026-12-10'), row('b', '2026-12-18'), row('c', '2026-12-25'), row('d', '2027-02-01'), row('e', '2026-12-05', 'returned')], today);
    expect(list.overdue.map((l) => l.id)).toEqual(['a']);
    expect(list.dueSoon.map((l) => [l.id, l.daysLeft])).toEqual([['b', 0], ['c', 7]]);
    expect(list.overdue[0]?.customerName).toBe('Acme');
  });

  it('CUR-029: a warehouse line carries no money and no customer, and the selector reads them as null, not 0', () => {
    const detail = selectRentalDetail([{ id: 'r', status: 'reserved', start_on: 'a', end_on: 'b', line_count: 1 }], [{ id: 'l', rental_id: 'r', status: 'reserved', recipient_name: 'Asha', rate_paise: null }]);
    expect(detail?.customerName).toBeNull();
    expect(detail?.lines[0]?.ratePaise).toBeNull();
    expect(detail?.lines[0]?.expectedDepositPaise).toBeNull();
    expect(detail?.lines[0]?.recipientName).toBe('Asha');
  });
});

describe('deposit display (GP-029..033)', () => {
  it('GP-030: state follows held and remaining, and never reports a negative figure', () => {
    fc.assert(
      fc.property(fc.integer({ min: -50, max: 10_000 }), fc.integer({ min: -50, max: 10_000 }), fc.option(fc.integer({ min: 0, max: 10_000 }), { nil: null }), (held, remaining, expected) => {
        const d = selectDepositDisplay({ heldPaise: held, remainingPaise: remaining, expectedPaise: expected });
        expect(d.heldPaise).toBeGreaterThanOrEqual(0);
        expect(d.remainingPaise).toBeGreaterThanOrEqual(0);
        expect(d.coverage === null).toBe(expected === null);
        if (d.heldPaise === 0) expect(d.state).toBe('none');
        else if (d.remainingPaise === 0) expect(d.state).toBe('fully-released');
        else expect(d.state).toBe(d.remainingPaise < d.heldPaise ? 'partly-released' : 'held');
      }),
    );
  });

  it('GP-029: coverage is short below the expected deposit and full at or above it', () => {
    expect(selectDepositDisplay({ heldPaise: 400, remainingPaise: 400, expectedPaise: 500 }).coverage).toBe('short');
    expect(selectDepositDisplay({ heldPaise: 500, remainingPaise: 500, expectedPaise: 500 }).coverage).toBe('full');
  });
});

describe('action progress (SA-013)', () => {
  const line = (lineStatus: string, removed = false) => ({ ...toActionLine({ id: 'x', rental_line_id: 'y', removed_at: removed ? 'now' : null, line_status: lineStatus }) });

  it('SA-013: a DELIVER is complete when every active line is out or back, and removed lines do not count', () => {
    expect(selectActionProgress('DELIVER', [line('out'), line('reserved')], [])).toEqual({ done: 1, total: 2, complete: false });
    expect(selectActionProgress('DELIVER', [line('out'), line('returned'), line('reserved', true)], [])).toEqual({ done: 2, total: 2, complete: true });
  });

  it('SA-013: done never exceeds total and a return needs returned lines', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.constantFrom('reserved', 'out', 'returned'), fc.boolean()), { maxLength: 8 }), fc.constantFrom('DELIVER', 'COLLECT', 'RETURN'), (specs, type) => {
        const p = selectActionProgress(type, specs.map(([s, removed]) => line(s, removed)), []);
        expect(p.done).toBeLessThanOrEqual(p.total);
        expect(p.complete).toBe(p.total > 0 && p.done === p.total);
      }),
    );
    expect(selectActionProgress('RETURN', [line('out')], []).complete).toBe(false);
  });

  it('SA-013: an INSPECT is done once an inspection item is stored, not while it is uploading', () => {
    const item = (status: string) => toActionEvidence({ id: 'e', kind: 'photo', step: 'inspection', status });
    expect(selectActionProgress('INSPECT', [], [item('uploading')]).complete).toBe(false);
    expect(selectActionProgress('INSPECT', [], [item('stored')])).toEqual({ done: 1, total: 1, complete: true });
  });
});

describe('handover line and proposals (GP-014, GP-016, GP-077, GP-079)', () => {
  const queued = (type: string, payload: unknown, status: QueueRow['status'] = 'queued'): QueueRow => ({
    commandId: type,
    orgId: undefined,
    actorId: 'a',
    deviceId: 'd',
    type,
    schemaVersion: 1,
    payload,
    payloadHash: 'h',
    clientCreatedAt: '2026-12-18T10:00:00.000Z',
    createdOffsetMs: null,
    seq: 1,
    status,
    committed: false,
    result: null,
    problem: null,
    attempts: 0,
  });

  it('GP-014: a queued scan reads as queued, never as handed over, until the synced line is dispatched', () => {
    const queue = [queued('handover.scanOut', { rental_line_id: 'l1', serial: 'S1', method: 'scan' }), queued('handover.scanOut', { rental_line_id: 'other', serial: 'S9', method: 'scan' }), queued('handover.recordAccessories', { rental_line_id: 'l1', items: [{ name: 'Charger', answer: 'packed' }] })];
    const waiting = selectHandoverLine([{ id: 'l1', status: 'reserved' }], [], queue, 'l1');
    expect(waiting?.scanState).toBe('queued');
    expect(waiting?.queuedSerial).toBe('S1');
    expect(waiting?.queuedAccessories).toEqual([{ name: 'Charger', answer: 'packed' }]);
    expect(waiting?.queuedCommandCount).toBe(2);
    expect(selectHandoverLine([{ id: 'l1', status: 'out', dispatched_at: '2026-12-18T11:00:00Z' }], [], queue, 'l1')?.scanState).toBe('handed-over');
    expect(selectHandoverLine([{ id: 'l1', status: 'reserved' }], [], [queued('handover.scanOut', { rental_line_id: 'l1', serial: 'S1' }, 'rejected')], 'l1')?.scanState).toBe('not-scanned');
    expect(selectHandoverLine([], [], queue, 'l1')).toBeUndefined();
  });

  it('GP-016: a queued acknowledgement on this device is flagged', () => {
    expect(selectHandoverLine([{ id: 'l1', status: 'reserved' }], [], [queued('handover.acknowledgeOnDevice', { rental_line_id: 'l1' })], 'l1')?.acknowledgementQueued).toBe(true);
  });

  it('GP-079: proposals list deposit adjustments and proposed actions oldest first, amount only when given', () => {
    const items = selectProposals(
      { items: [{ adjustment_id: 'd1', rental_id: 'r1', since: '2026-12-17T10:00:00Z', solo_eligible: true }, { adjustment_id: 'd2', rental_id: 'r2', since: '2026-12-19T10:00:00Z', solo_eligible: false, amount_paise: 500 }] },
      [{ id: 'a1', type: 'DELIVER', state: 'proposed', rentalId: 'r3', assetId: null, assigneeId: null, dueAt: null, blockedReason: null, lineCount: 1, rowVersion: 1, createdAt: '2026-12-18T10:00:00Z' }],
    );
    expect(items.map((i) => i.id)).toEqual(['d1', 'a1', 'd2']);
    expect(items[0]).toMatchObject({ kind: 'deposit_adjustment', soloEligible: true, amountPaise: null });
    expect(items[2]).toMatchObject({ amountPaise: 500 });
    expect(selectProposals(undefined, [])).toEqual([]);
  });
});
