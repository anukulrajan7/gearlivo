import { z } from 'zod';

// Payload shapes of the secure-links commands (spec secure-links section 5). Strict objects: an unknown key is VALIDATION_FAILED.

const uuid = z.uuid();
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const linkRevokeReasons = ['manual', 'reissued', 'resource_closed'] as const;

// The lifetime is either a number of hours or a calendar day in the organization timezone (LNK-003); the server rejects both together.
const issueCommon = {
  expires_in_hours: z.number().int().min(1).max(2160).optional(),
  expires_on: isoDay.optional(),
  max_uses: z.number().int().min(1).max(1000).nullable().optional(),
  requires_otp: z.boolean().optional(),
  email_it: z.boolean().optional(),
};

// LNK-002: the target names exactly one resource. Purposes other than handover_ack are registered but disabled in slice 2 and are refused by the command.
export const linkIssueSchema = z.discriminatedUnion('purpose', [
  z.strictObject({ purpose: z.literal('handover_ack'), target: z.strictObject({ rental_line_id: uuid }), ...issueCommon }),
  z.strictObject({ purpose: z.literal('preference_opt_out'), target: z.strictObject({ recipient_id: uuid, notice_type: z.string().min(1).max(60) }), ...issueCommon }),
  z.strictObject({
    purpose: z.enum(['recipient_device_page', 'issue_report', 'extension_request', 'vendor_assignment', 'vendor_upload']),
    target: z.strictObject({ resource_id: uuid }),
    ...issueCommon,
  }),
]);

export const linkRevokeSchema = z.strictObject({ link_ref: z.string().min(1).max(64) });

export const linkOtpVerifySchema = z.strictObject({ code: z.string().regex(/^\d{6}$/) });

// Purpose actions carry a client command_id (LNK-022). The token is never part of a body.
export const linkActionEnvelopeSchema = z.strictObject({ command_id: uuid, payload: z.record(z.string(), z.unknown()).default({}) });

export type LinkIssue = z.output<typeof linkIssueSchema>;
export type LinkRevoke = z.output<typeof linkRevokeSchema>;
export type LinkOtpVerify = z.output<typeof linkOtpVerifySchema>;
export type LinkActionEnvelope = z.output<typeof linkActionEnvelopeSchema>;
