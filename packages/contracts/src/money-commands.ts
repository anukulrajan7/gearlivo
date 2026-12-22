import { z } from 'zod';

// Payload and read shapes of charges, payments, balances and statements (spec rental-finance sections 4.4 to 4.6 and 5). Strict payloads: an unknown key is
// VALIDATION_FAILED. Amounts are integer paise below 2^53 (RF-010), so they travel as JSON numbers.

const uuid = z.uuid();
const orgDate = z.iso.date();
const instant = z.iso.datetime({ offset: true });
const paise = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const total = z.number().int().min(0);
const note = z.string().trim().min(1).max(200);

export const chargeKinds = ['rent', 'extension', 'late_fee', 'damage', 'missing_accessory', 'service', 'tax'] as const;
// RF-018, RF-022: rent and extension are posted by the system and tax only with a tax invoice, so a person proposes only these four.
export const proposableChargeKinds = ['late_fee', 'damage', 'missing_accessory', 'service'] as const;
export const chargeStates = ['proposed', 'posted', 'rejected', 'reversed'] as const;
export const chargeAmountReasons = ['partial_waiver', 'grace_given', 'extra_damage', 'other'] as const;
export const chargeRejectReasons = ['not_chargeable', 'wrong_amount', 'waived', 'withdrawn'] as const;
export const chargeReverseReasons = ['wrong_amount', 'charged_in_error', 'customer_dispute_resolved', 'other'] as const;
export const paymentMethods = ['upi', 'neft', 'cash', 'cheque'] as const;
export const paymentReverseReasons = ['bounced_cheque', 'wrong_customer', 'wrong_amount', 'duplicate', 'other'] as const;
export const paymentWarnings = ['reference_format', 'received_long_ago'] as const;

export const chargeProposeSchema = z
  .strictObject({
    rental_id: uuid,
    kind: z.enum(proposableChargeKinds),
    rental_line_id: uuid.optional(),
    amount_paise: paise,
    amount_reason: z.enum(chargeAmountReasons).optional(),
    discrepancy_id: uuid.optional(),
    finding_id: uuid.optional(),
    action_id: uuid.optional(),
    note: note.optional(),
  })
  .superRefine((value, ctx) => {
    const issue = (path: string, message: string): void => {
      ctx.addIssue({ code: 'custom', path: [path], message });
    };
    if (value.kind === 'late_fee' && value.rental_line_id === undefined) issue('rental_line_id', 'A late fee names the rental line it is for');
    if (value.kind !== 'damage' && value.kind !== 'missing_accessory') {
      if (value.discrepancy_id !== undefined) issue('discrepancy_id', 'Only a damage or missing accessory charge links a discrepancy');
      if (value.finding_id !== undefined) issue('finding_id', 'Only a damage or missing accessory charge links a finding');
    }
    if (value.kind !== 'service' && value.action_id !== undefined) issue('action_id', 'Only a service charge links an action');
  });

const soloApproval = z.strictObject({ reason: z.string().trim().min(10).max(200), confirmed: z.literal(true) });

export const chargeApproveSchema = z.strictObject({ charge_id: uuid, soloApproval: soloApproval.optional() });
export const chargeRejectSchema = z.strictObject({ charge_id: uuid, reason_code: z.enum(chargeRejectReasons) });
export const chargeReverseSchema = z.strictObject({ charge_id: uuid, reason_code: z.enum(chargeReverseReasons), note: note.optional() });

export const paymentRecordSchema = z
  .strictObject({
    customer_id: uuid.optional(),
    rental_id: uuid.optional(),
    amount_paise: paise,
    method: z.enum(paymentMethods),
    reference: z.string().max(120).optional(),
    received_on: orgDate,
    note: note.optional(),
    acknowledge_duplicate: z.boolean().optional(),
    acknowledge_overpayment: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.customer_id === undefined && value.rental_id === undefined) ctx.addIssue({ code: 'custom', path: ['customer_id'], message: 'Name the customer or the rental' });
  });

export const paymentReverseSchema = z.strictObject({ payment_id: uuid, reason_code: z.enum(paymentReverseReasons), note: note.optional() });

// --- previews: the late, service and extension forms of pricing.preview (RF-012..014). They write nothing. ---
export const latePreviewSchema = z.strictObject({ rental_line_id: uuid });
export const latePreviewResultSchema = z.object({
  rental_line_id: uuid,
  qualifier: z.literal('estimated'),
  late_periods: total,
  rate_basis: z.enum(['daily', 'weekly', 'monthly']),
  rate_paise: total,
  late_fee_bp: total,
  amount_paise: total,
  rounded: z.boolean(),
  until: orgDate,
});

export const approvalEvaluationSchema = z.object({
  required: z.boolean(),
  reason: z.enum(['always', 'threshold_met', 'point_off', 'below_threshold']),
  threshold_paise: total.nullable(),
  policy_version: z.number().int().nullable(),
});

export const servicePreviewSchema = z.strictObject({ amount_paise: paise });
export const servicePreviewResultSchema = z.object({ qualifier: z.literal('estimated'), amount_paise: paise, approval: approvalEvaluationSchema });

export const extensionPreviewSchema = z.strictObject({ rental_line_id: uuid, new_end_on: orgDate });
export const extensionPreviewResultSchema = z.object({
  rental_line_id: uuid,
  old_periods: total,
  new_periods: total,
  rate_paise: total,
  delta_paise: z.number().int(),
});

// --- reads: online only, never synced to a device (RF-043) ---
// `includes_tax` drives the GST label beside every total (RF-064).
const sums = {
  billed_paise: z.number().int(),
  collected_paise: z.number().int(),
  net_paise: z.number().int(),
  due_paise: total,
  credit_paise: total,
  includes_tax: z.boolean(),
} as const;

