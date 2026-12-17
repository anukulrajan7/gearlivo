import { accountMeSchema, clientConfigSchema, invitePreviewSchema } from '@gearlivo/contracts';
import type { AccountMe, ClientConfig, InvitePreview } from '@gearlivo/contracts';
import type { SessionPort } from '../auth/session.ts';
import type { HttpTransport } from '../http.ts';

export type AccountMeResult =
  | { readonly kind: 'ok'; readonly me: AccountMe }
  | { readonly kind: 'unauthenticated' }
  | { readonly kind: 'unavailable' };

export type InvitePreviewResult = { readonly kind: 'ok'; readonly preview: InvitePreview } | { readonly kind: 'unavailable' };

export type ClientConfigResult = { readonly kind: 'ok'; readonly config: ClientConfig } | { readonly kind: 'unavailable' };

// The three account reads that have no replica rows: /account/me, the invite preview and /client-config (SHL-S07, WSP-S05).
export interface AccountApi {
  me(): Promise<AccountMeResult>;
  invitePreview(token: string): Promise<InvitePreviewResult>;
  clientConfig(): Promise<ClientConfigResult>;
}

export interface AccountApiDeps {
  readonly http: HttpTransport;
  readonly session: SessionPort;
}

export function createAccountApi(deps: AccountApiDeps): AccountApi {
  return {
    async me() {
      const bearer = await deps.session.getAccessToken();
      if (bearer === undefined) return { kind: 'unauthenticated' };
      const result = await deps.http.send({ method: 'GET', path: '/account/me', bearer });
      if (result.kind === 'network-error') return { kind: 'unavailable' };
      if (result.status === 401) return { kind: 'unauthenticated' };
      const parsed = accountMeSchema.safeParse(result.body);
      return result.status === 200 && parsed.success ? { kind: 'ok', me: parsed.data } : { kind: 'unavailable' };
    },
    async invitePreview(token) {
      const result = await deps.http.send({ method: 'GET', path: `/account/invites/${encodeURIComponent(token)}` });
      if (result.kind === 'network-error' || result.status !== 200) return { kind: 'unavailable' };
      const parsed = invitePreviewSchema.safeParse(result.body);
      return parsed.success ? { kind: 'ok', preview: parsed.data } : { kind: 'unavailable' };
    },
    async clientConfig() {
      const result = await deps.http.send({ method: 'GET', path: '/client-config' });
      if (result.kind === 'network-error' || result.status !== 200) return { kind: 'unavailable' };
      const parsed = clientConfigSchema.safeParse(result.body);
      return parsed.success ? { kind: 'ok', config: parsed.data } : { kind: 'unavailable' };
    },
  };
}
