import { randomBytes, randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import type { Valkey } from 'iovalkey';
import type { BatchResponse, CommandResult } from '@gearlivo/contracts';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { payloadHash } from '@gearlivo/domain';
import { buildServerApp } from '../../src/compose.ts';
import type { ServerApp, ServerDeps } from '../../src/compose.ts';
import { createAuthConfig, createCaptureEmail } from '../../src/modules/identity/auth/index.ts';
import type { CaptureEmail } from '../../src/modules/identity/auth/index.ts';
import { createPostgresMemberships } from '../../src/modules/identity/auth/adapters/postgres-memberships.ts';
import { createUnlimitedLimits, newInviteToken } from '../../src/modules/workspace/index.ts';
import type { LimitsPort } from '../../src/modules/workspace/index.ts';
import { sessionTokenFrom, webOrigin } from './session-cookie.ts';
import { connectTestValkey } from './valkey.ts';

export interface TestUser {
  email: string;
  userId: string;
  sessionToken: string;
}

export interface Member {
  user: TestUser;
  jwt: string;
}

export interface WorkspaceHarness {
  db: TestDatabase;
  valkey: Valkey;
  server: ServerApp;
  email: CaptureEmail;
  signIn(email: string, deviceId?: string): Promise<TestUser>;
  mint(user: TestUser): Promise<string>;
  userCommand(jwt: string, userId: string, type: string, payload: unknown, commandId?: string): Promise<CommandResult>;
  staff(jwt: string, orgId: string, userId: string, type: string, payload: unknown, commandId?: string): Promise<CommandResult>;
  staffResponse(jwt: string, commands: unknown[]): Promise<Response>;
  createWorkspace(user: TestUser, name?: string): Promise<{ orgId: string; jwt: string }>;
  invite(owner: Member, orgId: string, email: string, role: string): Promise<{ result: CommandResult; token: string | undefined }>;
  join(owner: Member, orgId: string, email: string, role: string): Promise<Member>;
  close(): Promise<void>;
}

export interface WorkspaceHarnessOptions {
  limits?: LimitsPort;
  rateLimits?: ServerDeps['rateLimits'];
}

const json = { 'content-type': 'application/json' };

export function envelopeFor(userId: string, orgId: string | undefined, type: string, payload: unknown, commandId: string = randomUUID()) {
  return {
    command_id: commandId,
    ...(orgId ? { org_id: orgId } : {}),
    actor_id: userId,
    device_id: 'device-1',
    type,
    schema_version: 1,
    payload,
    payload_hash: payloadHash(payload),
    client_created_at: new Date().toISOString(),
  };
}

export function problemCode(result: CommandResult | undefined): string | undefined {
  return result?.status === 'rejected' ? result.problem.code : undefined;
}

export async function createWorkspaceHarness(options: WorkspaceHarnessOptions = {}): Promise<WorkspaceHarness> {
  const db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword'), appPoolSize: 12 });
  const appUrl = new URL(db.adminUrl);
  appUrl.username = 'app_user';
  appUrl.password = inject('appPassword');
  const valkey = connectTestValkey();
  await valkey.flushdb();
  const email = createCaptureEmail();
  const server = buildServerApp({
    pool: db.app,
    valkey,
    databaseUrl: appUrl.toString(),
    authConfig: createAuthConfig({ secret: randomBytes(32).toString('hex'), baseUrl: 'http://localhost:3000', linkBaseUrl: 'https://app.example.test/auth/link' }),
    email,
    rateLimits: options.rateLimits,
    corsOrigins: [webOrigin],
    memberships: createPostgresMemberships(db.app),
    workspace: { limits: options.limits ?? createUnlimitedLimits(), ids: { next: () => randomUUID() }, newInviteToken, inviteLinkBase: 'https://app.example.test/invite' },
  });

  const harness: WorkspaceHarness = {
    db,
    valkey,
    server,
    email,
    async signIn(address, deviceId = 'device-1') {
      const requested = await server.app.request('/auth/code/request', { method: 'POST', headers: json, body: JSON.stringify({ email: address }) });
      expect(requested.status).toBe(200);
      const verified = await server.app.request('/auth/code/verify', {
        method: 'POST',
        headers: { ...json, origin: webOrigin },
        body: JSON.stringify({ email: address, code: email.lastTo(address).code, platform: 'web', deviceId }),
      });
      expect(verified.status).toBe(200);
      const session = (await verified.clone().json()) as { user: { id: string } };
      return { email: address, userId: session.user.id, sessionToken: await sessionTokenFrom(verified) };
    },
    async mint(user) {
      const res = await server.app.request('/auth/token', { method: 'POST', headers: { authorization: `Bearer ${user.sessionToken}` } });
      expect(res.status).toBe(200);
      return ((await res.json()) as { token: string }).token;
    },
    async userCommand(jwt, userId, type, payload, commandId) {
      const res = await server.app.request('/account/commands', {
        method: 'POST',
        headers: { ...json, authorization: `Bearer ${jwt}` },
        body: JSON.stringify({ commands: [envelopeFor(userId, undefined, type, payload, commandId)] }),
      });
      expect(res.status).toBe(200);
      const [result] = ((await res.json()) as BatchResponse).results;
      if (!result) throw new Error('no result');
      return result;
    },
    staffResponse(jwt, commands) {
      return Promise.resolve(server.app.request('/v1/commands/batch', { method: 'POST', headers: { ...json, authorization: `Bearer ${jwt}` }, body: JSON.stringify({ commands }) }));
    },
    async staff(jwt, orgId, userId, type, payload, commandId) {
      const res = await harness.staffResponse(jwt, [envelopeFor(userId, orgId, type, payload, commandId)]);
      expect(res.status).toBe(200);
      const [result] = ((await res.json()) as BatchResponse).results;
      if (!result) throw new Error('no result');
      return result;
    },
    async createWorkspace(user, name = 'Acme Rentals') {
      const first = await harness.mint(user);
      const created = await harness.userCommand(first, user.userId, 'org.create', { name, businessContactEmail: user.email, termsAccepted: true });
      expect(created.status, JSON.stringify(created)).toBe('synced');
      const orgId = created.status === 'synced' ? String(created.result['orgId']) : '';
      return { orgId, jwt: await harness.mint(user) };
    },
    async invite(owner, orgId, address, role) {
      const result = await harness.staff(owner.jwt, orgId, owner.user.userId, 'member.invite', { email: address, role });
      const { rows } = await db.admin.query<{ url: string }>(
        `SELECT payload->>'inviteUrl' AS url FROM platform.outbox WHERE topic = 'member.invite.email' AND payload->>'to' = $1 ORDER BY created_at DESC LIMIT 1`,
        [address],
      );
      return { result, token: rows[0]?.url.split('/').pop() };
    },
    async join(owner, orgId, address, role) {
      const invited = await harness.invite(owner, orgId, address, role);
      expect(invited.result.status, JSON.stringify(invited.result)).toBe('synced');
      const user = await harness.signIn(address);
      const accepted = await harness.userCommand(await harness.mint(user), user.userId, 'member.acceptInvite', { token: invited.token, termsAccepted: true });
      expect(accepted.status, JSON.stringify(accepted)).toBe('synced');
      return { user, jwt: await harness.mint(user) };
    },
    async close() {
      await server.close();
      valkey.disconnect();
      await db.close();
    },
  };
  return harness;
}

export async function count(db: TestDatabase, table: string, where = 'true', values: unknown[] = []): Promise<number> {
  const { rows } = await db.admin.query<{ n: string }>(`SELECT count(*)::text AS n FROM ${table} WHERE ${where}`, values);
  return Number(rows[0]?.n);
}
