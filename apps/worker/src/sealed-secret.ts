import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

export type SealedField = 'url' | 'code';

// The worker half of the secure-links seal (apps/api/src/modules/links/crypto.ts). Format v1.<iv>.<ciphertext+tag>, AES-256-GCM under a subkey
// derived from LINK_SEAL_KEY, with the field name authenticated. An outbox row never holds a link or a code in the clear (LNK-009, LNK-OQ-10).
// The two halves must agree: test/sealed-secret.test.ts opens a value produced by the API with a fixed key.
const sealKeyOf = (master: Buffer): Buffer => Buffer.from(hkdfSync('sha256', master, Buffer.alloc(0), 'gearlivo:link:seal:v1', 32));

/** Same format as the API writes, for the stop link the sender keeps on its job between tries. */
export function sealSecret(master: Buffer, field: SealedField, plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', sealKeyOf(master), iv);
  cipher.setAAD(Buffer.from(`gearlivo:link:v1:${field}`));
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final(), cipher.getAuthTag()]);
  return `v1.${iv.toString('base64url')}.${body.toString('base64url')}`;
}

export function openSecret(master: Buffer, field: SealedField, sealed: string): string {
  const [version, iv, body] = sealed.split('.');
  if (version !== 'v1' || iv === undefined || body === undefined) throw new Error('Unsupported sealed value');
  const raw = Buffer.from(body, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', sealKeyOf(master), Buffer.from(iv, 'base64url'));
  decipher.setAAD(Buffer.from(`gearlivo:link:v1:${field}`));
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([decipher.update(raw.subarray(0, raw.length - 16)), decipher.final()]).toString('utf8');
}
