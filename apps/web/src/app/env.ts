export interface WebEnv {
  readonly apiBaseUrl: string;
  readonly powerSyncUrl: string;
  readonly appVersion: string;
}

export function readEnv(): WebEnv {
  return {
    apiBaseUrl: import.meta.env.VITE_API_URL ?? 'http://localhost:3000',
    powerSyncUrl: import.meta.env.VITE_POWERSYNC_URL ?? 'http://localhost:18080',
    appVersion: __APP_VERSION__,
  };
}
