import { describe, expect, it, vi } from 'vitest';
import { createWebAdapter, createWebConnector, createWebCredentialPort } from '../../src/web/index.ts';
import type { WebConnector, WebDatabase } from '../../src/web/index.ts';
import type { QueueEntry } from '../../src/core/sync-adapter.ts';

interface Recorded {
  readonly calls: string[];
  readonly db: WebDatabase;
}

interface FakeOptions {
  secureDelete?: number;
  connected?: boolean;
  throwOn?: 'init' | 'disconnect' | 'disconnectAndClear' | 'close';
  watchRows?: unknown[];
  onConnect?: (connector: WebConnector) => void;
  onDisconnect?: () => void;
}

function fakeDatabase(options: FakeOptions = {}): Recorded {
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
      return options.throwOn === 'init' ? Promise.reject(new Error('init failed')) : Promise.resolve();
    },
    writeLock: (callback) => callback(context),
    execute: context.execute,
    getAll: context.getAll,
    watchWithCallback: (_sql, _params, handler) => {
      handler.onResult({ rows: { _array: options.watchRows ?? [] } });
    },
    registerListener: () => () => undefined,
    connect: (connector) => {
      calls.push('connect');
      options.onConnect?.(connector);
      return Promise.resolve();
    },
    disconnect: () => {
      calls.push('disconnect');
      options.onDisconnect?.();
      return options.throwOn === 'disconnect' ? Promise.reject(new Error('disconnect failed')) : Promise.resolve();
    },
    disconnectAndClear: () => {
      calls.push('disconnectAndClear');
      return options.throwOn === 'disconnectAndClear' ? Promise.reject(new Error('clear failed')) : Promise.resolve();
    },
    close: () => {
      calls.push('close');
      return options.throwOn === 'close' ? Promise.reject(new Error('close failed')) : Promise.resolve();
    },
  };
  return { calls, db };
}

const noWindow = { navigator: { onLine: true }, addEventListener: () => undefined, removeEventListener: () => undefined };

interface FakeChannel {
  readonly posted: unknown[];
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage(message: unknown): void;
  close(): void;
}

function fakeChannel(): FakeChannel {
  return {
    posted: [],
    onmessage: null,
    postMessage(message) {
      this.posted.push(message);
    },
    close() {
      this.onmessage = null;
    },
  };
}

interface AdapterExtra {
  fetchFn?: typeof fetch;
  deleted?: string[];
  channel?: FakeChannel;
  signOutTimeoutMs?: number;
  onRemoteWipe?: () => void;
  openDatabase?: () => WebDatabase;
}

