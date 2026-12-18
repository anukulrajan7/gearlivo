import { z } from 'zod';

// Payload shapes of the rental commands (spec rental-golden-path section 5). Strict objects: an unknown key is VALIDATION_FAILED.
// Rate basis is daily or weekly: monthly lines wait for recurring-billing-and-swaps (GP-082), and the preview refuses them too.

const uuid = z.uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const maxRentalLines = 100;

export const rentalCreateDraftSchema = z
  .strictObject({
    customer_id: uuid,
    rate_basis: z.enum(['daily', 'weekly']),
    start_on: isoDate,
    end_on: isoDate,
    lines: z.array(z.strictObject({ asset_id: uuid, recipient_id: uuid })).min(1).max(maxRentalLines),
  })
  .superRefine((value, ctx) => {
    if (new Set(value.lines.map((line) => line.asset_id)).size !== value.lines.length) ctx.addIssue({ code: 'custom', path: ['lines'], message: 'Each unit can be listed once' });
  });

export const rentalReserveSchema = z.strictObject({
  rental_id: uuid,
  preview_hash: z.string().regex(/^[0-9a-f]{64}$/),
  deposit_total_paise: z.number().int().min(0).max(10_000_000_000).optional(),
});

export const rentalCancelSchema = z.strictObject({ rental_id: uuid });

const soloApproval = z.strictObject({ reason: z.string().trim().min(10).max(200), confirmed: z.literal(true) });

export const rentalCancelApproveSchema = z.strictObject({ proposal_id: uuid, soloApproval: soloApproval.optional() });

export type RentalCreateDraft = z.output<typeof rentalCreateDraftSchema>;
export type RentalReserve = z.output<typeof rentalReserveSchema>;
export type RentalCancel = z.output<typeof rentalCancelSchema>;
export type RentalCancelApprove = z.output<typeof rentalCancelApproveSchema>;

// --- rentals (S2-T16) ---
// GET /v1/rentals/{rental_id}/cancellation (GP-S05): the undecided cancellation proposal of a rental, so a reload still shows "waiting for approval" (GP-007).
export const rentalCancellationSchema = z.object({ rental_id: uuid, pending_proposal_id: uuid.nullable() });

export type RentalCancellation = z.output<typeof rentalCancellationSchema>;
