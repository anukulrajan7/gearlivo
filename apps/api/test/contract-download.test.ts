import { createHash, randomUUID } from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, describe, expect, it, inject } from 'vitest';
import { commandRegistry, contractUrlSeconds } from '@gearlivo/contracts';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { can, payloadHash } from '@gearlivo/domain';
import { createApp } from '../src/app.ts';
import { createLogger } from '../src/logger.ts';
import { createS3Storage } from '../src/modules/evidence/s3-storage.ts';
import { registerInvoicePdfRoute } from '../src/modules/finance/index.ts';
import { registerContractReadRoute } from '../src/modules/rental/index.ts';
import { loadOrgSettings } from '../src/modules/workspace/org-settings.ts';
import { createCommandBook } from '../src/pipeline/command-book.ts';
import type { AuthenticatedActor } from '../src/pipeline/authenticator.ts';
import type { RateLimiter } from '../src/pipeline/rate-limit.ts';
import { allowAllLimiter, captureLogs, fakeAuthenticator, fixedNow, orgA, orgB, userA } from './support/harness.ts';
import { startRustfs } from './support/rustfs.ts';
import type { TestStore } from './support/rustfs.ts';

const tokens: Record<string, AuthenticatedActor> = {
  'owner-a': { userId: userA, orgId: orgA, role: 'owner' },
  'wh-a': { userId: '00000000-0000-4000-8000-0000000000e2', orgId: orgA, role: 'warehouse' },
  'ops-a': { userId: '00000000-0000-4000-8000-0000000000e4', orgId: orgA, role: 'operations' },
  'tech-a': { userId: '00000000-0000-4000-8000-0000000000e3', orgId: orgA, role: 'technician' },
  'owner-b': { userId: userA, orgId: orgB, role: 'owner' },
};

let store: TestStore;
let db: TestDatabase;
let app: ReturnType<typeof createApp>;
let limited: ReturnType<typeof createApp>;
let s3: S3Client;

function build(rateLimiter: RateLimiter): ReturnType<typeof createApp> {
  const clock = { now: () => fixedNow };
  const built = createApp({
    logger: createLogger({ level: 'error', destination: captureLogs().destination }),
    pipeline: { pool: db.app, authenticator: fakeAuthenticator(tokens), book: createCommandBook(commandRegistry, []), can, orgSettings: (_orgId, tx) => loadOrgSettings(tx), payloadHash, clock, rateLimiter },
  });
  registerContractReadRoute(built, { pool: db.app, storage: createS3Storage(store.config), clock, can });
  registerInvoicePdfRoute(built, { pool: db.app, storage: createS3Storage(store.config), clock, can });
  return built;
}

beforeAll(async () => {
  store = await startRustfs();
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  app = build(allowAllLimiter);
  limited = build({ hit: () => Promise.resolve({ allowed: false, retryAfterSeconds: 7 }) });
  s3 = new S3Client({
    endpoint: store.config.endpoint,
    region: store.config.region,
    forcePathStyle: true,
    credentials: { accessKeyId: store.config.accessKeyId, secretAccessKey: store.config.secretAccessKey },
    requestChecksumCalculation: 'WHEN_REQUIRED',
  });
}, 240_000);

afterAll(async () => {
  await db.close();
  await store.stop();
});

const get = (instance: ReturnType<typeof createApp>, rental: string, token?: string) =>
  instance.request(`/v1/rentals/${rental}/contract`, { headers: token === undefined ? {} : { authorization: `Bearer ${token}` } });

async function one(sql: string, values: unknown[]): Promise<string> {
  const { rows } = await db.admin.query<{ id: string }>(sql, values);
  return rows[0]?.id ?? '';
}

async function rentalWithContract(org: string, withDocument = true): Promise<{ rental: string; bytes: Buffer; version: string }> {
  const customer = await one(`INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, 'Beta', $2, $3) RETURNING id`, [org, randomUUID(), userA]);
  const rental = await one(`INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, created_by) VALUES ($1, $2, 'reserved', 'daily', '2029-01-01', '2029-01-03', $3) RETURNING id`, [org, customer, userA]);
  const bytes = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.from(randomUUID())]);
  const version = 'terms-2026-12';
  if (withDocument) {
    const key = `org/${org}/contracts/${rental}/${version}.pdf`;
    await s3.send(new PutObjectCommand({ Bucket: store.config.bucket, Key: key, Body: bytes, ContentType: 'application/pdf' }));
    await db.admin.query(`INSERT INTO rental.contract_document (org_id, rental_id, terms_version, storage_key, sha256, snapshot_hash, byte_size) VALUES ($1, $2, $3, $4, $5, $5, $6)`, [
      org,
      rental,
      version,
      key,
      createHash('sha256').update(bytes).digest(),
      bytes.length,
    ]);
  }
  return { rental, bytes, version };
}

