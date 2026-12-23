import { createRoute, z } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { contractUrlSeconds, invoiceDetailSchema, invoiceDownloadSchema, invoiceListQuerySchema, invoiceListSchema, problemFor, problemSchema } from '@gearlivo/contracts';
import type { DocumentLocale, InvoiceDetail, InvoiceLineSnapshot, InvoiceList, InvoiceSnapshot } from '@gearlivo/contracts';
import type { Context } from 'hono';
import type { AppEnv } from '../../pipeline/context.ts';
import type { Tx } from '../../pipeline/db.ts';
import type { PipelineDeps } from '../../pipeline/deps.ts';
import type { StoragePort } from '../evidence/index.ts';
import { withReadOnlyOrgTx } from './read-tx.ts';

// Draft invoice reads (RF-044..048, RF-S10): online only (RF-043). Operations holds invoice.manage for one rental, so it sees rental drafts only (RF-051).

const problemContent = { 'application/problem+json': { schema: problemSchema } } as const;
const problemHeaders = { 'content-type': 'application/problem+json' };
const noStore = { 'cache-control': 'no-store' };
const forbidden = { description: 'invoice.manage is required (FORBIDDEN).', content: problemContent };
const missing = { description: 'Not in this organization, or not rendered yet (NOT_FOUND).', content: problemContent };
const invoiceParam = z.object({ invoice_id: z.uuid() });

const listRoute = createRoute({
  method: 'get',
  path: '/v1/finance/invoices',
  'x-route-kind': 'staff-read',
  request: { query: invoiceListQuerySchema },
  responses: { 200: { description: 'Draft invoices, newest first.', content: { 'application/json': { schema: invoiceListSchema } } }, 403: forbidden },
});
const detailRoute = createRoute({
  method: 'get',
  path: '/v1/finance/invoices/{invoice_id}',
  'x-route-kind': 'staff-read',
  request: { params: invoiceParam },
  responses: { 200: { description: 'One draft as it was when created.', content: { 'application/json': { schema: invoiceDetailSchema } } }, 403: forbidden, 404: missing },
});
const pdfRoute = createRoute({
  method: 'get',
  path: '/v1/finance/invoices/{invoice_id}/pdf',
  'x-route-kind': 'staff-read',
  request: { params: invoiceParam },
  responses: { 200: { description: 'A short-lived link to the newest stored PDF.', content: { 'application/json': { schema: invoiceDownloadSchema } } }, 403: forbidden, 404: missing },
});

/** INV-0042. Four digits is a minimum width, so 10000 is not cut. */
export function invoiceNumber(prefix: string, number: string): string {
  return `${prefix}-${number.padStart(4, '0')}`;
}

interface DraftRow {
  id: string;
  prefix: string;
  number: string;
  customer_id: string;
  rental_id: string | null;
  issued_on: string;
  snapshot: InvoiceSnapshot;
  total_paise: string;
}

const draftColumns = 'id, prefix, number::text, customer_id, rental_id, issued_on::text, snapshot, total_paise::text';

const summaryJson = (row: DraftRow): InvoiceList['items'][number] => ({
  invoice_id: row.id,
  number: invoiceNumber(row.prefix, row.number),
  state: 'draft',
  customer_id: row.customer_id,
  customer_name: row.snapshot.customer.name,
  rental_id: row.rental_id,
  issued_on: row.issued_on,
  total_paise: Number(row.total_paise),
});

interface DocumentRow {
  locale: DocumentLocale;
  template_version: string;
  legal_text_version: string;
  storage_key: string;
  sha256: Buffer;
  byte_size: string;
  rendered_at: Date;
}

async function loadDocuments(tx: Tx, orgId: string, invoiceId: string): Promise<DocumentRow[]> {
  const { rows } = await tx.query<DocumentRow>(
    `SELECT locale, template_version, legal_text_version, storage_key, sha256, byte_size::text, rendered_at
       FROM finance.invoice_document WHERE org_id = $1 AND invoice_id = $2 ORDER BY rendered_at DESC, id DESC`,
    [orgId, invoiceId],
  );
  return rows;
}

const documentJson = (row: DocumentRow): InvoiceDetail['documents'][number] => ({
  locale: row.locale,
  template_version: row.template_version,
  legal_text_version: row.legal_text_version,
  sha256: row.sha256.toString('hex'),
  byte_size: Number(row.byte_size),
  rendered_at: row.rendered_at.toISOString(),
});

async function loadDraft(tx: Tx, orgId: string, invoiceId: string): Promise<DraftRow | undefined> {
  const { rows } = await tx.query<DraftRow>(`SELECT ${draftColumns} FROM finance.invoice_draft WHERE org_id = $1 AND id = $2`, [orgId, invoiceId]);
  return rows[0];
}

