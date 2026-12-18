import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { classifyCommands } from '@gearlivo/contracts';
import type { BatchResponse } from '@gearlivo/contracts';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { ok } from '@gearlivo/domain';
import { inject } from 'vitest';
import { createApp } from '../src/app.ts';
import { createLogger } from '../src/logger.ts';
import { createCommandBook } from '../src/pipeline/command-book.ts';
import { defineCommand, transientResultKey } from '../src/pipeline/define-command.ts';
import { allowAllLimiter, captureLogs, fakeAuthenticator, envelope, fixedNow, testCan, testPayloadHash, orgA, userA } from './support/harness.ts';

const withTransient = defineCommand({
  type: 'test.transient.add',
  permission: 'rental.createDraft',
  schemaVersion: 1,
  schema: z.object({}),
  rules: () => Promise.resolve(ok({ [transientResultKey]: { url: 'x' }, stored: 1 })),
});

const plain = defineCommand({
  type: 'test.transient.plain',
  permission: 'rental.createDraft',
  schemaVersion: 1,
  schema: z.object({}),
  rules: () => Promise.resolve(ok({ stored: 1 })),
});

const registry = classifyCommands(['test.transient.add', 'test.transient.plain'], { 'test.transient.add': 'online-only', 'test.transient.plain': 'online-only' });

let db: TestDatabase;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: 4 });
  app = createApp({
    logger: createLogger({ level: 'silent', destination: captureLogs().destination }),
    pipeline: {
      pool: db.app,
      authenticator: fakeAuthenticator({ 'owner-a': { userId: userA, orgId: orgA, role: 'owner' } }),
      book: createCommandBook(registry, [withTransient, plain]),
      can: testCan,
      orgSettings: () => Promise.resolve({ operationsCanSetRates: false }),
      payloadHash: testPayloadHash,
      clock: { now: () => fixedNow },
      rateLimiter: allowAllLimiter,
    },
  });
});

afterAll(async () => {
  await db.close();
});

async function send(command: unknown): Promise<Record<string, unknown>> {
  const res = await app.request('/v1/commands/batch', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer owner-a' },
    body: JSON.stringify({ commands: [command] }),
  });
  const body = (await res.json()) as BatchResponse;
  const first = body.results[0];
  if (first?.status !== 'synced') throw new Error('expected a synced result');
  return first.result;
}

describe('CMD-010: a transient result key is returned once and never stored', () => {
  it('CMD-010: the first batch response carries the transient value, command_log.result does not, and a replay does not', async () => {
    const env = envelope({ type: 'test.transient.add', schema_version: 1, payload: {} });
    const first = await send(env);
    expect(first).toEqual({ url: 'x', stored: 1 });
    const { rows } = await db.admin.query<{ result: Record<string, unknown> }>('SELECT result FROM platform.command_log WHERE command_id = $1', [env.command_id]);
    expect(rows[0]?.result).toEqual({ stored: 1 });
    expect(JSON.stringify(rows[0]?.result)).not.toContain('url');
    const replay = await send(env);
    expect(replay).toEqual({ stored: 1 });
  });

  it('CMD-010: a command without the key returns and stores the same result', async () => {
    const env = envelope({ type: 'test.transient.plain', schema_version: 1, payload: {} });
    const first = await send(env);
    const { rows } = await db.admin.query<{ result: Record<string, unknown> }>('SELECT result FROM platform.command_log WHERE command_id = $1', [env.command_id]);
    expect(first).toEqual({ stored: 1 });
    expect(rows[0]?.result).toEqual(first);
    expect(await send(env)).toEqual(first);
  });
});
