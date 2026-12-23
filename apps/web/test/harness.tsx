import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import type { RenderResult } from '@testing-library/react';
import axe from 'axe-core';
import { expect } from 'vitest';
import { createI18n } from '@gearlivo/i18n';
import type { I18n, MissingKeyReport } from '@gearlivo/i18n';
import {
  createAccountApi,
  createReadApi,
  createAppFlags,
  createClockOffset,
  createCommandClient,
  createFakeAdapter,
  createMemoryCredentialPort,
  createSession,
  createStatusBook,
  createUploader,
} from '@gearlivo/sdk';
import type { FakeAdapter, HttpRequest, HttpResult, HttpTransport, Role } from '@gearlivo/sdk';
import type { Sdk } from '@gearlivo/sdk/react';
import { createIdentity } from '../src/app/app-context.ts';
import type { AppContext } from '../src/app/app-context.ts';
import { AppProviders } from '../src/app/providers.tsx';
import { createAppRouter } from '../src/app/router.ts';
import type { AppRouter } from '../src/app/router.ts';

export const userId = '11111111-1111-4111-8111-111111111111';
export const orgId = '22222222-2222-4222-8222-222222222222';
export const memberId = '33333333-3333-4333-8333-333333333333';
export const inviteId = '44444444-4444-4444-8444-444444444444';
export const otherOrgInviteId = '55555555-5555-4555-8555-555555555555';

const fixedNow = Date.parse('2026-12-17T10:00:00.000Z');

export interface ServerState {
  session: boolean;
  email: string;
  displayName: string;
  orgId: string | undefined;
  orgName: string;
  role: Role | undefined;
  validCode: string;
  validLink: string;
  codeRequestStatus: number;
  pendingInvites: { inviteId: string; orgName: string; role: Role; inviterName: string | null; expiresAt: string }[];
  invitePreviews: Record<string, { valid: true; orgName: string; role: Role; inviterName: string | null } | { valid: false }>;
  commandRejection: string | undefined;
  // The detail text of a rejection, for codes whose copy reads it (SERIAL_DUPLICATE names the unit that has the serial).
  commandRejectionDetail: string | undefined;
  // What the server returns for a command type that succeeds (for example the new asset_id). Types not listed return {}.
  commandResults: Record<string, Record<string, unknown>>;
  minWebVersion: string;
  // --- counter (S2-T18) --- a rejection for one command type, with the extensions the screen reads (for example `blockers`).
  commandProblems: Record<string, { code: string; status: number; detail?: string; extensions?: Record<string, unknown> }>;
  // A status that answers the whole request for a command type, as a proxy would.
  commandRefusals: Record<string, number>;
  // CMD-010: how many sends of a command type get no answer at all (a dropped connection) before the server answers.
  commandNetworkFailures: Record<string, number>;
  // Command types whose sends never settle, like a request that hangs.
  commandHangs: Set<string>;
  // When set, every command is answered only after this settles, like a slow server.
  commandHold: Promise<void> | undefined;
  // --- actions (S2-T17) ---
  // GET paths that get no answer at all, while sync may still say connected.
  unreachablePaths: Set<string>;
  // Bodies for GET paths (server reads such as /v1/deposits/pending-adjustments); a path not listed answers 404.
  getBodies: Record<string, unknown>;
}

export interface World {
  readonly sdk: Sdk;
  readonly adapter: FakeAdapter;
  readonly i18n: I18n;
  readonly context: AppContext;
  readonly server: ServerState;
  readonly requests: HttpRequest[];
  readonly missingKeys: MissingKeyReport[];
  readonly signOutCalls: { count: number };
  // The SDK clock, in epoch milliseconds. A test moves it to separate a scan from a later one.
  readonly clock: { ms: number };
  router: AppRouter | undefined;
  open(path: string): RenderResult;
}

export interface WorldOptions {
  signedIn?: boolean;
  role?: Role;
  withOrg?: boolean;
  connected?: boolean;
  minWebVersion?: string;
  appVersion?: string;
  onMissingKey?: (report: MissingKeyReport) => void;
}

export function jwtFor(claims: Record<string, unknown>): string {
  const encode = (value: unknown): string => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'none' })}.${encode(claims)}.signature`;
}

function ok(body: unknown, status = 200): HttpResult {
  return { kind: 'response', status, headers: {}, body };
}

function problemBody(code: string, status: number, detail: string = code): unknown {
  return { type: `https://gearlivo.com/problems/${code.toLowerCase()}`, title: code, status, detail, instance: '/account/commands', code, request_id: 'req-test' };
}

