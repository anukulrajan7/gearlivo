import { useCan } from '@gearlivo/sdk/react';
import type { CommandHandle } from '@gearlivo/sdk/react';
import type { PermissionKey } from '@gearlivo/sdk';
import { useConnectionGate } from '../use-command-gate.ts';
import type { CommandGate } from '../use-command-gate.ts';

// Same gate as useCommandGate, but a scoped cell ("assigned") counts as satisfied when the viewer is the assignee (SA-S02, Appendix A). The server re-checks the scope.
export function useActionGate(handle: CommandHandle, permission: PermissionKey, assigned = false): CommandGate & { readonly permitted: boolean } {
  const permitted = useCan(permission, assigned ? { satisfied: ['assigned'] } : undefined);
  const connection = useConnectionGate(handle);
  if (!permitted) return { allowed: false, reason: 'permission', reasonKey: 'common.disabled.noPermission', permitted };
  return { ...connection, permitted };
}
