import { z } from 'zod';

// Payload shapes of the handover commands (spec rental-golden-path section 5). Strict objects: an unknown key is VALIDATION_FAILED.

const uuid = z.uuid();
const instant = z.iso.datetime({ offset: true });

// GP-011, GP-OQ-24: the one reason a unit may be entered by hand. Adding a value is a vocabulary change.
export const handoverManualReasons = ['label unreadable'] as const;

const scanFields = { action_id: uuid, rental_line_id: uuid };

export const handoverScanOutSchema = z
  .strictObject({
    ...scanFields,
    serial: z.string().trim().min(1).max(128),
    method: z.enum(['scan', 'manual']),
    manual_reason: z.enum(handoverManualReasons).optional(),
    occurred_at: instant.optional(),
  })
  .superRefine((value, ctx) => {
    if ((value.method === 'manual') !== (value.manual_reason !== undefined)) ctx.addIssue({ code: 'custom', path: ['manual_reason'], message: 'A manual entry names its reason, a scan names none' });
  });

export const handoverRemoveScanSchema = z.strictObject({ ...scanFields, scan_id: uuid });

export const accessoryAnswers = ['packed', 'missing'] as const;

export const handoverRecordAccessoriesSchema = z.strictObject({
  ...scanFields,
  items: z.array(z.strictObject({ name: z.string().trim().min(1).max(60), answer: z.enum(accessoryAnswers) })).min(1).max(12),
  occurred_at: instant.optional(),
});

export const handoverWaiveSchema = z.strictObject({ ...scanFields, item: z.string().trim().min(1).max(60), reason: z.string().trim().min(10).max(200) });

// GP-016, GP-047: a drawn signature is a stored evidence item of kind signature; a typed name needs the unticked-by-default confirmation ticked.
// GP-OQ-07: the first acknowledgement of a rental accepts its terms.
export const handoverAcknowledgeOnDeviceSchema = z
  .strictObject({
    ...scanFields,
    signer_name: z.string().trim().min(1).max(120),
    signature_evidence_id: uuid.optional(),
    typed_confirmation: z.literal(true).optional(),
    accept_terms: z.literal(true).optional(),
    occurred_at: instant.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.signature_evidence_id === undefined && value.typed_confirmation === undefined) ctx.addIssue({ code: 'custom', path: ['typed_confirmation'], message: 'A typed name needs the confirmation' });
  });

// The link names its line again so the server can compare it with the line the link was issued for (LNK-002); the link scope is the authority.
export const handoverAcknowledgeLinkSchema = z.strictObject({
  rental_line_id: uuid,
  signer_name: z.string().trim().min(1).max(120),
  accept_terms: z.literal(true).optional(),
});

export type HandoverScanOut = z.output<typeof handoverScanOutSchema>;
export type HandoverRemoveScan = z.output<typeof handoverRemoveScanSchema>;
export type HandoverRecordAccessories = z.output<typeof handoverRecordAccessoriesSchema>;
export type HandoverWaive = z.output<typeof handoverWaiveSchema>;
export type HandoverAcknowledgeOnDevice = z.output<typeof handoverAcknowledgeOnDeviceSchema>;
export type HandoverAcknowledgeLink = z.output<typeof handoverAcknowledgeLinkSchema>;
