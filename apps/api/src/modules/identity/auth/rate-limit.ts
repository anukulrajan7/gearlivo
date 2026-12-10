import { createHash } from 'node:crypto';
import type { Valkey } from 'iovalkey';
import type { AuthConfig } from './config.ts';

export type LimitResult = { allowed: true } | { allowed: false; retryAfterSeconds: number };

const windowSeconds = 3600;
const valkeyDownRetrySeconds = 60;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

async function hitCounter(valkey: Valkey, key: string, limit: number): Promise<LimitResult> {
  try {
    const count = await valkey.incr(key);
    await valkey.expire(key, windowSeconds, 'NX');
    if (count <= limit) return { allowed: true };
    const ttl = await valkey.ttl(key);
    return { allowed: false, retryAfterSeconds: ttl > 0 ? ttl : windowSeconds };
  } catch {
    // Valkey down: auth endpoints fail closed (STD-API-25, ADR-0008, OPS Appendix B), as a 429 and never a 500.
    return { allowed: false, retryAfterSeconds: valkeyDownRetrySeconds };
  }
}

/** WSP-003, RB-01: at most N code requests per email per hour. Counts unknown emails too, so the answer never leaks which emails exist (WSP-002). */
export function createCodeRequestLimiter(valkey: Valkey, config: AuthConfig) {
  return {
    hit: (email: string): Promise<LimitResult> => hitCounter(valkey, `gearlivo:auth:code-requests:${sha256(email)}`, config.codeRequestsPerHour),
  };
}

export const verifyAttemptsPerHour = 30; // RB-04 (Proposed)

/**
 * RB-04: sign-in verify attempts per client address per hour. The address lives only in this hashed counter key, which expires
 * with the window, and is never logged or stored (TEL-011). With no known address the key falls back to what is being verified.
 */
export function createVerifyLimiter(valkey: Valkey) {
  return {
    hit: (subject: { ip: string | undefined; fallback: string }): Promise<LimitResult> =>
      hitCounter(valkey, `gearlivo:auth:verify:${sha256(subject.ip ?? `subject:${subject.fallback}`)}`, verifyAttemptsPerHour),
  };
}
