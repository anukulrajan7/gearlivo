import type { ActionRow } from '@gearlivo/sdk';
import type { Translate } from '@gearlivo/ui-web';

// The blocked-reason badge group is camel case (`common.state.blockedReason.awaitingStock`); the stored value is snake case.
export function blockedBadgeValue(reason: string): string {
  return reason.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());
}

export function typeWord(t: Translate, type: string): string {
  return t(`sa.type.${type.toLowerCase()}`);
}

// SA-S05: the target is a unit or a rental; the customer name is absent on a warehouse device (CUR-029).
export function targetText(t: Translate, row: Pick<ActionRow, 'assetBusinessId' | 'customerName' | 'lineCount' | 'rentalId'>): string {
  if (row.assetBusinessId !== null) return t('sa.target.asset', { id: row.assetBusinessId });
  if (row.rentalId === null) return t('sa.target.none');
  return row.customerName === null ? t('sa.target.rental', { count: row.lineCount }) : t('sa.target.rentalFor', { name: row.customerName, count: row.lineCount });
}

const eventKeys: Readonly<Record<string, string>> = {
  requested: 'sa.event.requested',
  proposed: 'sa.event.proposed',
  auto_approved: 'sa.event.autoApproved',
  approved: 'sa.event.approved',
  rejected: 'sa.event.rejected',
  assigned: 'sa.event.assigned',
  reassigned: 'sa.event.reassigned',
  started: 'sa.event.started',
  blocked: 'sa.event.blocked',
  unblocked: 'sa.event.unblocked',
  verified: 'sa.event.verified',
  completed: 'sa.event.completed',
  cancelled: 'sa.event.cancelled',
};

export function eventKey(kind: string): string {
  return eventKeys[kind] ?? 'sa.event.other';
}
