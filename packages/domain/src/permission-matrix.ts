export const ROLES = ['owner', 'operations', 'warehouse', 'technician'] as const;
export type Role = (typeof ROLES)[number];

export type ScopeRule =
  | 'assigned'
  | 'recipient_on_actions'
  | 'rental_level_amounts'
  | 'not_proposer_or_solo'
  | 'approval_policy_not_proposer'
  | 'not_proposer'
  | 'own_proposal'
  | 'rental_named'
  | 'one_rental'
  | 'within_subject_scope'
  | 'org_rates_setting';

export type PermissionCell = 'yes' | 'no' | { readonly scope: ScopeRule };

type Row = readonly [owner: PermissionCell, operations: PermissionCell, warehouse: PermissionCell, technician: PermissionCell];

const Y = 'yes';
const N = 'no';

function s(scope: ScopeRule): PermissionCell {
  return { scope };
}

const ALL: Row = [Y, Y, Y, Y];
const OWNER_ONLY: Row = [Y, N, N, N];
const OWNER_OPS: Row = [Y, Y, N, N];
const OWNER_OPS_WAREHOUSE: Row = [Y, Y, Y, N];
const OWNER_OPS_ASSIGNED: Row = [Y, Y, s('assigned'), s('assigned')];
const OWNER_OPS_TECH_ASSIGNED: Row = [Y, Y, N, s('assigned')];
const APPROVE_OWNER_OPS_POLICY: Row = [s('not_proposer_or_solo'), s('approval_policy_not_proposer'), N, N];
const APPROVE_OWNER_ONLY: Row = [s('not_proposer_or_solo'), N, N, N];

// Appendix A of workspace-and-team (WSP-019). One row per permission key, columns in ROLES order.
const MATRIX = {
  'asset.read': [Y, Y, Y, s('assigned')],
  'rental.read': [Y, Y, Y, N],
  'action.read': [Y, Y, Y, s('assigned')],
  'customer.read': [Y, Y, s('recipient_on_actions'), N],
  'vendor.read': OWNER_OPS,
  'finance.read': [Y, s('rental_level_amounts'), N, N],
  'report.read': OWNER_OPS,
  'evidence.view': [Y, Y, s('assigned'), s('assigned')],

  'org.create': ALL,
  'org.switch': ALL,
  'org.settings.manage': OWNER_ONLY,
  'member.manage': OWNER_ONLY,
  'approvalPolicy.manage': OWNER_ONLY,
  'session.revokeOthers': OWNER_ONLY,
  'ai.settings.manage': OWNER_ONLY,
  'legal.accept': ALL,
  'account.delete': ALL,
  'legal.dpa.accept': OWNER_ONLY,
  'org.close': OWNER_ONLY,
  'privacyRequest.manage': OWNER_ONLY,
  'securityNotice.read': OWNER_ONLY,
  'member.leave': ALL,
  'profile.update': ALL,
  'session.revoke': ALL,

  'rental.createDraft': OWNER_OPS,
  'rental.reserve': OWNER_OPS,
  'rental.cancel': OWNER_OPS,
  'rental.amendDates.propose': OWNER_OPS,
  'rental.amendDates.approve': APPROVE_OWNER_OPS_POLICY,
  // --- rentals (S2-T6) ---
  // Amendment A1 (GP-OQ-08): approves a pending "Cancel after reserve"; same cell as every other *.approve key.
  'rental.cancel.approve': APPROVE_OWNER_OPS_POLICY,
  'contract.render': OWNER_OPS,
  'handover.scanOut': OWNER_OPS_WAREHOUSE,
  'handover.removeScan': OWNER_OPS_WAREHOUSE,
  'handover.recordCondition': OWNER_OPS_WAREHOUSE,
  'handover.complete': OWNER_OPS_WAREHOUSE,
  'accessory.waiveAtDispatch': OWNER_OPS,
  'return.scanIn': OWNER_OPS_WAREHOUSE,
  'return.recordAccessories': OWNER_OPS_WAREHOUSE,
  'inspection.record': OWNER_OPS_TECH_ASSIGNED,
  'inspection.markReady': OWNER_OPS_TECH_ASSIGNED,

  'action.propose': OWNER_OPS,
  'action.approve': APPROVE_OWNER_OPS_POLICY,
  'action.assign': OWNER_OPS,
  'action.cancel': OWNER_OPS,
  'action.start': OWNER_OPS_ASSIGNED,
  'action.addObservation': OWNER_OPS_ASSIGNED,
  'action.reject': [Y, s('approval_policy_not_proposer'), N, N],
  'action.block': OWNER_OPS_ASSIGNED,
  'action.unblock': OWNER_OPS_ASSIGNED,
  'action.amend': OWNER_OPS,

  'deposit.record': OWNER_OPS,
  'deposit.release': OWNER_OPS,
  'deposit.adjust.propose': OWNER_OPS,
  'deposit.adjust.approve': APPROVE_OWNER_ONLY,
  // Amendment A2 (GP-OQ-22): owner rejects any pending adjustment; operations may only withdraw their own proposal.
  'deposit.adjust.reject': [Y, s('own_proposal'), N, N],
  'payment.record': [Y, s('rental_named'), N, N],

  'link.issue': OWNER_OPS,
  'link.revoke': OWNER_OPS,
  'evidence.capture': OWNER_OPS_ASSIGNED,
  'ai.finding.review': OWNER_OPS_TECH_ASSIGNED,
  'link.read': OWNER_OPS,

  'model.manage': OWNER_OPS,
  'asset.create': OWNER_OPS,
  'asset.update': OWNER_OPS,
  'asset.retire': OWNER_ONLY,
  'asset.markLost': OWNER_OPS,
  'asset.markFound': OWNER_OPS,
  'asset.cost.read': OWNER_ONLY,
  'label.print': OWNER_OPS_WAREHOUSE,

  'customer.manage': OWNER_OPS,
  'recipient.manage': OWNER_OPS,
  'contact.change': OWNER_OPS,

  'vendor.manage': OWNER_OPS,
  'vendorAssignment.manage': OWNER_OPS,
  'vendorAssignment.verify': OWNER_OPS_TECH_ASSIGNED,
  'vendorAssignment.cost.approve': APPROVE_OWNER_OPS_POLICY,
  'vendor.handoff': OWNER_OPS_ASSIGNED,
  'vendor.receiveBack': OWNER_OPS_ASSIGNED,

  'service.quarantine': [Y, Y, Y, s('assigned')],
  'replacement.reserve': OWNER_OPS,
  'replacement.complete': OWNER_OPS,
  'repair.recordDiagnosis': OWNER_OPS_TECH_ASSIGNED,
  'repair.recordResult': OWNER_OPS_TECH_ASSIGNED,
  'repair.recordCost': OWNER_OPS,
  'repair.verify': OWNER_OPS,

  'payment.reverse': OWNER_ONLY,
  'pricePolicy.manage': [Y, s('org_rates_setting'), N, N],
  'charge.propose': OWNER_OPS,
  'charge.approve': APPROVE_OWNER_ONLY,
  'charge.reject': [s('not_proposer'), s('own_proposal'), N, N],
  'charge.reverse': OWNER_ONLY,
  'invoice.manage': [Y, s('one_rental'), N, N],
  'invoiceTemplate.manage': OWNER_ONLY,
  'billingSchedule.manage': OWNER_ONLY,
  'taxSettings.manage': OWNER_ONLY,
  'taxInvoice.issue': OWNER_ONLY,
  'creditNote.propose': OWNER_ONLY,
  'creditNote.approve': APPROVE_OWNER_ONLY,

  'ai.proposal.review': OWNER_OPS,
  'ai.intake.create': OWNER_OPS,

  'notice.read': OWNER_OPS,
  'notice.retry': OWNER_OPS,
  'notificationPreference.manage': OWNER_OPS,
  'orgContact.manage': OWNER_ONLY,

  'history.export': OWNER_ONLY,
  'audit.read': OWNER_ONLY,

  'export.request': OWNER_OPS,

  'import.run': OWNER_OPS,
  'import.revert': OWNER_ONLY,
  'demo.manage': OWNER_ONLY,

  'conversation.read': [Y, s('within_subject_scope'), N, N],
  'conversation.open': OWNER_OPS,
  'conversation.close': OWNER_OPS,
  'message.send': OWNER_OPS,
  'message.redact': OWNER_ONLY,
  'messagingConsent.revoke': OWNER_OPS,
  'messaging.manage': OWNER_ONLY,

  'receptionist.manage': OWNER_ONLY,
  'call.read': OWNER_OPS,
  'call.recording.play': OWNER_OPS,
  'call.review': [s('not_proposer'), s('not_proposer'), N, N],

  'plan.read': OWNER_ONLY,
  'plan.manage': OWNER_ONLY,
  'billingProfile.manage': OWNER_ONLY,
  'referral.read': OWNER_ONLY,

  'supportAccess.manage': OWNER_ONLY,
  'supportAccess.read': OWNER_ONLY,
  'serviceOrder.read': OWNER_OPS,
  'serviceOrder.confirm': OWNER_ONLY,

  // --- smart-actions (S2-T5) ---
  // Interim completion path in slice 2 (SA-013, SA-020): owner and operations only, until the owning feature commands land.
  'action.complete': OWNER_OPS,

  // --- contract (S2-T10) ---
  // The contract PDF shows rates, deposit and totals, so warehouse is excluded (GP-S05).
  'contract.read': OWNER_OPS,
} as const satisfies Record<string, Row>;

