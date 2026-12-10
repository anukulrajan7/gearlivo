import { randomUUID } from 'node:crypto';
import { Valkey } from 'iovalkey';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { createCommandBook } from '../src/pipeline/command-book.ts';
import { createValkeyRateLimiter } from '../src/pipeline/rate-limit.ts';
import type { RateLimiter } from '../src/pipeline/rate-limit.ts';
import { createHarness, envelope, fakeAuthenticator, fixtureRegistry, orgA, testCan, testPayloadHash, userA } from './support/harness.ts';
import type { Harness } from './support/harness.ts';
import { fixtureCommands } from './support/fixture-commands.ts';

const failing: RateLimiter = { hit: () => Promise.reject(new Error('valkey down')) };

describe('CMD-025 rate limit across two API instances', () => {
  const clients: Valkey[] = [];
  let h: Harness;

  afterAll(async () => {
    await h.close();
    for (const client of clients) client.disconnect();
  });

  beforeAll(async () => {
    h = await createHarness();
  });

  function instance(prefix: string) {
    const client = new Valkey(inject('valkeyUrl'));
    clients.push(client);
    return createApp({
      pipeline: {
        pool: h.db.app,
        authenticator: fakeAuthenticator({ t: { userId: userA, orgId: orgA, role: 'owner' } }),
        book: createCommandBook(fixtureRegistry, fixtureCommands),
        can: testCan,
        orgSettings: () => Promise.resolve({ operationsCanSetRates: false }),
        payloadHash: testPayloadHash,
        clock: { now: () => new Date('2026-12-10T12:00:00.000Z') },
        rateLimiter: createValkeyRateLimiter(client, prefix),
        rateLimits: { credentialPerMinute: 100, actorPerMinute: 3, orgPerMinute: 100 },
      },
    });
  }

  const post = (app: ReturnType<typeof instance>) =>
    app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer t' }, body: JSON.stringify({ commands: [envelope()] }) });

  it('CMT-025: the limit is shared by two instances, and the 429 carries Retry-After and problem+json', async () => {
    const prefix = `t:${randomUUID()}`;
    const one = instance(prefix);
    const two = instance(prefix);
    expect((await post(one)).status).toBe(200);
    expect((await post(two)).status).toBe(200);
    expect((await post(one)).status).toBe(200);
    const limited = await post(two);
    expect(limited.status).toBe(429);
    expect(limited.headers.get('content-type')).toBe('application/problem+json');
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(await limited.json()).toMatchObject({ code: 'RATE_LIMITED', status: 429 });
  });

  it('STD-API-25: with Valkey down the command route fails open, and a fail-closed route answers 429 with Retry-After', async () => {
    const base = { pool: h.db.app, authenticator: fakeAuthenticator({ t: { userId: userA, orgId: orgA, role: 'owner' } }), book: createCommandBook(fixtureRegistry, fixtureCommands), can: testCan, orgSettings: () => Promise.resolve({ operationsCanSetRates: false }), payloadHash: testPayloadHash, clock: { now: () => new Date('2026-12-10T12:00:00.000Z') }, rateLimiter: failing };
    const open = createApp({ pipeline: { ...base, rateLimitFailMode: 'open' } });
    const closed = createApp({ pipeline: { ...base, rateLimitFailMode: 'closed' } });
    expect((await post(open)).status).toBe(200);
    const res = await post(closed);
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).not.toBeNull();
  });
});
