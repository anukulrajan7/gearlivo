import { useCan, useSyncStatus } from '@gearlivo/sdk/react';
import type { CommandHandle } from '@gearlivo/sdk/react';
import type { PermissionKey } from '@gearlivo/sdk';

export type GateReason = 'permission' | 'needs-connection' | 'reauth';

export interface CommandGate {
  readonly allowed: boolean;
  readonly reason: GateReason | undefined;
  readonly reasonKey: string | undefined;
}

const reasonKeys: Readonly<Record<GateReason, string>> = {
  permission: 'common.disabled.noPermission',
  'needs-connection': 'cmd.disabled.needsConnection',
  reauth: 'shl.reauth.title',
};

function gateOf(reason: GateReason | undefined): CommandGate {
  return { allowed: reason === undefined, reason, reasonKey: reason === undefined ? undefined : reasonKeys[reason] };
}

// Same gate without a permission: for commands a user without an organization sends (org.create, member.acceptInvite).
export function useConnectionGate(handle: CommandHandle): CommandGate {
  const status = useSyncStatus();
  let reason: GateReason | undefined;
  if (status.input.authState === 'reauth-required') reason = 'reauth';
  else if (!handle.canSubmit.ok && handle.canSubmit.reason === 'needs-connection') reason = 'needs-connection';
  return gateOf(reason);
}

// DS-028 and STD-WEB-06: an online-only write is disabled, with its reason in words, while offline, signed out of sync or without permission.
export function useCommandGate(handle: CommandHandle, permission: PermissionKey): CommandGate {
  const permitted = useCan(permission);
  const connection = useConnectionGate(handle);
  return permitted ? connection : gateOf('permission');
}
