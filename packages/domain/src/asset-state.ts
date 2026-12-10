import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';

export const ASSET_STATES = ['available', 'out', 'inspection', 'repair', 'retired', 'lost'] as const;
export type AssetState = (typeof ASSET_STATES)[number];

// Transition table of CAT-018. repair -> repair is the custody-only vendor hand-off (CAT-047).
const TRANSITIONS: Record<AssetState, readonly AssetState[]> = {
  available: ['out', 'inspection', 'repair', 'retired', 'lost'],
  out: ['inspection', 'lost'],
  inspection: ['available', 'repair', 'retired', 'lost'],
  repair: ['repair', 'inspection', 'retired', 'lost'],
  lost: ['out', 'inspection', 'retired'],
  retired: [],
};

export interface InvalidTransition {
  readonly code: 'INVALID_TRANSITION';
  readonly from: AssetState;
  readonly to: AssetState;
}

export function transitionAsset(from: AssetState, to: AssetState): Ok<AssetState> | Err<InvalidTransition> {
  return TRANSITIONS[from].includes(to) ? ok(to) : err({ code: 'INVALID_TRANSITION', from, to });
}

// CAT-024: a found unit goes back to out only if it was out before it was lost.
export function foundTarget(stateBeforeLost: AssetState): 'out' | 'inspection' {
  return stateBeforeLost === 'out' ? 'out' : 'inspection';
}
