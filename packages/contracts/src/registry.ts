export const pathKinds = ['online-only', 'offline-capable', 'link-api', 'public-api', 'inbound-webhook', 'read'] as const;

export type PathKind = (typeof pathKinds)[number];

export const commandTypes = [
  'org.create',
  'member.invite',
  'member.resendInvite',
  'member.revokeInvite',
  'member.acceptInvite',
  'member.changeRole',
  'member.remove',
  'member.leave',
  'org.settings.update',
  'approvalPolicy.update',
  'profile.update',
  'session.revoke',
] as const;

export type CommandType = (typeof commandTypes)[number];

export type CommandRegistry<T extends string> = Readonly<Record<T, PathKind>>;

export function classifyCommands<const T extends string>(_types: readonly T[], kinds: CommandRegistry<NoInfer<T>>): CommandRegistry<T> {
  return kinds;
}

export const commandRegistry = classifyCommands(commandTypes, {
  'org.create': 'online-only',
  'member.invite': 'online-only',
  'member.resendInvite': 'online-only',
  'member.revokeInvite': 'online-only',
  'member.acceptInvite': 'online-only',
  'member.changeRole': 'online-only',
  'member.remove': 'online-only',
  'member.leave': 'online-only',
  'org.settings.update': 'online-only',
  'approvalPolicy.update': 'online-only',
  'profile.update': 'online-only',
  'session.revoke': 'online-only',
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
