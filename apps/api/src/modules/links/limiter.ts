import type { Valkey } from 'iovalkey';
import { createValkeyRateLimiter } from '../../pipeline/rate-limit.ts';
import type { RateLimiter, RateLimitResult } from '../../pipeline/rate-limit.ts';

// Valkey holds counters and sets only, never a lock or a source of truth (ADR-0008, STD-API-34). A lost key drops a rate window or a forwarding
// signal; it never lets a revoked or expired link through, because state comes from Postgres.
export interface LinkLimiter extends RateLimiter {
  /** Count one event in a fixed window and return the new count. */
  count(key: string, windowSeconds: number): Promise<number>;
  /** Read a counter without changing it. */
  peek(key: string): Promise<number>;
  /** Add a member to a set that lives windowSeconds from its first member, and return the set size. */
  addMember(key: string, member: string, windowSeconds: number): Promise<number>;
  /** True the first time a key is set within its window. */
  once(key: string, windowSeconds: number): Promise<boolean>;
}

const prefix = 'gearlivo:link';

export function createValkeyLinkLimiter(valkey: Valkey): LinkLimiter {
  const base = createValkeyRateLimiter(valkey, `${prefix}:rl`);
  return {
    hit: (key, limit, windowSeconds): Promise<RateLimitResult> => base.hit(key, limit, windowSeconds),
    count: async (key, windowSeconds) => {
      const full = `${prefix}:count:${key}`;
      const value = await valkey.incr(full);
      await valkey.expire(full, windowSeconds, 'NX');
      return value;
    },
    peek: async (key) => Number((await valkey.get(`${prefix}:count:${key}`)) ?? 0),
    addMember: async (key, member, windowSeconds) => {
      const full = `${prefix}:set:${key}`;
      await valkey.sadd(full, member);
      await valkey.expire(full, windowSeconds, 'NX');
      return valkey.scard(full);
    },
    once: async (key, windowSeconds) => (await valkey.set(`${prefix}:once:${key}`, '1', 'EX', windowSeconds, 'NX')) === 'OK',
  };
}
