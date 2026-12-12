import type { IdGenerator } from '@gearlivo/domain';

// Where the device id survives restarts: a plain key-value file or table, not the synced replica.
export interface DeviceIdStore {
  read(): Promise<string | undefined>;
  write(deviceId: string): Promise<void>;
}

export async function getOrCreateDeviceId(store: DeviceIdStore, ids: IdGenerator): Promise<string> {
  const existing = await store.read();
  if (existing) return existing;
  const created = ids.next();
  await store.write(created);
  return created;
}
