import type { ErrorCode } from '@gearlivo/contracts';
import { err, orgDateOf } from '@gearlivo/domain';
import type { Err, LedgerActor, PricePolicy, RateBasis, ScopeRule } from '@gearlivo/domain';
import type { BaseContext, DomainError } from '../../pipeline/define-command.ts';
import type { Tx } from '../../pipeline/db.ts';

export interface PostingContext {
  orgId: string;
  actor: LedgerActor;
  commandId: string;
  now: Date;
}

export function fail(code: ErrorCode, detail?: string, extensions?: Record<string, unknown>): Err<DomainError> {
  return err({ code, ...(detail === undefined ? {} : { detail }), ...(extensions === undefined ? {} : { extensions }) });
}

export function postingContext(context: BaseContext): PostingContext {
  return { orgId: context.actor.orgId, actor: { type: 'user', id: context.actor.userId }, commandId: context.commandId, now: context.clock.now() };
}

export async function writeAudit(context: BaseContext, action: string, commandType: string, detail: Record<string, unknown>): Promise<void> {
  await context.tx.query(
    `INSERT INTO platform.audit_log (org_id, actor_id, action, command_id, command_type, request_id, detail, occurred_at) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
    [context.actor.orgId, context.actor.userId, action, context.commandId, commandType, context.commandId, JSON.stringify(detail), context.clock.now()],
  );
}

// Which scope the approver's cell holds (Appendix A): only the owner cell is satisfiable (RF-OQ-10: operations never approves).
export function approverScope(role: string): readonly ScopeRule[] {
  return role === 'owner' ? ['not_proposer_or_solo'] : [];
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
