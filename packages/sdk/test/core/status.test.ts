import { describe, expect, it } from 'vitest';
import { mergeAnnouncements } from '../../src/core/commands/status.ts';
import { batchSynced, createHarness, respond } from '../support/harness.ts';

const probe = { table: 'asset_unit', id: 'row-1' } as const;

describe('commands: status machine', () => {
  it('CMT-014: queued stays queued after the server commits, and becomes synced only when the rows arrive', async () => {
    const h = createHarness({ script: [batchSynced({ id: 'row-1' })], probe });
    h.adapter.setStatus({ connected: false });
    const outcome = await h.client.submit('test.effect.offline', { label: 'x' });
    expect(outcome.kind).toBe('queued');
    if (outcome.kind !== 'queued') return;
    expect(h.statusBook.get(outcome.commandId)?.status).toBe('queued');

    h.adapter.setStatus({ connected: true });
    await h.uploader.drain();
    const committed = h.statusBook.get(outcome.commandId);
    expect(committed?.status).toBe('queued');
    expect(committed?.committed).toBe(true);
    expect(await h.adapter.queue.list()).toHaveLength(1);

    h.adapter.upsertRow('asset_unit', { id: 'row-1' });
    await h.uploader.settled();
    expect(h.statusBook.get(outcome.commandId)?.status).toBe('synced');
    expect(await h.adapter.queue.list()).toHaveLength(0);
  });

  it('CMT-014: an online-only command is pending until the rows arrive, never synced before', async () => {
    const h = createHarness({ script: [batchSynced({ model_id: 'm1', row_version: 1 })], probe: { table: 'model', id: 'm1' } });
    const outcome = await h.client.submit('model.create', { name: 'x' });
    expect(outcome.kind).toBe('committed');
    if (outcome.kind !== 'committed') return;
    expect(outcome.result).toEqual({ model_id: 'm1', row_version: 1 });
    expect(h.statusBook.get(outcome.commandId)?.status).toBe('pending');
    h.adapter.upsertRow('model', { id: 'm1' });
    await h.client.idle();
    expect(h.statusBook.get(outcome.commandId)?.status).toBe('synced');
  });

  it('CMT-014: a rejection is terminal and carries the code', async () => {
    const rejecting = createHarness({
      script: [
        respond(200, {
          results: [{ index: 0, command_id: 'c', status: 'rejected', problem: { type: 't', title: 'Stale state', status: 409, detail: 'd', instance: 'i', code: 'STALE_STATE', request_id: 'r' } }],
        }),
      ],
    });
    const outcome = await rejecting.client.submit('model.create', { name: 'x' });
    expect(outcome.kind).toBe('rejected');
    if (outcome.kind !== 'rejected') return;
    expect(rejecting.statusBook.get(outcome.commandId)?.status).toBe('rejected');
    expect(rejecting.statusBook.get(outcome.commandId)?.problem?.code).toBe('STALE_STATE');
  });

  it('CMT-005: an online-only command is refused while offline and nothing is sent or queued', async () => {
    const h = createHarness();
    h.adapter.setStatus({ connected: false });
    const outcome = await h.client.submit('model.create', { name: 'x' });
    expect(outcome).toEqual({ kind: 'needs-connection' });
    expect(h.http.requests).toHaveLength(0);
    expect(await h.adapter.queue.list()).toHaveLength(0);
  });

  it('CMT-007: an offline-capable command is persisted in command_queue before it reports queued', async () => {
    const h = createHarness();
    h.adapter.setStatus({ connected: false });
    const outcome = await h.client.submit('test.effect.offline', { label: 'x' });
    expect(outcome.kind).toBe('queued');
    const rows = await h.adapter.queue.list();
    expect(rows.map((r) => r.type)).toEqual(['test.effect.offline']);
  });

  it('CMT-001: a retry of the same user action reuses the command_id', async () => {
    const h = createHarness({ script: [{ kind: 'network-error' }, batchSynced({ model_id: 'm1' })] });
    const first = await h.client.submit('model.create', { name: 'x' });
    expect(first.kind).toBe('network-error');
    if (first.kind !== 'network-error') return;
    await h.client.submit('model.create', { name: 'x' }, { commandId: first.commandId });
    const ids = h.http.requests.map((r) => (r.body as { commands: { command_id: string }[] }).commands[0]?.command_id);
    expect(ids[0]).toBe(ids[1]);
  });
});

describe('commands: announcements', () => {
  it('CMT-036: one change is announced alone and three within 1 s merge into one', () => {
    const t = Date.parse('2026-12-12T10:00:00.000Z');
    expect(mergeAnnouncements([{ commandId: 'a', status: 'synced', at: t }])).toEqual([{ kind: 'single', commandId: 'a', status: 'synced' }]);
    const merged = mergeAnnouncements([
      { commandId: 'a', status: 'synced', at: t },
      { commandId: 'b', status: 'synced', at: t + 400 },
      { commandId: 'c', status: 'synced', at: t + 900 },
    ]);
    expect(merged).toEqual([{ kind: 'merged', count: 3, status: 'synced' }]);
  });

  it('CMT-036: changes more than 1 s apart are separate announcements', () => {
    const t = Date.parse('2026-12-12T10:00:00.000Z');
    const out = mergeAnnouncements([
      { commandId: 'a', status: 'synced', at: t },
      { commandId: 'b', status: 'rejected', at: t + 1500 },
    ]);
    expect(out.map((a) => a.kind)).toEqual(['single', 'single']);
  });
});
