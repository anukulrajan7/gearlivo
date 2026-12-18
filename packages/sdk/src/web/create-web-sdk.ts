import type { Clock, IdGenerator } from '@gearlivo/domain';
import { createAccountApi } from '../core/account/account-api.ts';
import { createAppFlags } from '../core/app-flags.ts';
import { getOrCreateDeviceId } from '../core/auth/device-id.ts';
import type { DeviceIdStore } from '../core/auth/device-id.ts';
import { createSession } from '../core/auth/session.ts';
import type { Session } from '../core/auth/session.ts';
import { updateRequiredFor } from '../core/client-config.ts';
import { createClockOffset } from '../core/clock-offset.ts';
import { createCommandClient } from '../core/commands/client.ts';
import { createStatusBook } from '../core/commands/status.ts';
import { abortableSleep, createUploader } from '../core/commands/uploader.ts';
import { createFetchTransport } from '../core/http.ts';
import { createReadApi } from '../core/read/read-api.ts';
import { createUuidV7Generator } from '../core/uuid7.ts';
import type { Sdk } from '../react/provider.ts';
import { createWebAdapter } from './adapter.ts';
import type { WebAdapter, WebAdapterOptions } from './adapter.ts';
import { createWebCredentialPort } from './credentials.ts';

export interface WebSdkOptions {
  readonly apiBaseUrl: string;
  readonly powerSyncUrl: string;
  readonly appVersion: string;
  readonly onRemoteWipe?: () => void;
  readonly adapter?: WebAdapter;
  readonly adapterOptions?: Partial<WebAdapterOptions>;
}

export interface WebSdk extends Sdk {
  readonly adapter: WebAdapter;
  // Restores the cookie session, hydrates command statuses and keeps the replica connected for the signed-in organization.
  start(): Promise<void>;
  dispose(): void;
}

const deviceIdKey = 'gearlivo.deviceId';

function localDeviceStore(): DeviceIdStore {
  return {
    read: () => Promise.resolve(globalThis.localStorage.getItem(deviceIdKey) ?? undefined),
    write(deviceId) {
      globalThis.localStorage.setItem(deviceIdKey, deviceId);
      return Promise.resolve();
    },
  };
}

// ADR-0007: the one place the web app's SDK is assembled. Screens get it through <SdkProvider> and never see fetch, PowerSync or SQL.
export async function createWebSdk(options: WebSdkOptions): Promise<WebSdk> {
  const clock: Clock = { now: () => new Date() };
  const ids: IdGenerator = createUuidV7Generator(clock, { bytes: (length) => globalThis.crypto.getRandomValues(new Uint8Array(length)) });
  const deviceId = await getOrCreateDeviceId(localDeviceStore(), ids);
  const adapter =
    options.adapter ??
    createWebAdapter({
      apiBaseUrl: options.apiBaseUrl,
      powerSyncUrl: options.powerSyncUrl,
      ...(options.onRemoteWipe ? { onRemoteWipe: options.onRemoteWipe } : {}),
      ...options.adapterOptions,
    });
  const http = createFetchTransport({
    baseUrl: options.apiBaseUrl,
    appVersion: options.appVersion,
    includeCredentials: true,
    fetchFn: (input, init) => globalThis.fetch(input, init),
  });
  const base = createSession({ http, credentials: createWebCredentialPort(), clock, deviceId, platform: 'web' });
  const flags = createAppFlags();
  const statusBook = createStatusBook(() => clock.now().getTime());
  const clockOffset = createClockOffset(clock);
  const uploader = createUploader({ adapter, http, session: base, flags, statusBook, clock, random: () => Math.random(), sleep: abortableSleep });
  const commands = createCommandClient({ adapter, http, session: base, flags, statusBook, clock, ids, clockOffset, deviceId, uploader });
  const account = createAccountApi({ http, session: base });
  const reads = createReadApi({ http, session: base });

  // CMD-029: the web adapter ends the server session and deletes the OPFS files in one call; the store then reads signed-out.
  const session: Session = {
    ...base,
    async signOut() {
      try {
        await adapter.signOut();
      } finally {
        base.store.set({ state: 'signed-out' });
      }
    },
  };

  let connectedKey: string | undefined;
  function syncConnection(): void {
    const snapshot = base.store.getSnapshot();
    if (snapshot.state === 'signed-out' || snapshot.userId === undefined || snapshot.orgId === undefined) {
      connectedKey = undefined;
      return;
    }
    const key = `${snapshot.userId}:${snapshot.orgId}`;
    if (key === connectedKey) return;
    const previous = connectedKey;
    connectedKey = key;
    const userId = snapshot.userId;
    void (async () => {
      if (previous !== undefined) await adapter.disconnect();
      await adapter.connect({ userId, orgId: snapshot.orgId, role: snapshot.role, getToken: () => base.getAccessToken() });
    })();
  }

  let stopSession: (() => void) | undefined;
  let stopStatus: (() => void) | undefined;

  return {
    adapter,
    session,
    commands,
    statusBook,
    uploader,
    flags,
    clockOffset,
    account,
    reads,
    now: () => clock.now().getTime(),
    signOut: () => session.signOut(),
    async checkClientConfig() {
      const result = await account.clientConfig();
      if (result.kind === 'ok' && updateRequiredFor(result.config, 'web', options.appVersion)) flags.set({ ...flags.getSnapshot(), updateRequired: true });
    },
    async start() {
      await base.restore();
      await commands.resume();
      stopSession = base.store.subscribe(syncConnection);
      syncConnection();
      stopStatus = adapter.status().subscribe(() => {
        if (adapter.status().getSnapshot().connected) uploader.kick();
      });
    },
    dispose() {
      stopSession?.();
      stopStatus?.();
      uploader.stop();
    },
  };
}
