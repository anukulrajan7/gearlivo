import { createHash, randomBytes } from 'node:crypto';

// Security standard: 32 random bytes in the URL, only the SHA-256 hash is stored.
export function newInviteToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashInviteToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export const inviteLifetimeMs = 7 * 24 * 3_600_000;
export const maxInviteResends = 3;
