import { describe, expect, it } from 'vitest';
import { APPROVE_KEYS, decideApproval, isSoloApprovalEligible, validateSoloApproval } from '../src/index.ts';
import type { ApprovalMember } from '../src/index.ts';

const OWNER: ApprovalMember = { id: 'owner-1', role: 'owner', status: 'active' };
const OPS: ApprovalMember = { id: 'ops-1', role: 'operations', status: 'active' };

function eligible(members: readonly ApprovalMember[], operationsMayApprove = false, proposerId = 'owner-1'): boolean {
  return isSoloApprovalEligible({ proposerId, key: 'action.approve', members, operationsMayApprove });
}

describe('solo-owner approval', () => {
  it('WSP-053: a lone owner who proposed is eligible; pending invites do not count', () => {
    expect(eligible([OWNER])).toBe(true);
    expect(eligible([OWNER, { id: 'inv-1', role: 'owner', status: 'pending_invite' }])).toBe(true);
    expect(eligible([OWNER, { id: 'gone', role: 'owner', status: 'removed' }])).toBe(true);
  });

  it('WSP-055: another active owner, or a policy-allowed operations member, removes the exception', () => {
    expect(eligible([OWNER, { id: 'owner-2', role: 'owner', status: 'active' }])).toBe(false);
    expect(eligible([OWNER, OPS], true)).toBe(false);
    expect(eligible([OWNER, OPS], false)).toBe(true);
  });

  it('WSP-055: the exception never applies to a non-owner proposer', () => {
    expect(eligible([OPS], true, 'ops-1')).toBe(false);
    expect(eligible([OWNER, OPS], false, 'ops-1')).toBe(false);
  });

  it('WSP-053: keys that give operations no approve cell leave the owner alone even with the policy on', () => {
    expect(
      isSoloApprovalEligible({ proposerId: 'owner-1', key: 'charge.approve', members: [OWNER, OPS], operationsMayApprove: true }),
    ).toBe(true);
    expect(APPROVE_KEYS).toHaveLength(6);
  });

  it('WSP-053: soloApproval needs confirmed true and a reason of 10 to 200 characters', () => {
    expect(validateSoloApproval({ reason: 'Only owner, urgent', confirmed: true }).ok).toBe(true);
    expect(validateSoloApproval({ reason: 'too short', confirmed: true }).ok).toBe(false);
    expect(validateSoloApproval({ reason: 'x'.repeat(201), confirmed: true }).ok).toBe(false);
    expect(validateSoloApproval({ reason: 'x'.repeat(200), confirmed: true }).ok).toBe(true);
    expect(validateSoloApproval({ reason: 'Only owner, urgent', confirmed: false }).ok).toBe(false);
  });

  it('WSP-053: a self-approval without soloApproval is FORBIDDEN with solo_eligible true so the UI can ask', () => {
    const result = decideApproval({
      proposerId: 'owner-1',
      approverId: 'owner-1',
      key: 'action.approve',
      members: [OWNER],
      operationsMayApprove: false,
    });
    expect(result).toEqual({
      ok: false,
      error: { code: 'FORBIDDEN', reason: 'separation_of_duties', soloEligible: true },
    });
  });

  it('WSP-054: an accepted solo approval is flagged self_approved with one eligible approver', () => {
    const result = decideApproval({
      proposerId: 'owner-1',
      approverId: 'owner-1',
      key: 'action.approve',
      members: [OWNER],
      operationsMayApprove: false,
      soloApproval: { reason: 'Only owner, urgent', confirmed: true },
    });
    expect(result).toEqual({ ok: true, value: { selfApproved: true, eligibleApprovers: 1 } });
  });

  it('WSP-024: with another approver available a self-approval is FORBIDDEN and not solo eligible', () => {
    const result = decideApproval({
      proposerId: 'owner-1',
      approverId: 'owner-1',
      key: 'action.approve',
      members: [OWNER, { id: 'owner-2', role: 'owner', status: 'active' }],
      operationsMayApprove: false,
      soloApproval: { reason: 'Only owner, urgent', confirmed: true },
    });
    expect(result).toEqual({
      ok: false,
      error: { code: 'FORBIDDEN', reason: 'separation_of_duties', soloEligible: false },
    });
  });

  it('WSP-024: a different approver is a normal approval, not self-approved', () => {
    const result = decideApproval({
      proposerId: 'owner-1',
      approverId: 'owner-2',
      key: 'action.approve',
      members: [OWNER, { id: 'owner-2', role: 'owner', status: 'active' }],
      operationsMayApprove: false,
    });
    expect(result).toEqual({ ok: true, value: { selfApproved: false, eligibleApprovers: 2 } });
  });
});
