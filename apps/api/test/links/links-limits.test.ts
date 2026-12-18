import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createLinksHarness, orgA } from '../support/links-harness.ts';
import type { LinksHarness, Reply, World } from '../support/links-harness.ts';
import type { LinkLimiter } from '../../src/modules/links/limiter.ts';

let h: LinksHarness;
let w: World;
let ipCounter = 0;

beforeAll(async () => {
  h = await createLinksHarness();
});

beforeEach(async () => {
  await h.resetLimits();
  h.clockRef.now = new Date();
  w = await h.world(orgA);
});

afterAll(async () => {
  await h.close();
});

const fresh = (): Record<string, string> => ({ 'x-test-ip': `192.0.2.${String((ipCounter += 1) % 250)}` });
const unknownToken = (): string => randomBytes(32).toString('base64url');

function stripIds(reply: Reply): unknown {
  const body = { ...reply.json };
  delete body['request_id'];
  return body;
}

describe('rate limits (LNK-036)', () => {
  it('LNK-036: the 21st failed token lookup from one network in 10 minutes is 429 with Retry-After, and then a valid token and an unknown token from that network get the same 429', async () => {
    const ip = { 'x-test-ip': '203.0.113.50' };
    const valid = await h.issue(w);
    const statuses: number[] = [];
    for (let i = 0; i < 21; i += 1) statuses.push((await h.resolve(unknownToken(), ip)).status);
    expect(statuses.slice(0, 20)).toEqual(Array.from({ length: 20 }, () => 404));
    expect(statuses[20]).toBe(429);

    const forValid = await h.resolve(valid.token, ip);
    const forUnknown = await h.resolve(unknownToken(), ip);
    expect(forValid.status).toBe(429);
    expect(forUnknown.status).toBe(429);
    expect(forValid.headers.get('retry-after')).toMatch(/^\d+$/);
    expect(stripIds(forValid)).toEqual(stripIds(forUnknown));
    expect(forValid.json).toMatchObject({ code: 'RATE_LIMITED', status: 429 });
    expect((await h.resolve(valid.token, fresh())).status).toBe(200);
  });

  it('LNK-036: the 121st link-api request from one network in a minute is 429, whatever the token', async () => {
    const ip = { 'x-test-ip': '203.0.113.51' };
    const links = await Promise.all(Array.from({ length: 6 }, async () => h.issue(await h.world(orgA))));
    const statuses: number[] = [];
    for (let i = 0; i < 121; i += 1) statuses.push((await h.resolve((links[i % 6] ?? links[0])?.token ?? '', ip)).status);
    expect(statuses.slice(0, 120).every((s) => s === 200)).toBe(true);
    expect(statuses[120]).toBe(429);
  });

  it('LNK-036: the 31st resolve of one token in a minute is 429 with Retry-After, and the first 30 are not', async () => {
    const issued = await h.issue(w);
    const replies: Reply[] = [];
    for (let i = 0; i < 31; i += 1) replies.push(await h.resolve(issued.token, fresh()));
    expect(replies.slice(0, 30).every((r) => r.status === 200)).toBe(true);
    expect(replies[30]?.status).toBe(429);
    expect(replies[30]?.headers.get('retry-after')).toMatch(/^\d+$/);
    expect(replies[30]?.json).toMatchObject({ code: 'RATE_LIMITED' });
  });

  it('LNK-036: the 11th submit of one token in a minute is 429, even for payloads that fail validation', async () => {
    const issued = await h.issue(w);
    const replies: Reply[] = [];
    for (let i = 0; i < 11; i += 1) replies.push(await h.submit(issued.token, { unknown_key: true }, { headers: fresh() }));
    expect(replies.slice(0, 10).every((r) => r.status === 422)).toBe(true);
    expect(replies[10]?.status).toBe(429);
    expect(await h.count('links.secure_link', 'id = $1 AND use_count = 0', [issued.linkId])).toBe(1);
  });

  it('LNK-036: the 11th code attempt on one link in an hour is 429 and is audited against the link, not a network', async () => {
    const issued = await h.issue(w, { requires_otp: true });
    await h.requestCode(issued.token, fresh());
    const replies: Reply[] = [];
    for (let i = 0; i < 11; i += 1) replies.push(await h.verify(issued.token, '000000', fresh()));
    expect(replies.slice(0, 10).every((r) => r.status === 422)).toBe(true);
    expect(replies[10]?.status).toBe(429);
    expect(replies[10]?.headers.get('retry-after')).toMatch(/^\d+$/);
    expect(await h.count('links.link_audit', `link_id = $1 AND kind = 'rate_limited'`, [issued.linkId])).toBe(1);
    expect(await h.count('links.link_grant', 'link_id = $1', [issued.linkId])).toBe(0);
  });

  it('LNK-017: a second code request inside the 30 second cooldown is 429 with Retry-After of at most 30 seconds', async () => {
    const cooled = await createLinksHarness({ limits: { otpCooldownSeconds: 30 } });
    try {
      const cw = await cooled.world(orgA);
      const issued = await cooled.issue(cw, { requires_otp: true });
      expect((await cooled.requestCode(issued.token, fresh())).status).toBe(200);
      const early = await cooled.requestCode(issued.token, fresh());
      expect(early.status).toBe(429);
      expect(Number(early.headers.get('retry-after'))).toBeLessThanOrEqual(30);
      expect(await cooled.count('platform.outbox', `topic = 'link.otp.email' AND actor_id = $1`, [issued.linkId])).toBe(1);
    } finally {
      await cooled.close();
    }
  });

  it('LNK-036: a presented token longer than 128 characters is refused as LINK_INVALID and never reaches the per-token limiter', async () => {
    const keys: string[] = [];
    const real = {
      hit: (key: string) => {
        keys.push(key);
        return Promise.resolve({ allowed: true, retryAfterSeconds: 0 });
      },
      count: () => Promise.resolve(1),
      peek: () => Promise.resolve(0),
      addMember: () => Promise.resolve(1),
      once: () => Promise.resolve(true),
    } satisfies LinkLimiter;
    const spied = await createLinksHarness({ limiter: real });
    try {
      const reply = await spied.resolve('A'.repeat(129));
      expect(reply.status).toBe(404);
      expect(reply.json).toMatchObject({ code: 'LINK_INVALID' });
      expect(keys.filter((key) => key.startsWith('token:'))).toEqual([]);
      expect(keys.some((key) => key.startsWith('ip:'))).toBe(true);
    } finally {
      await spied.close();
    }
  });

  it('LNK-036: with Valkey unavailable, resolve, the code endpoints and submit fail closed with 429, for valid and unknown tokens, and never 500', async () => {
    const down: LinkLimiter = {
      hit: () => Promise.reject(new Error('valkey down')),
      count: () => Promise.reject(new Error('valkey down')),
      peek: () => Promise.reject(new Error('valkey down')),
      addMember: () => Promise.reject(new Error('valkey down')),
      once: () => Promise.reject(new Error('valkey down')),
    };
    const closed = await createLinksHarness({ limiter: down });
    try {
      const cw = await closed.world(orgA);
      const issued = await closed.issue(cw);
      for (const token of [issued.token, unknownToken(), 'malformed']) {
        const replies = [await closed.resolve(token), await closed.requestCode(token), await closed.verify(token, '123456'), await closed.submit(token)];
        for (const reply of replies) {
          expect(reply.status).toBe(429);
          expect(reply.json).toMatchObject({ code: 'RATE_LIMITED' });
          expect(reply.headers.get('retry-after')).toBe('60');
        }
      }
    } finally {
      await closed.close();
    }
  });

  it('STD-TEST-26: the link route group answers no credential with the neutral LINK_INVALID, an oversized body with 413 before any work, and a limited caller with 429', async () => {
    const noCredential = await h.get('/link/resolve', fresh());
    expect(noCredential.status).toBe(404);
    expect(noCredential.json).toMatchObject({ code: 'LINK_INVALID' });
    const big = await h.app.request('/link/otp/verify', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Link ${unknownToken()}`, ...fresh() }, body: JSON.stringify({ code: 'x'.repeat(40_000) }) });
    expect(big.status).toBe(413);
    const ip = { 'x-test-ip': '203.0.113.99' };
    for (let i = 0; i < 20; i += 1) await h.resolve(unknownToken(), ip);
    expect((await h.resolve(unknownToken(), ip)).status).toBe(429);
  });
});
