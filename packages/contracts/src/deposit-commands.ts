import { z } from 'zod';

// Payload shapes of the deposit commands (spec rental-golden-path section 5, GP-029..033, GP-OQ-22). Strict objects: an unknown key is VALIDATION_FAILED.
// Amounts are integer paise held below 2^53 (RF-010), so they travel as JSON numbers and are converted to bigint by the handler.

const uuid = z.uuid();
const paise = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const methods = z.enum(['upi', 'neft', 'cash', 'cheque']);
const reference = z.string().trim().min(1).max(120);

export const maxDepositAllocations = 100;

// GP-OQ-22: a typed reason on a rejection. `withdrawn` is the proposer taking their own proposal back.
export const depositRejectReasons = ['wrong_amount', 'not_justified', 'duplicate', 'withdrawn'] as const;

export const depositRecordSchema = z.strictObject({
  rental_id: uuid,
  method: methods,
  reference: reference.optional(),
  allocations: z.array(z.strictObject({ rental_line_id: uuid, amount_paise: paise })).min(1).max(maxDepositAllocations),
}).superRefine((value, ctx) => {
  if (new Set(value.allocations.map((a) => a.rental_line_id)).size !== value.allocations.length) ctx.addIssue({ code: 'custom', path: ['allocations'], message: 'Each line can be listed once' });
});

// Without amount_paise the release is the whole remaining balance of the line (GP-030).
export const depositReleaseSchema = z.strictObject({ rental_line_id: uuid, amount_paise: paise.optional(), method: methods, reference: reference.optional() });

export const depositAdjustProposeSchema = z
  .strictObject({
    rental_line_id: uuid,
    amount_paise: paise,
    reason: z.string().trim().min(3).max(200),
    discrepancy_id: uuid.optional(),
    finding_id: uuid.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.discrepancy_id === undefined && value.finding_id === undefined) ctx.addIssue({ code: 'custom', path: ['discrepancy_id'], message: 'Name the discrepancy or finding this deduction is for' });
  });

const soloApproval = z.strictObject({ reason: z.string().trim().min(10).max(200), confirmed: z.literal(true) });

export const depositAdjustApproveSchema = z.strictObject({ adjustment_id: uuid, soloApproval: soloApproval.optional() });

export const depositAdjustRejectSchema = z.strictObject({ adjustment_id: uuid, reason_code: z.enum(depositRejectReasons) });

export const depositPendingAdjustmentsSchema = z.object({
  items: z.array(
    z.object({
      adjustment_id: uuid,
      rental_id: uuid,
      since: z.iso.datetime({ offset: true }),
      solo_eligible: z.boolean(),
      amount_paise: z.number().int().optional(),
    }),
  ),
});

export type DepositRecord = z.output<typeof depositRecordSchema>;
export type DepositRelease = z.output<typeof depositReleaseSchema>;
export type DepositAdjustPropose = z.output<typeof depositAdjustProposeSchema>;
export type DepositAdjustApprove = z.output<typeof depositAdjustApproveSchema>;
export type DepositAdjustReject = z.output<typeof depositAdjustRejectSchema>;
export type DepositPendingAdjustments = z.output<typeof depositPendingAdjustmentsSchema>;

// --- rentals (S2-T16) ---
// GET /v1/rentals/{rental_id}/deposit (GP-S11): the balance of every line, derived from the ledger on each read (RF-043). Integer paise as JSON numbers.
export const rentalDepositSchema = z.object({
  rental_id: uuid,
  lines: z.array(
    z.object({
      rental_line_id: uuid,
      held_paise: z.number().int().min(0),
      released_paise: z.number().int().min(0),
      adjusted_paise: z.number().int().min(0),
      remaining_paise: z.number().int().min(0),
      pending_adjustment_paise: z.number().int().min(0),
    }),
  ),
});

export type RentalDeposit = z.output<typeof rentalDepositSchema>;
