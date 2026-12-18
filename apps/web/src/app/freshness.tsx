import { useSdk } from '@gearlivo/sdk/react';
import { StaleLabel } from '@gearlivo/ui-web';
import { useEffect, useState, useSyncExternalStore } from 'react';

// CMD-OQ-06 default.
const staleAfterMs = 10 * 60_000;

// CMD-035: the screens read the local replica. Offline, once the last sync is older than the threshold, the record says how old it is. Online nothing is shown (CMD-044 owns the live indicator).
export function Freshness() {
  const { adapter, now } = useSdk();
  const status = useSyncExternalStore(adapter.status().subscribe, adapter.status().getSnapshot, adapter.status().getSnapshot);
  const [, setTick] = useState(0);
  const syncedAt = status.lastSyncedAt === undefined ? undefined : Date.parse(status.lastSyncedAt);
  const remaining = syncedAt === undefined ? 0 : syncedAt + staleAfterMs - now();

  useEffect(() => {
    if (status.connected || remaining <= 0) return;
    const timer = setTimeout(() => {
      setTick((tick) => tick + 1);
    }, remaining);
    return () => {
      clearTimeout(timer);
    };
  }, [status.connected, remaining]);

  if (status.connected) return null;
  if (status.lastSyncedAt === undefined) return <StaleLabel state="unknown" />;
  return remaining > 0 ? null : <StaleLabel state="stale" updatedAt={status.lastSyncedAt} />;
}
