import { createServer } from 'node:net';
import type { Server, Socket } from 'node:net';
import type pg from 'pg';
import type { TestDatabase } from '@gearlivo/db/testing';

export const orgA = '00000000-0000-4000-8000-0000000000a1';
export const orgB = '00000000-0000-4000-8000-0000000000b2';
const actor = '00000000-0000-4000-8000-0000000000c3';

export interface CapturedMail {
  from: string;
  to: string;
  messageId: string;
  subject: string;
  body: string;
}

export interface FakeSmtp {
  port: number;
  mails: CapturedMail[];
  connections: number;
  close(): Promise<void>;
}

const crlf = '\r\n';

// A tiny SMTP server for tests. mode 'accept' completes a normal conversation and records the mail; mode 'hang' accepts the TCP connection
// and then says nothing, which keeps the worker inside deliver() with its row lock held.
export async function startFakeSmtp(mode: 'accept' | 'hang'): Promise<FakeSmtp> {
  const mails: CapturedMail[] = [];
  const sockets = new Set<Socket>();
  const state = { connections: 0 };
  const server: Server = createServer((socket) => {
    state.connections += 1;
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => undefined);
    if (mode === 'hang') return;
    socket.setEncoding('utf8');
    let inData = false;
    let data = '';
    let buffer = '';
    let from = '';
    let to = '';
    socket.write(`220 fake${crlf}`);
    socket.on('data', (chunk: string) => {
      buffer += chunk;
      if (inData) {
        if (buffer.endsWith(`${crlf}.${crlf}`)) {
          data += buffer.slice(0, -3);
          buffer = '';
          inData = false;
          const [head = '', ...rest] = data.split(`${crlf}${crlf}`);
          const header = (name: string) => new RegExp(`^${name}: (.*)$`, 'mi').exec(head)?.[1] ?? '';
          mails.push({ from, to, messageId: header('Message-ID'), subject: header('Subject'), body: rest.join(`${crlf}${crlf}`) });
          socket.write(`250 queued${crlf}`);
        }
        return;
      }
      let end = buffer.indexOf(crlf);
      while (end !== -1) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        end = buffer.indexOf(crlf);
        if (line.startsWith('EHLO')) socket.write(`250 fake${crlf}`);
        else if (line.startsWith('MAIL FROM:')) {
          from = line.slice(10);
          socket.write(`250 ok${crlf}`);
        } else if (line.startsWith('RCPT TO:')) {
          to = line.slice(8);
          socket.write(`250 ok${crlf}`);
        } else if (line === 'DATA') {
          inData = true;
          data = '';
          socket.write(`354 go${crlf}`);
          if (buffer !== '') {
            const rest = buffer;
            buffer = '';
            socket.emit('data', rest);
          }
        } else if (line === 'QUIT') {
          socket.end(`221 bye${crlf}`);
        }
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return {
    port,
    mails,
    get connections() {
      return state.connections;
    },
    close: () =>
      new Promise((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => {
          resolve();
        });
      }),
  };
}

export async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  await new Promise<void>((resolve) => server.close(() => {
    resolve();
  }));
  return port;
}

export function appUrl(adminUrl: string, database: string, password: string): string {
  const url = new URL(adminUrl);
  url.pathname = `/${database}`;
  url.username = 'app_user';
  url.password = password;
  return url.toString();
}

export async function databaseName(db: TestDatabase): Promise<string> {
  const { rows } = await db.admin.query<{ current_database: string }>('SELECT current_database()');
  return rows[0]?.current_database ?? '';
}

export async function addOutbox(db: TestDatabase, org: string, key: string, topic = 'member.invite.email', to = 'new.member@example.test'): Promise<string> {
  return db.withOrg(org, async (q) => {
    const { rows } = await q.query<{ id: string }>(
      `INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, gen_random_uuid(), $2, $3, $4::jsonb, $5) RETURNING id`,
      [
        org,
        actor,
        topic,
        JSON.stringify({ inviteId: key, to, role: 'technician', orgName: 'Acme Rentals', inviterName: 'Asha', inviteUrl: `https://app.example.test/invite/secret-${key}` }),
        key,
      ],
    );
    return rows[0]?.id ?? '';
  });
}

export async function waitFor<T>(what: string, probe: () => Promise<T | undefined> | T | undefined, timeoutMs = 20_000): Promise<T> {
  const started = Date.now();
  for (;;) {
    const value = await probe();
    if (value !== undefined) return value;
    if (Date.now() - started > timeoutMs) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

export async function outboxRow(admin: pg.Pool, id: string): Promise<{ published: boolean; attempts: number; payload: Record<string, unknown> }> {
  const { rows } = await admin.query<{ published: boolean; attempts: number; payload: Record<string, unknown> }>(
    'SELECT published_at IS NOT NULL AS published, attempts, payload FROM platform.outbox WHERE id = $1',
    [id],
  );
  const row = rows[0];
  if (!row) throw new Error(`outbox row ${id} not found`);
  return row;
}

// What S2-T6 will write at reserve: the outbox row that asks the worker for a contract PDF (GP-035, GP-036).
export async function addContractOutbox(db: TestDatabase, org: string, rentalId: string, termsVersion: string): Promise<string> {
  return db.withOrg(org, async (q) => {
    const { rows } = await q.query<{ id: string }>(
      `INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, gen_random_uuid(), $2, 'rental.contract.render', $3::jsonb, $4) RETURNING id`,
      [org, actor, JSON.stringify({ rentalId, termsVersion }), `contract:${rentalId}:${termsVersion}`],
    );
    return rows[0]?.id ?? '';
  });
}
