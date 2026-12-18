import { describe, expect, it } from 'vitest';
import { ACTION_STATES, ACTION_TYPES, ENABLED_ACTION_TYPES, autoApprovalReason, can, canExecuteType, dueBucket, evaluateEligibility, isActionTypeEnabled, isOutcomeForType, transitionAction } from '../src/index.ts';

describe('action transitions (Appendix B)', () => {
  it('SA-001: exactly 20 state changes are legal, plus approved to completed for EXTEND only', () => {
    let legal = 0;
    for (const type of ACTION_TYPES) {
      for (const from of ACTION_STATES) {
        for (const to of ACTION_STATES) {
          const result = transitionAction({ type, from, to, resumeState: to });
          if (result.ok) legal += type === 'DELIVER' ? 1 : 0;
        }
      }
    }
    expect(legal).toBe(20);
    expect(transitionAction({ type: 'EXTEND', from: 'approved', to: 'completed' }).ok).toBe(true);
    expect(transitionAction({ type: 'DELIVER', from: 'approved', to: 'completed' }).ok).toBe(false);
  });

  it('SA-002: the named illegal skips are INVALID_TRANSITION', () => {
    for (const [from, to] of [['proposed', 'assigned'], ['approved', 'executing'], ['assigned', 'completed'], ['executing', 'approved'], ['verified', 'executing'], ['verified', 'cancelled']] as const) {
      const result = transitionAction({ type: 'DELIVER', from, to });
      expect(result.ok, `${from} to ${to}`).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('INVALID_TRANSITION');
    }
  });

  it('SA-004: nothing leaves completed or cancelled', () => {
    for (const from of ['completed', 'cancelled'] as const) {
      for (const to of ACTION_STATES) expect(transitionAction({ type: 'INSPECT', from, to, resumeState: to }).ok).toBe(false);
    }
  });

  it('SA-008: a blocked action returns only to its resume state, or is cancelled', () => {
    expect(transitionAction({ type: 'DELIVER', from: 'blocked', to: 'executing', resumeState: 'executing' }).ok).toBe(true);
    expect(transitionAction({ type: 'DELIVER', from: 'blocked', to: 'assigned', resumeState: 'executing' }).ok).toBe(false);
    expect(transitionAction({ type: 'DELIVER', from: 'blocked', to: 'cancelled', resumeState: 'executing' }).ok).toBe(true);
  });
});

describe('action types and rules', () => {
  it('SA-055: seven fixed types, four enabled in slice 2, three registered but disabled', () => {
    expect(ACTION_TYPES).toHaveLength(7);
    expect([...ENABLED_ACTION_TYPES]).toEqual(['DELIVER', 'COLLECT', 'RETURN', 'INSPECT']);
    expect(ACTION_TYPES.filter((type) => !isActionTypeEnabled(type))).toEqual(['REPAIR', 'REPLACE', 'EXTEND']);
  });

  it('SA-017: eligibility follows Appendix C for the four enabled types', () => {
    const line = (status: 'reserved' | 'out', assetState: 'available' | 'out' | 'lost') => ({ status, assetState });
    expect(evaluateEligibility('DELIVER', { rentalStatus: 'reserved', lines: [line('reserved', 'available')] }).ok).toBe(true);
    expect(evaluateEligibility('DELIVER', { rentalStatus: 'draft', lines: [line('reserved', 'available')] }).ok).toBe(false);
    expect(evaluateEligibility('DELIVER', { rentalStatus: 'reserved', lines: [line('out', 'out')] }).ok).toBe(false);
    expect(evaluateEligibility('COLLECT', { rentalStatus: 'partially_returned', lines: [line('out', 'out')] }).ok).toBe(true);
    expect(evaluateEligibility('RETURN', { rentalStatus: 'reserved', lines: [line('out', 'out')] }).ok).toBe(false);
    expect(evaluateEligibility('COLLECT', { rentalStatus: 'active', lines: [line('out', 'lost')] }).ok).toBe(false);
    expect(evaluateEligibility('COLLECT', { rentalStatus: 'active', lines: [] }).ok).toBe(false);
    expect(evaluateEligibility('INSPECT', { assetState: 'inspection' }).ok).toBe(true);
    expect(evaluateEligibility('INSPECT', { assetState: 'out' }).ok).toBe(false);
    expect(evaluateEligibility('INSPECT', { assetState: 'retired' }).ok).toBe(false);
  });

  it('SA-013: outcomes are typed per type', () => {
    expect(isOutcomeForType('INSPECT', 'inspection_failed')).toBe(true);
    expect(isOutcomeForType('DELIVER', 'returned')).toBe(false);
    expect(isOutcomeForType('COLLECT', 'returned')).toBe(true);
  });

  it('SA-034: assignee roles per type', () => {
    expect(canExecuteType('technician', 'INSPECT')).toBe(true);
    expect(canExecuteType('technician', 'DELIVER')).toBe(false);
    expect(canExecuteType('warehouse', 'COLLECT')).toBe(true);
    expect(canExecuteType('warehouse', 'INSPECT')).toBe(false);
  });

  it('SA-023: auto-approval reasons', () => {
    expect(autoApprovalReason('DELIVER', 'reserved')).toBe('reserved_rental');
    expect(autoApprovalReason('RETURN', 'active')).toBe('active_rental');
    expect(autoApprovalReason('INSPECT', undefined)).toBe('no_approval_point');
  });

  it('SA-038: due buckets use the org date', () => {
    const toDate = (d: Date) => d.toISOString().slice(0, 10);
    const now = new Date('2026-12-10T12:00:00Z');
    expect(dueBucket(new Date('2026-12-10T11:00:00Z'), now, toDate)).toBe('overdue');
    expect(dueBucket(new Date('2026-12-10T18:00:00Z'), now, toDate)).toBe('today');
    expect(dueBucket(new Date('2026-12-11T01:00:00Z'), now, toDate)).toBe('later');
  });

  it('SA-050: assigned scope needs the assigned flag, owner and operations do not', () => {
    expect(can('technician', 'action.start')).toBe(false);
    expect(can('technician', 'action.start', { satisfied: ['assigned'] })).toBe(true);
    expect(can('technician', 'action.assign', { satisfied: ['assigned'] })).toBe(false);
    expect(can('operations', 'action.complete')).toBe(true);
    expect(can('warehouse', 'action.complete', { satisfied: ['assigned'] })).toBe(false);
    expect(can('technician', 'action.complete', { satisfied: ['assigned'] })).toBe(false);
  });
});