function handle(server: ServerState, request: HttpRequest): HttpResult {
  const { path } = request;
  if (path === '/auth/token') {
    if (!server.session) return ok({}, 401);
    const claims: Record<string, unknown> = { sub: userId };
    if (server.orgId !== undefined) claims['org_id'] = server.orgId;
    if (server.role !== undefined) claims['role'] = server.role;
    return ok({ token: jwtFor(claims), expiresIn: 300 });
  }
  if (path === '/auth/code/request') return ok({}, server.codeRequestStatus);
  if (path === '/auth/code/verify') {
    const body = request.body as { code?: string } | undefined;
    if (body?.code !== server.validCode) return ok(problemBody('OTP_INVALID', 422), 422);
    server.session = true;
    return ok({ sessionToken: 'session-token' });
  }
  if (path === '/auth/magic-link/verify') {
    const body = request.body as { token?: string } | undefined;
    if (body?.token !== server.validLink) return ok(problemBody('OTP_INVALID', 422), 422);
    server.session = true;
    return ok({ sessionToken: 'session-token' });
  }
  if (path === '/auth/sign-out') {
    server.session = false;
    return ok({});
  }
  if (path === '/account/me') {
    if (!server.session) return ok({}, 401);
    return ok({
      user: { id: userId, email: server.email, name: server.displayName, emailVerified: true },
      memberships:
        server.orgId === undefined || server.role === undefined
          ? []
          : [{ orgId: server.orgId, orgName: server.orgName, role: server.role, memberId, displayName: server.displayName, preferredLocale: 'en-IN' }],
      pendingInvites: server.pendingInvites,
    });
  }
  if (path.startsWith('/account/invites/')) {
    const token = decodeURIComponent(path.slice('/account/invites/'.length));
    return ok(server.invitePreviews[token] ?? { valid: false });
  }
  if (path === '/client-config') return ok({ min_app_version: { android: '1.0.0', ios: '1.0.0', web: server.minWebVersion } });
  if (path === '/account/commands' || path === '/v1/commands/batch') {
    const body = request.body as { commands: { command_id: string; type: string; payload: { token?: string } }[] };
    const command = body.commands[0];
    if (command === undefined) return ok({}, 400);
    const refusal = server.commandRefusals[command.type];
    if (refusal !== undefined) return ok({}, refusal);
    const specific = server.commandProblems[command.type];
    if (specific !== undefined) {
      const problem = { ...(problemBody(specific.code, specific.status, specific.detail) as Record<string, unknown>), ...(specific.extensions === undefined ? {} : { extensions: specific.extensions }) };
      return ok({ results: [{ index: 0, command_id: command.command_id, status: 'rejected', problem }] });
    }
    if (server.commandRejection !== undefined) {
      const status = server.commandRejection === 'INVITE_EMAIL_MISMATCH' ? 403 : 409;
      return ok({ results: [{ index: 0, command_id: command.command_id, status: 'rejected', problem: problemBody(server.commandRejection, status, server.commandRejectionDetail) }] });
    }
    if (command.type === 'org.create' || command.type === 'member.acceptInvite') {
      server.orgId = orgId;
      server.role = command.type === 'org.create' ? 'owner' : 'warehouse';
    }
    return ok({ results: [{ index: 0, command_id: command.command_id, status: 'synced', result: server.commandResults[command.type] ?? {} }] });
  }
  const body = request.method === 'GET' ? server.getBodies[path] : undefined;
  if (body !== undefined) return ok(body);
  return ok({}, 404);
}

const created: World[] = [];

// SHL-044: a key a screen asks for that no catalogue has is a test failure.
export function expectNoMissingKeys(): void {
  const missing = created.flatMap((world) => world.missingKeys.map((report) => report.key));
  created.length = 0;
  expect(missing).toEqual([]);
}

