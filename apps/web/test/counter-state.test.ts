import { describe, expect, it } from 'vitest';
import { commandKey, freshLine, photosAfterScan, reduceLine } from '../src/app/counter/counter-state.ts';

describe('counter line state (GP-080, EVD-031, CMD-010)', () => {
  const stored = (capturedAt: string | null) => ({ status: 'stored', capturedAt });

  it('GP-080: only stored photos captured after the scan count', () => {
    const items = [stored('2026-12-18T09:00:00.000Z'), stored('2026-12-18T11:00:00.000Z'), { status: 'uploading', capturedAt: '2026-12-18T12:00:00.000Z' }, stored(null)];
    expect(photosAfterScan(items, '2026-12-18T10:00:00.000Z')).toBe(1);
  });

  it('EVD-031: without a scan time every stored photo counts', () => {
    expect(photosAfterScan([stored('2026-12-18T09:00:00.000Z'), stored(null)], undefined)).toBe(2);
  });

  it('CMD-010: a kept command id survives a failed scan and is dropped once the server answers or the scan is removed', () => {
    const key = commandKey.scan('SER-1', 'scan');
    const kept = reduceLine(freshLine, { kind: 'idKept', key, attempt: { commandId: 'c1', mayBeRecorded: true, occurredAt: '2026-12-18T10:00:00.000Z' } });
    expect(reduceLine(kept, { kind: 'scanFailed' }).commandIds[key]?.commandId).toBe('c1');
    expect(reduceLine(kept, { kind: 'idSettled', key }).commandIds).toEqual({});
    expect(reduceLine(kept, { kind: 'removed' }).commandIds).toEqual({});
  });
});
