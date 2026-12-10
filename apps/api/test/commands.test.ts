import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BatchResponse, CommandResult } from '@gearlivo/contracts';
import { count, createHarness, envelope, fixedNow, orgA, orgB, testPayloadHash, userA, userB } from './support/harness.ts';
import type { Harness } from './support/harness.ts';

let h: Harness;

beforeAll(async () => {
  h = await createHarness();
});

afterAll(async () => {
  await h.close();
});

async function send(commands: unknown[], token?: string): Promise<{ status: number; results: CommandResult[]; res: Response }> {
  const res = await h.post(commands, token);
  const body = (await res.clone().json()) as Partial<BatchResponse>;
  return { status: res.status, results: body.results ?? [], res };
}

function rejectedCode(result: CommandResult | undefined): string | undefined {
  return result?.status === 'rejected' ? result.problem.code : undefined;
}

describe('CMD-001 envelope and hash', () => {
  it('CMT-001: a stored command keeps every envelope field and payload_hash is the SHA-256 of the canonical payload', async () => {
    const env = envelope({ payload: { label: 'hash-me', delayMs: 0 } });
    const { status, results } = await send([env]);
    expect(status).toBe(200);
    expect(results[0]?.status).toBe('synced');
    const { rows } = await h.db.admin.query<Record<string, unknown>>('SELECT * FROM platform.command_log WHERE command_id = $1', [env.command_id]);
    expect(rows[0]).toMatchObject({
      org_id: env.org_id,
      actor_id: env.actor_id,
      device_id: env.device_id,
      type: env.type,
      schema_version: env.schema_version,
      payload_hash: testPayloadHash({ delayMs: 0, label: 'hash-me' }),
      payload: env.payload,
    });
    expect(rows[0]?.['client_created_at']).toEqual(new Date(env.client_created_at));
  });

  it('CMT-001: an envelope with a missing field or a wrong payload_hash is rejected VALIDATION_FAILED and not stored', async () => {
    const good = envelope();
    const noDevice = Object.fromEntries(Object.entries(good).filter(([key]) => key !== 'device_id'));
    const wrongHash = envelope({ payload_hash: 'f'.repeat(64) });
    const { status, results } = await send([noDevice, wrongHash]);
    expect(status).toBe(200);
    expect(results.map(rejectedCode)).toEqual(['VALIDATION_FAILED', 'VALIDATION_FAILED']);
    expect(await count(h.db, 'platform.command_log', `command_id = '${wrongHash.command_id}'`)).toBe(0);
  });
});

describe('CMD-003 order', () => {
  it('CMT-003: effects follow commit order, not client_created_at', async () => {
    const later = envelope({ payload: { label: 'sent-first' }, client_created_at: '2026-12-10T11:59:00.000Z' });
    const earlier = envelope({ payload: { label: 'sent-second' }, client_created_at: '2026-12-10T11:00:00.000Z' });
    await send([later, earlier]);
    const { rows } = await h.db.admin.query<{ label: string }>(`SELECT label FROM platform.test_effect WHERE label IN ('sent-first', 'sent-second') ORDER BY seq`);
    expect(rows.map((r) => r.label)).toEqual(['sent-first', 'sent-second']);
    const log = await h.db.admin.query<{ command_id: string }>('SELECT command_id FROM platform.command_log WHERE command_id IN ($1, $2) ORDER BY seq', [later.command_id, earlier.command_id]);
    expect(log.rows.map((r) => r.command_id)).toEqual([later.command_id, earlier.command_id]);
  });
});

