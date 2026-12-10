import { describe, expect, it } from 'vitest';
import { nextLifecycleState } from '../src/index.ts';

describe('lifecycle transitions', () => {
  it('WSP-039: trial end leads to custody_safe, payment failure and recovery move active and past_due', () => {
    expect(nextLifecycleState({ from: 'trial', reason: 'trial_expired' })).toEqual({ ok: true, value: 'custody_safe' });
    expect(nextLifecycleState({ from: 'active', reason: 'payment_failed' })).toEqual({ ok: true, value: 'past_due' });
    expect(nextLifecycleState({ from: 'past_due', reason: 'payment_recovered' })).toEqual({ ok: true, value: 'active' });
  });

  it('WSP-039: a reopen restores the state held before the close', () => {
    expect(nextLifecycleState({ from: 'closed', reason: 'owner_reopened', stateBeforeClose: 'past_due' })).toEqual({ ok: true, value: 'past_due' });
  });

  it('WSP-039: a transition that does not fit the state is INVALID_TRANSITION, and a demo org has no transitions', () => {
    expect(nextLifecycleState({ from: 'active', reason: 'trial_expired' }).ok).toBe(false);
    expect(nextLifecycleState({ from: 'closed', reason: 'owner_closed' }).ok).toBe(false);
    expect(nextLifecycleState({ from: undefined, reason: 'payment_failed' }).ok).toBe(false);
  });
});
