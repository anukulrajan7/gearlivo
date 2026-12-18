import { describe, expect, it } from 'vitest';
import { PERMISSION_KEYS, ROLES, can, getPermissionCell } from '../src/index.ts';
import type { PermissionKey, Role } from '../src/index.ts';

type Letter = 'y' | 'n' | 's';

const EXPECTED: readonly (readonly [string, string])[] = [
  ['asset.read', 'yyys'],
  ['rental.read', 'yyyn'],
  ['action.read', 'yyys'],
  ['customer.read', 'yysn'],
  ['vendor.read', 'yynn'],
  ['finance.read', 'ysnn'],
  ['report.read', 'yynn'],
  ['evidence.view', 'yyss'],
  ['org.create', 'yyyy'],
  ['org.switch', 'yyyy'],
  ['org.settings.manage', 'ynnn'],
  ['member.manage', 'ynnn'],
  ['approvalPolicy.manage', 'ynnn'],
  ['session.revokeOthers', 'ynnn'],
  ['ai.settings.manage', 'ynnn'],
  ['legal.accept', 'yyyy'],
  ['account.delete', 'yyyy'],
  ['legal.dpa.accept', 'ynnn'],
  ['org.close', 'ynnn'],
  ['privacyRequest.manage', 'ynnn'],
  ['securityNotice.read', 'ynnn'],
  ['member.leave', 'yyyy'],
  ['profile.update', 'yyyy'],
  ['session.revoke', 'yyyy'],
  ['rental.createDraft', 'yynn'],
  ['rental.reserve', 'yynn'],
  ['rental.cancel', 'yynn'],
  ['rental.amendDates.propose', 'yynn'],
  ['rental.amendDates.approve', 'ssnn'],
  ['rental.cancel.approve', 'ssnn'],
  ['contract.render', 'yynn'],
  ['handover.scanOut', 'yyyn'],
  ['handover.removeScan', 'yyyn'],
  ['handover.recordCondition', 'yyyn'],
  ['handover.complete', 'yyyn'],
  ['accessory.waiveAtDispatch', 'yynn'],
  ['return.scanIn', 'yyyn'],
  ['return.recordAccessories', 'yyyn'],
  ['inspection.record', 'yyns'],
  ['inspection.markReady', 'yyns'],
  ['action.propose', 'yynn'],
  ['action.approve', 'ssnn'],
  ['action.assign', 'yynn'],
  ['action.cancel', 'yynn'],
  ['action.start', 'yyss'],
  ['action.addObservation', 'yyss'],
  ['action.reject', 'ysnn'],
  ['action.block', 'yyss'],
  ['action.unblock', 'yyss'],
  ['action.amend', 'yynn'],
  ['deposit.record', 'yynn'],
  ['deposit.release', 'yynn'],
  ['deposit.adjust.propose', 'yynn'],
  ['deposit.adjust.approve', 'snnn'],
  ['deposit.adjust.reject', 'ysnn'],
  ['payment.record', 'ysnn'],
  ['link.issue', 'yynn'],
  ['link.revoke', 'yynn'],
  ['evidence.capture', 'yyss'],
  ['ai.finding.review', 'yyns'],
  ['link.read', 'yynn'],
  ['model.manage', 'yynn'],
  ['asset.create', 'yynn'],
  ['asset.update', 'yynn'],
  ['asset.retire', 'ynnn'],
  ['asset.markLost', 'yynn'],
  ['asset.markFound', 'yynn'],
  ['asset.cost.read', 'ynnn'],
  ['label.print', 'yyyn'],
  ['customer.manage', 'yynn'],
  ['recipient.manage', 'yynn'],
  ['contact.change', 'yynn'],
  ['vendor.manage', 'yynn'],
  ['vendorAssignment.manage', 'yynn'],
  ['vendorAssignment.verify', 'yyns'],
  ['vendorAssignment.cost.approve', 'ssnn'],
  ['vendor.handoff', 'yyss'],
  ['vendor.receiveBack', 'yyss'],
  ['service.quarantine', 'yyys'],
  ['replacement.reserve', 'yynn'],
  ['replacement.complete', 'yynn'],
  ['repair.recordDiagnosis', 'yyns'],
  ['repair.recordResult', 'yyns'],
  ['repair.recordCost', 'yynn'],
  ['repair.verify', 'yynn'],
  ['payment.reverse', 'ynnn'],
  ['pricePolicy.manage', 'ysnn'],
  ['charge.propose', 'yynn'],
  ['charge.approve', 'snnn'],
  ['charge.reject', 'ssnn'],
  ['charge.reverse', 'ynnn'],
  ['invoice.manage', 'ysnn'],
  ['invoiceTemplate.manage', 'ynnn'],
  ['billingSchedule.manage', 'ynnn'],
  ['taxSettings.manage', 'ynnn'],
  ['taxInvoice.issue', 'ynnn'],
  ['creditNote.propose', 'ynnn'],
  ['creditNote.approve', 'snnn'],
  ['ai.proposal.review', 'yynn'],
  ['ai.intake.create', 'yynn'],
  ['notice.read', 'yynn'],
  ['notice.retry', 'yynn'],
  ['notificationPreference.manage', 'yynn'],
  ['orgContact.manage', 'ynnn'],
  ['history.export', 'ynnn'],
  ['audit.read', 'ynnn'],
  ['export.request', 'yynn'],
  ['import.run', 'yynn'],
  ['import.revert', 'ynnn'],
  ['demo.manage', 'ynnn'],
  ['conversation.read', 'ysnn'],
  ['conversation.open', 'yynn'],
  ['conversation.close', 'yynn'],
  ['message.send', 'yynn'],
  ['message.redact', 'ynnn'],
  ['messagingConsent.revoke', 'yynn'],
  ['messaging.manage', 'ynnn'],
  ['receptionist.manage', 'ynnn'],
  ['call.read', 'yynn'],
  ['call.recording.play', 'yynn'],
  ['call.review', 'ssnn'],
  ['plan.read', 'ynnn'],
  ['plan.manage', 'ynnn'],
  ['billingProfile.manage', 'ynnn'],
  ['referral.read', 'ynnn'],
  ['supportAccess.manage', 'ynnn'],
  ['supportAccess.read', 'ynnn'],
  ['serviceOrder.read', 'yynn'],
  ['serviceOrder.confirm', 'ynnn'],
  // --- smart-actions (S2-T5) ---
  ['action.complete', 'yynn'],
  // --- contract (S2-T10) ---
  ['contract.read', 'yynn'],
];

