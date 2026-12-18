import { MAX_LEDGER_AMOUNT_PAISE } from './ledger.ts';
import type { LedgerEntryType } from './ledger.ts';

// Deposit balance of one rental line, derived from its ledger entries (GP-029..033). Nothing is stored: a mutable balance column could drift from the ledger.

export interface DepositEntry {
  id: string;
  type: LedgerEntryType;
  amountPaise: bigint;
  reversesEntryId?: string | undefined;
}

export interface DepositBalance {
  heldPaise: bigint;
  releasedPaise: bigint;
  adjustedPaise: bigint;
  remainingPaise: bigint;
}

/** A reversal (RF-028) undoes its target: a reversed hold lowers held, a reversed release or adjustment gives the amount back. Non-deposit entries are ignored. */
export function depositBalance(entries: readonly DepositEntry[]): DepositBalance {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  let held = 0n;
  let released = 0n;
  let adjusted = 0n;
  for (const entry of entries) {
    if (entry.type === 'deposit_held') held += entry.amountPaise;
    else if (entry.type === 'deposit_released') released += entry.amountPaise;
    else if (entry.type === 'deposit_adjusted') adjusted += entry.amountPaise;
    else if (entry.type === 'reversal') {
      const target = entry.reversesEntryId === undefined ? undefined : byId.get(entry.reversesEntryId);
      if (target?.type === 'deposit_held') held -= entry.amountPaise;
      else if (target?.type === 'deposit_released') released -= entry.amountPaise;
      else if (target?.type === 'deposit_adjusted') adjusted -= entry.amountPaise;
    }
  }
  return { heldPaise: held, releasedPaise: released, adjustedPaise: adjusted, remainingPaise: held - released - adjusted };
}

export type DepositReversalRefusal = 'hold_already_spent';

/**
 * GP-033, RF-028: reversing a hold removes it from `held`, so it is refused when releases and adjustments already took more than what would stay held.
 * `depositBalance` itself never clamps: a negative remainder is returned as it is, and this check is what stops one from being created. Reversing a
 * release or an adjustment only raises the remainder, so it is always allowed here.
 */
export function checkDepositReversal(entries: readonly DepositEntry[], targetId: string): DepositReversalRefusal | undefined {
  const target = entries.find((entry) => entry.id === targetId);
  if (target?.type !== 'deposit_held') return undefined;
  const after = depositBalance([...entries, { id: `${targetId}:reversal-probe`, type: 'reversal', amountPaise: target.amountPaise, reversesEntryId: targetId }]);
  return after.remainingPaise < 0n ? 'hold_already_spent' : undefined;
}

export type DepositRefusal = 'amount_not_positive' | 'amount_too_large' | 'exceeds_available';

/** GP-030, GP-031, GP-032: a release, adjustment or approval can never take more than what is still held and not already promised to a pending adjustment. */
export function checkDepositTake(amountPaise: bigint, remainingPaise: bigint, pendingPaise: bigint): DepositRefusal | undefined {
  if (amountPaise <= 0n) return 'amount_not_positive';
  if (amountPaise > MAX_LEDGER_AMOUNT_PAISE) return 'amount_too_large';
  return amountPaise > remainingPaise - pendingPaise ? 'exceeds_available' : undefined;
}

/** GP-029: the total held on a line (before releases) never passes the expected deposit of that line. A null expectation allows nothing. */
export function checkDepositCollect(amountPaise: bigint, heldPaise: bigint, expectedPaise: bigint | null): DepositRefusal | undefined {
  if (amountPaise <= 0n) return 'amount_not_positive';
  if (amountPaise > MAX_LEDGER_AMOUNT_PAISE) return 'amount_too_large';
  return heldPaise + amountPaise > (expectedPaise ?? 0n) ? 'exceeds_available' : undefined;
}
