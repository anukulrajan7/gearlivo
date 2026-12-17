import { describe, expect, it } from 'vitest';
import { createClockOffset } from '../../src/core/clock-offset.ts';
import { selectMoreBadge } from '../../src/core/selectors/more-badge.selector.ts';
import { selectOutbox } from '../../src/core/selectors/outbox.selector.ts';
import type { QueueEntry, QueueRow } from '../../src/core/sync-adapter.ts';
import { createHarness, fixedClock, orgId, userA } from '../support/harness.ts';

const hour = 3_600_000;

function row(overrides: Partial<QueueRow>): QueueRow {
  return {
    seq: 1,
    commandId: 'c1',
    orgId,
    actorId: userA,
    deviceId: 'd',
    type: 'asset.update',
    schemaVersion: 1,
    payload: { asset_id: 'a1' },
    payloadHash: 'h',
    clientCreatedAt: '2026-12-12T09:55:00.000Z',
    createdOffsetMs: null,
    status: 'queued',
    committed: false,
    result: null,
    problem: null,
    attempts: 0,
    ...overrides,
  };
}

function entry(commandId: string, createdAt: string): QueueEntry {
  return { commandId, orgId, actorId: userA, deviceId: 'd', type: 'asset.update', schemaVersion: 1, payload: {}, payloadHash: 'h', clientCreatedAt: createdAt, createdOffsetMs: null };
}

describe('clock offset and outbox', () => {
  it('CMT-038: ages match server time with the device clock 2 hours ahead or behind, and are never negative', () => {
    for (const skew of [2 * hour, -2 * hour]) {
      const serverNow = Date.parse('2026-12-12T10:00:00.000Z');
      const clock = fixedClock(new Date(serverNow + skew).toISOString());
      const offset = createClockOffset(clock);
      offset.observe(new Date(serverNow).toUTCString());
      expect(offset.offsetMs()).toBe(-skew);
      const createdAt = new Date(serverNow + skew - 5 * 60_000).toISOString();
      const age = offset.ageOf(createdAt, offset.offsetMs());
      expect(age.ageMs).toBe(5 * 60_000);
      expect(age.justNow).toBe(false);
      const future = offset.ageOf(new Date(serverNow + skew + hour).toISOString(), offset.offsetMs());
      expect(future).toEqual({ ageMs: 0, justNow: true });
    }
  });

  it('CMT-038: with an unknown offset a future item shows Just now', () => {
    const clock = fixedClock('2026-12-12T10:00:00.000Z');
    const offset = createClockOffset(clock);
    expect(offset.offsetMs()).toBeUndefined();
    expect(offset.ageOf('2026-12-12T12:00:00.000Z', undefined)).toEqual({ ageMs: 0, justNow: true });
  });

  it('CMT-037: rejected items come first, then queued, grouped by record with the oldest group first', () => {
    const rows = [
      row({ seq: 1, commandId: 'q1', clientCreatedAt: '2026-12-12T09:50:00.000Z', payload: { asset_id: 'a2' } }),
      row({ seq: 2, commandId: 'q2', clientCreatedAt: '2026-12-12T09:51:00.000Z', payload: { asset_id: 'a1' } }),
      row({ seq: 3, commandId: 'q3', clientCreatedAt: '2026-12-12T09:52:00.000Z', payload: { asset_id: 'a2' } }),
      row({ seq: 4, commandId: 'r1', status: 'rejected' }),
    ];
    const outbox = selectOutbox(rows, { nowMs: Date.parse('2026-12-12T10:00:00.000Z'), offsetMs: undefined, actorId: userA });
    expect(outbox.sections.map((s) => s.kind)).toEqual(['needs-attention', 'waiting']);
    expect(outbox.sections[1]?.groups.map((g) => g.items.map((i) => i.commandId))).toEqual([['q1', 'q3'], ['q2']]);
  });

  it('CMT-041: statuses and the unsynced count render from the local queue before any network call', async () => {
    const h = createHarness({ script: [] });
    await h.adapter.enqueueCommand(entry('a', '2026-12-12T09:00:00.000Z'));
    await h.adapter.enqueueCommand(entry('b', '2026-12-12T09:01:00.000Z'));
    await h.adapter.enqueueCommand(entry('c', '2026-12-12T09:02:00.000Z'));
    await h.adapter.queue.patch('c', { status: 'rejected' });
    h.adapter.setStatus({ connected: false });

    const rows = await h.adapter.queue.list();
    h.statusBook.hydrate(rows);

    expect(h.http.requests).toHaveLength(0);
    expect(h.statusBook.get('a')?.status).toBe('queued');
    expect(h.statusBook.get('b')?.status).toBe('queued');
    expect(h.statusBook.get('c')?.status).toBe('rejected');
    expect(selectMoreBadge(rows.length)?.count).toBe(3);
  });
});
