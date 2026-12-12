import { errorCodes, problemFor as contractProblemFor, problemSchema } from '@gearlivo/contracts';
import type { CommandEnvelope, ErrorCode, Problem } from '@gearlivo/contracts';
import { payloadHash } from '@gearlivo/domain';
import type { QueueEntry, QueueRow } from '../sync-adapter.ts';

// org.create and member.acceptInvite are sent before the caller has an organization (route POST /account/commands).
export const accountCommandTypes: readonly string[] = ['org.create', 'member.acceptInvite'];

export const batchPath = '/v1/commands/batch';
export const accountPath = '/account/commands';

export type WireEnvelope = Omit<CommandEnvelope, 'org_id'> & { org_id?: string };

export interface EnvelopeInput {
  readonly commandId: string;
  readonly orgId: string | undefined;
  readonly actorId: string;
  readonly deviceId: string;
  readonly type: string;
  readonly schemaVersion: number;
  readonly payload: unknown;
  readonly createdAt: Date;
}

export function routeFor(type: string): typeof batchPath | typeof accountPath {
  return accountCommandTypes.includes(type) ? accountPath : batchPath;
}

// CMD-001: payload_hash is domain.payloadHash, the same function the server runs.
export function buildEnvelope(input: EnvelopeInput): WireEnvelope {
  return {
    command_id: input.commandId,
    ...(input.orgId !== undefined && !accountCommandTypes.includes(input.type) ? { org_id: input.orgId } : {}),
    actor_id: input.actorId,
    device_id: input.deviceId,
    type: input.type,
    schema_version: input.schemaVersion,
    payload: input.payload,
    payload_hash: payloadHash(input.payload),
    client_created_at: input.createdAt.toISOString(),
  };
}

export function envelopeFromQueue(row: QueueEntry | QueueRow): WireEnvelope {
  return {
    command_id: row.commandId,
    ...(row.orgId !== undefined && !accountCommandTypes.includes(row.type) ? { org_id: row.orgId } : {}),
    actor_id: row.actorId,
    device_id: row.deviceId,
    type: row.type,
    schema_version: row.schemaVersion,
    payload: row.payload,
    payload_hash: row.payloadHash,
    client_created_at: row.clientCreatedAt,
  };
}

const statusCodes: Readonly<Record<number, ErrorCode>> = { 403: 'FORBIDDEN', 413: 'PAYLOAD_TOO_LARGE', 422: 'VALIDATION_FAILED' };

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && (errorCodes as readonly string[]).includes(value);
}

// The problem for a whole-request rejection. `path` is the route that was called, so `instance` points at it (STD-API-21).
export function problemFor(path: string, status: number, body: unknown): Problem {
  const parsed = problemSchema.safeParse(body);
  if (parsed.success) return parsed.data;
  const bodyCode = typeof body === 'object' && body !== null ? (body as { code?: unknown }).code : undefined;
  const code = isErrorCode(bodyCode) ? bodyCode : (statusCodes[status] ?? 'BAD_REQUEST');
  return contractProblemFor(code, { instance: path, requestId: 'client' });
}
