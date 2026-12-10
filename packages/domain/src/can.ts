import { notImplemented } from './never.ts';

export type Role = 'owner' | 'operations' | 'warehouse' | 'technician';

export function can(_role: Role, _permission: string): boolean {
  return notImplemented('can');
}
