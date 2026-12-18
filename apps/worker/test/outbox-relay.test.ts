import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inject, afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { PgBoss } from 'pg-boss';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { createSmtpEmail } from '../src/adapters/smtp-email.ts';
import { createLogger } from '../src/logger.ts';
import { createNotificationPort } from '../src/notifications.ts';
import { outboxRelayQueue, outboxRelayQueueOptions, relayOutboxRow } from '../src/outbox-relay.ts';
import type { NotificationPort } from '../src/ports.ts';
import { startWorker } from '../src/worker.ts';
import type { RunningWorker } from '../src/worker.ts';
import { addOutbox, appUrl, databaseName, freePort, orgA, orgB, outboxRow, startFakeSmtp, waitFor } from './support.ts';
import type { FakeSmtp } from './support.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const workerRoot = path.resolve(here, '..');
const logger = createLogger({ level: 'silent' });

let db: TestDatabase;
let url: string;
const cleanups: (() => Promise<void>)[] = [];

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  url = appUrl(inject('adminUrl'), await databaseName(db), inject('appPassword'));
});

afterEach(async () => {
  while (cleanups.length > 0) await cleanups.pop()?.();
  await db.admin.query(`UPDATE platform.outbox SET published_at = now() WHERE published_at IS NULL`);
});

afterAll(async () => {
  await db.close();
});

async function smtp(mode: 'accept' | 'hang' = 'accept'): Promise<FakeSmtp> {
  const server = await startFakeSmtp(mode);
  cleanups.push(() => server.close());
  return server;
}

async function worker(port: NotificationPort, extra: Partial<Parameters<typeof startWorker>[0]> = {}): Promise<RunningWorker> {
  const running = await startWorker({ databaseUrl: url, port, logger, pollSeconds: 0.3, superviseSeconds: 1, jobExpireSeconds: 3, ...extra });
  cleanups.push(() => running.stop());
  return running;
}

const emailPort = (server: FakeSmtp) => createNotificationPort(createSmtpEmail({ host: '127.0.0.1', port: server.port, from: 'no-reply@gearlivo.test' }));

