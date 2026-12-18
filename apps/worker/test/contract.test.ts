import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, inject } from 'vitest';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { chromiumAvailable, createChromiumRenderer } from '../src/contract/chromium.ts';
import { contractStorageKey, renderContract } from '../src/contract/render.ts';
import { createS3ContractStorage } from '../src/contract/storage.ts';
import { createLogger } from '../src/logger.ts';
import { startWorker } from '../src/worker.ts';
import { startRustfs } from './rustfs.ts';
import type { TestStore } from './rustfs.ts';
import { addContractOutbox, appUrl, databaseName, orgA, orgB, outboxRow, waitFor } from './support.ts';

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const fontsDir = path.resolve(here, '../assets/fonts');
const logger = createLogger({ level: 'silent' });
const actor = '00000000-0000-4000-8000-0000000000c3';
const version = 'terms-2026-12';

const haveChromium = chromiumAvailable();
const pdftotext = await run('pdftotext', ['-v']).then(
  () => true,
  () => false,
);
const needs = haveChromium && pdftotext;

let db: TestDatabase;
let store: TestStore;
let pool: pg.Pool;
let url: string;
const renderer = createChromiumRenderer({ fontsDir, timeoutMs: 30_000 });

async function one(sql: string, values: unknown[]): Promise<string> {
  const { rows } = await db.admin.query<{ id: string }>(sql, values);
  return rows[0]?.id ?? '';
}

interface Fixture {
  rental: string;
  businessIds: string[];
  serials: string[];
}

let unitCounter = 0;

async function seedRental(org: string, options: { status?: string; customer?: string } = {}): Promise<Fixture> {
  const customer = await one(`INSERT INTO customers.customer (org_id, legal_name, legal_name_key, gstin, billing_address_lines, billing_city, billing_state, billing_pin, created_by) VALUES ($1, $2, $3, '36ABCDE1234F1Z5', '1 Main Rd', 'Hyderabad', 'Telangana', '500001', $4) RETURNING id`, [
    org,
    options.customer ?? 'Beta Traders',
    randomUUID(),
    actor,
  ]);
  const recipient = await one(`INSERT INTO customers.recipient (org_id, customer_id, created_by) VALUES ($1, $2, $3) RETURNING id`, [org, customer, actor]);
  await db.admin.query(`INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, proposed_by, command_id) VALUES ($1, 'recipient', $2, 'Rita Rao', 'rita@example.test', $3, gen_random_uuid())`, [org, recipient, actor]);
  const model = await one(`INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', 'Latitude 5440', $2) RETURNING id`, [org, randomUUID()]);
  const rental = await one(`INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, created_by) VALUES ($1, $2, $3, 'daily', '2029-01-01', '2029-01-10', $4) RETURNING id`, [
    org,
    customer,
    options.status ?? 'reserved',
    actor,
  ]);
  const businessIds: string[] = [];
  const serials: string[] = [];
  for (let index = 0; index < 2; index += 1) {
    unitCounter += 1;
    const n = unitCounter;
    const serial = `SN${String(n)}K9Q2L`;
    businessIds.push(`GL-${String(700000 + n)}`);
    serials.push(serial);
    const asset = await one(
      `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
       VALUES ($1, $2, $3, $4, $5, $6, 'available', 'A', 'catalog') RETURNING id`,
      [org, model, `GL-${String(700000 + n)}`, String(8000000000 + n), serial, serial],
    );
    await db.admin.query(
      `INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on, rate_basis, rate_paise, billable_periods, expected_deposit_paise)
       VALUES ($1, $2, $3, $4, '2029-01-01', '2029-01-10', 'daily', 625000, 10, 7500000)`,
      [org, rental, asset, recipient],
    );
  }
  return { rental, businessIds, serials };
}

beforeAll(async () => {
  store = await startRustfs();
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  url = appUrl(inject('adminUrl'), await databaseName(db), inject('appPassword'));
  pool = new pg.Pool({ connectionString: url });
  for (const [org, name] of [[orgA, 'Acme Rentals'], [orgB, 'Other Rentals']] as const) {
    await db.admin.query(
      `INSERT INTO identity.organization (org_id, name, kind, lifecycle_state, timezone, business_contact_email, created_by) VALUES ($1, $2, 'real', 'active', 'Asia/Kolkata', 'ops@example.test', $3)`,
      [org, name, actor],
    );
  }
}, 240_000);

afterAll(async () => {
  await renderer.close();
  await pool.end();
  await db.close();
  await store.stop();
});

const deps = () => ({ pool, storage: createS3ContractStorage(store.config), renderer, logger });

