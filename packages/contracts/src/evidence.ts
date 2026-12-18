import { z } from 'zod';

// Payload shapes and v1 limits of the evidence upload commands (spec evidence-video-ai sections 4.2 and 5, EVD-OQ-02/03/04 decided 2026-12-18).

export const evidenceSteps = ['dispatch', 'handover', 'return', 'inspection', 'repair', 'vendor_pickup', 'vendor_completion', 'issue_report', 'catalog'] as const;

export const photoContentTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'] as const;

export const evidenceLimits = {
  maxPhotoBytes: 10 * 1024 * 1024,
  maxPhotosPerStep: 12,
  putUrlSeconds: 15 * 60,
  getUrlSeconds: 120,
  uploadExpiryDays: 7,
} as const;

const uuid = z.uuid();

export const evidenceCreateUploadSchema = z
  .strictObject({
    evidence_id: uuid,
    kind: z.literal('photo'),
    step: z.enum(evidenceSteps),
    checklist_item: z.string().trim().min(1).max(80).optional(),
    rental_id: uuid.optional(),
    rental_line_id: uuid.optional(),
    action_id: uuid.optional(),
    asset_id: uuid.optional(),
    content_type: z.enum(photoContentTypes),
    size_bytes: z.number().int().min(1),
    sha256: z.string().regex(/^[0-9a-f]{64}$/, 'Use 64 lowercase hex characters'),
    captured_at: z.iso.datetime({ offset: true }),
  })
  .refine((value) => value.rental_id !== undefined || value.rental_line_id !== undefined || value.action_id !== undefined || value.asset_id !== undefined, {
    error: 'Link the evidence to a rental, a rental line, an action or an asset',
    path: ['rental_id'],
  })
  .refine((value) => value.rental_line_id === undefined || value.rental_id !== undefined, { error: 'A rental line needs its rental_id', path: ['rental_id'] });

export const evidenceCompleteUploadSchema = z.strictObject({ evidence_id: uuid });

export type EvidenceCreateUpload = z.infer<typeof evidenceCreateUploadSchema>;
export type EvidenceCompleteUpload = z.infer<typeof evidenceCompleteUploadSchema>;

export const evidenceDownloadSchema = z.object({
  url: z.string(),
  expires_at: z.string(),
  content_type: z.string(),
});