export async function createWorld(options: WorldOptions = {}): Promise<World> {
  const { signedIn = true, role = 'owner', withOrg = true, connected = true } = options;
  const server: ServerState = {
    session: signedIn,
    email: 'ravi@acme.in',
    displayName: 'Ravi Kumar',
    orgId: withOrg ? orgId : undefined,
    orgName: 'Acme Rentals',
    role: withOrg ? role : undefined,
    validCode: '123456',
    validLink: 'good-link-token',
    codeRequestStatus: 200,
    pendingInvites: [],
    invitePreviews: {},
    commandRejection: undefined,
    commandRejectionDetail: undefined,
    commandResults: {},
    minWebVersion: options.minWebVersion ?? '0.0.0',
    commandProblems: {},
    commandRefusals: {},
    commandNetworkFailures: {},
    commandHangs: new Set(),
    commandHold: undefined,
    unreachablePaths: new Set(),
    getBodies: {},
  };
  const requests: HttpRequest[] = [];
  const http: HttpTransport = {
    send(request) {
      requests.push(request);
      if (request.path === '/v1/commands/batch') {
        const type = (request.body as { commands: { type: string }[] }).commands[0]?.type ?? '';
        if (server.commandHangs.has(type)) return new Promise(() => undefined);
        // Read when the answer is due, so a held request can also end without one.
        const answer = () => {
          const left = server.commandNetworkFailures[type] ?? 0;
          if (left === 0) return handle(server, request);
          server.commandNetworkFailures[type] = left - 1;
          return { kind: 'network-error' } as const;
        };
        if (server.commandHold !== undefined) return server.commandHold.then(answer);
        return Promise.resolve(answer());
      }
      if (server.unreachablePaths.has(request.path)) return Promise.resolve({ kind: 'network-error' } as const);
      return Promise.resolve(handle(server, request));
    },
  };
  const clockState = { ms: fixedNow };
  const clock = { now: () => new Date(fixedNow) };
  let counter = 0;
  const ids = {
    next() {
      counter += 1;
      return `00000000-0000-7000-8000-${String(counter).padStart(12, '0')}`;
    },
  };
  const adapter = createFakeAdapter();
  adapter.setStatus({ connected });
  const credentials = createMemoryCredentialPort();
  const session = createSession({ http, credentials, clock, deviceId: 'device-test', platform: 'web' });
  const flags = createAppFlags();
  const statusBook = createStatusBook(() => fixedNow);
  const clockOffset = createClockOffset(clock);
  const uploader = createUploader({ adapter, http, session, flags, statusBook, clock, random: () => 0.5, sleep: () => Promise.resolve() });
  const commands = createCommandClient({ adapter, http, session, flags, statusBook, clock, ids, clockOffset, deviceId: 'device-test', uploader });
  const account = createAccountApi({ http, session });
  const reads = createReadApi({ http, session });
  const signOutCalls = { count: 0 };
  const sdk: Sdk = {
    adapter,
    session,
    commands,
    statusBook,
    uploader,
    flags,
    clockOffset,
    account,
    reads,
    now: () => clockState.ms,
    async signOut() {
      signOutCalls.count += 1;
      await session.signOut();
    },
    async checkClientConfig() {
      const result = await account.clientConfig();
      const parts = (version: string): number[] => version.split('.').map((part) => Number.parseInt(part, 10));
      if (result.kind !== 'ok') return;
      const required = parts(result.config.min_app_version.web);
      const current = parts(options.appVersion ?? '0.0.0');
      if (required.some((part, index) => part > (current[index] ?? 0))) flags.set({ ...flags.getSnapshot(), updateRequired: true });
    },
  };
  const missingKeys: MissingKeyReport[] = [];
  const i18n = await createI18n({
    locale: 'en-IN',
    hindiEnabled: false,
    onMissingKey: (report) => {
      missingKeys.push(report);
      options.onMissingKey?.(report);
    },
  });
  await session.restore();
  const context: AppContext = { sdk, i18n, identity: createIdentity(sdk) };
  const world: World = {
    sdk,
    adapter,
    i18n,
    context,
    server,
    requests,
    missingKeys,
    signOutCalls,
    clock: clockState,
    router: undefined,
    open(path) {
      const router = createAppRouter(context, createMemoryHistory({ initialEntries: [path] }));
      world.router = router;
      return render(
        <AppProviders sdk={sdk} i18n={i18n}>
          <RouterProvider router={router} />
        </AppProviders>,
      );
    },
  };
  created.push(world);
  return world;
}

export async function axeViolations(container: Element): Promise<string[]> {
  const result = await axe.run({ include: [container] }, { rules: { 'color-contrast': { enabled: false } } });
  return result.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.html).join(' | ')}`);
}

export function stubOnline(online: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', { value: online, configurable: true });
  window.dispatchEvent(new Event(online ? 'online' : 'offline'));
}

export function queueEntry(commandId: string, actorId: string): Parameters<FakeAdapter['enqueueCommand']>[0] {
  return {
    commandId,
    orgId,
    actorId,
    deviceId: 'device-test',
    type: 'model.create',
    schemaVersion: 1,
    payload: {},
    payloadHash: 'a'.repeat(64),
    clientCreatedAt: '2026-12-17T09:00:00.000Z',
    createdOffsetMs: null,
  };
}
