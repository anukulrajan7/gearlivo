import { createStore } from './store.ts';
import type { MutableStore } from './store.ts';

// SHL-OQ-03: a 426 blocks the app until it is updated. The queue is kept (CMD-024).
export interface AppFlags {
  readonly updateRequired: boolean;
}

export function createAppFlags(): MutableStore<AppFlags> {
  return createStore<AppFlags>({ updateRequired: false });
}
