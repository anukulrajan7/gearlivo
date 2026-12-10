import { createHash } from 'node:crypto';
import type { Valkey } from 'iovalkey';
import type { AuthConfig } from './config.ts';

export type LimitResult = { allowed: true } | { allowed: false; retryAfterSeconds: number };

const windowSeconds = 3600;

/** WSP-003: at most N code requests per email per hour. Counts unknown emails too, so the answer never leaks which emails exist (WSP-002). */
export function createCodeRequestLimiter(valkey: Valkey, config: AuthConfig) {
  return {
    async hit(email: string): Promise<LimitResult> {
      const key = `gearlivo:auth:code-requests:${createHash('sha256').update(email).digest('hex')}`;
      const count = await valkey.incr(key);
      await valkey.expire(key, windowSeconds, 'NX');
      if (count <= config.codeRequestsPerHour) return { allowed: true };
      const ttl = await valkey.ttl(key);
      return { allowed: false, retryAfterSeconds: ttl > 0 ? ttl : windowSeconds };
    },
  };
}
