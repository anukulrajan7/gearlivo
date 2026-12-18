import { createHash, randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { sweepExpiredUploads, verifyEvidence } from '../src/evidence/verify.ts';
import { createLogger } from '../src/logger.ts';
import { startWorker } from '../src/worker.ts';
import type { RunningWorker } from '../src/worker.ts';
import { startRustfs } from './rustfs.ts';
import type { TestStore } from './rustfs.ts';
import { appUrl, databaseName, orgA, orgB, waitFor } from './support.ts';

const logger = createLogger({ level: 'silent' });
const actor = '00000000-0000-4000-8000-0000000000c3';

let db: TestDatabase;
let store: TestStore;
let url: string;
let pool: pg.Pool;
const assets: Record<string, string> = {};

beforeAll(async () => {
  store = await startRustfs();
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  url = appUrl(inject('adminUrl'), await databaseName(db), inject('appPassword'));
  pool = new pg.Pool({ connectionString: url });
  for (const [index, org] of [orgA, orgB].entries()) {
    const model = await db.admin.query<{ id: string }>(`INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', 'Worker Ev', 'dell|worker ev') RETURNING id`, [org]);
    const unit = await db.admin.query<{ id: string }>(
      `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
       VALUES ($1, $2, $3, $4, $5, $6, 'available', 'A', 'catalog') RETURNING id`,
      [org, model.rows[0]?.id, `GL-70000${String(index)}`, `550000000${String(index)}`, `WEV-${String(index)}`, `WEV${String(index)}`],
    );
    assets[org] = unit.rows[0]?.id ?? '';
  }
}, 240_000);

afterAll(async () => {
  await pool.end();
  await db.close();
  await store.stop();
});

const jpeg = (size: number): Buffer => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(size - 4)]);
const sha = (bytes: Buffer): Buffer => createHash('sha256').update(bytes).digest();

interface Item {
  id: string;
  key: string;
}

// declared: what the client said in createUpload; bytes: what is in storage (undefined: nothing was uploaded).
async function item(org: string, declared: Buffer, bytes: Buffer | undefined, options: { expiresAt?: string; contentType?: string; status?: string } = {}): Promise<Item> {
  const id = randomUUID();
  const key = `org/${org}/evidence/${id}/original`;
  await db.admin.query(
    `INSERT INTO evidence.evidence_item (org_id, id, kind, step, status, asset_id, storage_key, content_type, size_bytes_declared, sha256_declared, captured_at, captured_by, upload_expires_at, command_id)
     VALUES ($1::uuid, $2::uuid, 'photo', 'catalog', $3, $4, $5, $6, $7, $8, now(), $9, $10::timestamptz, gen_random_uuid())`,
    [org, id, options.status ?? 'uploading', assets[org], key, options.contentType ?? 'image/jpeg', declared.length, sha(declared), actor, options.expiresAt ?? '2099-01-01T00:00:00Z'],
  );
  if (bytes) await store.put(key, bytes, options.contentType);
  return { id, key };
}

async function row(id: string): Promise<{ status: string; sha256_computed: Buffer | null; size_bytes_stored: string | null }> {
  const { rows } = await db.admin.query<{ status: string; sha256_computed: Buffer | null; size_bytes_stored: string | null }>(
    'SELECT status, sha256_computed, size_bytes_stored FROM evidence.evidence_item WHERE id = $1',
    [id],
  );
  const found = rows[0];
  if (!found) throw new Error('row missing');
  return found;
}

const deps = () => ({ pool, storage: store.storage, logger });

