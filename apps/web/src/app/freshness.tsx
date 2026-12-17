import { useSdk } from '@gearlivo/sdk/react';
import { StaleLabel } from '@gearlivo/ui-web';
import { useSyncExternalStore } from 'react';

// The screens read the local replica, so the data is as old as the last sync. While connected nothing is shown (CMD-044 owns the live indicator).
export function Freshness() {
  const { adapter } = useSdk();
  const status = useSyncExternalStore(adapter.status().subscribe, adapter.status().getSnapshot, adapter.status().getSnapshot);
  if (status.connected) return null;
  return status.lastSyncedAt === undefined ? <StaleLabel state="unknown" /> : <StaleLabel state="stale" updatedAt={status.lastSyncedAt} />;
}
