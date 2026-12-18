import { commandRegistry, handoverScanOutSchema, inspectionCheckKeys } from '@gearlivo/contracts';
import { describe, expect, it } from 'vitest';
import { createCommandClient } from '../../src/core/commands/client.ts';
import { createSlice2Commands, wrapSlice2Command } from '../../src/core/commands/slice2-commands.ts';
import { batchSynced, createHarness, respond } from '../support/harness.ts';

const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

// The harness client uses a small test registry; these tests need the real one.
function realClient(h: ReturnType<typeof createHarness>) {
  return createCommandClient({
    adapter: h.adapter,
    http: h.http,
    session: h.session,
    flags: h.flags,
    statusBook: h.statusBook,
    clock: h.clock,
    ids: h.ids,
    clockOffset: h.clockOffset,
    deviceId: 'device-1',
    uploader: h.uploader,
  });
}

const scanOut = { action_id: id(1), rental_line_id: id(2), serial: 'SER-1', method: 'scan' } as const;

describe('slice-2 command wrappers (CMD-005, CMD-010, GP-010)', () => {
  it('CMT-005: every online-only wrapper answers OFFLINE_REQUIRED offline and queues nothing', async () => {
    const h = createHarness();
    h.adapter.setStatus({ connected: false });
    const cmds = createSlice2Commands(realClient(h));
    const outcomes = await Promise.all([
      cmds.rental.reserve({ rental_id: id(3), preview_hash: 'a'.repeat(64) }),
      cmds.rental.cancel({ rental_id: id(3) }),
      cmds.handover.removeScan({ action_id: id(1), rental_line_id: id(2), scan_id: id(4) }),
      cmds.handover.waive({ action_id: id(1), rental_line_id: id(2), item: 'Charger', reason: 'Customer has their own' }),
      cmds.deposit.release({ rental_line_id: id(2), method: 'upi' }),
    ]);
    expect(outcomes.map((o) => o.kind)).toEqual(Array<string>(5).fill('OFFLINE_REQUIRED'));
    expect(await h.adapter.queue.list()).toEqual([]);
    expect(h.http.requests).toEqual([]);
  });

  it('CMT-007: an offline-capable wrapper is queued offline, with the payload saved before it reports queued', async () => {
    const h = createHarness();
    h.adapter.setStatus({ connected: false });
    const outcome = await createSlice2Commands(realClient(h)).handover.scanOut(scanOut);
    expect(outcome.kind).toBe('queued');
    const rows = await h.adapter.queue.list();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.type).toBe('handover.scanOut');
  });

  it('CMT-010: a retry that passes the first commandId sends the same id, a new action gets a new one', async () => {
    const h = createHarness({ script: [respond(503), batchSynced({ ok: true }), batchSynced({ ok: true })] });
    const cmds = createSlice2Commands(realClient(h));
    const first = await cmds.rental.cancel({ rental_id: id(3) });
    expect(first.kind).toBe('transient');
    if (first.kind !== 'transient') return;
    const retry = await cmds.rental.cancel({ rental_id: id(3) }, { commandId: first.commandId });
    expect(retry.kind === 'committed' && retry.commandId).toBe(first.commandId);
    const fresh = await cmds.rental.cancel({ rental_id: id(3) });
    expect(fresh.kind === 'committed' && fresh.commandId).not.toBe(first.commandId);
    const sent = h.http.requests.map((r) => (r.body as { commands: { command_id: string }[] }).commands[0]?.command_id);
    expect(sent[0]).toBe(sent[1]);
    expect(sent[2]).not.toBe(sent[0]);
  });

  it('CMT-001: a payload that fails the contract schema is refused before anything is sent or enqueued', async () => {
    const h = createHarness();
    const cmds = createSlice2Commands(realClient(h));
    const bad = await cmds.deposit.record({ rental_id: 'not-a-uuid', method: 'upi', allocations: [] });
    expect(bad.kind).toBe('invalid');
    if (bad.kind === 'invalid') expect(bad.issues.map((i) => i.path)).toContain('rental_id');
    const manualWithoutReason = await cmds.handover.scanOut({ ...scanOut, method: 'manual' });
    expect(manualWithoutReason.kind).toBe('invalid');
    expect(h.http.requests).toEqual([]);
    expect(await h.adapter.queue.list()).toEqual([]);
  });

  it('CMT-004: every online-only or offline-capable slice-2 registry key has a wrapper, and nothing else is wrapped', () => {
    const prefixes = ['rental.', 'handover.', 'deposit.', 'return.', 'inspection.', 'pricePolicy.', 'customer.', 'recipient.', 'contact.'];
    const expected = Object.entries(commandRegistry)
      .filter(([type, kind]) => (kind === 'online-only' || kind === 'offline-capable') && prefixes.some((prefix) => type.startsWith(prefix)))
      .map(([type]) => type)
      .sort();
    const cmds = createSlice2Commands({ submit: () => Promise.resolve({ kind: 'unknown-type' }) });
    const groups: readonly Record<string, { readonly commandType: string }>[] = Object.values(cmds);
    const wrapped = groups.flatMap((group) => Object.values(group).map((command) => command.commandType)).sort();
    expect(wrapped).toEqual(expected);
    expect(new Set(wrapped).size).toBe(wrapped.length);
  });

  it('CMT-004: wrap refuses a type that is not a pipeline command', () => {
    const client = { submit: () => Promise.resolve({ kind: 'unknown-type' as const }) };
    expect(() => wrapSlice2Command(client, 'handover.acknowledge', handoverScanOutSchema)).toThrow('not a pipeline command');
    expect(() => wrapSlice2Command(client, 'deposits.pendingAdjustments', handoverScanOutSchema)).toThrow('not a pipeline command');
  });

  // --- return (S2-T8) ---
  it('CMT-007: return.scanIn, return.recordAccessories and inspection.record are queued offline, in the registry as offline-capable', async () => {
    const h = createHarness();
    h.adapter.setStatus({ connected: false });
    const cmds = createSlice2Commands(realClient(h));
    const outcomes = await Promise.all([
      cmds.return.scanIn({ action_id: id(1), rental_line_id: id(2), serial: 'SER-1', method: 'scan' }),
      cmds.return.recordAccessories({ action_id: id(1), rental_line_id: id(2), items: [{ name: 'Charger', answer: 'came_back' }] }),
      cmds.inspection.record({ action_id: id(5), checks: inspectionCheckKeys.map((key) => ({ key, result: 'pass' as const })), grade: 'A', findings: [], outcome: 'ready' }),
    ]);
    expect(outcomes.map((o) => o.kind)).toEqual(Array<string>(3).fill('queued'));
    expect((await h.adapter.queue.list()).map((row) => row.type).sort()).toEqual(['inspection.record', 'return.recordAccessories', 'return.scanIn']);
  });

  it('CMT-005: inspection.markReady is online-only: OFFLINE_REQUIRED offline, nothing queued', async () => {
    const h = createHarness();
    h.adapter.setStatus({ connected: false });
    const outcome = await createSlice2Commands(realClient(h)).inspection.markReady({ asset_id: id(6) });
    expect(outcome.kind).toBe('OFFLINE_REQUIRED');
    expect(await h.adapter.queue.list()).toEqual([]);
  });

  it('CMT-001: return and inspection payloads that break the contract are refused before anything is sent', async () => {
    const h = createHarness();
    const cmds = createSlice2Commands(realClient(h));
    const manual = await cmds.return.scanIn({ action_id: id(1), rental_line_id: id(2), serial: 'SER-1', method: 'manual' });
    expect(manual.kind).toBe('invalid');
    const readyWithFailure = await cmds.inspection.record({
      action_id: id(5),
      checks: inspectionCheckKeys.map((key) => ({ key, result: key === 'ports' ? ('fail' as const) : ('pass' as const) })),
      grade: 'B',
      findings: [],
      outcome: 'ready',
    });
    expect(readyWithFailure.kind).toBe('invalid');
    expect(h.http.requests).toEqual([]);
    expect(await h.adapter.queue.list()).toEqual([]);
  });

  // --- customers (S2-T15) ---
  it('CMT-005: every customers command is online-only: OFFLINE_REQUIRED offline and nothing is queued', async () => {
    const h = createHarness();
    h.adapter.setStatus({ connected: false });
    const cmds = createSlice2Commands(realClient(h));
    const outcomes = await Promise.all([
      cmds.customer.create({ legal_name: 'Acme', billing_contact: { name: 'Meera', email: 'meera@acme.in' } }),
      cmds.recipient.create({ customer_id: id(1), name: 'Dev', email: 'dev@acme.in' }),
      cmds.recipient.deactivate({ recipient_id: id(2), expected_version: 1 }),
      cmds.contact.proposeChange({ owner_kind: 'customer', owner_id: id(1), email: 'rohan@acme.in' }),
      cmds.contact.verify({ owner_kind: 'customer', owner_id: id(1), code: '123456', channel: 'email' }),
      cmds.contact.resendVerification({ owner_kind: 'recipient', owner_id: id(2) }),
    ]);
    expect(outcomes.map((o) => o.kind)).toEqual(Array<string>(6).fill('OFFLINE_REQUIRED'));
    expect(await h.adapter.queue.list()).toEqual([]);
  });

  it('CMT-001: a customers payload that breaks the contract is refused before anything is sent', async () => {
    const h = createHarness();
    const cmds = createSlice2Commands(realClient(h));
    const badEmail = await cmds.contact.verify({ owner_kind: 'customer', owner_id: id(1), code: '12', channel: 'email' });
    expect(badEmail.kind).toBe('invalid');
    const lockedEmail = await cmds.recipient.update({ recipient_id: id(2), expected_version: 1, email: 'x@acme.in' } as never);
    expect(lockedEmail.kind).toBe('invalid');
    expect(h.http.requests).toEqual([]);
  });
});

