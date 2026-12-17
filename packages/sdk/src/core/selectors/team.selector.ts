import type { Role } from '@gearlivo/domain';
import { canDo, canSeeEntry } from '../can.ts';
import { memoizeLast } from '../memoize.ts';
import { num, text, textOrNull } from '../rows.ts';
import type { Row } from '../sync-adapter.ts';

export interface TeamMember {
  readonly id: string;
  readonly userId: string;
  readonly email: string | null;
  readonly displayName: string;
  readonly role: string;
  readonly status: 'active' | 'removed';
  readonly joinedAt: string | null;
}

export interface PendingInvite {
  readonly id: string;
  readonly email: string;
  readonly role: string;
  readonly expiresAt: string;
  readonly resendCount: number;
}

export type TeamAccess = 'manage' | 'read' | 'none';

// WSP-036: the owner manages, operations reads, warehouse and technician see nothing.
// The matrix has no member.read key; operations is read by the same rule as report.read (owner and operations).
export function selectTeamAccess(role: Role | undefined): TeamAccess {
  if (canDo(role, 'member.manage')) return 'manage';
  return canSeeEntry(role, 'report.read') ? 'read' : 'none';
}

export function toTeamMember(row: Row): TeamMember {
  return {
    id: text(row, 'id') ?? '',
    userId: text(row, 'user_id') ?? '',
    email: textOrNull(row, 'email'),
    displayName: text(row, 'display_name') ?? '',
    role: text(row, 'role') ?? '',
    status: text(row, 'status') === 'removed' ? 'removed' : 'active',
    joinedAt: textOrNull(row, 'joined_at'),
  };
}

export const selectTeam: (rows: readonly Row[]) => readonly TeamMember[] = memoizeLast((rows: readonly Row[]) => rows.map(toTeamMember));

export const selectTeamMember: (rows: readonly Row[]) => TeamMember | undefined = memoizeLast((rows: readonly Row[]) => {
  const row = rows[0];
  return row ? toTeamMember(row) : undefined;
});

export const selectPendingInvites: (rows: readonly Row[], nowMs: number) => readonly PendingInvite[] = memoizeLast((rows: readonly Row[], nowMs: number) =>
  rows
    .map((row) => ({
      id: text(row, 'id') ?? '',
      email: text(row, 'email') ?? '',
      role: text(row, 'role') ?? '',
      expiresAt: text(row, 'expires_at') ?? '',
      resendCount: num(row, 'resend_count') ?? 0,
    }))
    .filter((invite) => Date.parse(invite.expiresAt) > nowMs),
);

export const selectOwnerCount: (rows: readonly Row[]) => number = memoizeLast((rows: readonly Row[]) => num(rows[0] ?? {}, 'owners') ?? 0);