export const estimatedItemSchema = z.discriminatedUnion('source', [
  z.object({ source: z.literal('late_estimate'), rental_id: uuid, rental_line_id: uuid, late_periods: total, amount_paise: total }),
  z.object({ source: z.literal('proposed_charge'), rental_id: uuid, charge_id: uuid, kind: z.enum(chargeKinds), amount_paise: total }),
]);

export const customerBalanceSchema = z.object({ customer_id: uuid, ...sums, estimated_paise: total, deposit_held_paise: total });

export const statementEntrySchema = z.object({
  entry_id: uuid,
  type: z.enum(['charge_posted', 'payment_recorded', 'reversal']),
  qualifier: z.enum(['billed', 'collected']),
  posted_on: orgDate,
  charge_kind: z.enum(chargeKinds).nullable(),
  charge_id: uuid.nullable(),
  rental_id: uuid.nullable(),
  payment_method: z.enum(paymentMethods).nullable(),
  reference: z.string().nullable(),
  received_on: orgDate.nullable(),
  note: z.string().nullable(),
  reason_code: z.string().nullable(),
  reverses_entry_id: uuid.nullable(),
  reversed: z.boolean(),
  /** Signed effect on the net: a charge adds, a payment subtracts, a reversal does the opposite of its original (RF-038). */
  effect_paise: z.number().int(),
  running_net_paise: z.number().int(),
});

export const statementQuerySchema = z.object({ from: orgDate, to: orgDate });
export const customerStatementSchema = z.object({
  customer_id: uuid,
  customer_name: z.string(),
  from: orgDate,
  to: orgDate,
  opening_net_paise: z.number().int(),
  closing_net_paise: z.number().int(),
  entries: z.array(statementEntrySchema),
  balance: customerBalanceSchema,
  estimated: z.array(estimatedItemSchema),
});

export const maxReceivablesPage = 200;
export const receivablesQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(maxReceivablesPage).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
export const receivablesSummarySchema = z.object({ customer_count: total, total_due_paise: total, includes_tax: z.boolean() });
export const receivablesSchema = z.object({
  summary: receivablesSummarySchema,
  items: z.array(
    z.object({
      customer_id: uuid,
      customer_name: z.string(),
      due_paise: total,
      estimated_paise: total,
      last_payment_on: orgDate.nullable(),
      open_rentals: total,
    }),
  ),
});

export const chargeDetailSchema = z.object({
  charge_id: uuid,
  rental_id: uuid,
  rental_line_id: uuid.nullable(),
  kind: z.enum(chargeKinds),
  state: z.enum(chargeStates),
  amount_paise: paise,
  estimate_paise: paise.nullable(),
  amount_reason: z.enum(chargeAmountReasons).nullable(),
  note: z.string().nullable(),
  effective_from: orgDate,
  discrepancy_id: uuid.nullable(),
  finding_id: uuid.nullable(),
  action_id: uuid.nullable(),
  proposed_by: uuid.nullable(),
  proposed_at: instant,
  approver_type: z.enum(['user', 'system']).nullable(),
  decided_by: uuid.nullable(),
  decided_at: instant.nullable(),
  decision_reason: z.string().nullable(),
  self_approved: z.boolean(),
  approval: approvalEvaluationSchema.nullable(),
  /** Display hint only: charge.approve checks again under the member lock (RF-057, WSP-055). */
  solo_eligible: z.boolean(),
});

export const rentalMoneySchema = z.object({
  rental_id: uuid,
  ...sums,
  estimated_paise: total,
  deposit_held_paise: total,
  charges: z.array(chargeDetailSchema),
  payments: z.array(
    z.object({
      payment_id: uuid,
      amount_paise: paise,
      method: z.enum(paymentMethods),
      reference: z.string().nullable(),
      received_on: orgDate.nullable(),
      posted_on: orgDate,
      note: z.string().nullable(),
      reversed: z.boolean(),
    }),
  ),
  estimated: z.array(estimatedItemSchema),
});

export const pendingChargesSchema = z.object({
  items: z.array(z.object({ charge_id: uuid, kind: z.enum(chargeKinds), rental_id: uuid, since: instant, solo_eligible: z.boolean(), amount_paise: paise.optional() })),
});

export type ChargePropose = z.output<typeof chargeProposeSchema>;
export type ChargeApprove = z.output<typeof chargeApproveSchema>;
export type ChargeReject = z.output<typeof chargeRejectSchema>;
export type ChargeReverse = z.output<typeof chargeReverseSchema>;
export type PaymentRecord = z.output<typeof paymentRecordSchema>;
export type PaymentReverse = z.output<typeof paymentReverseSchema>;
export type LatePreview = z.output<typeof latePreviewResultSchema>;
export type ServicePreview = z.output<typeof servicePreviewResultSchema>;
export type ExtensionPreview = z.output<typeof extensionPreviewResultSchema>;
export type ApprovalEvaluationJson = z.output<typeof approvalEvaluationSchema>;
export type EstimatedItem = z.output<typeof estimatedItemSchema>;
export type CustomerBalance = z.output<typeof customerBalanceSchema>;
export type StatementEntry = z.output<typeof statementEntrySchema>;
export type CustomerStatement = z.output<typeof customerStatementSchema>;
export type Receivables = z.output<typeof receivablesSchema>;
export type ReceivablesSummary = z.output<typeof receivablesSummarySchema>;
export type ChargeDetail = z.output<typeof chargeDetailSchema>;
export type RentalMoney = z.output<typeof rentalMoneySchema>;
export type PendingCharges = z.output<typeof pendingChargesSchema>;