describe('evidence-verify', () => {
  it('EVD-010: an object whose SHA-256 matches the declared hash becomes stored, with the computed hash and size recorded', async () => {
    const bytes = jpeg(5000);
    const it1 = await item(orgA, bytes, bytes);
    expect(await verifyEvidence(deps(), { orgId: orgA, evidenceId: it1.id })).toBe('stored');
    const after = await row(it1.id);
    expect(after.status).toBe('stored');
    expect(after.sha256_computed?.equals(sha(bytes))).toBe(true);
    expect(after.size_bytes_stored).toBe('5000');
  });

  it('EVD-010: a different SHA-256 (same size) ends integrity_failed and is never stored', async () => {
    const declared = jpeg(3000);
    const it1 = await item(orgA, declared, jpeg(3000));
    expect(await verifyEvidence(deps(), { orgId: orgA, evidenceId: it1.id })).toBe('integrity_failed');
    expect((await row(it1.id)).status).toBe('integrity_failed');
  });

  it('EVD-010: an object that vanished after complete ends integrity_failed', async () => {
    const it1 = await item(orgA, jpeg(100), undefined);
    expect(await verifyEvidence(deps(), { orgId: orgA, evidenceId: it1.id })).toBe('integrity_failed');
  });

  it('EVD-015: a correct hash on bytes that are not an image of the declared type ends invalid_media', async () => {
    const bytes = randomBytes(2000);
    const it1 = await item(orgA, bytes, bytes);
    expect(await verifyEvidence(deps(), { orgId: orgA, evidenceId: it1.id })).toBe('invalid_media');
    expect((await row(it1.id)).status).toBe('invalid_media');
  });

  it('STD-API-32: a repeated job on a finished item changes nothing; a job with the wrong organization finds nothing', async () => {
    const bytes = jpeg(800);
    const it1 = await item(orgA, bytes, bytes);
    expect(await verifyEvidence(deps(), { orgId: orgB, evidenceId: it1.id })).toBe('skipped');
    expect((await row(it1.id)).status).toBe('uploading');
    expect(await verifyEvidence(deps(), { orgId: orgA, evidenceId: it1.id })).toBe('stored');
    expect(await verifyEvidence(deps(), { orgId: orgA, evidenceId: it1.id })).toBe('skipped');
  });

  it('ADR-0010: an evidence.upload_completed outbox row is relayed to the verify queue and the item becomes stored', async () => {
    const bytes = jpeg(1200);
    const it1 = await item(orgA, bytes, bytes);
    const worker: RunningWorker = await startWorker({ databaseUrl: url, port: { deliver: () => Promise.resolve('ignored') }, logger, pollSeconds: 0.3, superviseSeconds: 1, evidenceStorage: store.storage, evidenceSweepSeconds: 3600 });
    try {
      await db.admin.query(
        `INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, gen_random_uuid(), $2, 'evidence.upload_completed', $3::jsonb, $4)`,
        [orgA, actor, JSON.stringify({ evidenceId: it1.id }), `k:${it1.id}`],
      );
      await waitFor('stored', async () => ((await row(it1.id)).status === 'stored' ? true : undefined));
      await waitFor('published', async () => {
        const { rows } = await db.admin.query<{ published_at: Date | null }>(`SELECT published_at FROM platform.outbox WHERE idempotency_key = $1`, [`k:${it1.id}`]);
        return rows[0]?.published_at ? true : undefined;
      });
    } finally {
      await worker.stop();
    }
  });
});

describe('evidence expiry sweep', () => {
  it('EVD-011: uploads past their expiry become upload_expired and the partial object is deleted, in every organization', async () => {
    const a = await item(orgA, jpeg(100), jpeg(100), { expiresAt: '2020-01-01T00:00:00Z' });
    const b = await item(orgB, jpeg(100), undefined, { expiresAt: '2020-01-01T00:00:00Z' });
    const live = await item(orgA, jpeg(100), jpeg(100));
    const done = await item(orgA, jpeg(100), jpeg(100), { expiresAt: '2020-01-01T00:00:00Z', status: 'integrity_failed' });
    expect(await sweepExpiredUploads(deps())).toBe(2);
    expect((await row(a.id)).status).toBe('upload_expired');
    expect((await row(b.id)).status).toBe('upload_expired');
    expect(await store.exists(a.key)).toBe(false);
    expect((await row(live.id)).status).toBe('uploading');
    expect(await store.exists(live.key)).toBe(true);
    expect((await row(done.id)).status).toBe('integrity_failed');
    expect(await sweepExpiredUploads(deps())).toBe(0);
  });

  it('EVD-011: an expired upload with a pending evidence.upload_completed outbox row is left for the verify job', async () => {
    const bytes = jpeg(200);
    const held = await item(orgA, bytes, bytes, { expiresAt: '2020-01-01T00:00:00Z' });
    const sent = await item(orgA, bytes, bytes, { expiresAt: '2020-01-01T00:00:00Z' });
    for (const [it1, published] of [[held, false], [sent, true]] as const) {
      await db.admin.query(
        `INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key, published_at) VALUES ($1, gen_random_uuid(), $2, 'evidence.upload_completed', $3::jsonb, $4, $5)`,
        [orgA, actor, JSON.stringify({ evidenceId: it1.id }), `sweep:${it1.id}`, published ? new Date() : null],
      );
    }
    expect(await sweepExpiredUploads(deps())).toBe(1);
    expect((await row(held.id)).status).toBe('uploading');
    expect(await store.exists(held.key)).toBe(true);
    expect((await row(sent.id)).status).toBe('upload_expired');
  });
});