describe('CMD-008 pipeline', () => {
  it('CMT-008: the steps run in the CMD-008 order', async () => {
    h.steps.length = 0;
    await send([envelope()]);
    expect(h.steps).toEqual([
      'authenticate',
      'org-check',
      'idempotency-lookup',
      'can',
      'validate',
      'transaction',
      'tx:set-context',
      'tx:rules',
      'tx:outbox',
      'tx:command-log',
      'respond',
    ]);
  });

  it('CMT-008: a rule rejection rolls back, then is written to command_log in a second transaction, and a replay returns it', async () => {
    const env = envelope({ payload: { label: 'rule-reject', rejectWith: 'STALE_STATE' } });
    h.steps.length = 0;
    const first = await send([env]);
    expect(rejectedCode(first.results[0])).toBe('STALE_STATE');
    expect(h.steps.slice(-4)).toEqual(['tx:rules', 'tx:rollback', 'tx:rejection-log', 'respond']);
    expect(await count(h.db, 'platform.test_effect', `label = 'rule-reject'`)).toBe(0);
    expect(await count(h.db, 'platform.command_log', `command_id = '${env.command_id}' AND status = 'rejected' AND error_code = 'STALE_STATE'`)).toBe(1);

    h.steps.length = 0;
    const again = await send([env]);
    expect(rejectedCode(again.results[0])).toBe('STALE_STATE');
    expect(h.steps).not.toContain('tx:rules');
    expect(await count(h.db, 'platform.command_log', `command_id = '${env.command_id}'`)).toBe(1);
  });

  it('CMT-008: a replay by a different actor of the same org is rejected and not answered with the stored result', async () => {
    const env = envelope({ payload: { label: 'owned-by-a' } });
    expect((await send([env])).results[0]?.status).toBe('synced');
    h.tokens['owner-a2'] = { userId: userB, orgId: orgA, role: 'owner' };
    const replay = await send([{ ...env, actor_id: userB }], 'owner-a2');
    expect(rejectedCode(replay.results[0])).toBe('IDEMPOTENCY_KEY_REUSED');
  });
});

describe('CMD-009 rollback', () => {
  it('CMT-009: an outbox insert that fails leaves no business row, outbox row or command_log row', async () => {
    const env = envelope({ payload: { label: 'outbox-fails', failOutbox: true } });
    const { status } = await send([env]);
    expect(status).toBe(500);
    expect(await count(h.db, 'platform.test_effect', `label = 'outbox-fails'`)).toBe(0);
    expect(await count(h.db, 'platform.outbox', `command_id = '${env.command_id}'`)).toBe(0);
    expect(await count(h.db, 'platform.command_log', `command_id = '${env.command_id}'`)).toBe(0);
  });

  it('STD-TEST-25: a committed command writes its outbox row in the same transaction, with the actor id', async () => {
    const env = envelope({ payload: { label: 'outbox-ok' } });
    await send([env]);
    const { rows } = await h.db.admin.query<{ actor_id: string; topic: string }>('SELECT actor_id, topic FROM platform.outbox WHERE command_id = $1', [env.command_id]);
    expect(rows).toEqual([{ actor_id: userA, topic: 'test.effect.added' }]);
  });
});

describe('CMD-010..012 idempotency', () => {
  it('CMT-010: the same command_id and payload returns the stored result and changes no row count', async () => {
    const env = envelope({ payload: { label: 'once' } });
    const first = await send([env]);
    const before = [await count(h.db, 'platform.test_effect'), await count(h.db, 'platform.outbox'), await count(h.db, 'platform.command_log')];
    const second = await send([env]);
    expect(second.results[0]).toEqual({ ...first.results[0] });
    const after = [await count(h.db, 'platform.test_effect'), await count(h.db, 'platform.outbox'), await count(h.db, 'platform.command_log')];
    expect(after).toEqual(before);
  });

  it('CMT-011: the same command_id with a different payload is 422 IDEMPOTENCY_KEY_REUSED and nothing executes', async () => {
    const env = envelope({ payload: { label: 'first-payload' } });
    await send([env]);
    const other = { ...env, payload: { label: 'second-payload' }, payload_hash: testPayloadHash({ label: 'second-payload' }) };
    const { results } = await send([other]);
    const problem = results[0]?.status === 'rejected' ? results[0].problem : undefined;
    expect(problem).toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED', status: 422 });
    expect(await count(h.db, 'platform.test_effect', `label = 'second-payload'`)).toBe(0);
  });

  it('CMT-012: two parallel batches with the same command_id commit once and both carry the same result', async () => {
    const env = envelope({ payload: { label: 'parallel', delayMs: 400 } });
    const [a, b] = await Promise.all([send([env]), send([env])]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.results[0]?.status).toBe('synced');
    expect(b.results[0]).toEqual(a.results[0]);
    expect(await count(h.db, 'platform.test_effect', `label = 'parallel'`)).toBe(1);
    expect(await count(h.db, 'platform.command_log', `command_id = '${env.command_id}'`)).toBe(1);
    expect(await count(h.db, 'platform.outbox', `command_id = '${env.command_id}'`)).toBe(1);
  });
});

