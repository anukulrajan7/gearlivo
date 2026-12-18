import { z } from 'zod';

// Payload shapes of the smart-actions commands. Strict objects: an unknown key is VALIDATION_FAILED.
// There is no title, description, category or priority field anywhere (SA-016, SA-055). The type list is a closed enum of the guardrails.
// The literals mirror packages/domain (contracts imports no other package); a domain test keeps the two lists equal.

const uuid = z.uuid();
const expectedVersion = z.number().int().min(1);
const instant = z.iso.datetime({ offset: true });

export const actionTypeValues = ['DELIVER', 'COLLECT', 'RETURN', 'INSPECT', 'REPAIR', 'REPLACE', 'EXTEND'] as const;
const rentalTypes = new Set<string>(['DELIVER', 'COLLECT', 'RETURN', 'REPLACE', 'EXTEND']);

export const actionProposeSchema = z
  .strictObject({
    type: z.enum(actionTypeValues),
    rental_id: uuid.optional(),
    asset_id: uuid.optional(),
    rental_line_ids: z.array(uuid).min(1).max(60).optional(),
    reason_code: z.enum(['post_return', 'post_repair', 'fault_check', 'periodic']).optional(),
    assignee_id: uuid.optional(),
    due_at: instant.optional(),
  })
  .superRefine((value, ctx) => {
    const issue = (path: string, message: string): void => {
      ctx.addIssue({ code: 'custom', path: [path], message });
    };
    if (value.rental_id === undefined && value.asset_id === undefined) issue('rental_id', 'An action needs a rental or an asset');
    if (value.rental_line_ids !== undefined) {
      if (new Set(value.rental_line_ids).size !== value.rental_line_ids.length) issue('rental_line_ids', 'Each line can be listed once');
      if (value.rental_id === undefined) issue('rental_id', 'Lines need their rental');
    }
    if (rentalTypes.has(value.type)) {
      if (value.rental_id === undefined) issue('rental_id', `${value.type} needs a rental`);
      if (value.rental_line_ids === undefined) issue('rental_line_ids', `${value.type} needs at least one line`);
    } else if (value.asset_id === undefined) {
      issue('asset_id', `${value.type} needs an asset`);
    }
    if (value.type === 'INSPECT' && value.reason_code === undefined) issue('reason_code', 'INSPECT needs a reason code');
    if (value.type !== 'INSPECT' && value.reason_code !== undefined) issue('reason_code', 'Only INSPECT takes a reason code');
    if ((value.assignee_id === undefined) !== (value.due_at === undefined)) issue('due_at', 'An assignee and a due time come together');
  });

export const actionAssignSchema = z.strictObject({
  action_id: uuid,
  expected_version: expectedVersion,
  assignee_id: uuid,
  due_at: instant,
});

export const actionStartSchema = z.strictObject({
  action_id: uuid,
  expected_version: expectedVersion,
  occurred_at: instant.optional(),
});

export const actionCompleteSchema = z.strictObject({
  action_id: uuid,
  expected_version: expectedVersion,
  outcome_code: z.enum(['delivered_acknowledged', 'returned', 'inspection_passed', 'inspection_failed', 'repaired', 'not_repairable', 'replacement_delivered', 'dates_extended']),
  effect: z.strictObject({ kind: z.enum(['handover', 'return', 'inspection']), id: uuid }).optional(),
});

export const actionCancelSchema = z.strictObject({
  action_id: uuid,
  expected_version: expectedVersion,
  reason: z.enum(['withdrawn', 'no_longer_needed', 'customer_changed_mind']),
});

export const actionBlockSchema = z.strictObject({
  action_id: uuid,
  expected_version: expectedVersion,
  reason: z.enum(['awaiting_stock', 'awaiting_vendor', 'awaiting_customer', 'awaiting_parts']),
});

export const actionUnblockSchema = z.strictObject({
  action_id: uuid,
  expected_version: expectedVersion,
});

// SA-043, SA-044: one plain-text note of 1 to 500 characters on one of the caller's own events.
export const actionAddObservationSchema = z.strictObject({
  action_id: uuid,
  event_id: uuid,
  body: z.string().trim().min(1).max(500),
});

export type ActionPropose = z.output<typeof actionProposeSchema>;
export type ActionAssign = z.output<typeof actionAssignSchema>;
export type ActionStart = z.output<typeof actionStartSchema>;
export type ActionComplete = z.output<typeof actionCompleteSchema>;
export type ActionCancel = z.output<typeof actionCancelSchema>;
export type ActionBlock = z.output<typeof actionBlockSchema>;
export type ActionUnblock = z.output<typeof actionUnblockSchema>;
export type ActionAddObservation = z.output<typeof actionAddObservationSchema>;
