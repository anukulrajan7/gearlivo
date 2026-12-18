import { createContext, createElement, useContext } from 'react';
import type { ReactNode } from 'react';
import type { AccountApi } from '../core/account/account-api.ts';
import type { AppFlags } from '../core/app-flags.ts';
import type { Session } from '../core/auth/session.ts';
import type { ClockOffset } from '../core/clock-offset.ts';
import type { CommandClient } from '../core/commands/client.ts';
import type { StatusBook } from '../core/commands/status.ts';
import type { ReadApi } from '../core/read/read-api.ts';
import type { Uploader } from '../core/commands/uploader.ts';
import type { MutableStore } from '../core/store.ts';
import type { SyncAdapter } from '../core/sync-adapter.ts';

// Everything the hooks read. The app builds it once at start-up from an adapter (web or native).
export interface Sdk {
  readonly adapter: SyncAdapter;
  readonly session: Session;
  readonly commands: CommandClient;
  readonly statusBook: StatusBook;
  readonly uploader: Uploader;
  readonly flags: MutableStore<AppFlags>;
  readonly clockOffset: ClockOffset;
  readonly account: AccountApi;
  readonly reads: ReadApi;
  readonly now: () => number;
  // Ends the server session and deletes the local database (CMD-029). The session store reads signed-out afterwards.
  signOut(): Promise<void>;
  // Reads /client-config and raises the update-required flag when this build is below the minimum (SHL-OQ-03).
  checkClientConfig(): Promise<void>;
}

const SdkContext = createContext<Sdk | undefined>(undefined);

export function SdkProvider(props: { readonly sdk: Sdk; readonly children?: ReactNode }): ReactNode {
  return createElement(SdkContext.Provider, { value: props.sdk }, props.children);
}

export function useSdk(): Sdk {
  const sdk = useContext(SdkContext);
  if (!sdk) throw new Error('SdkProvider is missing');
  return sdk;
}
