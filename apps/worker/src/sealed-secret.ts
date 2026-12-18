import { createDecipheriv, hkdfSync } from 'node:crypto';

export type SealedField = 'url' | 'code';

// The worker half of the secure-links seal (apps/api/src/modules/links/crypto.ts). Format v1.<iv>.<ciphertext+tag>, AES-256-GCM under a subkey
// derived from LINK_SEAL_KEY, with the field name authenticated. An outbox row never holds a link or a code in the clear (LNK-009, LNK-OQ-10).
// The two halves must agree: test/sealed-secret.test.ts opens a value produced by the API with a fixed key.
export function openSecret(master: Buffer, field: SealedField, sealed: string): string {
  const [version, iv, body] = sealed.split('.');
  if (version !== 'v1' || iv === undefined || body === undefined) throw new Error('Unsupported sealed value');
  const key = Buffer.from(hkdfSync('sha256', master, Buffer.alloc(0), 'gearlivo:link:seal:v1', 32));
  const raw = Buffer.from(body, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAAD(Buffer.from(`gearlivo:link:v1:${field}`));
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([decipher.update(raw.subarray(0, raw.length - 16)), decipher.final()]).toString('utf8');
}
