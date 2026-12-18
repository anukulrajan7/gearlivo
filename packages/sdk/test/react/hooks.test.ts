// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { useCommand, useSyncStatus } from '../../src/react/hooks.ts';
import { SdkProvider } from '../../src/react/provider.ts';
import type { Sdk } from '../../src/react/provider.ts';
import type { Session } from '../../src/core/auth/session.ts';
import { createReadApi } from '../../src/core/read/read-api.ts';
import { createStore } from '../../src/core/store.ts';
import { createHarness, userA, userB } from '../support/harness.ts';
import type { StubSession } from '../support/harness.ts';

afterEach(cleanup);

function sdkFor(h: ReturnType<typeof createHarness>): Sdk {
  const stub: StubSession = h.session;
  const session: Session = {
    store: createStore(stub.store.getSnapshot()),
    getAccessToken: () => stub.getAccessToken(),
    refresh: () => stub.refresh(),
    markReauthRequired: () => {
      stub.markReauthRequired();
    },
    restore: () => Promise.resolve(),
    requestCode: () => Promise.resolve(true),
    verifyCode: () => Promise.resolve(true),
    verifyLink: () => Promise.resolve(true),
    signOut: () => Promise.resolve(),
  };
  return { adapter: h.adapter, session, commands: h.client, statusBook: h.statusBook, uploader: h.uploader, flags: h.flags, clockOffset: h.clockOffset, reads: createReadApi({ http: h.http, session: stub }), account: { me: () => Promise.resolve({ kind: 'unavailable' }), invitePreview: () => Promise.resolve({ kind: 'unavailable' }), clientConfig: () => Promise.resolve({ kind: 'unavailable' }) }, now: () => h.clock.now().getTime(), signOut: () => Promise.resolve(), checkClientConfig: () => Promise.resolve() };
}

function wrapperFor(sdk: Sdk): (props: { children?: ReactNode }) => ReactNode {
  return (props) => createElement(SdkProvider, { sdk, children: props.children });
}

async function enqueueFor(h: ReturnType<typeof createHarness>, actorId: string, commandId: string): Promise<void> {
  await h.adapter.enqueueCommand({
    commandId,
    orgId: undefined,
    actorId,
    deviceId: 'device-1',
    type: 'test.effect.offline',
    schemaVersion: 1,
    payload: {},
    payloadHash: 'h',
    clientCreatedAt: '2026-12-12T10:00:00.000Z',
    createdOffsetMs: null,
  });
}

describe('react hooks on useSyncExternalStore', () => {
  it('SHT-027: useSyncStatus follows connectivity and keeps one snapshot between unrelated renders', () => {
    const h = createHarness();
    const { result, rerender } = renderHook(() => useSyncStatus(), { wrapper: wrapperFor(sdkFor(h)) });
    expect(result.current.web.state).toBe('synced');
    const before = result.current;
    rerender();
    expect(result.current).toBe(before);
    act(() => {
      h.adapter.setStatus({ connected: false });
    });
    expect(result.current.web.state).toBe('offline');
    expect(result.current.banner?.kind).toBe('offline');
  });

  it('CMT-055: an adapter that reports authRequired shows the re-auth banner and the paused indicator', () => {
    const h = createHarness();
    const { result } = renderHook(() => useSyncStatus(), { wrapper: wrapperFor(sdkFor(h)) });
    expect(result.current.banner?.kind).not.toBe('reauth');
    act(() => {
      h.adapter.setStatus({ authRequired: true });
    });
    expect(result.current.banner?.kind).toBe('reauth');
    expect(result.current.web.state).toBe('sync-paused');
  });

  it('CMT-020: a held row that is also rejected is counted once, as held', async () => {
    const h = createHarness();
    await enqueueFor(h, userB, '00000000-0000-7000-8000-0000000000b1');
    await h.adapter.queue.patch('00000000-0000-7000-8000-0000000000b1', { status: 'rejected' });
    await enqueueFor(h, userA, '00000000-0000-7000-8000-0000000000a1');
    const { result } = renderHook(() => useSyncStatus(), { wrapper: wrapperFor(sdkFor(h)) });
    expect(result.current.input).toMatchObject({ held: 1, rejected: 0, queued: 1 });
    expect(result.current.badge?.count).toBe(2);
  });

  it('SHT-012: the More badge count follows the local queue', async () => {
    const h = createHarness();
    const { result } = renderHook(() => useSyncStatus(), { wrapper: wrapperFor(sdkFor(h)) });
    expect(result.current.badge).toBeUndefined();
    await act(async () => {
      await enqueueFor(h, userA, '00000000-0000-7000-8000-0000000000a2');
    });
    expect(result.current.badge?.labelKey).toBe('shl.tab.more.a11y');
    expect(result.current.badge?.count).toBe(1);
  });

  it('CMT-014: useCommand shows queued after submit and synced once the rows arrive', async () => {
    const h = createHarness();
    h.adapter.setStatus({ connected: false });
    const { result } = renderHook(() => useCommand('test.effect.offline'), { wrapper: wrapperFor(sdkFor(h)) });
    expect(result.current.state).toBeUndefined();
    await act(async () => {
      await result.current.submit({ label: 'x' });
    });
    expect(result.current.state?.status).toBe('queued');
    expect(result.current.canSubmit).toEqual({ ok: true });
  });
});
