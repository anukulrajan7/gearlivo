import { createHash } from 'node:crypto';
import type { InvoiceLineSnapshot, InvoiceSnapshot } from '@gearlivo/contracts';
import type pg from 'pg';
import type { ContractDeps } from '../contract/render.ts';
import { invoiceLegalTextVersion, invoiceTemplateVersion, renderInvoiceHtml } from './template.ts';
import type { InvoiceData } from './template.ts';

export const invoiceRenderQueue = 'invoice-render';
export const invoiceRenderTopic = 'invoice.pdf.render';

export interface InvoiceRef {
  orgId: string;
  invoiceId: string;
  /** Only en-IN has approved legal text (RF-OQ-08). invoice.renderPdf has already resolved the requested locale to it. */
  locale: 'en-IN';
}

export type InvoiceOutcome = 'rendered' | 'exists' | 'busy' | 'not_found';

export const invoiceStorageKey = (ref: InvoiceRef): string => `org/${ref.orgId}/invoices/${ref.invoiceId}/${ref.locale}/${invoiceTemplateVersion}_${invoiceLegalTextVersion}.pdf`;
export const invoiceJobKey = (ref: InvoiceRef): string => `${ref.orgId}:${ref.invoiceId}:${ref.locale}`;

export function invoiceRefFrom(orgId: string, payload: Record<string, unknown>): InvoiceRef {
  const { invoiceId, locale } = payload;
  if (typeof invoiceId !== 'string' || locale !== 'en-IN') throw new Error('invoice.pdf.render needs invoiceId and a locale with approved legal text');
  return { orgId, invoiceId, locale };
}

/** Reads the stored snapshot only, so a later change to the customer, the rental or a charge never reaches the PDF (RF-044). */
async function loadInvoice(client: pg.PoolClient, ref: InvoiceRef): Promise<InvoiceData | undefined> {
  const head = await client.query<{ number: string; issued_on: string; rental_id: string | null; total_paise: string; snapshot: InvoiceSnapshot }>(
    `SELECT prefix || '-' || lpad(number::text, greatest(4, length(number::text)), '0') AS number, issued_on::text, rental_id, total_paise::text, snapshot
       FROM finance.invoice_draft WHERE org_id = $1 AND id = $2`,
    [ref.orgId, ref.invoiceId],
  );
  const row = head.rows[0];
  if (!row) return undefined;
  const lines = await client.query<{ amount_paise: string; snapshot: InvoiceLineSnapshot }>(
    'SELECT amount_paise::text, snapshot FROM finance.invoice_draft_line WHERE org_id = $1 AND invoice_id = $2 ORDER BY position',
    [ref.orgId, ref.invoiceId],
  );
  return {
    ...row.snapshot,
    number: row.number,
    issuedOn: row.issued_on,
    rentalId: row.rental_id ?? undefined,
    totalPaise: BigInt(row.total_paise),
    lines: lines.rows.map((line) => ({ ...line.snapshot, amountPaise: BigInt(line.amount_paise) })),
  };
}

// RF-047, STD-API-32: the same shape as renderContract. The advisory lock lets one worker render a file, and a stored row means it is final.
// The object is written before the row; a crash in between leaves an object at the same key, which the retry overwrites.
export async function renderInvoice(deps: ContractDeps, ref: InvoiceRef): Promise<InvoiceOutcome> {
  const client = await deps.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.org_id', $1, true)`, [ref.orgId]);
    const outcome = await renderLocked(deps, client, ref);
    await client.query('COMMIT');
    deps.logger.info({ orgId: ref.orgId, invoiceId: ref.invoiceId, outcome }, 'invoice render job done');
    return outcome;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function renderLocked(deps: ContractDeps, client: pg.PoolClient, ref: InvoiceRef): Promise<InvoiceOutcome> {
  const key = invoiceStorageKey(ref);
  const lock = await client.query<{ locked: boolean }>('SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS locked', [key]);
  if (lock.rows[0]?.locked !== true) return 'busy';
  const existing = await client.query('SELECT 1 FROM finance.invoice_document WHERE org_id = $1 AND storage_key = $2', [ref.orgId, key]);
  if (existing.rowCount) return 'exists';
  const data = await loadInvoice(client, ref);
  if (!data) return 'not_found';
  const pdf = await deps.renderer.render(renderInvoiceHtml(data, deps.renderer.fontsUrl));
  await deps.storage.put(key, pdf, 'application/pdf');
  await client.query(
    `INSERT INTO finance.invoice_document (org_id, invoice_id, locale, template_version, legal_text_version, storage_key, sha256, byte_size) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [ref.orgId, ref.invoiceId, ref.locale, invoiceTemplateVersion, invoiceLegalTextVersion, key, createHash('sha256').update(pdf).digest(), pdf.length],
  );
  return 'rendered';
}