describe('CMD-017 errors', () => {
  it('CMT-017: a request without a valid session is 401 problem+json for the whole batch and nothing is stored', async () => {
    const a = envelope({ payload: { label: 'unauth-a' } });
    const b = envelope({ payload: { label: 'unauth-b' } });
    const res = await h.post([a, b], 'not-a-token');
    expect(res.status).toBe(401);
    expect(res.headers.get('content-type')).toBe('application/problem+json');
    expect(await res.json()).toMatchObject({ code: 'UNAUTHENTICATED', status: 401 });
    expect(await count(h.db, 'platform.command_log', `command_id IN ('${a.command_id}', '${b.command_id}')`)).toBe(0);
    expect(await count(h.db, 'platform.audit_log', `command_id IN ('${a.command_id}', '${b.command_id}')`)).toBe(0);
  });

  it('CMT-017: each registry code is returned as a problem with the registry status and code', async () => {
    const expired = envelope({ client_created_at: new Date(fixedNow.getTime() - 73 * 3_600_000).toISOString() });
    const cases: [string, number, unknown][] = [
      ['FORBIDDEN', 403, envelope()],
      ['ORG_MISMATCH', 403, envelope({ org_id: orgB })],
      ['STALE_STATE', 409, envelope({ payload: { label: 'x1', rejectWith: 'STALE_STATE' } })],
      ['INVALID_TRANSITION', 409, envelope({ payload: { label: 'x2', rejectWith: 'INVALID_TRANSITION' } })],
      ['RESERVATION_CONFLICT', 409, envelope({ payload: { label: 'x3', rejectWith: 'RESERVATION_CONFLICT' } })],
      ['COMMAND_EXPIRED', 410, expired],
      ['VALIDATION_FAILED', 422, envelope({ payload: { label: '' } })],
      ['UNSUPPORTED_VERSION', 426, envelope({ schema_version: 1 })],
    ];
    for (const [code, status, env] of cases) {
      const token = code === 'FORBIDDEN' ? 'tech-a' : 'owner-a';
      const forbiddenEnv = code === 'FORBIDDEN' ? { ...(env as object), actor_id: userB } : env;
      const { results } = await send([forbiddenEnv], token);
      const result = results[0];
      expect(result?.status, code).toBe('rejected');
      if (result?.status === 'rejected') {
        expect(result.problem, code).toMatchObject({ code, status, type: `https://gearlivo.com/problems/${code.toLowerCase()}` });
        expect(result.problem.request_id.length, code).toBeGreaterThan(0);
      }
    }
  });
});

describe('CMD-021 / CMD-026 denied and logged', () => {
  it('CMT-021: a denied command is FORBIDDEN, writes an audit row in its own transaction, and is not stored in command_log', async () => {
    const env = envelope({ actor_id: userB, payload: { label: 'denied-1' } });
    const ok = envelope({ actor_id: userB, payload: { label: 'after-denied' } });
    const { results } = await send([env, ok], 'tech-a');
    expect(results.map(rejectedCode)).toEqual(['FORBIDDEN', 'FORBIDDEN']);
    const audit = await h.db.admin.query<{ action: string; actor_id: string; permission: string; command_type: string }>(
      'SELECT action, actor_id, permission, command_type FROM platform.audit_log WHERE command_id = $1',
      [env.command_id],
    );
    expect(audit.rows).toEqual([{ action: 'command.denied', actor_id: userB, permission: 'rental.createDraft', command_type: 'test.effect.add' }]);
    expect(await count(h.db, 'platform.audit_log', `command_id = '${ok.command_id}'`)).toBe(1);
    expect(await count(h.db, 'platform.command_log', `command_id = '${env.command_id}'`)).toBe(0);
    expect(await count(h.db, 'platform.test_effect', `label = 'denied-1'`)).toBe(0);
  });

  it('CMT-026: every command logs one structured line with request_id, org_id, user_id, command_id, type, outcome and latency', async () => {
    h.logs.lines.length = 0;
    const env = envelope({ payload: { label: 'logged' } });
    await send([env]);
    const line = h.logs.lines.find((l) => l['command_id'] === env.command_id);
    expect(line).toMatchObject({ org_id: orgA, user_id: userA, command_id: env.command_id, type: 'test.effect.add', outcome: 'synced' });
    expect(typeof line?.['request_id']).toBe('string');
    expect(typeof line?.['latency_ms']).toBe('number');
    await send([env]);
    const replayed = h.logs.lines.filter((l) => l['command_id'] === env.command_id).at(-1);
    expect(replayed?.['outcome']).toBe('replayed');
  });
});

