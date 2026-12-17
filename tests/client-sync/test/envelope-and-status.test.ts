import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { payloadHash } from '@gearlivo/domain';
import { startFlakyProxy } from '../src/proxy.ts';
import type { FlakyProxy } from '../src/proxy.ts';
import type { Client } from '../src/client.ts';
import { report } from '../src/measure.ts';
import { createOrg, openAdmin, signedInClient } from '../src/world.ts';

const stack = inject('stack');

describe.skipIf(stack === null)('real envelope and status against the stack', () => {
  let admin: pg.Pool;
  let proxy: FlakyProxy;
  let owner: Client;
  let orgId: string;

  beforeAll(async () => {
    if (stack === null) return;
    admin = openAdmin(stack);
    proxy = await startFlakyProxy(stack.apiUrl);
    owner = await signedInClient({ stack, label: 'owner-envelope', apiUrl: proxy.url });
    orgId = await createOrg(owner, 'Envelope Rentals');
    await owner.connect();
    await owner.waitForFirstSync();
  });

  afterAll(async () => {
    if (stack === null) return;
    await owner.close();
    await proxy.close();
    await admin.end();
  });

  it('CMT-001: the payload_hash the server accepts equals domain.payloadHash and every envelope field is present', async () => {
    const payload = { category: 'laptop', make: 'Dell', name: `Latitude ${randomUUID().slice(0, 8)}` };
    const commandId = randomUUID();
    const outcome = await owner.commands.submit('model.create', payload, { commandId });
    expect(outcome.kind).toBe('committed');

    const { rows } = await admin.query<{ org_id: string; actor_id: string; device_id: string; type: string; schema_version: number; payload_hash: string; payload: unknown; client_created_at: Date; status: string }>(
      'SELECT org_id, actor_id, device_id, type, schema_version, payload_hash, payload, client_created_at, status FROM platform.command_log WHERE command_id = $1',
      [commandId],
    );
    const logged = rows[0];
    expect(logged).toBeDefined();
    expect(logged?.status).toBe('synced');
    expect(logged?.org_id).toBe(orgId);
    expect(logged?.actor_id).toBe(owner.userId());
    expect(logged?.device_id).toBe(owner.deviceId);
    expect(logged?.type).toBe('model.create');
    expect(logged?.schema_version).toBe(1);
    expect(logged?.client_created_at).toBeInstanceOf(Date);
    expect(logged?.payload_hash).toBe(payloadHash(payload));
    expect(payloadHash(logged?.payload)).toBe(logged?.payload_hash);
  });

  it('CMT-001: a hash that is not the SHA-256 of the canonical payload is refused (negative control)', async () => {
    const token = await owner.session.getAccessToken();
    const payload = { category: 'laptop', make: 'Dell', name: `Wrong hash ${randomUUID().slice(0, 8)}` };
    const result = await owner.http.send({
      method: 'POST',
      path: '/v1/commands/batch',
      bearer: token,
      body: {
        commands: [
          {
            command_id: randomUUID(),
            org_id: orgId,
            actor_id: owner.userId(),
            device_id: owner.deviceId,
            type: 'model.create',
            schema_version: 1,
            payload,
            payload_hash: payloadHash({ not: 'the payload' }),
            client_created_at: new Date().toISOString(),
          },
        ],
      },
    });
    expect(result.kind === 'response' ? result.status : 0).toBe(200);
    const first = result.kind === 'response' ? (result.body as { results: { status: string; problem?: { code: string } }[] }).results[0] : undefined;
    expect(first?.status).toBe('rejected');
    expect(first?.problem?.code).toBe('VALIDATION_FAILED');
  });

  it('CMT-001: a replay of the same command_id with a different payload is rejected IDEMPOTENCY_KEY_REUSED', async () => {
    const commandId = randomUUID();
    const first = await owner.commands.submit('model.create', { category: 'laptop', make: 'Lenovo', name: `ThinkPad ${commandId.slice(0, 8)}` }, { commandId });
    expect(first.kind).toBe('committed');
    const second = await owner.commands.submit('model.create', { category: 'laptop', make: 'Lenovo', name: `ThinkPad other ${commandId.slice(0, 8)}` }, { commandId });
    expect(second.kind).toBe('rejected');
    expect(second.kind === 'rejected' ? second.problem.code : undefined).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('CMT-014: a command is pending until the 2xx, and synced only when the replica holds the result row (rows first, answer held back)', async () => {
    const name = `Held answer ${randomUUID().slice(0, 8)}`;
    const commandId = randomUUID();
    proxy.script([{ delayMs: 4000 }]);
    let settled = false;
    const submitted = owner.commands.submit('model.create', { category: 'laptop', make: 'HP', name }, { commandId }).then((outcome) => {
      settled = true;
      return outcome;
    });

    await owner.waitFor(async () => (await owner.adapter.getAll('SELECT id FROM model WHERE name = ?', [name])).length > 0, 3500);
    expect(settled).toBe(false);
    expect(owner.statusBook.get(commandId)?.status).toBe('pending');
    expect(owner.statusBook.get(commandId)?.committed).toBe(false);

    const outcome = await submitted;
    expect(outcome.kind).toBe('committed');
    const answeredAt = Date.now();
    await owner.waitFor(() => owner.statusBook.get(commandId)?.status === 'synced', 5000);
    const syncedAfterAnswerMs = owner.statusBook.changes.find((change) => change.commandId === commandId && change.status === 'synced')?.at;
    expect(syncedAfterAnswerMs).toBeDefined();
    report(`CMT-014 rows already in the replica: synced ${String((syncedAfterAnswerMs ?? answeredAt) - answeredAt)} ms after the 2xx`);
  });

  it('CMT-014: after the 2xx the status stays pending until the replica holds the row, then synced (measured)', async () => {
    const name = `Normal answer ${randomUUID().slice(0, 8)}`;
    const commandId = randomUUID();
    const startedAt = Date.now();
    const outcome = await owner.commands.submit('model.create', { category: 'laptop', make: 'HP', name }, { commandId });
    const answeredAt = Date.now();
    expect(outcome.kind).toBe('committed');
    const status = owner.statusBook.get(commandId);
    expect(status?.committed).toBe(true);
    await owner.waitFor(() => owner.statusBook.get(commandId)?.status === 'synced', 15_000);
    const syncedAt = owner.statusBook.changes.find((change) => change.commandId === commandId && change.status === 'synced')?.at ?? Date.now();
    const rows = await owner.adapter.getAll('SELECT id FROM model WHERE name = ?', [name]);
    expect(rows).toHaveLength(1);
    expect(syncedAt).toBeGreaterThanOrEqual(answeredAt);
    report(`CMT-014 2xx after ${String(answeredAt - startedAt)} ms, replica row and synced ${String(syncedAt - answeredAt)} ms after the 2xx (${String(syncedAt - startedAt)} ms in total)`);
  });
});
