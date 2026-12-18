import { createCipheriv, createHash, createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import type { RandomSource } from '@gearlivo/domain';

// Everything secret about a link lives in this file: the token, its hash, the sealed copy that rides in the outbox, the OTP code hash and the
// network fingerprint. Nothing here logs, and nothing returns a secret except where the caller must show it once (LNK-001, LNK-010, LNK-033).

const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

/** LNK-001: 32 random bytes from the injected CSPRNG, as 43 URL-safe characters. Not a JWT and it holds no readable data. */
export function newToken(random: RandomSource): { token: string; hash: Buffer } {
  const bytes = Buffer.from(random.bytes(32));
  return { token: bytes.toString('base64url'), hash: hashBytes(bytes) };
}

export function hashBytes(bytes: Uint8Array): Buffer {
  return createHash('sha256').update(bytes).digest();
}

/** Check 2 of LNK-023: exactly 43 characters of the URL-safe alphabet that decode to 32 bytes and encode back to the same text. */
export function tokenHashOf(candidate: string): Buffer | undefined {
  if (!tokenPattern.test(candidate)) return undefined;
  const bytes = Buffer.from(candidate, 'base64url');
  if (bytes.length !== 32 || bytes.toString('base64url') !== candidate) return undefined;
  return hashBytes(bytes);
}

/** LNK-023 check 3: the stored hash is compared in constant time after the lookup; the index hit alone is not the proof. */
export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface LinkKeys {
  seal: Buffer;
  otp: Buffer;
  network: Buffer;
}

export const linkSealKeyBytes = 32;

/** LINK_SEAL_KEY is 32 random bytes, base64. Three independent subkeys are derived so a leak of one use does not weaken another. */
export function parseLinkSealKey(value: string): Buffer {
  const key = Buffer.from(value, 'base64');
  if (key.length !== linkSealKeyBytes) throw new Error(`LINK_SEAL_KEY must be ${String(linkSealKeyBytes)} bytes, base64 encoded`);
  return key;
}

export function deriveLinkKeys(master: Buffer): LinkKeys {
  const derive = (label: string): Buffer => Buffer.from(hkdfSync('sha256', master, Buffer.alloc(0), `gearlivo:link:${label}:v1`, 32));
  return { seal: derive('seal'), otp: derive('otp'), network: derive('network') };
}

export type SealedField = 'url' | 'code';

/**
 * LNK-009, LNK-OQ-10: the outbox payload carries the secret encrypted, never plain. Format v1.<iv>.<ciphertext+tag>, AES-256-GCM, the field name is
 * authenticated so a sealed code cannot be replayed as a sealed URL. The worker opens it with the same master key (apps/worker/src/sealed-secret.ts).
 */
export function sealSecret(keys: LinkKeys, field: SealedField, plaintext: string, random: RandomSource): string {
  const iv = Buffer.from(random.bytes(12));
  const cipher = createCipheriv('aes-256-gcm', keys.seal, iv);
  cipher.setAAD(Buffer.from(`gearlivo:link:v1:${field}`));
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final(), cipher.getAuthTag()]);
  return `v1.${iv.toString('base64url')}.${body.toString('base64url')}`;
}

/** A bare SHA-256 of six digits is reversible in a millisecond, so the code hash is an HMAC under a server key and is bound to its link. */
export function otpHash(keys: LinkKeys, linkId: string, code: string): Buffer {
  return createHmac('sha256', keys.otp).update(`${linkId}:${code}`).digest();
}

/** 6 digits, uniform: values from the top of the 32-bit range that would bias the modulo are redrawn. */
export function newOtpCode(random: RandomSource): string {
  const limit = 4_294_000_000;
  for (;;) {
    const value = Buffer.from(random.bytes(4)).readUInt32BE(0);
    if (value < limit) return String(value % 1_000_000).padStart(6, '0');
  }
}

/** The client address is used only as an HMAC input for counter keys and is never stored or logged (TEL-011). */
export function networkFingerprint(keys: LinkKeys, address: string | undefined): string {
  return createHmac('sha256', keys.network).update(address ?? 'unknown').digest('hex').slice(0, 32);
}

export function fingerprintOfText(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 32);
}

export function tokenFingerprint(keys: LinkKeys, token: string): string {
  return createHmac('sha256', keys.network).update(`token:${token}`).digest('hex').slice(0, 32);
}
