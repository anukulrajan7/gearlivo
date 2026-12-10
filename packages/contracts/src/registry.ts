export const pathKinds = ['online-only', 'offline-capable', 'link-api', 'public-api', 'inbound-webhook', 'read'] as const;

export type PathKind = (typeof pathKinds)[number];

export const commandTypes = [
  'model.create',
  'model.update',
  'asset.create',
  'asset.update',
  'asset.retire',
  'asset.markLost',
  'asset.markFound',
  'label.generate',
] as const;

export type CommandType = (typeof commandTypes)[number];

export type CommandRegistry<T extends string> = Readonly<Record<T, PathKind>>;

export function classifyCommands<const T extends string>(_types: readonly T[], kinds: CommandRegistry<NoInfer<T>>): CommandRegistry<T> {
  return kinds;
}

export const commandRegistry = classifyCommands(commandTypes, {
  'model.create': 'online-only',
  'model.update': 'online-only',
  'asset.create': 'online-only',
  'asset.update': 'online-only',
  'asset.retire': 'online-only',
  'asset.markLost': 'online-only',
  'asset.markFound': 'online-only',
  'label.generate': 'online-only',
});

export type PipelineKind = Extract<PathKind, 'online-only' | 'offline-capable'>;

export function isPipelineKind(kind: PathKind): kind is PipelineKind {
  return kind === 'online-only' || kind === 'offline-capable';
}

function isPathKind(value: unknown): value is PathKind {
  return pathKinds.some((k) => k === value);
}

// Runtime twin of the type-level check, for registries built from data (CMD-004, CMD-051).
export function assertRegistry(registry: Readonly<Record<string, unknown>>): void {
  for (const [type, kind] of Object.entries(registry)) {
    if (!isPathKind(kind)) throw new Error(`Command type ${type} has no valid path kind`);
  }
}
