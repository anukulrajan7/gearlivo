import { ok } from '@gearlivo/domain';
import { z } from 'zod';
import { defineCommand } from '../../src/pipeline/define-command.ts';

export const scopeTestRegistry = { 'test.scope.missing': 'online-only', 'test.scope.plain': 'online-only' } as const;

// Declares a deferred scope and writes, but never calls requireScope: the pipeline must roll it back (SA-050).
const scopeMissing = defineCommand({
  type: 'test.scope.missing',
  permission: 'action.start',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: z.object({}),
  rules: async ({ outbox, commandId }) => {
    await outbox.add({ topic: 'test.scope.missing', payload: {}, idempotencyKey: commandId });
    return ok({ written: true });
  },
});

// The same permission cell without deferredScopes: the pipeline itself must say FORBIDDEN for an N cell.
const scopePlain = defineCommand({
  type: 'test.scope.plain',
  permission: 'action.start',
  schemaVersion: 1,
  schema: z.object({}),
  rules: () => Promise.resolve(ok({ written: true })),
});

export const scopeTestCommands = [scopeMissing, scopePlain];
