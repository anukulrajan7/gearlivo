import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { parseEnv } from '../src/env.ts';

const base = { DATABASE_URL: 'postgres://u:p@localhost:5432/db', VALKEY_URL: 'redis://localhost:6379' };

describe('SHL-OQ-03 GET /client-config', () => {
  it('SHL-OQ-03: it is public, shaped as min_app_version per platform, safe by default and cacheable', async () => {
    const res = await createApp().request('/client-config');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ min_app_version: { android: '0.0.0', ios: '0.0.0', web: '0.0.0' } });
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('SHL-OQ-03: the versions come from the configured values', async () => {
    const res = await createApp({ clientConfig: { min_app_version: { android: '1.2.0', ios: '1.0.0', web: '2.0.0' } } }).request('/client-config');
    expect(await res.json()).toEqual({ min_app_version: { android: '1.2.0', ios: '1.0.0', web: '2.0.0' } });
  });

  it('STD-TEST-26: it answers without any credential, so there is no 401 or 403 path, and a POST is refused', async () => {
    expect((await createApp().request('/client-config', { method: 'POST' })).status).toBe(404);
  });

  it('STD-SEC-06: env defaults are 0.0.0, a bad version is named and not echoed', () => {
    expect(parseEnv(base).MIN_APP_VERSION_ANDROID).toBe('0.0.0');
    expect(parseEnv({ ...base, MIN_APP_VERSION_IOS: '1.4.2' }).MIN_APP_VERSION_IOS).toBe('1.4.2');
    expect(() => parseEnv({ ...base, MIN_APP_VERSION_WEB: 'latest-secret' })).toThrow(/MIN_APP_VERSION_WEB/);
    expect(() => parseEnv({ ...base, MIN_APP_VERSION_WEB: 'latest-secret' })).not.toThrow(/latest-secret/);
  });
});

describe('STD-API-41 env for the web client and the mail sink', () => {
  it('CMT-055: WEB_ORIGINS is a comma list of bare origins, empty by default', () => {
    expect(parseEnv(base).WEB_ORIGINS).toEqual([]);
    expect(parseEnv({ ...base, WEB_ORIGINS: 'https://app.example.com, http://localhost:5173' }).WEB_ORIGINS).toEqual(['https://app.example.com', 'http://localhost:5173']);
    expect(() => parseEnv({ ...base, WEB_ORIGINS: 'https://app.example.com/path' })).toThrow(/WEB_ORIGINS/);
    expect(() => parseEnv({ ...base, WEB_ORIGINS: '*' })).toThrow(/WEB_ORIGINS/);
  });

  it('CMT-055: the cookie is Secure by default, and Secure cannot be turned off in production', () => {
    expect(parseEnv(base).WEB_COOKIE_SECURE).toBe(true);
    expect(parseEnv({ ...base, WEB_COOKIE_SECURE: 'false' }).WEB_COOKIE_SECURE).toBe(false);
    expect(() => parseEnv({ ...base, NODE_ENV: 'production', WEB_COOKIE_SECURE: 'false' })).toThrow(/WEB_COOKIE_SECURE/);
  });

  it('WSP-001: the Mailpit sink refuses to start in production', () => {
    expect(parseEnv({ ...base, MAIL_SINK: 'mailpit' }).MAIL_SINK).toBe('mailpit');
    expect(() => parseEnv({ ...base, NODE_ENV: 'production', MAIL_SINK: 'mailpit' })).toThrow(/MAIL_SINK/);
  });
});
