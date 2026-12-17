import { useSyncExternalStore } from 'react';

function subscribe(listener: () => void): () => void {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

// Before an organization exists the replica is not connected, so only the browser knows whether sign-in can reach the server.
export function useBrowserOnline(): boolean {
  return useSyncExternalStore(subscribe, () => window.navigator.onLine, () => true);
}