async function loadDetail(tx: Tx, orgId: string, draft: DraftRow): Promise<InvoiceDetail> {
  const lines = await tx.query<{ charge_id: string; amount_paise: string; snapshot: InvoiceLineSnapshot }>(
    'SELECT charge_id, amount_paise::text, snapshot FROM finance.invoice_draft_line WHERE org_id = $1 AND invoice_id = $2 ORDER BY position',
    [orgId, draft.id],
  );
  return {
    ...summaryJson(draft),
    customer: draft.snapshot.customer,
    organization_name: draft.snapshot.organization_name,
    lines: lines.rows.map((row) => ({ ...row.snapshot, charge_id: row.charge_id, amount_paise: Number(row.amount_paise) })),
    documents: (await loadDocuments(tx, orgId, draft.id)).map(documentJson),
  };
}

export function registerInvoiceReadRoutes(app: OpenAPIHono<AppEnv>, deps: PipelineDeps): void {
  const problem = (c: Context<AppEnv>, code: 'FORBIDDEN' | 'NOT_FOUND') => problemFor(code, { instance: new URL(c.req.url).pathname, requestId: c.get('requestId') });
  const may = (c: Context<AppEnv>, rentalId: string | null | undefined): boolean =>
    deps.can(c.get('actor').role, 'invoice.manage', { satisfied: rentalId === null || rentalId === undefined ? [] : ['one_rental'] });
  const read = <T>(c: Context<AppEnv>, fn: (tx: Tx, orgId: string) => Promise<T>): Promise<T> => {
    const { orgId, userId } = c.get('actor');
    return withReadOnlyOrgTx(deps.pool, { orgId, userId }, (tx) => fn(tx, orgId));
  };

  app.openapi(listRoute, async (c) => {
    const query = c.req.valid('query');
    if (!may(c, query.rental_id)) return c.json(problem(c, 'FORBIDDEN'), 403, problemHeaders);
    const items = await read(c, async (tx, orgId) => {
      const { rows } = await tx.query<DraftRow>(
        `SELECT ${draftColumns} FROM finance.invoice_draft
          WHERE org_id = $1 AND ($2::uuid IS NULL OR customer_id = $2) AND ($3::uuid IS NULL OR rental_id = $3) ORDER BY invoice_draft.number DESC LIMIT $4 OFFSET $5`,
        [orgId, query.customer_id ?? null, query.rental_id ?? null, query.limit, query.offset],
      );
      return rows.map(summaryJson);
    });
    return c.json({ items }, 200, noStore);
  });

  app.openapi(detailRoute, async (c) => {
    if (!may(c, 'any')) return c.json(problem(c, 'FORBIDDEN'), 403, problemHeaders);
    const detail = await read(c, async (tx, orgId) => {
      const draft = await loadDraft(tx, orgId, c.req.valid('param').invoice_id);
      return draft && may(c, draft.rental_id) ? loadDetail(tx, orgId, draft) : undefined;
    });
    return detail === undefined ? c.json(problem(c, 'NOT_FOUND'), 404, problemHeaders) : c.json(detail, 200, noStore);
  });
}

export function registerInvoicePdfRoute(app: OpenAPIHono<AppEnv>, deps: Pick<PipelineDeps, 'pool' | 'can' | 'clock'> & { storage: StoragePort }): void {
  app.openapi(pdfRoute, async (c) => {
    const { orgId, userId, role } = c.get('actor');
    const problem = (code: 'FORBIDDEN' | 'NOT_FOUND') => problemFor(code, { instance: new URL(c.req.url).pathname, requestId: c.get('requestId') });
    const may = (rentalId: string | null): boolean => deps.can(role, 'invoice.manage', { satisfied: rentalId === null ? [] : ['one_rental'] });
    if (!may('any')) return c.json(problem('FORBIDDEN'), 403, problemHeaders);
    const found = await withReadOnlyOrgTx(deps.pool, { orgId, userId }, async (tx) => {
      const draft = await loadDraft(tx, orgId, c.req.valid('param').invoice_id);
      if (!draft || !may(draft.rental_id)) return undefined;
      const [document] = await loadDocuments(tx, orgId, draft.id);
      return document && { document, fileName: `${invoiceNumber(draft.prefix, draft.number)}.pdf` };
    });
    if (!found) return c.json(problem('NOT_FOUND'), 404, problemHeaders);
    const { document, fileName } = found;
    // Saved, not opened: opening would replace the app with the file and leave the signed URL in history.
    const url = await deps.storage.presignGet({ key: document.storage_key, contentType: 'application/pdf', expiresInSeconds: contractUrlSeconds, fileName });
    return c.json({ ...documentJson(document), url, expires_at: new Date(deps.clock.now().getTime() + contractUrlSeconds * 1000).toISOString(), content_type: 'application/pdf' as const }, 200, noStore);
  });
}
