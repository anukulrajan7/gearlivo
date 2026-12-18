import { commandRegistry } from '@gearlivo/contracts';
import { describe, expect, it } from 'vitest';
import { createCommandClient } from '../../src/core/commands/client.ts';
import { createSlice2Commands } from '../../src/core/commands/slice2-commands.ts';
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

  it('CMT-004: every wrapper type is a pipeline command in the registry', () => {
    const types = ['rental.createDraft', 'rental.reserve', 'rental.cancel', 'rental.cancel.approve', 'handover.scanOut', 'handover.removeScan', 'handover.recordAccessories', 'handover.waive', 'handover.acknowledgeOnDevice', 'deposit.record', 'deposit.release', 'deposit.adjust.propose', 'deposit.adjust.approve', 'deposit.adjust.reject'] as const;
    for (const type of types) expect(['online-only', 'offline-capable']).toContain(commandRegistry[type]);
    const cmds = createSlice2Commands({ submit: () => Promise.resolve({ kind: 'unknown-type' }) });
    expect(Object.keys(cmds.rental).length + Object.keys(cmds.handover).length + Object.keys(cmds.deposit).length).toBe(types.length);
  });
});
