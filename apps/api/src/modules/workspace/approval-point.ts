import type { ApprovalPolicyPoints } from '@gearlivo/contracts';
import type { ApprovalPoint } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';
import { defaultApprovalPoints } from './commands/org.ts';

/** WSP-023, WSP-025: one approval point of the newest policy version. An organization with no saved policy, or a policy without the point, uses the default. */
export async function loadApprovalPoint(tx: Tx, orgId: string, key: keyof ApprovalPolicyPoints): Promise<ApprovalPoint> {
  const { rows } = await tx.query<{ version: number; points: Partial<ApprovalPolicyPoints> }>(
    'SELECT version, points FROM identity.approval_policy WHERE org_id = $1 ORDER BY version DESC LIMIT 1',
    [orgId],
  );
  const row = rows[0];
  const point = row?.points[key] ?? defaultApprovalPoints[key];
  return { enabled: point.enabled, thresholdPaise: point.thresholdPaise == null ? null : BigInt(point.thresholdPaise), version: row?.version ?? null };
}
