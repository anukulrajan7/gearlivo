import type { Problem } from '@gearlivo/contracts';
import type { Clock, IdGenerator, Role } from '@gearlivo/domain';
import { createAppFlags } from '../../src/core/app-flags.ts';
import { createClockOffset } from '../../src/core/clock-offset.ts';
import { createCommandClient } from '../../src/core/commands/client.ts';
import { createStatusBook } from '../../src/core/commands/status.ts';
import { createUploader } from '../../src/core/commands/uploader.ts';
import { createFakeAdapter } from '../../src/core/fake-adapter.ts';
import type { HttpRequest, HttpResult, HttpTransport } from '../../src/core/http.ts';
import type { RowProbe } from '../../src/core/probes.ts';
import type { SessionPort, SessionSnapshot } from '../../src/core/auth/session.ts';
import { createStore } from '../../src/core/store.ts';

export const userA = '00000000-0000-4000-8000-00000000000a';
export const userB = '00000000-0000-4000-8000-00000000000b';
export const orgId = '00000000-0000-4000-8000-0000000000f1';

export interface FixedClock extends Clock {
  advance(ms: number): void;
}

export function fixedClock(startIso = '2026-12-12T10:00:00.000Z'): FixedClock {
  let time = Date.parse(startIso);
  return {
    now: () => new Date(time),
    advance(ms: number) {
      time += ms;
    },
  };
}

export function sequentialIds(): IdGenerator {
  let n = 0;
  return {
    next() {
      n += 1;
      return `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;
    },
  };
}

export type Scripted = HttpResult | ((request: HttpRequest) => HttpResult);

export interface ScriptedHttp extends HttpTransport {
  readonly requests: HttpRequest[];
}

export function scriptedHttp(script: readonly Scripted[], fallback?: Scripted): ScriptedHttp {
  const requests: HttpRequest[] = [];
  let index = 0;
  return {
    requests,
    send(request) {
      requests.push(request);
      const step = script[index] ?? fallback;
      index += 1;
      if (step === undefined) throw new Error(`No scripted response for request ${String(index)}`);
      return Promise.resolve(typeof step === 'function' ? step(request) : step);
    },
  };
}

export function respond(status: number, body: unknown = {}, headers: { retryAfter?: string; date?: string } = {}): HttpResult {
  return { kind: 'response', status, headers, body };
}

export const networkError: HttpResult = { kind: 'network-error' };

export function problem(code: string, status: number): Problem {
  return { type: `https://gearlivo.com/problems/${code.toLowerCase()}`, title: code, status, detail: code, instance: '/v1/commands/batch', code, request_id: 'req-1' };
}

interface BatchItem {
  command_id: string;
}

function batchItems(request: HttpRequest): readonly BatchItem[] {
  const body = request.body as { commands: BatchItem[] };
  return body.commands;
}

export function batchSynced(result: Record<string, unknown> = {}): (request: HttpRequest) => HttpResult {
  return (request) => respond(200, { results: batchItems(request).map((c, index) => ({ index, command_id: c.command_id, status: 'synced', result })) });
}

export function batchRejected(code: string, status: number): (request: HttpRequest) => HttpResult {
  return (request) => respond(200, { results: batchItems(request).map((c, index) => ({ index, command_id: c.command_id, status: 'rejected', problem: problem(code, status) })) });
}

export function sentIds(requests: readonly HttpRequest[], index: number): string[] {
  const request = requests[index];
  return request ? batchItems(request).map((c) => c.command_id) : [];
}

export interface StubSession extends SessionPort {
  refreshCalls: number;
  reauthCalls: number;
  setUser(userId: string | undefined): void;
}

export function stubSession(options: { userId?: string; refreshWorks?: boolean; role?: Role } = {}): StubSession {
  const snapshot = (userId: string | undefined, state: SessionSnapshot['state']): SessionSnapshot =>
    userId === undefined ? { state: 'signed-out' } : { state, userId, orgId, role: options.role ?? 'owner' };
  const store = createStore<SessionSnapshot>(snapshot(options.userId ?? userA, 'signed-in'));
  const session: StubSession = {
    store,
    refreshCalls: 0,
    reauthCalls: 0,
    getAccessToken: () => Promise.resolve(store.getSnapshot().state === 'signed-in' ? 'jwt-1' : undefined),
    refresh() {
      session.refreshCalls += 1;
      return Promise.resolve(options.refreshWorks ?? true);
    },
    markReauthRequired() {
      session.reauthCalls += 1;
      store.set({ ...store.getSnapshot(), state: 'reauth-required' });
    },
    setUser(userId) {
      store.set(snapshot(userId, 'signed-in'));
    },
  };
  return session;
}

export const testRegistry = { 'test.effect.offline': 'offline-capable', 'model.create': 'online-only', 'org.create': 'online-only', 'member.acceptInvite': 'online-only' } as const;

export interface HarnessOptions {
  script?: readonly Scripted[];
  fallback?: Scripted;
  session?: StubSession;
  probe?: RowProbe | undefined;
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
  onError?: (error: unknown) => void;
}

export function createHarness(options: HarnessOptions = {}) {
  const clock = fixedClock();
  const ids = sequentialIds();
  const adapter = createFakeAdapter();
  const http = scriptedHttp(options.script ?? [], options.fallback);
  const session = options.session ?? stubSession();
  const flags = createAppFlags();
  const statusBook = createStatusBook();
  const clockOffset = createClockOffset(clock);
  const sleeps: number[] = [];
  const probeFor = (): RowProbe | undefined => options.probe;
  const uploader = createUploader({
    adapter,
    http,
    session,
    flags,
    statusBook,
    clock,
    random: () => 0.5,
    sleep: (ms, signal) => {
      sleeps.push(ms);
      return options.sleep ? options.sleep(ms, signal) : Promise.resolve();
    },
    probeFor,
    ...(options.onError ? { onError: options.onError } : {}),
  });
  const client = createCommandClient({
    adapter,
    http,
    session,
    flags,
    statusBook,
    clock,
    ids,
    clockOffset,
    deviceId: 'device-1',
    registry: testRegistry,
    uploader,
    probeFor,
  });
  return { clock, ids, adapter, http, session, flags, statusBook, clockOffset, sleeps, uploader, client };
}
