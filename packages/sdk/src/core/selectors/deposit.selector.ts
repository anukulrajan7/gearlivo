export type DepositState = 'none' | 'held' | 'partly-released' | 'fully-released';

export interface DepositDisplay {
  readonly state: DepositState;
  readonly heldPaise: number;
  readonly remainingPaise: number;
  // `short` while less than the expected deposit is held; null when the device has no expectation (warehouse).
  readonly coverage: 'short' | 'full' | null;
}

export interface DepositDisplayInput {
  readonly heldPaise: number;
  readonly remainingPaise: number;
  readonly expectedPaise: number | null;
}

// GP-029..033: the balance is the server's number (ledger-derived, RF-043). The SDK only classifies it for display; it never adds ledger entries itself.
export function selectDepositDisplay(input: DepositDisplayInput): DepositDisplay {
  const held = Math.max(0, input.heldPaise);
  const remaining = Math.max(0, input.remainingPaise);
  const state: DepositState = held === 0 ? 'none' : remaining === 0 ? 'fully-released' : remaining < held ? 'partly-released' : 'held';
  const coverage = input.expectedPaise === null ? null : held < input.expectedPaise ? 'short' : 'full';
  return { state, heldPaise: held, remainingPaise: remaining, coverage };
}
