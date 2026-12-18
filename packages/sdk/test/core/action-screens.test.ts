import { describe, expect, it } from 'vitest';
import { completionTarget, groupActions, overdueDays, selectActionSteps, selectAssignableMembers, toActionRow } from '../../src/core/selectors/action-screens.selector.ts';
import type { ActionRow } from '../../src/core/selectors/action-screens.selector.ts';
import { selectActionProgress } from '../../src/core/selectors/action.selector.ts';
import type { ActionDetail } from '../../src/core/selectors/action.selector.ts';
import type { TeamMember } from '../../src/core/selectors/team.selector.ts';

const now = Date.parse('2026-12-17T10:00:00.000Z');
const zone = 'Asia/Kolkata';

function row(id: string, type: string, dueAt: string | null, extra: Record<string, unknown> = {}): ActionRow {
  return toActionRow({ id, type, state: 'assigned', due_at: dueAt, row_version: 2, created_at: '2026-12-01T00:00:00.000Z', ...extra });
}

function detail(type: string, state: string, lines: ActionDetail['lines'], evidence: ActionDetail['evidence'] = []): ActionDetail {
  return { ...row('a1', type, null, { state }), lines, events: [], notes: [], evidence };
}

const line = (id: string, status: string) => ({ id, rentalLineId: id, removed: false, lineStatus: status, businessId: null, serial: null, modelName: null, recipientId: null, recipientName: null });

describe('action screens selectors (SA-038, SA-056, SA-072)', () => {
  it('SA-038: groups by due bucket in the org timezone and keeps the order overdue, today, later, unscheduled', () => {
    const rows = [row('late', 'DELIVER', '2026-12-30T10:00:00.000Z'), row('none', 'INSPECT', null), row('over', 'COLLECT', '2026-12-10T10:00:00.000Z'), row('today', 'RETURN', '2026-12-17T17:00:00.000Z')];
    const groups = groupActions(rows, 'due', now, zone);
    expect(groups.map((group) => [group.key, group.rows.map((entry) => entry.id)])).toEqual([['overdue', ['over']], ['today', ['today']], ['later', ['late']], ['unscheduled', ['none']]]);
  });

  it('SA-067: groups by type in the fixed type order and omits empty groups', () => {
    const rows = [row('i', 'INSPECT', null), row('d', 'DELIVER', null), row('d2', 'DELIVER', null)];
    expect(groupActions(rows, 'type', now, zone).map((group) => [group.key, group.rows.length])).toEqual([['DELIVER', 2], ['INSPECT', 1]]);
  });

  it('counts overdue days, at least one once past due', () => {
    expect(overdueDays('2026-12-17T09:00:00.000Z', now)).toBe(1);
    expect(overdueDays('2026-12-14T10:00:00.000Z', now)).toBe(3);
    expect(overdueDays('2026-12-18T10:00:00.000Z', now)).toBeUndefined();
    expect(overdueDays(null, now)).toBeUndefined();
  });

  it('SA-013: a DELIVER shows one current step and counts only stored photos against the lines', () => {
    const lines = [line('l1', 'reserved'), line('l2', 'reserved')];
    const evidence = [
      { id: 'e1', kind: 'photo', step: 'handover', status: 'stored', checklistItem: null, rentalLineId: 'l1', assetId: null, capturedAt: null },
      { id: 'e2', kind: 'photo', step: 'handover', status: 'uploading', checklistItem: null, rentalLineId: 'l2', assetId: null, capturedAt: null },
    ];
    const action = detail('DELIVER', 'executing', lines, evidence);
    const steps = selectActionSteps(action, selectActionProgress('DELIVER', lines, evidence));
    expect(steps.map((step) => [step.id, step.status])).toEqual([['scanOut', 'current'], ['accessories', 'todo'], ['acknowledge', 'todo']]);
    expect(steps[0]?.evidence).toEqual({ count: 1, required: 2 });
  });

  it('a blocked action marks its current step blocked; a completed one marks all done; an assigned one has no current step', () => {
    const lines = [line('l1', 'out')];
    const progress = selectActionProgress('COLLECT', lines, []);
    expect(selectActionSteps(detail('COLLECT', 'blocked', lines), progress).map((step) => step.status)).toEqual(['blocked', 'todo']);
    expect(selectActionSteps(detail('COLLECT', 'completed', lines), progress).map((step) => step.status)).toEqual(['done', 'done']);
    expect(selectActionSteps(detail('COLLECT', 'assigned', lines), progress).map((step) => step.status)).toEqual(['todo', 'todo']);
  });

  it('SA-072: completion routes by type, never a generic complete', () => {
    expect(completionTarget('DELIVER', 'a1', null)).toEqual({ kind: 'handover', href: '/actions/a1/handover' });
    expect(completionTarget('COLLECT', 'a1', null)?.href).toBe('/actions/a1/return');
    expect(completionTarget('RETURN', 'a1', null)?.href).toBe('/actions/a1/return');
    expect(completionTarget('INSPECT', 'a1', 'u9')).toEqual({ kind: 'inspection', href: '/assets/u9/inspection' });
    expect(completionTarget('INSPECT', 'a1', null)).toBeUndefined();
    expect(completionTarget('REPAIR', 'a1', 'u9')).toBeUndefined();
  });

  it('SA-034: assignable members are active and their role can run the type, with their open count', () => {
    const member = (userId: string, role: string, status: 'active' | 'removed'): TeamMember => ({ id: userId, userId, email: null, displayName: userId, role, status, joinedAt: null, holdsOwnerPermission: false });
    const members = [member('own', 'owner', 'active'), member('wh', 'warehouse', 'active'), member('tech', 'technician', 'active'), member('gone', 'operations', 'removed')];
    const open = [row('x', 'DELIVER', null, { assignee_id: 'wh' }), row('y', 'DELIVER', null, { assignee_id: 'wh' })];
    expect(selectAssignableMembers(members, 'DELIVER', open).map((entry) => [entry.userId, entry.openCount])).toEqual([['own', 0], ['wh', 2]]);
    expect(selectAssignableMembers(members, 'INSPECT', open).map((entry) => entry.userId)).toEqual(['own', 'tech']);
    expect(selectAssignableMembers(members, 'NOPE', open)).toEqual([]);
  });
});
