import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/env.ts';

describe('worker environment', () => {
  it('STD-API-41: DATABASE_URL is required and defaults are applied', () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
    const env = parseEnv({ DATABASE_URL: 'postgres://app_user:pw@localhost:15432/gearlivo' });
    expect(env).toMatchObject({ PORT: 3100, MAIL_SINK: 'none', RELAY_MAX_ATTEMPTS: 10, WORKER_STOP_TIMEOUT_MS: 15_000 });
    expect(() => parseEnv({ DATABASE_URL: 'postgres://u:p@h/db', WORKER_STOP_TIMEOUT_MS: '5' })).toThrow(/WORKER_STOP_TIMEOUT_MS/);
  });

  it('ADR-0010: the Mailpit sink is refused in production', () => {
    expect(() => parseEnv({ DATABASE_URL: 'postgres://u:p@h/db', NODE_ENV: 'production', MAIL_SINK: 'mailpit' })).toThrow(/MAIL_SINK/);
    expect(parseEnv({ DATABASE_URL: 'postgres://u:p@h/db', NODE_ENV: 'development', MAIL_SINK: 'mailpit' }).MAIL_SINK).toBe('mailpit');
  });
});