function adapterWith(recorded: Recorded, extra: AdapterExtra = {}) {
  return createWebAdapter({
    apiBaseUrl: 'https://api.test',
    powerSyncUrl: 'https://sync.test',
    dbFilename: 'gearlivo-test.db',
    openDatabase: extra.openDatabase ?? (() => recorded.db),
    ...(extra.channel ? { createWipeChannel: () => extra.channel } : {}),
    ...(extra.signOutTimeoutMs === undefined ? {} : { signOutTimeoutMs: extra.signOutTimeoutMs }),
    ...(extra.onRemoteWipe ? { onRemoteWipe: extra.onRemoteWipe } : {}),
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
    await adapter.enqueueCommand(entry);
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

describe('web adapter wipe is best effort', () => {
  it('CMD-029: when the database never opened, sign-out deletes the files and opens nothing', async () => {
    const recorded = fakeDatabase();
    const opened = vi.fn(() => recorded.db);
    const deleted: string[] = [];
    const adapter = adapterWith(recorded, { deleted, openDatabase: opened });
    await adapter.signOut();
    expect(opened).not.toHaveBeenCalled();
    expect(deleted).toEqual(['gearlivo-test.db']);
    expect(recorded.calls).not.toContain('disconnectAndClear');
  });

  it('CMD-029: when open failed, sign-out still deletes the files and does not clear a database it could not open', async () => {
    const recorded = fakeDatabase({ throwOn: 'init' });
    const deleted: string[] = [];
    const adapter = adapterWith(recorded, { deleted });
    await expect(adapter.enqueueCommand(entry)).rejects.toThrow(/init failed/);
    await adapter.signOut();
    expect(deleted).toEqual(['gearlivo-test.db']);
    expect(recorded.calls).not.toContain('disconnectAndClear');
  });

  it('CMD-029: close() throws, the files are still deleted and the error is reported afterwards', async () => {
    const recorded = fakeDatabase({ throwOn: 'close' });
    const deleted: string[] = [];
    const adapter = adapterWith(recorded, { deleted });
    await adapter.enqueueCommand(entry);
    await expect(adapter.signOut()).rejects.toThrow(/close failed/);
    expect(deleted).toEqual(['gearlivo-test.db']);
  });

  it('CMD-029: disconnectAndClear() throws, close and the file delete still run', async () => {
    const recorded = fakeDatabase({ throwOn: 'disconnectAndClear' });
    const deleted: string[] = [];
    const adapter = adapterWith(recorded, { deleted });
    await adapter.enqueueCommand(entry);
    await expect(adapter.signOut()).rejects.toThrow(/clear failed/);
    expect(recorded.calls).toContain('close');
    expect(deleted).toEqual(['gearlivo-test.db']);
  });

  it('CMD-029: disconnect() throws, the rest of the wipe still runs', async () => {
    const recorded = fakeDatabase({ throwOn: 'disconnect' });
    const deleted: string[] = [];
    const adapter = adapterWith(recorded, { deleted });
    await adapter.enqueueCommand(entry);
    await expect(adapter.disconnect({ wipe: true })).rejects.toThrow(/disconnect failed/);
    expect(recorded.calls).toEqual(expect.arrayContaining(['disconnectAndClear', 'close', 'deleteLocalFiles']));
  });

  it('CMD-056: the server call never delays the wipe, and it is aborted by the timeout', async () => {
    const recorded = fakeDatabase();
    const deleted: string[] = [];
    let aborted = false;
    const fetchFn = ((_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          aborted = true;
          reject(new DOMException('timed out', 'TimeoutError'));
        });
      })) as typeof fetch;
    const adapter = adapterWith(recorded, { fetchFn, deleted, signOutTimeoutMs: 80 });
    await adapter.enqueueCommand(entry);
    const finished = adapter.signOut();
    await vi.waitFor(() => {
      expect(deleted).toEqual(['gearlivo-test.db']);
    });
    expect(aborted).toBe(false);
    await finished;
    expect(aborted).toBe(true);
  });

  it('CMD-029: PRAGMA secure_delete=ON is asserted again before a queue row is removed and before the wipe', async () => {
    const recorded = fakeDatabase();
    const adapter = adapterWith(recorded);
    await adapter.enqueueCommand(entry);
    recorded.calls.length = 0;
    await adapter.queue.remove(entry.commandId);
    const pragma = recorded.calls.findIndex((c) => /PRAGMA secure_delete\s*=\s*ON/i.test(c));
    const del = recorded.calls.findIndex((c) => /DELETE FROM command_queue/i.test(c));
    expect(pragma).toBeGreaterThan(-1);
    expect(del).toBeGreaterThan(pragma);
    recorded.calls.length = 0;
    await adapter.signOut();
    const wipePragma = recorded.calls.findIndex((c) => /PRAGMA secure_delete\s*=\s*ON/i.test(c));
    expect(wipePragma).toBeGreaterThan(-1);
    expect(wipePragma).toBeLessThan(recorded.calls.indexOf('disconnectAndClear'));
  });

  it('CMD-029: after the wipe no queue rows or watched rows stay in JavaScript memory', async () => {
    const queueRaw = {
      seq: 1,
      command_id: entry.commandId,
      org_id: 'org-A',
      actor_id: 'u1',
      device_id: 'd1',
      type: 'model.create',
      schema_version: 1,
      payload: '{"a":1}',
      payload_hash: 'h',
      client_created_at: '2026-12-12T10:00:00.000Z',
      created_offset_ms: null,
      status: 'queued',
      committed: 0,
      result: null,
      problem: null,
      attempts: 0,
    };
    const recorded = fakeDatabase({ watchRows: [queueRaw] });
    const adapter = adapterWith(recorded);
    const watched = adapter.watch('SELECT * FROM model');
    const unsubscribeWatched = watched.subscribe(() => undefined);
    const unsubscribeQueue = adapter.queue.rows.subscribe(() => undefined);
    await vi.waitFor(() => {
      expect(adapter.queue.rows.getSnapshot()?.length).toBe(1);
      expect(watched.getSnapshot()?.length).toBe(1);
    });
    await adapter.signOut();
    expect(adapter.queue.rows.getSnapshot()).toBeUndefined();
    expect(watched.getSnapshot()).toBeUndefined();
    expect(adapter.status().getSnapshot().connected).toBe(false);
    unsubscribeWatched();
    unsubscribeQueue();
  });
});

