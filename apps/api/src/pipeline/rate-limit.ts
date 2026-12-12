import { HTTPException } from 'hono/http-exception';
import type { Logger } from '../logger.ts';

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  hit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult>;
}

export type RateLimitFailMode = 'open' | 'closed';

export interface RateLimits {
  credentialPerMinute: number;
  actorPerMinute: number;
  orgPerMinute: number;
  invitePreviewPerMinute: number;
}

// Numbers live here once and cite their OPS Appendix B row (OPS-032). Both rows are still "Proposed".
export const defaultRateLimits: RateLimits = {
  credentialPerMinute: 240,
  actorPerMinute: 120, // RB-17
  orgPerMinute: 600, // RB-18
  invitePreviewPerMinute: 30, // per client address, anonymous route (STD-SEC-18); no OPS row yet, so Proposed
};

interface EvalClient {
  eval(script: string, numberOfKeys: number, ...args: (string | number)[]): Promise<unknown>;
}

const fixedWindowScript = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('TTL', KEYS[1])
if ttl < 0 then redis.call('EXPIRE', KEYS[1], ARGV[1]); ttl = tonumber(ARGV[1]) end
return {count, ttl}
`;

// Valkey only holds counters, never a lock or a source of truth (ADR-0008, STD-API-34).
export function createValkeyRateLimiter(client: EvalClient, prefix = 'rl'): RateLimiter {
  return {
    hit: async (key, limit, windowSeconds) => {
      const reply = await client.eval(fixedWindowScript, 1, `${prefix}:${key}`, windowSeconds);
      const [count, ttl] = Array.isArray(reply) ? (reply as number[]) : [0, 0];
      return { allowed: (count ?? 0) <= limit, retryAfterSeconds: Math.max(1, ttl ?? windowSeconds) };
    },
  };
}

function limited(retryAfterSeconds: number): HTTPException {
  return new HTTPException(429, { res: new Response(null, { headers: { 'retry-after': String(retryAfterSeconds) } }) });
}

// CMD-025. When the limiter itself fails: 'open' lets the request through (commands), 'closed' refuses it (STD-API-25).
export async function enforceLimit(limiter: RateLimiter, failMode: RateLimitFailMode, logger: Logger, key: string, limit: number): Promise<void> {
  let result: RateLimitResult;
  try {
    result = await limiter.hit(key, limit, 60);
  } catch (error) {
    logger.warn({ error, fail_mode: failMode }, 'rate limiter unavailable');
    if (failMode === 'closed') throw limited(60);
    return;
  }
  if (!result.allowed) throw limited(result.retryAfterSeconds);
}
