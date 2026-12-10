import type { LimitsPort } from './ports.ts';

export function createUnlimitedLimits(): LimitsPort {
  return { check: () => Promise.resolve({ allowed: true }) };
}

// A fixed limit for tests and for SUB to replace later (WSP-046: used = active members plus pending invites).
export function createFixedUsersLimit(limit: number): LimitsPort {
  return { check: ({ used, delta }) => Promise.resolve(used + delta > limit ? { allowed: false, limit } : { allowed: true }) };
}
