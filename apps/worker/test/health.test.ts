import { describe, expect, it } from 'vitest';
import pg from 'pg';
import { createHealthServer } from '../src/health.ts';

describe('worker health endpoint', () => {
  it('STD-API-42: /healthz answers 503 while starting, 503 when Postgres is down, and 404 elsewhere', async () => {
    const pool = new pg.Pool({ connectionString: 'postgres://nobody@127.0.0.1:1/none', max: 1, connectionTimeoutMillis: 500 });
    let ready = false;
    const server = createHealthServer(pool, { ready: () => ready });
    const port = await server.listen(0);
    try {
      expect((await fetch(`http://127.0.0.1:${String(port)}/healthz`)).status).toBe(503);
      ready = true;
      const down = await fetch(`http://127.0.0.1:${String(port)}/healthz`);
      expect(down.status).toBe(503);
      expect(await down.json()).toEqual({ status: 'database_unavailable' });
      expect((await fetch(`http://127.0.0.1:${String(port)}/other`)).status).toBe(404);
      expect((await fetch(`http://127.0.0.1:${String(port)}/healthz`, { method: 'POST' })).status).toBe(404);
    } finally {
      await server.close();
      await pool.end();
    }
  });
});
