import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { parseEnv } from '../src/env.ts';
import type { Problem } from '../src/problem.ts';

function appThatThrows(error: unknown, logged: Record<string, unknown>[] = []) {
  const app = createApp({
    logger: {
      info: () => undefined,
      warn: () => undefined,
      error: (entry) => {
        logged.push(entry);
      },
    },
  });
  app.get('/boom', () => {
    throw error;
  });
  return app;
}

describe('createApp', () => {
  it('STD-API-20: an unknown error becomes a 500 problem+json that does not leak the message', async () => {
    const logged: Record<string, unknown>[] = [];
    const res = await appThatThrows(new Error('select * from secrets failed'), logged).request('/boom', { headers: { 'x-request-id': 'req-1' } });
    expect(res.status).toBe(500);
    expect(res.headers.get('content-type')).toBe('application/problem+json');
    const body = (await res.json()) as Problem;
    expect(body).toMatchObject({ status: 500, code: 'INTERNAL', instance: '/boom', request_id: 'req-1' });
    expect(JSON.stringify(body)).not.toContain('secrets');
    expect(logged[0]).toMatchObject({ request_id: 'req-1' });
  });

  it('STD-API-20: a well-formed x-request-id is kept, a UUID too', async () => {
    const uuid = '3f2b8c1e-5d4a-4b6f-9a1c-0e7d2f4a6b8c';
    for (const id of ['req-1.a_B', uuid]) {
      const res = await appThatThrows(new Error('x')).request('/boom', { headers: { 'x-request-id': id } });
      expect(((await res.json()) as Problem).request_id).toBe(id);
    }
  });

  it('STD-API-20: a bad x-request-id is replaced by a fresh UUID in the body and the log', async () => {
    const logged: Record<string, unknown>[] = [];
    const uuidShape = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    for (const bad of ['a'.repeat(200), 'has space', 'semi;colon', 'tab\tinside']) {
      const res = await appThatThrows(new Error('x'), logged).request('/boom', { headers: { 'x-request-id': bad } });
      const id = ((await res.json()) as Problem).request_id;
      expect(id).not.toBe(bad);
      expect(id).toMatch(uuidShape);
    }
    expect(logged.map((l) => l['request_id'])).not.toContain('a'.repeat(200));
  });

  it('STD-API-22: an unknown route is a 404 problem+json', async () => {
    const res = await createApp().request('/nope');
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toBe('application/problem+json');
    expect(((await res.json()) as Problem).code).toBe('NOT_FOUND');
  });

  it('GET /health answers 200', async () => {
    const res = await createApp().request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });
});

describe('parseEnv', () => {
  const valid = { DATABASE_URL: 'postgres://app_user:x@localhost:5432/db', VALKEY_URL: 'redis://localhost:6379' };
  const s3 = { S3_ENDPOINT: 'https://acct.r2.cloudflarestorage.com', S3_BUCKET: 'gearlivo', S3_ACCESS_KEY: 'key', S3_SECRET_KEY: 'secret' };

  it('applies defaults', () => {
    expect(parseEnv(valid)).toMatchObject({ PORT: 3000, NODE_ENV: 'development', LOG_LEVEL: 'info' });
  });

  it('TRUST_PROXY is off by default and parses true or false only', () => {
    expect(parseEnv(valid)).toMatchObject({ TRUST_PROXY: false, TRUST_PROXY_HOPS: 1 });
    expect(parseEnv({ ...valid, TRUST_PROXY: 'true', TRUST_PROXY_HOPS: '2' })).toMatchObject({ TRUST_PROXY: true, TRUST_PROXY_HOPS: 2 });
    expect(() => parseEnv({ ...valid, TRUST_PROXY: 'yes' })).toThrow(/TRUST_PROXY/);
  });

  it('WEB_ORIGINS in production accepts https origins only, and development may use http', () => {
    const production = { ...valid, NODE_ENV: 'production', ...s3, LINK_SEAL_KEY: Buffer.alloc(32, 7).toString('base64') };
    expect(parseEnv({ ...production, WEB_ORIGINS: 'https://app.example.com' }).WEB_ORIGINS).toEqual(['https://app.example.com']);
    expect(parseEnv({ ...production }).WEB_ORIGINS).toEqual([]);
    expect(() => parseEnv({ ...production, WEB_ORIGINS: 'http://localhost:5173' })).toThrow(/WEB_ORIGINS/);
    expect(() => parseEnv({ ...production, WEB_ORIGINS: 'https://app.example.com,http://app.example.com' })).toThrow(/WEB_ORIGINS/);
    expect(parseEnv({ ...valid, WEB_ORIGINS: 'http://localhost:5173' }).WEB_ORIGINS).toEqual(['http://localhost:5173']);
  });

  it('EVD-013: production refuses to start without all four S3 variables; development may leave them unset', () => {
    // LINK_SEAL_KEY is supplied so only the S3 rule is under test (LNK-009 has its own test).
    const production = { ...valid, NODE_ENV: 'production', WEB_ORIGINS: 'https://app.example.com', LINK_SEAL_KEY: Buffer.alloc(32, 7).toString('base64') };
    expect(parseEnv({ ...production, ...s3 }).S3_BUCKET).toBe('gearlivo');
    expect(() => parseEnv(production)).toThrow(/S3_ENDPOINT/);
    expect(() => parseEnv({ ...production, ...s3, S3_SECRET_KEY: undefined })).toThrow(/S3_ENDPOINT/);
    expect(parseEnv(valid).S3_BUCKET).toBeUndefined();
  });

  it('INVITE_LINK_BASE defaults to the local invite page and must be a URL', () => {
    expect(parseEnv(valid).INVITE_LINK_BASE).toBe('http://localhost:3000/invite');
    expect(parseEnv({ ...valid, INVITE_LINK_BASE: 'https://app.example.com/invite' }).INVITE_LINK_BASE).toBe('https://app.example.com/invite');
    expect(() => parseEnv({ ...valid, INVITE_LINK_BASE: 'nope' })).toThrow(/INVITE_LINK_BASE/);
  });

  it('names the bad field without echoing its value', () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: 'not-a-url-secret' })).toThrow(/DATABASE_URL/);
    expect(() => parseEnv({ ...valid, DATABASE_URL: 'not-a-url-secret' })).not.toThrow(/secret/);
  });
});
