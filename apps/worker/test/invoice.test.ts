import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { chromiumAvailable, createChromiumRenderer } from '../src/contract/chromium.ts';
import { createS3ContractStorage } from '../src/contract/storage.ts';
import { invoiceRefFrom, invoiceStorageKey, renderInvoice } from '../src/invoice/render.ts';
import type { InvoiceRef } from '../src/invoice/render.ts';
import { draftNotice, invoiceLegalTextVersion, invoiceTemplateVersion, noTaxNotice, renderInvoiceHtml } from '../src/invoice/template.ts';
import type { InvoiceData } from '../src/invoice/template.ts';
import { createLogger } from '../src/logger.ts';
import { startWorker } from '../src/worker.ts';
import { startRustfs } from './rustfs.ts';
import type { TestStore } from './rustfs.ts';
import { appUrl, databaseName, orgA, orgB, outboxRow, waitFor } from './support.ts';

const run = promisify(execFile);
const fontsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/fonts');
const logger = createLogger({ level: 'silent' });
const actor = '00000000-0000-4000-8000-0000000000c3';
const pdftotext = await run('pdftotext', ['-v']).then(() => true, () => false);
const needs = chromiumAvailable() && pdftotext;

const line = (over: Partial<InvoiceData['lines'][number]> = {}): InvoiceData['lines'][number] => ({
  kind: 'rent',
  rental_id: randomUUID(),
  rental_line_id: randomUUID(),
  asset: { business_id: 'GL-700001', model: 'Dell Latitude', serial: 'SN1K9Q2L' },
  return_status: 'not_returned',
  returned_on: null,
  amountPaise: 12_345_678n,
  ...over,
});
const invoice = (over: Partial<InvoiceData> = {}): InvoiceData => ({
  organization_name: 'Acme Rentals',
  customer: { name: 'Beta Traders', gstin: null, billing_address: null },
  number: 'INV-0042',
  issuedOn: '2026-11-02',
  rentalId: undefined,
  totalPaise: 12_345_678n,
  lines: [line()],
  ...over,
});

