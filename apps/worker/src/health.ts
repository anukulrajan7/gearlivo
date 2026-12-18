import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type pg from 'pg';

export interface HealthState {
  ready(): boolean;
}

export interface HealthServer {
  listen(port: number): Promise<number>;
  close(): Promise<void>;
}

// /healthz answers 200 only when the queue is started and Postgres answers SELECT 1. It exposes no counts, no ids and no payloads.
export function createHealthServer(pool: pg.Pool, state: HealthState): HealthServer {
  const server: Server = createServer((request, response) => {
    if (request.method !== 'GET' || request.url !== '/healthz') {
      response.writeHead(404).end();
      return;
    }
    const answer = (status: number, body: string) => {
      response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(body);
    };
    if (!state.ready()) {
      answer(503, '{"status":"starting"}');
      return;
    }
    pool.query('SELECT 1').then(
      () => {
        answer(200, '{"status":"ok"}');
      },
      () => {
        answer(503, '{"status":"database_unavailable"}');
      },
    );
  });
  return {
    listen: (port) =>
      new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '0.0.0.0', () => {
          const address = server.address();
          resolve(typeof address === 'object' && address ? address.port : port);
        });
      }),
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
        server.closeAllConnections();
      }),
  };
}
