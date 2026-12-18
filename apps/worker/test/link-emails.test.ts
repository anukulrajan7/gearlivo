import { inject, afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { createSmtpEmail } from '../src/adapters/smtp-email.ts';
import { createLogger } from '../src/logger.ts';
import { LINK_TOPICS, RELAY_TOPICS, createNotificationPort, secretPayloadKeys } from '../src/notifications.ts';
import { relayOutboxRow } from '../src/outbox-relay.ts';
import { appUrl, databaseName, orgA, outboxRow, startFakeSmtp } from './support.ts';
import type { FakeSmtp } from './support.ts';
import pg from 'pg';

const logger = createLogger({ level: 'silent' });
const master = Buffer.alloc(32, 7);
const sealedUrl = 'v1.AwMDAwMDAwMDAwMD.O17Ul8ckPCphOPMg2va9_1pm77EYk3rk9t7CDHYC8Pj8U9EPqvOEWFIHIi8yh3k';
const sealedCode = 'v1.AwMDAwMDAwMDAwMD.YhiT04Eo3ZBKMMfm9v4wRJOfuXfCgw';
const actor = '00000000-0000-4000-8000-0000000000c3';

let db: TestDatabase;
let pool: pg.Pool;
const cleanups: (() => Promise<void>)[] = [];

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  pool = new pg.Pool({ connectionString: appUrl(inject('adminUrl'), await databaseName(db), inject('appPassword')), max: 2 });
});

afterEach(async () => {
  while (cleanups.length > 0) await cleanups.pop()?.();
});

afterAll(async () => {
  await pool.end();
  await db.close();
});

async function smtp(): Promise<FakeSmtp> {
  const server = await startFakeSmtp('accept');
  cleanups.push(() => server.close());
  return server;
}

async function addLinkRow(topic: string, payload: Record<string, unknown>, key: string): Promise<string> {
  return db.withOrg(orgA, async (q) => {
    const { rows } = await q.query<{ id: string }>(
      `INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, gen_random_uuid(), $2, $3, $4::jsonb, $5) RETURNING id`,
      [orgA, actor, topic, JSON.stringify(payload), key],
    );
    return rows[0]?.id ?? '';
  });
}

describe('link emails', () => {
  it('LNK-009: the issued-link email opens the sealed URL, sends the fixed template and removes the sealed value from the row', async () => {
    const server = await smtp();
    const port = createNotificationPort(createSmtpEmail({ host: '127.0.0.1', port: server.port, from: 'no-reply@gearlivo.test' }), { linkSealKey: master });
    const id = await addLinkRow('link.issued.email', { to: 'priya@example.test', orgName: 'Acme Rentals', purpose: 'handover_ack', timezone: 'Asia/Kolkata', expiresAt: '2026-12-21T18:29:59.999Z', sealedUrl }, 'lnk_one');
    expect(JSON.stringify((await outboxRow(db.admin, id)).payload)).not.toContain('https://app.example.com');
    await expect(relayOutboxRow({ pool, port, logger, maxAttempts: 3 }, { orgId: orgA, id })).resolves.toBe('delivered');
    expect(server.mails).toHaveLength(1);
    expect(server.mails[0]?.body).toContain('https://app.example.com/l/TOKEN');
    expect(server.mails[0]?.body).toContain('Acme Rentals');
    expect(server.mails[0]?.body).toContain('your device handover');
    const row = await outboxRow(db.admin, id);
    expect(row.published).toBe(true);
    expect(row.payload).not.toHaveProperty('sealedUrl');
    expect(JSON.stringify(row.payload)).not.toContain('TOKEN');
  });

  it('LNK-017: the code email holds the code and the organization name only, and the sealed code is removed from the row', async () => {
    const server = await smtp();
    const port = createNotificationPort(createSmtpEmail({ host: '127.0.0.1', port: server.port, from: 'no-reply@gearlivo.test' }), { linkSealKey: master });
    const id = await addLinkRow('link.otp.email', { to: 'priya@example.test', orgName: 'Acme Rentals', sealedCode }, 'otp_one');
    await relayOutboxRow({ pool, port, logger, maxAttempts: 3 }, { orgId: orgA, id });
    expect(server.mails[0]?.subject).toBe('Your code for Acme Rentals');
    expect(server.mails[0]?.body).toContain('Your code is 123456.');
    const row = await outboxRow(db.admin, id);
    expect(row.payload).not.toHaveProperty('sealedCode');
  });

  it('LNK-009: without LINK_SEAL_KEY a link row fails and keeps its sealed value, and the topics are registered with their secret keys', async () => {
    const server = await smtp();
    const port = createNotificationPort(createSmtpEmail({ host: '127.0.0.1', port: server.port, from: 'no-reply@gearlivo.test' }));
    const id = await addLinkRow('link.otp.email', { to: 'priya@example.test', orgName: 'Acme Rentals', sealedCode }, 'otp_two');
    await expect(relayOutboxRow({ pool, port, logger, maxAttempts: 3 }, { orgId: orgA, id })).rejects.toThrow('LINK_SEAL_KEY');
    expect(server.mails).toHaveLength(0);
    expect((await outboxRow(db.admin, id)).published).toBe(false);
    for (const topic of LINK_TOPICS) {
      expect(RELAY_TOPICS).toContain(topic);
      expect(secretPayloadKeys[topic]?.length).toBeGreaterThan(0);
    }
  });
});
