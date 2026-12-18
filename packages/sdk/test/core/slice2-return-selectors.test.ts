import { DUE_SOON_DAYS, addDays, lineDueState as domainLineDueState } from '@gearlivo/domain';
import { dueWindowDays } from '@gearlivo/contracts';
import { describe, expect, it } from 'vitest';
import { selectHandoverLine } from '../../src/core/selectors/handover-line.selector.ts';
import { selectInspection, selectReturnLine } from '../../src/core/selectors/return-line.selector.ts';
import { lineDueState, selectDueList } from '../../src/core/selectors/rental.selector.ts';
import type { QueueRow } from '../../src/core/sync-adapter.ts';

const queued = (type: string, payload: unknown, status: QueueRow['status'] = 'queued'): QueueRow => ({
  commandId: `${type}-${status}`,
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

describe('due-state parity (GP-020, GP-051)', () => {
  it('GP-020: the SDK due list and the domain classification put the same rows in the same group, and the window is the contract window', () => {
    const today = '2026-12-18';
    expect(DUE_SOON_DAYS).toBe(dueWindowDays);
    expect(lineDueState).toBe(domainLineDueState);
    const rows = Array.from({ length: 41 }, (_, i) => ({ id: `l${String(i)}`, status: 'out', end_on: addDays(today, i - 20), start_on: '2026-01-01', returned_at: null }));
    const list = selectDueList(rows, today);
    const byDomain = (state: string) => rows.filter((row) => domainLineDueState({ status: 'out', endOn: row.end_on, returnedAt: null }, today) === state).map((row) => row.id);
    expect(list.overdue.map((l) => l.id)).toEqual(byDomain('overdue'));
    expect(list.dueSoon.map((l) => l.id)).toEqual([...byDomain('due-today'), ...byDomain('due-soon')]);
    expect(list.dueSoon).toHaveLength(DUE_SOON_DAYS + 1);
  });
});

describe('recipient name (CUR-013, CUR-029)', () => {
  it('CUR-013: the queries read display_name only, never the newest contact_version', async () => {
    const { rentalLinesQuery } = await import('../../src/core/queries/rentals.sql.ts');
    const { actionLinesQuery } = await import('../../src/core/queries/actions.sql.ts');
    for (const query of [rentalLinesQuery('r'), actionLinesQuery('a')]) {
      expect(query.sql).toContain('rc.display_name AS recipient_name');
      expect(query.sql).not.toContain('contact_version');
    }
  });
});

describe('rejected handover scan (CMD-014)', () => {
  it('CMD-014: a rejected scan is flagged until a new scan is queued or the line is handed over', () => {
    const rejected = queued('handover.scanOut', { rental_line_id: 'l1', serial: 'S1' }, 'rejected');
    expect(selectHandoverLine([{ id: 'l1', status: 'reserved' }], [], [rejected], 'l1')?.scanRejected).toBe(true);
    expect(selectHandoverLine([{ id: 'l1', status: 'reserved' }], [], [rejected, queued('handover.scanOut', { rental_line_id: 'l1', serial: 'S1' })], 'l1')?.scanRejected).toBe(false);
    expect(selectHandoverLine([{ id: 'l1', status: 'out', dispatched_at: '2026-12-18T11:00:00Z' }], [], [rejected], 'l1')?.scanRejected).toBe(false);
  });
});

describe('return line (GP-022, GP-023)', () => {
  it('GP-022: a queued return scan reads as queued, a synced returned line as returned, and a rejected scan is flagged', () => {
    const queue = [queued('return.scanIn', { rental_line_id: 'l1', serial: 'S1', method: 'scan' }), queued('return.scanIn', { rental_line_id: 'other', serial: 'S9' }), queued('return.recordAccessories', { rental_line_id: 'l1', items: [{ name: 'Charger', answer: 'missing' }] })];
    const waiting = selectReturnLine([{ id: 'l1', status: 'out' }], queue, 'l1');
    expect(waiting).toMatchObject({ scanState: 'queued', queuedSerial: 'S1', queuedMethod: 'scan', queuedCommandCount: 2, scanRejected: false });
    expect(waiting?.queuedAccessories).toEqual([{ name: 'Charger', answer: 'missing' }]);
    expect(selectReturnLine([{ id: 'l1', status: 'returned', returned_at: '2026-12-18T12:00:00Z' }], queue, 'l1')?.scanState).toBe('returned');
    const rejected = selectReturnLine([{ id: 'l1', status: 'out' }], [queued('return.scanIn', { rental_line_id: 'l1', serial: 'S1' }, 'rejected')], 'l1');
    expect(rejected).toMatchObject({ scanState: 'not-scanned', scanRejected: true });
    expect(selectReturnLine([], queue, 'l1')).toBeUndefined();
  });
});

describe('inspection (GP-026, GP-027)', () => {
  it('GP-026: a queued inspection.record is matched to the unit through its INSPECT action, and a handover command is ignored', () => {
    const actions = [{ id: 'old', state: 'inspection_failed' }, { id: 'act', state: 'assigned' }];
    const queue = [queued('inspection.record', { action_id: 'act' }), queued('inspection.record', { action_id: 'elsewhere' }), queued('handover.scanOut', { action_id: 'act' })];
    const view = selectInspection([{ id: 'u1', state: 'inspection' }], actions, queue, 'u1');
    expect(view).toMatchObject({ assetState: 'inspection', actionId: 'act', actionState: 'assigned', recordQueued: true, recordRejected: false, available: false });
    expect(selectInspection([{ id: 'u1', state: 'inspection' }], actions, [queued('inspection.record', { action_id: 'act' }, 'rejected')], 'u1')).toMatchObject({ recordQueued: false, recordRejected: true });
    expect(selectInspection([{ id: 'u1', state: 'available' }], actions, [], 'u1')?.available).toBe(true);
    expect(selectInspection([], actions, queue, 'u1')).toBeUndefined();
  });
});
