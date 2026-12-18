import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';
import type { RentalStatus } from './action-rules.ts';

// Rental status moves (GP-008, GP-042, GP-007). The same table is held in SQL (migration 0610) and a test compares the two.
const TRANSITIONS: Record<RentalStatus, readonly RentalStatus[]> = {
  draft: ['reserved', 'cancelled'],
  reserved: ['active', 'cancelled'],
  active: ['partially_returned', 'completed'],
  partially_returned: ['completed'],
  completed: [],
  cancelled: [],
};

export const RENTAL_STATUSES = ['draft', 'reserved', 'active', 'partially_returned', 'completed', 'cancelled'] as const satisfies readonly RentalStatus[];

export interface InvalidRentalTransition {
  readonly code: 'INVALID_TRANSITION';
  readonly from: RentalStatus;
  readonly to: RentalStatus;
}

export function transitionRental(from: RentalStatus, to: RentalStatus): Ok<RentalStatus> | Err<InvalidRentalTransition> {
  return TRANSITIONS[from].includes(to) ? ok(to) : err({ code: 'INVALID_TRANSITION', from, to });
}

export function isValidRentalTransition(from: RentalStatus, to: RentalStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** GP-036: the one platform terms template, versioned by release (GP-OQ-11). A later version applies only to rentals reserved after it ships. */
export const PLATFORM_TERMS_VERSION = 'platform-terms-2026-12-18';

/** GP-OQ-03: one deposit amount split equally across lines; the leftover paise go to the first line so the parts add up exactly (GP-002). */
export function splitDepositPaise(totalPaise: bigint, lineCount: number): bigint[] {
  if (lineCount < 1 || totalPaise < 0n) return [];
  const count = BigInt(lineCount);
  const share = totalPaise / count;
  const leftover = totalPaise % count;
  return Array.from({ length: lineCount }, (_, index) => (index === 0 ? share + leftover : share));
}
