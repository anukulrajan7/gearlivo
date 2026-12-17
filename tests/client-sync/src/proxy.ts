import { createServer } from 'node:http';
import type { IncomingMessage, Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Scripted {
  // Omitted: the call goes to the real API at once and the answer is held for delayMs, so the server commits while the client still waits.
  readonly status?: number;
  readonly retryAfterSeconds?: number;
  readonly delayMs?: number;
}

export interface Seen {
  readonly method: string;
  readonly path: string;
  readonly status: number;
  readonly at: number;
}

export interface FlakyProxy {
  readonly url: string;
  // The next calls to POST /v1/commands/batch are answered with these, in order, then the proxy passes through again.
  script(answers: readonly Scripted[]): void;
  readonly seen: Seen[];
  close(): Promise<void>;
}

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

const hopHeaders = new Set(['host', 'connection', 'content-length', 'transfer-encoding']);

// A tiny stand-in for a flaky network or a busy server: answers scripted statuses in front of the real API.
export async function startFlakyProxy(targetUrl: string): Promise<FlakyProxy> {
  let answers: Scripted[] = [];
  const seen: Seen[] = [];
  const server: Server = createServer((request, response) => {
    void (async () => {
      const method = request.method ?? 'GET';
      const url = request.url ?? '/';
      const body = await readBody(request);
      const scripted = method === 'POST' && url === '/v1/commands/batch' ? answers.shift() : undefined;
      if (scripted?.status !== undefined) {
        if (scripted.delayMs) await new Promise((resolve) => setTimeout(resolve, scripted.delayMs));
        seen.push({ method, path: url, status: scripted.status, at: Date.now() });
        response.writeHead(scripted.status, {
          'content-type': 'application/problem+json',
          ...(scripted.retryAfterSeconds === undefined ? {} : { 'retry-after': String(scripted.retryAfterSeconds) }),
        });
        response.end(JSON.stringify({ code: 'SCRIPTED', status: scripted.status }));
        return;
      }
      const headers: Record<string, string> = {};
      for (const [name, value] of Object.entries(request.headers)) {
        if (!hopHeaders.has(name) && typeof value === 'string') headers[name] = value;
      }
      const upstream = await fetch(`${targetUrl}${url}`, { method, headers, ...(body.length > 0 ? { body } : {}) });
      const answer = Buffer.from(await upstream.arrayBuffer());
      if (scripted?.delayMs) await new Promise((resolve) => setTimeout(resolve, scripted.delayMs));
      seen.push({ method, path: url, status: upstream.status, at: Date.now() });
      const forwarded: Record<string, string> = {};
      upstream.headers.forEach((value, name) => {
        if (!hopHeaders.has(name) && name !== 'content-encoding') forwarded[name] = value;
      });
      response.writeHead(upstream.status, forwarded);
      response.end(answer);
    })().catch(() => {
      response.writeHead(502);
      response.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
    script(next) {
      answers = [...next];
    },
    seen,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
        server.closeAllConnections();
      }),
  };
}
