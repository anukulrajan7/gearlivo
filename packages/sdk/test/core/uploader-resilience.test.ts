import { describe, expect, it } from 'vitest';
import { abortableSleep, maxRetryAfterMs, parseRetryAfter } from '../../src/core/commands/uploader.ts';
import { countQueueBuckets } from '../../src/core/commands/queue.ts';
import type { QueueRow, QueueStore } from '../../src/core/sync-adapter.ts';
import { batchRejected, batchSynced, createHarness, respond, sentIds, userA, userB } from '../support/harness.ts';

type Harness = ReturnType<typeof createHarness>;

async function queueOne(h: Harness, type = 'test.effect.offline'): Promise<string> {
  h.adapter.setStatus({ connected: false });
  h.clock.advance(10);
  const outcome = await h.client.submit(type, { label: 'x' });
  h.adapter.setStatus({ connected: true });
  if (outcome.kind !== 'queued') throw new Error(`expected queued, got ${outcome.kind}`);
  return outcome.commandId;
}

function failOnce(queue: QueueStore, method: 'list' | 'remove'): void {
  let failed = false;
  const fail = (): Promise<never> | undefined => {
    if (failed) return undefined;
    failed = true;
    return Promise.reject(new Error('adapter down'));
  };
  const list = queue.list.bind(queue);
  const remove = queue.remove.bind(queue);
  if (method === 'list') queue.list = () => fail() ?? list();
  else queue.remove = (commandId) => fail() ?? remove(commandId);
}

