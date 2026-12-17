import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, inject, it } from 'vitest';
import { commandRegistry } from '@gearlivo/contracts';
import { startFlakyProxy } from '../src/proxy.ts';
import type { FlakyProxy } from '../src/proxy.ts';
import type { Client } from '../src/client.ts';
import { offlineFixtureType } from '../src/stack.ts';
import { createOrg, openAdmin, signedInClient } from '../src/world.ts';

const stack = inject('stack');
const registry = { ...commandRegistry, [offlineFixtureType]: 'offline-capable' } as const;

describe.skipIf(stack === null)('offline queue through a flaky network (CMT-018)', () => {
  let admin: pg.Pool;
  const opened: { client: Client; proxy: FlakyProxy }[] = [];

  async function device(): Promise<{ client: Client; proxy: FlakyProxy; orgId: string }> {
    if (stack === null) throw new Error('no stack');
    const proxy = await startFlakyProxy(stack.apiUrl);
    const client = await signedInClient({ stack, label: 'queue', apiUrl: proxy.url, registry });
    const orgId = await createOrg(client, `Queue ${randomUUID().slice(0, 6)}`);
    await client.connect();
    await client.waitForFirstSync();
    opened.push({ client, proxy });
    return { client, proxy, orgId };
  }

  async function labelsOf(orgId: string): Promise<string[]> {
    const { rows } = await admin.query<{ label: string }>('SELECT label FROM platform.test_effect WHERE org_id = $1 ORDER BY seq', [orgId]);
    return rows.map((row) => row.label);
  }

  const batchCalls = (proxy: FlakyProxy): { status: number; at: number }[] => proxy.seen.filter((call) => call.path === '/v1/commands/batch');
  const tokenCalls = (proxy: FlakyProxy): number => proxy.seen.filter((call) => call.path === '/auth/token').length;

  beforeAll(() => {
    if (stack !== null) admin = openAdmin(stack);
  });

  afterEach(async () => {
    for (const { client, proxy } of opened.splice(0)) {
      await client.close();
      await proxy.close();
    }
  });

  afterAll(async () => {
    if (stack === null) return;
    await admin.end();
  });

  it('CMT-018: 3 queued commands upload in creation order through two 503s, with growing backoff and Retry-After as a floor', async () => {
    const { client, proxy, orgId } = await device();
    proxy.script([{ status: 503, retryAfterSeconds: 1 }, { status: 503 }]);
    const labels = ['first', 'second', 'third'].map((name) => `${name}-${randomUUID().slice(0, 6)}`);
    const ids: string[] = [];
    for (const label of labels) {
      const outcome = await client.commands.submit(offlineFixtureType, { label });
      expect(outcome.kind).toBe('queued');
      if (outcome.kind === 'queued') ids.push(outcome.commandId);
    }
    await client.uploader.idle();
    await client.uploader.settled();

    const calls = batchCalls(proxy);
    expect(calls.map((call) => call.status)).toEqual([503, 503, 200]);
    const firstGap = (calls[1]?.at ?? 0) - (calls[0]?.at ?? 0);
    const secondGap = (calls[2]?.at ?? 0) - (calls[1]?.at ?? 0);
    expect(firstGap).toBeGreaterThanOrEqual(950);
    expect(secondGap).toBeGreaterThanOrEqual(1450);
    expect(secondGap).toBeGreaterThan(firstGap);
    expect(await labelsOf(orgId)).toEqual(labels);
    for (const id of ids) expect(client.statusBook.get(id)?.status).toBe('synced');
    expect(await client.adapter.queue.list()).toEqual([]);
  });

  it.each([422, 403])('CMT-018: a %i answer is not retried and rejects the batch', async (status) => {
    const { client, proxy, orgId } = await device();
    proxy.script([{ status }]);
    const outcome = await client.commands.submit(offlineFixtureType, { label: `rejected-${String(status)}` });
    expect(outcome.kind).toBe('queued');
    await client.uploader.idle();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(batchCalls(proxy)).toHaveLength(1);
    const [row] = await client.adapter.queue.list();
    expect(row?.status).toBe('rejected');
    expect(await labelsOf(orgId)).toEqual([]);
  });

  it('CMT-018: a 401 refreshes the token once, retries once, and is not a rejection', async () => {
    const { client, proxy, orgId } = await device();
    const tokensBefore = tokenCalls(proxy);
    proxy.script([{ status: 401 }]);
    const label = `after-401-${randomUUID().slice(0, 6)}`;
    const outcome = await client.commands.submit(offlineFixtureType, { label });
    expect(outcome.kind).toBe('queued');
    await client.uploader.idle();
    await client.uploader.settled();
    expect(tokenCalls(proxy) - tokensBefore).toBe(1);
    expect(batchCalls(proxy).map((call) => call.status)).toEqual([401, 200]);
    expect(await labelsOf(orgId)).toEqual([label]);
  });

  it('CMT-018: when the refresh does not help the user must sign in again and the commands stay queued', async () => {
    const { client, proxy } = await device();
    proxy.script([{ status: 401 }, { status: 401 }]);
    const outcome = await client.commands.submit(offlineFixtureType, { label: 'stays-queued' });
    expect(outcome.kind).toBe('queued');
    await client.uploader.idle();
    expect(client.session.store.getSnapshot().state).toBe('reauth-required');
    const [row] = await client.adapter.queue.list();
    expect(row?.status).toBe('queued');
    expect(batchCalls(proxy)).toHaveLength(2);
  });
});
