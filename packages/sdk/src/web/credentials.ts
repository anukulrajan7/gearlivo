import type { CredentialPort } from '../core/auth/credential-port.ts';

export interface WebConnectorOptions {
  readonly apiBaseUrl: string;
  readonly powerSyncUrl: string;
  readonly fetchFn?: typeof fetch;
  // The cookie was refused (401 or 403). PowerSync would retry forever, so the owner of the connector must stop it.
  readonly onAuthRequired?: () => void;
}

export interface WebConnector {
  fetchCredentials(): Promise<{ readonly endpoint: string; readonly token: string } | null>;
  uploadData(): Promise<void>;
}

// CMD-055: the session is an HttpOnly cookie that JavaScript cannot read, so this port keeps nothing.
export function createWebCredentialPort(): CredentialPort {
  return {
    read: () => Promise.resolve(undefined),
    write: () => Promise.resolve(),
    clear: () => Promise.resolve(),
  };
}

// The browser attaches the cookie (credentials: 'include'); the short PowerSync JWT is returned and never stored.
export function createWebConnector(options: WebConnectorOptions): WebConnector {
  const doFetch = options.fetchFn ?? fetch;
  return {
    async fetchCredentials() {
      const response = await doFetch(`${options.apiBaseUrl}/auth/token`, { method: 'POST', credentials: 'include', headers: { accept: 'application/json' } });
      if (response.status === 401 || response.status === 403) {
        options.onAuthRequired?.();
        return null;
      }
      if (!response.ok) throw new Error(`Token request failed with ${String(response.status)}`);
      const body = (await response.json()) as { token?: unknown };
      if (typeof body.token !== 'string') throw new Error('Token response has no token');
      return { endpoint: options.powerSyncUrl, token: body.token };
    },
    // Writes leave through the command uploader (ADR-0004), never through PowerSync CRUD.
    uploadData: () => Promise.resolve(),
  };
}
