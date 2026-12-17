import { OpenAPIHono } from '@hono/zod-openapi';
import type pg from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { registerAccountReadRoutes } from '../src/modules/workspace/account-reads.ts';
import type { AppEnv } from '../src/pipeline/context.ts';

describe('WSP-012 invite preview when the client address is unknown', () => {
  it('WSP-012: it logs one warning per process, keeps limiting under one shared bucket, and still answers neutrally', async () => {
    const warn = vi.fn();
    const keys: string[] = [];
    const app = new OpenAPIHono<AppEnv>();
    registerAccountReadRoutes(app, {
      pool: { query: () => Promise.resolve({ rows: [] }) } as unknown as pg.Pool,
      authenticateUser: () => Promise.resolve(null),
      clientIp: () => undefined,
      rateLimiter: {
        hit: (key) => {
          keys.push(key);
          return Promise.resolve({ allowed: true, retryAfterSeconds: 0 });
        },
      },
      logger: { info: vi.fn(), warn, error: vi.fn() },
    });
    for (const token of ['first', 'second']) {
      const res = await app.request(`/account/invites/${token}`);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ valid: false });
    }
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls[0])).toMatch(/TRUST_PROXY/);
    expect(new Set(keys).size).toBe(1);
  });
});
