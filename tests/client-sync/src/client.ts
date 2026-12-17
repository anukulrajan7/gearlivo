import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { BatchResponse, CommandResult, PathKind } from '@gearlivo/contracts';
import {
  abortableSleep,
  buildEnvelope,
  createAppFlags,
  createClockOffset,
  createCommandClient,
  createFetchTransport,
  createMemoryCredentialPort,
  createSession,
  createStatusBook,
  createUploader,
  createUuidV7Generator,
  routeFor,
} from '@gearlivo/sdk';
import type { AppFlags, CommandClient, CredentialPort, HttpResult, HttpTransport, MutableStore, Session, StatusBook, Uploader } from '@gearlivo/sdk';
import { readSignInCode } from './mailbox.ts';
import { createNodeAdapter } from './node-adapter.ts';
import type { NodeAdapter } from './node-adapter.ts';
import type { StackInfo } from './stack.ts';

export interface ClientOptions {
  readonly stack: StackInfo;
  readonly email: string;
  // Where the SDK sends HTTP. Defaults to the API; a flaky proxy goes here.
  readonly apiUrl?: string;
  readonly secureDelete?: boolean;
  readonly registry?: Readonly<Record<string, PathKind>>;
}

export interface Client {
  readonly email: string;
  readonly session: Session;
  readonly credentials: CredentialPort;
  readonly adapter: NodeAdapter;
  readonly commands: CommandClient;
  readonly uploader: Uploader;
  readonly statusBook: StatusBook;
  readonly flags: MutableStore<AppFlags>;
  readonly http: HttpTransport;
  readonly responses: HttpResult[];
  readonly deviceId: string;
  userId(): string;
  orgId(): string | undefined;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  waitForFirstSync(): Promise<void>;
  waitFor(predicate: () => boolean | Promise<boolean>, timeoutMs?: number): Promise<void>;
  count(table: string): Promise<number>;
  // Setup helper: one command straight to the API, with the real envelope, not tied to the sync connection.
  send(type: string, payload: unknown, commandId?: string): Promise<CommandResult>;
  close(): Promise<void>;
}

export async function createClient(options: ClientOptions): Promise<Client> {
  const clock = { now: () => new Date() };
  const http = createFetchTransport({ baseUrl: options.apiUrl ?? options.stack.apiUrl, fetchFn: fetch });
  const credentials = createMemoryCredentialPort();
  const deviceId = randomUUID();
  const session = createSession({ http, credentials, clock, deviceId, platform: 'mobile' });
  const dir = mkdtempSync(path.join(tmpdir(), 'client-sync-'));
  const adapter = createNodeAdapter({ dir, dbFilename: `replica-${randomUUID()}.db`, powerSyncUrl: options.stack.powersyncUrl, ...(options.secureDelete === undefined ? {} : { secureDelete: options.secureDelete }) });
  const flags = createAppFlags();
  const statusBook = createStatusBook(() => Date.now());
  const clockOffset = createClockOffset(clock);
  const ids = createUuidV7Generator(clock, { bytes: (length) => randomBytes(length) });
  const responses: HttpResult[] = [];
  const uploader = createUploader({
    adapter,
    http,
    session,
    flags,
    statusBook,
    clock,
    random: () => 0.5,
    sleep: abortableSleep,
    onResponse: (result) => {
      responses.push(result);
    },
  });
  const commands = createCommandClient({
    adapter,
    http,
    session,
    flags,
    statusBook,
    clock,
    ids,
    clockOffset,
    deviceId,
    uploader,
    ...(options.registry ? { registry: options.registry } : {}),
  });

  const requested = await session.requestCode(options.email);
  if (!requested) throw new Error(`The API refused a sign-in code for ${options.email}`);
  const code = await readSignInCode(options.stack.mailpitUrl, options.email);
  if (!(await session.verifyCode(options.email, code))) throw new Error(`Sign-in failed for ${options.email}`);

  async function waitFor(predicate: () => boolean | Promise<boolean>, timeoutMs = 45_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await predicate()) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('timed out waiting for the client');
  }

  const client: Client = {
    email: options.email,
    session,
    credentials,
    adapter,
    commands,
    uploader,
    statusBook,
    flags,
    http,
    responses,
    deviceId,
    userId: () => session.store.getSnapshot().userId ?? '',
    orgId: () => session.store.getSnapshot().orgId,
    async connect() {
      await adapter.connect({
        userId: client.userId(),
        orgId: client.orgId(),
        role: session.store.getSnapshot().role,
        getToken: () => session.getAccessToken(),
      });
    },
    disconnect: () => adapter.disconnect(),
    async waitForFirstSync() {
      await waitFor(() => adapter.status().getSnapshot().hasSynced);
    },
    waitFor,
    async count(table) {
      const rows = await adapter.getAll(`SELECT count(*) AS n FROM ${table}`);
      return Number(rows[0]?.['n'] ?? 0);
    },
    async send(type, payload, commandId = randomUUID()) {
      const token = await session.getAccessToken();
      const envelope = buildEnvelope({ commandId, orgId: client.orgId(), actorId: client.userId(), deviceId, type, schemaVersion: 1, payload, createdAt: new Date() });
      const result = await http.send({ method: 'POST', path: routeFor(type), body: { commands: [envelope] }, bearer: token });
      if (result.kind !== 'response' || result.status !== 200) throw new Error(`${type} answered ${result.kind === 'response' ? String(result.status) : 'a network error'}`);
      const [first] = (result.body as BatchResponse).results;
      if (!first) throw new Error(`${type} returned no result`);
      return first;
    },
    async close() {
      uploader.stop();
      await adapter.close();
    },
  };
  return client;
}
