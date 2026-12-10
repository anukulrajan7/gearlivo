import { z } from 'zod';

export const memberRoles = ['owner', 'operations', 'warehouse', 'technician'] as const;
export const fleetSizeBands = ['up_to_50', '51_150', '151_250', '251_500', 'over_500'] as const;
export const startChoices = ['my_file', 'one_laptop'] as const;
export const locales = ['en-IN', 'hi-IN', 'te-IN', 'ta-IN', 'kn-IN', 'mr-IN', 'bn-IN'] as const;
export const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export const approvalPoints = ['depositAdjustment', 'chargeFee', 'cancellationAfterReservation', 'replacement', 'extension', 'vendorCostOverEstimate'] as const;
export const lifecycleReasons = ['trial_started', 'trial_converted', 'trial_expired', 'payment_failed', 'payment_recovered', 'owner_closed', 'owner_reopened', 'abandoned'] as const;

function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const timezone = z.string().refine(isTimezone, 'Must be an IANA timezone');
const email = z.email().transform((value) => value.trim().toLowerCase());
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

// WSP-020: hours per weekday. A weekday with no entry is closed.
export const workingHoursSchema = z.partialRecord(
  z.enum(weekdays),
  z.object({ open: hhmm, close: hhmm }).refine((hours) => hours.open < hours.close, 'open must be before close'),
);

export const orgCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  timezone: timezone.default('Asia/Kolkata'),
  businessContactEmail: email,
  businessPhone: z.string().trim().min(1).max(32).optional(),
  fleetSizeBand: z.enum(fleetSizeBands).optional(),
  startChoice: z.enum(startChoices).default('my_file'),
  termsAccepted: z.boolean(),
});

export const memberInviteSchema = z.object({ email, role: z.enum(memberRoles) });
export const memberInviteIdSchema = z.object({ inviteId: z.uuid() });
export const memberAcceptInviteSchema = z.object({ token: z.string().min(20).max(200), termsAccepted: z.boolean() });
export const memberChangeRoleSchema = z.object({ memberId: z.uuid(), role: z.enum(memberRoles) });
export const memberRemoveSchema = z.object({ memberId: z.uuid() });
export const memberLeaveSchema = z.object({});

export const orgSettingsUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    businessContactEmail: email.optional(),
    businessPhone: z.string().trim().min(1).max(32).nullable().optional(),
    timezone: timezone.optional(),
    workingHours: workingHoursSchema.optional(),
    operationsCanSetRates: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Send at least one setting');

const approvalPoint = z.object({ enabled: z.boolean(), thresholdPaise: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable().optional() });

export const approvalPolicyUpdateSchema = z.object({
  points: z
    .object({
      depositAdjustment: approvalPoint.refine((point) => point.enabled, 'Deposit adjustment is always on'),
      chargeFee: approvalPoint,
      cancellationAfterReservation: approvalPoint,
      replacement: approvalPoint,
      extension: approvalPoint,
      vendorCostOverEstimate: approvalPoint,
    })
    .strict(),
});

export const profileUpdateSchema = z
  .object({ displayName: z.string().trim().min(1).max(80).optional(), preferredLocale: z.enum(locales).optional() })
  .refine((value) => Object.keys(value).length > 0, 'Send at least one field');

export const sessionRevokeSchema = z.object({ memberId: z.uuid() });

export type OrgCreateInput = z.output<typeof orgCreateSchema>;
export type ApprovalPolicyPoints = z.output<typeof approvalPolicyUpdateSchema>['points'];
