import { z } from 'zod';

export interface ErrorEntry {
  code: string;
  status: number;
  title: string;
  copyKey: string;
  retryable: boolean;
}

// Spec commands-and-sync section 5.2 owns this list. A code is added there first, then here (STD-API-21).
// The three TRANSPORT codes at the end already existed in the T0 onError and are not in section 5.2 yet.
const entries = [
  { code: 'UNAUTHENTICATED', status: 401, title: 'Authentication required', copyKey: 'cmd.error.unauthenticated', retryable: false },
  { code: 'FORBIDDEN', status: 403, title: 'Forbidden', copyKey: 'cmd.error.forbidden', retryable: false },
  { code: 'ORG_MISMATCH', status: 403, title: 'Organization mismatch', copyKey: 'cmd.error.orgMismatch', retryable: false },
  { code: 'RESERVATION_CONFLICT', status: 409, title: 'Reservation conflict', copyKey: 'cmd.error.reservationConflict', retryable: false },
  { code: 'STALE_STATE', status: 409, title: 'Stale state', copyKey: 'cmd.error.staleState', retryable: false },
  { code: 'SERIAL_DUPLICATE', status: 409, title: 'Serial already in use', copyKey: 'cat.error.serialDuplicate', retryable: false },
  { code: 'MODEL_DUPLICATE', status: 409, title: 'Model already exists', copyKey: 'cat.error.modelDuplicate', retryable: false },
  { code: 'INVALID_TRANSITION', status: 409, title: 'Invalid transition', copyKey: 'cmd.error.invalidTransition', retryable: false },
  { code: 'COMMAND_EXPIRED', status: 410, title: 'Command expired', copyKey: 'cmd.error.commandExpired', retryable: false },
  { code: 'VALIDATION_FAILED', status: 422, title: 'Validation failed', copyKey: 'cmd.error.validationFailed', retryable: false },
  { code: 'IDEMPOTENCY_KEY_REUSED', status: 422, title: 'Idempotency key reused', copyKey: 'cmd.error.idempotencyKeyReused', retryable: false },
  { code: 'UNSUPPORTED_VERSION', status: 426, title: 'Unsupported version', copyKey: 'cmd.error.unsupportedVersion', retryable: false },
  { code: 'LAST_OWNER', status: 409, title: 'Last owner', copyKey: 'wsp.error.lastOwner', retryable: false },
  { code: 'ALREADY_MEMBER', status: 409, title: 'Already a member', copyKey: 'wsp.error.alreadyMember', retryable: false },
  { code: 'INVITE_INVALID', status: 410, title: 'Invite no longer valid', copyKey: 'wsp.error.inviteInvalid', retryable: false },
  { code: 'INVITE_EMAIL_MISMATCH', status: 403, title: 'Invite email mismatch', copyKey: 'wsp.error.inviteEmailMismatch', retryable: false },
  { code: 'ORG_LIFECYCLE_BLOCKED', status: 403, title: 'Blocked by workspace state', copyKey: 'wsp.error.lifecycleBlocked', retryable: false },
  { code: 'PLAN_LIMIT_REACHED', status: 402, title: 'Plan limit reached', copyKey: 'wsp.error.planLimit', retryable: false },
  { code: 'LEGAL_ACCEPTANCE_REQUIRED', status: 428, title: 'Legal acceptance required', copyKey: 'wsp.error.legalAcceptanceRequired', retryable: false },
  { code: 'RATE_LIMITED', status: 429, title: 'Too many requests', copyKey: 'cmd.error.rateLimited', retryable: true },
  { code: 'NOT_FOUND', status: 404, title: 'Not found', copyKey: 'common.notAvailable', retryable: false },
  { code: 'OTP_INVALID', status: 422, title: 'Code not valid', copyKey: 'common.otp.invalid', retryable: false },
  { code: 'BAD_REQUEST', status: 400, title: 'Bad request', copyKey: 'common.error.badRequest', retryable: false },
  { code: 'PAYLOAD_TOO_LARGE', status: 413, title: 'Payload too large', copyKey: 'common.error.payloadTooLarge', retryable: false },
  // --- smart-actions (S2-T5) ---
  { code: 'DUPLICATE_OPEN_ACTION', status: 409, title: 'Open action already exists', copyKey: 'sa.error.duplicateOpen', retryable: false },
  { code: 'ACTION_TARGET_INELIGIBLE', status: 409, title: 'Target not eligible', copyKey: 'sa.error.targetIneligible', retryable: false },
  { code: 'ASSIGNEE_INELIGIBLE', status: 422, title: 'Assignee not eligible', copyKey: 'sa.error.assigneeIneligible', retryable: false },
  { code: 'OBSERVATION_EXISTS', status: 409, title: 'Note already saved', copyKey: 'sa.error.observationExists', retryable: false },
  { code: 'ACTION_TYPE_DISABLED', status: 422, title: 'Action type not available', copyKey: 'sa.error.typeDisabled', retryable: false },
  { code: 'EVIDENCE_MISSING', status: 422, title: 'Evidence missing', copyKey: 'cmd.error.evidenceMissing', retryable: false },
  { code: 'EFFECT_REF_INVALID', status: 422, title: 'Effect reference not valid', copyKey: 'sa.error.effectRefInvalid', retryable: false },
  { code: 'SCOPE_CHECK_MISSING', status: 500, title: 'Internal error', copyKey: 'common.error.internal', retryable: false },
  // --- evidence (S2-T4): spec evidence-video-ai sections 5 and 5.x ---
  { code: 'MEDIA_LIMIT_EXCEEDED', status: 413, title: 'Media limit exceeded', copyKey: 'cmd.error.mediaLimitExceeded', retryable: false },
  { code: 'UPLOAD_INCOMPLETE', status: 422, title: 'Upload incomplete', copyKey: 'cmd.error.uploadIncomplete', retryable: true },
  { code: 'UPLOAD_EXPIRED', status: 410, title: 'Upload expired', copyKey: 'cmd.error.uploadExpired', retryable: false },
  // --- customers (S2-T1) ---
  { code: 'CONTACT_UNVERIFIED', status: 409, title: 'Contact not verified', copyKey: 'cur.error.contactUnverified', retryable: false },
  { code: 'RECIPIENT_HOLDS_DEVICES', status: 409, title: 'Recipient holds devices', copyKey: 'cur.error.recipientHoldsDevices', retryable: false },
  { code: 'RECIPIENT_INACTIVE', status: 409, title: 'Recipient inactive', copyKey: 'cur.error.recipientInactive', retryable: false },
  { code: 'INTERNAL', status: 500, title: 'Internal error', copyKey: 'common.error.internal', retryable: true },
  // --- rental-finance (S2-T2) ---
  { code: 'POLICY_WINDOW_OVERLAP', status: 409, title: 'Price window overlaps', copyKey: 'rf.error.policyOverlap', retryable: false },
  { code: 'POLICY_DATE_INVALID', status: 422, title: 'Price start date not allowed', copyKey: 'rf.error.policyDateInvalid', retryable: false },
  { code: 'NO_PRICE_POLICY', status: 422, title: 'No price for this model and basis', copyKey: 'rf.error.noPolicy', retryable: false },
  { code: 'ALREADY_REVERSED', status: 409, title: 'Already reversed', copyKey: 'rf.error.alreadyReversed', retryable: false },
  // --- rentals (S2-T6): spec commands-and-sync section 5.2 rows for PRICE_CHANGED (rental-finance), APPROVAL_REQUIRED (smart-actions) and ASSET_HAS_RESERVATIONS (asset-catalog) ---
  { code: 'PRICE_CHANGED', status: 409, title: 'Price changed', copyKey: 'rf.error.priceChanged', retryable: false },
  { code: 'APPROVAL_REQUIRED', status: 403, title: 'Approval required', copyKey: 'cmd.error.approvalRequired', retryable: false },
  { code: 'ASSET_HAS_RESERVATIONS', status: 409, title: 'Unit has reservations', copyKey: 'cat.error.hasReservations', retryable: false },
  // --- secure-links (S2-T3). LNK-012, LNK-023, spec section 5.2 additions. ---
  { code: 'LINK_INVALID', status: 404, title: 'Link not valid', copyKey: 'shl.link.invalid.body', retryable: false },
  { code: 'LINK_OTP_REQUIRED', status: 401, title: 'Code required', copyKey: 'lnk.error.otpRequired', retryable: false },
  { code: 'LINK_CONTACT_UNAVAILABLE', status: 409, title: 'No verified contact', copyKey: 'lnk.error.contactUnavailable', retryable: false },
  // --- handover (S2-T7): spec commands-and-sync section 5.2 rows for SERIAL_MISMATCH and ACCESSORY_UNRESOLVED (rental-golden-path) ---
  { code: 'SERIAL_MISMATCH', status: 409, title: 'Serial mismatch', copyKey: 'cmd.error.serialMismatch', retryable: false },
  { code: 'ACCESSORY_UNRESOLVED', status: 422, title: 'Accessory unresolved', copyKey: 'gp.error.accessoryUnresolved', retryable: false },
  // --- deposits (S2-T9): spec commands-and-sync section 5.2 row for DEPOSIT_ALREADY_RELEASED (rental-golden-path) ---
  { code: 'DEPOSIT_ALREADY_RELEASED', status: 409, title: 'Deposit already released', copyKey: 'gp.error.depositReleased', retryable: false },
  // --- charges and payments (S3-T1): spec commands-and-sync section 5.2 rows of rental-finance ---
  { code: 'DUPLICATE_PAYMENT_REFERENCE', status: 409, title: 'Payment reference already recorded', copyKey: 'rf.error.duplicateReference', retryable: false },
  { code: 'OVERPAYMENT_NEEDS_CONFIRMATION', status: 409, title: 'Payment exceeds the balance and was not confirmed', copyKey: 'rf.error.overpayment', retryable: false },
  { code: 'CHARGE_DUPLICATE_LINK', status: 409, title: 'Charge is already linked to that source', copyKey: 'rf.error.chargeDuplicateLink', retryable: false },
  { code: 'CHARGE_LINK_REQUIRED', status: 422, title: 'Charge needs a linked source', copyKey: 'rf.error.chargeLinkRequired', retryable: false },
  { code: 'INVOICE_EMPTY', status: 422, title: 'No billed charge was selected', copyKey: 'rf.error.invoiceEmpty', retryable: false },
] as const satisfies readonly ErrorEntry[];

