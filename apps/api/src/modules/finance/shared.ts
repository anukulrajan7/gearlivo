import type { ErrorCode } from '@gearlivo/contracts';
import { err, orgDateOf } from '@gearlivo/domain';
import type { Err, PricePolicy, RateBasis } from '@gearlivo/domain';
import type { DomainError } from '../../pipeline/define-command.ts';
import type { Tx } from '../../pipeline/db.ts';

export function fail(code: ErrorCode, detail?: string): Err<DomainError> {
  return err(detail === undefined ? { code } : { code, detail });
}

/** The organization's calendar date for an instant (RF-009, RF-040). Falls back to UTC when the organization row has no timezone. */
export async function orgToday(tx: Tx, orgId: string, now: Date): Promise<string> {
  const { rows } = await tx.query<{ timezone: string }>('SELECT timezone FROM identity.organization WHERE org_id = $1', [orgId]);
  return orgDateOf(now, rows[0]?.timezone ?? 'UTC');
}

export interface PolicyRow {
  id: string;
  model_id: string;
  rate_basis: RateBasis;
  rate_paise: string;
  expected_deposit_paise: string | null;
  late_fee_bp: number;
  effective_from: string;
  effective_to: string | null;
  version: number;
}

export const policyColumns = `id, model_id, rate_basis, rate_paise::text, expected_deposit_paise::text, late_fee_bp, effective_from::text, effective_to::text, version`;

export function toPricePolicy(row: PolicyRow): PricePolicy {
  return {
    id: row.id,
    modelId: row.model_id,
    rateBasis: row.rate_basis,
    ratePaise: BigInt(row.rate_paise),
    expectedDepositPaise: row.expected_deposit_paise === null ? null : BigInt(row.expected_deposit_paise),
    lateFeeBp: row.late_fee_bp,
    effectiveFrom: row.effective_from,
    effectiveTo: row.effective_to,
    version: row.version,
  };
}

export async function publish(
  context: { outbox: { add(event: { topic: string; payload: Record<string, unknown>; idempotencyKey: string }): Promise<boolean> }; commandId: string },
  topic: string,
  subjectId: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await context.outbox.add({ topic, payload: { ...payload }, idempotencyKey: `${context.commandId}:${subjectId}` });
}

function describeWindow(row: Pick<PolicyRow, 'effective_from' | 'effective_to'>): string {
  return `${row.effective_from} to ${row.effective_to ?? 'open-ended'}`;
}

export function describePolicy(row: Pick<PolicyRow, 'id' | 'effective_from' | 'effective_to'>): string {
  return `${row.id} (${describeWindow(row)})`;
}
