import { z } from 'zod';

// Payload shapes of the rental-finance commands and reads (spec rental-finance section 5). Strict objects: an unknown key is VALIDATION_FAILED.
// Amounts are integer paise as JSON numbers, kept inside the safe-integer range by the caps below (RF-010).

const uuid = z.uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const rateBases = ['daily', 'weekly', 'monthly'] as const;
export const previewBases = ['daily', 'weekly'] as const;

export const maxRatePaise = 10_000_000_000;
export const maxLateFeeBp = 30_000;
export const maxPreviewLines = 100;

const ratePaise = z.number().int().min(1).max(maxRatePaise);
const depositPaise = z.number().int().min(0).max(maxRatePaise);
const lateFeeBp = z.number().int().min(0).max(maxLateFeeBp);

export const pricePolicyCreateSchema = z.strictObject({
  model_id: uuid,
  rate_basis: z.enum(rateBases),
  rate_paise: ratePaise,
  expected_deposit_paise: depositPaise.nullable().optional(),
  late_fee_bp: lateFeeBp.optional(),
  effective_from: isoDate,
});

export const pricePolicySupersedeSchema = z.strictObject({
  policy_id: uuid,
  rate_paise: ratePaise,
  expected_deposit_paise: depositPaise.nullable().optional(),
  late_fee_bp: lateFeeBp.optional(),
  effective_from: isoDate,
});

export const pricingPreviewSchema = z.strictObject({
  start_on: isoDate,
  end_on: isoDate,
  rate_basis: z.enum(rateBases),
  lines: z.array(z.strictObject({ model_id: uuid })).min(1).max(maxPreviewLines),
});

const snapshotLine = z.strictObject({
  line_index: z.number().int().min(0),
  model_id: uuid,
  policy_id: uuid,
  policy_version: z.number().int().min(1),
  rate_basis: z.enum(previewBases),
  rate_paise: z.number().int().min(1),
  billable_periods: z.number().int().min(1),
  subtotal_paise: z.number().int().min(1),
  late_fee_bp: lateFeeBp,
  expected_deposit_paise: z.number().int().min(0).nullable(),
});

// What `pricing.preview` returns and what `rental.reserve` stores per rental (RF-008, RF-016).
export const priceSnapshotSchema = z.strictObject({
  snapshot_version: z.literal(1),
  rate_basis: z.enum(previewBases),
  start_on: isoDate,
  end_on: isoDate,
  lines: z.array(snapshotLine).min(1),
  total_paise: z.number().int().min(1),
  expected_deposit_total_paise: z.number().int().min(0),
  policies: z.array(z.strictObject({ policy_id: uuid, version: z.number().int().min(1) })).min(1),
  preview_hash: z.string().regex(/^[0-9a-f]{64}$/),
});

export type PricePolicyCreate = z.output<typeof pricePolicyCreateSchema>;
export type PricePolicySupersede = z.output<typeof pricePolicySupersedeSchema>;
export type PricingPreview = z.output<typeof pricingPreviewSchema>;
export type PriceSnapshotJson = z.output<typeof priceSnapshotSchema>;

// --- rates (S2-T16) ---
// GET /v1/pricing/policies (RF-S01): every policy window of the organization, newest first. Amounts are integer paise as JSON numbers (RF-010).
export const pricePolicyListSchema = z.object({
  items: z.array(
    z.object({
      policy_id: uuid,
      model_id: uuid,
      rate_basis: z.enum(rateBases),
      rate_paise: z.number().int().min(1),
      expected_deposit_paise: z.number().int().min(0).nullable(),
      late_fee_bp: z.number().int().min(0),
      effective_from: isoDate,
      effective_to: isoDate.nullable(),
      version: z.number().int().min(1),
    }),
  ),
});

export type PricePolicyList = z.output<typeof pricePolicyListSchema>;
