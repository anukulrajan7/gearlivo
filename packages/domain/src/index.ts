export { can } from './can.ts';
export type { CanContext, OrgSettings, Role } from './can.ts';
export { APPROVE_KEYS, PERMISSION_KEYS, PLATFORM_ROLES, ROLES, getPermissionCell, platformCan } from './permission-matrix.ts';
export type { ApproveKey, PermissionCell, PermissionKey, PlatformKey, PlatformRole, ScopeRule } from './permission-matrix.ts';
export { GATE_CLASSES, ORG_STATES, checkGateRegistry, evaluateGate, gateVerdict } from './lifecycle-gate.ts';
export type { GateClass, GateClassMissing, GateOptions, GateVerdict, LifecycleBlocked, OrgState } from './lifecycle-gate.ts';
export { LIFECYCLE_REASONS, nextLifecycleState } from './lifecycle-transition.ts';
export type { InvalidLifecycleTransition, LifecycleReason, LifecycleTransitionInput } from './lifecycle-transition.ts';
export { ASSET_STATES, foundTarget, transitionAsset } from './asset-state.ts';
export type { AssetState, InvalidTransition } from './asset-state.ts';
export { normalizeSerial } from './serial.ts';
export type { NormalizedSerial, SerialInvalid } from './serial.ts';
export { CROCKFORD_ALPHABET, PUBLIC_CODE_LENGTH, generatePublicCode, isPublicCode } from './public-code.ts';
export type { RandomSourceShort } from './public-code.ts';
export { modelNameKey, normalizeAssetTag } from './catalog-keys.ts';
export type { AssetTagInvalid, NormalizedAssetTag } from './catalog-keys.ts';
export { formatBusinessId, parseBusinessId } from './business-id.ts';
export type { BusinessIdInvalid } from './business-id.ts';
export { CATEGORIES, MAX_EXTRA_SPECS, specAttributesFor, validateSpecs } from './spec-attributes.ts';
export type { AttributeRule, Category, ExtraSpec, FieldError, SpecInput } from './spec-attributes.ts';
export { MAX_PURCHASE_COST_PAISE, MAX_WARRANTY_YEARS, validateAssetFinancials } from './asset-fields.ts';
export type { AssetFinancials } from './asset-fields.ts';
export { QR_ERROR_CORRECTION, QR_QUIET_ZONE_MODULES, buildLabelModel, buildQrPayload } from './label.ts';
export type { LabelModel, LabelUnit } from './label.ts';
export { decideApproval, isSoloApprovalEligible, validateSoloApproval } from './solo-owner.ts';
export type {
  ApprovalDecision,
  ApprovalMember,
  DecideApprovalInput,
  SeparationOfDuties,
  SoloApproval,
  SoloApprovalInvalid,
  SoloEligibilityInput,
} from './solo-owner.ts';
export { canonicalJson } from './canonical-json.ts';
export { sha256Hex, utf8Bytes } from './sha256.ts';
export { payloadHash } from './payload-hash.ts';
export { assertNever } from './never.ts';
export type { Clock, IdGenerator, RandomSource } from './ports.ts';
export { err, isErr, isOk, ok } from './result.ts';
export type { Err, Ok, Result } from './result.ts';
export { ACTION_STATES, ACTION_TYPES, ENABLED_ACTION_TYPES, TERMINAL_ACTION_STATES, isActionTypeEnabled, isOpenActionState, isValidActionTransition, transitionAction } from './action-transition.ts';
export type { ActionMove, ActionState, ActionType, EnabledActionType, InvalidActionTransition } from './action-transition.ts';
export {
  ASSIGNEE_ROLES,
  BLOCK_REASONS,
  COMPLETION_EVIDENCE_STEP,
  INSPECT_REASONS,
  OUTCOMES_BY_TYPE,
  USER_CANCEL_REASONS,
  autoApprovalReason,
  canExecuteType,
  dueBucket,
  evaluateEligibility,
  isOutcomeForType,
} from './action-rules.ts';
export type { BlockReason, DueBucket, EligibilityTarget, Ineligible, IneligibleReason, InspectReason, OutcomeCode, RentalLineStatus, RentalStatus, UserCancelReason } from './action-rules.ts';
// --- rental-finance (S2-T2) ---
export { addDays, addMonths, daysBetween, isIsoDate, orgDateOf } from './org-date.ts';
export {
  DEFAULT_LATE_FEE_BP,
  MAX_BILLABLE_PERIODS,
  MAX_LATE_FEE_BP,
  MAX_PREVIEW_LINES,
  MAX_RATE_PAISE,
  PREVIEW_BASES,
  RATE_BASES,
  billablePeriods,
  buildRentalPreview,
  lateFeeEstimate,
  policyCoversDate,
  policyEffectiveOn,
  previewHash,
  rentAmountPaise,
  rupeesToPaise,
} from './pricing.ts';
export type {
  LateFeeEstimate,
  PeriodError,
  PreviewBasis,
  PreviewError,
  PricePolicy,
  PriceSnapshot,
  PriceSnapshotLine,
  RateBasis,
  RentalPreviewInput,
  RupeesError,
} from './pricing.ts';
// --- deposits (S2-T9) ---
export { checkDepositCollect, checkDepositReversal, checkDepositTake, depositBalance } from './deposit.ts';
export type { DepositBalance, DepositEntry, DepositRefusal, DepositReversalRefusal } from './deposit.ts';
export { CHARGE_KINDS, LEDGER_ENTRY_TYPES, MAX_LEDGER_AMOUNT_PAISE, PAYMENT_METHODS, ledgerNet, planReversal, rentDueOn, validateLedgerEntry } from './ledger.ts';
export type {
  ChargeKind,
  LedgerActor,
  LedgerEntryType,
  LedgerViolation,
  NewLedgerEntry,
  PaymentMethod,
  PostedEntry,
  RentDue,
  RentLine,
  ReversalRefusal,
} from './ledger.ts';
export {
  GST_STATES,
  OTP_MAX_RESENDS,
  OTP_MAX_WRONG,
  OTP_TTL_MS,
  PROPOSAL_TTL_MS,
  contactVersionStatus,
  generateOtp,
  gstinStateCode,
  hashOtp,
  isPin,
  legalNameKey,
  normalizeGstin,
  normalizePhone,
  otpMatches,
  otpSalt,
  resolveGstState,
} from './customer-rules.ts';
export type { ContactVersionStatus } from './customer-rules.ts';
export { LINK_PURPOSES, LINK_PURPOSE_CATALOG, computeLinkExpiry, deriveLinkState, endOfDayIn, isLinkPurpose, maskEmail } from './link.ts';
export type { LinkExpiryInput, LinkExpiryInvalid, LinkPurpose, LinkPurposeRule, LinkState, LinkStateInput } from './link.ts';
// --- contract PDF (S2-T10) ---
export { TERMS_PLACEHOLDERS, TERMS_V1, fillTerms, termsTemplateFor } from './terms.ts';
export type { TermsClause, TermsPlaceholder, TermsTemplate, TermsValues } from './terms.ts';
// --- rentals (S2-T6) ---
export { PLATFORM_TERMS_VERSION, RENTAL_STATUSES, isValidRentalTransition, splitDepositPaise, transitionRental } from './rental-rules.ts';
export type { InvalidRentalTransition } from './rental-rules.ts';
// --- return (S2-T8) ---
export { DUE_SOON_DAYS, latePeriods, lineDueState, returnTime } from './return-rules.ts';
export type { LineDueState } from './return-rules.ts';
// --- charges, payments and balances (S3-T1) ---
export {
  MAX_PAYMENT_REFERENCE_LENGTH,
  balanceOf,
  evaluateApprovalPoint,
  extensionDelta,
  lateEstimate,
  normalizePaymentReference,
  overpaymentExcess,
} from './money.ts';
export type {
  ApprovalEvaluation,
  ApprovalPoint,
  Balance,
  ExtensionDelta,
  ExtensionPreviewInvalid,
  LateEstimate,
  LateLine,
  NormalizedPaymentReference,
  PaymentReferenceInvalid,
} from './money.ts';
// --- notifications (S3-T5) ---
export {
  MAX_RETURN_OVERDUE_NOTICES,
  MAX_SEND_RETRIES,
  RETURN_OVERDUE_EVERY_WORKING_DAYS,
  RETURN_REMINDER_HOUR,
  deliveryStatusOf,
  deliveryStatuses,
  isPastSendBy,
  nextDeliveryStatus,
  orgInstantAt,
  planSendRetry,
  preferenceSuppression,
  resolveNoticeChannel,
  resolveNoticeLocale,
  returnReminderOccurrences,
  sendByOf,
  weekdayOf,
} from './notice-rules.ts';
export { cleanNoticeText } from './notice-text.ts';
export type {
  ChannelNotEnabled,
  DeliveryStatus,
  LocaleChoice,
  NoticeChannel,
  PreferenceCheck,
  ReturnReminderInput,
  ReturnReminderOccurrence,
  SendByFacts,
  SendByRule,
  SendRetryInput,
  SendRetryPlan,
  Weekday,
} from './notice-rules.ts';
export { IDEMPOTENCY_SAFE_MS, noticeFactHolds, planResend } from './notice-send-rules.ts';
export type { NoticeCurrentState, ResendInput, ResendPlan } from './notice-send-rules.ts';