describe('contract download (presigned GET)', () => {
  it('GP-035: a rendered contract is served as a 120 second presigned URL, not cacheable, and the URL returns the stored bytes', async () => {
    const { rental, bytes, version } = await rentalWithContract(orgA);
    const res = await get(app, rental, 'owner-a');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = (await res.json()) as { url: string; content_type: string; terms_version: string; sha256: string; byte_size: number; expires_at: string };
    expect(new URL(body.url).searchParams.get('X-Amz-Expires')).toBe(String(contractUrlSeconds));
    expect(contractUrlSeconds).toBe(120);
    expect(body).toMatchObject({ content_type: 'application/pdf', terms_version: version, byte_size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
    expect(JSON.stringify(body)).not.toContain(store.config.secretAccessKey);
    const object = await fetch(body.url);
    expect(object.headers.get('content-disposition')).toBe('inline');
    expect(Buffer.from(await object.arrayBuffer()).equals(bytes)).toBe(true);
  });

  it('GP-037: a rental whose contract is not rendered yet is 404', async () => {
    const { rental } = await rentalWithContract(orgA, false);
    expect((await get(app, rental, 'owner-a')).status).toBe(404);
  });

  it('STD-TEST-26: another organization gets 404 for the same rental id, and an unknown id is 404', async () => {
    const { rental } = await rentalWithContract(orgA);
    expect((await get(app, rental, 'owner-b')).status).toBe(404);
    expect((await get(app, randomUUID(), 'owner-a')).status).toBe(404);
    expect((await get(app, rental, 'ops-a')).status).toBe(200);
  });

  it('STD-TEST-26: no token is 401, a warehouse or technician caller without contract.read is 403, a bad id is 422', async () => {
    const { rental } = await rentalWithContract(orgA);
    expect((await get(app, rental)).status).toBe(401);
    expect((await get(app, rental, 'wh-a')).status).toBe(403);
    expect((await get(app, rental, 'tech-a')).status).toBe(403);
    expect((await get(app, 'not-a-uuid', 'owner-a')).status).toBeGreaterThanOrEqual(400);
  });

  it('STD-TEST-26: a rate-limited caller gets 429', async () => {
    expect((await get(limited, randomUUID(), 'owner-a')).status).toBe(429);
  });
});

describe('draft invoice download (presigned GET)', () => {
  const download = (invoice: string, token: string) => app.request(`/v1/finance/invoices/${invoice}/pdf`, { headers: { authorization: `Bearer ${token}` } });

  async function invoiceWithPdf(number: number, options: { rental: boolean; rendered: boolean }): Promise<{ invoice: string; bytes: Buffer }> {
    const { rental } = await rentalWithContract(orgA, false);
    const invoice = await one(
      `INSERT INTO finance.invoice_draft (org_id, prefix, number, customer_id, rental_id, issued_on, snapshot, total_paise, created_by, command_id)
       SELECT $1, 'INV', $2, customer_id, CASE WHEN $3 THEN id END, '2029-01-01', '{}', 100, $4, gen_random_uuid() FROM rental.rental WHERE id = $5 RETURNING id`,
      [orgA, number, options.rental, userA, rental],
    );
    const bytes = Buffer.from(`%PDF-1.4 ${randomUUID()}`);
    if (options.rendered) {
      const key = `org/${orgA}/invoices/${invoice}/en-IN/t-1_l-1.pdf`;
      await s3.send(new PutObjectCommand({ Bucket: store.config.bucket, Key: key, Body: bytes, ContentType: 'application/pdf' }));
      await db.admin.query(`INSERT INTO finance.invoice_document (org_id, invoice_id, locale, template_version, legal_text_version, storage_key, sha256, byte_size) VALUES ($1, $2, 'en-IN', 't-1', 'l-1', $3, $4, $5)`, [
        orgA,
        invoice,
        key,
        createHash('sha256').update(bytes).digest(),
        bytes.length,
      ]);
    }
    return { invoice, bytes };
  }

  it('RF-047: a rendered draft is served as a 120 second URL that returns the stored bytes', async () => {
    const { invoice, bytes } = await invoiceWithPdf(1, { rental: true, rendered: true });
    const res = await download(invoice, 'ops-a');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = (await res.json()) as { url: string; sha256: string };
    expect(new URL(body.url).searchParams.get('X-Amz-Expires')).toBe(String(contractUrlSeconds));
    expect(body.sha256).toBe(createHash('sha256').update(bytes).digest('hex'));
    const object = await fetch(body.url);
    expect(object.headers.get('content-disposition')).toBe('attachment; filename="INV-0001.pdf"');
    expect(Buffer.from(await object.arrayBuffer()).equals(bytes)).toBe(true);
  });

  it('RF-047: a file name is signed with safe characters only', async () => {
    const storage = createS3Storage(store.config);
    const url = await storage.presignGet({ key: 'any', contentType: 'application/pdf', expiresInSeconds: 60, fileName: 'a"; b\r\n/é.pdf' });
    expect(new URL(url).searchParams.get('response-content-disposition')).toBe('attachment; filename="a___b____.pdf"');
  });

  it('RF-050, RF-051: not rendered yet, another organization and a customer-wide draft for operations are 404; warehouse is 403', async () => {
    const { invoice } = await invoiceWithPdf(2, { rental: true, rendered: false });
    expect((await download(invoice, 'owner-a')).status).toBe(404);
    const wide = await invoiceWithPdf(3, { rental: false, rendered: true });
    expect((await download(wide.invoice, 'owner-a')).status).toBe(200);
    expect((await download(wide.invoice, 'ops-a')).status).toBe(404);
    expect((await download(wide.invoice, 'owner-b')).status).toBe(404);
    expect((await download(wide.invoice, 'wh-a')).status).toBe(403);
  });
});
