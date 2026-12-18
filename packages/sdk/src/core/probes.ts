import type { CommandType } from '@gearlivo/contracts';

// Table names of the local replica. The adapters (T7, T8) build their schema from the same names.
export const replicaTables = ['organization', 'member', 'model', 'asset_unit', 'asset_event', 'movement', 'asset_financial', 'org_basics', 'me', 'invite', 'org_settings', 'approval_policy', 'customer', 'customer_address', 'recipient', 'contact_version', 'contact_event', 'rental', 'rental_line', 'reservation', 'smart_action', 'smart_action_line', 'action_event', 'action_note', 'evidence_item', 'secure_link'] as const;

export type ReplicaTable = (typeof replicaTables)[number];

export const commandQueueTable = 'command_queue';

// CMD-014: the rows a committed command must have produced in the replica before it counts as synced.
export interface RowProbe {
  readonly table: string;
  readonly id: string;
  readonly minRowVersion?: number;
}

export type ProbeFor = (type: string, result: Readonly<Record<string, unknown>>) => RowProbe | undefined;

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function withVersion(table: ReplicaTable, id: string | undefined, version: unknown): RowProbe | undefined {
  if (id === undefined) return undefined;
  return typeof version === 'number' ? { table, id, minRowVersion: version } : { table, id };
}

const probes: Partial<Record<CommandType, ProbeFor>> = {
  'model.create': (_t, r) => withVersion('model', text(r['model_id']), r['row_version']),
  'model.update': (_t, r) => withVersion('model', text(r['model_id']), r['row_version']),
  'asset.create': (_t, r) => withVersion('asset_unit', text(r['asset_id']), r['row_version']),
  'asset.update': (_t, r) => withVersion('asset_unit', text(r['asset_id']), r['row_version']),
  'asset.retire': (_t, r) => withVersion('asset_unit', text(r['asset_id']), r['row_version']),
  'asset.markLost': (_t, r) => withVersion('asset_unit', text(r['asset_id']), r['row_version']),
  'asset.markFound': (_t, r) => withVersion('asset_unit', text(r['asset_id']), r['row_version']),
};

// A command with no replicated result row (label.generate, session.revoke, org.create ...) is synced once the server commits.
export const resultProbeFor: ProbeFor = (type, result) => {
  const probe = (probes as Record<string, ProbeFor | undefined>)[type];
  return probe?.(type, result);
};
