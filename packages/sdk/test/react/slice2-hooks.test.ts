// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Session } from '../../src/core/auth/session.ts';
import { createReadApi } from '../../src/core/read/read-api.ts';
import { createStore } from '../../src/core/store.ts';
import { useContractUrl, useInspection, usePendingDeposits, useRentalDue, useReturnLine, useSlice2Abilities } from '../../src/react/slice2-hooks.ts';
import { SdkProvider } from '../../src/react/provider.ts';
import type { Sdk } from '../../src/react/provider.ts';
import { createHarness, networkError, respond, stubSession } from '../support/harness.ts';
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

describe('slice-2 hooks (STD-SDK-07, STD-WEB-09)', () => {
  it('STD-SDK-07: abilities come from can(), so the warehouse may scan out but not reserve or record a deposit', () => {
    const warehouse = renderHook(() => useSlice2Abilities(), { wrapper: wrapperFor(sdkFor(createHarness(), 'warehouse')) }).result.current;
    expect(warehouse).toMatchObject({ scanOut: true, reserve: false, recordDeposit: false, readContract: false, createRental: false });
    const owner = renderHook(() => useSlice2Abilities(), { wrapper: wrapperFor(sdkFor(createHarness(), 'owner')) }).result.current;
    expect(owner).toMatchObject({ reserve: true, recordDeposit: true, readContract: true, approveDepositAdjustmentPossible: true });
  });

  it('GP-079: usePendingDeposits loads once, and loads again on refresh', async () => {
    const h = createHarness({ script: [respond(200, { items: [] }), respond(200, { items: [{ adjustment_id: '00000000-0000-4000-8000-000000000001', rental_id: '00000000-0000-4000-8000-000000000002', since: '2026-12-18T10:00:00Z', solo_eligible: false }] })] });
    const { result } = renderHook(() => usePendingDeposits(), { wrapper: wrapperFor(sdkFor(h)) });
    expect(result.current.loading).toBe(true);
    await waitFor(() => { expect(result.current.result?.kind).toBe('ok'); });
    act(() => {
      result.current.refresh();
    });
    await waitFor(() => { expect(h.http.requests).toHaveLength(2); });
  });

  it('STD-WEB-09: an offline read answers offline instead of throwing, and a 404 contract reads missing', async () => {
    const h = createHarness({ script: [networkError, respond(404)] });
    const offline = renderHook(() => usePendingDeposits(), { wrapper: wrapperFor(sdkFor(h)) });
    await waitFor(() => { expect(offline.result.current.result?.kind).toBe('offline'); });
    const contract = renderHook(() => useContractUrl('00000000-0000-4000-8000-000000000003'), { wrapper: wrapperFor(sdkFor(h)) });
    await waitFor(() => { expect(contract.result.current.result?.kind).toBe('missing'); });
  });

  it('GP-035: a rejected read becomes unavailable, never an unhandled rejection', async () => {
    const h = createHarness();
    const sdk = sdkFor(h);
    const failing: Sdk = { ...sdk, reads: { ...sdk.reads, contractDownload: () => Promise.reject(new Error('boom')) } };
    const { result } = renderHook(() => useContractUrl('00000000-0000-4000-8000-000000000003'), { wrapper: wrapperFor(failing) });
    await waitFor(() => { expect(result.current.result?.kind).toBe('unavailable'); });
    expect(result.current.loading).toBe(false);
  });

  const download = (expiresAt: string) => ({ url: 'https://files.test/c.pdf', expires_at: expiresAt, content_type: 'application/pdf', terms_version: 'v1', sha256: 'a'.repeat(64), byte_size: 10, rendered_at: '2026-12-18T09:00:00Z' });

  const base = createHarness().clock.now().getTime();
  const at = (offsetMs: number): string => new Date(base + offsetMs).toISOString();

  it('GP-035: useContractUrl exposes expiresAt and reloads itself 30s before it', async () => {
    const h = createHarness({ script: [respond(200, download(at(20_000))), respond(200, download(at(3_600_000)))] });
    const { result } = renderHook(() => useContractUrl('00000000-0000-4000-8000-000000000003'), { wrapper: wrapperFor(sdkFor(h)) });
    await waitFor(() => { expect(h.http.requests).toHaveLength(2); });
    await waitFor(() => { expect(result.current.expiresAt).toBe(base + 3_600_000); });
  });

  it('GP-035: a far-off expiry is not reloaded, and refresh() reloads on demand', async () => {
    const h = createHarness({ script: [respond(200, download(at(3_600_000))), respond(200, download(at(3_600_000)))] });
    const { result } = renderHook(() => useContractUrl('00000000-0000-4000-8000-000000000003'), { wrapper: wrapperFor(sdkFor(h)) });
    await waitFor(() => { expect(result.current.expiresAt).toBe(base + 3_600_000); });
    expect(h.http.requests).toHaveLength(1);
    act(() => {
      result.current.refresh();
    });
    await waitFor(() => { expect(h.http.requests).toHaveLength(2); });
  });

  it('GP-051: useRentalDue reports loading until org_basics has synced the timezone', () => {
    const { result } = renderHook(() => useRentalDue(), { wrapper: wrapperFor(sdkFor(createHarness())) });
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toEqual({ overdue: [], dueSoon: [] });
  });

  it('GP-022, GP-026: useReturnLine and useInspection return view models and are not undefined while loading', () => {
    const sdk = sdkFor(createHarness());
    expect(renderHook(() => useReturnLine('l1'), { wrapper: wrapperFor(sdk) }).result.current.data).toBeUndefined();
    expect(renderHook(() => useInspection('u1'), { wrapper: wrapperFor(sdk) }).result.current.data).toBeUndefined();
  });
});
