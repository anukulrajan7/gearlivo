import { z } from 'zod';
import { chargeKinds } from './money-commands.ts';

// Draft invoices (spec rental-finance section 4.7). A draft is a snapshot and never a tax invoice: no field here may carry a tax amount or rate (RF-048).

const uuid = z.uuid();
const orgDate = z.iso.date();
const instant = z.iso.datetime({ offset: true });
const paise = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export const maxInvoiceCharges = 200;
export const documentLocales = ['en-IN', 'hi-IN', 'te-IN', 'ta-IN', 'kn-IN', 'mr-IN', 'bn-IN'] as const;

export const invoiceCreateDraftSchema = z.strictObject({
  customer_id: uuid,
  rental_id: uuid.optional(),
  charge_ids: z
    .array(uuid)
    .max(maxInvoiceCharges)
    .refine((ids) => new Set(ids).size === ids.length, 'A charge is listed twice'),
});
export const invoiceRenderPdfSchema = z.strictObject({ invoice_id: uuid, locale: z.enum(documentLocales).optional() });

export const invoiceCustomerSnapshotSchema = z.object({ name: z.string(), gstin: z.string().nullable(), billing_address: z.string().nullable() });
export const invoiceSnapshotSchema = z.object({ organization_name: z.string(), customer: invoiceCustomerSnapshotSchema });
export const invoiceLineSnapshotSchema = z.object({
  kind: z.enum(chargeKinds),
  rental_id: uuid,
  rental_line_id: uuid.nullable(),
  /** Null for a charge on the whole rental, which has no laptop of its own. */
  asset: z.object({ business_id: z.string(), model: z.string(), serial: z.string() }).nullable(),
  /** RF-046: null when the charge names no laptop. */
  return_status: z.enum(['returned', 'not_returned']).nullable(),
  returned_on: orgDate.nullable(),
});

export const invoiceDocumentSchema = z.object({
  locale: z.enum(documentLocales),
  template_version: z.string(),
  legal_text_version: z.string(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  byte_size: z.number().int().positive(),
  rendered_at: instant,
});

const summary = {
  invoice_id: uuid,
  number: z.string(),
  state: z.literal('draft'),
  customer_id: uuid,
  customer_name: z.string(),
  rental_id: uuid.nullable(),
  issued_on: orgDate,
  total_paise: paise,
} as const;

export const invoiceDetailSchema = z.object({
  ...summary,
  customer: invoiceCustomerSnapshotSchema,
  organization_name: z.string(),
  lines: z.array(invoiceLineSnapshotSchema.extend({ charge_id: uuid, amount_paise: paise })),
  documents: z.array(invoiceDocumentSchema),
});

export const invoiceListQuerySchema = z.object({
  customer_id: uuid.optional(),
  rental_id: uuid.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
export const invoiceListSchema = z.object({ items: z.array(z.object(summary)) });
export const invoiceDownloadSchema = invoiceDocumentSchema.extend({ url: z.string(), expires_at: instant, content_type: z.literal('application/pdf') });

export type DocumentLocale = (typeof documentLocales)[number];
export type InvoiceCreateDraft = z.output<typeof invoiceCreateDraftSchema>;
export type InvoiceRenderPdf = z.output<typeof invoiceRenderPdfSchema>;
export type InvoiceSnapshot = z.output<typeof invoiceSnapshotSchema>;
export type InvoiceLineSnapshot = z.output<typeof invoiceLineSnapshotSchema>;
export type InvoiceDetail = z.output<typeof invoiceDetailSchema>;
export type InvoiceList = z.output<typeof invoiceListSchema>;
export type InvoiceDownload = z.output<typeof invoiceDownloadSchema>;