// --- rates (S2-T16) ---
describe('rates command wrappers (RF-001, RF-004, RF-054)', () => {
  const create = { model_id: id(1), rate_basis: 'daily', rate_paise: 150_000, effective_from: '2026-12-20' } as const;

  it('RF-054: pricePolicy.create and pricePolicy.supersede answer OFFLINE_REQUIRED offline and queue nothing', async () => {
    const h = createHarness();
    h.adapter.setStatus({ connected: false });
    const cmds = createSlice2Commands(realClient(h));
    const outcomes = await Promise.all([cmds.pricePolicy.create(create), cmds.pricePolicy.supersede({ policy_id: id(2), rate_paise: 170_000, effective_from: '2026-12-25' })]);
    expect(outcomes.map((o) => o.kind)).toEqual(['OFFLINE_REQUIRED', 'OFFLINE_REQUIRED']);
    expect(await h.adapter.queue.list()).toEqual([]);
    expect(h.http.requests).toEqual([]);
  });

  it('RF-006: a rate of zero paise or a fractional paise value is refused before anything is sent', async () => {
    const h = createHarness();
    const cmds = createSlice2Commands(realClient(h));
    expect((await cmds.pricePolicy.create({ ...create, rate_paise: 0 })).kind).toBe('invalid');
    expect((await cmds.pricePolicy.create({ ...create, rate_paise: 100.5 })).kind).toBe('invalid');
    expect(h.http.requests).toEqual([]);
  });

  it('RF-001: a valid pricePolicy.create is sent as one command of that type', async () => {
    const h = createHarness({ script: [batchSynced({ policy_id: id(9), version: 1 })] });
    const outcome = await createSlice2Commands(realClient(h)).pricePolicy.create(create);
    expect(outcome.kind).toBe('committed');
    expect((h.http.requests[0]?.body as { commands: { type: string }[] }).commands[0]?.type).toBe('pricePolicy.create');
  });
});
