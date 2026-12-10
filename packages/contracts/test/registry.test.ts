import { describe, expect, expectTypeOf, it } from 'vitest';
import { classifyCommands, commandRegistry, commandTypes, pathKinds } from '../src/index.ts';
import type { CommandType } from '../src/index.ts';

describe('command path registry', () => {
  it('CMD-051: the path kinds are the six defined kinds', () => {
    expect([...pathKinds]).toEqual(['online-only', 'offline-capable', 'link-api', 'public-api', 'inbound-webhook', 'read']);
  });

  it('CMD-004: every registered command type has exactly one path kind', () => {
    for (const type of commandTypes) {
      expect(pathKinds).toContain(commandRegistry[type]);
    }
    expect(Object.keys(commandRegistry).sort()).toEqual([...commandTypes].sort());
  });

  it('CMD-004: a command type missing from the registry fails the build (type level)', () => {
    const types = ['a.create', 'a.update'] as const;

    classifyCommands(types, { 'a.create': 'offline-capable', 'a.update': 'online-only' });

    // @ts-expect-error CMD-004: a.update is unclassified
    classifyCommands(types, { 'a.create': 'offline-capable' });

    // @ts-expect-error CMD-051: 'webhook' is not one of the six path kinds
    classifyCommands(types, { 'a.create': 'webhook', 'a.update': 'read' });

    // @ts-expect-error CMD-004: an entry for an unknown command type
    classifyCommands(types, { 'a.create': 'read', 'a.update': 'read', 'a.extra': 'read' });

    expectTypeOf<CommandType>().toEqualTypeOf<(typeof commandTypes)[number]>();
    expectTypeOf<keyof typeof commandRegistry>().toEqualTypeOf<CommandType>();
  });
});
