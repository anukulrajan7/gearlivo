import { z } from 'zod';
import { handoverManualReasons } from './handover-commands.ts';

// Payload shapes of the return and inspection commands (spec rental-golden-path section 5). Strict objects: an unknown key is VALIDATION_FAILED.

const uuid = z.uuid();
const instant = z.iso.datetime({ offset: true });

// GP-023, GP-072: at a return the two answers are "Came back" and "Missing".
export const returnAccessoryAnswers = ['came_back', 'missing'] as const;

const lineFields = { action_id: uuid, rental_line_id: uuid };

// GP-022, GP-011, GP-OQ-24: one command per received laptop. occurred_at is the device scan time already corrected by the device-to-server offset (GP-081, GP-OQ-25).
export const returnScanInSchema = z
  .strictObject({
    ...lineFields,
    serial: z.string().trim().min(1).max(128),
    method: z.enum(['scan', 'manual']),
    manual_reason: z.enum(handoverManualReasons).optional(),
    occurred_at: instant.optional(),
  })
  .superRefine((value, ctx) => {
    if ((value.method === 'manual') !== (value.manual_reason !== undefined)) ctx.addIssue({ code: 'custom', path: ['manual_reason'], message: 'A manual entry names its reason, a scan names none' });
  });

export const returnRecordAccessoriesSchema = z.strictObject({
  ...lineFields,
  items: z.array(z.strictObject({ name: z.string().trim().min(1).max(60), answer: z.enum(returnAccessoryAnswers) })).min(1).max(12),
  occurred_at: instant.optional(),
});

// GP-026: the closed checklist of an inspection, each check answered pass or fail, and the closed list of typed findings. Adding a value is a vocabulary change (no free text).
export const inspectionCheckKeys = ['powers_on', 'display', 'keyboard_trackpad', 'ports', 'battery', 'body'] as const;
export const inspectionCheckResults = ['pass', 'fail'] as const;
export const inspectionFindingTypes = ['screen_damage', 'keyboard_trackpad_fault', 'port_damage', 'battery_fault', 'body_damage', 'wont_power_on', 'liquid_damage'] as const;
export const inspectionGrades = ['A', 'B', 'C', 'D'] as const;
export const inspectionOutcomes = ['ready', 'needs_repair'] as const;

// GP-023, GP-043: the closed discrepancy kinds (vocabulary discrepancy.type).
export const discrepancyKinds = ['accessory_missing', 'custody_fact_rejected', 'wrong_unit_returned', 'serial_mismatch_override'] as const;

export const inspectionRecordSchema = z
  .strictObject({
    action_id: uuid,
    checks: z.array(z.strictObject({ key: z.enum(inspectionCheckKeys), result: z.enum(inspectionCheckResults) })).length(inspectionCheckKeys.length),
    grade: z.enum(inspectionGrades),
    findings: z.array(z.strictObject({ check_key: z.enum(inspectionCheckKeys), type: z.enum(inspectionFindingTypes) })).max(14),
    outcome: z.enum(inspectionOutcomes),
    occurred_at: instant.optional(),
  })
  .superRefine((value, ctx) => {
    const keys = value.checks.map((check) => check.key);
    if (new Set(keys).size !== keys.length) ctx.addIssue({ code: 'custom', path: ['checks'], message: 'Each check is answered once' });
    const failed = new Set(value.checks.filter((check) => check.result === 'fail').map((check) => check.key));
    value.findings.forEach((finding, index) => {
      if (!failed.has(finding.check_key)) ctx.addIssue({ code: 'custom', path: ['findings', index, 'check_key'], message: 'A finding belongs to a failed check' });
    });
    const pairs = value.findings.map((finding) => `${finding.check_key}:${finding.type}`);
    if (new Set(pairs).size !== pairs.length) ctx.addIssue({ code: 'custom', path: ['findings'], message: 'Each finding is recorded once' });
    if (value.outcome === 'ready' && (failed.size > 0 || value.findings.length > 0)) ctx.addIssue({ code: 'custom', path: ['outcome'], message: 'Ready needs every check passed and no finding' });
  });

// GP-027, GP-054: marks the unit available after a passed inspection. It names the unit, not the action, because the blockers belong to the unit.
export const inspectionMarkReadySchema = z.strictObject({ asset_id: uuid });

// GP-054, GP-059: the closed blocker codes a refused markReady lists in extensions.blockers; the copy keys are gp.inspect.blocker*.
export const markReadyBlockerCodes = ['not_passed', 'undecided_finding', 'open_discrepancy', 'open_service_action'] as const;

export type ReturnScanIn = z.output<typeof returnScanInSchema>;
export type ReturnRecordAccessories = z.output<typeof returnRecordAccessoriesSchema>;
export type InspectionRecord = z.output<typeof inspectionRecordSchema>;
export type InspectionMarkReady = z.output<typeof inspectionMarkReadySchema>;

// GP-020, GP-051: the due list is computed at read time and stores nothing. Rows are lines that are out, grouped overdue (end date before today in the org timezone) and soon
// (end date today up to 7 days ahead). The money columns are absent for a role without finance.read (a warehouse user sees none), and customer_name for a role without customer.read.
export const dueWindowDays = 7 as const;

export const dueRowSchema = z.object({
  rental_line_id: uuid,
  rental_id: uuid,
  asset_id: uuid,
  business_id: z.string(),
  model_name: z.string(),
  recipient_id: uuid,
  customer_id: uuid,
  customer_name: z.string().optional(),
  rate_basis: z.enum(['daily', 'weekly', 'monthly']),
  end_on: z.string(),
  days_late: z.number().int().min(0),
  late_periods: z.number().int().min(0),
  rate_paise: z.string().nullable().optional(),
  late_fee_estimate_paise: z.string().nullable().optional(),
  expected_deposit_paise: z.string().nullable().optional(),
});

export const dueListSchema = z.object({
  as_of: z.string(),
  window_days: z.literal(dueWindowDays),
  overdue_count: z.number().int().min(0),
  soon_count: z.number().int().min(0),
  groups: z.object({ overdue: z.array(dueRowSchema), soon: z.array(dueRowSchema) }),
});

export type DueRow = z.output<typeof dueRowSchema>;
export type DueList = z.output<typeof dueListSchema>;