describe('CMD-023 / CMD-024 age and version', () => {
  it('CMT-023: a command older than the max offline age is COMMAND_EXPIRED and executes nothing; one inside the window runs', async () => {
    const old = envelope({ payload: { label: 'too-old' }, client_created_at: new Date(fixedNow.getTime() - 72 * 3_600_000 - 1000).toISOString() });
    const edge = envelope({ payload: { label: 'edge-ok' }, client_created_at: new Date(fixedNow.getTime() - 71 * 3_600_000).toISOString() });
    const { results } = await send([old, edge]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'synced']);
    expect(rejectedCode(results[0])).toBe('COMMAND_EXPIRED');
    expect(await count(h.db, 'platform.test_effect', `label = 'too-old'`)).toBe(0);
  });

  it('CMT-024: the current and the previous schema_version are accepted, current minus 2 is UNSUPPORTED_VERSION', async () => {
    const results = (await send([envelope({ schema_version: 3 }), envelope({ schema_version: 2 }), envelope({ schema_version: 1 }), envelope({ schema_version: 4 })])).results;
    expect(results.map((r) => (r.status === 'synced' ? 'ok' : rejectedCode(r)))).toEqual(['ok', 'ok', 'UNSUPPORTED_VERSION', 'UNSUPPORTED_VERSION']);
  });
});

describe('CMD-031 / CMD-032 tenant', () => {
  it('CMT-031: an envelope for another org is ORG_MISMATCH and nothing executes', async () => {
    const env = envelope({ org_id: orgB, payload: { label: 'wrong-org' } });
    const { results } = await send([env]);
    expect(rejectedCode(results[0])).toBe('ORG_MISMATCH');
    expect(await count(h.db, 'platform.test_effect', `label = 'wrong-org'`)).toBe(0);
    expect(await count(h.db, 'platform.command_log', `command_id = '${env.command_id}'`)).toBe(0);
  });

  it('CMT-032: a handler that forgets the org_id filter still sees only the session org', async () => {
    await send([envelope({ payload: { label: 'mine' } })]);
    await h.db.admin.query(`INSERT INTO platform.test_effect (org_id, label) VALUES ($1, 'theirs')`, [orgB]);
    const read = envelope({ type: 'test.effect.read', schema_version: 1, payload: {} });
    const { results } = await send([read]);
    const rows = results[0]?.status === 'synced' ? (results[0].result['rows'] as { org_id: string; label: string }[]) : [];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.org_id === orgA)).toBe(true);
    expect(rows.some((r) => r.label === 'theirs')).toBe(false);
  });

  it('STD-DB-05: after a command the pooled connection carries no tenant setting', async () => {
    await send([envelope()]);
    const { rows } = await h.db.app.query<{ org: string | null }>(`SELECT current_setting('app.org_id', true) AS org`);
    expect(rows[0]?.org ?? '').toBe('');
  });
});

describe('batch behaviour', () => {
  it('STD-TEST-22: a batch with one invalid command is 2xx, finishes the queue and reports the rejection per command', async () => {
    const bad = envelope({ payload: { label: '' } });
    const unknown = envelope({ type: 'nope.nothing' });
    const good = envelope({ payload: { label: 'after-bad' } });
    const { status, results } = await send([bad, { garbage: true }, unknown, good]);
    expect(status).toBe(200);
    expect(results.map((r) => r.index)).toEqual([0, 1, 2, 3]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected', 'rejected', 'synced']);
    expect(await count(h.db, 'platform.test_effect', `label = 'after-bad'`)).toBe(1);
  });

  it('STD-API-14: a body that is not a batch is a 4xx problem+json', async () => {
    const res = await h.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer owner-a' }, body: JSON.stringify({ commands: 'x' }) });
    expect(res.status).toBe(422);
    expect(res.headers.get('content-type')).toBe('application/problem+json');
    expect(randomUUID().length).toBe(36);
  });
});
