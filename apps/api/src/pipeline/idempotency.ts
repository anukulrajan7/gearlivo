import type { CommandEnvelope, ErrorCode, FieldError } from '@gearlivo/contracts';
import { errorRegistry } from '@gearlivo/contracts';
import type { Tx } from './db.ts';

export type StoredOutcome =
  | { status: 'synced'; result: Record<string, unknown> }
  | { status: 'rejected'; code: ErrorCode; detail?: string; fieldErrors?: FieldError[]; extensions?: Record<string, unknown> };

interface LoggedRow {
  actor_id: string;
  type: string;
  payload_hash: string;
  status: 'synced' | 'rejected';
  result: Record<string, unknown>;
  error_code: string | null;
}

export interface Logged {
  actorId: string;
  type: string;
  payloadHash: string;
  outcome: StoredOutcome;
}

function asErrorCode(value: string | null): ErrorCode {
  const found = errorRegistry.find((e) => e.code === value);
  if (!found) throw new Error(`command_log holds an error code that is not in the registry: ${String(value)}`);
  return found.code as ErrorCode;
}

// CMD-012: one transaction at a time per (org_id, command_id). Released at COMMIT or ROLLBACK.
export async function lockCommand(tx: Tx, orgId: string, commandId: string): Promise<void> {
  await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`${orgId}:${commandId}`]);
}

export async function findLogged(tx: Tx, commandId: string): Promise<Logged | undefined> {
  const { rows } = await tx.query<LoggedRow>('SELECT actor_id, type, payload_hash, status, result, error_code FROM platform.command_log WHERE command_id = $1', [commandId]);
  const row = rows[0];
  if (!row) return undefined;
  const outcome: StoredOutcome =
    row.status === 'synced'
      ? { status: 'synced', result: row.result }
      : {
          status: 'rejected',
          code: asErrorCode(row.error_code),
          ...(typeof row.result['detail'] === 'string' ? { detail: row.result['detail'] } : {}),
          ...(Array.isArray(row.result['field_errors']) ? { fieldErrors: row.result['field_errors'] as FieldError[] } : {}),
          ...(typeof row.result['extensions'] === 'object' && row.result['extensions'] !== null ? { extensions: row.result['extensions'] as Record<string, unknown> } : {}),
        };
  return { actorId: row.actor_id, type: row.type, payloadHash: row.payload_hash, outcome };
}

// CMD-010, CMD-011, CMD-008: a replay returns the stored result only to the same actor with the same payload and type.
export function replayOutcome(logged: Logged, envelope: CommandEnvelope, actorId: string): StoredOutcome {
  const same = logged.actorId === actorId && logged.payloadHash === envelope.payload_hash && logged.type === envelope.type;
  return same ? logged.outcome : { status: 'rejected', code: 'IDEMPOTENCY_KEY_REUSED', detail: 'This command_id was already used for a different command.' };
}

export async function insertLogged(tx: Tx, envelope: CommandEnvelope, outcome: StoredOutcome, redact?: (payload: unknown) => unknown, redactResult?: (result: Record<string, unknown>) => Record<string, unknown>): Promise<void> {
  const result = outcome.status === 'synced' ? (redactResult ? redactResult(outcome.result) : outcome.result) : { ...(outcome.detail ? { detail: outcome.detail } : {}), ...(outcome.fieldErrors ? { field_errors: outcome.fieldErrors } : {}), ...(outcome.extensions ? { extensions: outcome.extensions } : {}) };
  await tx.query(
    `INSERT INTO platform.command_log (org_id, command_id, actor_id, device_id, type, schema_version, payload_hash, payload, client_created_at, status, result, error_code)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11::jsonb, $12)`,
    [
      envelope.org_id,
      envelope.command_id,
      envelope.actor_id,
      envelope.device_id,
      envelope.type,
      envelope.schema_version,
      envelope.payload_hash,
      JSON.stringify((redact ? redact(envelope.payload) : envelope.payload) ?? null),
      envelope.client_created_at,
      outcome.status,
      JSON.stringify(result),
      outcome.status === 'rejected' ? outcome.code : null,
    ],
  );
}
