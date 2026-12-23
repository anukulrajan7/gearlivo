import { describe, expect, it } from 'vitest';
import { IDEMPOTENCY_SAFE_MS, noticeFactHolds, planResend } from '../src/index.ts';

describe('NTF-006: the fact a notice claims', () => {
  it.each([
    ['rental_reserved', { rentalStatus: 'reserved' }, true],
    ['rental_reserved', { rentalStatus: 'completed' }, true],
    ['rental_reserved', { rentalStatus: 'cancelled' }, false],
    ['rental_reserved', {}, false],
    ['handover_acknowledged', { lineStatus: 'out' }, true],
    ['handover_acknowledged', { lineStatus: 'returned' }, true],
    ['handover_acknowledged', { lineStatus: 'reserved' }, false],
    ['line_returned', { lineStatus: 'returned' }, true],
    ['line_returned', { lineStatus: 'out' }, false],
    ['return_due_soon', { lineStatus: 'out', lineEndOn: '2029-01-10', claimedEndOn: '2029-01-10' }, true],
    ['return_due_soon', { lineStatus: 'out', lineEndOn: '2029-01-20', claimedEndOn: '2029-01-10' }, false],
    ['return_due_soon', { lineStatus: 'returned', lineEndOn: '2029-01-10', claimedEndOn: '2029-01-10' }, false],
    ['return_due_soon', {}, false],
    ['return_overdue', { lineStatus: 'out' }, true],
    ['return_overdue', { lineStatus: 'returned' }, false],
    ['contact_changed', {}, true],
    ['otp', {}, true],
  ])('NTF-006: %s with %j holds: %s', (type, current, holds) => {
    expect(noticeFactHolds(type, current)).toBe(holds);
  });

  it.each(['action_status_changed', 'member_invite', 'link_issued', 'unknown'])('NTF-006: %s has no check yet, which is neither true nor false', (type) => {
    expect(noticeFactHolds(type, {})).toBeUndefined();
  });
});

describe('NTF-016, NTF-017: what a retry may do', () => {
  const young = IDEMPOTENCY_SAFE_MS - 1;

  it.each([
    [true, false, 0, 'same_attempt'],
    [true, false, IDEMPOTENCY_SAFE_MS * 2, 'same_attempt'],
    [false, false, 0, 'next_attempt'],
    [true, true, young, 'same_attempt'],
    [true, true, IDEMPOTENCY_SAFE_MS, 'give_up'],
    [false, true, 0, 'give_up'],
  ] as const)('NTF-016: same content %s, may have been accepted %s, age %d ms gives %s', (sameContent, mayHaveBeenAccepted, ageMs, plan) => {
    expect(planResend({ sameContent, mayHaveBeenAccepted, ageMs })).toBe(plan);
  });

  it('NTF-016: stops repeating before the provider forgets the key after 24 hours', () => {
    expect(IDEMPOTENCY_SAFE_MS).toBeLessThan(24 * 60 * 60 * 1000);
  });
});