export const errorRegistry: readonly ErrorEntry[] = entries;

export const errorCodes = entries.map((e) => e.code);

export type ErrorCode = (typeof entries)[number]['code'];

export const problemTypeBase = 'https://gearlivo.com/problems';

export const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string(),
  instance: z.string(),
  code: z.string(),
  request_id: z.string(),
  field_errors: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
  // Typed extra facts of one code: RESERVATION_CONFLICT lists conflicts and alternatives (GP-005), PRICE_CHANGED the new preview and delta (GP-056).
  extensions: z.record(z.string(), z.unknown()).optional(),
});

export type Problem = z.infer<typeof problemSchema>;

export interface FieldError {
  field: string;
  message: string;
}

export interface ProblemOptions {
  instance: string;
  requestId: string;
  detail?: string;
  fieldErrors?: readonly FieldError[];
  extensions?: Readonly<Record<string, unknown>>;
}

export function errorEntry(code: ErrorCode): ErrorEntry {
  const found = entries.find((e) => e.code === code);
  if (!found) throw new Error(`Unknown error code ${code}`);
  return found;
}

export function problemFor(code: ErrorCode, options: ProblemOptions): Problem {
  const entry = errorEntry(code);
  return {
    type: `${problemTypeBase}/${code.toLowerCase()}`,
    title: entry.title,
    status: entry.status,
    detail: options.detail ?? entry.title,
    instance: options.instance,
    code,
    request_id: options.requestId,
    ...(options.fieldErrors && options.fieldErrors.length > 0 ? { field_errors: [...options.fieldErrors] } : {}),
    ...(options.extensions ? { extensions: { ...options.extensions } } : {}),
  };
}
