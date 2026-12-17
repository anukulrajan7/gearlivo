import type { I18n } from '@gearlivo/i18n';
import type { AccountMeResult } from '@gearlivo/sdk';
import type { Sdk } from '@gearlivo/sdk/react';

// One memoised read of /account/me per signed-in user: guards run on every navigation and must not call the network each time.
export interface Identity {
  me(): Promise<AccountMeResult>;
  invalidate(): void;
}

export interface AppContext {
  readonly sdk: Sdk;
  readonly i18n: I18n;
  readonly identity: Identity;
}

export function createIdentity(sdk: Pick<Sdk, 'account' | 'session'>): Identity {
  let cached: Promise<AccountMeResult> | undefined;
  let forUser: string | undefined;
  return {
    me() {
      const userId = sdk.session.store.getSnapshot().userId;
      if (cached === undefined || forUser !== userId) {
        forUser = userId;
        const pending = sdk.account.me().then((result) => {
          if (result.kind !== 'ok' && cached === pending) cached = undefined;
          return result;
        });
        cached = pending;
      }
      return cached;
    },
    invalidate() {
      cached = undefined;
    },
  };
}
