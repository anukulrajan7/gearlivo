import { isSoloApprovalEligible } from '@gearlivo/domain';
import type { ApprovalMember, ApproveKey } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';

// WSP-055: the approve commands of other specs call this inside their decision transaction. FOR SHARE on the member rows makes a
// concurrent removal or invite acceptance wait (or be waited for), so no bypass can slip between the check and the decision.
// Pending invites are not members, so they never count (WSP-053).
export async function loadApprovalMembers(tx: Tx): Promise<ApprovalMember[]> {
  const { rows } = await tx.query<{ user_id: string; role: ApprovalMember['role'] }>(`SELECT user_id, role FROM identity.member WHERE status = 'active' FOR SHARE`);
  return rows.map((row) => ({ id: row.user_id, role: row.role, status: 'active' }));
}

export async function isSoloEligibleInTx(tx: Tx, input: { proposerId: string; key: ApproveKey; operationsMayApprove: boolean }): Promise<boolean> {
  return isSoloApprovalEligible({ ...input, members: await loadApprovalMembers(tx) });
}
