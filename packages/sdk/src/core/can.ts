import { can, getPermissionCell } from '@gearlivo/domain';
import type { CanContext, PermissionKey, Role } from '@gearlivo/domain';

export type { CanContext, PermissionKey, Role } from '@gearlivo/domain';

export type CanSee = (permission: PermissionKey) => boolean;

// STD-SDK-07: the same can() the server runs. No role names here.
export function canDo(role: Role | undefined, permission: PermissionKey, context?: CanContext): boolean {
  return role !== undefined && can(role, permission, context);
}

// Navigation gate (spec section 3.1): the entry exists when the role has read scope. An "assigned" scope shows the entry
// (the content is filtered by sync); every other scoped cell hides it. The server re-checks everything (ADR-0006).
export function canSeeEntry(role: Role | undefined, permission: PermissionKey): boolean {
  if (role === undefined) return false;
  const cell = getPermissionCell(role, permission);
  if (typeof cell === 'string') return cell === 'yes';
  return cell.scope === 'assigned';
}

export function createCanSee(role: Role | undefined): CanSee {
  return (permission) => canSeeEntry(role, permission);
}
