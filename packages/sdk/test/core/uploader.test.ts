import { describe, expect, it } from 'vitest';
import { backoffDelay, parseRetryAfter } from '../../src/core/commands/uploader.ts';
import { batchRejected, batchSynced, createHarness, networkError, respond, sentIds, stubSession, userA, userB } from '../support/harness.ts';

async function queueThree(h: ReturnType<typeof createHarness>): Promise<string[]> {
  const ids: string[] = [];
  for (const label of ['one', 'two', 'three']) {
    h.clock.advance(10);
    const outcome = await h.client.submit('test.effect.offline', { label });
    if (outcome.kind === 'queued') ids.push(outcome.commandId);
  }
  return ids;
}

describe('uploader', () => {
  it('CMT-018: 503 twice then success uploads in creation order with growing backoff', async () => {
    const h = createHarness({ script: [respond(503), respond(503), batchSynced()] });
    h.adapter.setStatus({ connected: false });
    const ids = await queueThree(h);
    h.adapter.setStatus({ connected: true });
    await h.uploader.drain();
    expect(h.http.requests).toHaveLength(3);
    expect(sentIds(h.http.requests, 2)).toEqual(ids);
    expect(h.sleeps).toHaveLength(2);
    expect(h.sleeps[1]).toBeGreaterThan(h.sleeps[0] ?? Infinity);
    expect(await h.adapter.queue.list()).toHaveLength(0);
  });

  it('CMT-018: network errors and 429 retry, and Retry-After is honoured', async () => {
    const h = createHarness({ script: [networkError, respond(429, {}, { retryAfter: '30' }), batchSynced()] });
    h.adapter.setStatus({ connected: false });
    await queueThree(h);
    h.adapter.setStatus({ connected: true });
    await h.uploader.drain();
    expect(h.http.requests).toHaveLength(3);
    expect(h.sleeps[1]).toBeGreaterThanOrEqual(30_000);
  });

  it('CMT-018: a 422 rejection is not retried and is not sent again', async () => {
    const h = createHarness({ script: [batchRejected('VALIDATION_FAILED', 422)] });
    h.adapter.setStatus({ connected: false });
    await queueThree(h);
    h.adapter.setStatus({ connected: true });
    await h.uploader.drain();
    expect(h.http.requests).toHaveLength(1);
    expect(h.sleeps).toHaveLength(0);
    const rows = await h.adapter.queue.list();
    expect(rows.map((r) => r.status)).toEqual(['rejected', 'rejected', 'rejected']);
    await h.uploader.drain();
    expect(h.http.requests).toHaveLength(1);
  });

  it('CMD-018: a whole-request 4xx other than 401, 426 and 429 is not retried', async () => {
    const h = createHarness({ script: [respond(403, { code: 'ORG_MISMATCH', title: 'Organization mismatch' })] });
    h.adapter.setStatus({ connected: false });
    await queueThree(h);
    h.adapter.setStatus({ connected: true });
    await h.uploader.drain();
    expect(h.http.requests).toHaveLength(1);
    const rows = await h.adapter.queue.list();
    expect(rows.every((r) => r.status === 'rejected')).toBe(true);
  });

  it('CMT-018: a 401 refreshes once, retries once and is not a rejection', async () => {
    const h = createHarness({ script: [respond(401), batchSynced()] });
    h.adapter.setStatus({ connected: false });
    await queueThree(h);
    h.adapter.setStatus({ connected: true });
    await h.uploader.drain();
    expect(h.session.refreshCalls).toBe(1);
    expect(h.http.requests).toHaveLength(2);
    expect(await h.adapter.queue.list()).toHaveLength(0);
  });

  it('CMT-018: when the refresh fails the user is asked to sign in and the commands stay queued', async () => {
    const session = stubSession({ refreshWorks: false });
    const h = createHarness({ script: [respond(401)], session });
    h.adapter.setStatus({ connected: false });
    await queueThree(h);
    h.adapter.setStatus({ connected: true });
    const outcome = await h.uploader.drain();
    expect(outcome).toEqual({ kind: 'paused', reason: 'reauth' });
    expect(session.reauthCalls).toBe(1);
    const rows = await h.adapter.queue.list();
    expect(rows.map((r) => r.status)).toEqual(['queued', 'queued', 'queued']);
  });

  it('CMD-018: a second 401 after the refresh asks for sign-in and keeps the queue', async () => {
    const h = createHarness({ script: [respond(401), respond(401)] });
    h.adapter.setStatus({ connected: false });
    await queueThree(h);
    h.adapter.setStatus({ connected: true });
    const outcome = await h.uploader.drain();
    expect(outcome).toEqual({ kind: 'paused', reason: 'reauth' });
    expect(h.session.refreshCalls).toBe(1);
    expect(await h.adapter.queue.list()).toHaveLength(3);
  });

  it('CMD-024: a 426 sets updateRequired and keeps the queue', async () => {
    const h = createHarness({ script: [respond(426, { code: 'UNSUPPORTED_VERSION' })] });
    h.adapter.setStatus({ connected: false });
    await queueThree(h);
    h.adapter.setStatus({ connected: true });
    const outcome = await h.uploader.drain();
    expect(outcome).toEqual({ kind: 'paused', reason: 'update-required' });
    expect(h.flags.getSnapshot().updateRequired).toBe(true);
    expect((await h.adapter.queue.list()).every((r) => r.status === 'queued')).toBe(true);
  });

  it("CMD-020: another user's commands are held and never uploaded until the original user signs in", async () => {
    const h = createHarness({ script: [], fallback: batchSynced() });
    h.adapter.setStatus({ connected: false });
    await queueThree(h);
    h.adapter.setStatus({ connected: true });
    h.session.setUser(userB);
    const outcome = await h.uploader.drain();
    expect(outcome).toEqual({ kind: 'drained' });
    expect(h.http.requests).toHaveLength(0);
    expect(await h.adapter.queue.list()).toHaveLength(3);
    h.session.setUser(userA);
    await h.uploader.drain();
    expect(h.http.requests).toHaveLength(1);
    expect(await h.adapter.queue.list()).toHaveLength(0);
  });

  it('CMT-018: backoff grows, is capped and honours Retry-After as a floor', () => {
    const delays = [0, 1, 2, 3, 10].map((attempt) => backoffDelay({ attempt, random: () => 0.5 }));
    expect(delays[1]).toBeGreaterThan(delays[0] ?? Infinity);
    expect(delays[4]).toBeLessThanOrEqual(60_000);
    expect(backoffDelay({ attempt: 0, random: () => 0, retryAfterMs: 9000 })).toBe(9000);
    expect(parseRetryAfter('12', new Date('2026-12-12T10:00:00.000Z'))).toBe(12_000);
    expect(parseRetryAfter('Sat, 12 Dec 2026 10:00:30 GMT', new Date('2026-12-12T10:00:00.000Z'))).toBe(30_000);
    expect(parseRetryAfter(undefined, new Date())).toBeUndefined();
  });
});
