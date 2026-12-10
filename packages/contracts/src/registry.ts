export const pathKinds = ['online-only', 'offline-capable', 'link-api', 'public-api', 'inbound-webhook', 'read'] as const;

export type PathKind = (typeof pathKinds)[number];

export const commandTypes = [] as const;

export type CommandType = (typeof commandTypes)[number];

export type CommandRegistry<T extends string> = Readonly<Record<T, PathKind>>;

export function classifyCommands<const T extends string>(_types: readonly T[], kinds: CommandRegistry<NoInfer<T>>): CommandRegistry<T> {
  return kinds;
}

export const commandRegistry = classifyCommands(commandTypes, {});
