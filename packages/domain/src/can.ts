import { getPermissionCell } from './permission-matrix.ts';
import type { PermissionKey, Role, ScopeRule } from './permission-matrix.ts';

export type { Role } from './permission-matrix.ts';

export interface OrgSettings {
  readonly operationsCanSetRates: boolean;
}

export interface CanContext {
  readonly orgSettings?: OrgSettings;
  readonly satisfied?: readonly ScopeRule[];
}

export function can(role: Role, permission: PermissionKey, context: CanContext = {}): boolean {
  const cell = getPermissionCell(role, permission);
  if (typeof cell === 'string') return cell === 'yes';
  if (cell.scope === 'org_rates_setting') return context.orgSettings?.operationsCanSetRates === true;
  return context.satisfied?.includes(cell.scope) === true;
}
