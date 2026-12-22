export const pathKinds = ['online-only', 'offline-capable', 'link-api', 'public-api', 'inbound-webhook', 'read'] as const;

export type PathKind = (typeof pathKinds)[number];

export const commandTypes = [
  'model.create',
  'model.update',
  'asset.create',
  'asset.update',
  'asset.retire',
  'asset.markLost',
  'asset.markFound',
  'label.generate',
  'org.create',
  'member.invite',
  'member.resendInvite',
  'member.revokeInvite',
  'member.acceptInvite',
  'member.changeRole',
  'member.remove',
  'member.leave',
  'org.settings.update',
  'approvalPolicy.update',
  'profile.update',
  'session.revoke',
  // --- smart-actions (S2-T5) ---
  'action.propose',
  'action.assign',
  'action.start',
  'action.complete',
  'action.cancel',
  'action.block',
  'action.unblock',
  'action.addObservation',
  // --- rental-finance (S2-T2) ---
  'pricePolicy.create',
  'pricePolicy.supersede',
  'pricing.preview',
  // --- evidence (S2-T4) ---
  'evidence.createUpload',
  'evidence.completeUpload',
  'evidence.download',
  // --- customers (S2-T1) ---
  'customer.create',
  'customer.update',
  'recipient.create',
  'recipient.update',
  'recipient.deactivate',
  'contact.change.propose',
  'contact.verify',
  'contact.resendVerification',
  // --- secure-links (S2-T3) ---
  'link.issue',
  'link.revoke',
  'link.resolve',
  'link.otp.request',
  'link.otp.verify',
  'handover.acknowledge',
  // --- rentals (S2-T6) ---
  'rental.createDraft',
  'rental.reserve',
  'rental.cancel',
  'rental.cancel.approve',
  // --- handover (S2-T7) ---
  'handover.scanOut',
  'handover.removeScan',
  'handover.recordAccessories',
  'handover.waive',
  'handover.acknowledgeOnDevice',
  // --- deposits (S2-T9) ---
  'deposit.record',
  'deposit.release',
  'deposit.adjust.propose',
  'deposit.adjust.approve',
  'deposit.adjust.reject',
  'deposits.pendingAdjustments',
  // --- return (S2-T8) ---
  'return.scanIn',
  'return.recordAccessories',
  'inspection.record',
  'inspection.markReady',
  // --- charges and payments (S3-T1) ---
  'charge.propose',
  'charge.approve',
  'charge.reject',
  'charge.reverse',
  'payment.record',
  'payment.reverse',
  'finance.customerBalance',
  'finance.statement',
  'finance.receivables',
  'finance.receivables.summary',
  'finance.rentalMoney',
  'charges.pendingApproval',
  // --- draft invoices (S3-T2) ---
  'invoice.createDraft',
  'invoice.renderPdf',
] as const;

export type CommandType = (typeof commandTypes)[number];

export type CommandRegistry<T extends string> = Readonly<Record<T, PathKind>>;

export function classifyCommands<const T extends string>(_types: readonly T[], kinds: CommandRegistry<NoInfer<T>>): CommandRegistry<T> {
  return kinds;
}

export const commandRegistry = classifyCommands(commandTypes, {
  'model.create': 'online-only',
  'model.update': 'online-only',
  'asset.create': 'online-only',
  'asset.update': 'online-only',
  'asset.retire': 'online-only',
  'asset.markLost': 'online-only',
  'asset.markFound': 'online-only',
  'label.generate': 'online-only',
  'org.create': 'online-only',
  'member.invite': 'online-only',
  'member.resendInvite': 'online-only',
  'member.revokeInvite': 'online-only',
  'member.acceptInvite': 'online-only',
  'member.changeRole': 'online-only',
  'member.remove': 'online-only',
  'member.leave': 'online-only',
  'org.settings.update': 'online-only',
  'approvalPolicy.update': 'online-only',
  'profile.update': 'online-only',
  'session.revoke': 'online-only',
  // --- smart-actions (S2-T5) ---
  'action.propose': 'online-only',
  'action.assign': 'online-only',
  'action.start': 'offline-capable',
  'action.complete': 'online-only',
  'action.cancel': 'online-only',
  'action.block': 'online-only',
  'action.unblock': 'online-only',
  'action.addObservation': 'online-only',
  // --- rental-finance (S2-T2) ---
  'pricePolicy.create': 'online-only',
  'pricePolicy.supersede': 'online-only',
  'pricing.preview': 'read',
  // --- evidence (S2-T4) ---
  'evidence.createUpload': 'online-only',
  'evidence.completeUpload': 'online-only',
  'evidence.download': 'read',
  // --- customers (S2-T1) ---
  'customer.create': 'online-only',
  'customer.update': 'online-only',
  'recipient.create': 'online-only',
  'recipient.update': 'online-only',
  'recipient.deactivate': 'online-only',
  'contact.change.propose': 'online-only',
  'contact.verify': 'online-only',
  'contact.resendVerification': 'online-only',
  // --- secure-links (S2-T3) ---
  'link.issue': 'online-only',
  'link.revoke': 'online-only',
  'link.resolve': 'link-api',
  'link.otp.request': 'link-api',
  'link.otp.verify': 'link-api',
  'handover.acknowledge': 'link-api',
  // --- rentals (S2-T6) ---
  'rental.createDraft': 'online-only',
  'rental.reserve': 'online-only',
  'rental.cancel': 'online-only',
  'rental.cancel.approve': 'online-only',
  // --- handover (S2-T7) ---
  'handover.scanOut': 'offline-capable',
  'handover.removeScan': 'online-only',
  'handover.recordAccessories': 'offline-capable',
  'handover.waive': 'online-only',
  'handover.acknowledgeOnDevice': 'offline-capable',
  // --- deposits (S2-T9) ---
  'deposit.record': 'online-only',
  'deposit.release': 'online-only',
  'deposit.adjust.propose': 'online-only',
  'deposit.adjust.approve': 'online-only',
  'deposit.adjust.reject': 'online-only',
  'deposits.pendingAdjustments': 'read',
  // --- return (S2-T8) ---
  'return.scanIn': 'offline-capable',
  'return.recordAccessories': 'offline-capable',
  'inspection.record': 'offline-capable',
  'inspection.markReady': 'online-only',
  // --- charges and payments (S3-T1) ---
  'charge.propose': 'online-only',
  'charge.approve': 'online-only',
  'charge.reject': 'online-only',
  'charge.reverse': 'online-only',
  'payment.record': 'online-only',
  'payment.reverse': 'online-only',
  'finance.customerBalance': 'read',
  'finance.statement': 'read',
  'finance.receivables': 'read',
  'finance.receivables.summary': 'read',
  'finance.rentalMoney': 'read',
  'charges.pendingApproval': 'read',
  // --- draft invoices (S3-T2) ---
  'invoice.createDraft': 'online-only',
  'invoice.renderPdf': 'online-only',
});

export type PipelineKind = Extract<PathKind, 'online-only' | 'offline-capable'>;

export function isPipelineKind(kind: PathKind): kind is PipelineKind {
  return kind === 'online-only' || kind === 'offline-capable';
}

function isPathKind(value: unknown): value is PathKind {
  return pathKinds.some((k) => k === value);
}

// Runtime twin of the type-level check, for registries built from data (CMD-004, CMD-051).
export function assertRegistry(registry: Readonly<Record<string, unknown>>): void {
  for (const [type, kind] of Object.entries(registry)) {
    if (!isPathKind(kind)) throw new Error(`Command type ${type} has no valid path kind`);
  }
}
