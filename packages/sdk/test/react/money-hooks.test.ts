// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Session } from '../../src/core/auth/session.ts';
import { createReadApi } from '../../src/core/read/read-api.ts';
import { createStore } from '../../src/core/store.ts';
import { useCustomerBalance, useMoneyAbilities, useServicePreview } from '../../src/react/money-hooks.ts';
import { SdkProvider } from '../../src/react/provider.ts';
import type { Sdk } from '../../src/react/provider.ts';
import { createHarness, respond, stubSession } from '../support/harness.ts';
import type { Role } from '@gearlivo/domain';

afterEach(cleanup);

function sdkFor(h: ReturnType<typeof createHarness>, role: Role = 'owner'): Sdk {
  const stub = stubSession({ role });
  const session: Session = {
    store: createStore(stub.store.getSnapshot()),
    getAccessToken: () => stub.getAccessToken(),
    refresh: () => stub.refresh(),
    markReauthRequired: () => undefined,
    restore: () => Promise.resolve(),
    requestCode: () => Promise.resolve(true),
    verifyCode: () => Promise.resolve(true),
    verifyLink: () => Promise.resolve(true),
    signOut: () => Promise.resolve(),
  };
  return {
    adapter: h.adapter,
    session,
    commands: h.client,
    statusBook: h.statusBook,
    uploader: h.uploader,
    flags: h.flags,
    clockOffset: h.clockOffset,
    reads: createReadApi({ http: h.http, session: stub }),
    account: { me: () => Promise.resolve({ kind: 'unavailable' }), invitePreview: () => Promise.resolve({ kind: 'unavailable' }), clientConfig: () => Promise.resolve({ kind: 'unavailable' }) },
    now: () => h.clock.now().getTime(),
    signOut: () => Promise.resolve(),
    checkClientConfig: () => Promise.resolve(),
  };
}

function wrapperFor(sdk: Sdk): (props: { children?: ReactNode }) => ReactNode {
  return (props) => createElement(SdkProvider, { sdk, children: props.children });
}

describe('money hooks (RF-051, RF-030)', () => {
  it('RF-051: operations sees rental money and may withdraw its own charge, and holds nothing customer-wide', () => {
    const abilities = (role: Role) => renderHook(() => useMoneyAbilities(), { wrapper: wrapperFor(sdkFor(createHarness(), role)) }).result.current;
    expect(abilities('operations')).toEqual({
      readLedger: false,
      readRentalMoney: true,
      proposeCharge: true,
      approveChargePossible: false,
      rejectAnyCharge: false,
      withdrawOwnCharge: true,
      reverseCharge: false,
      recordCustomerPayment: false,
      recordRentalPayment: true,
      reversePayment: false,
      draftCustomerInvoice: false,
      draftRentalInvoice: true,
    });
    expect(Object.values(abilities('owner')).every(Boolean)).toBe(true);
    expect(Object.values(abilities('warehouse')).some(Boolean)).toBe(false);
  });

  it('RF-014: nothing is sent until there is an amount, and a new amount asks again', async () => {
    const answer = (amount: number) => respond(200, { qualifier: 'estimated', amount_paise: amount, approval: { required: false, reason: 'point_off', threshold_paise: null, policy_version: null } });
    const h = createHarness({ script: [answer(100), answer(200)] });
    const view = renderHook((props: { amount: number | undefined }) => useServicePreview(props.amount), { wrapper: wrapperFor(sdkFor(h)), initialProps: { amount: undefined as number | undefined } });
    expect(h.http.requests).toEqual([]);
    for (const amount of [100, 200]) {
      view.rerender({ amount });
      await waitFor(() => {
        expect(view.result.current.result).toMatchObject({ kind: 'ok', data: { amount_paise: amount } });
      });
    }
    expect(h.http.requests).toHaveLength(2);
  });

  it('RF-051: a refused balance reads forbidden, never zero', async () => {
    const view = renderHook(() => useCustomerBalance('00000000-0000-4000-8000-000000000001'), { wrapper: wrapperFor(sdkFor(createHarness({ script: [respond(403)] }))) });
    await waitFor(() => {
      expect(view.result.current.result).toEqual({ kind: 'forbidden' });
    });
  });
});
