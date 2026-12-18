import { z } from 'zod';

// GET /v1/rentals/{rental_id}/contract (GP-035, S2-T10): a short-lived presigned URL for the stored contract PDF.
export const contractUrlSeconds = 120;

export const contractDownloadSchema = z.object({
  url: z.string(),
  expires_at: z.string(),
  content_type: z.literal('application/pdf'),
  terms_version: z.string(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  byte_size: z.number().int(),
  rendered_at: z.string(),
});