describe('outbox relay', () => {
  it('ADR-0010: a committed outbox row is delivered once, marked published, and the invite URL is removed from the row', async () => {
    const server = await smtp();
    await worker(emailPort(server));
    const id = await addOutbox(db, orgA, 'inv-1');
    await waitFor('the mail', () => (server.mails.length > 0 ? true : undefined));
    await waitFor('published', async () => ((await outboxRow(db.admin, id)).published ? true : undefined));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(server.mails).toHaveLength(1);
    expect(server.mails[0]).toMatchObject({ to: '<new.member@example.test>', messageId: `<outbox-${id}@gearlivo.local>` });
    expect(server.mails[0]?.body).toContain('https://app.example.test/invite/secret-inv-1');
    const row = await outboxRow(db.admin, id);
    expect(row.payload).not.toHaveProperty('inviteUrl');
    expect(row.payload).toHaveProperty('inviteId', 'inv-1');
  });

  it('GP-034: a notice row is relayed through the email port, marked published and keeps its payload', async () => {
    const server = await smtp();
    await worker(emailPort(server));
    const id = await db.withOrg(orgA, async (q) => {
      const { rows } = await q.query<{ id: string }>(
        `INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, gen_random_uuid(), gen_random_uuid(), 'notice.return_received.email', $2::jsonb, 'notice:t:return') RETURNING id`,
        [orgA, JSON.stringify({ to: 'billing@acme.test', orgName: 'Acme', customerName: 'Acme Infra', rentalRefInterim: 'R-1A2B3C4D', startOn: '2027-03-01', endOn: '2027-03-03', lineCount: 1 })],
      );
      return rows[0]?.id ?? '';
    });
    await waitFor('the notice mail', () => (server.mails.length > 0 ? true : undefined));
    await waitFor('published', async () => ((await outboxRow(db.admin, id)).published ? true : undefined));
    expect(server.mails[0]).toMatchObject({ to: '<billing@acme.test>', subject: 'Acme: return recorded for rental R-1A2B3C4D' });
  });

  it('ADR-0010: rows of two organizations are both relayed, each under its own organization', async () => {
    const server = await smtp();
    await worker(emailPort(server));
    await addOutbox(db, orgA, 'inv-a2', 'member.invite.email', 'a@example.test');
    await addOutbox(db, orgB, 'inv-b2', 'member.invite.email', 'b@example.test');
    await waitFor('two mails', () => (server.mails.length >= 2 ? true : undefined));
    expect(server.mails.map((m) => m.to).sort()).toEqual(['<a@example.test>', '<b@example.test>']);
  });

  it('ADR-0010: a rolled-back business transaction sends nothing', async () => {
    const server = await smtp();
    const running = await worker(emailPort(server));
    const client = await db.app.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.org_id', $1, true)`, [orgA]);
      await client.query(
        `INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, gen_random_uuid(), gen_random_uuid(), 'member.invite.email', '{"to":"ghost@example.test"}'::jsonb, 'ghost')`,
        [orgA],
      );
      await running.tick();
      await new Promise((resolve) => setTimeout(resolve, 1000));
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
    await running.tick();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(server.mails).toHaveLength(0);
    expect(server.connections).toBe(0);
  });

  it('STD-API-32: two workers on one queue deliver each of five rows exactly once', async () => {
    const server = await smtp();
    await worker(emailPort(server));
    await worker(emailPort(server));
    for (let i = 0; i < 5; i += 1) await addOutbox(db, orgA, `many-${String(i)}`, 'member.invite.email', `m${String(i)}@example.test`);
    await waitFor('five mails', () => (server.mails.length >= 5 ? true : undefined));
    await new Promise((resolve) => setTimeout(resolve, 2000));
    expect(server.mails).toHaveLength(5);
    expect(new Set(server.mails.map((m) => m.messageId)).size).toBe(5);
  });

  it('STD-API-32: the job key is the outbox row, so a second send for the same row is not queued twice', async () => {
    const boss = new PgBoss({ connectionString: url, schema: 'pgboss', createSchema: false });
    boss.on('error', () => undefined);
    await boss.start();
    cleanups.push(() => boss.stop({ graceful: false }));
    await boss.createQueue(outboxRelayQueue, outboxRelayQueueOptions(3, 10));
    const key = `${orgA}:00000000-0000-4000-8000-0000000000f1`;
    const first = await boss.send(outboxRelayQueue, { orgId: orgA, id: '00000000-0000-4000-8000-0000000000f1' }, { singletonKey: key });
    const second = await boss.send(outboxRelayQueue, { orgId: orgA, id: '00000000-0000-4000-8000-0000000000f1' }, { singletonKey: key });
    expect(first).not.toBeNull();
    expect(second).toBeNull();
    await boss.deleteQueuedJobs(outboxRelayQueue);
  });

  it('STD-API-42: a running worker answers /healthz with 200 and stops answering after stop()', async () => {
    const server = await smtp();
    const running = await startWorker({ databaseUrl: url, port: emailPort(server), logger, healthPort: 0, pollSeconds: 1 });
    const port = running.healthPort ?? 0;
    expect(port).toBeGreaterThan(0);
    const response = await fetch(`http://127.0.0.1:${String(port)}/healthz`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
    await running.stop();
    await expect(fetch(`http://127.0.0.1:${String(port)}/healthz`)).rejects.toThrow();
  });

  it('CMD-009: a topic with no consumer is left pending and not polled, and the relay sends nothing for it', async () => {
    const server = await smtp();
    const running = await worker(emailPort(server));
    const id = await addOutbox(db, orgA, 'evt-1', 'asset.created');
    const mail = await addOutbox(db, orgA, 'inv-next');
    await waitFor('the email row', async () => ((await outboxRow(db.admin, mail)).published ? true : undefined));
    await running.tick();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const row = await outboxRow(db.admin, id);
    expect(row).toMatchObject({ published: false, attempts: 0 });
    expect(server.mails).toHaveLength(1);
    const { rows } = await db.admin.query<{ n: string }>(`SELECT count(*) AS n FROM pgboss.job WHERE name = $1 AND data->>'id' = $2`, [outboxRelayQueue, id]);
    expect(rows[0]?.n).toBe('0');
  });

  it('CMD-009: email topics stay pending while no email sender is configured', async () => {
    const server = await smtp();
    const running = await worker(emailPort(server), { relayEmail: false });
    const email = await addOutbox(db, orgA, 'inv-hold');
    await running.tick();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect((await outboxRow(db.admin, email)).published).toBe(false);
    expect(server.mails).toHaveLength(0);
    expect(server.connections).toBe(0);
  });

  it('ADR-0010: a failing sender counts attempts, the row stays unpublished, and it is dropped from polling at the limit', async () => {
    let calls = 0;
    const failing: NotificationPort = {
      deliver: () => {
        calls += 1;
        return Promise.reject(new Error('provider down'));
      },
    };
    await worker(failing, { maxAttempts: 2 });
    const id = await addOutbox(db, orgA, 'inv-fail');
    await waitFor('two counted attempts', async () => ((await outboxRow(db.admin, id)).attempts >= 2 ? true : undefined), 30_000);
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const row = await outboxRow(db.admin, id);
    expect(row.published).toBe(false);
    expect(row.attempts).toBe(2);
    expect(calls).toBe(2);
  }, 60_000);

  it('STD-API-32: a job queued for a row that reached the attempts cap is abandoned with zero provider calls', async () => {
    let calls = 0;
    const counting: NotificationPort = {
      deliver: () => {
        calls += 1;
        return Promise.resolve('delivered');
      },
    };
    const id = await addOutbox(db, orgA, 'inv-capped');
    await db.admin.query('UPDATE platform.outbox SET attempts = 3 WHERE id = $1', [id]);

    const direct = new pg.Pool({ connectionString: url, max: 1 });
    cleanups.push(() => direct.end());
    const outcome = await relayOutboxRow({ pool: direct, port: counting, logger, maxAttempts: 3 }, { orgId: orgA, id });
    expect(outcome).toBe('abandoned');

    await worker(counting, { maxAttempts: 3 });
    const boss = new PgBoss({ connectionString: url, schema: 'pgboss', createSchema: false });
    boss.on('error', () => undefined);
    await boss.start();
    cleanups.push(() => boss.stop({ graceful: false }));
    const jobId = await boss.send(outboxRelayQueue, { orgId: orgA, id });
    await waitFor(
      'the capped job to complete',
      async () => {
        const { rows } = await db.admin.query<{ state: string }>(`SELECT state FROM pgboss.job WHERE id = $1`, [jobId]);
        return rows[0]?.state === 'completed' ? true : undefined;
      },
      30_000,
    );
    expect(calls).toBe(0);
    expect(await outboxRow(db.admin, id)).toMatchObject({ published: false, attempts: 3 });
  });

  it('ADR-0010: a worker killed after claiming a row loses nothing and the job completes exactly once after a restart', async () => {
    const hang = await smtp('hang');
    const good = await smtp('accept');
    const childPort = await freePort();
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
      cwd: workerRoot,
      env: {
        PATH: process.env['PATH'] ?? '',
        NODE_ENV: 'test',
        DATABASE_URL: url,
        MAIL_SINK: 'mailpit',
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(hang.port),
        PORT: String(childPort),
        RELAY_POLL_SECONDS: '0.3',
        SUPERVISE_SECONDS: '1',
        JOB_EXPIRE_SECONDS: '3',
        LOG_LEVEL: 'error',
      },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    cleanups.push(() => {
      child.kill('SIGKILL');
      return Promise.resolve();
    });

    await waitFor('the child to be healthy', async () => {
      const response = await fetch(`http://127.0.0.1:${String(childPort)}/healthz`).catch(() => undefined);
      return response?.ok ? true : undefined;
    }, 60_000);

    const id = await addOutbox(db, orgA, 'crash-1');
    await waitFor('the child to claim the row and start sending', () => (hang.connections > 0 ? true : undefined));
    const locked = await db.admin.query(`SELECT 1 FROM platform.outbox WHERE id = $1 FOR UPDATE SKIP LOCKED`, [id]);
    expect(locked.rowCount, 'the row is locked by the claiming transaction').toBe(0);

    child.kill('SIGKILL');
    await new Promise((resolve) => child.once('exit', resolve));
    expect((await outboxRow(db.admin, id)).published).toBe(false);

    await worker(emailPort(good));
    await waitFor('the restarted worker to deliver', () => (good.mails.length > 0 ? true : undefined));
    await waitFor('published', async () => ((await outboxRow(db.admin, id)).published ? true : undefined));

    const check = new pg.Pool({ connectionString: url, max: 1 });
    cleanups.push(() => check.end());
    await waitFor(
      'the abandoned job to expire and settle',
      async () => {
        const { rows } = await check.query<{ state: string }>(`SELECT state FROM pgboss.job WHERE name = $1`, [outboxRelayQueue]);
        return rows.length >= 2 && rows.every((r) => r.state === 'completed') ? true : undefined;
      },
      40_000,
    );
    expect(good.mails).toHaveLength(1);
    expect(hang.mails).toHaveLength(0);
    expect((await outboxRow(db.admin, id)).attempts).toBe(0);
  }, 120_000);

  it('STD-API-42: SIGTERM stops the worker cleanly with exit code 0 and closes the health port', async () => {
    const good = await smtp('accept');
    const childPort = await freePort();
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
      cwd: workerRoot,
      env: { PATH: process.env['PATH'] ?? '', NODE_ENV: 'test', DATABASE_URL: url, MAIL_SINK: 'mailpit', SMTP_HOST: '127.0.0.1', SMTP_PORT: String(good.port), PORT: String(childPort), LOG_LEVEL: 'error' },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    cleanups.push(() => {
      child.kill('SIGKILL');
      return Promise.resolve();
    });
    await waitFor('the child to be healthy', async () => {
      const response = await fetch(`http://127.0.0.1:${String(childPort)}/healthz`).catch(() => undefined);
      return response?.ok ? true : undefined;
    }, 60_000);
    const exit = new Promise<number | null>((resolve) => child.once('exit', (code) => {
      resolve(code);
    }));
    child.kill('SIGTERM');
    expect(await exit).toBe(0);
    await expect(fetch(`http://127.0.0.1:${String(childPort)}/healthz`)).rejects.toThrow();
  }, 90_000);
});
