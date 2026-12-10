import type { ErrorCode } from '@gearlivo/contracts';
import { err } from '@gearlivo/domain';
import type { AssetState, Err, FieldError, RandomSource } from '@gearlivo/domain';
import type { BaseContext, DomainError } from '../../pipeline/define-command.ts';

export interface CatalogDeps {
  random: RandomSource;
  labelDomain?: string;
}

export const defaultLabelDomain = 'gearlivo.com';

export function fail(code: ErrorCode, detail?: string): Err<DomainError> {
  return err(detail === undefined ? { code } : { code, detail });
}

export function describeFields(errors: readonly FieldError[]): string {
  return `Invalid fields: ${errors.map((e) => e.field).join(', ')}`;
}

export interface UnitRow {
  id: string;
  model_id: string;
  business_id: string;
  public_code: string;
  serial: string;
  state: AssetState;
  state_before_lost: AssetState | null;
  asset_tag: string | null;
  condition_grade: string;
  purchase_date: string | null;
  warranty_end: string | null;
  specs: Record<string, unknown>;
  extra_specs: { label: string; value: string }[];
  row_version: number;
  category: string;
}

// FOR UPDATE: a second command on the same unit waits here, then reads the new row_version and gets STALE_STATE (CAT-012).
export async function lockUnit(context: BaseContext, assetId: string): Promise<UnitRow | undefined> {
  const { rows } = await context.tx.query<UnitRow>(
    `SELECT u.id, u.model_id, u.business_id, u.public_code, u.serial, u.state, u.state_before_lost, u.asset_tag, u.condition_grade,
            u.purchase_date::text AS purchase_date, u.warranty_end::text AS warranty_end, u.specs, u.extra_specs, u.row_version, m.category
       FROM catalog.asset_unit u JOIN catalog.model m ON m.org_id = u.org_id AND m.id = u.model_id
      WHERE u.org_id = $1 AND u.id = $2
        FOR UPDATE OF u`,
    [context.actor.orgId, assetId],
  );
  return rows[0];
}

export interface EventInput {
  subjectType: 'model' | 'asset';
  subjectId: string;
  kind: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export async function appendEvent(context: BaseContext, event: EventInput): Promise<void> {
  await context.tx.query(
    `INSERT INTO catalog.asset_event (org_id, subject_type, subject_id, kind, actor_id, command_id, occurred_at, before, after)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb)`,
    [
      context.actor.orgId,
      event.subjectType,
      event.subjectId,
      event.kind,
      context.actor.userId,
      context.commandId,
      context.clock.now(),
      event.before === undefined ? null : JSON.stringify(event.before),
      event.after === undefined ? null : JSON.stringify(event.after),
    ],
  );
}

export async function publish(context: BaseContext, topic: string, subjectId: string, payload: Record<string, unknown>): Promise<void> {
  await context.outbox.add({ topic, payload: { ...payload }, idempotencyKey: `${context.commandId}:${subjectId}` });
}

export function todayIn(now: Date): string {
  return now.toISOString().slice(0, 10);
}
