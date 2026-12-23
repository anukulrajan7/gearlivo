import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SubmitOutcome } from '@gearlivo/sdk';
import { useAction } from '../src/app/use-action.ts';

const submit = vi.fn<(payload: unknown, options?: { commandId?: string }) => Promise<SubmitOutcome>>();

const problem = { type: 'about:blank', title: 'FORBIDDEN', status: 403, detail: 'FORBIDDEN', instance: '/v1/commands/batch', code: 'FORBIDDEN', request_id: 'r' } as const;
const refused = (commandId: string) => ({ kind: 'rejected', commandId, problem, wholeRequest: true }) as const;
const lost = (commandId: string) => ({ kind: 'network-error', commandId }) as const;
const committed = (commandId: string) => ({ kind: 'committed', commandId }) as const;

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

describe('useAction: a repeat refused as a whole request (CMD-008, CMD-010, RF-052)', () => {
  beforeEach(() => {
    submit.mockReset();
  });

  const payload = { memberId: 'm1', role: 'operations' };
  const ids = () => submit.mock.calls.map((call) => call[1]?.commandId);

  it('CMD-008 CMD-010: after no answer it keeps the id through the refusal until the server answers', async () => {
    submit.mockResolvedValueOnce(lost('id-1')).mockResolvedValueOnce(refused('id-1')).mockResolvedValueOnce(committed('id-1'));
    const { result } = renderHook(() => useAction('member.changeRole'));
    await act(() => result.current.run(payload));
    await act(() => result.current.run(payload));
    expect(result.current.failure).toEqual({ kind: 'unavailable', copyKey: 'cmd.error.refusedRepeat' });
    await act(() => result.current.run(payload));
    expect(ids()).toEqual([undefined, 'id-1', 'id-1']);
    expect(result.current.failure).toBeUndefined();
  });

  it('CMD-008: a first send refused as a whole request is a plain refusal and ends the action', async () => {
    submit.mockResolvedValueOnce(refused('id-1')).mockResolvedValueOnce(committed('id-2'));
    const { result } = renderHook(() => useAction('member.changeRole'));
    await act(() => result.current.run(payload));
    expect(result.current.failure?.kind).toBe('rejected');
    await act(() => result.current.run(payload));
    expect(ids()).toEqual([undefined, undefined]);
  });

  it('CMD-010: a refusal of the command itself is final after no answer', async () => {
    submit
      .mockResolvedValueOnce(lost('id-1'))
      .mockResolvedValueOnce({ kind: 'rejected', commandId: 'id-1', problem })
      .mockResolvedValueOnce(committed('id-2'));
    const { result } = renderHook(() => useAction('member.changeRole'));
    await act(() => result.current.run(payload));
    await act(() => result.current.run(payload));
    expect(result.current.failure?.kind).toBe('rejected');
    await act(() => result.current.run(payload));
    expect(ids()).toEqual([undefined, 'id-1', undefined]);
  });

  it('CMD-010: an edited payload is a new command, and its refusal is a plain one', async () => {
    submit.mockResolvedValueOnce(lost('id-1')).mockResolvedValueOnce(refused('id-2'));
    const { result } = renderHook(() => useAction('member.changeRole'));
    await act(() => result.current.run(payload));
    await act(() => result.current.run({ ...payload, role: 'warehouse' }));
    expect(ids()).toEqual([undefined, undefined]);
    expect(result.current.failure?.kind).toBe('rejected');
  });

  it('CMD-008: a send that was never carried out, then refused, is a plain refusal', async () => {
    submit.mockResolvedValueOnce({ kind: 'reauth', commandId: 'id-1' }).mockResolvedValueOnce(refused('id-1'));
    const { result } = renderHook(() => useAction('member.changeRole'));
    await act(() => result.current.run(payload));
    await act(() => result.current.run(payload));
    expect(result.current.failure?.kind).toBe('rejected');
  });

  it('CMD-005 CMD-010: a repeat that could not be sent keeps the id', async () => {
    submit.mockResolvedValueOnce(lost('id-1')).mockResolvedValueOnce({ kind: 'needs-connection' }).mockResolvedValueOnce(committed('id-1'));
    const { result } = renderHook(() => useAction('member.changeRole'));
    await act(() => result.current.run(payload));
    await act(() => result.current.run(payload));
    await act(() => result.current.run(payload));
    expect(ids()).toEqual([undefined, 'id-1', 'id-1']);
  });
});
