// The session credential never lives in the replica (CMD-055). Web: an HttpOnly cookie, so this port stores nothing.
// Native: OS secure storage. Both adapters arrive in T7 and T8.
export interface CredentialPort {
  read(): Promise<string | undefined>;
  write(credential: string): Promise<void>;
  clear(): Promise<void>;
}

export function createMemoryCredentialPort(initial?: string): CredentialPort {
  let value = initial;
  return {
    read: () => Promise.resolve(value),
    write(credential) {
      value = credential;
      return Promise.resolve();
    },
    clear() {
      value = undefined;
      return Promise.resolve();
    },
  };
}
