import { describe, expect, it } from 'vitest';
import { assertNever, can, err, isErr, isOk, ok, payloadHash } from '../src/index.ts';
import type { Clock, IdGenerator, RandomSource, Result } from '../src/index.ts';

describe('Result', () => {
  it('STD-TS-05: ok and err carry a typed value or error', () => {
    const good: Result<number, 'BAD'> = ok(1);
    const bad: Result<number, 'BAD'> = err('BAD');
    expect(isOk(good) && good.value).toBe(1);
    expect(isErr(bad) && bad.error).toBe('BAD');
  });

  it('STD-TS-04: assertNever throws on an impossible value', () => {
    expect(() => {
      assertNever('x' as never);
    }).toThrow();
  });
});

describe('ports', () => {
  it('STD-TEST-33: Clock, IdGenerator and RandomSource can be faked', () => {
    const clock: Clock = { now: () => new Date('2026-01-01T00:00:00Z') };
    const ids: IdGenerator = { next: () => 'id-1' };
    const random: RandomSource = { bytes: (n) => new Uint8Array(n) };
    expect(clock.now().toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(ids.next()).toBe('id-1');
    expect(random.bytes(4)).toHaveLength(4);
  });
});

describe('stubs', () => {
  it('T2 placeholder: can() and payloadHash() are not implemented yet', () => {
    expect(() => can('owner', 'asset.read')).toThrow('not implemented');
    expect(() => payloadHash({})).toThrow('not implemented');
  });
});