describe('web adapter multi-tab wipe', () => {
  it('CMD-029: sign-out broadcasts gearlivo:wiped before it deletes the files', async () => {
    const recorded = fakeDatabase();
    const channel = fakeChannel();
    const adapter = adapterWith(recorded, { channel });
    recorded.calls.length = 0;
    const original = channel.postMessage.bind(channel);
    channel.postMessage = (message) => {
      recorded.calls.push('broadcast');
      original(message);
    };
    await adapter.enqueueCommand(entry);
    await adapter.signOut();
    expect(channel.posted).toEqual(['gearlivo:wiped']);
    expect(recorded.calls.indexOf('broadcast')).toBeLessThan(recorded.calls.indexOf('deleteLocalFiles'));
  });

  it('CMD-029: a tab that hears gearlivo:wiped closes its database, resets its stores and signs out', async () => {
    const recorded = fakeDatabase();
    const channel = fakeChannel();
    const wiped = vi.fn();
    const adapter = adapterWith(recorded, { channel, onRemoteWipe: wiped });
    await adapter.enqueueCommand(entry);
    channel.onmessage?.(new MessageEvent('message', { data: 'gearlivo:wiped' }));
    await vi.waitFor(() => {
      expect(wiped).toHaveBeenCalledTimes(1);
    });
    expect(recorded.calls).toEqual(expect.arrayContaining(['disconnect', 'close']));
    expect(recorded.calls).not.toContain('deleteLocalFiles');
    expect(adapter.queue.rows.getSnapshot()).toBeUndefined();
  });

  it('CMD-029: other messages on the channel are ignored', async () => {
    const recorded = fakeDatabase();
    const channel = fakeChannel();
    const wiped = vi.fn();
    const adapter = adapterWith(recorded, { channel, onRemoteWipe: wiped });
    await adapter.enqueueCommand(entry);
    channel.onmessage?.(new MessageEvent('message', { data: 'something-else' }));
    await Promise.resolve();
    expect(wiped).not.toHaveBeenCalled();
    expect(recorded.calls).not.toContain('close');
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

  it('CMD-055: 401 and 403 mean re-auth (null, callback once per answer), 5xx and network failures throw so PowerSync retries', async () => {
    for (const status of [401, 403]) {
      const onAuthRequired = vi.fn();
      const denied = createWebConnector({ apiBaseUrl: 'https://a', powerSyncUrl: 'https://s', fetchFn: () => Promise.resolve(new Response(null, { status })), onAuthRequired });
      expect(await denied.fetchCredentials()).toBeNull();
      expect(onAuthRequired).toHaveBeenCalledTimes(1);
    }
    const onAuthRequired = vi.fn();
    const broken = createWebConnector({ apiBaseUrl: 'https://a', powerSyncUrl: 'https://s', fetchFn: () => Promise.resolve(new Response(null, { status: 503 })), onAuthRequired });
    await expect(broken.fetchCredentials()).rejects.toThrow(/503/);
    const down = createWebConnector({ apiBaseUrl: 'https://a', powerSyncUrl: 'https://s', fetchFn: () => Promise.reject(new TypeError('offline')), onAuthRequired });
    await expect(down.fetchCredentials()).rejects.toThrow();
    expect(onAuthRequired).not.toHaveBeenCalled();
  });

  it('CMD-055: after a 401 the adapter flags authRequired, disconnects, and /auth/token is not called again within the retry window', async () => {
    let tokenCalls = 0;
    const fetchFn = (() => {
      tokenCalls += 1;
      return Promise.resolve(new Response(null, { status: 401 }));
    }) as typeof fetch;
    let stopped = false;
    let loop: ReturnType<typeof setTimeout> | undefined;
    const recorded = fakeDatabase({
      onConnect: (connector) => {
        const retry = (): void => {
          void connector.fetchCredentials().then((credentials) => {
            if (credentials === null && !stopped) loop = setTimeout(retry, 5);
          });
        };
        retry();
      },
      onDisconnect: () => {
        stopped = true;
        if (loop) clearTimeout(loop);
      },
    });
    const adapter = adapterWith(recorded, { fetchFn });
    expect(adapter.status().getSnapshot().authRequired).toBe(false);
    await adapter.connect({ userId: 'u', orgId: undefined, role: undefined, getToken: () => Promise.resolve(undefined) });
    await vi.waitFor(() => {
      expect(adapter.status().getSnapshot().authRequired).toBe(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(tokenCalls).toBe(1);
    expect(recorded.calls).toContain('disconnect');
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
