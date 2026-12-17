import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SubmitOutcome } from '@gearlivo/sdk';
import { useAction } from '../src/app/use-action.ts';

const submit = vi.fn<(payload: unknown, options?: { commandId?: string }) => Promise<SubmitOutcome>>();

vi.mock('@gearlivo/sdk/react', () => ({
  useCommand: () => ({ submit, canSubmit: { ok: true }, state: undefined }),
}));

describe('useAction command_id (CMD-010)', () => {
  beforeEach(() => {
    submit.mockReset();
  });

  it('CMD-010: a retry after a network error with the same payload reuses the command_id', async () => {
    submit.mockResolvedValueOnce({ kind: 'network-error', commandId: 'id-1' }).mockResolvedValueOnce({ kind: 'committed', commandId: 'id-1' });
    const { result } = renderHook(() => useAction('member.changeRole'));
    await act(() => result.current.run({ memberId: 'm1', role: 'operations' }));
    await act(() => result.current.run({ memberId: 'm1', role: 'operations' }));
    expect(submit.mock.calls[0]?.[1]).toBeUndefined();
    expect(submit.mock.calls[1]?.[1]).toEqual({ commandId: 'id-1' });
  });

  it('CMD-010: an edited payload after a transient failure gets a new command_id', async () => {
    submit.mockResolvedValueOnce({ kind: 'network-error', commandId: 'id-1' }).mockResolvedValueOnce({ kind: 'committed', commandId: 'id-2' });
    const { result } = renderHook(() => useAction('member.changeRole'));
    await act(() => result.current.run({ memberId: 'm1', role: 'operations' }));
    await act(() => result.current.run({ memberId: 'm1', role: 'warehouse' }));
    expect(submit.mock.calls[1]?.[1]).toBeUndefined();
  });

  it('CMD-010: after a commit the next action with the same payload gets a new command_id', async () => {
    submit.mockResolvedValueOnce({ kind: 'committed', commandId: 'id-1' }).mockResolvedValueOnce({ kind: 'committed', commandId: 'id-2' });
    const { result } = renderHook(() => useAction('member.changeRole'));
    await act(() => result.current.run({ memberId: 'm1', role: 'operations' }));
    await act(() => result.current.run({ memberId: 'm1', role: 'operations' }));
    expect(submit.mock.calls[1]?.[1]).toBeUndefined();
  });
});
