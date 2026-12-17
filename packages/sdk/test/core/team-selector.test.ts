import { describe, expect, it } from 'vitest';
import { memberListQuery } from '../../src/core/queries/team.sql.ts';
import { isLastOwner, selectPendingInvites, selectTeam, selectTeamAccess } from '../../src/core/selectors/team.selector.ts';

describe('team selectors', () => {
  it('WSP-036: owner manages, operations reads, warehouse and technician see nothing', () => {
    expect(selectTeamAccess('owner')).toBe('manage');
    expect(selectTeamAccess('operations')).toBe('read');
    expect(selectTeamAccess('warehouse')).toBe('none');
    expect(selectTeamAccess('technician')).toBe('none');
    expect(selectTeamAccess(undefined)).toBe('none');
  });

  it('WSP-013: the member list keeps a missing email as null (the operations stream has none)', () => {
    const [member] = selectTeam([{ id: 'm1', user_id: 'u1', display_name: 'Priya', role: 'owner', status: 'active' }]);
    expect(member).toMatchObject({ id: 'm1', email: null, displayName: 'Priya', status: 'active' });
  });

  it('WSP-013: expired invites are not listed', () => {
    const rows = [
      { id: 'i1', email: 'a@acme.in', role: 'warehouse', expires_at: '2026-12-20T00:00:00.000Z', resend_count: 0 },
      { id: 'i2', email: 'b@acme.in', role: 'warehouse', expires_at: '2026-12-01T00:00:00.000Z', resend_count: 1 },
    ];
    expect(selectPendingInvites(rows, Date.parse('2026-12-17T00:00:00.000Z')).map((i) => i.id)).toEqual(['i1']);
  });

  it('WSP-013: role and status filters run in SQL with bound parameters', () => {
    const query = memberListQuery({ role: 'warehouse', status: 'active' });
    expect(query.sql).toContain('WHERE role = ? AND status = ?');
    expect(query.params).toEqual(['warehouse', 'active']);
    expect(memberListQuery().params).toEqual([]);
  });

  it('WSP-033: the owner-demotion confirm flag comes from the permission matrix, not the role name', () => {
    const [owner, operations, technician] = selectTeam([
      { id: 'm1', user_id: 'u1', display_name: 'A', role: 'owner', status: 'active' },
      { id: 'm2', user_id: 'u2', display_name: 'B', role: 'operations', status: 'active' },
      { id: 'm3', user_id: 'u3', display_name: 'C', role: 'technician', status: 'active' },
    ]);
    expect(owner?.holdsOwnerPermission).toBe(true);
    expect(operations?.holdsOwnerPermission).toBe(false);
    expect(technician?.holdsOwnerPermission).toBe(false);
    expect(selectTeam([{ id: 'm4', user_id: 'u4', display_name: 'D', role: 'unknown', status: 'active' }])[0]?.holdsOwnerPermission).toBe(false);
  });

  it('WSP-016, WSP-033: only an active owner holder is the last owner when the count is one', () => {
    const [owner, operations] = selectTeam([
      { id: 'm1', user_id: 'u1', display_name: 'A', role: 'owner', status: 'active' },
      { id: 'm2', user_id: 'u2', display_name: 'B', role: 'operations', status: 'active' },
    ]);
    const [removed] = selectTeam([{ id: 'm5', user_id: 'u5', display_name: 'E', role: 'owner', status: 'removed' }]);
    expect(owner && isLastOwner(owner, 1)).toBe(true);
    expect(owner && isLastOwner(owner, 2)).toBe(false);
    expect(operations && isLastOwner(operations, 1)).toBe(false);
    expect(removed && isLastOwner(removed, 1)).toBe(false);
  });
});
