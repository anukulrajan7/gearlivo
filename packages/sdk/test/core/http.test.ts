import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFetchTransport, requestTimeoutMs } from '../../src/core/http.ts';
import type { HttpRequest, HttpResult } from '../../src/core/http.ts';
import { batchSynced, createHarness } from '../support/harness.ts';

const request: HttpRequest = { method: 'POST', path: '/v1/commands/batch', body: {} };

const aborted = (signal: AbortSignal | null | undefined): Promise<never> =>
  new Promise((_resolve, reject) => {
    signal?.addEventListener('abort', () => {
      reject(new DOMException('aborted', 'AbortError'));
    });
  });

function send(fetchFn: typeof fetch, extra: Partial<HttpRequest> = {}) {
  const seen: { result: HttpResult | undefined } = { result: undefined };
  void createFetchTransport({ baseUrl: 'https://api.test', fetchFn })
    .send({ ...request, ...extra })
    .then((result) => {
      seen.result = result;
    });
  return seen;
}

describe('request time limit (RF-052, CMD-010)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('RF-052: a request with no answer ends as network-error after a minute, not before', async () => {
    const seen = send((_url, init) => aborted(init?.signal));
    await vi.advanceTimersByTimeAsync(requestTimeoutMs - 1);
    expect(seen.result).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(seen.result).toEqual({ kind: 'network-error' });
    expect(requestTimeoutMs).toBe(60_000);
  });

  it('RF-052: a body that never arrives is cut off too', async () => {
    const seen = send((_url, init) => Promise.resolve({ status: 200, headers: new Headers(), text: () => aborted(init?.signal) } as unknown as Response));
    await vi.advanceTimersByTimeAsync(requestTimeoutMs);
    expect(seen.result).toEqual({ kind: 'network-error' });
  });

  it('RF-052: an answered request leaves no timer behind', async () => {
    const seen = send(() => Promise.resolve(new Response('{}', { status: 200 })));
    await vi.advanceTimersByTimeAsync(0);
    expect(seen.result).toMatchObject({ kind: 'response', status: 200 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('CMD-018: a request that asks for no limit gets no signal and no timer', async () => {
    let signal: AbortSignal | null | undefined;
    send((_url, init) => {
      signal = init?.signal;
      return new Promise(() => undefined);
    }, { noTimeout: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(signal).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('the sync uploader (CMD-018)', () => {
  it('CMD-018: a queued batch is uploaded without a time limit', async () => {
    const h = createHarness({ script: [batchSynced()] });
    h.adapter.setStatus({ connected: false });
    await h.client.submit('test.effect.offline', {});
    h.adapter.setStatus({ connected: true });
    await h.uploader.drain();
    expect(h.http.requests[0]).toMatchObject({ path: '/v1/commands/batch', noTimeout: true });
  });
});