describe('draft invoice page', () => {
  it('RFT-056: RF-048: no tax wording except the no-tax statement, and a GSTIN only when stored', () => {
    const html = renderInvoiceHtml(invoice(), 'file:///fonts/');
    expect(html).toContain(noTaxNotice);
    expect(html).toContain('Total (no tax) ₹ 1,23,456.78');
    expect(html).not.toMatch(/GST|IRN|e-invoice/i);
    expect(renderInvoiceHtml(invoice({ customer: { name: 'B', gstin: '36ABCDE1234F1Z5', billing_address: null } }), 'file:///fonts/')).toContain('GSTIN 36ABCDE1234F1Z5');
  });

  it('RF-046: each line says whether its laptop came back, and names are escaped', () => {
    const html = renderInvoiceHtml(invoice({ organization_name: '<b>x</b>', lines: [line({ return_status: 'returned', returned_on: '2026-11-03' }), line()] }), 'file:///fonts/');
    expect(html).toContain('Returned 3 Nov 2026');
    expect(html).toContain('Not returned yet');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('RF-047: every text that people type is escaped', () => {
    const bad = (field: string): string => `<i>${field}</i>`;
    const html = renderInvoiceHtml(
      invoice({
        number: bad('number'),
        organization_name: bad('organization'),
        customer: { name: bad('name'), gstin: bad('gstin'), billing_address: bad('address') },
        lines: [line({ asset: { business_id: bad('business'), model: bad('model'), serial: bad('serial') } })],
      }),
      'file:///fonts/',
    );
    expect(html).not.toContain('<i>');
    for (const field of ['number', 'organization', 'name', 'gstin', 'address', 'business', 'model', 'serial']) expect(html).toContain(`&lt;i&gt;${field}&lt;/i&gt;`);
  });

  it('RF-047: a locale without approved legal text never reaches the renderer', () => {
    expect(() => invoiceRefFrom(orgA, { invoiceId: randomUUID(), locale: 'hi-IN' })).toThrow(/approved legal text/);
  });
});

let db: TestDatabase;
let store: TestStore;
let pool: pg.Pool;
let url: string;
const renderer = createChromiumRenderer({ fontsDir, timeoutMs: 30_000 });
const deps = () => ({ pool, storage: createS3ContractStorage(store.config), renderer, logger });

beforeAll(async () => {
  store = await startRustfs();
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
  url = appUrl(inject('adminUrl'), await databaseName(db), inject('appPassword'));
  pool = new pg.Pool({ connectionString: url });
}, 240_000);

afterAll(async () => {
  await renderer.close();
  await pool.end();
  await db.close();
  await store.stop();
});

const one = async (sql: string, values: unknown[]): Promise<string> => (await db.admin.query<{ id: string }>(sql, values)).rows[0]?.id ?? '';

let nextNumber = 41;
async function seedDraft(lineCount = 1): Promise<InvoiceRef> {
  const customer = await one(`INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, 'Beta', $2, $3) RETURNING id`, [orgA, randomUUID(), actor]);
  const rental = await one(`INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, created_by) VALUES ($1, $2, 'active', 'daily', '2029-01-01', '2029-01-10', $3) RETURNING id`, [orgA, customer, actor]);
  nextNumber += 1;
  const { organization_name, customer: who } = invoice();
  const id = await one(
    `INSERT INTO finance.invoice_draft (org_id, prefix, number, customer_id, rental_id, issued_on, snapshot, total_paise, created_by, command_id)
     VALUES ($1, 'INV', $2, $3, $4, '2026-11-02', $5, $6, $7, gen_random_uuid()) RETURNING id`,
    [orgA, nextNumber, customer, rental, JSON.stringify({ organization_name, customer: who }), 100 * lineCount, actor],
  );
  const snapshot = { ...line(), amountPaise: undefined };
  await db.admin.query(
    `WITH c AS (
       INSERT INTO finance.charge (org_id, rental_id, customer_id, kind, amount_paise, effective_from, state, proposed_by, command_id)
       SELECT $1::uuid, $2, $3, 'service', 100, '2029-01-01', 'proposed', $4, gen_random_uuid() FROM generate_series(1, $5::int) RETURNING id
     ) INSERT INTO finance.invoice_draft_line (org_id, invoice_id, position, charge_id, amount_paise, snapshot) SELECT $1::uuid, $6, row_number() OVER (), id, 100, $7::jsonb FROM c`,
    [orgA, rental, customer, actor, lineCount, id, JSON.stringify(snapshot)],
  );
  return { orgId: orgA, invoiceId: id, locale: 'en-IN' };
}

// -raw keeps the slanted watermark as one line; the default layout mode breaks it up between table rows.
async function pagesOf(pdf: Uint8Array): Promise<string[]> {
  const child = run('pdftotext', ['-raw', '-enc', 'UTF-8', '-', '-'], { encoding: 'utf8', maxBuffer: 10_000_000 });
  child.child.stdin?.end(Buffer.from(pdf));
  return (await child).stdout.split('\f').slice(0, -1).map((page) => page.replace(/\s+/g, ' '));
}

describe.skipIf(!needs)('invoice-render (needs Chromium and pdftotext)', () => {
  it('RFT-054: RF-047: header, watermark and footer are on every page, and the record holds versions and hash', async () => {
    const ref = await seedDraft(90);
    expect(await renderInvoice(deps(), ref)).toBe('rendered');
    const pdf = await store.get(invoiceStorageKey(ref));
    if (!pdf) throw new Error('object missing');
    const pages = await pagesOf(pdf);
    expect(pages.length).toBeGreaterThanOrEqual(3);
    for (const [index, page] of pages.entries()) {
      expect(page.split(draftNotice).length - 1, `marks on page ${String(index + 1)}`).toBe(3);
      expect(page).toContain(noTaxNotice);
      expect(page).toContain(`Page ${String(index + 1)} of ${String(pages.length)}`);
    }
    expect(pages[0]).toContain('INV-0042');
    const { rows } = await db.admin.query<{ locale: string; template_version: string; legal_text_version: string; sha256: Buffer }>('SELECT locale, template_version, legal_text_version, sha256 FROM finance.invoice_document WHERE invoice_id = $1', [ref.invoiceId]);
    expect(rows).toEqual([{ locale: 'en-IN', template_version: invoiceTemplateVersion, legal_text_version: invoiceLegalTextVersion, sha256: createHash('sha256').update(pdf).digest() }]);
  });

  it('RF-047: replacing the old browser never breaks a render that is still running', async () => {
    const recycling = createChromiumRenderer({ fontsDir, timeoutMs: 30_000, recycleAfter: 1 });
    const html = renderInvoiceHtml(invoice({ lines: Array.from({ length: 300 }, () => line()) }), recycling.fontsUrl);
    try {
      await recycling.render(html);
      const overlapping = Array.from({ length: 6 }, async (_, index) => {
        await new Promise((resolve) => setTimeout(resolve, index * 60));
        return recycling.render(html);
      });
      const results = await Promise.allSettled(overlapping);
      expect(results.map((result) => result.status)).toEqual(Array.from({ length: 6 }, () => 'fulfilled'));
    } finally {
      await recycling.close();
    }
  });

  it('RF-047: a repeated job renders nothing, and another organization finds nothing', async () => {
    const ref = await seedDraft();
    expect(await renderInvoice(deps(), { ...ref, orgId: orgB })).toBe('not_found');
    expect(await renderInvoice(deps(), ref)).toBe('rendered');
    expect(await renderInvoice(deps(), ref)).toBe('exists');
  });

  it('RF-047: the outbox row reaches the invoice queue and is published', async () => {
    const ref = await seedDraft();
    const worker = await startWorker({ databaseUrl: url, port: { deliver: () => Promise.resolve('ignored') }, logger, pollSeconds: 0.3, superviseSeconds: 1, contract: { storage: createS3ContractStorage(store.config), renderer, timeoutMs: 30_000 } });
    try {
      const outboxId = await one(`INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, gen_random_uuid(), $2, 'invoice.pdf.render', $3::jsonb, $4) RETURNING id`, [
        orgA,
        actor,
        JSON.stringify({ invoiceId: ref.invoiceId, locale: 'en-IN' }),
        randomUUID(),
      ]);
      await waitFor('the invoice document', async () => ((await db.admin.query('SELECT 1 FROM finance.invoice_document WHERE invoice_id = $1', [ref.invoiceId])).rows.length > 0 ? true : undefined), 60_000);
      await waitFor('published', async () => ((await outboxRow(db.admin, outboxId)).published ? true : undefined));
    } finally {
      await worker.stop();
    }
  });
});
