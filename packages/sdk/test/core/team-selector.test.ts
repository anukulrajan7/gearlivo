import { describe, expect, it } from 'vitest';
import { memberListQuery } from '../../src/core/queries/team.sql.ts';
import { selectPendingInvites, selectTeam, selectTeamAccess } from '../../src/core/selectors/team.selector.ts';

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
});