describe('uploader resilience', () => {
  it('CMT-018: a thrown adapter error does not wedge the uploader; the next drain uploads and uploading returns to false', async () => {
    const h = createHarness({ fallback: batchSynced() });
    await queueOne(h);
    failOnce(h.adapter.queue, 'list');
    await expect(h.uploader.drain()).rejects.toThrow('adapter down');
    expect(h.uploader.uploading.getSnapshot()).toBe(false);
    await h.uploader.drain();
    expect(h.http.requests).toHaveLength(1);
    expect(await h.adapter.queue.list()).toHaveLength(0);
    expect(h.uploader.uploading.getSnapshot()).toBe(false);
  });

  it('CMT-018: kick swallows a thrown adapter error and reports it', async () => {
    const errors: unknown[] = [];
    const h = createHarness({ fallback: batchSynced(), onError: (e) => errors.push(e) });
    await queueOne(h);
    failOnce(h.adapter.queue, 'list');
    h.uploader.kick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(errors).toHaveLength(1);
    await h.uploader.drain();
    expect(await h.adapter.queue.list()).toHaveLength(0);
  });

  it('CMT-018: two concurrent drains share one flight and send once', async () => {
    const h = createHarness({ fallback: batchSynced() });
    await queueOne(h);
    const first = h.uploader.drain();
    const second = h.uploader.drain();
    expect(second).toBe(first);
    await first;
    expect(h.http.requests).toHaveLength(1);
  });

  it('CMT-018: a short results array is a malformed response: attempts count up, it backs off and sends again', async () => {
    const h = createHarness({ script: [respond(200, { results: [] }), batchSynced()] });
    const id = await queueOne(h);
    await h.uploader.drain();
    expect(h.sleeps).toHaveLength(1);
    expect(sentIds(h.http.requests, 1)).toEqual([id]);
    expect(await h.adapter.queue.list()).toHaveLength(0);
  });

  it('CMT-018: 408 is transient and retries with backoff', async () => {
    const h = createHarness({ script: [respond(408), batchSynced()] });
    await queueOne(h);
    await h.uploader.drain();
    expect(h.http.requests).toHaveLength(2);
    expect(h.sleeps).toHaveLength(1);
    expect(await h.adapter.queue.list()).toHaveLength(0);
  });

  it.each([400, 403, 413, 422])('CMT-018: whole-request %i rejects the batch with a problem on the batch path', async (status) => {
    const h = createHarness({ script: [respond(status, {})] });
    await queueOne(h);
    await h.uploader.drain();
    expect(h.http.requests).toHaveLength(1);
    const [row] = await h.adapter.queue.list();
    expect(row?.status).toBe('rejected');
    expect(row?.problem?.instance).toBe('/v1/commands/batch');
  });

  it.each([404, 405, 409])('CMT-018: whole-request %i retries with backoff, then pauses and keeps the rows', async (status) => {
    const h = createHarness({ script: [respond(status), respond(status), respond(status)] });
    await queueOne(h);
    const outcome = await h.uploader.drain();
    expect(outcome).toEqual({ kind: 'paused', reason: 'unexpected-response' });
    expect(h.http.requests).toHaveLength(3);
    expect(h.sleeps).toHaveLength(2);
    expect(h.flags.getSnapshot().uploadPaused).toBe(true);
    const [row] = await h.adapter.queue.list();
    expect(row?.status).toBe('queued');
  });

  it('CMT-018: after a pause on 409 the next drain can recover and clears the paused flag', async () => {
    const h = createHarness({ script: [respond(409), respond(409), respond(409), batchSynced()] });
    await queueOne(h);
    await h.uploader.drain();
    expect(h.flags.getSnapshot().uploadPaused).toBe(true);
    await h.uploader.drain();
    expect(h.flags.getSnapshot().uploadPaused).toBe(false);
    expect(await h.adapter.queue.list()).toHaveLength(0);
  });

  it('CMT-018: a whole-request 403 on the account route carries the account path as the problem instance', async () => {
    const h = createHarness({ script: [respond(403, {})] });
    h.adapter.setStatus({ connected: false });
    await h.adapter.enqueueCommand({
      commandId: '00000000-0000-7000-8000-0000000000aa',
      orgId: undefined,
      actorId: userA,
      deviceId: 'device-1',
      type: 'org.create',
      schemaVersion: 1,
      payload: { name: 'Acme' },
      payloadHash: 'h',
      clientCreatedAt: '2026-12-12T10:00:00.000Z',
      createdOffsetMs: null,
    });
    h.adapter.setStatus({ connected: true });
    await h.uploader.drain();
    const [row] = await h.adapter.queue.list();
    expect(row?.problem?.instance).toBe('/account/commands');
  });

  it('CMT-018: the online client turns a 403 on the account route into a rejection with the account path', async () => {
    const h = createHarness({ script: [respond(403, {})] });
    const outcome = await h.client.submit('org.create', { name: 'Acme' });
    expect(outcome.kind).toBe('rejected');
    if (outcome.kind === 'rejected') expect(outcome.problem.instance).toBe('/account/commands');
  });

  it.each([400, 403, 413, 422])('CMD-008: a whole-request %i is marked as one, because it says nothing about an earlier send', async (status) => {
    const h = createHarness({ script: [respond(status, {})] });
    expect(await h.client.submit('org.create', { name: 'Acme' })).toMatchObject({ kind: 'rejected', wholeRequest: true });
  });

  it('CMD-008: a command refused inside a 200 batch answer is not marked as a whole-request refusal', async () => {
    const h = createHarness({ fallback: batchRejected('FORBIDDEN', 403) });
    const outcome = await h.client.submit('org.create', { name: 'Acme' });
    expect(outcome.kind).toBe('rejected');
    expect(outcome).not.toHaveProperty('wholeRequest');
  });

  it('CMT-018: Retry-After as an HTTP date is the floor of the wait', async () => {
    const h = createHarness({ script: [respond(503, {}, { retryAfter: 'Sat, 12 Dec 2026 10:00:30 GMT' }), batchSynced()] });
    await queueOne(h);
    await h.uploader.drain();
    expect(h.sleeps[0]).toBeGreaterThanOrEqual(29_000);
  });

  it('CMT-018: Retry-After is capped at 10 minutes', () => {
    const now = new Date('2026-12-12T10:00:00.000Z');
    expect(maxRetryAfterMs).toBe(600_000);
    expect(parseRetryAfter('86400', now)).toBe(600_000);
    expect(parseRetryAfter('Sun, 13 Dec 2026 10:00:00 GMT', now)).toBe(600_000);
    expect(parseRetryAfter('30', now)).toBe(30_000);
  });

  it('CMT-018: stop() wakes a sleeping backoff so the drain ends', async () => {
    let sleeping: () => void = () => undefined;
    const started = new Promise<void>((resolve) => {
      sleeping = resolve;
    });
    const h = createHarness({
      script: [respond(503)],
      sleep: (_ms, signal) => {
        sleeping();
        return abortableSleep(60_000, signal);
      },
    });
    await queueOne(h);
    const drain = h.uploader.drain();
    await started;
    h.uploader.stop();
    await expect(drain).resolves.toEqual({ kind: 'paused', reason: 'stopped' });
  });

  it('CMT-014: settled() resolves when queue.remove rejects, and the row is removed on the next drain', async () => {
    const h = createHarness({ fallback: batchSynced() });
    await queueOne(h);
    failOnce(h.adapter.queue, 'remove');
    await h.uploader.drain();
    await expect(h.uploader.settled()).resolves.toBeUndefined();
    const [left] = await h.adapter.queue.list();
    expect(left?.committed).toBe(true);
    await h.uploader.drain();
    await h.uploader.settled();
    expect(await h.adapter.queue.list()).toHaveLength(0);
    expect(h.http.requests).toHaveLength(1);
  });
});

function row(commandId: string, patch: Partial<QueueRow>): QueueRow {
  return {
    commandId,
    orgId: undefined,
    actorId: userA,
    deviceId: 'd',
    type: 'test.effect.offline',
    schemaVersion: 1,
    payload: {},
    payloadHash: 'h',
    clientCreatedAt: '2026-12-12T10:00:00.000Z',
    createdOffsetMs: null,
    seq: 1,
    status: 'queued',
    committed: false,
    result: null,
    problem: null,
    attempts: 0,
    ...patch,
  };
}

describe('queue buckets', () => {
  it('CMT-020: held, rejected and queued are disjoint, so a held rejected row is counted once', () => {
    const rows = [row('a', {}), row('b', { status: 'rejected' }), row('c', { actorId: userB }), row('d', { actorId: userB, status: 'rejected' })];
    expect(countQueueBuckets(rows, { userId: userA, orgId: undefined })).toEqual({ held: 2, rejected: 1, queued: 1 });
    expect(countQueueBuckets(rows, undefined)).toEqual({ held: 0, rejected: 2, queued: 2 });
  });
});
