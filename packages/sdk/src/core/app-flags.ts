import { createStore } from './store.ts';
import type { MutableStore } from './store.ts';

// SHL-OQ-03: a 426 blocks the app until it is updated. The queue is kept (CMD-024).
export interface AppFlags {
  readonly updateRequired: boolean;
  // The server answered with a status the uploader cannot classify (404, 405, 409 ...) several times; rows are kept.
  readonly uploadPaused: boolean;
}

export function createAppFlags(): MutableStore<AppFlags> {
  return createStore<AppFlags>({ updateRequired: false, uploadPaused: false });
}
