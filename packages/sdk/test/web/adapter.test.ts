import { describe, expect, it } from 'vitest';
import { createWebAdapter, createWebConnector, createWebCredentialPort } from '../../src/web/index.ts';
import type { WebDatabase } from '../../src/web/index.ts';
import type { QueueEntry } from '../../src/core/sync-adapter.ts';

interface Recorded {
  readonly calls: string[];
  readonly db: WebDatabase;
}

function fakeDatabase(options: { secureDelete?: number; connected?: boolean } = {}): Recorded {
  const calls: string[] = [];
  let secureDelete = 0;
  const context: Pick<WebDatabase, 'execute' | 'getAll'> = {
    execute(sql: string) {
      calls.push(sql);
      if (/PRAGMA secure_delete\s*=\s*ON/i.test(sql)) secureDelete = options.secureDelete ?? 1;
      return Promise.resolve({});
    },
    getAll(sql: string) {
      calls.push(sql);
      return Promise.resolve((/PRAGMA secure_delete\s*$/i.test(sql) ? [{ secure_delete: secureDelete }] : []) as never);
    },
  };
  const db: WebDatabase = {
    currentStatus: { connected: options.connected ?? false, connecting: false, downloading: false, hasSynced: undefined, lastSyncedAt: undefined },
    init: () => {
      calls.push('init');
      return Promise.resolve();
    },
    writeLock: (callback) => callback(context),
    execute: context.execute,
    getAll: context.getAll,
    watchWithCallback: () => undefined,
    registerListener: () => () => undefined,
    connect: () => {
      calls.push('connect');
      return Promise.resolve();
    },
    disconnect: () => {
      calls.push('disconnect');
      return Promise.resolve();
    },
    disconnectAndClear: () => {
      calls.push('disconnectAndClear');
      return Promise.resolve();
    },
    close: () => {
      calls.push('close');
      return Promise.resolve();
    },
  };
  return { calls, db };
}

const noWindow = { navigator: { onLine: true }, addEventListener: () => undefined, removeEventListener: () => undefined };

function adapterWith(recorded: Recorded, extra: { fetchFn?: typeof fetch; deleted?: string[] } = {}) {
  return createWebAdapter({
    apiBaseUrl: 'https://api.test',
    powerSyncUrl: 'https://sync.test',
    dbFilename: 'gearlivo-test.db',
    openDatabase: () => recorded.db,
    deleteLocalFiles: (name) => {
      extra.deleted?.push(name);
      recorded.calls.push('deleteLocalFiles');
      return Promise.resolve();
    },
    window: noWindow,
    ...(extra.fetchFn ? { fetchFn: extra.fetchFn } : {}),
  });
}

const entry: QueueEntry = {
  commandId: '0190a000-0000-7000-8000-000000000001',
  orgId: undefined,
  actorId: 'u1',
  deviceId: 'd1',
  type: 'model.create',
  schemaVersion: 1,
  payload: { a: 1 },
  payloadHash: 'h',
  clientCreatedAt: '2026-12-12T10:00:00.000Z',
  createdOffsetMs: null,
};

