import { createWebAdapter, createWebConnector, openPowerSyncDatabase } from '../../src/web/index.ts';
import type { WebAdapter, WebDatabase } from '../../src/web/index.ts';

const dbFilename = 'gearlivo-browser.db';

interface OpfsFile {
  readonly path: string;
  readonly size: number;
}

export interface ScanResult {
  readonly files: readonly OpfsFile[];
  readonly found: Record<string, string[]>;
}

let adapter: WebAdapter | undefined;
let captured: WebDatabase | undefined;
let remoteWiped = false;

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('call open() first');
  return value;
}

function containsAscii(bytes: Uint8Array, needle: string): boolean {
  return new TextDecoder('latin1').decode(bytes).includes(needle);
}

async function listOpfs(directory: FileSystemDirectoryHandle, prefix: string, into: { path: string; handle: FileSystemFileHandle }[]): Promise<void> {
  for await (const [name, handle] of directory.entries()) {
    if (handle.kind === 'directory') await listOpfs(handle, `${prefix}${name}/`, into);
    else into.push({ path: `${prefix}${name}`, handle: handle });
  }
}

async function scanOpfs(needles: readonly string[]): Promise<ScanResult> {
  const entries: { path: string; handle: FileSystemFileHandle }[] = [];
  await listOpfs(await navigator.storage.getDirectory(), '', entries);
  const files: OpfsFile[] = [];
  const found: Record<string, string[]> = {};
  for (const entry of entries) {
    const file = await entry.handle.getFile();
    files.push({ path: entry.path, size: file.size });
    const bytes = new Uint8Array(await file.arrayBuffer());
    for (const needle of needles) if (containsAscii(bytes, needle)) (found[needle] ??= []).push(entry.path);
  }
  return { files, found };
}

async function dumpIndexedDb(): Promise<string> {
  const names = (await indexedDB.databases()).flatMap((d) => (d.name ? [d.name] : []));
  const parts: string[] = [`databases:${names.join(',')}`];
  for (const name of names) {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        reject(new Error(`cannot open ${name}`));
      };
    });
    for (const store of Array.from(db.objectStoreNames)) {
      const rows = await new Promise<unknown[]>((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => {
          resolve(request.result as unknown[]);
        };
        request.onerror = () => {
          reject(new Error(`cannot read ${store}`));
        };
      });
      parts.push(`${name}/${store}:${JSON.stringify(rows)}`);
    }
    db.close();
  }
  return parts.join('\n');
}

function dumpWebStorage(): string {
  const read = (storage: Storage): string => Object.keys(storage).map((key) => `${key}=${storage.getItem(key) ?? ''}`).join('\n');
  return `${read(localStorage)}\n${read(sessionStorage)}\n${document.cookie}`;
}

const harness = {
  open(): Promise<number> {
    adapter = createWebAdapter({
      apiBaseUrl: location.origin,
      powerSyncUrl: `${location.origin}/powersync`,
      dbFilename,
      onRemoteWipe: () => {
        remoteWiped = true;
      },
      openDatabase: (name) => {
        captured = openPowerSyncDatabase(name);
        return captured;
      },
    });
    return harness.secureDeleteValue();
  },
  async secureDeleteValue(): Promise<number> {
    await must(adapter).queue.list();
    const db = must(captured);
    const rows = await db.writeLock((context) => context.getAll<Record<string, unknown>>('PRAGMA secure_delete'));
    return Number(Object.values(rows[0] ?? {})[0]);
  },
  async writeMarkers(commandId: string, queueMarker: string, replicaMarker: string): Promise<void> {
    await must(adapter).enqueueCommand({
      commandId,
      orgId: undefined,
      actorId: 'actor-1',
      deviceId: 'device-1',
      type: 'model.create',
      schemaVersion: 1,
      payload: { note: queueMarker },
      payloadHash: 'hash',
      clientCreatedAt: '2026-12-12T10:00:00.000Z',
      createdOffsetMs: null,
    });
    await must(captured).execute('INSERT INTO model (id, org_id, make, name) VALUES (?, ?, ?, ?)', ['model-1', 'org-A', 'Make', replicaMarker]);
  },
  async removeQueueRow(commandId: string): Promise<void> {
    await must(adapter).queue.remove(commandId);
  },
  async removeQueueRowWithoutSecureDelete(commandId: string): Promise<void> {
    await must(captured).writeLock(async (context) => {
      await context.execute('PRAGMA secure_delete = OFF');
      await context.execute('DELETE FROM command_queue WHERE command_id = ?', [commandId]);
    });
  },
  remoteWiped(): boolean {
    return remoteWiped;
  },
  async queueCount(): Promise<number> {
    return (await must(adapter).queue.list()).length;
  },
  async fetchCredentials(): Promise<unknown> {
    return createWebConnector({ apiBaseUrl: location.origin, powerSyncUrl: `${location.origin}/powersync` }).fetchCredentials();
  },
  async connect(): Promise<void> {
    await must(adapter).connect({ userId: 'u', orgId: undefined, role: undefined, getToken: () => Promise.resolve(undefined) });
  },
  async signOut(): Promise<void> {
    await must(adapter).signOut();
  },
  scanOpfs,
  async scanBrowserStorage(needles: readonly string[]): Promise<Record<string, boolean>> {
    const haystack = `${dumpWebStorage()}\n${await dumpIndexedDb()}`;
    return Object.fromEntries(needles.map((needle) => [needle, haystack.includes(needle)]));
  },
};

Object.assign(window, { harness });

export type Harness = typeof harness;
