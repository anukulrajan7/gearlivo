import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BatchResponse, CommandResult } from '@gearlivo/contracts';
import { payloadHash } from '@gearlivo/domain';
import { count, createHarness, envelope, userA, userB } from './support/harness.ts';
import type { Harness } from './support/harness.ts';

let h: Harness;

beforeAll(async () => {
  h = await createHarness({ realDomain: true });
});

afterAll(async () => {
  await h.close();
});

async function send(commands: unknown[], token?: string): Promise<CommandResult[]> {
  const res = await h.post(commands, token);
  return ((await res.json()) as BatchResponse).results;
}

function rejectedCode(result: CommandResult | undefined): string | undefined {
  return result?.status === 'rejected' ? result.problem.code : undefined;
}

function hashed(label: string, actorId = userA) {
  const payload = { label };
  return envelope({ actor_id: actorId, payload, payload_hash: payloadHash(payload) });
}

describe('pipeline with the real domain can() and payloadHash()', () => {
  it('CMD-021: rental.createDraft is allowed for owner and FORBIDDEN for technician, with an audit row', async () => {
    const allowed = hashed('real-owner');
    expect((await send([allowed]))[0]?.status).toBe('synced');
    expect(await count(h.db, 'platform.test_effect', `label = 'real-owner'`)).toBe(1);

    const denied = hashed('real-tech', userB);
    expect(rejectedCode((await send([denied], 'tech-a'))[0])).toBe('FORBIDDEN');
    const audit = await h.db.admin.query<{ permission: string; reason: string }>('SELECT permission, reason FROM platform.audit_log WHERE command_id = $1', [denied.command_id]);
    expect(audit.rows).toEqual([{ permission: 'rental.createDraft', reason: 'can_denied' }]);
    expect(await count(h.db, 'platform.test_effect', `label = 'real-tech'`)).toBe(0);
  });

  it('CMD-001: a payload_hash that is not the domain hash of the payload is VALIDATION_FAILED', async () => {
    const env = { ...hashed('real-bad-hash'), payload_hash: 'f'.repeat(64) };
    expect(rejectedCode((await send([env]))[0])).toBe('VALIDATION_FAILED');
  });

  it('CMD-010: replay with the same payload returns the stored result and does not run twice', async () => {
    const env = hashed('real-replay');
    const first = await send([env]);
    const second = await send([env]);
    expect(first[0]?.status).toBe('synced');
    expect(second[0]).toEqual(first[0]);
    expect(await count(h.db, 'platform.test_effect', `label = 'real-replay'`)).toBe(1);
  });

  it('CMD-011: the same command_id with a changed payload is IDEMPOTENCY_KEY_REUSED', async () => {
    const env = hashed('real-first');
    await send([env]);
    const changed = { ...env, payload: { label: 'real-second' }, payload_hash: payloadHash({ label: 'real-second' }) };
    expect(rejectedCode((await send([changed]))[0])).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await count(h.db, 'platform.test_effect', `label = 'real-second'`)).toBe(0);
  });
});
