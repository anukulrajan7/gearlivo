import { commandEnvelopeSchema } from '@gearlivo/contracts';
import { payloadHash } from '@gearlivo/domain';
import { describe, expect, it } from 'vitest';
import { buildEnvelope } from '../../src/core/commands/envelope.ts';
import { batchSynced, createHarness, orgId, userA } from '../support/harness.ts';

const created = new Date('2026-12-12T10:00:00.000Z');

describe('commands: envelope and client', () => {
  it('CMT-001: every envelope field is present and payload_hash equals domain.payloadHash', () => {
    const payload = { name: 'Dell 5440', make: 'Dell', category: 'laptop' };
    const envelope = buildEnvelope({ commandId: '00000000-0000-7000-8000-000000000001', orgId, actorId: userA, deviceId: 'device-1', type: 'model.create', schemaVersion: 1, payload, createdAt: created });
    expect(commandEnvelopeSchema.safeParse(envelope).success).toBe(true);
    expect(envelope.payload_hash).toBe(payloadHash(payload));
    expect(envelope.client_created_at).toBe('2026-12-12T10:00:00.000Z');
    const reordered = buildEnvelope({ commandId: '00000000-0000-7000-8000-000000000002', orgId, actorId: userA, deviceId: 'device-1', type: 'model.create', schemaVersion: 1, payload: { category: 'laptop', make: 'Dell', name: 'Dell 5440' }, createdAt: created });
    expect(reordered.payload_hash).toBe(envelope.payload_hash);
  });

  it('CMT-001: the envelope the client sends reaches the batch route with a matching hash', async () => {
    const h = createHarness({ script: [batchSynced({ model_id: 'm1', row_version: 1 })] });
    const payload = { name: 'Dell 5440' };
    await h.client.submit('model.create', payload);
    const request = h.http.requests[0];
    expect(request?.path).toBe('/v1/commands/batch');
    const sent = (request?.body as { commands: unknown[] }).commands[0];
    const parsed = commandEnvelopeSchema.parse(sent);
    expect(parsed.payload_hash).toBe(payloadHash(payload));
    expect(parsed.actor_id).toBe(userA);
    expect(parsed.org_id).toBe(orgId);
  });

  it('CMT-001: org.create goes to /account/commands without org_id', async () => {
    const h = createHarness({ script: [batchSynced({ orgId: 'o1' })] });
    await h.client.submit('org.create', { name: 'Acme' });
    expect(h.http.requests[0]?.path).toBe('/account/commands');
    const sent = (h.http.requests[0]?.body as { commands: Record<string, unknown>[] }).commands[0];
    expect(sent).not.toHaveProperty('org_id');
  });
  it('CMD-005: org.create is allowed while the replica is not connected, other online-only commands are not', () => {
    const h = createHarness();
    h.adapter.setStatus({ connected: false });
    expect(h.client.canSubmit('org.create')).toEqual({ ok: true });
    expect(h.client.canSubmit('model.create')).toEqual({ ok: false, reason: 'needs-connection' });
  });

  it('CMD-005: member.acceptInvite is allowed without a connected replica', () => {
    const h = createHarness();
    h.adapter.setStatus({ connected: false });
    expect(h.client.canSubmit('member.acceptInvite')).toEqual({ ok: true });
  });

  it('CMD-005, CMD-010: with a dead network member.acceptInvite answers network-error, not needs-connection', async () => {
    const h = createHarness({ script: [{ kind: 'network-error' }] });
    h.adapter.setStatus({ connected: false });
    const outcome = await h.client.submit('member.acceptInvite', { token: 'abc' });
    expect(outcome.kind).toBe('network-error');
  });
});