function letterOf(role: Role, key: PermissionKey): Letter {
  const cell = getPermissionCell(role, key);
  if (typeof cell !== 'string') return 's';
  return cell === 'yes' ? 'y' : 'n';
}

describe('permission matrix', () => {
  it('WST-020: can(role, key) equals Appendix A for every role x key', () => {
    expect(new Set(PERMISSION_KEYS)).toEqual(new Set(EXPECTED.map(([key]) => key)));
    expect(PERMISSION_KEYS).toHaveLength(EXPECTED.length);
    expect(ROLES).toEqual(['owner', 'operations', 'warehouse', 'technician']);

    for (const [key, letters] of EXPECTED) {
      const permission = PERMISSION_KEYS.find((candidate) => candidate === key);
      expect(permission, key).toBeDefined();
      if (permission === undefined) continue;
      ROLES.forEach((role, index) => {
        const expected = letters[index];
        expect(letterOf(role, permission), `${key} ${role}`).toBe(expected);
        expect(can(role, permission), `${key} ${role} bare`).toBe(expected === 'y');
      });
    }
  });

  it('WST-020: a scoped cell is allowed only when the caller proves its attribute rule', () => {
    for (const role of ROLES) {
      for (const key of PERMISSION_KEYS) {
        const cell = getPermissionCell(role, key);
        if (typeof cell === 'string' || cell.scope === 'org_rates_setting') continue;
        expect(can(role, key), `${key} ${role}`).toBe(false);
        expect(can(role, key, { satisfied: [cell.scope] }), `${key} ${role} satisfied`).toBe(true);
      }
    }
  });

  it('WST-020: a scope rule proven for one cell does not open another', () => {
    expect(can('technician', 'asset.read', { satisfied: ['not_proposer'] })).toBe(false);
    expect(can('technician', 'asset.read', { satisfied: ['assigned'] })).toBe(true);
    expect(can('warehouse', 'finance.read', { satisfied: ['rental_level_amounts'] })).toBe(false);
  });

  it('WST-080: pricePolicy.manage is owner always and operations only while the org setting is on', () => {
    for (const role of ROLES) {
      for (const operationsCanSetRates of [true, false]) {
        const allowed = can(role, 'pricePolicy.manage', { orgSettings: { operationsCanSetRates } });
        const expected = role === 'owner' || (role === 'operations' && operationsCanSetRates);
        expect(allowed, `${role} setting=${String(operationsCanSetRates)}`).toBe(expected);
      }
    }
  });

  it('WST-080: the setting comes from orgSettings, never from a client-supplied scope claim', () => {
    expect(can('operations', 'pricePolicy.manage')).toBe(false);
    expect(can('operations', 'pricePolicy.manage', { satisfied: ['org_rates_setting'] })).toBe(false);
    expect(can('operations', 'pricePolicy.manage', { orgSettings: { operationsCanSetRates: false } })).toBe(false);
  });
});