async function textOf(pdf: Uint8Array): Promise<string> {
  const child = run('pdftotext', ['-enc', 'UTF-8', '-', '-'], { encoding: 'utf8', maxBuffer: 10_000_000 });
  child.child.stdin?.end(Buffer.from(pdf));
  const { stdout } = await child;
  return stdout.replace(/\s+/g, ' ');
}

async function storedPdf(org: string, rental: string): Promise<Uint8Array> {
  const key = contractStorageKey({ orgId: org, rentalId: rental, termsVersion: version });
  const body = await store.get(key);
  if (!body) throw new Error('object missing');
  return body;
}

// Skipped, with this reason in the name, when the runner has no Chromium (`pnpm exec playwright-core install chromium-headless-shell`) or no pdftotext (poppler).
describe.skipIf(!needs)('contract-render (needs Chromium and pdftotext)', () => {
  it('GP-035: a reserved rental renders a PDF with org, business IDs, dates, rupee totals and the terms version', async () => {
    const { rental, businessIds, serials } = await seedRental(orgA);
    expect(await renderContract(deps(), { orgId: orgA, rentalId: rental, termsVersion: version })).toBe('rendered');
    const pdf = await storedPdf(orgA, rental);
    expect(Buffer.from(pdf.subarray(0, 4)).toString('latin1')).toBe('%PDF');
    const text = await textOf(pdf);
    expect(text).toContain('Acme Rentals');
    for (const id of [...businessIds, ...serials]) expect(text).toContain(id);
    expect(text).toContain('Rita Rao');
    expect(text).toContain('1 Jan 2029 to 10 Jan 2029');
    expect(text).toContain('₹ 1,25,000.00');
    expect(text).toContain('₹ 1,50,000.00');
    expect(text).toContain('terms-2026-12');
    expect(text).toContain('Not accepted yet');
    const row = await db.admin.query<{ sha256: Buffer; byte_size: string; storage_key: string }>('SELECT sha256, byte_size, storage_key FROM rental.contract_document WHERE rental_id = $1', [rental]);
    expect(row.rows[0]?.sha256.equals(createHash('sha256').update(pdf).digest())).toBe(true);
    expect(Number(row.rows[0]?.byte_size)).toBe(pdf.length);
    expect(row.rows[0]?.storage_key).toBe(`org/${orgA}/contracts/${rental}/${version}.pdf`);
  });

  it('DS-060: a Devanagari customer name renders with its glyphs and no replacement character', async () => {
    const name = 'सुनीता क्षत्रिय Traders';
    const { rental } = await seedRental(orgA, { customer: name });
    await renderContract(deps(), { orgId: orgA, rentalId: rental, termsVersion: version });
    const text = await textOf(await storedPdf(orgA, rental));
    expect(text).toContain('सुनीता क्षत्रिय');
    expect(text).not.toContain('�');
  });

  it('GP-037: a repeated job finds the document, renders nothing and keeps one row and the same bytes', async () => {
    const { rental } = await seedRental(orgA);
    const ref = { orgId: orgA, rentalId: rental, termsVersion: version };
    expect(await renderContract(deps(), ref)).toBe('rendered');
    const first = createHash('sha256').update(await storedPdf(orgA, rental)).digest('hex');
    expect(await renderContract(deps(), ref)).toBe('exists');
    expect(createHash('sha256').update(await storedPdf(orgA, rental)).digest('hex')).toBe(first);
    const { rows } = await db.admin.query('SELECT 1 FROM rental.contract_document WHERE rental_id = $1', [rental]);
    expect(rows).toHaveLength(1);
  });

  it('GP-037: two jobs at once render once', async () => {
    const { rental } = await seedRental(orgA);
    const ref = { orgId: orgA, rentalId: rental, termsVersion: version };
    const outcomes = await Promise.all([renderContract(deps(), ref), renderContract(deps(), ref)]);
    expect(outcomes.filter((o) => o === 'rendered')).toHaveLength(1);
    const { rows } = await db.admin.query('SELECT 1 FROM rental.contract_document WHERE rental_id = $1', [rental]);
    expect(rows).toHaveLength(1);
  });

  it('GP-035: a job for another organization finds no rental, writes no row and no object', async () => {
    const { rental } = await seedRental(orgA);
    expect(await renderContract(deps(), { orgId: orgB, rentalId: rental, termsVersion: version })).toBe('not_found');
    const { rows } = await db.admin.query('SELECT 1 FROM rental.contract_document WHERE rental_id = $1', [rental]);
    expect(rows).toHaveLength(0);
    expect(await store.exists(contractStorageKey({ orgId: orgB, rentalId: rental, termsVersion: version }))).toBe(false);
  });

  it('GP-037: a draft rental is skipped, and so is a terms version this release does not have', async () => {
    const draft = await seedRental(orgA, { status: 'draft' });
    expect(await renderContract(deps(), { orgId: orgA, rentalId: draft.rental, termsVersion: version })).toBe('not_reserved');
    const reserved = await seedRental(orgA);
    expect(await renderContract(deps(), { orgId: orgA, rentalId: reserved.rental, termsVersion: 'terms-2099-01' })).toBe('terms_missing');
    const { rows } = await db.admin.query('SELECT 1 FROM rental.contract_document WHERE rental_id = ANY ($1::uuid[])', [[draft.rental, reserved.rental]]);
    expect(rows).toHaveLength(0);
  });

  it('DS-060: a page that asks for an http image, script and font sends no request off the machine', async () => {
    let hits = 0;
    const server = createServer((_req, res) => {
      hits += 1;
      res.end('x');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    const origin = `http://127.0.0.1:${String(typeof address === 'object' && address !== null ? address.port : 0)}`;
    try {
      const html = `<!doctype html><html><head><style>@font-face{font-family:Evil;src:url(${origin}/evil.woff2)}body{font-family:Evil}</style><script src="${origin}/evil.js"></script></head><body><img src="${origin}/evil.png"><p>offline</p></body></html>`;
      const pdf = await renderer.render(html);
      expect(Buffer.from(pdf.subarray(0, 4)).toString('latin1')).toBe('%PDF');
      expect(hits).toBe(0);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('GP-037: a render that cannot finish in time fails with a timeout, so the job retries and no row is written', async () => {
    const { rental } = await seedRental(orgA);
    const slow = createChromiumRenderer({ fontsDir, timeoutMs: 1 });
    try {
      await expect(renderContract({ ...deps(), renderer: slow }, { orgId: orgA, rentalId: rental, termsVersion: version })).rejects.toThrow(/timed out|timeout/i);
    } finally {
      await slow.close();
    }
    const { rows } = await db.admin.query('SELECT 1 FROM rental.contract_document WHERE rental_id = $1', [rental]);
    expect(rows).toHaveLength(0);
  });

  it('GP-036: the outbox topic reaches the contract queue and the row is published', async () => {
    const { rental } = await seedRental(orgA);
    const worker = await startWorker({
      databaseUrl: url,
      port: { deliver: () => Promise.resolve('ignored') },
      logger,
      pollSeconds: 0.3,
      superviseSeconds: 1,
      contract: { storage: createS3ContractStorage(store.config), renderer, timeoutMs: 30_000 },
    });
    try {
      const outboxId = await addContractOutbox(db, orgA, rental, version);
      await waitFor('the contract row', async () => {
        const { rows } = await db.admin.query('SELECT 1 FROM rental.contract_document WHERE rental_id = $1', [rental]);
        return rows.length > 0 ? true : undefined;
      }, 60_000);
      await waitFor('published', async () => ((await outboxRow(db.admin, outboxId)).published ? true : undefined));
    } finally {
      await worker.stop();
    }
  });
});

describe('contract-render lock', () => {
  it('GP-037: while another worker holds the lock for the same key the job answers busy and renders nothing', async () => {
    const ref = { orgId: orgA, rentalId: randomUUID(), termsVersion: version };
    const holder = await pool.connect();
    try {
      await holder.query('SELECT pg_advisory_lock(hashtextextended($1, 0))', [contractStorageKey(ref)]);
      const never: typeof renderer = { fontsUrl: 'file:///fonts/', render: () => Promise.reject(new Error('must not render')), close: () => Promise.resolve() };
      expect(await renderContract({ ...deps(), renderer: never }, ref)).toBe('busy');
    } finally {
      await holder.query('SELECT pg_advisory_unlock_all()');
      holder.release();
    }
  });
});

describe('contract-render without a renderer', () => {
  it('GP-037: with no contract deps the topic is never polled and the row stays pending', async () => {
    const { rental } = { rental: randomUUID() };
    const worker = await startWorker({ databaseUrl: url, port: { deliver: () => Promise.resolve('ignored') }, logger, pollSeconds: 0.2, superviseSeconds: 1 });
    try {
      const outboxId = await addContractOutbox(db, orgA, rental, version);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const row = await outboxRow(db.admin, outboxId);
      expect(row.published).toBe(false);
      expect(row.attempts).toBe(0);
    } finally {
      await worker.stop();
      await db.admin.query(`UPDATE platform.outbox SET published_at = now() WHERE published_at IS NULL`);
    }
  });
});
