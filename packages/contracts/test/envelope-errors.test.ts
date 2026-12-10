import { describe, expect, it } from 'vitest';
import { batchRequestSchema, batchResponseSchema, commandEnvelopeSchema, errorRegistry, problemFor, problemSchema } from '../src/index.ts';
import type { ErrorCode } from '../src/index.ts';

const valid = {
  command_id: '0192f0a0-7b1c-7000-8000-000000000001',
  org_id: '00000000-0000-4000-8000-0000000000a1',
  actor_id: '00000000-0000-4000-8000-0000000000c3',
  device_id: 'device-1',
  type: 'test.noop',
  schema_version: 1,
  payload: { a: 1 },
  payload_hash: 'a'.repeat(64),
  client_created_at: '2026-12-10T10:00:00.000Z',
};

describe('command envelope', () => {
  it('CMD-001: a full envelope parses', () => {
    expect(commandEnvelopeSchema.safeParse(valid).success).toBe(true);
  });

  it.each(Object.keys(valid))('CMD-001: an envelope without %s is rejected', (field) => {
    const rest = Object.fromEntries(Object.entries(valid).filter(([key]) => key !== field));
    expect(commandEnvelopeSchema.safeParse(rest).success).toBe(false);
  });

  it('CMD-001: command_id must be a UUID and payload_hash 64 hex characters', () => {
    expect(commandEnvelopeSchema.safeParse({ ...valid, command_id: 'nope' }).success).toBe(false);
    expect(commandEnvelopeSchema.safeParse({ ...valid, payload_hash: 'xyz' }).success).toBe(false);
  });

  it('STD-API-14: a batch holds 1 to 100 commands that are validated one by one later', () => {
    expect(batchRequestSchema.safeParse({ commands: [{ anything: true }] }).success).toBe(true);
    expect(batchRequestSchema.safeParse({ commands: [] }).success).toBe(false);
    expect(batchRequestSchema.safeParse({ commands: Array.from({ length: 101 }, () => ({})) }).success).toBe(false);
  });

  it('STD-SEC-04: the batch response is an allow-list that carries a problem for rejected items', () => {
    const body = {
      results: [
        { index: 0, command_id: valid.command_id, status: 'synced', result: { id: 'x' } },
        { index: 1, command_id: null, status: 'rejected', problem: problemFor('VALIDATION_FAILED', { instance: '/v1/commands/batch', requestId: 'r' }) },
      ],
    };
    expect(batchResponseSchema.safeParse(body).success).toBe(true);
  });
});

describe('error registry', () => {
  it('CMD-017: codes are unique and each has a status, a type URI and a copy key', () => {
    const codes = errorRegistry.map((e) => e.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const entry of errorRegistry) {
      expect(entry.copyKey.length).toBeGreaterThan(0);
      expect(entry.status).toBeGreaterThanOrEqual(400);
    }
  });

  it('CMD-017: the initial section 5.2 codes carry the documented HTTP status', () => {
    const status = (code: ErrorCode) => errorRegistry.find((e) => e.code === code)?.status;
    expect(status('UNAUTHENTICATED')).toBe(401);
    expect(status('FORBIDDEN')).toBe(403);
    expect(status('ORG_MISMATCH')).toBe(403);
    expect(status('STALE_STATE')).toBe(409);
    expect(status('INVALID_TRANSITION')).toBe(409);
    expect(status('COMMAND_EXPIRED')).toBe(410);
    expect(status('VALIDATION_FAILED')).toBe(422);
    expect(status('IDEMPOTENCY_KEY_REUSED')).toBe(422);
    expect(status('UNSUPPORTED_VERSION')).toBe(426);
    expect(status('RATE_LIMITED')).toBe(429);
  });

  it('CMD-017: problemFor builds an RFC 9457 body whose status equals the registry status', () => {
    const problem = problemFor('IDEMPOTENCY_KEY_REUSED', { instance: '/v1/commands/batch', requestId: 'req-1', detail: 'same id, other payload' });
    expect(problemSchema.parse(problem)).toMatchObject({
      status: 422,
      code: 'IDEMPOTENCY_KEY_REUSED',
      request_id: 'req-1',
      instance: '/v1/commands/batch',
      type: 'https://gearlivo.com/problems/idempotency_key_reused',
    });
  });
});
