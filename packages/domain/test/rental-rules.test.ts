import { describe, expect, it } from 'vitest';
import { RENTAL_STATUSES, isValidRentalTransition, splitDepositPaise, transitionRental } from '../src/index.ts';

describe('GP-008 / GP-042 / GP-007: rental status moves', () => {
  it('GP-042: draft goes only to reserved or cancelled', () => {
    expect(RENTAL_STATUSES.filter((to) => isValidRentalTransition('draft', to))).toEqual(['reserved', 'cancelled']);
  });

  it('GP-007: cancelled is reachable only from draft and reserved', () => {
    expect(RENTAL_STATUSES.filter((from) => isValidRentalTransition(from, 'cancelled'))).toEqual(['draft', 'reserved']);
  });

  it('GP-008: completed and cancelled are terminal, and no status moves back', () => {
    for (const to of RENTAL_STATUSES) {
      expect(isValidRentalTransition('completed', to)).toBe(false);
      expect(isValidRentalTransition('cancelled', to)).toBe(false);
    }
    expect(transitionRental('active', 'reserved')).toEqual({ ok: false, error: { code: 'INVALID_TRANSITION', from: 'active', to: 'reserved' } });
    expect(transitionRental('reserved', 'active').ok).toBe(true);
  });
});

describe('GP-OQ-03: equal deposit split', () => {
  it('GP-OQ-03: the leftover paise go to the first line and the parts add up exactly', () => {
    expect(splitDepositPaise(100_001n, 3)).toEqual([33_335n, 33_333n, 33_333n]);
    expect(splitDepositPaise(100_000n, 4)).toEqual([25_000n, 25_000n, 25_000n, 25_000n]);
    expect(splitDepositPaise(2n, 3)).toEqual([2n, 0n, 0n]);
    for (const [total, n] of [[999_999n, 7], [1n, 5], [0n, 2]] as const) expect(splitDepositPaise(total, n).reduce((a, b) => a + b, 0n)).toBe(total);
  });
});
