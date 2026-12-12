import { ROLES } from '@gearlivo/domain';
import type { Clock, Role } from '@gearlivo/domain';
import type { HttpTransport } from '../http.ts';
import { createStore } from '../store.ts';
import type { MutableStore, Store } from '../store.ts';
import type { CredentialPort } from './credential-port.ts';

export type AuthState = 'signed-out' | 'signed-in' | 'reauth-required';

export interface SessionSnapshot {
  readonly state: AuthState;
  readonly userId?: string;
  readonly orgId?: string;
  readonly role?: Role;
}

// What the uploader and the command client need from the session.
export interface SessionPort {
  readonly store: Store<SessionSnapshot>;
  getAccessToken(): Promise<string | undefined>;
  refresh(): Promise<boolean>;
  markReauthRequired(): void;
}

export interface Session extends SessionPort {
  readonly store: MutableStore<SessionSnapshot>;
  restore(): Promise<void>;
  requestCode(email: string): Promise<boolean>;
  verifyCode(email: string, code: string): Promise<boolean>;
  verifyLink(token: string): Promise<boolean>;
  signOut(): Promise<void>;
}

export interface SessionDeps {
  readonly http: HttpTransport;
  readonly credentials: CredentialPort;
  readonly clock: Clock;
  readonly deviceId: string;
  readonly platform: 'web' | 'mobile';
}

interface Claims {
  readonly sub: string | undefined;
  readonly orgId: string | undefined;
  readonly role: Role | undefined;
}

function isRole(value: unknown): value is Role {
  return ROLES.some((role) => role === value);
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

// The server verifies the JWT; the client only reads identity claims from it (sub, org_id, role).
export function decodeAccessClaims(jwt: string): Claims {
  const part = jwt.split('.')[1];
  if (!part) return { sub: undefined, orgId: undefined, role: undefined };
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const raw: unknown = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))));
    if (typeof raw !== 'object' || raw === null) return { sub: undefined, orgId: undefined, role: undefined };
    const claims = raw as Record<string, unknown>;
    return { sub: str(claims['sub']), orgId: str(claims['org_id']), role: isRole(claims['role']) ? claims['role'] : undefined };
  } catch {
    return { sub: undefined, orgId: undefined, role: undefined };
  }
}

const expirySkewMs = 30_000;

function snapshotOf(jwt: string): SessionSnapshot {
  const claims = decodeAccessClaims(jwt);
  if (!claims.sub) return { state: 'signed-out' };
  return {
    state: 'signed-in',
    userId: claims.sub,
    ...(claims.orgId ? { orgId: claims.orgId } : {}),
    ...(claims.role ? { role: claims.role } : {}),
  };
}

export function createSession(deps: SessionDeps): Session {
  const store = createStore<SessionSnapshot>({ state: 'signed-out' });
  let token: { value: string; expiresAtMs: number } | undefined;

  async function exchange(): Promise<'ok' | 'unauthenticated' | 'failed'> {
    const bearer = await deps.credentials.read();
    const result = await deps.http.send({ method: 'POST', path: '/auth/token', bearer });
    if (result.kind === 'network-error') return 'failed';
    if (result.status === 401) return 'unauthenticated';
    const body = result.body as { token?: unknown; expiresIn?: unknown } | undefined;
    if (result.status !== 200 || typeof body?.token !== 'string') return 'failed';
    const expiresIn = typeof body.expiresIn === 'number' ? body.expiresIn : 300;
    token = { value: body.token, expiresAtMs: deps.clock.now().getTime() + expiresIn * 1000 };
    store.set(snapshotOf(body.token));
    return 'ok';
  }

  async function verify(path: string, body: Record<string, unknown>): Promise<boolean> {
    const result = await deps.http.send({ method: 'POST', path, body: { ...body, platform: deps.platform, deviceId: deps.deviceId } });
    if (result.kind === 'network-error' || result.status !== 200) return false;
    const sessionToken = (result.body as { sessionToken?: unknown } | undefined)?.sessionToken;
    if (typeof sessionToken === 'string') await deps.credentials.write(sessionToken);
    return (await exchange()) === 'ok';
  }

  return {
    store,
    async restore() {
      const outcome = await exchange();
      if (outcome === 'unauthenticated') store.set({ state: 'signed-out' });
    },
    async requestCode(email) {
      const result = await deps.http.send({ method: 'POST', path: '/auth/code/request', body: { email } });
      return result.kind === 'response' && result.status === 200;
    },
    verifyCode: (email, code) => verify('/auth/code/verify', { email, code }),
    verifyLink: (linkToken) => verify('/auth/magic-link/verify', { token: linkToken }),
    async getAccessToken() {
      if (store.getSnapshot().state !== 'signed-in') return undefined;
      if (token && token.expiresAtMs - expirySkewMs > deps.clock.now().getTime()) return token.value;
      return (await exchange()) === 'ok' ? token?.value : undefined;
    },
    // CMD-018: one refresh; a failed refresh means the user must sign in again (CMD-019), not that anything was rejected.
    async refresh() {
      token = undefined;
      const outcome = await exchange();
      return outcome === 'ok';
    },
    markReauthRequired() {
      const current = store.getSnapshot();
      if (current.state === 'signed-in') store.set({ ...current, state: 'reauth-required' });
    },
    async signOut() {
      const bearer = await deps.credentials.read();
      await deps.http.send({ method: 'POST', path: '/auth/sign-out', bearer });
      await deps.credentials.clear();
      token = undefined;
      store.set({ state: 'signed-out' });
    },
  };
}