describe('web adapter', () => {
  it('CMD-029: PRAGMA secure_delete=ON runs on open, before any other statement, and is read back', async () => {
    const recorded = fakeDatabase();
    const adapter = adapterWith(recorded);
    await adapter.enqueueCommand(entry);
    const pragma = recorded.calls.findIndex((c) => /PRAGMA secure_delete\s*=\s*ON/i.test(c));
    const readBack = recorded.calls.findIndex((c) => /PRAGMA secure_delete\s*$/i.test(c));
    const firstWrite = recorded.calls.findIndex((c) => /INSERT INTO command_queue/i.test(c));
    expect(pragma).toBeGreaterThan(-1);
    expect(readBack).toBeGreaterThan(pragma);
    expect(firstWrite).toBeGreaterThan(readBack);
  });

  it('CMD-029: opening fails closed when secure_delete did not turn on', async () => {
    const recorded = fakeDatabase({ secureDelete: 0 });
    const adapter = adapterWith(recorded);
    await expect(adapter.enqueueCommand(entry)).rejects.toThrow(/secure_delete/);
    expect(recorded.calls).not.toContain('connect');
  });

  it('CMD-029: sign-out ends the server session, clears the database, closes it, then deletes the files', async () => {
    const recorded = fakeDatabase();
    const requests: { url: string; init: RequestInit | undefined }[] = [];
    const fetchFn = ((url: string, init?: RequestInit) => {
      requests.push({ url, init });
      recorded.calls.push('server-sign-out');
      return Promise.resolve(new Response(null, { status: 204 }));
    }) as typeof fetch;
    const deleted: string[] = [];
    const adapter = adapterWith(recorded, { fetchFn, deleted });
    await adapter.enqueueCommand(entry);
    await adapter.signOut();
    expect(requests[0]?.url).toBe('https://api.test/auth/sign-out');
    expect(requests[0]?.init?.credentials).toBe('include');
    expect(requests[0]?.init?.method).toBe('POST');
    const order = ['server-sign-out', 'disconnectAndClear', 'close', 'deleteLocalFiles'].map((c) => recorded.calls.indexOf(c));
    expect(order.every((i) => i > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(deleted).toEqual(['gearlivo-test.db']);
  });

  it('CMD-056: an offline sign-out still deletes everything locally', async () => {
    const recorded = fakeDatabase();
    const fetchFn = (() => Promise.reject(new TypeError('offline'))) as typeof fetch;
    const deleted: string[] = [];
    const adapter = adapterWith(recorded, { fetchFn, deleted });
    await adapter.signOut();
    expect(deleted).toEqual(['gearlivo-test.db']);
    expect(recorded.calls).toContain('disconnectAndClear');
  });

  it('CMD-029: disconnect with wipe deletes the database files and does not call the server', async () => {
    const recorded = fakeDatabase();
    const fetchFn = (() => Promise.reject(new Error('must not be called'))) as typeof fetch;
    const deleted: string[] = [];
    const adapter = adapterWith(recorded, { fetchFn, deleted });
    await adapter.enqueueCommand(entry);
    await adapter.disconnect({ wipe: true });
    expect(deleted).toEqual(['gearlivo-test.db']);
  });
});

describe('web credentials', () => {
  it('CMD-055: fetchCredentials posts to /auth/token with credentials include and keeps no token', async () => {
    const seen: { url: string; init: RequestInit | undefined }[] = [];
    const fetchFn = ((url: string, init?: RequestInit) => {
      seen.push({ url, init });
      return Promise.resolve(Response.json({ token: 'jwt-value', expiresIn: 300 }));
    }) as typeof fetch;
    const connector = createWebConnector({ apiBaseUrl: 'https://api.test', powerSyncUrl: 'https://sync.test', fetchFn });
    const credentials = await connector.fetchCredentials();
    expect(credentials).toEqual({ endpoint: 'https://sync.test', token: 'jwt-value' });
    expect(seen[0]?.url).toBe('https://api.test/auth/token');
    expect(seen[0]?.init?.credentials).toBe('include');
    expect(seen[0]?.init?.method).toBe('POST');
    expect(JSON.stringify(seen[0]?.init?.headers ?? {})).not.toMatch(/authorization/i);
  });

  it('CMD-055: a 401 means signed out (null), a network failure throws so PowerSync retries', async () => {
    const unauthorized = createWebConnector({ apiBaseUrl: 'https://a', powerSyncUrl: 'https://s', fetchFn: (() => Promise.resolve(new Response(null, { status: 401 }))) });
    expect(await unauthorized.fetchCredentials()).toBeNull();
    const down = createWebConnector({ apiBaseUrl: 'https://a', powerSyncUrl: 'https://s', fetchFn: (() => Promise.reject(new TypeError('offline'))) });
    await expect(down.fetchCredentials()).rejects.toThrow();
  });

  it('CMD-055: the web credential port stores nothing and reads nothing', async () => {
    const port = createWebCredentialPort();
    await port.write('should-not-be-kept');
    expect(await port.read()).toBeUndefined();
    await port.clear();
    expect(await port.read()).toBeUndefined();
  });
});

describe('web connectivity', () => {
  it('CMD-047: online and offline events drive status.connected', async () => {
    const listeners = new Map<string, () => void>();
    const win = {
      navigator: { onLine: true },
      addEventListener: (name: string, fn: () => void) => {
        listeners.set(name, fn);
      },
      removeEventListener: () => undefined,
    };
    const recorded = fakeDatabase({ connected: true });
    const adapter = createWebAdapter({ apiBaseUrl: 'https://a', powerSyncUrl: 'https://s', dbFilename: 'x.db', openDatabase: () => recorded.db, deleteLocalFiles: () => Promise.resolve(), window: win });
    await adapter.enqueueCommand(entry);
    const status = adapter.status();
    const seen: boolean[] = [];
    status.subscribe(() => seen.push(status.getSnapshot().connected));
    win.navigator.onLine = false;
    listeners.get('offline')?.();
    win.navigator.onLine = true;
    listeners.get('online')?.();
    expect(adapter.connectivity.getSnapshot()).toBe(true);
    expect(seen).toEqual([false, true]);
  });
});
