import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/env.ts';

const base = { DATABASE_URL: 'postgres://u:p@localhost:5432/db', VALKEY_URL: 'redis://localhost:6379' };
const key = randomBytes(32).toString('base64');

describe('link environment', () => {
  it('LNK-009: LINK_SEAL_KEY is optional outside production, defaults the link base URL, and must decode to 32 bytes when set', () => {
    expect(parseEnv(base).LINK_SEAL_KEY).toBeUndefined();
    expect(parseEnv(base).LINK_BASE_URL).toBe('http://localhost:5173/l');
    expect(parseEnv({ ...base, LINK_SEAL_KEY: key }).LINK_SEAL_KEY).toBe(key);
    expect(() => parseEnv({ ...base, LINK_SEAL_KEY: randomBytes(16).toString('base64') })).toThrow('LINK_SEAL_KEY');
    expect(() => parseEnv({ ...base, LINK_SEAL_KEY: 'not base64 at all' })).toThrow('LINK_SEAL_KEY');
  });

  it('LNK-009: production refuses to start without LINK_SEAL_KEY', () => {
    // S3 variables are supplied so only the seal-key rule is under test (EVD-013 has its own test).
    const s3 = { S3_ENDPOINT: 'https://acct.r2.cloudflarestorage.com', S3_BUCKET: 'gearlivo', S3_ACCESS_KEY: 'key', S3_SECRET_KEY: 'secret' };
    const production = { ...base, ...s3, NODE_ENV: 'production', WEB_COOKIE_SECURE: 'true', WEB_ORIGINS: 'https://app.example.com' };
    expect(() => parseEnv(production)).toThrow('LINK_SEAL_KEY');
    expect(parseEnv({ ...production, LINK_SEAL_KEY: key }).LINK_SEAL_KEY).toBe(key);
  });
});
