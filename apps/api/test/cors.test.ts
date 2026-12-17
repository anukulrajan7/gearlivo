import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';

const origin = 'https://app.example.test';

const app = (origins: readonly string[]) => createApp({ corsOrigins: origins });

describe('CORS for the web client', () => {
  it('CMT-055: a listed origin gets its own origin echoed with credentials, never a wildcard', async () => {
    const res = await app([origin]).request('/health', { headers: { origin } });
    expect(res.headers.get('access-control-allow-origin')).toBe(origin);
    expect(res.headers.get('access-control-allow-credentials')).toBe('true');
    expect(res.headers.get('vary')).toContain('Origin');
  });

  it('CMT-055: an unlisted origin gets no CORS headers, and no credentials header either', async () => {
    const res = await app([origin]).request('/health', { headers: { origin: 'https://evil.example' } });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(res.headers.get('access-control-allow-credentials')).toBeNull();
  });

  it('CMT-055: with no WEB_ORIGINS no origin is allowed', async () => {
    const res = await app([]).request('/health', { headers: { origin } });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('CMT-055: the preflight for a listed origin allows credentials, and the one for an unlisted origin allows nothing', async () => {
    const preflight = (from: string) =>
      Promise.resolve(app([origin]).request('/auth/token', { method: 'OPTIONS', headers: { origin: from, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } }));
    const ok = await preflight(origin);
    expect(ok.status).toBe(204);
    expect(ok.headers.get('access-control-allow-origin')).toBe(origin);
    expect(ok.headers.get('access-control-allow-credentials')).toBe('true');
    const bad = await preflight('https://evil.example');
    expect(bad.headers.get('access-control-allow-origin')).toBeNull();
    expect(bad.headers.get('access-control-allow-credentials')).toBeNull();
  });

  it('CMT-055: the preflight allows x-app-version, which the web SDK sends on every request', async () => {
    const res = await app([origin]).request('/client-config', {
      method: 'OPTIONS',
      headers: { origin, 'access-control-request-method': 'GET', 'access-control-request-headers': 'x-app-version,authorization,content-type' },
    });
    const allowed = (res.headers.get('access-control-allow-headers') ?? '').toLowerCase().split(',').map((name) => name.trim());
    expect(allowed).toEqual(expect.arrayContaining(['x-app-version', 'authorization', 'content-type']));
  });

  it('CMT-038: a cross-origin response exposes Date and Retry-After so the browser SDK can read the clock offset and backoff', async () => {
    const res = await app([origin]).request('/health', { headers: { origin } });
    const exposed = (res.headers.get('access-control-expose-headers') ?? '').toLowerCase().split(',').map((name) => name.trim());
    expect(exposed).toEqual(expect.arrayContaining(['date', 'retry-after']));
  });
});