export type PermissionKey = keyof typeof MATRIX;

export const PERMISSION_KEYS = Object.keys(MATRIX) as readonly PermissionKey[];

export function getPermissionCell(role: Role, key: PermissionKey): PermissionCell {
  const row: Row = MATRIX[key];
  return row[ROLES.indexOf(role)] ?? N;
}

export const APPROVE_KEYS = [
  'action.approve',
  'rental.amendDates.approve',
  'rental.cancel.approve',
  'deposit.adjust.approve',
  'charge.approve',
  'vendorAssignment.cost.approve',
  'creditNote.approve',
] as const satisfies readonly PermissionKey[];

export type ApproveKey = (typeof APPROVE_KEYS)[number];

export const PLATFORM_ROLES = ['platform_owner', 'platform_support'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

const PLATFORM_MATRIX = {
  'platform.org.read': [true, true],
  'platform.org.manage': [true, false],
  'platform.support.open': [true, true],
  'platform.serviceOrder.manage': [true, true],
  'platform.maintenance.announce': [true, false],
  'platform.billing.read': [true, false],
  'platform.billing.manage': [true, false],
  'platform.referral.manage': [true, false],
  'platform.metrics.read': [true, false],
  'platform.kitOrder.manage': [true, false],
  'platform.breach.notify': [true, false],
} as const satisfies Record<string, readonly [boolean, boolean]>;

export type PlatformKey = keyof typeof PLATFORM_MATRIX;

export function platformCan(role: PlatformRole, key: PlatformKey): boolean {
  return PLATFORM_MATRIX[key][PLATFORM_ROLES.indexOf(role)] ?? false;
}
