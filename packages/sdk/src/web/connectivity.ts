import { createStore } from '../core/store.ts';
import type { Store } from '../core/store.ts';

export interface ConnectivityWindow {
  readonly navigator: { readonly onLine: boolean };
  addEventListener(name: 'online' | 'offline', listener: () => void): void;
  removeEventListener(name: 'online' | 'offline', listener: () => void): void;
}

export interface Connectivity extends Store<boolean> {
  dispose(): void;
}

// CMD-047: navigator.onLine plus the online and offline events.
export function createConnectivity(win: ConnectivityWindow): Connectivity {
  const store = createStore(win.navigator.onLine);
  const online = (): void => {
    store.set(true);
  };
  const offline = (): void => {
    store.set(false);
  };
  win.addEventListener('online', online);
  win.addEventListener('offline', offline);
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    dispose() {
      win.removeEventListener('online', online);
      win.removeEventListener('offline', offline);
    },
  };
}
