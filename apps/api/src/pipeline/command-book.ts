import { assertRegistry, isPipelineKind } from '@gearlivo/contracts';
import type { PathKind } from '@gearlivo/contracts';
import type { AnyCommand } from './define-command.ts';

export type CommandBook = ReadonlyMap<string, AnyCommand>;

// Fails at startup when a handler has no registry entry or the wrong kind (CMD-004, CMD-051, STD-API-11).
export function createCommandBook(registry: Readonly<Record<string, PathKind>>, commands: readonly AnyCommand[]): CommandBook {
  assertRegistry(registry);
  const book = new Map<string, AnyCommand>();
  for (const command of commands) {
    const kind = registry[command.type];
    if (kind === undefined) throw new Error(`Command ${command.type} is not in the path registry`);
    if (!isPipelineKind(kind)) throw new Error(`Command ${command.type} has path kind ${kind}, which does not run through the command pipeline`);
    if (book.has(command.type)) throw new Error(`Command ${command.type} is defined twice`);
    book.set(command.type, command);
  }
  return book;
}
